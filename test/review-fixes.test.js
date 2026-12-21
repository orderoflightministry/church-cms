// The share ledger's holders after a transfer, fixed assets on the books, and the sample records of the demonstration.
// Fictional records only: the demonstration vault, built in a temporary folder.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build, seedSamples } = require('../lib/demo');
const { Registers } = require('../lib/registers');

const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-rf-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

test('after a transfer the new holder owns the units and the old holder drops off', t => {
  const { store, books } = build(path.join(tmp(t), 'demo'));
  const r = new Registers(store, books);
  r.issue({ date: '2026-12-18', holder: 'Jordan Example', class: 'Common', units: 100 });
  r.transfer({ date: '2026-12-18', from: 'Jordan Example', holder: 'Sam Example', class: 'Common', units: 60 });
  assert.deepEqual(r.holdings('main').map(h => [h.holder, h.units]), [['Sam Example', 60], ['Jordan Example', 40]]);
  // The same name typed with other capitals or spaces is the same holder.
  r.transfer({ date: '2026-12-19', from: 'jordan  example', holder: 'Sam Example', class: 'common', units: 40 });
  assert.deepEqual(r.holdings('main').map(h => [h.holder, h.units]), [['Sam Example', 100]]);
  assert.throws(() => r.transfer({ date: '2026-12-19', from: 'Jordan Example', holder: 'Lee', class: 'Common', units: 1 }), /holds 0/);
});

test('a fixed asset is posted to the books, changed with it, and voided when deleted', t => {
  const { store, books } = build(path.join(tmp(t), 'demo'));
  const r = new Registers(store, books);
  const bank = books.accounts().find(a => a.role === 'bank');
  const bal = id => books.journal().filter(j => j.status !== 'void').flatMap(j => j.lines).filter(l => l.account === id && l.entity === 'main').reduce((s, l) => s + l.debit - l.credit, 0);
  const before = { eq: bal('1510'), bank: bal(bank.id) };
  const a = r.saveAsset({ name: 'Projector', cost: 1200, in_service: '2026-12-01', life_years: 5, entity: 'main' });
  assert.ok(a.journal);
  assert.equal(a.account, '1510');
  assert.equal(Math.round((bal('1510') - before.eq) * 100) / 100, 1200);
  assert.equal(Math.round((bal(bank.id) - before.bank) * 100) / 100, -1200);
  // Changing the cost changes the same entry; no second purchase is posted.
  const b = r.saveAsset({ name: 'Projector', cost: 1500, in_service: '2026-12-01', life_years: 5, entity: 'main' }, a.id);
  assert.equal(b.journal, a.journal);
  assert.equal(Math.round((bal('1510') - before.eq) * 100) / 100, 1500);
  // Bought on account: Accounts Payable is credited instead of the bank.
  const c = r.saveAsset({ name: 'Copier', cost: 800, in_service: '2026-12-02', life_years: 4, paid_from: '2000', entity: 'main' });
  assert.ok(books.entry(c.journal).lines.some(l => l.account === '2000' && l.credit === 800));
  r.removeAsset(a.id);
  assert.equal(books.entry(a.journal).status, 'void');
  assert.equal(Math.round((bal('1510') - before.eq) * 100) / 100, 800);
});

test('the demonstration has samples for every screen that started empty, once, without labels', async t => {
  const { store, books } = build(path.join(tmp(t), 'demo'));
  const errors = await seedSamples(store);
  assert.deepEqual(errors, []);
  const list = f => store.list(f);
  assert.ok(list('Strategy').length >= 3, 'objectives');
  const sops = list('Corporate Kit/SOPs and Workflows');
  assert.ok(sops.some(x => x.kind === 'workflow') && sops.some(x => x.kind === 'sop'), 'SOPs and workflows');
  assert.ok(list('Purchase Orders').length >= 2, 'purchase orders');
  const { Org } = require('../lib/org');
  assert.ok(new Org(store, books).items().length >= 5, 'inventory');
  assert.deepEqual(await seedSamples(store), [], 'added once');
  for (const e of books.entities()) assert.doesNotMatch(`${e.name} ${e.legal_name}`, /\(DEMO\)|\(fictional/);
  assert.doesNotMatch(store.readSettings().legal_name, /\(fictional/);
});

test('Records, Forms lists every Volume III form under a known series', () => {
  const forms = require('../lib/enterprise-forms.json');
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'enterprise.js'), 'utf8');
  const block = src.match(/const FORM_CATEGORIES = \{([\s\S]*?)\};/)[1];
  const named = Object.fromEntries([...block.matchAll(/([A-Z]{3}): '([^']+)'/g)].map(m => [m[1], m[2]]));
  assert.equal(Object.keys(forms).length, 253);
  assert.equal(Object.keys(named).length, 16);
  for (const k of Object.keys(forms)) assert.ok(named[k.split('-')[0]], `${k} falls under a named category on the Forms screen`);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8'), /\['sep', 'Records'\][^\n]*\['forms', 'Forms'\]/);
});
