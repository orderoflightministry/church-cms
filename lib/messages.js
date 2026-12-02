// Messaging: texts and emails to members, a ministry, an event's sign-ups or chosen people; event reminders;
// and birthday and anniversary wishes sent on the day. Every send is saved as a note listing who it reached.
// People marked "no texts" or "no email" on their record are always skipped.
const { fileSafe } = require('./store');
const { BookError, today, addDays } = require('./books');
const { sendText, sendEmails, sendPush } = require('./mailer');
const { postChat } = require('./chat');
const wordpress = require('./wordpress');

const FOLDER = 'Messages';
const fail = msg => { throw new BookError(msg); };
const NOT_PEOPLE = ['vendor', 'customer', 'organization'];
const GONE = /deceased|inactive|removed|former|transferred/i;
const DEFAULTS = {
  birthday_message: 'Happy birthday, {first_name}! Your family at {church} is thankful for you and praying God blesses your year.',
  anniversary_message: 'Happy anniversary, {first_name}! {church} celebrates with you today.',
  event_reminder_message: 'Reminder from {church}: {event} is on {when}{at_location}. See you there!',
};
const first = name => String(name || '').trim().split(/\s+/)[0] || '';
const localNow = () => { const d = new Date(); return { date: today(), hour: d.getHours(), time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }; };
// Month and day a yearly date falls on this year (February 29 is kept on February 28 in other years).
const thisYear = (date, year) => {
  const md = String(date || '').slice(5, 10);
  if (!/^\d{2}-\d{2}$/.test(md)) return '';
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return `${year}-${md === '02-29' && !leap ? '02-28' : md}`;
};

class Messages {
  // config() returns the sending accounts from config.json; they are never stored in the vault.
  constructor(store, books, events, config) { this.s = store; this.b = books; this.ev = events; this.config = config; }

  // Settings with the default wording filled in wherever a message was left blank.
  settings() { const s = this.s.readSettings(); for (const k in DEFAULTS) if (!s[k]) s[k] = DEFAULTS[k]; return s; }
  ready() {
    const c = this.config();
    return { text: !!(c.twilio_sid && c.twilio_token && (c.twilio_from || c.twilio_service)), email: !!(c.smtp_host && (c.smtp_from || c.smtp_user)),
      push: !!(c.onesignal_app_id && c.onesignal_key), app: !!(c.wp_url && c.wp_drma_key), chat: !!c.chat_webhook };
  }

  log() { return this.s.list(FOLDER).filter(m => m.kind !== 'wishes-log').sort((a, b) => String(b.sent_at).localeCompare(String(a.sent_at))); }
  entry(id) { return this.log().find(m => m.id === String(id)); }

  people() { return this.b.contacts().filter(c => !NOT_PEOPLE.includes(c.kind) && !GONE.test(c.membership_status || '')); }

  // Recipients for a group: everyone, members, a ministry, a household, an event's registrations, or chosen people.
  recipients(to) {
    const t = to || {};
    const pick = cs => cs.map(c => ({ name: c.name, contact: c.id, email: c.email, mobile: c.mobile || c.phone, no_texts: !!c.no_texts && c.no_texts !== 'false', no_email: !!c.no_email && c.no_email !== 'false', member_id: c.member_id }));
    switch (t.group) {
      case 'everyone': return pick(this.people());
      case 'members': return pick(this.people().filter(c => c.kind === 'member'));
      case 'ministry': return pick(this.people().filter(c => (c.programs || []).includes(String(t.id))));
      case 'household': return pick(this.people().filter(c => (c.household || '') === String(t.id)));
      case 'event': { const e = this.ev.event(t.id); if (!e) fail('Event not found.'); return this.ev.contactsFor(e); }
      case 'people': return pick((t.ids || []).map(id => this.b.contact(id)).filter(Boolean));
      case 'officers': {
        // Current officers and directors (of the church, or of one entity), each once, with the email and phone on their officer record.
        if (!this.org) fail('Officers are not available.');
        const seen = new Set();
        return this.org.officers().filter(o => o.current && (!t.id || o.entity === String(t.id))).filter(o => { const k = o.person || o.display.toLowerCase(); return !seen.has(k) && seen.add(k); })
          .map(o => { const c = o.person ? this.b.contact(o.person) : null;
            return { name: o.display, contact: c ? c.id : '', email: o.email_shown, mobile: o.phone_shown, no_texts: !!c?.no_texts && c.no_texts !== 'false', no_email: !!c?.no_email && c.no_email !== 'false', member_id: o.member_id_shown }; });
      }
      default: fail('Choose who to send to.');
    }
  }

