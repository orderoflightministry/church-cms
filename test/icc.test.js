// The AI Council, ported from OrdoDesk v0.7's Python tests (test_icc, test_studio, test_training, test_silos_workflow).
// A fake AI stands in for the local model: no Ollama is needed, and nothing leaves the computer.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Council } = require('../lib/council');
const { Vault } = require('../lib/silos');

const ROOT = path.join(__dirname, '..', 'public', 'personnel', 'registry');
const HEADSHOTS = path.join(__dirname, '..', 'public', 'personnel');
class FakeAI {
  constructor(answer = 'Fictional test output\nDELEGATE | irene-cho | Survey inventory | Draft a fictional inventory survey') { this.calls = []; this.fail = false; this.answer = answer; this.on = false; }
  running() { return this.on; }
  async ask(model, prompt, context, system) {
    this.calls.push([model, prompt, context, system]);
    if (this.fail) throw new Error('Test engine unavailable');
    return { model, answer: this.answer };
  }
}
function setup(t, answer) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-icc-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const ai = new FakeAI(answer);
  const s = { dir, ai, c: new Council(path.join(dir, 'ICC'), ROOT, ai) };
  s.reopen = () => (s.c = new Council(path.join(dir, 'ICC'), ROOT, ai));
  s.call = (op, d = {}, entity = 'church', vault = null) => s.c.dispatch(entity, op, d, vault);
  return s;
}
const ctx = (c, e, a, q, board = false) => c.context(e, a, q, board).ctx;
function makeVault(dir) {
  const root = path.join(dir, 'vault');
  fs.mkdirSync(path.join(root, '.obsidian'), { recursive: true });
  fs.mkdirSync(path.join(root, 'Herbs'));
  fs.writeFileSync(path.join(root, 'Herbs', 'a.md'), 'fictional lavender specimen');
  fs.writeFileSync(path.join(root, 'Herbs', 'b.txt'), 'fictional second source');
  fs.writeFileSync(path.join(root, 'secret.md'), 'private secret');
  return new Vault(root);
}

// ---------- test_icc.py ----------
test('roster: 13 agents, each with a headshot and a profile', t => {
  const { c } = setup(t);
  assert.equal(Object.keys(c.people).length, 13);
  for (const p of Object.values(c.people)) {
    assert.ok(fs.existsSync(path.join(HEADSHOTS, p.portrait)), p.portrait);
    assert.ok(c.detail('church', p.agent_id).profile);
  }
});

test('memory stays with its agent and entity, and survives a restart', async t => {
  const s = setup(t);
  const key = (await s.call('remember', { agent: 'irene-cho', title: 'Herbs', body: 'secret token lavender' })).id;
  await s.call('ask', { agent: 'irene-cho', question: 'lavender', model: 'test' });
  assert.match(s.ai.calls.at(-1)[2], /secret token lavender/);
  await s.call('ask', { agent: 'orla-mclocklan', question: 'lavender', model: 'test' });
  assert.doesNotMatch(s.ai.calls.at(-1)[2], /secret token lavender/);
  await s.call('ask', { agent: 'irene-cho', question: 'lavender', model: 'test' }, 'order');
  assert.doesNotMatch(s.ai.calls.at(-1)[2], /secret token lavender/);
  s.reopen();
  assert.equal(s.c.detail('church', 'irene-cho').chat.length, 1);
  assert.equal((await s.call('memory-read', { agent: 'irene-cho', id: key })).body, 'secret token lavender');
  await assert.rejects(s.call('memory-read', { agent: 'orla-mclocklan', id: key }));
  await s.call('forget', { agent: 'irene-cho', id: key });
  assert.deepEqual(s.c.detail('church', 'irene-cho').memory, []);
});

test('owner configuration sets the model and instructions', async t => {
  const s = setup(t);
  await s.call('configure', { agent: 'irene-cho', model: 'special', instructions: 'Use primary references.' });
  await s.call('ask', { agent: 'irene-cho', question: 'inventory', model: 'default' });
  assert.equal(s.ai.calls.at(-1)[0], 'special');
  assert.match(s.ai.calls.at(-1)[3], /Use primary references\./);
});

