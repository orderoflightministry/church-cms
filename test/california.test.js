// A California nonprofit public benefit corporation: its filing reminders, the officer rule in Corporations Code 5213,
// gifts with goods or services received in return, statements per organization, and the 1099-NEC threshold by year.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../lib/store');
const { Books } = require('../lib/books');
const { Org } = require('../lib/org');
const { Ops, form1099Threshold } = require('../lib/ops');
const { californiaNonprofitReminders, ensureCaliforniaReminders, ensureChurchReminders, afterYearEnd, fifteenthOfFifth } = require('../lib/compliance-ca');

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-ca-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new Store(dir, 'DRMA', 'drma'), books = new Books(store), org = new Org(store, books), ops = new Ops(store, books, org);
  return { store, books, org, ops };
}
const pantry = books => books.saveEntity({ name: 'Valley Food Pantry', kind: 'Non-Profit', state: 'CA', incorporated: '2027-01-04', fiscal_year_end: '12-31' });

test('due dates count from the fiscal year end', () => {
  assert.equal(afterYearEnd('12-31', 4, 15), '05-15');   // RRF-1: 4 months and 15 days
  assert.equal(afterYearEnd('06-30', 4, 15), '11-15');
  assert.equal(afterYearEnd('12-31', 0, 120), '04-30');  // annual report: 120 days
  assert.equal(fifteenthOfFifth('12-31'), '05-15');      // 990 and Form 199
  assert.equal(fifteenthOfFifth('06-30'), '11-15');
});

