// Ledger arithmetic: every report is checked against figures worked out by hand.
// Run with `npm test` (Node's built-in test runner, no packages).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../lib/store');
const { Books, cents } = require('../lib/books');
const { Org } = require('../lib/org');
const { Ops } = require('../lib/ops');
const { Recon } = require('../lib/recon');
const { Budgets } = require('../lib/budgets');

function setup(t) {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-math-'));
  t.after(() => fs.rmSync(vault, { recursive: true, force: true }));
  const store = new Store(vault, 'DRMA');
  const books = new Books(store), org = new Org(store, books);
  const ops = new Ops(store, books, org);
  const recon = new Recon(store, books), budgets = new Budgets(store, books);
  const farm = books.saveEntity({ name: 'Lux Farm LLC' });
  const llc = books.saveEntity({ name: 'HCIS LLC' });
  const vendor = books.saveContact({ name: 'Seed Supply', kind: 'vendor' });
  const customer = books.saveContact({ name: 'Market Buyer', kind: 'customer' });
  return { store, books, org, ops, recon, budgets, farm, llc, vendor, customer };
}
const je = (books, date, lines, memo = 'test') => books.saveEntry({ date, memo, lines });
const L = (account, debit, credit, extra = {}) => ({ account, debit, credit, ...extra });
const tbBalanced = tb => assert.equal(cents(tb.totalDebit), cents(tb.totalCredit));

test('an entry must balance in total and for each entity', t => {
  const { books, farm } = setup(t);
  assert.throws(() => je(books, '2026-01-05', [L('1000', 100, 0), L('4000', 0, 99.99)]), /must equal/);
  assert.throws(() => je(books, '2026-01-05', [L('1000', 100, 0), L('4000', 0, 100, { entity: farm.id })]), /out of balance/);
  assert.throws(() => je(books, '2026-01-05', [L('1000', -5, 0), L('4000', 0, -5)]), /negative/);
  // Floating-point amounts are kept in cents: 0.1 + 0.2 balances against 0.3.
  const e = je(books, '2026-01-05', [L('5300', 0.1, 0), L('5300', 0.2, 0), L('1000', 0, 0.3)]);
  assert.equal(e.total, 0.3);
});

test('trial balance, statement of financial position and statement of activities agree', t => {
  const { books } = setup(t);
  je(books, '2025-12-31', [L('1000', 10000, 0), L('3900', 0, 10000)], 'opening');
  je(books, '2026-01-10', [L('1000', 2500.55, 0), L('4000', 0, 2500.55)]);
  je(books, '2026-02-10', [L('5100', 300.25, 0), L('1000', 0, 300.25)]);
  je(books, '2026-03-01', [L('1500', 5000, 0), L('1000', 0, 1000), L('2500', 0, 4000)]);
  const tb = books.trialBalance({ to: '2026-12-31' });
  tbBalanced(tb);
  assert.equal(tb.totalDebit, 16500.55); // 1000: 11,200.30 + 1500: 5,000 + 5100: 300.25
  const bs = books.balanceSheet({ to: '2026-12-31' });
  assert.equal(bs.assets.total, 10000 + 2500.55 - 300.25 - 1000 + 5000);
  assert.equal(bs.liabilities.total, 4000);
  assert.equal(bs.changeInNetAssets, 2200.30);
  assert.equal(bs.totalNetAssets, 12200.30);
  assert.ok(bs.balanced);
  const act = books.activities({ from: '2026-01-01', to: '2026-12-31' });
  assert.equal(act.revenue.total, 2500.55);
  assert.equal(act.expense.total, 300.25);
  assert.equal(act.change, 2200.30);
  // A voided entry drops out of every report.
  const v = je(books, '2026-04-01', [L('5100', 50, 0), L('1000', 0, 50)]);
  books.voidEntry(v.id);
  assert.equal(books.activities({ from: '2026-01-01', to: '2026-12-31' }).expense.total, 300.25);
});