test('meetings take turns, propose delegations, and need approval before work', async t => {
  const s = setup(t);
  const k = (await s.call('create-meeting', { title: 'Fictional demo', agenda: 'Review sample', people: ['orla-mclocklan', 'irene-cho'], model: 'test' })).id;
  await s.call('owner-turn', { id: k, body: 'Executive remarks' });
  let m = await s.call('turn', { id: k });
  assert.equal(m.turns.at(-1).agent, 'orla-mclocklan');
  m = await s.call('turn', { id: k });
  assert.equal(m.turns.at(-1).agent, 'irene-cho');
  assert.match(s.ai.calls.at(-1)[2], /Fictional test output/);
  const k2 = m.tasks[0].id;
  await assert.rejects(s.call('task-run', { id: k2, model: 'test' }));
  await s.call('task-approve', { id: k2 });
  await s.call('task-run', { id: k2, model: 'test' });
  assert.equal((await s.call('meeting', { id: k })).tasks[0].status, 'draft ready');
  await assert.rejects(s.call('meeting', { id: k }, 'order'));
  await s.call('close', { id: k });
  await assert.rejects(s.call('turn', { id: k }));
  await s.call('reopen', { id: k });
  assert.equal((await s.call('turn', { id: k })).turns.at(-1).agent, 'orla-mclocklan');
  assert.equal((await s.call('export')).turn.length, 4);
});

test('importing a vault note needs consent and never changes the note', async t => {
  const s = setup(t);
  const root = path.join(s.dir, 'vault'); fs.mkdirSync(path.join(root, '.obsidian'), { recursive: true });
  fs.writeFileSync(path.join(root, 'Canons.md'), 'Fictional sample.');
  const v = new Vault(root);
  await assert.rejects(s.call('import', { agent: 'irene-cho', path: 'Canons.md' }, 'church', v));
  await s.call('import', { agent: 'irene-cho', path: 'Canons.md', consent: true }, 'church', v);
  assert.equal(s.c.detail('church', 'irene-cho').memory[0].source, 'Canons.md');
  assert.equal(fs.readFileSync(path.join(root, 'Canons.md'), 'utf8'), 'Fictional sample.');
});

// ---------- test_studio.py ----------
const studio = (s, op, d = {}, e = 'church', a = 'irene-cho') => s.c.dispatch(e, 'studio-' + op, { agent: a, ...d });

test('studio: defaults, versioned saves, restart and restore', async t => {
  const s = setup(t);
  const irene = await studio(s, 'detail'), orla = await studio(s, 'detail', {}, 'church', 'orla-mclocklan');
  assert.match(irene.profile.style, /Bubbly/);
  assert.equal(irene.profile.traits.flirtatiousness, 80);
  assert.equal(orla.profile.recall, 'exact');
  assert.equal(orla.profile.traits.sociability, 20);
  const p = irene.profile;
  Object.assign(p, { display_name: 'Irene C.', style: 'Fictional expressive voice', duties: 'Fictional herbarium review' }); p.traits.warmth = 88;
  await studio(s, 'save', { profile: p, version: 0, reason: 'Fictional edit' });
  await assert.rejects(studio(s, 'save', { profile: p, version: 0, reason: 'Stale edit' }));
  assert.equal(s.c.state('church').agents.find(a => a.agent_id === 'irene-cho').name, 'Irene C.');
  assert.match(s.c.context('church', 'irene-cho', 'review').system, /Fictional herbarium review/);
  assert.doesNotMatch(s.c.context('order', 'irene-cho', 'review').system, /Fictional expressive voice/);
  s.reopen();
  const d = await studio(s, 'detail');
  assert.equal(d.version, 1); assert.equal(d.profile.traits.warmth, 88);
  const original = d.revisions.at(-1).id;
  await studio(s, 'restore', { id: original, version: 1 });
  assert.equal((await studio(s, 'detail')).version, 2);
  assert.equal((await studio(s, 'detail')).profile.display_name, 'Irene Cho');
  await assert.rejects(studio(s, 'restore', { id: original, version: 0 }, 'order'));
});

