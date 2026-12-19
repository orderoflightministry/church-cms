// Contact history and pastoral care: each visit, call, letter, counseling session or prayer request is a dated
// note linked to the person, with an optional follow-up date. In a numbered vault the notes are kept in the
// church's 437. PASTORAL CARE folder, which should stay confidential.
const { fileSafe } = require('./store');
const { BookError, today, addDays } = require('./books');

const FOLDER = 'Care Log';
const KINDS = ['visit', 'phone call', 'email or message', 'letter or card', 'counseling', 'hospital visit', 'home visit', 'prayer request', 'other'];
const fail = msg => { throw new BookError(msg); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

class Care {
  constructor(store, books) { this.s = store; this.b = books; }

  entries({ contact } = {}) {
    return this.s.list(FOLDER).map(e => ({ ...e, contact: String(e.contact || ''), done: e.done === true || e.done === 'true', private: e.private === true || e.private === 'true' }))
      .filter(e => !contact || e.contact === String(contact))
      .sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  }
  entry(id) { return this.entries().find(e => e.id === String(id)); }

  // Follow-ups not yet done, soonest first, flagged when overdue.
  followUps() {
    const t = today();
    return this.entries().filter(e => e.follow_up && !e.done).map(e => ({ ...e, overdue: e.follow_up < t, soon: e.follow_up <= addDays(t, 7) }))
      .sort((a, b) => a.follow_up.localeCompare(b.follow_up));
  }

  save(input, originalId) {
    const existing = originalId ? this.entry(originalId) : null;
    if (originalId && !existing) fail('Entry not found.');
    const c = this.b.contact(input.contact);
    if (!c) fail('Choose the person.');
    if (!isDate(input.date)) fail('Enter the date.');
    if (input.follow_up && !isDate(input.follow_up)) fail('Enter the follow-up date as a date.');
    const kind = KINDS.includes(input.kind) ? input.kind : 'other';
    const summary = String(input.summary || '').trim();
    if (!summary) fail('Write a short summary.');
    const id = existing ? existing.id : this.newId(input.date, c.name, kind);
    const e = { id, date: input.date, contact: c.id, kind, by: String(input.by || ''), summary, follow_up: input.follow_up || '', done: input.done === true || input.done === 'true' || input.done === 'on',
      private: input.private === true || input.private === 'true' || input.private === 'on', created: existing?.created || new Date().toISOString() };
    const details = String(input.details ?? existing?.details ?? '');
    const body = `# ${c.name}: ${kind}, ${e.date}\n\nPerson: ${this.b.link(c, c.name, false)}${e.by ? ` · By: ${e.by}` : ''}${e.follow_up ? ` · Follow up: ${e.follow_up}${e.done ? ' (done)' : ''}` : ''}${e.private ? '\n\n> [!warning] Confidential' : ''}\n\n${summary}\n${details ? `\n${details}\n` : ''}`;
    return this.s.save(FOLDER, { ...e, details, tags: ['church-cms/care', `church-cms/care/${kind.replace(/\s+/g, '-')}`] }, `${e.date.slice(0, 4)}/${fileSafe(id)}.md`, body);
  }
  newId(date, name, kind) {
    const base = `${date} ${name}, ${kind}`;
    let id = base, i = 2;
    while (this.entry(id)) id = `${base} ${i++}`;
    return id;
  }
  setDone(id, done) {
    const e = this.entry(id);
    if (!e) fail('Entry not found.');
    return this.save({ ...e, done }, e.id);
  }
  remove(id) { if (!this.s.remove(FOLDER, id)) fail('Entry not found.'); }
}

module.exports = { Care, KINDS, FOLDER };
