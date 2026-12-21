// Officer and entity pages: their profile fields and documents, with uploads filed in the corporate kit.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../lib/store');
const { Books } = require('../lib/books');
const { Org } = require('../lib/org');
const { Kit } = require('../lib/kit');
const { Profiles } = require('../lib/profiles');

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-prof-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new Store(dir, 'DRMA', 'drma'), books = new Books(store), org = new Org(store, books), kit = new Kit(store);
  return { dir, store, books, org, kit, profiles: new Profiles(store, books, org, kit), file: rel => path.join(store.root, ...rel.split('/')) };
}
const b64 = s => Buffer.from(s).toString('base64');

test('officer page fields are saved, and kept when the form does not send them', t => {
  const { org, store } = setup(t);
  const o = org.saveOfficer({ name: 'Pat Example', title: 'Secretary', badge_no: 'B-7', summary: 'Keeps the minutes.', bio: 'A longer biography.', duties: 'Minutes\nSeal', reports_to: 'The board' });
  const saved = store.get('Officers', o.id);
  assert.equal(saved.badge_no, 'B-7'); assert.equal(saved.duties, 'Minutes\nSeal'); assert.equal(saved.reports_to, 'The board');
  org.saveOfficer({ name: 'Pat Example', title: 'Secretary', term_end: '2027-12-31' }, o.id);
  const again = store.get('Officers', o.id);
  assert.equal(again.badge_no, 'B-7'); assert.equal(again.bio, 'A longer biography.'); assert.equal(again.term_end, '2027-12-31');
});

test('officer documents: listed, uploaded into the kit officers folder, kept on edit, removed from the page only', t => {
  const { org, store, profiles, file } = setup(t);
  const o = org.saveOfficer({ name: 'Pat Example', title: 'Secretary' });
  assert.throws(() => profiles.saveDocument({ kind: 'officer', owner: o.id }), /Name the document/);
  assert.throws(() => profiles.saveDocument({ kind: 'nobody', owner: o.id, title: 'x' }), /officer or entity/);
  const plain = profiles.saveDocument({ kind: 'officer', owner: o.id, title: 'Letter of appointment', type: 'Letter of appointment', status: 'Pending' });
  assert.equal(plain.path, '');
  const oath = profiles.saveDocument({ kind: 'officer', owner: o.id, title: 'Oath of office', type: 'Oath of office', status: 'Signed', date: '2027-01-02', filename: 'oath.pdf', data: b64('%PDF oath') });
  assert.equal(oath.path, 'Corporate Kit/Officers and Directors/oath.pdf');
  assert.equal(fs.readFileSync(file(oath.path), 'utf8'), '%PDF oath');
  // Changing the record from the edit form keeps the documents.
  org.saveOfficer({ name: 'Pat Example', title: 'Secretary', notes: 'Edited' }, o.id);
  assert.equal(store.get('Officers', o.id).documents.length, 2);
  // Changing a document without a new file keeps its file.
  const changed = profiles.saveDocument({ kind: 'officer', owner: o.id, id: oath.id, title: 'Oath of office', type: 'Oath of office', status: 'Recorded' });
  assert.equal(changed.path, oath.path); assert.equal(changed.status, 'Recorded');
  // An unknown status becomes Draft; an unknown kind becomes Other.
  const odd = profiles.saveDocument({ kind: 'officer', owner: o.id, title: 'Odd', type: 'Nonsense', status: 'Nonsense' });
  assert.equal(odd.status, 'Draft'); assert.equal(odd.type, 'Other');
  profiles.removeDocument({ kind: 'officer', owner: o.id, id: oath.id });
  assert.equal(store.get('Officers', o.id).documents.some(d => d.id === oath.id), false);
  assert.ok(fs.existsSync(file(oath.path)), 'the file stays in the corporate kit');
  assert.throws(() => profiles.removeDocument({ kind: 'officer', owner: o.id, id: oath.id }), /not found/);
});

test('entity documents go to its formation folder when it has one, and survive Edit details', t => {
  const { books, kit, profiles, file } = setup(t);
  const e = books.saveEntity({ name: 'Lux Farm LLC', kind: 'LLC' });
  kit.addFolder('Articles of Incorporation', 'Sub-Corporations/Lux Farm LLC');
  kit.addFolder('Board Minutes', 'Sub-Corporations/Lux Farm LLC');
  const d = profiles.saveDocument({ kind: 'entity', owner: e.id, title: 'Articles of Organization', type: 'Articles of incorporation', status: 'Recorded', filename: 'articles.pdf', data: b64('x') });
  assert.equal(d.path, 'Corporate Kit/Sub-Corporations/Lux Farm LLC/Articles of Incorporation/articles.pdf');
  assert.ok(fs.existsSync(file(d.path)));
  books.saveEntity({ ...books.entity(e.id), ein: '12-3456789', documents: undefined }, e.id);
  assert.equal(books.entity(e.id).documents.length, 1);
  assert.equal(books.entity(e.id).ein, '12-3456789');
});