test('a California nonprofit gets its reminders once, dated from incorporation and year end', t => {
  const { books, ops } = setup(t);
  const e = pantry(books);
  const n = ensureCaliforniaReminders(ops, books.entity(e.id));
  assert.equal(n, californiaNonprofitReminders(books.entity(e.id)).length);
  assert.equal(ensureCaliforniaReminders(ops, books.entity(e.id)), 0);
  const mine = ops.compliance().filter(c => c.entity === e.id), by = s => mine.find(c => c.title.startsWith(s));
  assert.equal(by('Statement of Information (SI-100), first').due, '2027-04-04');
  assert.equal(by('Attorney General charity registration').due, '2027-02-03');
  assert.equal(by('IRS exemption application').due, '2029-04-30');
  assert.equal(by('Attorney General annual renewal').due, '05-15');
  assert.equal(by('Franchise Tax Board return').due, '05-15');
  assert.equal(by('EDD payroll report').active, false);
  // The first yearly return is for the first fiscal year: due May 15, 2028, not 2027.
  assert.equal(by('IRS annual return').next_due, '2028-05-15');
  assert.equal(by('IRS exemption application').next_due, '2029-04-30');
  assert.equal(by('EDD payroll report').next_due, '2027-04-30');
  // The Statement of Information comes every two years, at the end of the month the articles were filed.
  const si = by('Statement of Information (SI-100), every two years');
  assert.deepEqual(ops.occurrences(si, '2027-01-01', '2032-12-31'), ['2029-01-31', '2031-01-31']);
  assert.ok(mine.every(c => /https:\/\//.test(c.notes)));
});

test('other organizations get no California reminders', t => {
  const { books, ops } = setup(t);
  const llc = books.saveEntity({ name: 'Farm LLC', kind: 'LLC', state: 'CA' });
  const tx = books.saveEntity({ name: 'Texas Charity', kind: 'Non-Profit', state: 'TX' });
  assert.equal(ensureCaliforniaReminders(ops, books.entity(llc.id)), 0);
  assert.equal(ensureCaliforniaReminders(ops, books.entity(tx.id)), 0);
});

test('Corporations Code 5213: the president or chair cannot also be secretary, treasurer or CFO', t => {
  const { books, org } = setup(t);
  const e = pantry(books);
  org.saveOfficer({ name: 'Alex Test', title: 'President', entity: e.id, term_start: '2027-01-04' });
  assert.throws(() => org.saveOfficer({ name: 'Alex Test', title: 'Chief Financial Officer', entity: e.id, term_start: '2027-01-04' }), /5213/);
  assert.throws(() => org.saveOfficer({ name: 'Alex Test', title: 'Secretary', entity: e.id }), /5213/);
  org.saveOfficer({ name: 'Alex Test', title: 'Director', entity: e.id });                  // other offices are fine
  org.saveOfficer({ name: 'Sam Test', title: 'Secretary', entity: e.id });
  org.saveOfficer({ name: 'Sam Test', title: 'Chief Financial Officer', entity: e.id });   // secretary and CFO together are allowed
  org.saveOfficer({ name: 'Alex Test', title: 'Vice President', entity: e.id });
  // A term that ended before the new one starts is no conflict.
  org.saveOfficer({ name: 'Pat Test', title: 'Treasurer', entity: e.id, term_start: '2027-01-04', term_end: '2027-06-30' });
  org.saveOfficer({ name: 'Pat Test', title: 'Chair', entity: e.id, term_start: '2027-07-01' });
  // The rule is for California nonprofits only.
  const llc = books.saveEntity({ name: 'Farm LLC', kind: 'LLC', state: 'CA' });
  org.saveOfficer({ name: 'Lee Test', title: 'President', entity: llc.id });
  org.saveOfficer({ name: 'Lee Test', title: 'Treasurer', entity: llc.id });
});

test('a gift with goods received: value recorded, deductible part reduced, statement per organization', t => {
  const { books, org, store } = setup(t);
  const e = pantry(books);
  const donor = books.saveContact({ name: 'Dana Donor', kind: 'member' });
  const bank = books.accounts().find(a => a.role === 'bank') || books.accounts().find(a => a.type === 'asset');
  assert.throws(() => org.saveBatch({ date: '2027-03-01', deposit_account: bank.id, entity: e.id, gifts: [{ donor: donor.id, amount: 100, goods_value: 30 }] }), /describe what the donor received/);
  assert.throws(() => org.saveBatch({ date: '2027-03-01', deposit_account: bank.id, entity: e.id, gifts: [{ donor: donor.id, amount: 100, goods: 'Dinner', goods_value: 130 }] }), /between 0 and the gift amount/);
  const b = org.saveBatch({ date: '2027-03-01', deposit_account: bank.id, entity: e.id, gifts: [{ donor: donor.id, amount: 100, goods: 'Benefit dinner', goods_value: 30 }] });
  org.postBatch(b.id);
  const st = org.statement(donor.id, '2027', e.id);
  assert.equal(st.total, 100); assert.equal(st.deductible, 70); assert.equal(st.gifts[0].goods, 'Benefit dinner');
  assert.equal(org.statement(donor.id, '2027', 'main').gifts.length, 0);
  assert.deepEqual(org.donorsForYear('2027', e.id), [donor.id]);
  assert.deepEqual(org.donorsForYear('2027', 'main'), []);
  assert.ok(store);
});

test('1099-NEC threshold follows the year the payments were made', () => {
  assert.equal(form1099Threshold(2025, 2000), 600);
  assert.equal(form1099Threshold(2026, 600), 2000);
  assert.equal(form1099Threshold(2027, 2000), 2100);
  assert.equal(form1099Threshold(2028, 2250), 2250);
});

test('a California church: Statement of Information every two years, and the officer rule (Corporations Code 9213)', t => {
  const { store, org, ops } = setup(t);
  const s = { ...store.readSettings(), org_type: 'church', name: 'Test Church', city_state_zip: 'Sampletown, CA 00000', incorporated: '2015-03-10' };
  store.writeSettings(s);
  assert.equal(ensureChurchReminders(ops, s), 1);
  assert.equal(ensureChurchReminders(ops, s), 0);
  const si = ops.compliance().find(c => c.source === 'ca-church');
  assert.equal(si.due, '03-31'); assert.equal(si.anchor_year % 2, 2015 % 2);
  org.saveOfficer({ name: 'Casey Test', title: 'Chair', entity: 'main' });
  assert.throws(() => org.saveOfficer({ name: 'Casey Test', title: 'Treasurer', entity: 'main' }), /9213/);
  // Outside California, or without an incorporation date, nothing is added and the rule does not apply.
  const tx = { ...s, city_state_zip: 'Austin, TX 78701' };
  store.writeSettings(tx);
  assert.equal(ensureChurchReminders(ops, { ...tx }), 0);
  org.saveOfficer({ name: 'Casey Test', title: 'Secretary', entity: 'main' });
});

test('the legal office decides the officer rule when the title does not say', t => {
  const { store, org } = setup(t);
  store.writeSettings({ ...store.readSettings(), org_type: 'church', city_state_zip: 'Sampletown, CA 00000' });
  org.saveOfficer({ name: 'Casey Test', title: 'Presiding Elder', legal_office: 'president', entity: 'main' });
  assert.throws(() => org.saveOfficer({ name: 'Casey Test', title: 'Keeper of the Purse', legal_office: 'cfo', entity: 'main' }), /9213/);
  assert.throws(() => org.saveOfficer({ name: 'Casey Test', title: 'Treasurer', entity: 'main' }), /9213/);
  // A person from People and the same name typed in are the same person.
  // "None of these" takes the office out of the rule even if its title has a listed word.
  org.saveOfficer({ name: 'Casey Test', title: 'Secretary of Missions', legal_office: 'other', entity: 'main' });
  const kept = store.list('Officers').find(o => o.title === 'Presiding Elder');
  assert.equal(kept.legal_office, 'president');
  org.saveOfficer({ name: 'Casey Test', title: 'Presiding Elder', entity: 'main', term_end: '2030-12-31' }, kept.id);
  assert.equal(store.get('Officers', kept.id).legal_office, 'president');
});

test('the officer check matches a person from People and the same name typed in', t => {
  const { store, books, org } = setup(t);
  store.writeSettings({ ...store.readSettings(), org_type: 'church', city_state_zip: 'Sampletown, CA 00000' });
  const p = books.saveContact({ name: 'Morgan Test', kind: 'member' });
  org.saveOfficer({ person: p.id, title: 'Presiding Elder', legal_office: 'president', entity: 'main' });
  assert.throws(() => org.saveOfficer({ name: 'Morgan Test', title: 'Treasurer', entity: 'main' }), /9213/);
});

test('each kind of organization gets its federal and California filings', t => {
  const { books, ops } = setup(t);
  const { ensureEntityReminders } = require('../lib/compliance-ca');
  const mk = (name, kind, extra = {}) => { const e = books.saveEntity({ name, kind, state: 'CA', incorporated: '2027-01-04', fiscal_year_end: '12-31', ...extra }); ensureEntityReminders(ops, books.entity(e.id)); return ops.compliance().filter(c => c.entity === e.id); };
  const due = (list, start) => { const c = list.find(x => x.title.startsWith(start)); assert.ok(c, start); return c; };
  const corp = mk('Test Corp', 'C-Corporation');
  assert.equal(due(corp, 'Federal corporation return (Form 1120)').due, '04-15');
  assert.equal(due(corp, 'California corporation return (Form 100)').next_due, '2028-04-15');
  assert.equal(due(corp, 'Statement of Information, every year').next_due, '2028-01-31');
  const s = mk('Test S', 'S-Corporation');
  assert.equal(due(s, 'Federal S corporation return').due, '03-15');
  assert.equal(due(s, 'California S corporation return').due, '03-15');
  const llc = mk('Test LLC', 'LLC');
  assert.equal(due(llc, 'California LLC annual tax').due, '04-15');
  assert.equal(due(llc, 'California LLC estimated fee').due, '06-15');
  assert.equal(due(llc, 'California LLC return (Form 568)').due, '03-15');
  assert.equal(due(llc, 'Statement of Information, every two years').frequency, 'biennially');
  const trust = mk('Test Trust', 'Trust');
  assert.equal(due(trust, 'Trust income tax return').due, '04-15');
  assert.match(due(trust, "Trustee's account").notes, /16062/);
  const est = mk('Test Estate', 'Estate', { fiscal_year_end: '06-30' });
  assert.equal(due(est, 'Estate income tax return').due, '10-15');
  assert.equal(due(est, 'Inventory and appraisal').due, '2027-05-04');
  const sole = mk('Test Sole', 'Sole Proprietor');
  assert.equal(due(sole, 'Fictitious business name').due, '2032-01-04');
  assert.equal(mk('Test PMA', 'Private Membership Association').length, 0);
  // Outside California only the federal returns are added.
  const tx = books.saveEntity({ name: 'Texas Corp', kind: 'C-Corporation', state: 'TX', fiscal_year_end: '12-31' });
  ensureEntityReminders(ops, books.entity(tx.id));
  assert.deepEqual(ops.compliance().filter(c => c.entity === tx.id).map(c => c.title.split(':')[0]), ['Federal corporation return (Form 1120)']);
});

test('a record whose type is just "Corporation" is treated as a C corporation', t => {
  const { books, ops } = setup(t);
  const { ensureEntityReminders } = require('../lib/compliance-ca');
  const e = books.saveEntity({ name: 'Old Corp', kind: 'Corporation', state: 'CA', incorporated: '2026-02-10' });
  assert.ok(ensureEntityReminders(ops, books.entity(e.id)) >= 3);
});
