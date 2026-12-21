// Events calendar: services, classes, meetings and gatherings, each a note with who registered and who came.
// A repeating event is saved as one note per date, so each date has its own sign-up list.
// Registrations are members (linked to their note in People) or guests (name, email, mobile).
const { fileSafe } = require('./store');
const { BookError, today, addDays } = require('./books');

const FOLDER = 'Events';
const fail = msg => { throw new BookError(msg); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const isTime = s => !s || /^\d{1,2}:\d{2}$/.test(String(s));
const num = (v, d = 0) => (v === '' || v === undefined || v === null || isNaN(Number(v)) ? d : Number(v));
const yes = v => v === true || v === 'true' || v === 'on';
const esc = s => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const addMonths = (date, n) => {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
};

class Events {
  constructor(store, books) { this.s = store; this.b = books; }

  // Each corporation has its own events: 'main' is the church, the rest are sub-corporation ids. No entity given, all of them.
  all(entity) {
    return this.s.list(FOLDER).filter(e => !entity || String(e.entity || 'main') === entity).map(e => ({
      ...e, entity: String(e.entity || 'main'), title: String(e.title || e.id), capacity: num(e.capacity), registration: yes(e.registration), publish: yes(e.publish), all_day: yes(e.all_day),
      remind_days: e.remind_days === '' || e.remind_days === undefined ? '' : num(e.remind_days),
      registrations: (e.registrations || []).map(r => ({ ...r, contact: r.contact ? String(r.contact) : '', guests: num(r.guests), checked_in: yes(r.checked_in) })),
    })).map(e => ({ ...e, count: e.registrations.reduce((t, r) => t + 1 + r.guests, 0), attended: e.registrations.filter(r => r.checked_in).reduce((t, r) => t + 1 + r.guests, 0) }))
      .sort((a, b) => (a.date + (a.start || '') + a.id).localeCompare(b.date + (b.start || '') + b.id));
  }
  event(id) { return this.all().find(e => e.id === String(id)); }
  between(from, to, entity) { return this.all(entity).filter(e => (e.end_date || e.date) >= from && e.date <= to); }
  upcoming(days = 30) { const t = today(); return this.between(t, addDays(t, days)); }

  // Save an event. A new event can repeat weekly or monthly; each date becomes its own event.
  save(input, originalId) {
    const existing = originalId ? this.event(originalId) : null;
    if (originalId && !existing) fail('Event not found.');
    const title = String(input.title || '').trim();
    if (!title) fail('Give the event a name.');
    if (!isDate(input.date)) fail('Enter the date.');
    if (input.end_date && (!isDate(input.end_date) || input.end_date < input.date)) fail('The end date must be on or after the start date.');
    if (!isTime(input.start) || !isTime(input.end)) fail('Enter times as hours and minutes, such as 09:30.');
    const program = input.program ? String(input.program) : '';
    if (program && !this.b.program(program)) fail('Unknown ministry.');
    const remind = input.remind_days === '' || input.remind_days === undefined ? '' : Math.max(0, Math.round(num(input.remind_days)));
    const entity = existing ? existing.entity : input.entity && input.entity !== 'main' ? (this.b.entity(input.entity) || fail('Unknown corporation.')).id : 'main';
    const base = {
      entity, title, start: yes(input.all_day) ? '' : input.start || '', end: yes(input.all_day) ? '' : input.end || '', all_day: yes(input.all_day),
      location: String(input.location || ''), program, task: String(input.task || '').slice(0, 200), category: String(input.category || ''), description: String(input.description || ''),
      capacity: Math.max(0, Math.round(num(input.capacity))), registration: yes(input.registration), remind_days: remind, publish: entity === 'main' && yes(input.publish),
    };
    const span = input.end_date ? Math.round((Date.parse(input.end_date) - Date.parse(input.date)) / 864e5) : 0;
    const make = (date, keep) => this.write({
      id: keep ? existing.id : this.newId(date, title), date, end_date: span ? addDays(date, span) : '', ...base,
      registrations: keep ? existing.registrations : [], reminded: keep && existing.date === date ? existing.reminded || '' : '', wp_id: keep ? existing.wp_id || '' : '',
      created: keep ? existing.created : new Date().toISOString(),
    });
    const first = make(input.date, !!existing);
    const made = [first];
    const times = existing ? 0 : Math.min(52, Math.max(0, Math.round(num(input.repeat_count))));
    for (let i = 1; i <= times; i++) made.push(make(input.repeat === 'monthly' ? addMonths(input.date, i) : addDays(input.date, 7 * i), false));
    return { ...first, made: made.map(e => e.id) };
  }
  newId(date, title) {
    const base = `${date} ${title}`;
    let id = base, i = 2;
    while (this.event(id)) id = `${base} ${i++}`;
    return id;
  }
  remove(id) {
    const e = this.event(id);
    if (!e) fail('Event not found.');
    this.s.remove(FOLDER, e.id);
    return e;
  }

  // Sign someone up: a person in People, or a guest with a name and an email or mobile number.
  register(id, input) {
    const e = this.event(id);
    if (!e) fail('Event not found.');
    const guests = Math.max(0, Math.round(num(input.guests)));
    let r;
    if (input.contact) {
      const c = this.b.contact(input.contact);
      if (!c) fail('Person not found.');
      if (e.registrations.some(x => x.contact === c.id)) fail(`${c.name} is already registered.`);
      r = { contact: c.id, name: c.name, email: '', phone: '' };
    } else {
      const name = String(input.name || '').trim();
      if (!name) fail('Enter the name.');
      if (!input.email && !input.phone) fail('Enter an email or a mobile number, so reminders reach them.');
      if (e.registrations.some(x => !x.contact && x.name.toLowerCase() === name.toLowerCase())) fail(`${name} is already registered.`);
      r = { contact: '', name, email: String(input.email || '').trim(), phone: String(input.phone || '').trim() };
    }
    if (e.capacity && e.count + 1 + guests > e.capacity) fail(`This event is full (${e.count} of ${e.capacity} places taken).`);
    e.registrations.push({ ...r, guests, at: new Date().toISOString(), checked_in: false, source: String(input.source || 'DRMA') });
    return this.write(e);
  }
  unregister(id, index) {
    const e = this.event(id);
    if (!e) fail('Event not found.');
    if (!e.registrations[index]) fail('Registration not found.');
    e.registrations.splice(index, 1);
    return this.write(e);
  }
  checkIn(id, index, on = true) {
    const e = this.event(id);
    if (!e) fail('Event not found.');
    if (!e.registrations[index]) fail('Registration not found.');
    e.registrations[index].checked_in = !!on;
    return this.write(e);
  }
  // Check in by Member ID (typed, or read from the QR code on the ID card); people who didn't register are added.
  checkInMember(id, memberId) {
    const e = this.event(id);
    if (!e) fail('Event not found.');
    const key = String(memberId || '').trim().toLowerCase();
    const c = this.b.contacts().find(x => String(x.member_id || '').toLowerCase() === key || x.id.toLowerCase() === key);
    if (!c) fail(`No one has Member ID ${memberId}.`);
    const i = e.registrations.findIndex(r => r.contact === c.id);
    const already = i >= 0 && e.registrations[i].checked_in;
    if (i >= 0) e.registrations[i].checked_in = true;
    else e.registrations.push({ contact: c.id, name: c.name, email: '', phone: '', guests: 0, at: new Date().toISOString(), checked_in: true, source: 'check-in' });
    this.write(e);
    return { name: c.name, already };
  }
  markReminded(id, date) { const e = this.event(id); if (e) { e.reminded = date; this.write(e); } }
  setWpId(id, wpId) { const e = this.event(id); if (e) { e.wp_id = String(wpId); this.write(e); } }

  // Events whose reminder is due today: registration on, reminder days set, not yet sent, and still ahead.
  dueReminders(t = today()) {
    return this.all().filter(e => e.remind_days !== '' && !e.reminded && e.registrations.length && e.date >= t && addDays(e.date, -e.remind_days) <= t);
  }

  // Who to contact about an event: each registration with the person's current email and mobile.
  contactsFor(e) {
    return e.registrations.map(r => {
      const c = r.contact ? this.b.contact(r.contact) : null;
      return { name: c?.name || r.name, contact: c?.id || '', email: c ? c.email : r.email, mobile: c ? c.mobile || c.phone : r.phone, no_texts: !!c?.no_texts, no_email: !!c?.no_email };
    });
  }

  when(e) {
    const days = e.end_date && e.end_date !== e.date ? `${e.date} to ${e.end_date}` : e.date;
    return e.all_day || !e.start ? days : `${days}, ${e.start}${e.end ? ' to ' + e.end : ''}`;
  }

  write(e) {
    const who = r => r.contact ? (() => { const c = this.b.contact(r.contact); return c ? this.b.link(c, c.name) : esc(r.name); })() : esc(r.name);
    const count = e.registrations.reduce((t, r) => t + 1 + num(r.guests), 0);
    const body = `# ${e.title}\n\n${this.when(e)}${e.location ? ` · ${esc(e.location)}` : ''}${e.program ? ` · Ministry: ${this.b.link(this.b.program(e.program) || { id: e.program }, this.b.program(e.program)?.name || e.program, false)}` : ''}\n\n`
      + (e.description ? `${e.description}\n\n` : '')
      + (e.registration || e.registrations.length ? `## Registered (${count}${e.capacity ? ` of ${e.capacity}` : ''})\n\n`
        + (e.registrations.length ? `| Name | Guests | Came |\n|---|---:|---|\n${e.registrations.map(r => `| ${who(r)} | ${r.guests || ''} | ${r.checked_in ? 'yes' : ''} |`).join('\n')}\n` : 'No one yet.\n') : '');
    const { count: _c, attended: _a, made: _m, ...rec } = e;
    return this.s.save(FOLDER, { ...rec, tags: ['church-cms/event'] }, `${e.date.slice(0, 4)}/${fileSafe(e.id)}.md`, body);
  }
}

module.exports = { Events, FOLDER, addMonths };