  fill(template, r, extra = {}) {
    const s = this.s.readSettings();
    const vals = { first_name: first(r.name), name: r.name, church: s.name || '', member_id: r.member_id || '', ...extra };
    return String(template || '').replace(/\{(\w+)\}/g, (m, k) => k in vals ? vals[k] : m);
  }

  // Send a message now. channel: text, email, or both (each person gets whichever they can receive).
  // push: also send it as an app notification to everyone with the members app. news: also post it on the app's Home tab.
  // channel 'app' sends nothing to individuals, only the notification and news post.
  async send({ channel = 'email', subject = '', body = '', to, kind = 'message', extra = () => ({}), title, push = false, news = false, chat = false }) {
    const ready = this.ready();
    if (!String(body).trim()) fail('Write the message.');
    if (channel === 'chat') { const results = []; await this.sendChat({ subject, body, results }); return this.record({ kind, channel: 'officers\' chat', subject, body, title, results }); }
    if (channel === 'app') return this.sendApp({ subject, body, kind, title, push: push || !news, news, results: [] });
    if ((channel === 'email' || channel === 'both' || push || news) && !subject.trim()) fail(push || news ? 'Add a subject: it is the title of the app notification and news post.' : 'Add a subject for the email.');
    const wantText = channel === 'text' || channel === 'both', wantEmail = channel === 'email' || channel === 'both';
    if (wantText && !ready.text && !(wantEmail && ready.email)) fail('Texting is not set up yet. Add the Twilio account in Messages, Set up.');
    if (wantEmail && !ready.email && !(wantText && ready.text)) fail('Email is not set up yet. Add the mail server in Messages, Set up.');
    const list = Array.isArray(to) ? to : this.recipients(to);
    if (!list.length) fail('No one is in that group.');
    const results = [], emails = [];
    const cfg = this.config();
    for (const r of list) {
      const x = extra(r);
      const textBody = this.fill(body, r, x);
      let reached = false;
      if (wantText && ready.text) {
        if (r.no_texts) results.push({ name: r.name, contact: r.contact, via: 'text', to: '', ok: false, error: 'asked for no texts' });
        else if (!r.mobile) { if (!wantEmail) results.push({ name: r.name, contact: r.contact, via: 'text', to: '', ok: false, error: 'no mobile number' }); }
        else {
          try { await sendText(cfg, r.mobile, textBody); results.push({ name: r.name, contact: r.contact, via: 'text', to: r.mobile, ok: true }); reached = true; }
          catch (e) { results.push({ name: r.name, contact: r.contact, via: 'text', to: r.mobile, ok: false, error: e.message }); }
        }
      }
      if (wantEmail && ready.email && !(channel === 'both' && reached)) {
        if (r.no_email) results.push({ name: r.name, contact: r.contact, via: 'email', to: '', ok: false, error: 'asked for no email' });
        else if (!r.email) results.push({ name: r.name, contact: r.contact, via: 'email', to: '', ok: false, error: wantText ? 'no mobile number or email' : 'no email address' });
        else emails.push({ r, msg: { to: r.email, subject: this.fill(subject, r, x), text: textBody } });
      }
    }
    if (emails.length) {
      let out;
      try { out = await sendEmails(cfg, emails.map(e => e.msg)); } catch (e) { out = emails.map(() => ({ ok: false, error: e.message })); }
      emails.forEach((e, i) => results.push({ name: e.r.name, contact: e.r.contact, via: 'email', to: e.r.email, ok: out[i].ok, error: out[i].error || '' }));
    }
    if (chat) await this.sendChat({ subject, body, results });
    if (push || news) return this.sendApp({ subject, body, kind, title, push, news, results, channel: channel + (chat ? ' + chat' : '') });
    return this.record({ kind, channel: channel + (chat ? ' + chat' : ''), subject, body, title, results });
  }

