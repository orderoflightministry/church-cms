// Bringing outside records in from files on this computer, with no connection to any service:
// - calendars: an .ics file saved from Google Calendar, Proton Calendar, Thunderbird, Outlook or Apple Calendar;
// - email: .eml files (one message each) or an .mbox file (a whole folder), saved from Thunderbird, Proton Mail, Outlook or Gmail's Takeout.
// Plus the vault browser: read-only folders, notes and search across the whole vault.
const fs = require('fs');
const path = require('path');
const { BookError, today } = require('./books');
const { fileSafe } = require('./store');

const fail = m => { throw new BookError(m); };
const MAX_TEXT = 20 * 1024 * 1024;
const pad = n => String(n).padStart(2, '0');

// ---------- Calendars (.ics) ----------
const icsUnescape = s => String(s || '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
// "20270115", "20270115T093000", "20270115T093000Z" (UTC, shown in this computer's time).
function icsDate(v) {
  const m = String(v || '').match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{0,2}(Z)?)?/);
  if (!m) return null;
  if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: '' };
  if (m[6]) { const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])); return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }; }
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}` };
}
const dayBefore = date => { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };

function parseIcs(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  if (!lines.some(l => /^BEGIN:VCALENDAR/i.test(l))) fail('That file is not a calendar (.ics) file.');
  const out = []; let cur = null;
  for (const line of lines) {
    if (/^BEGIN:VEVENT/i.test(line)) { cur = {}; continue; }
    if (/^END:VEVENT/i.test(line)) { if (cur) out.push(cur); cur = null; continue; }
    if (!cur) continue;
    const i = line.indexOf(':'); if (i < 0) continue;
    const name = line.slice(0, i).split(';')[0].toUpperCase(), value = line.slice(i + 1);
    if (!(name in cur)) cur[name] = value;
  }
  return out.map(e => {
    const s = icsDate(e.DTSTART), f = icsDate(e.DTEND);
    if (!s || !e.SUMMARY) return null;
    const allDay = !s.time;
    // In .ics an all-day event's end date is the day after it ends.
    let end = f ? (allDay ? dayBefore(f.date) : f.date) : '';
    if (end && end <= s.date) end = '';
    return { uid: e.UID || '', title: icsUnescape(e.SUMMARY).slice(0, 180), date: s.date, end_date: end, all_day: allDay, start: s.time, end: f && !allDay ? f.time : '',
      location: icsUnescape(e.LOCATION).slice(0, 300), description: icsUnescape(e.DESCRIPTION).slice(0, 5000), repeats: !!e.RRULE, cancelled: /CANCELLED/i.test(e.STATUS || '') };
  }).filter(Boolean);
}

// Adds each event not already in the Events Calendar (same date and name), into the chosen category and ministry or project.
function importIcs(events, text, { category = '', program = '', entity = 'main' } = {}) {
  if (String(text || '').length > MAX_TEXT) fail('That file is too large.');
  const found = parseIcs(text);
  const have = new Set(events.all(entity || 'main').map(e => `${e.date}|${e.title.toLowerCase()}`));
  const added = [], skipped = []; let repeating = 0;
  for (const e of found) {
    if (e.cancelled) { skipped.push(`${e.date} ${e.title} (cancelled)`); continue; }
    if (have.has(`${e.date}|${e.title.toLowerCase()}`)) { skipped.push(`${e.date} ${e.title} (already in the calendar)`); continue; }
    if (e.repeats) repeating++;
    const r = events.save({ title: e.title, date: e.date, end_date: e.end_date, all_day: e.all_day, start: e.start, end: e.end, location: e.location,
      description: e.description, category: String(category || '').slice(0, 80), program: program || '', entity });
    have.add(`${e.date}|${e.title.toLowerCase()}`); added.push(r.id);
  }
  return { found: found.length, added: added.length, skipped, repeating };
}

// ---------- Email (.eml and .mbox) ----------
const FOLDER = 'Correspondence';
function decodeWords(s) {
  return String(s || '').replace(/=\?([^?]+)\?([bqBQ])\?([^?]*)\?=/g, (m, cs, enc, txt) => {
    try {
      const buf = /b/i.test(enc) ? Buffer.from(txt, 'base64') : Buffer.from(txt.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (x, h) => String.fromCharCode(parseInt(h, 16))), 'latin1');
      return new TextDecoder(/utf-?8/i.test(cs) ? 'utf-8' : 'latin1').decode(buf);
    } catch { return txt; }
  }).replace(/\?=\s+=\?/g, '');
}
function headers(block) {
  const h = {};
  for (const l of block.replace(/\n[ \t]+/g, ' ').split('\n')) { const i = l.indexOf(':'); if (i > 0) { const k = l.slice(0, i).trim().toLowerCase(); if (!(k in h)) h[k] = l.slice(i + 1).trim(); } }
  return h;
}
const param = (v, name) => (String(v || '').match(new RegExp(`${name}="?([^";]+)"?`, 'i')) || [])[1] || '';
function decodeBody(body, h) {
  const enc = String(h['content-transfer-encoding'] || '').toLowerCase(), cs = param(h['content-type'], 'charset') || 'utf-8';
  let buf;
  if (enc === 'base64') buf = Buffer.from(body.replace(/\s+/g, ''), 'base64');
  else if (enc === 'quoted-printable') buf = Buffer.from(body.replace(/=\n/g, '').replace(/=([0-9A-F]{2})/gi, (x, hx) => String.fromCharCode(parseInt(hx, 16))), 'latin1');
  else buf = Buffer.from(body, 'latin1');
  try { return new TextDecoder(/utf-?8/i.test(cs) ? 'utf-8' : /1252|latin|8859/i.test(cs) ? 'windows-1252' : 'utf-8').decode(buf); } catch { return buf.toString('latin1'); }
}
const stripHtml = s => s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>|<\/tr>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();