test('account ledger running balance and opening balance', t => {
  const { books } = setup(t);
  je(books, '2026-01-01', [L('1000', 100, 0), L('4000', 0, 100)]);
  je(books, '2026-02-01', [L('5100', 30, 0), L('1000', 0, 30)]);
  je(books, '2026-03-01', [L('1000', 45.5, 0), L('4000', 0, 45.5)]);
  const led = books.ledger({ account: '1000', from: '2026-02-01', to: '2026-12-31' });
  assert.equal(led.opening, 100);
  assert.deepEqual(led.rows.map(r => r.balance), [70, 115.5]);
  assert.equal(led.closing, 115.5);
  const rev = books.ledger({ account: '4000' });
  assert.deepEqual(rev.rows.map(r => r.balance), [100, 145.5]); // credit-normal accounts show positive
});

test('invoices and bills post accrual entries and payments clear them', t => {
  const { books, customer, vendor } = setup(t);
  const inv = books.saveDoc('invoice', { contact: customer.id, date: '2026-03-01', due_date: '2026-03-31',
    lines: [{ description: 'Produce', qty: 3, rate: 33.33, account: '4700' }, { description: 'Rent', qty: 1, rate: 100, account: '4300', fund: 'building' }] });
  assert.equal(books.doc('invoice', inv.id).total, 199.99);
  books.postDoc('invoice', inv.id);
  let tb = books.trialBalance({ to: '2026-12-31' }); tbBalanced(tb);
  assert.equal(books.balances({}).get('1100'), 19999);
  books.payDoc('invoice', inv.id, { date: '2026-03-15', amount: 50, account: '1000' });
  let d = books.doc('invoice', inv.id);
  assert.equal(d.status, 'partial'); assert.equal(d.balance, 149.99);
  assert.throws(() => books.payDoc('invoice', inv.id, { date: '2026-03-16', amount: 150, account: '1000' }), /more than the balance/);
  books.payDoc('invoice', inv.id, { date: '2026-03-20', amount: 149.99, account: '1000' });
  d = books.doc('invoice', inv.id);
  assert.equal(d.status, 'paid'); assert.equal(d.balance, 0);
  assert.equal(books.balances({}).get('1100') || 0, 0);
  assert.equal(books.balances({}).get('1000'), 19999);
  // Fund split of the receivable follows each fund's share, to the cent, and each fund stays balanced.
  for (const f of ['general', 'building']) {
    const b = books.balances({ fund: f });
    assert.equal([...b.values()].reduce((s, v) => s + v, 0), 0, `fund ${f} balanced`);
  }
  const bill = books.saveDoc('bill', { contact: vendor.id, date: '2026-04-01', lines: [{ description: 'Seed', qty: 2.5, rate: 19.99, account: '5510' }] });
  assert.equal(books.doc('bill', bill.id).total, 49.98); // 2.5 × 19.99 = 49.975 → 49.98
  books.postDoc('bill', bill.id);
  assert.equal(books.balances({}).get('2000'), -4998);
  books.voidDoc('bill', bill.id);
  assert.equal(books.balances({}).get('2000') || 0, 0);
  tb = books.trialBalance({ to: '2026-12-31' }); tbBalanced(tb);
});

test('A/R aging as of a past date counts payments made by then only', t => {
  const { books, customer } = setup(t);
  const inv = books.saveDoc('invoice', { contact: customer.id, date: '2026-01-01', due_date: '2026-01-31', lines: [{ description: 'x', qty: 1, rate: 500, account: '4400' }] });
  books.postDoc('invoice', inv.id);
  books.payDoc('invoice', inv.id, { date: '2026-03-10', amount: 500, account: '1000' });
  const feb = books.aging('invoice', { to: '2026-02-28' });
  assert.equal(feb.total, 500, 'unpaid on 28 Feb');
  assert.equal(feb.rows[0].bucket, '1-30');
  // A/R on the balance sheet that day must equal the aging total.
  assert.equal(books.balances({ to: '2026-02-28' }).get('1100'), 50000);
  assert.equal(books.aging('invoice', { to: '2026-03-31' }).total, 0);
});

