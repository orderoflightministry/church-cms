// Case management tests: run with `npm test` (Node's built-in test runner, no packages).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store } = require('../lib/store');
const { Books } = require('../lib/books');
const { Legal } = require('../lib/legal');

function setup() {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'cms-legal-'));
  const store = new Store(vault, 'Church CMS');
  const books = new Books(store);
  const legal = new Legal(store, books);
  const client = books.saveContact({ name: 'Client One', kind: 'customer' });
  return { vault, store, books, legal, client };
}

test('a new vault has the trust and fee accounts and case settings', () => {
  const { books, store } = setup();
  for (const code of ['1050', '2050', '4450', '4460']) assert.ok(books.account(code), `account ${code}`);
  const s = store.readSettings();
  assert.strictEqual(s.schema_version, 4); // the merged app's current schema
  assert.strictEqual(s.matter_prefix, 'MAT-');
});

test('an existing version 2 vault is upgraded without losing data', () => {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'cms-v2-'));
  let store = new Store(vault, 'Church CMS');
  // Simulate a version 2 vault: remove the new accounts and settings.
  for (const f of fs.readdirSync(store.p('Accounts'))) if (/^(1050|2050|4450|4460) /.test(f)) fs.rmSync(store.p('Accounts', f));
  const s = store.readSettings();
  for (const k of Object.keys(s)) if (/matter|trust|event|time_|citator|fee_|expense_account|hourly|party_roles/.test(k)) delete s[k];
  s.schema_version = 2; s.name = 'Kept Name'; store.writeSettings(s);
  store = new Store(vault, 'Church CMS');
  const after = store.readSettings();
  assert.strictEqual(after.name, 'Kept Name');
  assert.strictEqual(after.schema_version, 4);
  assert.ok(new Books(store).account('1050'));
});

test('matters save, keep docket entries and keep notes written in Obsidian', () => {
  const { legal, client } = setup();
  const m = legal.saveMatter({ title: 'Estate of Example', kind: 'Probate and estate', client: client.id, court: 'District Court', parties: [{ role: 'Petitioner', contact: client.id }, { role: 'Respondent', name: 'Other Party' }] });
  assert.strictEqual(m.id, 'MAT-0001');
  legal.addDocket(m.id, { date: '2026-11-01', entry: 'Petition filed: probate', filed_by: 'Petitioner' });
  const file = legal.matter(m.id)._file;
  fs.appendFileSync(file, 'My private note.\n');
  legal.saveMatter({ title: 'Estate of Example', client: client.id, status: 'pending', parties: legal.matter(m.id).parties }, m.id);
  const again = legal.matter(m.id);
  assert.strictEqual(again.docket.length, 1);
  assert.strictEqual(again.docket[0].entry, 'Petition filed: probate');
  assert.strictEqual(again.parties[1].name, 'Other Party');
  assert.match(fs.readFileSync(again._file, 'utf8'), /My private note\./);
});

test('time and expenses bill to a draft invoice, and voiding it frees them', () => {
  const { legal, books, client } = setup();
  const m = legal.saveMatter({ title: 'Contract review', client: client.id, rate: 200 });
  legal.saveTime({ matter: m.id, date: '2026-11-02', hours: 1.5, description: 'Review contract', timekeeper: 'A. Clerk' });
  legal.saveTime({ matter: m.id, date: '2026-11-03', kind: 'expense', amount: 25, description: 'Filing fee' });
  legal.saveTime({ matter: m.id, date: '2026-11-03', hours: 2, description: 'Not billed', billable: false });
  const inv = legal.billMatter(m.id, { date: '2026-11-30' });
  assert.strictEqual(inv.status, 'draft');
  assert.strictEqual(books.doc('invoice', inv.id).total, 325);
  assert.strictEqual(legal.timeEntries({ matter: m.id, status: 'billed' }).length, 2);
  assert.throws(() => legal.billMatter(m.id), /no unbilled/);
  assert.throws(() => legal.deleteTime(legal.timeEntries({ status: 'billed' })[0].id), /billed/);
  books.postDoc('invoice', inv.id);
  books.voidDoc('invoice', inv.id);
  assert.strictEqual(legal.timeEntries({ matter: m.id, status: 'billed' }).length, 0);
});

test('trust ledger: deposits, disbursements limited to the matter balance, and transfer pays an invoice', () => {
  const { legal, books, client } = setup();
  const a = legal.saveMatter({ title: 'Matter A', client: client.id, rate: 100 });
  const b = legal.saveMatter({ title: 'Matter B', client: client.id });
  legal.recordTrust({ matter: a.id, kind: 'deposit', date: '2026-11-01', amount: 1000 });
  legal.recordTrust({ matter: b.id, kind: 'deposit', date: '2026-11-01', amount: 50 });
  assert.throws(() => legal.recordTrust({ matter: b.id, kind: 'disbursement', date: '2026-11-02', amount: 60 }), /cannot exceed/);
  legal.recordTrust({ matter: a.id, kind: 'disbursement', date: '2026-11-02', amount: 100 });
  legal.saveTime({ matter: a.id, date: '2026-11-03', hours: 3, description: 'Hearing' });
  const inv = legal.billMatter(a.id, { date: '2026-11-04' });
  books.postDoc('invoice', inv.id);
  legal.recordTrust({ matter: a.id, kind: 'transfer', date: '2026-11-05', amount: 300, invoice: inv.id });
  assert.strictEqual(books.doc('invoice', inv.id).status, 'paid');
  const r = legal.trustReport({ to: '2026-11-30', statement: 650 });
  assert.strictEqual(r.ledgerTotal, 650);
  assert.strictEqual(r.bank.balance, 650);
  assert.strictEqual(r.liability.balance, 650);
  assert.strictEqual(r.reconciled, true);
  assert.strictEqual(legal.trustReport({ to: '2026-11-30', statement: 600 }).reconciled, false);
  const tb = books.trialBalance({});
  assert.strictEqual(tb.totalDebit, tb.totalCredit);
});