  // Also post the message in the officers' chat (Slack, Teams, Discord or Google Chat).
  async sendChat({ subject, body, results }) {
    if (!this.ready().chat) fail("The officers' chat is not set up yet. Add the webhook in Messages, Set up.");
    const text = `${subject ? `*${subject}*\n` : ''}${this.fill(body, { name: '', member_id: '' }).replace(/\{first_name\}/g, '').replace(/^(Hi|Hello|Dear)\s*,\s*/i, '')}`;
    try { const r = await postChat(this.config(), text); results.push({ name: `Officers' chat (${r.app})`, contact: '', via: 'chat', to: '', ok: true }); }
    catch (e) { results.push({ name: "Officers' chat", contact: '', via: 'chat', to: '', ok: false, error: e.message }); }
  }

  async sendApp({ subject, body, kind, title, push, news, results, channel = 'app' }) {
    const cfg = this.config();
    if (!subject.trim()) fail('Add a subject: it is the title of the app notification and news post.');
    if (push && !this.ready().push) fail('App notifications are not set up yet. Add the OneSignal App ID and API key in Messages, Set up.');
    if (news && !this.ready().app) fail('The members app is not connected yet. Add the DRMA connection key in Messages, Set up.');
    const s = this.s.readSettings();
    const text = this.fill(body, { name: '', member_id: '' }).replace(/\{first_name\}/g, '');
    let url = '';
    if (news) {
      try { const r = await wordpress.appNews(cfg, subject, text); url = r.url || ''; results.push({ name: 'News on the members app', contact: '', via: 'app news', to: url, ok: true }); }
      catch (e) { results.push({ name: 'News on the members app', contact: '', via: 'app news', to: '', ok: false, error: e.message }); }
    }
    if (push) {
      try { await sendPush(cfg, { title: subject || s.name || 'News', body: text, url: url || (cfg.wp_url ? String(cfg.wp_url).replace(/\/+$/, '') + '/app/' : '') }); results.push({ name: 'Everyone with the app', contact: '', via: 'app notification', to: '', ok: true }); }
      catch (e) { results.push({ name: 'Everyone with the app', contact: '', via: 'app notification', to: '', ok: false, error: e.message }); }
    }
    return this.record({ kind, channel: channel + (push ? ' + notification' : '') + (news ? ' + news' : ''), subject, body, title, results });
  }

  record({ kind, channel, subject, body, title, results }) {
    const now = localNow();
    const label = title || subject || String(body).slice(0, 40);
    let id = `${now.date} ${now.time.replace(':', '')} ${label}`.trim(), i = 2;
    while (this.entry(id)) id = `${now.date} ${now.time.replace(':', '')} ${label} ${i++}`;
    const ok = results.filter(r => r.ok).length;
    const md = `# ${label}\n\n${now.date} ${now.time} · ${kind} · by ${channel} · reached ${ok} of ${results.length}\n\n${subject ? `**${subject}**\n\n` : ''}${body}\n\n`
      + `| Name | By | To | Sent |\n|---|---|---|---|\n${results.map(r => `| ${r.contact && this.b.contact(r.contact) ? this.b.link(this.b.contact(r.contact), r.name) : String(r.name).replace(/\|/g, '/')} | ${r.via} | ${r.to || ''} | ${r.ok ? 'yes' : 'no: ' + String(r.error || '').replace(/\|/g, '/')} |`).join('\n')}\n`;
    return this.s.save(FOLDER, { id, kind, channel, subject, body, sent_at: `${now.date}T${now.time}`, sent_by: require('os').userInfo().username, reached: ok, total: results.length, results, tags: ['church-cms/message'] },
      `${now.date.slice(0, 4)}/${fileSafe(id)}.md`, md);
  }