test('studio: pinned, archived and corrective memory', async t => {
  const s = setup(t);
  const d = { title: 'Correction', body: 'Fictional corrective rule: cite version 4', category: 'corrective', priority: 95, pinned: true, reason: 'Test' };
  const k = (await studio(s, 'memory-save', d)).id;
  for (let i = 0; i < 7; i++) s.c.memory('church', 'irene-cho', 'Other data', 'Owner input', 'other query');
  assert.match(ctx(s.c, 'church', 'irene-cho', 'other query'), /Fictional corrective rule/);
  assert.doesNotMatch(ctx(s.c, 'church', 'irene-cho', 'other', true), /Fictional corrective rule/);
  await assert.rejects(studio(s, 'memory-read', { id: k }, 'church', 'orla-mclocklan'));
  await studio(s, 'memory-save', { ...d, id: k, version: 1, archived: true, reason: 'Archive' });
  assert.doesNotMatch(ctx(s.c, 'church', 'irene-cho', 'other query'), /Fictional corrective rule/);
  await assert.rejects(s.call('training-link', { agent: 'irene-cho', module: 'role-01', memory: k, consent: true }));
  assert.ok((await studio(s, 'memory-read', { id: k })).history.length >= 3);
  await studio(s, 'memory-save', { ...d, id: k, version: 2, archived: false, reason: 'Restore' });
  assert.match(ctx(s.c, 'church', 'irene-cho', 'other query'), /Fictional corrective rule/);
});

test('studio: memory is shared with meetings only with explicit consent', async t => {
  const s = setup(t);
  const d = { title: 'Shared', body: 'Fictional shared fact', category: 'shared', priority: 80, board: true, reason: 'Test' };
  await assert.rejects(studio(s, 'memory-save', d));
  await studio(s, 'memory-save', { ...d, share_consent: true });
  assert.match(ctx(s.c, 'church', 'irene-cho', 'shared', true), /Fictional shared fact/);
  assert.doesNotMatch(ctx(s.c, 'church', 'orla-mclocklan', 'shared', true), /Fictional shared fact/);
});

test('studio: library snapshots cannot be edited', async t => {
  const s = setup(t);
  const k = s.c.memory('church', 'irene-cho', 'Snapshot', 'Library note.md', 'Sample\n').id;
  await assert.rejects(studio(s, 'memory-save', { id: k, version: 0, title: 'Snapshot', body: 'Changed', category: 'semantic', priority: 80, reason: 'Test' }));
  await studio(s, 'memory-save', { id: k, version: 0, title: 'Snapshot', body: 'Sample\n', category: 'semantic', priority: 80, reason: 'Test' });
  assert.equal((await studio(s, 'memory-read', { id: k })).body, 'Sample\n');
});

test('studio: development reviews and duty edits are recorded', async t => {
  const s = setup(t);
  await studio(s, 'review', { title: 'Fictional monthly review', observation: 'Observed example', action: 'Clarify source citation' });
  assert.equal((await studio(s, 'detail')).reviews.length, 1);
  assert.equal((await studio(s, 'detail', {}, 'church', 'orla-mclocklan')).reviews.length, 0);
  const d = { agent: 'irene-cho', title: 'Fictional duty', details: 'Example', frequency: 'daily', next_at: '2027-01-01T09:00', consent: true };
  const r = (await s.call('workflow-create', d)).duties[0];
  await s.call('workflow-edit', { ...d, id: r.id, title: 'Refined fictional duty' });
  assert.equal((await s.call('workflow-state')).duties[0].title, 'Refined fictional duty');
  const ex = await s.call('export');
  assert.equal(ex.duty_revision.length, 1); assert.equal(ex.development_review.length, 1);
});

test('studio: an archived library source stays archived when refreshed', async t => {
  const s = setup(t);
  const root = path.join(s.dir, 'vault'); fs.mkdirSync(path.join(root, '.obsidian'), { recursive: true });
  const p = path.join(root, 'note.md'); fs.writeFileSync(p, 'Old fictional text\n');
  const v = new Vault(root);
  let preview = s.c.silos.preview(v, 'note.md', 'file');
  const g = s.c.silos.grant('church', 'irene-cho', v, { ...preview, consent: true });
  const r = await studio(s, 'memory-read', { id: g.memory });
  await studio(s, 'memory-save', { id: r.id, version: 0, title: r.title, body: r.body, category: 'semantic', priority: 80, archived: true, reason: 'Archive' });
  fs.writeFileSync(p, 'New fictional text\n'); preview = s.c.silos.preview(v, 'note.md', 'file');
  s.c.silos.grant('church', 'irene-cho', v, { ...preview, consent: true }, g.id);
  assert.doesNotMatch(ctx(s.c, 'church', 'irene-cho', 'fictional'), /New fictional text/);
  assert.equal((await studio(s, 'detail')).memory[0].archived, 1);
});