test('a trust transfer can be voided: money returns to trust and the invoice is owed again', () => {
  const { legal, books, client } = setup();
  const m = legal.saveMatter({ title: 'Matter T', client: client.id, rate: 100 });
  legal.recordTrust({ matter: m.id, kind: 'deposit', date: '2026-11-01', amount: 500 });
  legal.saveTime({ matter: m.id, date: '2026-11-02', hours: 2, description: 'Work' });
  const inv = legal.billMatter(m.id, { date: '2026-11-03' });
  books.postDoc('invoice', inv.id);
  const tr = legal.recordTrust({ matter: m.id, kind: 'transfer', date: '2026-11-04', amount: 200, invoice: inv.id });
  assert.strictEqual(books.doc('invoice', inv.id).status, 'paid');
  const pay = books.doc('invoice', inv.id).payments[0];
  assert.throws(() => books.voidPayment('invoice', inv.id, pay.journal), /trust ledger/);
  assert.throws(() => books.voidDoc('invoice', inv.id), /trust transfer first/);
  legal.voidTrust(tr.id);
  assert.strictEqual(books.doc('invoice', inv.id).status, 'open');
  assert.strictEqual(books.doc('invoice', inv.id).balance, 200);
  assert.strictEqual(legal.trustBalance(m.id), 50000);
  assert.strictEqual(legal.trustReport({ to: '2026-11-30' }).reconciled, true);
  const tb = books.trialBalance({});
  assert.strictEqual(tb.totalDebit, tb.totalCredit);
});

test('an ordinary invoice payment can be voided on its own', () => {
  const { books, client } = setup();
  const inv = books.saveDoc('invoice', { contact: client.id, date: '2026-11-01', lines: [{ description: 'Fee', qty: 1, rate: 100, account: '4450' }] });
  books.postDoc('invoice', inv.id);
  const paid = books.payDoc('invoice', inv.id, { date: '2026-11-02', amount: 100, account: '1000' });
  books.voidPayment('invoice', inv.id, paid.payments[0].journal);
  const after = books.doc('invoice', inv.id);
  assert.strictEqual(after.status, 'open');
  assert.strictEqual(after.balance, 100);
});

test('voiding a deposit that has been spent is refused', () => {
  const { legal, client } = setup();
  const m = legal.saveMatter({ title: 'Matter C', client: client.id });
  const dep = legal.recordTrust({ matter: m.id, kind: 'deposit', date: '2026-11-01', amount: 100 });
  legal.recordTrust({ matter: m.id, kind: 'disbursement', date: '2026-11-02', amount: 40 });
  assert.throws(() => legal.voidTrust(dep.id), /below zero/);
});

test('calendar events and the iCalendar feed', () => {
  const { legal, client } = setup();
  const m = legal.saveMatter({ title: 'Hearing matter', client: client.id });
  legal.saveEvent({ date: '2026-12-01', time: '09:30', end_time: '10:30', title: 'Status hearing, courtroom 3', kind: 'Hearing', matter: m.id, location: 'Courthouse; Room 3' });
  legal.saveEvent({ date: '2026-12-05', title: 'Answer due', kind: 'Deadline', matter: m.id });
  assert.throws(() => legal.saveEvent({ date: '2026-12-01', time: '9am', title: 'Bad' }), /HH:MM/);
  const ics = legal.ics();
  assert.match(ics, /DTSTART:20261201T093000/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261205/);
  assert.match(ics, /LOCATION:Courthouse\\; Room 3/);
  assert.throws(() => legal.deleteMatter(m.id), /calendar events/);
});

test('today is the date on this computer, not UTC (3:30 p.m. in Rarotonga is still the same day)', () => {
  const { execFileSync } = require('child_process');
  const code = `const R = Date; global.Date = class extends R { constructor(...a) { super(...(a.length ? a : ['2026-11-29T01:30:00Z'])); } static now() { return new R('2026-11-29T01:30:00Z').getTime(); } };
    const b = require(${JSON.stringify(require.resolve('../lib/books'))}); process.stdout.write(b.today() + '|' + b.nowLocal());`;
  const out = execFileSync(process.execPath, ['-e', code], { env: { ...process.env, TZ: 'Pacific/Rarotonga' } }).toString();
  assert.strictEqual(out, '2026-11-28|2026-11-28 15:30');
});

test('people on matters cannot be deleted from the directory', () => {
  const { legal, client } = setup();
  legal.saveMatter({ title: 'Kept', client: client.id });
  assert.strictEqual(legal.contactUsed(client.id), true);
});
