// Corporate kit files: imports never overwrite a document already in the kit, and kitchen stock is filed in the kitchen folder under the permits folder.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../lib/store');
const { Books } = require('../lib/books');
const { Org } = require('../lib/org');
const { Kit } = require('../lib/kit');
const { createZip } = require('../lib/zip');

function numbered(t) {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-kit-'));
  t.after(() => fs.rmSync(vault, { recursive: true, force: true }));
  for (const d of ['003. ENTITIES', '004. CHURCH RECORDS', '005. PEOPLE', '006. OPERATIONS']) fs.mkdirSync(path.join(vault, d));
  const store = new Store(vault, 'DRMA', 'numbered');
  return { vault, store, books: new Books(store), kit: new Kit(store) };
}

test('importing a kit zip keeps a different document already there and skips an identical one', t => {
  const { kit } = numbered(t);
  const top = kit.roots()[0].label;
  kit.upload(top, 'Resolution.md', Buffer.from('original'));
  const n = kit.importZip(createZip([{ name: 'Resolution.md', data: Buffer.from('replacement') }, { name: 'Bylaws.md', data: Buffer.from('bylaws') }]), top);
  assert.equal(n, 2);
  const names = kit.documents().map(d => d.name).sort();
  assert.ok(names.includes('Resolution.md') && names.includes('Resolution (2).md') && names.includes('Bylaws.md'), names.join(', '));
  assert.equal(fs.readFileSync(path.join(kit.folderPath(top), 'Resolution.md'), 'utf8'), 'original');
  assert.equal(kit.importZip(createZip([{ name: 'Bylaws.md', data: Buffer.from('bylaws') }]), top), 0);
});

test('a zip with Windows backslash paths keeps its files inside their folders', t => {
  const { kit } = numbered(t);
  kit.importZip(createZip([{ name: 'Minutes\\2026 Organizational Minutes.md', data: Buffer.from('m') }]), kit.roots()[0].label);
  const d = kit.documents().find(x => x.name === '2026 Organizational Minutes.md');
  assert.ok(d, 'imported'); assert.match(d.folder, /Minutes$/);
});

test('the kitchen\'s stock is filed in 6. MISC FORMS - PERMITS/6.1 KITCHEN/6.1.3 INVENTORY of the kitchen entity', t => {
  const { books, store, vault } = numbered(t);
  const org = new Org(store, books);
  const k = books.saveEntity({ name: 'Saltwater Table', kit_type: 'llc', kitchen: true });
  const i = org.saveItem({ name: 'Turnips', location: 'Kitchen', entity: k.id, unit: 'lb', unit_cost: 1, quantity: 5 });
  const file = path.relative(vault, org.item(i.id)._file).split(path.sep).join('/');
  assert.match(file, /6\. MISC FORMS - PERMITS\/6\.1 KITCHEN\/6\.1\.3 INVENTORY\/Turnips\.md$/);
  assert.equal(org.items().length, 1);
});