  // ---------- birthdays and anniversaries ----------
  upcoming(days = 14) {
    const t = today(), end = addDays(t, days), year = Number(t.slice(0, 4));
    const out = [];
    for (const c of this.people()) for (const [k, what] of [['birthday', 'Birthday'], ['anniversary', 'Anniversary']]) {
      if (!c[k]) continue;
      for (const y of [year, year + 1]) {
        const d = thisYear(c[k], y);
        if (d && d >= t && d <= end) out.push({ contact: c.id, name: c.name, what, date: d, years: Number(c[k].slice(0, 4)) > 1800 ? y - Number(c[k].slice(0, 4)) : '' });
      }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  }

  wishesLog(year) {
    const id = `Wishes ${year}`;
    return this.s.get(FOLDER, id) || { id, kind: 'wishes-log', sent: [] };
  }

  // Sends today's birthday and anniversary wishes once, after the hour set in Settings.
  async sendWishes() {
    const s = this.settings();
    // On unless turned off in Messages, Birthdays and reminders (nothing goes out until texting or email is set up).
    if (s.wishes_on === false || s.wishes_on === 'false') return [];
    const now = localNow();
    if (now.hour < Number(s.wishes_hour ?? 9)) return [];
    const ready = this.ready();
    const channel = s.wishes_channel || 'both';
    if (!ready.text && !ready.email) return [];
    const year = Number(now.date.slice(0, 4));
    const log = this.wishesLog(year);
    const sent = new Set(log.sent || []);
    const done = [];
    for (const c of this.people()) for (const [k, tmpl, title] of [['birthday', s.birthday_message, 'Birthday wishes'], ['anniversary', s.anniversary_message, 'Anniversary wishes']]) {
      if (!c[k] || thisYear(c[k], year) !== now.date) continue;
      const key = `${c.id}|${k}|${now.date}`;
      if (sent.has(key)) continue;
      const r = this.recipients({ group: 'people', ids: [c.id] });
      try {
        const m = await this.send({ channel, subject: k === 'birthday' ? `Happy birthday, ${first(c.name)}!` : `Happy anniversary, ${first(c.name)}!`, body: tmpl, to: r, kind: k, title: `${title}, ${c.name}` });
        done.push(m);
      } catch (e) { done.push({ error: e.message, name: c.name }); }
      sent.add(key);
    }
    if (done.length) this.s.save(FOLDER, { ...log, sent: [...sent], tags: ['church-cms/message'] }, `${year}/${fileSafe(log.id)}.md`, `# Birthday and anniversary wishes sent in ${year}\n\nDRMA™ keeps this list so no one gets the same wish twice.\n`);
    return done;
  }

  // ---------- event reminders ----------
  async sendReminders() {
    const ready = this.ready();
    if (!ready.text && !ready.email) return [];
    const s = this.settings();
    const done = [];
    for (const e of this.ev.dueReminders()) {
      const at = e.location ? ` at ${e.location}` : '';
      try {
        done.push(await this.send({ channel: s.reminder_channel || 'both', subject: `Reminder: ${e.title}`, body: s.event_reminder_message, to: this.ev.contactsFor(e), kind: 'event reminder', title: `Reminder, ${e.title}`,
          extra: () => ({ event: e.title, when: this.ev.when(e), location: e.location || '', at_location: at }) }));
      } catch (err) { done.push({ error: err.message, event: e.id }); }
      this.ev.markReminded(e.id, today());
    }
    return done;
  }

  async tick() {
    const out = [];
    try { out.push(...await this.sendReminders()); } catch (e) { console.error('event reminders:', e.message); }
    try { out.push(...await this.sendWishes()); } catch (e) { console.error('birthday wishes:', e.message); }
    return out;
  }
}

module.exports = { Messages, FOLDER, DEFAULTS, thisYear };
