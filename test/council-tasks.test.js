// Approved Council tasks become Officer Tasks, and token awards for Officer Tasks go to the officer, each person seeing their own.
// Fictional records only: the demonstration vault, built in a temporary folder.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build } = require('../lib/demo');
const { Org } = require('../lib/org');
const { Tasks } = require('../lib/tasks');
const { Council } = require('../lib/council');
const { Tokens } = require('../lib/tokens');

const ROOT = path.join(__dirname, '..', 'public', 'personnel', 'registry');
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-ct-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

class FakeAI { constructor() { this.on = false; } running() { return this.on; } async ask(model, prompt) { if (!this.on) throw new Error('engine stopped'); return { model: 'test', answer: 'Fictional draft' }; } }
function setup(t) {
  const dir = tmp(t);
  const { store, books } = build(path.join(dir, 'demo'));
  const org = new Org(store, books);
  const tasks = new Tasks(store, books, org, () => ({}));
  const ai = new FakeAI();
  const council = new Council(path.join(dir, 'ICC'), ROOT, ai);
  const calls = [];
  // The same steps as the server's hand-off: the officer chosen, or the one with the agent's name; the due date; the draft.
  council.onApproved = async (entity, task, agent, pick = {}) => {
    calls.push(task.id);
    const norm = v => String(v || '').trim().toLowerCase();
    const current = org.officers().filter(o => o.current);
    const officer = (pick.officer && current.find(o => o.id === pick.officer)) || current.find(o => agent && norm(o.display) === norm(agent.display_name));
    const details = [task.details, task.result ? `Draft:\n\n${task.result}` : ''].filter(Boolean).join('\n\n');
    const x = await tasks.save({ title: task.title, details, due: pick.due || '', assigned: officer ? [officer.id] : [], allow_unassigned: true, assigned_by: 'Council', entity, council_task: task.id });
    return x.id;
  };
  council.officerTask = id => tasks.task(id);
  return { store, books, org, tasks, council, calls, ai, call: (op, d = {}) => council.dispatch('main', op, d) };
}

test('an approved council task becomes one Officer Task, linked both ways', async t => {
  const s = setup(t);
  const { id } = await s.call('task-create', { agent: 'irene-cho', title: 'Count the apothecary stock (DEMO)', details: 'Fictional count.' });
  const row = s.council.t.task.find(r => r.id === id);
  assert.ok(row.officer_task, 'the council task records its Officer Task');
  const ot = s.tasks.task(row.officer_task);
  assert.equal(ot.title, 'Count the apothecary stock (DEMO)');
  assert.equal(ot.council_task, id);
  assert.equal(ot.assigned_by, 'Council');
  // Asking again does not make a second one.
  await s.council.handOff('main', id);
  await s.call('task-handoff', { id });
  assert.equal(s.calls.length, 1);
  assert.equal(s.tasks.all().filter(x => x.council_task === id).length, 1);
});

test('a delegation is handed over when it is approved, not before; a rejected one never', async t => {
  const s = setup(t);
  const k1 = 'p1', k2 = 'p2';
  for (const k of [k1, k2]) s.council.t.task.insert({ id: k, entity: 'main', meeting: 'm', sender: 'leila-mensah', recipient: 'nadia-rahman', title: `Delegation ${k} (DEMO)`, details: '', status: 'proposed', created: new Date().toISOString(), result: '' });
  assert.equal(s.calls.length, 0);
  await s.call('task-approve', { id: k1 });
  await s.call('task-reject', { id: k2 });
  assert.deepEqual(s.calls, [k1]);
  assert.ok(s.council.t.task.find(r => r.id === k1).officer_task);
  assert.ok(!s.council.t.task.find(r => r.id === k2).officer_task);
});

test('a failed hand-off keeps the approval and can be tried again', async t => {
  const s = setup(t);
  const good = s.council.onApproved;
  s.council.onApproved = async () => { throw new Error('Officer Tasks folder unavailable'); };
  const { id } = await s.call('task-create', { agent: 'irene-cho', title: 'Retry me (DEMO)', details: 'x' });
  let row = s.council.t.task.find(r => r.id === id);
  assert.equal(row.status, 'approved');
  assert.equal(row.officer_task_error, 'Officer Tasks folder unavailable');
  s.council.onApproved = good;
  const r = await s.call('task-handoff', { id });
  row = s.council.t.task.find(x => x.id === id);
  assert.equal(r.officer_task, row.officer_task);
  assert.equal(row.officer_task_error, '');
});

test('an Officer Task with no officer is kept when it comes from the Council, and refused otherwise', async t => {
  const s = setup(t);
  await assert.rejects(() => s.tasks.save({ title: 'No one (DEMO)', assigned: [] }), /Choose who the task is for/);
  const x = await s.tasks.save({ title: 'No one yet (DEMO)', assigned: [], allow_unassigned: true, council_task: 'c1' });
  assert.deepEqual(x.assigned, []);
  // Changing it later keeps the link to the council task and does not ask for an officer.
  const y = await s.tasks.save({ title: 'No one yet (DEMO)', assigned: [], status: 'In progress' }, x.id);
  assert.equal(y.council_task, 'c1');
});