test('farm-to-kitchen transfer moves both counts and books Due From / Due To', t => {
  const { books, org, farm, store } = setup(t);
  const kitchen = books.saveEntity({ name: 'Kitchen LLC' });
  store.save('Entities', { ...books.entity(kitchen.id), kitchen: true }, path.basename(books.entity(kitchen.id)._file));
  const turnips = org.saveItem({ name: 'Turnips', location: 'Farm', entity: farm.id, unit: 'lb', unit_cost: 1.25, quantity: 40 });
  assert.equal(books.balances({ entity: farm.id }).get('1420'), 5000);
  const r = org.transferItem(turnips.id, { qty: 10, to_location: 'Kitchen', date: '2026-05-01' });
  assert.equal(r.from.quantity, 30); assert.equal(r.to.quantity, 10);
  assert.equal(r.to.entity, kitchen.id);
  const fb = books.balances({ entity: farm.id }), kb = books.balances({ entity: kitchen.id });
  assert.equal(fb.get('1420'), 3750); assert.equal(fb.get('1300'), 1250);
  assert.equal(kb.get('1410'), 1250); assert.equal(kb.get('2400'), -1250);
  // Each entity's own books balance, and Due From equals Due To.
  for (const id of [farm.id, kitchen.id]) tbBalanced(books.trialBalance({ entity: id }));
  assert.equal(fb.get('1300'), -kb.get('2400'));
  // Inventory value on the item list equals the inventory accounts.
  assert.equal(cents(org.item(r.from.id).value), fb.get('1420'));
  assert.equal(cents(org.item(r.to.id).value), kb.get('1410'));
});

test('inventory value stays equal to the books when stock arrives at a different unit cost', t => {
  const { books, org, farm, store } = setup(t);
  const kitchen = books.saveEntity({ name: 'Kitchen LLC' });
  store.save('Entities', { ...books.entity(kitchen.id), kitchen: true }, path.basename(books.entity(kitchen.id)._file));
  const k = org.saveItem({ name: 'Turnips', location: 'Kitchen', entity: kitchen.id, unit: 'lb', unit_cost: 2, quantity: 5 });
  const f = org.saveItem({ name: 'Turnips', location: 'Farm', entity: farm.id, unit: 'lb', unit_cost: 1.25, quantity: 40 });
  org.transferItem(f.id, { qty: 10, to_location: 'Kitchen', date: '2026-05-01' });
  const kb = books.balances({ entity: kitchen.id });
  assert.equal(kb.get('1410'), 1000 + 1250);
  assert.equal(cents(org.item(k.id).value), kb.get('1410'), 'kitchen item value equals Kitchen Inventory');
  // Using it all up empties the account exactly.
  org.moveItem(k.id, { qty: 15, reason: 'used', date: '2026-05-02' });
  assert.equal(books.balances({ entity: kitchen.id }).get('1410') || 0, 0);
});

test('changing an item\'s unit cost keeps the books equal to the stock value', t => {
  const { books, org } = setup(t);
  const i = org.saveItem({ name: 'Rice', location: 'Pantry', unit: 'lb', unit_cost: 1, quantity: 10 });
  org.saveItem({ ...org.item(i.id), unit_cost: 1.5 }, i.id);
  assert.equal(cents(org.item(i.id).value), books.balances({}).get(org.item(i.id).asset_account));
});

test('bank reconciliation: cleared balance, outstanding items and the difference', t => {
  const { books, recon } = setup(t);
  je(books, '2026-01-01', [L('1000', 1000, 0), L('3900', 0, 1000)]);
  const dep = je(books, '2026-01-10', [L('1000', 250, 0), L('4000', 0, 250)]);
  const chk = je(books, '2026-01-20', [L('5100', 80, 0), L('1000', 0, 80)]);
  const late = je(books, '2026-01-30', [L('5300', 40, 0), L('1000', 0, 40)]);
  const r = recon.start({ account: '1000', statement_date: '2026-01-31', statement_balance: 1170 });
  const keys = recon.detail(r.id).lines.map(l => l.key);
  const d = recon.update(r.id, { cleared: keys.filter(k => !k.startsWith(late.id)) });
  assert.equal(d.cleared_balance, 1170);
  assert.equal(d.difference, 0);
  assert.equal(d.book_balance, 1130);
  assert.equal(d.outstanding, -40);
  recon.finish(r.id);
  // Next month: the opening is last month's cleared balance.
  const r2 = recon.start({ account: '1000', statement_date: '2026-02-28', statement_balance: 1130 });
  const d2 = recon.update(r2.id, { cleared: recon.detail(r2.id).lines.map(l => l.key) });
  assert.equal(d2.opening, 1170);
  assert.equal(d2.difference, 0);
  assert.ok(dep && chk);
});

