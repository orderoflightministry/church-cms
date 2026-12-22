// Planning and operations: project milestones and dependencies, strategy with live indicators,
// the SOP and workflow register, and purchase orders received into inventory and the books.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../lib/store');
const { Books, today } = require('../lib/books');
const { Org } = require('../lib/org');
const { Budgets } = require('../lib/budgets');
const { Projects, Strategy, Sops, Purchasing } = require('../lib/planning');

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-plan-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new Store(dir, 'DRMA', 'drma'), books = new Books(store), org = new Org(store, books), budgets = new Budgets(store, books);
  return { dir, store, books, org, projects: new Projects(store, books), strategy: new Strategy(store, books, { org, budgets }), sops: new Sops(store), purchasing: new Purchasing(store, books, org) };
}

test('projects: dependencies refuse loops, and edits keep milestones', t => {
  const { books, projects } = setup(t);
  books.saveProgram({ name: 'Hall Repairs', start: '2027-01-01', end: '2027-03-31' });
  books.saveProgram({ name: 'Hall Dedication', depends: 'hall-repairs' });
  assert.throws(() => books.saveProgram({ name: 'Hall Repairs', depends: 'hall-dedication' }, 'hall-repairs'), /circle/);
  assert.throws(() => books.saveProgram({ name: 'Hall Repairs', depends: 'hall-repairs' }, 'hall-repairs'), /itself/);
  projects.saveMilestone('hall-repairs', { title: 'Roof bids', due: '2027-01-15' });
  books.saveProgram({ name: 'Hall Repairs', goal: 'Dry by spring' }, 'hall-repairs');
  assert.equal(books.program('hall-repairs').milestones.length, 1);
  assert.equal(books.program('hall-dedication').depends, 'hall-repairs');
  const o = projects.overview('main').find(p => p.id === 'hall-dedication');
  assert.equal(o.blocked, true); assert.equal(o.depends_name, 'Hall Repairs');
});

test('milestones: order, dependencies, overdue and blocked flags', t => {
  const { books, projects } = setup(t);
  books.saveProgram({ name: 'Website' });
  let p = projects.saveMilestone('website', { title: 'Draft pages', due: '2020-02-01', status: 'active' });
  const a = p.milestones[0].id;
  p = projects.saveMilestone('website', { title: 'Launch', due: '2020-03-01', depends: a });
  const b = p.milestones.find(m => m.title === 'Launch').id;
  assert.throws(() => projects.saveMilestone('website', { id: a, title: 'Draft pages', due: '2020-02-01', depends: b }), /circle/);
  assert.throws(() => projects.saveMilestone('website', { title: 'Too early', due: '2020-01-01', depends: a }), /before/);
  assert.throws(() => projects.saveMilestone('website', { title: 'No date' }), /due date/);
  assert.throws(() => projects.deleteMilestone('website', a), /depends on this one/);
  const ms = projects.overview().find(x => x.id === 'website').milestones;
  assert.deepEqual(ms.map(m => m.title), ['Draft pages', 'Launch']);
  assert.ok(ms.every(m => m.overdue));
  assert.equal(ms[1].blocked, true);
  projects.saveMilestone('website', { id: a, title: 'Draft pages', due: '2020-02-01', status: 'completed' });
  assert.equal(projects.overview().find(x => x.id === 'website').milestones[1].blocked, false);
  projects.deleteMilestone('website', b);
  assert.equal(books.program('website').milestones.length, 1);
});