test('the award for a finished Officer Task goes to its officer, and a person sees only their own', async t => {
  const s = setup(t);
  const officer = s.org.officers().find(o => o.current);
  const x = await s.tasks.save({ title: 'Token test (DEMO)', assigned: [officer.id] });
  await s.tasks.addUpdate(x.id, { text: 'Finished', status: 'Done' });
  const rows = [
    { when: '2026-12-18 10:00:00', who: 'owner', area: 'tasks', action: 'update', record: x.id },
    { when: '2026-12-18 10:01:00', who: 'owner', area: 'funds', action: 'saved', record: 'none' },
  ];
  const audit = { months: () => ['2026-12'], rows: () => rows.slice().reverse() };
  const tokens = new Tokens({ audit, books: s.books, org: s.org, ops: { runs: () => [], compliance: () => [], employees: () => [] }, tasks: s.tasks, receipts: { list: () => [] }, budgets: { closed: () => '' } });
  const award = tokens.awards().find(a => a.code === 'TSK-1');
  assert.ok(award, 'the finished task earns TSK-1');
  assert.equal(award.who, officer.display);
  const all = tokens.summary();
  assert.ok(all.people.some(p => p.who === officer.display));
  const mine = tokens.summary([officer.display]);
  assert.deepEqual(mine.people.map(p => p.who), [officer.display]);
  assert.ok(mine.awards.every(a => a.who === officer.display));
  assert.equal(tokens.summary(['Someone Else']).awards.length, 0);
});

test('approving asks for the officer and due date, drafts at once, and shows done when the officer task is done', async t => {
  const s = setup(t); s.ai.on = true;
  const officer = s.org.officers().filter(o => o.current)[1];
  s.council.t.task.insert({ id: 'p9', entity: 'main', meeting: 'm', sender: 'leila-mensah', recipient: 'nadia-rahman', title: 'Newsletter draft (DEMO)', details: 'One page.', status: 'proposed', created: new Date().toISOString(), result: '' });
  await s.call('task-approve', { id: 'p9', officer: officer.id, due: '2027-01-15' });
  const row = s.council.t.task.find(r => r.id === 'p9');
  assert.equal(row.status, 'draft ready');
  const ot = s.tasks.task(row.officer_task);
  assert.deepEqual(ot.assigned, [officer.id]);
  assert.equal(ot.due, '2027-01-15');
  assert.match(ot.details, /Fictional draft/);
  // Draft again: allowed, and no second Officer Task.
  await s.call('task-run', { id: 'p9' });
  assert.equal(s.tasks.all().filter(x => x.council_task === 'p9').length, 1);
  // Done in Officer Tasks shows as done on the council task.
  await s.tasks.addUpdate(ot.id, { text: 'Finished', status: 'Done' });
  const shown = s.council.state('main').tasks.find(x => x.id === 'p9');
  assert.equal(shown.status, 'done');
});

test('if the engine is not running, approving still makes the Officer Task, without a draft', async t => {
  const s = setup(t);
  const { id } = await s.call('task-create', { agent: 'irene-cho', title: 'No engine (DEMO)', details: 'x', due: '2027-02-01' });
  const row = s.council.t.task.find(r => r.id === id);
  assert.equal(row.status, 'approved');
  const ot = s.tasks.task(row.officer_task);
  assert.equal(ot.details, 'x');
  assert.equal(ot.due, '2027-02-01');
});

test('awards for an invoice and a share issue go to the person on the record', async t => {
  const s = setup(t);
  const inv = s.books.docs('invoice').find(d => d.contact);
  const contact = s.books.contact(inv.contact);
  s.store.save('Share Ledger', { id: 'issue-x', kind: 'issue', entity: 'main', date: '2026-12-18', holder: 'Holder Example (DEMO)', class: 'Common', units: 10 }, 'issue-x.md');
  const rows = [
    { when: '2026-12-18 09:00:00', who: 'owner', area: 'invoices', action: 'post', record: inv.id },
    { when: '2026-12-18 09:01:00', who: 'owner', area: 'shares issue', action: 'saved', record: 'issue-x' },
  ];
  const audit = { months: () => ['2026-12'], rows: () => rows.slice().reverse() };
  const tokens = new Tokens({ audit, books: s.books, org: s.org, ops: { runs: () => [], compliance: () => [], employees: () => [] }, tasks: s.tasks, receipts: { list: () => [] }, budgets: { closed: () => '' } });
  const by = Object.fromEntries(tokens.awards().map(a => [a.code, a.who]));
  if (inv.status !== 'void') assert.equal(by['INV-1'], contact.name);
  assert.equal(by['SHR-1'], 'Holder Example (DEMO)');
});
