// Sending texts and emails. Texts go through Twilio's web API; emails go to the church's own mail server
// (Gmail, Outlook, the web host's mail) over SMTP. Both use only Node's built-in modules.
// The account details are kept in config.json beside the app, never in the vault, so they don't sync or get shared.
const net = require('net');
const tls = require('tls');
const os = require('os');

const { BookError } = require('./books');

class SendError extends BookError {}

// ---------- text messages (Twilio) ----------
// Phone numbers are sent in international form; a 10-digit US number gets +1.
function e164(phone) {
  const raw = String(phone || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (raw.startsWith('+')) return '+' + digits;
  if (digits.length === 10) return '+1' + digits;
  if (digits.length === 11 && digits.startsWith('1')) return '+' + digits;
  return '+' + digits;
}

async function sendText(cfg, to, body) {
  if (!cfg.twilio_sid || !cfg.twilio_token || !(cfg.twilio_from || cfg.twilio_service)) throw new SendError('Texting is not set up. Add the Twilio account in Settings, Messaging.');
  const number = e164(to);
  if (number.length < 8) throw new SendError('No mobile number.');
  const base = process.env.TWILIO_API || 'https://api.twilio.com';
  const form = new URLSearchParams({ To: number, Body: body });
  if (cfg.twilio_service) form.set('MessagingServiceSid', cfg.twilio_service); else form.set('From', e164(cfg.twilio_from));
  const res = await fetch(`${base}/2010-04-01/Accounts/${encodeURIComponent(cfg.twilio_sid)}/Messages.json`, {
    method: 'POST', body: form,
    headers: { Authorization: 'Basic ' + Buffer.from(`${cfg.twilio_sid}:${cfg.twilio_token}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  let data = {}; try { data = await res.json(); } catch {}
  if (!res.ok) throw new SendError(data.message || `Twilio said ${res.status}.`);
  return data.sid || '';
}

// ---------- email (SMTP) ----------
// security: 'ssl' (port 465), 'starttls' (port 587, the usual) or 'none' (only for a mail server on this computer).
function smtpSession(cfg) {
  const host = cfg.smtp_host, port = Number(cfg.smtp_port) || (cfg.smtp_security === 'ssl' ? 465 : 587);
  const security = cfg.smtp_security || (port === 465 ? 'ssl' : 'starttls');
  let sock, buf = '', waiting = null;
  const onData = d => {
    buf += d.toString('utf8');
    if (!waiting) return;
    // A reply is complete when its last line has a space after the code: "250 OK" (not "250-...").
    const lines = buf.split('\r\n');
    for (let i = 0; i < lines.length - 1; i++) {
      if (/^\d{3}( |$)/.test(lines[i])) {
        buf = lines.slice(i + 1).join('\r\n');
        const w = waiting; waiting = null;
        w.resolve({ code: Number(lines[i].slice(0, 3)), text: lines.slice(0, i + 1).join('\n') });
        return;
      }
    }
  };
  const read = () => new Promise((resolve, reject) => { waiting = { resolve, reject }; if (buf.includes('\r\n')) onData(''); });
  const attach = s => {
    sock = s; s.setTimeout(30000);
    s.on('data', onData);
    s.on('timeout', () => { waiting?.reject(new SendError('The mail server stopped answering.')); s.destroy(); });
    s.on('error', e => waiting?.reject(new SendError(`Could not reach the mail server: ${e.message}`)));
  };
  const cmd = async (line, ok) => {
    if (line !== null) sock.write(line + '\r\n');
    const r = await read();
    if (ok && !ok.includes(r.code)) throw new SendError(`The mail server refused: ${r.text.split('\n').pop()}`);
    return r;
  };
  return {
    async open() {
      await new Promise((resolve, reject) => {
        const s = security === 'ssl' ? tls.connect({ host, port, servername: host }, resolve) : net.connect({ host, port }, resolve);
        s.once('error', e => reject(new SendError(`Could not reach the mail server: ${e.message}`)));
        // A server that never answers (wrong address, or a port the network blocks) is reported after 20 seconds instead of waiting forever.
        const t = setTimeout(() => { s.destroy(); reject(new SendError(`Could not reach the mail server ${host} on port ${port}. Check the outgoing server address and port in your email program.`)); }, 20000);
        s.once('connect', () => clearTimeout(t)); s.once('secureConnect', () => clearTimeout(t)); s.once('close', () => clearTimeout(t));
        attach(s);
      });
      await cmd(null, [220]);
      const me = os.hostname() || 'localhost';
      let hello = await cmd(`EHLO ${me}`, [250]);
      if (security === 'starttls') {
        if (!/STARTTLS/i.test(hello.text)) throw new SendError('The mail server does not offer a secure connection on this port. Try port 465 with SSL.');
        await cmd('STARTTLS', [220]);
        sock.removeAllListeners('data');
        await new Promise((resolve, reject) => { const t = tls.connect({ socket: sock, servername: host }, resolve); t.once('error', e => reject(new SendError(`Secure connection failed: ${e.message}`))); attach(t); });
        hello = await cmd(`EHLO ${me}`, [250]);
      }
      if (cfg.smtp_user) {
        if (/AUTH[^\n]*PLAIN/i.test(hello.text)) await cmd('AUTH PLAIN ' + Buffer.from(`\0${cfg.smtp_user}\0${cfg.smtp_pass || ''}`).toString('base64'), [235]);
        else { await cmd('AUTH LOGIN', [334]); await cmd(Buffer.from(cfg.smtp_user).toString('base64'), [334]); await cmd(Buffer.from(cfg.smtp_pass || '').toString('base64'), [235]); }
      }
    },
    async send(from, to, raw) {
      await cmd(`MAIL FROM:<${from}>`, [250]);
      await cmd(`RCPT TO:<${to}>`, [250, 251]);
      await cmd('DATA', [354]);
      const dotted = raw.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
      await cmd(dotted + '\r\n.', [250]);
    },
    // After a failed connection there is no one to say QUIT to; waiting for a reply would never end.
    async close() {
      if (!sock || sock.destroyed || !sock.writable) { sock?.destroy(); return; }
      try { await Promise.race([cmd('QUIT', null), new Promise(r => setTimeout(r, 5000))]); } catch {}
      sock.end();
    },
  };
}

const header = s => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`;
const addr = s => String(s || '').match(/<([^>]+)>/)?.[1] || String(s || '').trim();

function message(cfg, to, subject, text) {
  const fromAddr = cfg.smtp_from || cfg.smtp_user;
  const fromName = cfg.smtp_from_name ? `${header(cfg.smtp_from_name)} <${fromAddr}>` : fromAddr;
  return [`From: ${fromName}`, `To: ${to}`, `Subject: ${header(subject)}`, `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${Date.now()}.${Math.random().toString(36).slice(2)}@${fromAddr.split('@')[1] || 'localhost'}>`,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '',
    Buffer.from(text).toString('base64').replace(/.{76}/g, '$&\r\n')].join('\r\n');
}

// Sends one email to each address (each person gets their own copy, so no one sees the others' addresses).
async function sendEmails(cfg, list) {
  if (!cfg.smtp_host || !(cfg.smtp_from || cfg.smtp_user)) throw new SendError('Email is not set up. Add the mail server in Settings, Messaging.');
  const s = smtpSession(cfg);
  const results = [];
  try {
    await s.open();
    for (const m of list) {
      try { await s.send(addr(cfg.smtp_from || cfg.smtp_user), addr(m.to), message(cfg, m.to, m.subject, m.text)); results.push({ ok: true }); }
      catch (e) { results.push({ ok: false, error: e.message }); }
    }
  } finally { await s.close(); }
  return results;
}

// ---------- app notifications (OneSignal) ----------
// Goes to every phone and browser that turned on notifications in the members app.
async function sendPush(cfg, { title, body, url }) {
  if (!cfg.onesignal_app_id || !cfg.onesignal_key) throw new SendError('App notifications are not set up. Add the OneSignal App ID and API key in Messages, Set up.');
  const base = process.env.ONESIGNAL_API || 'https://api.onesignal.com';
  const res = await fetch(`${base}/notifications?c=push`, {
    method: 'POST',
    headers: { Authorization: `Key ${cfg.onesignal_key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_id: cfg.onesignal_app_id, target_channel: 'push', included_segments: ['Total Subscriptions'], headings: { en: title }, contents: { en: body }, ...(url ? { url } : {}) }),
  });
  let data = {}; try { data = await res.json(); } catch {}
  const err = Array.isArray(data.errors) ? data.errors.join(' ') : data.errors && typeof data.errors === 'object' ? JSON.stringify(data.errors) : '';
  if (!res.ok || (err && !data.id)) throw new SendError(err || `OneSignal said ${res.status}.`);
  return data.id || '';
}

module.exports = { sendText, sendEmails, sendPush, e164, SendError };