// ---------- test_training.py ----------
const training = (s, op, d = {}, e = 'church', a = 'irene-cho') => s.c.dispatch(e, 'training-' + op, { agent: a, ...d });
const mem = (s, e, a, body) => s.c.memory(e, a, 'Test source', 'Fictional source', body).id;

test('training: 13 curricula, 54 modules, each with a 4-point rubric', async t => {
  const s = setup(t);
  const rows = await training(s, 'overview');
  assert.equal(rows.length, 13);
  assert.equal(rows.reduce((n, r) => n + r.total, 0), 54);
  assert.equal(rows.reduce((n, r) => n + r.passed, 0), 0);
  for (const row of rows) for (const m of (await training(s, 'detail', {}, 'church', row.agent)).modules) assert.ok(m.rubric.length === 4 && m.case && m.reference);
});

test('training: only linked, consented sources reach an assessment', async t => {
  const s = setup(t);
  const key = mem(s, 'church', 'irene-cho', 'approved reference'), other = mem(s, 'church', 'orla-mclocklan', 'private secret');
  mem(s, 'church', 'irene-cho', 'unlinked secret');
  for (const k of [key, other]) await assert.rejects(training(s, 'link', { module: 'role-01', memory: k, consent: false }));
  await assert.rejects(training(s, 'link', { module: 'role-01', memory: other, consent: true }));
  await assert.rejects(training(s, 'link', { module: 'role-01', memory: key, consent: true }, 'order'));
  await training(s, 'link', { module: 'role-01', memory: key, consent: true });
  await training(s, 'link', { module: 'role-01', memory: key, consent: true });
  const r = await training(s, 'assess', { module: 'role-01', model: 'test-model' });
  assert.match(s.ai.calls.at(-1)[2], /approved reference/);
  assert.doesNotMatch(s.ai.calls.at(-1)[2], /secret/);
  assert.equal(r.passed, 0);
  const a = r.modules[1].attempts[0];
  assert.equal(a.score, null);
  assert.ok(JSON.parse(a.source_snapshot)[0].sha256);
  assert.equal(r.modules[1].status, 'Review required');
  await assert.rejects(training(s, 'review', { id: r.id, ratings: [2, 2, 2, 2], review: 'test' }, 'order'));
});

test('training: human review, retry and restart', async t => {
  const s = setup(t);
  let r = await training(s, 'assess', { module: 'role-01', model: 'test' });
  for (const ratings of [[2, 2], [2, 2, 2, 3], [true, 2, 2, 2]]) await assert.rejects(training(s, 'review', { id: r.id, ratings, review: 'test' }));
  assert.equal((await training(s, 'review', { id: r.id, ratings: [2, 2, 2, 0], review: 'Fictional test fail' })).passed, 0);
  await assert.rejects(training(s, 'review', { id: r.id, ratings: [2, 2, 2, 2], review: 'test' }));
  r = await training(s, 'assess', { module: 'role-01', model: 'test' });
  assert.equal((await training(s, 'review', { id: r.id, ratings: [2, 2, 2, 1], review: 'Fictional test review' })).passed, 1);
  s.reopen();
  assert.equal((await training(s, 'detail')).passed, 1);
  assert.equal((await training(s, 'detail')).modules[1].attempts.length, 2);
  assert.equal((await training(s, 'detail', {}, 'order')).passed, 0);
  assert.equal((await s.call('export')).training_attempt.length, 2);
});

test('training: study notes, adoption into memory, and a failed engine leaves no attempt', async t => {
  const s = setup(t);
  const r = await training(s, 'study', { module: 'role-01', model: 'test' });
  assert.equal(r.passed, 0); assert.equal(r.modules[1].studies.length, 1);
  await assert.rejects(training(s, 'adopt', { id: r.id, consent: false }));
  await assert.rejects(training(s, 'adopt', { id: r.id, consent: true }, 'church', 'clara-holmes'));
  const key = (await training(s, 'adopt', { id: r.id, consent: true })).id;
  assert.match((await s.call('memory-read', { agent: 'irene-cho', id: key })).body, /not a primary source/);
  await assert.rejects(training(s, 'adopt', { id: r.id, consent: true }));
  s.ai.fail = true;
  await assert.rejects(training(s, 'assess', { module: 'role-01', model: 'test' }));
  assert.deepEqual((await training(s, 'detail')).modules[1].attempts, []);
});