test('bank statement amounts are read as banks write them', () => {
  const { parseAmount, parseDate } = require('../lib/recon');
  assert.equal(parseAmount('(45.00)'), -45);
  assert.equal(parseAmount('-$1,234.56'), -1234.56);
  assert.equal(parseAmount('$-12.00'), -12);
  assert.equal(parseAmount('12.00 DR'), -12);
  assert.equal(parseAmount('1,000.00'), 1000);
  assert.equal(parseDate('10/5/26'), '2026-10-05');
});

test('budget vs actual spreads the annual budget over the months asked for', t => {
  const { books, budgets } = setup(t);
  budgets.save({ year: '2026', lines: [{ account: '4000', amount: 12000 }, { account: '5100', amount: 2400 }] });
  je(books, '2026-02-01', [L('1000', 5000, 0), L('4000', 0, 5000)]);
  je(books, '2026-03-01', [L('5100', 700, 0), L('1000', 0, 700)]);
  const r = budgets.report({ year: '2026', from: '2026-01-01', to: '2026-06-30', entity: 'main' });
  assert.equal(r.share, 50);
  const rev = r.rows.find(x => x.account === '4000'), exp = r.rows.find(x => x.account === '5100');
  assert.equal(rev.budget, 6000); assert.equal(rev.actual, 5000); assert.equal(rev.variance, -1000);
  assert.equal(exp.budget, 1200); assert.equal(exp.actual, 700); assert.equal(exp.variance, 500);
  assert.equal(r.net.budget, 4800); assert.equal(r.net.actual, 4300);
});

test('budget vs actual with a fiscal year that does not start in January', t => {
  const { books, budgets, store } = setup(t);
  store.writeSettings({ ...store.readSettings(), fiscal_year_start: '07-01' });
  budgets.save({ year: '2025', lines: [{ account: '5100', amount: 1200 }] });
  je(books, '2026-01-15', [L('5100', 100, 0), L('1000', 0, 100)]);
  // No year given: the fiscal year is the one that contains the end date (July 2025 to June 2026).
  const r = budgets.report({ to: '2026-03-31', entity: 'main' });
  assert.equal(r.year, '2025');
  assert.equal(r.from, '2025-07-01');
  assert.equal(r.share, 75);
  assert.equal(r.rows.find(x => x.account === '5100').actual, 100);
  assert.equal(r.rows.find(x => x.account === '5100').budget, 900);
});

test('budget vs actual for one entity uses only that entity\'s budget and books', t => {
  const { books, budgets, llc } = setup(t);
  budgets.save({ year: '2026', lines: [{ account: '5100', amount: 1200 }] });
  budgets.save({ year: '2026', entity: llc.id, lines: [{ account: '5100', amount: 600 }] });
  je(books, '2026-02-01', [L('5100', 100, 0), L('1000', 0, 100)]);
  je(books, '2026-02-01', [L('5100', 40, 0, { entity: llc.id }), L('1000', 0, 40, { entity: llc.id })]);
  const m = budgets.report({ year: '2026', entity: 'main' }), h = budgets.report({ year: '2026', entity: llc.id });
  assert.equal(m.rows.find(x => x.account === '5100').actual, 100);
  assert.equal(m.rows.find(x => x.account === '5100').annual, 1200);
  assert.equal(h.rows.find(x => x.account === '5100').actual, 40);
  assert.equal(h.rows.find(x => x.account === '5100').annual, 600);
  // All entities together: every entity's budget against every entity's books.
  const all = budgets.report({ year: '2026' });
  assert.equal(all.rows.find(x => x.account === '5100').actual, 140);
  assert.equal(all.rows.find(x => x.account === '5100').annual, 1800);
});

