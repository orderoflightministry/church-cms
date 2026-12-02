const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../lib/store');
const { Books } = require('../lib/books');
const { Org } = require('../lib/org');
const { Kit } = require('../lib/kit');
const { Enterprise, FORMS, VOLUMES } = require('../lib/enterprise');

function fixture(t, numbered = false) {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-enterprise-'));
  t.after(() => fs.rmSync(vault, { recursive: true, force: true }));
  if (numbered) for (const d of ['003. ENTITIES', '004. CHURCH RECORDS', '005. PEOPLE', '006. OPERATIONS']) fs.mkdirSync(path.join(vault, d));
  const store = new Store(vault, 'DRMA', numbered ? 'numbered' : 'drma');
  const books = new Books(store), org = new Org(store, books), kit = new Kit(store);
  const e = new Enterprise(store, books, { org, kit });
  const form = Object.keys(FORMS)[0];
  const input = { form, entity: 'main', title: 'Synthetic record', notes: 'Example only\n' };
  return { vault, store, books, org, kit, e, form, input };
}

test('the catalog is read from the forms file and the main organization can be chosen', t => {
  const { e, input } = fixture(t);
  assert.ok(Object.keys(e.catalog()).length >= 20);
  const a = e.save(input);
  assert.equal(a.entity, 'main');
  assert.equal(a.posting, 'memorandum');
});

test('records are append-only revisions chained by digest', t => {
  const { e, input } = fixture(t);
  const a = e.save(input), b = e.save({ ...input, notes: 'Revision two', expected_revision: 1 }, a.record_id);
  assert.equal(b.revision, 2);
  assert.equal(b.previous_digest, a.content_digest);
  assert.equal(e.history(a.record_id)[0].notes, input.notes);
  assert.equal(e.list().length, 1);
  assert.throws(() => e.save({ ...input, expected_revision: 1 }, a.record_id), /conflict/);
});

test('invalid organizations, forms, fields and posting are refused', t => {
  const { e, input } = fixture(t);
  for (const change of [{ entity: 'unknown' }, { form: '__proto__' }, { posting: 'posted' }, { title: '' }, { transactions: ['JE-9999'] }, { fields: { 'Not a field': 'x' } }, { memorandum: [{ label: 'Value', amount: 'abc' }] }])
    assert.throws(() => e.save({ ...input, ...change }));
  assert.throws(() => e.history('../outside'), /Invalid/);
});

test('a revision changed after saving is detected', t => {
  const { e, input } = fixture(t);
  const a = e.save(input);
  fs.appendFileSync(path.join(e.directory(a.record_id), '00000001.md'), 'altered');
  assert.throws(() => e.history(a.record_id), /changed after it was saved|mismatch/);
});

test('memorandum amounts never reach the ledger', t => {
  const { e, books, input } = fixture(t);
  const before = books.journal().length;
  e.save({ ...input, memorandum: [{ label: 'Internal service valuation', amount: 12500, basis: 'Hours times standard rate' }] });
  assert.equal(books.journal().length, before);
  assert.deepEqual(e.memorandumSummary().map(r => [r.label, r.amount]), [['Internal service valuation', 12500]]);
});

test('a document is filled in from the organization, officers, transactions and memorandum amounts', t => {
  const { e, books, org, store, input } = fixture(t);
  store.writeSettings({ ...store.readSettings(), name: 'Sample Fellowship', legal_name: 'Sample Fellowship (fictional)' });
  const p = books.saveContact({ name: 'Pat Example', kind: 'member' });
  const o = org.saveOfficer({ person: p.id, title: 'Presiding Elder', body: 'Elders', entity: 'main' });
  const j = books.saveEntry({ date: '2026-01-05', memo: 'Example', lines: [{ account: '5320', debit: 250, credit: 0 }, { account: '1000', debit: 0, credit: 250 }] });
  const r = e.save({ ...input, officers: [o.id], transactions: [j.id], memorandum: [{ label: 'Valuation', amount: 99 }], governing: 'Article 12; Schedule F' });
  const d = e.document(r.record_id);
  for (const want of ['Sample Fellowship (fictional)', 'Pat Example', 'Presiding Elder', j.id, '250.00', 'Not posted to the ledger', 'Article 12; Schedule F'])
    assert.ok(d.body.includes(want), `document mentions ${want}`);
});

test('the six volumes are set up on request and documents are filed without overwriting', t => {
  const { e, input } = fixture(t, true);
  const s = e.setupVolumes();
  assert.equal(s.made.length, VOLUMES.length);
  assert.equal(e.setupVolumes().made.length, 0);
  const r = e.save(input);
  const a = e.fileDocument(r.record_id, { title: 'Filed', body: '# Filed\n' });
  const b = e.fileDocument(r.record_id, { title: 'Filed', body: '# Filed again\n' });
  assert.notEqual(a.path, b.path);
  assert.match(a.path, /Volume III/);
  const vol = e.volumeContents().find(v => v.number === 'III');
  assert.equal(vol.documents.length, 2);
  assert.equal(vol.documents[0].adopted, false);
});

test('a form whose text is in Volume III is filled in word for word, with only known particulars added', t => {
  const { e, kit, books, input } = fixture(t, true);
  e.setupVolumes();
  const dir = kit.folderPath(e.volumeFolder('III'));
  fs.writeFileSync(path.join(dir, 'Form.md'), `---\ndocument_id: "V03-FRM-${input.form}"\nversion: "1.0"\nadopted: false\n---\n\nIntroduction.\n\n1. Standardized printable form\n\n# THE FORM\n\nParticipating Entity Reference:\n\nPrepared By:\n\nOriginating Transaction Identifier:\n`);
  const j = books.saveEntry({ date: '2026-01-05', memo: 'Example', lines: [{ account: '5320', debit: 10, credit: 0 }, { account: '1000', debit: 0, credit: 10 }] });
  const r = e.save({ ...input, transactions: [j.id] });
  const body = e.document(r.record_id).body;
  assert.match(body, /^# THE FORM/);
  assert.ok(!body.includes('Introduction.'));
  assert.match(body, /Participating Entity Reference: .+\(main\)/);
  assert.match(body, /\nPrepared By:\n/);
  assert.ok(body.includes(`Originating Transaction Identifier: ${j.id}`));
});