test('training: a deleted source survives in the assessment snapshot', async t => {
  const s = setup(t);
  const k = mem(s, 'church', 'irene-cho', 'Fictional document');
  await training(s, 'link', { module: 'role-01', memory: k, consent: true });
  await training(s, 'assess', { module: 'role-01', model: 'test' });
  await s.call('forget', { agent: 'irene-cho', id: k });
  const m = (await training(s, 'detail')).modules[1];
  assert.deepEqual(m.sources, []);
  assert.match(m.attempts[0].source_snapshot, /Fictional document/);
});

// ---------- test_silos_workflow.py ----------
test('silos: exact manifest, scope, refresh and revoke', async t => {
  const s = setup(t, 'Fictional test draft'); const v = makeVault(s.dir);
  const call = (op, d = {}, e = 'church') => s.c.dispatch(e, op, { agent: 'irene-cho', ...d }, v);
  let p = await call('silo-preview', { path: 'Herbs', kind: 'folder' });
  assert.equal(p.items.length, 2);
  fs.writeFileSync(path.join(v.root, 'Herbs', 'a.md'), 'changed fictional content');
  await assert.rejects(call('silo-grant', { ...p, consent: true }));
  await assert.rejects(call('silo-preview', { path: '..', kind: 'folder' }));
  await assert.rejects(call('silo-preview', { path: '.', kind: 'folder' }));
  p = await call('silo-preview', { path: 'Herbs', kind: 'folder' });
  const g = await call('silo-grant', { path: p.path, kind: p.kind, manifest: p.manifest, consent: true });
  assert.equal(g.count, 2);
  const c1 = ctx(s.c, 'church', 'irene-cho', 'changed');
  assert.match(c1, /changed fictional content/); assert.doesNotMatch(c1, /private secret/);
  assert.doesNotMatch(ctx(s.c, 'church', 'orla-mclocklan', 'changed'), /changed fictional content/);
  assert.doesNotMatch(ctx(s.c, 'other', 'irene-cho', 'changed'), /changed fictional content/);
  assert.doesNotMatch(ctx(s.c, 'church', 'irene-cho', 'changed', true), /changed fictional content/);
  fs.writeFileSync(path.join(v.root, 'Herbs', 'new.md'), 'new source');
  assert.doesNotMatch(ctx(s.c, 'church', 'irene-cho', 'new'), /new source/);
  p = await call('silo-preview', { path: 'Herbs', kind: 'folder' });
  await call('silo-refresh', { id: g.id, ...p, board: true, consent: true });
  assert.match(ctx(s.c, 'church', 'irene-cho', 'new', true), /new source/);
  assert.equal((await call('silo-state'))[0].items.length, 3);
  await call('silo-revoke', { id: g.id });
  assert.doesNotMatch(ctx(s.c, 'church', 'irene-cho', 'new'), /new source/);
  assert.ok(fs.existsSync(path.join(v.root, 'Herbs', 'new.md')));
});

test('silos: revoking a grant removes study notes and stops reuse of chat built on it', async t => {
  const s = setup(t, 'Fictional test draft'); const v = makeVault(s.dir);
  const call = (op, d = {}) => s.c.dispatch('church', op, { agent: 'irene-cho', ...d }, v);
  const p = await call('silo-preview', { path: 'Herbs', kind: 'folder' });
  const g = await call('silo-grant', { path: p.path, kind: p.kind, manifest: p.manifest, consent: true });
  const m = (await call('silo-state'))[0].items[0].memory;
  await call('training-link', { module: 'role-01', memory: m, consent: true });
  const r = await call('training-study', { module: 'role-01', model: 'fake' });
  const k = (await call('training-adopt', { id: r.id, consent: true })).id;
  await call('ask', { question: 'lavender', model: 'fake' });
  await call('silo-revoke', { id: g.id });
  await assert.rejects(call('memory-read', { id: k }));
  await assert.rejects(call('training-adopt', { id: r.id, consent: true }));
  assert.doesNotMatch(ctx(s.c, 'church', 'irene-cho', 'lavender'), /Fictional test draft/);
  assert.equal((await call('training-detail')).modules[1].studies.length, 1);
});

test('silos: links inside a granted folder are not followed', async t => {
  const s = setup(t); const v = makeVault(s.dir);
  try { fs.symlinkSync(path.join(v.root, 'secret.md'), path.join(v.root, 'Herbs', 'linked.md')); }
  catch { t.skip('this computer does not allow creating links without administrator rights'); return; }
  const call = (op, d = {}) => s.c.dispatch('church', op, { agent: 'irene-cho', ...d }, v);
  assert.equal((await call('silo-preview', { path: 'Herbs', kind: 'folder' })).items.length, 2);
  await assert.rejects(call('silo-preview', { path: 'Herbs/linked.md', kind: 'file' }));
});