test('each entity\'s reports show only its own books', t => {
  const { books, org, llc } = setup(t);
  je(books, '2026-02-01', [L('1000', 900, 0), L('4000', 0, 900)]);
  je(books, '2026-02-01', [L('1000', 75, 0, { entity: llc.id }), L('4450', 0, 75, { entity: llc.id })]);
  const h = books.activities({ from: '2026-01-01', to: '2026-12-31', entity: llc.id });
  assert.equal(h.revenue.total, 75);
  assert.equal(books.balanceSheet({ to: '2026-12-31', entity: llc.id }).assets.total, 75);
  assert.equal(books.trialBalance({ entity: 'main' }).totalDebit, 900);
  // Giving batches belong to an entity too.
  const g = org.saveBatch({ date: '2026-02-02', deposit_account: '1000', entity: llc.id, gifts: [{ amount: 20, fund: 'general', method: 'cash' }] });
  org.postBatch(g.id);
  const g2 = org.saveBatch({ date: '2026-02-02', deposit_account: '1000', gifts: [{ amount: 30, fund: 'general', method: 'cash' }] });
  org.postBatch(g2.id);
  assert.equal(org.givingReport({ from: '2026-01-01', to: '2026-12-31', entity: llc.id }).total, 20);
  assert.equal(org.givingReport({ from: '2026-01-01', to: '2026-12-31', entity: 'main' }).total, 30);
  assert.equal(org.givingReport({ from: '2026-01-01', to: '2026-12-31' }).total, 50);
});

test('payroll entry balances and FUTA stops at the $7,000 wage base', t => {
  const { books, ops, store } = setup(t);
  store.writeSettings({ ...store.readSettings(), payroll_futa_rate: 0.6, payroll_suta_rate: 0 });
  const e = ops.saveEmployee({ name: 'Cook', worker_type: 'w2', pay_type: 'salary', pay_frequency: 'monthly', rate: 60000, federal_pct: 10, state_pct: 0 });
  let futa = 0;
  for (const month of ['01', '02']) {
    const r = ops.saveRun({ pay_date: `2026-${month}-28`, bank_account: '1000', lines: [{ employee: e.id }] });
    ops.postRun(r.id);
    futa += cents(ops.run(r.id).lines[0].futa);
  }
  // $5,000 + $2,000 of the second month's $5,000 are FUTA wages: 0.6% of $7,000 = $42.
  assert.equal(futa, 4200);
  tbBalanced(books.trialBalance({}));
  const line = ops.run(ops.runs()[0].id).lines[0];
  assert.equal(line.gross, 5000); assert.equal(line.ss, 310); assert.equal(line.medicare, 72.5);
  assert.equal(line.net, 5000 - 500 - 310 - 72.5);
});

test('a second pay run on the same day counts the first toward the wage bases', t => {
  const { ops, store } = setup(t);
  store.writeSettings({ ...store.readSettings(), payroll_ss_wage_base: 6000 });
  const e = ops.saveEmployee({ name: 'Clerk', worker_type: 'w2', pay_type: 'salary', pay_frequency: 'monthly', rate: 60000 });
  const a = ops.saveRun({ pay_date: '2026-01-31', bank_account: '1000', lines: [{ employee: e.id }] }); ops.postRun(a.id);
  const b = ops.saveRun({ pay_date: '2026-01-31', bank_account: '1000', lines: [{ employee: e.id }] });
  assert.equal(ops.run(b.id).lines[0].ss_wages, 1000);
});

test('the statement of financial position balances with sub-corporations, funds and a closed year', t => {
  const { books, budgets, farm } = setup(t);
  je(books, '2024-12-31', [L('1000', 500, 0), L('3900', 0, 500)]);
  je(books, '2025-03-01', [L('1000', 200, 0, { fund: 'building' }), L('4100', 0, 200, { fund: 'building' })]);
  je(books, '2025-03-01', [L('1300', 60, 0), L('4900', 0, 60), L('5520', 60, 0, { entity: farm.id }), L('2400', 0, 60, { entity: farm.id })]);
  budgets.close('2025');
  assert.throws(() => je(books, '2025-06-01', [L('1000', 1, 0), L('4000', 0, 1)]), /closed/);
  for (const entity of [undefined, 'main', farm.id]) {
    const bs = books.balanceSheet({ to: '2026-12-31', entity });
    assert.ok(bs.balanced, `balanced for ${entity || 'all'}`);
    tbBalanced(books.trialBalance({ entity }));
  }
  const funds = books.fundBalances({ to: '2026-12-31' });
  const total = funds.reduce((s, f) => s + cents(f.balance), 0);
  assert.equal(total, cents(books.balanceSheet({ to: '2026-12-31' }).totalNetAssets));
});

