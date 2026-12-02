// Volunteers: shifts people sign up for, the hours they serve, and each volunteer's clearances
// (background check and safety training). A shift is a note listing who signed up and, afterwards,
// who served and for how long. Clearances are kept on the person's own note in People.
// Volunteer hours are not booked in the accounts: under GAAP only specialized services are recorded as gifts.
const path = require('path');
const { fileSafe } = require('./store');
const { BookError, today, addDays } = require('./books');

const FOLDER = 'Volunteers/Shifts';
const fail = msg => { throw new BookError(msg); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const isTime = s => !s || /^\d{1,2}:\d{2}$/.test(String(s));
const num = (v, d = 0) => (v === '' || v === undefined || v === null || isNaN(Number(v)) ? d : Number(v));
const esc = s => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const CLEARANCE = ['background_check', 'background_expires', 'safety_training', 'safety_expires', 'volunteer_notes'];

// Length of a shift in hours from its start and end times.
function length(start, end) {
  if (!start || !end) return 0;
  const m = t => { const [h, mi] = t.split(':').map(Number); return h * 60 + mi; };
  let d = m(end) - m(start);
  if (d < 0) d += 24 * 60;
  return Math.round(d / 15) / 4;
}

class Volunteers {
  constructor(store, books) { this.s = store; this.b = books; }

  shifts() {
    return this.s.list(FOLDER).map(sh => ({ ...sh, needed: num(sh.needed, 1), people: (sh.people || []).map(p => ({ contact: String(p.contact), served: p.served === true || p.served === 'true', hours: num(p.hours) })) }))
      .sort((a, b) => (a.date + (a.start || '') + a.id).localeCompare(b.date + (b.start || '') + b.id));
  }
  shift(id) { return this.shifts().find(s => s.id === String(id)); }

  // Save a shift. With repeat_weeks, the same shift is also created for that many following weeks.
  saveShift(input, originalId) {
    const existing = originalId ? this.shift(originalId) : null;
    if (originalId && !existing) fail('Shift not found.');
    const role = String(input.role || '').trim();
    if (!role) fail('What is the job? Enter the role, such as Greeter or Kitchen prep.');
    if (!isDate(input.date)) fail('Enter the date.');
    if (!isTime(input.start) || !isTime(input.end)) fail('Enter times as hours and minutes, such as 09:30.');
    const program = input.program ? String(input.program) : '';
    if (program && !this.b.program(program)) fail('Unknown ministry.');
    const base = { role, start: input.start || '', end: input.end || '', program, location: String(input.location || ''), needed: Math.max(1, Math.round(num(input.needed, 1))), notes: String(input.notes || '') };
    const make = (date, people) => this.write({ id: existing && date === input.date ? existing.id : this.newId(date, role), date, ...base, people, created: existing?.created || new Date().toISOString() });
    const first = make(input.date, existing ? existing.people : []);
    const weeks = existing ? 0 : Math.min(52, Math.max(0, Math.round(num(input.repeat_weeks))));
    for (let w = 1; w <= weeks; w++) make(addDays(input.date, 7 * w), []);
    return first;
  }
  newId(date, role) {
    const base = `${date} ${role}`;
    let id = base, i = 2;
    while (this.shift(id)) id = `${base} ${i++}`;
    return id;
  }

  deleteShift(id) {
    const sh = this.shift(id);
    if (!sh) fail('Shift not found.');
    if (sh.people.some(p => p.served)) fail('Hours were recorded for this shift. Clear them before deleting it.');
    this.s.remove(FOLDER, sh.id);
  }

  signUp(id, contactId) {
    const sh = this.shift(id);
    if (!sh) fail('Shift not found.');
    const c = this.b.contact(contactId);
    if (!c) fail('Choose a person.');
    if (sh.people.some(p => p.contact === c.id)) fail(`${c.name} is already signed up.`);
    sh.people.push({ contact: c.id, served: false, hours: 0 });
    return this.write(sh);
  }
  drop(id, contactId) {
    const sh = this.shift(id);
    if (!sh) fail('Shift not found.');
    sh.people = sh.people.filter(p => p.contact !== String(contactId));
    return this.write(sh);
  }

  // After the shift: who served and for how long (blank hours means the shift's full length).
  record(id, rows) {
    const sh = this.shift(id);
    if (!sh) fail('Shift not found.');
    const full = length(sh.start, sh.end);
    const by = new Map((rows || []).map(r => [String(r.contact), r]));
    sh.people = sh.people.map(p => {
      const r = by.get(p.contact);
      if (!r) return p;
      const served = r.served === true || r.served === 'true' || r.served === 'on';
      const hours = served ? (r.hours === '' || r.hours === undefined ? full : num(r.hours)) : 0;
      if (hours < 0 || hours > 24) fail('Hours must be between 0 and 24.');
      return { ...p, served, hours };
    });
    return this.write(sh);
  }

  // Hours served, by person and by ministry, within a date range.
  hours({ from, to } = {}) {
    const byPerson = new Map(), byProgram = new Map();
    let total = 0, shifts = 0;
    for (const sh of this.shifts()) {
      if (from && sh.date < from) continue;
      if (to && sh.date > to) continue;
      let any = false;
      for (const p of sh.people) {
        if (!p.served) continue;
        any = true; total += p.hours;
        const per = byPerson.get(p.contact) || { contact: p.contact, name: this.b.contact(p.contact)?.name || p.contact, hours: 0, shifts: 0 };
        per.hours += p.hours; per.shifts++; byPerson.set(p.contact, per);
        const key = sh.program || '';
        byProgram.set(key, (byProgram.get(key) || 0) + p.hours);
      }
      if (any) shifts++;
    }
    return {
      total, shifts,
      people: [...byPerson.values()].sort((a, b) => b.hours - a.hours),
      programs: [...byProgram.entries()].map(([program, hours]) => ({ program, name: program ? this.b.program(program)?.name || program : 'No ministry', hours })).sort((a, b) => b.hours - a.hours),
    };
  }

  // Everyone who has served, signed up or has a clearance on file, with clearance status.
  volunteers() {
    const t = today();
    const soon = addDays(t, 45);
    const shifts = this.shifts();
    return this.b.contacts().map(c => {
      const mine = shifts.filter(sh => sh.people.some(p => p.contact === c.id));
      const served = mine.flatMap(sh => sh.people.filter(p => p.contact === c.id && p.served));
      const status = k => !c[k] ? 'missing' : c[k] < t ? 'expired' : c[k] <= soon ? 'expiring' : 'current';
      return {
        id: c.id, name: c.name, email: c.email, phone: c.phone || c.mobile, ...Object.fromEntries(CLEARANCE.map(k => [k, c[k] || ''])),
        background: c.background_check ? (c.background_expires ? status('background_expires') : 'current') : 'missing',
        training: c.safety_training ? (c.safety_expires ? status('safety_expires') : 'current') : 'missing',
        hours: served.reduce((s, p) => s + p.hours, 0), upcoming: mine.filter(sh => sh.date >= t).length,
        volunteer: !!(mine.length || c.background_check || c.safety_training || /volunteer/i.test(c.roles || '')),
      };
    }).filter(v => v.volunteer);
  }

  // Background check and safety training dates on the person's note.
  saveClearance(contactId, input) {
    const c = this.b.contact(contactId);
    if (!c) fail('Person not found.');
    for (const k of ['background_check', 'background_expires', 'safety_training', 'safety_expires']) if (input[k] && !isDate(input[k])) fail('Enter dates as year-month-day.');
    const rec = { ...c };
    for (const k of CLEARANCE) if (input[k] !== undefined) rec[k] = String(input[k] || '');
    return this.s.save('Contacts', rec, path.basename(c._file), '');
  }

  write(sh) {
    const names = id => { const c = this.b.contact(id); return c ? this.b.link(c, c.name) : id; };
    const full = length(sh.start, sh.end);
    const body = `# ${sh.role}, ${sh.date}\n\n${sh.start ? `${sh.start}${sh.end ? ' to ' + sh.end : ''}` : 'Time not set'}${full ? ` (${full} hours)` : ''}${sh.location ? ` · ${esc(sh.location)}` : ''}${sh.program ? ` · Ministry: ${this.b.link(this.b.program(sh.program) || { id: sh.program }, this.b.program(sh.program)?.name || sh.program, false)}` : ''}\n\n`
      + `Volunteers needed: ${sh.needed} · Signed up: ${sh.people.length}\n\n`
      + (sh.people.length ? `| Volunteer | Served | Hours |\n|---|---|---:|\n${sh.people.map(p => `| ${names(p.contact)} | ${p.served ? 'yes' : ''} | ${p.served ? p.hours : ''} |`).join('\n')}\n` : 'No one signed up yet.\n')
      + (sh.notes ? `\n${sh.notes}\n` : '');
    return this.s.save(FOLDER, { ...sh, tags: ['church-cms/volunteer-shift'] }, `${sh.date.slice(0, 4)}/${fileSafe(sh.id)}.md`, body);
  }
}

module.exports = { Volunteers, length, FOLDER: FOLDER };