test('silos: PDFs are turned away with a clear message', async t => {
  const s = setup(t); const v = makeVault(s.dir);
  fs.writeFileSync(path.join(v.root, 'Herbs', 'book.pdf'), '%PDF-1.4 fictional');
  await assert.rejects(s.c.dispatch('church', 'silo-preview', { agent: 'irene-cho', path: 'Herbs/book.pdf', kind: 'file' }, v), /convert to Markdown or text/);
  assert.equal((await s.c.dispatch('church', 'silo-preview', { agent: 'irene-cho', path: 'Herbs', kind: 'folder' }, v)).items.length, 2);
});

test('duties: one draft per occurrence, pause and resume', async t => {
  const s = setup(t, 'Fictional test draft');
  const call = (op, d = {}, e = 'church') => s.c.dispatch(e, op, { agent: 'irene-cho', ...d });
  const d = (await call('workflow-create', { title: 'Fictional daily brief', details: 'Draft fictional review', frequency: 'daily', next_at: '2027-01-01T09:00', consent: true })).duties[0];
  const n = new Date(2027, 0, 3, 10);
  s.c.workflow.tick(['church'], n); s.c.workflow.tick(['church'], n);
  let state = await call('workflow-state');
  assert.equal(state.runs.length, 1); assert.equal(state.runs[0].scheduled, '2027-01-03T09:00');
  await call('task-run', { id: state.runs[0].task, model: 'fake' });
  assert.equal((await call('workflow-state')).runs[0].status, 'draft ready');
  await call('workflow-pause', { id: d.id }); s.c.workflow.tick(['church'], new Date(2027, 0, 4, 10));
  assert.equal((await call('workflow-state')).runs.length, 1);
  await call('workflow-resume', { id: d.id }); s.c.workflow.tick(['church'], new Date(2027, 0, 5, 10));
  assert.equal((await call('workflow-state')).runs.length, 2);
  assert.deepEqual((await call('workflow-state', {}, 'other')).runs, []);
});

test('duties: a monthly duty keeps its day of the month', async t => {
  const s = setup(t);
  await s.call('workflow-create', { agent: 'irene-cho', title: 'Monthly', details: 'Fictional', frequency: 'monthly', next_at: '2027-01-31T09:00', consent: true });
  s.c.workflow.tick(['church'], new Date(2027, 1, 28, 10));
  assert.equal((await s.call('workflow-state')).duties[0].next_at, '2027-03-31T09:00');
});

test('grants and recurring duties need consent', async t => {
  const s = setup(t); const v = makeVault(s.dir);
  const p = await s.c.dispatch('church', 'silo-preview', { agent: 'irene-cho', path: 'Herbs', kind: 'folder' }, v);
  await assert.rejects(s.c.dispatch('church', 'silo-grant', { agent: 'irene-cho', ...p, consent: false }, v));
  await assert.rejects(s.call('workflow-create', { agent: 'irene-cho', title: 'Autonomous', details: 'Draft', frequency: 'daily', next_at: '2027-01-01T09:00', consent: false }));
});

test('duties: the background worker drafts one automatic duty', async t => {
  const s = setup(t, 'Fictional test draft'); s.ai.on = true;
  await s.call('workflow-create', { agent: 'irene-cho', title: 'Auto draft', details: 'Fictional brief', frequency: 'daily', next_at: '2027-01-01T09:00', consent: true, model: 'fake', auto: true });
  s.c.workflow.tick(['church'], new Date(2027, 0, 1, 9));
  await s.c.workflow.worker(['church']);
  assert.equal((await s.call('workflow-state')).runs[0].status, 'draft ready');
  assert.equal(s.ai.calls.length, 1);
});

test('records are Markdown notes that Obsidian can read', async t => {
  const s = setup(t);
  const { id } = await s.call('remember', { agent: 'irene-cho', title: 'Readable', body: '# Heading\n\nPlain text body.' });
  const note = fs.readFileSync(path.join(s.dir, 'ICC', 'memory', id + '.md'), 'utf8');
  assert.match(note, /^---\n/); assert.match(note, /title: "Readable"/); assert.match(note, /---\n# Heading\n\nPlain text body\.$/);
});