test('kitchen waste of a tracked item takes its inventory value out of the inventory account', t => {
  const { books, org, ops } = setup(t);
  const i = org.saveItem({ name: 'Flour', location: 'Kitchen', unit: 'lb', unit_cost: 0.333, quantity: 3 });
  const acct = org.item(i.id).asset_account;
  assert.equal(books.balances({}).get(acct), 100);
  ops.saveWaste({ date: '2026-05-01', inventory_item: i.id, qty: 1, unit_cost: 5, reason: 'spoiled' });
  assert.equal(cents(org.item(i.id).value), books.balances({}).get(acct));
  org.moveItem(i.id, { qty: 1, reason: 'used', date: '2026-05-02' });
  org.moveItem(i.id, { qty: 1, reason: 'used', date: '2026-05-03' });
  assert.equal(books.balances({}).get(acct) || 0, 0, 'nothing left on the books once the stock is gone');
});

test('a starting count is stock already on hand: it goes to Opening Balance Equity, not a cost account', t => {
  const { books, org, farm } = setup(t);
  org.saveItem({ name: 'Turnips', location: 'Farm', entity: farm.id, unit: 'lb', unit_cost: 0.85, quantity: 200 });
  const b = books.balances({ entity: farm.id });
  assert.equal(b.get('1420'), 17000);
  assert.equal(b.get('3900'), -17000);
  assert.equal(b.get('5510') || 0, 0, 'no negative farm expense');
});

test('budget vs actual for a year that has not started shows the whole year\'s plan', t => {
  const { budgets } = setup(t);
  budgets.save({ year: '2099', lines: [{ account: '5100', amount: 1200 }] });
  const r = budgets.report({ year: '2099', to: '2026-12-03', entity: 'main' });
  assert.equal(r.from, '2099-01-01'); assert.equal(r.to, '2099-12-31'); assert.equal(r.share, 100);
});

test('each organization\'s own bank account is offered first', t => {
  const { books, store } = setup(t);
  const st = books.saveEntity({ name: 'Saltwater Table' });
  books.saveAccount({ code: '1030', name: 'Saltwater Table Checking', type: 'asset', role: 'bank' });
  assert.equal(books.homeBanks()[st.id], '1030');
  je(books, '2026-01-01', [L('1010', 10, 0), L('4000', 0, 10)]);
  assert.equal(books.homeBanks().main, '1010');
  assert.ok(store);
});

test('an organization\'s own FUTA and state unemployment rates are used for its employees', t => {
  const { books, ops, store, llc } = setup(t);
  store.writeSettings({ ...store.readSettings(), payroll_futa_rate: 0, payroll_suta_rate: 0 });
  books.saveEntity({ ...books.entity(llc.id), futa_rate: 0.6, suta_rate: 1.2, suta_wage_base: 72800 }, llc.id);
  const church = ops.saveEmployee({ name: 'Pastor Aide', worker_type: 'w2', pay_type: 'salary', pay_frequency: 'monthly', rate: 12000 });
  const shop = ops.saveEmployee({ name: 'Shop Clerk', worker_type: 'w2', pay_type: 'salary', pay_frequency: 'monthly', rate: 12000, entity: llc.id });
  const r = ops.saveRun({ pay_date: '2026-01-31', bank_account: '1000', lines: [{ employee: church.id }, { employee: shop.id }] });
  const byEmp = Object.fromEntries(ops.run(r.id).lines.map(l => [l.employee, l]));
  assert.equal(byEmp[church.id].futa, 0); assert.equal(byEmp[church.id].suta, 0);
  assert.equal(byEmp[shop.id].futa, 6); assert.equal(byEmp[shop.id].suta, 12);
});

test('Schedule C puts the cost of the food and goods sold in Part III and on line 4', t => {
  const { books, ops, llc } = setup(t);
  je(books, '2026-03-01', [L('1000', 900, 0, { entity: llc.id }), L('4600', 0, 900, { entity: llc.id })]);
  je(books, '2026-03-02', [L('5500', 300, 0, { entity: llc.id }), L('1000', 0, 300, { entity: llc.id })]);
  je(books, '2026-03-03', [L('5300', 20, 0, { entity: llc.id }), L('1000', 0, 20, { entity: llc.id })]);
  const ws = ops.taxWorksheet('Schedule C', 2026, llc.id);
  const v = id => Number(ws.lines.find(l => l.id === id).amount) || 0;
  assert.equal(v('36'), 300); assert.equal(v('42'), 300); assert.equal(v('4'), 300);
  assert.equal(v('22'), 0); assert.equal(v('18'), 20);
  assert.equal(v('5'), 600); assert.equal(v('31'), 580);
  const c = ops.taxWorksheet('1120', 2026, llc.id);
  assert.equal(Number(c.lines.find(l => l.id === '2').amount), 300);
});

