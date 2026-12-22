// Giving an officer a note brings in the notes and text files it links to, one level deep, after the owner ticks them.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Council } = require('../lib/council');
const { Vault, wikilinks } = require('../lib/silos');

const ROOT = path.join(__dirname, '..', 'public', 'personnel', 'registry');
const ai = { running: () => false, ask: async m => ({ model: m, answer: 'Fictional answer' }) };

function setup(t, files, excluded = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-links-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'vault');
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), body);
  }
  const shut = excluded.map(d => fs.realpathSync(path.join(root, d)));
  const v = new Vault(root, f => shut.some(d => f === d || f.startsWith(d + path.sep)));
  const c = new Council(path.join(dir, 'ICC'), ROOT, ai);
  const call = (op, d = {}) => c.dispatch('church', op, { agent: 'irene-cho', ...d }, v);
  return { c, v, root, call };
}
const ctx = (c, q) => c.context('church', 'irene-cho', q, false).ctx;

test('wikilinks: labels, headings, embeds and paths, not code', () => {
  assert.deepEqual(wikilinks('See [[A note|the note]], [[B#Part 2]], ![[c.txt]], [[Folder/D]] and [[#Local]].\n```\n[[Hidden]]\n```\n`[[Inline]]` [[A note]]'),
    ['A note', 'B', 'c.txt', 'Folder/D']);
});

test('links: resolved as Obsidian does, one level only, and only what is ticked', async t => {
  const s = setup(t, {
    'Officers/Irene.md': 'Study [[Herbal Basics|the basics]], [[Shelf/Remedies.txt]], [[Notes/Seasons]] and [[Missing Book]].',
    'Library/Herbal Basics.md': 'fictional basics, which link [[Deeper]]',
    'Library/Deeper.md': 'fictional deeper note',
    'Library/Shelf/Remedies.txt': 'fictional remedies',
    'Notes/Seasons.md': 'fictional seasons',
    'Other/Notes/Seasons.md': 'fictional seasons, far copy',
  });
  const p = await s.call('silo-preview', { path: 'Officers/Irene.md', kind: 'file' });
  assert.deepEqual(p.items.map(i => i.path), ['Officers/Irene.md']);
  assert.deepEqual(p.linked.map(i => i.path), ['Library/Herbal Basics.md', 'Library/Shelf/Remedies.txt', 'Notes/Seasons.md']);
  assert.deepEqual(p.linked[0].from, ['Officers/Irene.md']);
  assert.deepEqual(p.unreadable.map(u => [u.link, u.reason]), [['Missing Book', 'Not found in the vault']]);

  await assert.rejects(s.call('silo-grant', { ...p, consent: true, include: ['Library/Deeper.md'] }), /Preview again/);
  const g = await s.call('silo-grant', { ...p, consent: true, include: ['Library/Herbal Basics.md', 'Notes/Seasons.md'] });
  assert.equal(g.count, 3);
  const c = ctx(s.c, 'fictional');
  assert.match(c, /fictional basics/); assert.match(c, /fictional seasons/);
  assert.doesNotMatch(c, /fictional remedies/); assert.doesNotMatch(c, /deeper note/); assert.doesNotMatch(c, /far copy/);
  const state = (await s.call('silo-state'))[0];
  assert.deepEqual(JSON.parse(state.unticked), ['Library/Shelf/Remedies.txt']);

  // Refresh picks up a changed linked note.
  fs.writeFileSync(path.join(s.root, 'Notes', 'Seasons.md'), 'fictional seasons, revised');
  const r = await s.call('silo-preview', { path: 'Officers/Irene.md', kind: 'file' });
  assert.notEqual(r.manifest, p.manifest);
  await s.call('silo-refresh', { id: g.id, ...r, consent: true, include: ['Library/Herbal Basics.md', 'Notes/Seasons.md'] });
  assert.match(ctx(s.c, 'revised'), /fictional seasons, revised/);
});

test('links: a changed linked note stops the grant until previewed again', async t => {
  const s = setup(t, { 'a.md': '[[b]]', 'b.md': 'fictional b' });
  const p = await s.call('silo-preview', { path: 'a.md', kind: 'file' });
  fs.writeFileSync(path.join(s.root, 'b.md'), 'fictional b, changed');
  await assert.rejects(s.call('silo-grant', { ...p, consent: true, include: ['b.md'] }), /Preview again/);
});

test('links: a book card brings its text version, whole or in parts; a PDF alone is listed as unreadable', async t => {
  const s = setup(t, {
    'Officers/Irene.md': '[[Plant Lore]] [[Big Herbal]] [[Old Remedies]] [[Scanned.pdf]] [[Field Guide.pdf]]',
    'Library/Plant Lore.md': '# Plant Lore\n\n[[plant-lore-1901.pdf]]',
    'Library/Plant Lore.txt': 'fictional plant lore text',
    'Library/Big Herbal.md': '# Big Herbal\n\n[[big herbal scan.pdf]]',
    'Library/Big Herbal, part 2 of 2.txt': 'fictional herbal part two',
    'Library/Big Herbal, part 1 of 2.txt': 'fictional herbal part one',
    'Library/Old Remedies.md': '# Old Remedies\n\n[[Old Remedies 1890.pdf]]',
    'Library/Old Remedies 1890.txt': 'fictional remedies text under the PDF name',
    'Review/plant-lore-1901.pdf': '%PDF-1.4 fictional',
    'Review/big herbal scan.pdf': '%PDF-1.4 fictional',
    'Review/Old Remedies 1890.pdf': '%PDF-1.4 fictional',
    'Review/Scanned.pdf': '%PDF-1.4 fictional',
    'Review/Field Guide.pdf': '%PDF-1.4 fictional',
    'Review/Field Guide.txt': 'fictional field guide text',
  });
  const p = await s.call('silo-preview', { path: 'Officers/Irene.md', kind: 'file' });
  assert.deepEqual(p.linked.map(i => i.path), ['Library/Big Herbal, part 1 of 2.txt', 'Library/Big Herbal, part 2 of 2.txt', 'Library/Big Herbal.md',
    'Library/Old Remedies 1890.txt', 'Library/Old Remedies.md', 'Library/Plant Lore.md', 'Library/Plant Lore.txt', 'Review/Field Guide.txt']);
  assert.deepEqual(p.unreadable.map(u => [u.path, u.reason]), [['Review/Scanned.pdf', 'No readable text']]);
});