// The readable text of a message (plain text first, else the HTML part as text) and the names of its attachments.
function walkPart(raw, acc) {
  const i = raw.indexOf('\n\n'), h = headers(i < 0 ? raw : raw.slice(0, i)), body = i < 0 ? '' : raw.slice(i + 2);
  const type = String(h['content-type'] || 'text/plain').toLowerCase(), disp = String(h['content-disposition'] || '');
  const fname = decodeWords(param(disp, 'filename') || param(h['content-type'], 'name'));
  if (type.startsWith('multipart/')) {
    const b = param(h['content-type'], 'boundary'); if (!b) return;
    for (const part of body.split('--' + b).slice(1)) { if (part.startsWith('--')) break; walkPart(part.replace(/^\n/, ''), acc); }
  } else if (fname || /attachment/i.test(disp)) acc.attachments.push(fname || 'attachment');
  else if (type.startsWith('text/plain') && !acc.text) acc.text = decodeBody(body, h);
  else if (type.startsWith('text/html') && !acc.html) acc.html = decodeBody(body, h);
}
function parseEmail(raw) {
  raw = String(raw).replace(/\r\n?/g, '\n');
  const i = raw.indexOf('\n\n'), h = headers(i < 0 ? raw : raw.slice(0, i));
  if (!h.from && !h.subject && !h.date) return null;
  const acc = { text: '', html: '', attachments: [] };
  walkPart(raw, acc);
  const d = new Date(h.date || '');
  const when = isNaN(d) ? '' : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return { message_id: String(h['message-id'] || '').replace(/[<>]/g, '').slice(0, 300), from: decodeWords(h.from).slice(0, 300), to: decodeWords(h.to).slice(0, 1000),
    cc: decodeWords(h.cc).slice(0, 1000), subject: decodeWords(h.subject || '(no subject)').slice(0, 300), date: when,
    body: (acc.text || stripHtml(acc.html)).trim().slice(0, 100000), attachments: acc.attachments.slice(0, 50) };
}
// An .mbox holds many messages, each starting with a "From " line.
const splitMbox = text => String(text).replace(/\r\n?/g, '\n').split(/\n(?=From [^\n]*\n)/).map(m => m.replace(/^From [^\n]*\n/, '').replace(/^>(>*From )/gm, '$1')).filter(m => m.trim());