test('strategy: key results by hand and read live from the books', t => {
  const { books, strategy } = setup(t);
  const o = strategy.saveObjective({ title: 'Stronger reserves', start: '2027-01-01', due: '2027-12-31', status: 'active' });
  assert.throws(() => strategy.saveObjective({ title: 'Backwards', start: '2027-06-01', due: '2027-01-01' }), /before the start/);
  strategy.saveKeyResult(o.id, { title: 'Volunteers trained', start_value: 0, target: 20, current: 5 });
  // Cash read from the books: put 2,500 in the bank.
  const cash = books.accounts().find(a => a.type === 'asset' && /check|cash|bank/i.test(a.name)), eq = books.accounts().find(a => a.id === '3900') || books.accounts().find(a => a.type === 'equity');
  const fund = books.funds()[0].id;
  books.saveEntry({ date: today(), memo: 'Opening cash', lines: [{ account: cash.id, debit: 2500, credit: 0, fund }, { account: eq.id, debit: 0, credit: 2500, fund }] });
  strategy.saveKeyResult(o.id, { title: 'Cash on hand', start_value: 0, target: 10000, kpi: 'cash' });
  assert.throws(() => strategy.saveKeyResult(o.id, { title: 'Bad', target: 5, kpi: 'made_up' }), /indicator/);
  assert.throws(() => strategy.saveKeyResult(o.id, { title: 'Flat', start_value: 5, target: 5 }), /differ/);
  const x = strategy.list('main')[0];
  assert.deepEqual(x.key_results.map(k => k.progress), [25, 25]);
  assert.equal(x.key_results[1].current, 2500);
  assert.equal(x.progress, 25);
  assert.equal(strategy.kpis('main').find(k => k.key === 'cash').value, 2500);
  strategy.deleteKeyResult(o.id, x.key_results[0].id);
  assert.equal(strategy.list('main')[0].key_results.length, 1);
});

test('SOPs: steps required, version rises with each change, approved ones are retired not deleted', t => {
  const { sops, dir } = setup(t);
  assert.throws(() => sops.save({ title: 'Opening the hall' }), /step/);
  let s = sops.save({ title: 'Opening the hall', number: 'SOP-01', steps: '1. Unlock the doors\n2. Turn on the lights', status: 'approved', review_by: '2020-01-01' });
  assert.equal(s.version, 1); assert.equal(s.approved, today()); assert.deepEqual(s.steps, ['Unlock the doors', 'Turn on the lights']);
  assert.equal(sops.list()[0].overdue, true);
  s = sops.save({ id: s.id, title: 'Opening the hall', number: 'SOP-01', steps: ['Unlock the doors', 'Turn on the lights', 'Check the alarm'], status: 'approved' });
  assert.equal(s.version, 2);
  s = sops.save({ id: s.id, title: 'Opening the hall', number: 'SOP-01', steps: ['Unlock the doors', 'Turn on the lights', 'Check the alarm'], status: 'approved' });
  assert.equal(s.version, 2); // nothing changed
  assert.throws(() => sops.remove(s.id), /Retire/);
  const note = fs.readFileSync(path.join(dir, 'DRMA', 'Corporate Kit', 'SOPs and Workflows', 'SOP-01 Opening the hall.md'), 'utf8');
  assert.match(note, /3\. Check the alarm/);
});

test('purchase orders: suggested from low stock, ordered, received into inventory and the books', t => {
  const { org, books, purchasing } = setup(t);
  org.saveItem({ name: 'Rice', location: 'Storage', unit: 'lb', unit_cost: 2, reorder_level: 10, quantity: 4 });
  org.saveItem({ name: 'Plates', location: 'Storage', unit: 'each', unit_cost: 0.5, reorder_level: 0, quantity: 100 });
  const sug = purchasing.suggestions('main');
  assert.deepEqual(sug.map(s => [s.name, s.qty]), [['Rice', 16]]);
  assert.throws(() => purchasing.save({ supplier: 'Grain Co', lines: [] }), /at least one/);
  const po = purchasing.save({ supplier: 'Grain Co', lines: [{ item: sug[0].item, qty: 16, unit_cost: 2 }] });
  assert.equal(po.number, 'PO-0001');
  assert.throws(() => purchasing.receive(po.id), /ordered/);
  purchasing.setStatus(po.id, 'ordered');
  assert.throws(() => purchasing.save({ id: po.id, supplier: 'X', lines: [{ item: sug[0].item, qty: 1 }] }), /Only a draft/);
  const journalBefore = books.journal().length;
  const r = purchasing.receive(po.id, '2027-01-05');
  assert.equal(r.status, 'received');
  const rice = org.items().find(i => i.name === 'Rice');
  assert.equal(rice.quantity, 20); assert.equal(rice.low, false);
  assert.equal(rice.movements.at(-1).reason, 'purchased'); assert.match(rice.movements.at(-1).note, /PO-0001/);
  assert.equal(books.journal().length, journalBefore + 1);
  assert.throws(() => purchasing.setStatus(po.id, 'cancelled'), /received/);
  assert.equal(purchasing.save({ supplier: 'Paper Co', lines: [{ item: rice.id, qty: 1 }] }).number, 'PO-0002');
});
