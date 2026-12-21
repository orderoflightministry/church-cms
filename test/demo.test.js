const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build } = require('../lib/demo');
const { Store } = require('../lib/store');

const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-demo-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

test('the demonstration vault is fictional, balanced per entity and marked as a demonstration', t => {
  const vault = path.join(tmp(t), 'demo');
  const { books, store } = build(vault);
  assert.equal(store.readSettings().demonstration, true);
  // No government identification numbers anywhere.
  assert.equal(store.readSettings().ein, '');
  for (const e of books.entities()) { assert.equal(e.ein, ''); assert.doesNotMatch(e.name, /\(DEMO\)/); assert.equal(e.parent, 'none'); }
  const byEntity = {};
  for (const j of books.journal()) for (const l of j.lines) byEntity[l.entity] = Math.round(((byEntity[l.entity] || 0) + l.debit - l.credit) * 100) / 100;
  for (const v of Object.values(byEntity)) assert.equal(v, 0);
  assert.equal(Object.keys(byEntity).length, 4);
});

test('the legal services expenditure is recognized once, through accrual, note and partial payment', t => {
  const { books, entities } = build(path.join(tmp(t), 'demo'));
  const sum = acct => books.journal().flatMap(j => j.lines).filter(l => l.entity === entities.sole.id && l.account === acct).reduce((s, l) => s + l.debit - l.credit, 0);
  assert.equal(sum('5320'), 1500);   // expensed once
  assert.equal(sum('2210'), 0);      // accrued obligation moved to the note
  assert.equal(sum('2600'), -1000);  // note balance after a 500 partial payment
  assert.equal(sum('5700'), 15);     // interest is the only new expense
});

test('it refuses a vault that is not a demonstration vault', t => {
  const live = tmp(t);
  new Store(live, 'DRMA');           // a real (non-demonstration) vault
  assert.throws(() => build(live), /not an empty folder or a demonstration vault/);
});

test('building again does not duplicate the examples', t => {
  const vault = path.join(tmp(t), 'demo');
  const n = build(vault).books.journal().length;
  const again = build(vault);
  assert.equal(again.built, false);
  assert.equal(again.books.journal().length, n);
});

test('memorandum records sit beside the books without changing them', t => {
  const vault = path.join(tmp(t), 'demo');
  const { books, store } = build(vault);
  const { Enterprise } = require('../lib/enterprise');
  const e = new Enterprise(store, books);
  const recs = e.list();
  assert.ok(recs.length >= 3);
  for (const r of recs) { assert.equal(r.posting, 'memorandum'); assert.equal(r.record_context, 'demonstration'); }
  assert.ok(!books.journal().some(j => /valuation|hypothetical/i.test(j.memo)));
});