test('Form 1065 fills page 1, Schedule K and Schedule L from the partnership\'s books', t => {
  const { books, ops, llc } = setup(t);
  je(books, '2026-01-02', [L('1000', 5000, 0, { entity: llc.id }), L('3900', 0, 5000, { entity: llc.id })]);
  je(books, '2026-03-01', [L('1000', 900, 0, { entity: llc.id }), L('4600', 0, 900, { entity: llc.id })]);
  je(books, '2026-03-02', [L('5500', 300, 0, { entity: llc.id }), L('1000', 0, 300, { entity: llc.id })]);
  je(books, '2026-03-03', [L('5120', 50, 0, { entity: llc.id }), L('1000', 0, 50, { entity: llc.id })]);
  je(books, '2026-03-04', [L('1000', 10, 0, { entity: llc.id }), L('4500', 0, 10, { entity: llc.id })]);
  const ws = ops.taxWorksheet('1065', 2026, llc.id);
  const v = (id, col) => { const l = ws.lines.find(x => x.id === id); return Number(col ? l.values[col] : l.amount) || 0; };
  assert.equal(v('1c'), 900); assert.equal(v('2'), 300); assert.equal(v('11'), 50); assert.equal(v('22'), 50); assert.equal(v('23'), 550);
  assert.equal(v('K-1'), 550); assert.equal(v('K-5'), 10); assert.equal(v('A-1'), 560);
  assert.equal(v('L-1', 'end'), 5560); assert.equal(v('L-14', 'end'), 5560); assert.equal(v('L-22', 'end'), 5560);
});

test('each partner\'s Schedule K-1 takes their share of Form 1065', t => {
  const { books, ops, llc } = setup(t);
  je(books, '2025-12-31', [L('1000', 4000, 0, { entity: llc.id }), L('3900', 0, 4000, { entity: llc.id })]);
  je(books, '2026-03-01', [L('1000', 900, 0, { entity: llc.id }), L('4600', 0, 900, { entity: llc.id })]);
  je(books, '2026-03-02', [L('5500', 300, 0, { entity: llc.id }), L('1000', 0, 300, { entity: llc.id })]);
  je(books, '2026-03-04', [L('1000', 10, 0, { entity: llc.id }), L('4500', 0, 10, { entity: llc.id })]);
  const F = 'Schedule K-1 (1065)', base = { form: F, year: 2026, entity: llc.id };
  ops.setTaxEntry({ ...base, copy: 1, line: 'II-F', text: 'Ana Reyes, 1 Bay St' });
  ops.setTaxEntry({ ...base, copy: 1, line: 'J-Profit', col: 'end', text: '60' });
  ops.setTaxEntry({ ...base, copy: 1, line: 'J-Capital', col: 'begin', text: '50' });
  ops.setTaxEntry({ ...base, copy: 2, line: 'II-F', text: 'Ben Ito' });
  ops.setTaxEntry({ ...base, copy: 2, line: 'J-Profit', col: 'end', text: '40%' });
  const a = ops.taxWorksheet(F, 2026, llc.id, 1), b = ops.taxWorksheet(F, 2026, llc.id, 2);
  const v = (w, id) => Number(w.lines.find(l => l.id === id).amount) || 0;
  assert.equal(v(a, '1'), 360); assert.equal(v(b, '1'), 240); assert.equal(v(a, '5'), 6); assert.equal(v(b, '5'), 4);
  assert.equal(v(a, 'L-1'), 2000); assert.equal(v(a, 'L-3'), 366); assert.equal(v(a, 'L-6'), 2366);
  assert.deepEqual(a.copies.map(c => c.name), ['Ana Reyes', 'Ben Ito']);
  ops.setTaxEntry({ ...base, copy: 2, line: '1', value: 250 });
  assert.equal(v(ops.taxWorksheet(F, 2026, llc.id, 2), '1'), 250);
});