test('links: a card with no text version is listed as having no readable text', async t => {
  const s = setup(t, { 'n.md': '[[Card]]', 'Card.md': '[[Card.pdf]]', 'Card.pdf': '%PDF' });
  const p = await s.call('silo-preview', { path: 'n.md', kind: 'file' });
  assert.deepEqual(p.linked.map(i => i.path), ['Card.md']);
  assert.deepEqual(p.unreadable.map(u => [u.path, u.reason]), [['Card.md', 'No readable text']]);
});

test("links: DRMA's own folders stay out, and the size limits still hold", async t => {
  const s = setup(t, {
    'n.md': '[[Secret]] [[Huge]] [[Blank]]',
    'DRMA-enterprise/Secret.md': 'program file',
    'Huge.md': 'x'.repeat(1000001),
    'Blank.md': '  \n',
  }, ['DRMA-enterprise']);
  const p = await s.call('silo-preview', { path: 'n.md', kind: 'file' });
  assert.deepEqual(p.linked, []);
  assert.deepEqual(p.unreadable.map(u => [u.link, u.reason]), [['Secret', 'Not found in the vault'], ['Huge', 'Over 1,000,000 characters'], ['Blank', 'Empty']]);
});

test('links: a granted folder follows the links in its notes, without repeating its own files', async t => {
  const s = setup(t, { 'Set/a.md': '[[b]] [[c]]', 'Set/b.md': 'fictional b', 'c.md': 'fictional c' });
  const p = await s.call('silo-preview', { path: 'Set', kind: 'folder' });
  assert.deepEqual(p.items.map(i => i.path), ['Set/a.md', 'Set/b.md']);
  assert.deepEqual(p.linked.map(i => i.path), ['c.md']);
  const g = await s.call('silo-grant', { ...p, consent: true });
  assert.equal(g.count, 2);
});

test('links: a heading link brings only that section, and an ordinary note is not taken for a book card', async t => {
  const long = '# CANON BOOK\n\nIntro text.\n\n## CHAPTER IX\nfictional chapter nine\n\n## CHAPTER X: Of Officers\nfictional chapter ten\n### Article 1\nfictional article one\n```\n# not a heading\n```\n## CHAPTER XI\nfictional chapter eleven\n\n' +
    'See [[Figure.png]] and [[Appendix.pdf]].\n' + 'filler text '.repeat(100);
  const s = setup(t, {
    'Officers/Irene.md': 'Read [[Canons#CHAPTER X: Of Officers|chapter ten]] and [[Canons#Missing Heading]] and [[Rules#Part 2]] and [[Rules]].',
    'Library/Canons.md': long,
    'Library/Figure.png': 'png', 'Library/Appendix.pdf': '%PDF',
    'Library/Rules.md': '# Rules\n## Part 1\nfictional one\n## Part 2\nfictional two',
  });
  const p = await s.call('silo-preview', { path: 'Officers/Irene.md', kind: 'file' });
  assert.deepEqual(p.linked.map(i => [i.path, i.section]), [
    ['Library/Canons.md#CHAPTER X: Of Officers', 'CHAPTER X: Of Officers'], ['Library/Rules.md', '']]);
  assert.deepEqual(p.unreadable.map(u => [u.link, u.reason]), [['Canons#Missing Heading', 'Heading not found']]);
  const g = await s.call('silo-grant', { ...p, consent: true, include: ['Library/Canons.md#CHAPTER X: Of Officers'] });
  assert.equal(g.count, 2);
  assert.equal((await s.call('silo-state'))[0].items.find(i => i.path.includes('#')).path, 'Library/Canons.md#CHAPTER X: Of Officers');
  const c = ctx(s.c, 'fictional chapter');
  assert.match(c, /fictional chapter ten/); assert.match(c, /fictional article one/); assert.match(c, /not a heading/);
  assert.doesNotMatch(c, /fictional chapter nine/); assert.doesNotMatch(c, /fictional chapter eleven/);
});

test('links: a section of a note that comes in whole is not listed twice', async t => {
  const s = setup(t, { 'n.md': '[[Rules#Part 2]] [[Rules]]', 'Rules.md': '# Rules\n## Part 1\nfictional one\n## Part 2\nfictional two' });
  const p = await s.call('silo-preview', { path: 'n.md', kind: 'file' });
  assert.deepEqual(p.linked.map(i => i.path), ['Rules.md']);
});