class Correspondence {
  constructor(store) { this.s = store; }
  all(entity) {
    return this.s.list(FOLDER).filter(x => !entity || (x.entity || 'main') === entity).map(x => ({ ...x, attachments: Array.isArray(x.attachments) ? x.attachments : [] }))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }
  get(id) { const x = this.all().find(m => m.id === String(id)); if (!x) fail('Message not found.'); return { ...x, body: String(x._body || '').replace(/^# .*\n+(?:\*\*[^\n]*\n)*\n?/, '').trim() }; }
  // files: [{ name, text }]. Each .eml is one message; each .mbox may hold many. Messages already imported (same Message-ID) are skipped.
  import(files, { entity = 'main', direction = '' } = {}) {
    if (!Array.isArray(files) || !files.length) fail('Choose one or more .eml or .mbox files.');
    const seen = new Set(this.all().map(m => m.message_id).filter(Boolean)), ids = new Set(this.all().map(m => m.id));
    let added = 0, skipped = 0, unreadable = 0;
    for (const f of files) {
      const text = String(f.text || '');
      if (text.length > MAX_TEXT * 5) fail(`${f.name} is too large.`);
      const raws = /\.mbox$/i.test(f.name || '') || /^From [^\n]*\n/.test(text) ? splitMbox(text) : [text];
      for (const raw of raws) {
        const m = parseEmail(raw);
        if (!m) { unreadable++; continue; }
        if (m.message_id && seen.has(m.message_id)) { skipped++; continue; }
        const base = `${(m.date || today()).slice(0, 10)} ${m.subject}`.slice(0, 120);
        let id = base, n = 2; while (ids.has(id)) id = `${base} ${n++}`;
        ids.add(id); if (m.message_id) seen.add(m.message_id);
        const { body, ...rec } = m;
        const note = `# ${m.subject}\n\n**From:** ${m.from}\n**To:** ${m.to}\n${m.cc ? `**Cc:** ${m.cc}\n` : ''}**Date:** ${m.date}\n${m.attachments.length ? `**Attachments (not imported):** ${m.attachments.join(', ')}\n` : ''}\n${body}\n`;
        this.s.save(FOLDER, { id, ...rec, entity, direction: ['received', 'sent'].includes(direction) ? direction : '', imported: today(), tags: ['church-cms/correspondence'] },
          `${(m.date || today()).slice(0, 4)}/${fileSafe(id)}.md`, note);
        added++;
      }
    }
    return { added, skipped, unreadable };
  }
  remove(id) { if (!this.s.remove(FOLDER, id)) fail('Message not found.'); return { ok: true }; }
}

// ---------- Vault browser (read only) ----------
const TEXT = new Set(['.md', '.txt']);
const hidden = n => n.startsWith('.') || n === 'node_modules';
class VaultBrowser {
  constructor(root, excluded = () => false) { this.root = fs.realpathSync(root); this.excluded = excluded; }
  resolve(rel) {
    const full = path.resolve(this.root, String(rel || '').replace(/^[\\/]+/, ''));
    const real = fs.existsSync(full) ? fs.realpathSync(full) : full;
    if (real !== this.root && !real.startsWith(this.root + path.sep)) fail('That path is outside the vault.');
    if (this.excluded(real)) fail('That folder is not shown.');
    if (path.relative(this.root, real).split(path.sep).some(hidden)) fail('That folder is not shown.');
    return real;
  }
  rel(full) { return path.relative(this.root, full).split(path.sep).join('/'); }
  list(rel) {
    const dir = this.resolve(rel);
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) fail('Folder not found.');
    const items = fs.readdirSync(dir, { withFileTypes: true }).filter(d => !hidden(d.name) && !this.excluded(path.join(dir, d.name))).map(d => {
      const full = path.join(dir, d.name); let st; try { st = fs.statSync(full); } catch { return null; }
      return { name: d.name, path: this.rel(full), folder: st.isDirectory(), size: st.isDirectory() ? 0 : st.size, modified: st.mtime.toISOString().slice(0, 10) };
    }).filter(Boolean).sort((a, b) => (b.folder - a.folder) || a.name.localeCompare(b.name, undefined, { numeric: true }));
    return { path: this.rel(dir), items };
  }
  read(rel) {
    const f = this.resolve(rel);
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) fail('File not found.');
    const st = fs.statSync(f), ext = path.extname(f).toLowerCase();
    const info = { path: this.rel(f), name: path.basename(f), size: st.size, modified: st.mtime.toISOString().slice(0, 16).replace('T', ' '), ext };
    if (!TEXT.has(ext)) return { ...info, text: null };
    if (st.size > 2 * 1024 * 1024) return { ...info, text: null, too_large: true };
    return { ...info, text: fs.readFileSync(f, 'utf8') };
  }
  // Notes and text files whose name or words contain every search word. Stops after 100 matches or 20,000 files.
  search(q) {
    const words = String(q || '').toLowerCase().split(/\s+/).filter(w => w.length > 1).slice(0, 8);
    if (!words.length) fail('Type at least one word of two letters or more.');
    const out = []; let seen = 0;
    const walk = dir => {
      let list; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const d of list) {
        if (out.length >= 100 || seen >= 20000) return;
        if (hidden(d.name)) continue;
        const full = path.join(dir, d.name);
        if (this.excluded(full)) continue;
        if (d.isDirectory()) { walk(full); continue; }
        if (!TEXT.has(path.extname(d.name).toLowerCase())) continue;
        seen++;
        let text = ''; try { if (fs.statSync(full).size <= 2 * 1024 * 1024) text = fs.readFileSync(full, 'utf8'); } catch { continue; }
        const hay = (d.name + '\n' + text).toLowerCase();
        if (!words.every(w => hay.includes(w))) continue;
        // The preview leaves out the note's properties block and Markdown marks.
        const plain = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').replace(/```[\s\S]*?```/g, ' ').replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2').replace(/[#*_>`|]+/g, ' ');
        const at = plain.toLowerCase().indexOf(words[0]);
        out.push({ path: this.rel(full), name: d.name, snippet: at < 0 ? '' : plain.slice(Math.max(0, at - 80), at + 160).replace(/\s+/g, ' ').trim() });
      }
    };
    walk(this.root);
    return { results: out, searched: seen, more: out.length >= 100 || seen >= 20000 };
  }
}

module.exports = { parseIcs, importIcs, parseEmail, splitMbox, Correspondence, VaultBrowser };
