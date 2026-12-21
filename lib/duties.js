// Recurring duties: a schedule register that queues one draft task per due occurrence, and an optional
// single background worker that drafts them with the local model. Drafts only: nothing is sent, published or written elsewhere.
// Ported from OrdoDesk v0.7 workflow.py. Times are local, written YYYY-MM-DDTHH:MM.
const { IccError, field, now, uid } = require('./council');

const pad = n => String(n).padStart(2, '0');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const localtime = () => { const d = new Date(); d.setSeconds(0, 0); return d; };
function parse(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(s || ''));
  if (!m) throw new IccError('Enter local date and time.');
  const [y, mo, da, h, mi] = m.slice(1).map(Number);
  const d = new Date(y, mo - 1, da, h, mi);
  if (y < 2000 || y > 2100 || d.getMonth() !== mo - 1 || d.getDate() !== da || h > 23 || mi > 59) throw new IccError('Enter local date and time.');
  return d;
}
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
function advance(d, f, anchor) {
  if (f === 'daily' || f === 'weekly') { const n = new Date(d); n.setDate(n.getDate() + (f === 'daily' ? 1 : 7)); return n; }
  const months = { monthly: 1, quarterly: 3, annual: 12 }[f];
  const total = d.getFullYear() * 12 + d.getMonth() + months, y = Math.floor(total / 12), m = total % 12;
  return new Date(y, m, Math.min(anchor, daysIn(y, m)), d.getHours(), d.getMinutes());
}

class Duties {
  constructor(c) {
    this.c = c; this.busy = false;
    this.duty = c.table('duty', { body: 'details' });
    this.revision = c.table('duty_revision', { body: 'body' });
    this.run = c.table('duty_run', { key: ['duty', 'scheduled'] });
  }
  state(e) {
    const tasks = new Map(this.c.t.task.all(t => t.entity === e).map(t => [t.id, t]));
    return { duties: this.duty.all(d => d.entity === e).sort((p, q) => (p.next_at < q.next_at ? -1 : p.next_at > q.next_at ? 1 : 0)),
      runs: this.run.all(r => r.entity === e && tasks.has(r.task)).sort((p, q) => (p.created < q.created ? 1 : -1))
        .map(r => { const t = tasks.get(r.task); return { ...r, title: t.title, recipient: t.recipient, status: t.status, result: t.result }; }) };
  }
  entities() { return [...new Set(this.duty.all().map(d => d.entity))]; }
  // Queues the due occurrences. After downtime, only the latest missed occurrence is queued, so the queue is never flooded.
  tick(entities = this.entities(), at = localtime()) {
    for (const e of entities) for (const d of this.duty.all(x => x.entity === e && x.active === 1 && x.next_at <= fmt(at))) {
      let due = parse(d.next_at), nxt = advance(due, d.frequency, d.anchor);
      if (d.frequency === 'daily' || d.frequency === 'weekly') {
        const interval = d.frequency === 'daily' ? 1 : 7;
        // Whole days between the two local times, as Python's timedelta floor division counts them.
        const steps = Math.floor(Math.round((at - due) / 60000) / (interval * 1440));
        due = new Date(due); due.setDate(due.getDate() + steps * interval); nxt = advance(due, d.frequency, d.anchor);
      } else while (nxt <= at) { due = nxt; nxt = advance(nxt, d.frequency, d.anchor); }
      const when = fmt(due), stamp = now();
      if (!this.run.get({ duty: d.id, scheduled: when })) {
        const key = uid();
        this.c.t.task.insert({ id: key, entity: e, meeting: '', sender: 'owner', recipient: d.agent, title: d.title, details: d.details + '\nScheduled occurrence (local): ' + when, status: 'approved', created: stamp, result: '' });
        this.run.insert({ id: uid(), entity: e, duty: d.id, scheduled: when, task: key, auto: d.auto, error: '', created: stamp });
      }
      this.duty.update(x => x.id === d.id, { next_at: fmt(nxt) });
    }
  }
  // One background draft at a time, and only while the local AI engine is running.
  async worker(entities = this.entities()) {
    if (!this.c.ai.running() || this.busy) return;
    this.busy = true;
    try {
      const duties = new Map(this.duty.all().map(d => [d.id, d]));
      const r = this.run.all(r => entities.includes(r.entity) && r.auto === 1 && r.error === '' && duties.get(r.duty)?.active === 1 && duties.get(r.duty)?.auto === 1
        && this.c.t.task.find(t => t.id === r.task && t.entity === r.entity)?.status === 'approved')[0];
      if (r) {
        try { await this.c.dispatch(r.entity, 'task-run', { id: r.task, model: duties.get(r.duty).model }); }
        catch (ex) { this.run.update(x => x.id === r.id, { error: String(ex.message || ex).slice(0, 500) }); }
      }
    } finally { this.busy = false; }
  }
  dispatch(e, op, d) {
    if (op === 'workflow-state') return this.state(e);
    if (op === 'workflow-tick') { this.tick([e]); return this.state(e); }
    if (op === 'workflow-create' || op === 'workflow-edit') {
      const a = d.agent; this.c.person(a);
      const f = field(d, 'frequency', 20);
      if (!['daily', 'weekly', 'monthly', 'quarterly', 'annual'].includes(f)) throw new IccError('Select frequency.');
      const start = parse(field(d, 'next_at', 16)), auto = d.auto === true, model = field(d, 'model', 120, false);
      if (d.consent !== true) throw new IccError('Authorize recurring draft tasks.');
      if (auto && !model) throw new IccError('Select local model for automatic drafts.');
      const title = field(d, 'title', 180), details = field(d, 'details', 5000);
      if (op === 'workflow-edit') {
        const old = this.duty.find(x => x.id === d.id && x.entity === e);
        if (!old) throw new IccError('Unknown duty.');
        if (old.agent !== a) throw new IccError('Create a new duty for a different agent.');
        const { seq, ...snap } = old;
        this.revision.insert({ id: uid(), entity: e, duty: old.id, created: now(), body: JSON.stringify(snap) });
        const anchor = old.next_at === fmt(start) && old.frequency === f ? old.anchor : start.getDate();
        this.duty.update(x => x.id === old.id && x.entity === e, { title, details, frequency: f, next_at: fmt(start), anchor, model, auto: auto ? 1 : 0 });
      } else this.duty.insert({ id: uid(), entity: e, agent: a, title, frequency: f, next_at: fmt(start), anchor: start.getDate(), model, auto: auto ? 1 : 0, active: 1, created: now(), details });
      return this.state(e);
    }
    if (op === 'workflow-pause' || op === 'workflow-resume') {
      if (!this.duty.update(x => x.entity === e && x.id === d.id, { active: op === 'workflow-resume' ? 1 : 0 })) throw new IccError('Unknown duty.');
      return this.state(e);
    }
    throw new IccError('Unknown workflow action.');
  }
  export(e) { return { duty: this.duty.all(r => r.entity === e), duty_run: this.run.all(r => r.entity === e), duty_revision: this.revision.all(r => r.entity === e) }; }
}

module.exports = { Duties, parse, advance, fmt };
