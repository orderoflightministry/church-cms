// Agent development: versioned profiles and reviewed memory, per entity. Ported from OrdoDesk v0.7 studio.py.
const fs = require('fs');
const path = require('path');
const { IccError, field, uid, now, byCreatedDesc } = require('./council');

const TRAITS = ['sociability', 'warmth', 'playfulness', 'flirtatiousness', 'formality', 'analytical', 'creativity', 'curiosity', 'assertiveness', 'discretion', 'precision', 'concision'];
const CATEGORIES = ['core', 'semantic', 'episodic', 'procedural', 'corrective', 'working', 'shared'];
const STRINGS = { display_name: 120, role: 180, department: 120, biography: 3500, style: 2500, values: 1800, interests: 1800, habits: 1800, boundaries: 1800, reporting: 1500, duties: 4500, authority: 2000, approval: 2000, kpis: 2000, development: 2000 };
const isInt = x => Number.isInteger(x) && typeof x === 'number';

class Studio {
  constructor(c) {
    this.c = c;
    this.defaults = JSON.parse(fs.readFileSync(path.join(c.root, 'Development Defaults.json'), 'utf8'));
    this.persona = c.table('persona', { key: ['entity', 'agent'] });
    this.personaRevision = c.table('persona_revision');
    this.meta = c.table('memory_meta', { key: ['entity', 'agent', 'memory'] });
    this.memoryRevision = c.table('memory_revision', { body: 'body' });
    this.review = c.table('development_review', { body: 'observation' });
  }
  profile(e, a) {
    this.c.person(a);
    const r = this.persona.get({ entity: e, agent: a });
    return r ? { version: r.version, profile: JSON.parse(r.body), updated: r.updated } : { version: 0, profile: structuredClone(this.defaults[a]), updated: '' };
  }
  people(e) {
    return Object.entries(this.c.people).map(([a, p]) => { const x = this.profile(e, a).profile; return { ...p, name: x.display_name, role: x.role, department: x.department }; });
  }
  metaMap(e, a) { return new Map(this.meta.all(x => x.entity === e && x.agent === a).map(x => [x.memory, x])); }
  validate(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) throw new IccError('Provide profile fields.');
    const p = {};
    for (const [k, limit] of Object.entries(STRINGS)) p[k] = field(d, k, limit, ['display_name', 'role', 'department', 'style'].includes(k));
    const t = d.traits;
    if (!t || typeof t !== 'object' || Object.keys(t).length !== TRAITS.length || !TRAITS.every(k => Object.hasOwn(t, k)) || Object.values(t).some(x => !isInt(x) || x < 0 || x > 100)) throw new IccError('All trait settings must be integers 0–100.');
    if (!['balanced', 'exact'].includes(d.recall)) throw new IccError('Choose recall mode.');
    Object.assign(p, { traits: t, recall: d.recall });
    if (Object.keys(STRINGS).reduce((s, k) => s + p[k].length, 0) > 7600) throw new IccError('Keep total profile text under 7,600 characters.');
    return p;
  }
  saveProfile(e, a, d) {
    const p = this.validate(d.profile), reason = field(d, 'reason', 300);
    const old = this.profile(e, a);
    if (!isInt(d.version) || d.version !== old.version) throw new IccError('Profile changed; reload before saving.');
    const v = old.version + 1, stamp = now();
    if (!old.version) this.personaRevision.insert({ id: uid(), entity: e, agent: a, version: 0, body: JSON.stringify(old.profile), reason: 'Original defaults', created: stamp });
    const raw = JSON.stringify(p);
    this.persona.put({ entity: e, agent: a, version: v, body: raw, updated: stamp });
    this.personaRevision.insert({ id: uid(), entity: e, agent: a, version: v, body: raw, reason, created: stamp });
    return this.profile(e, a);
  }
  memories(e, a) {
    const meta = this.metaMap(e, a);
    return this.c.t.memory.all(m => m.entity === e && m.agent === a).map(m => {
      const x = meta.get(m.id) || {};
      return { id: m.id, title: m.title, source: m.source, created: m.created, size: m.body.length, category: x.category ?? 'semantic', priority: x.priority ?? 50, pinned: x.pinned ?? 0, archived: x.archived ?? 0, board: x.board ?? 0, version: x.version ?? 0 };
    }).sort((p, q) => p.archived - q.archived || q.pinned - p.pinned || q.priority - p.priority || byCreatedDesc(p, q));
  }
  detail(e, a) {
    return { ...this.profile(e, a), memory: this.memories(e, a),
      revisions: this.personaRevision.all(r => r.entity === e && r.agent === a).sort((p, q) => q.version - p.version).map(r => ({ id: r.id, version: r.version, reason: r.reason, created: r.created })),
      reviews: this.review.all(r => r.entity === e && r.agent === a).sort(byCreatedDesc) };
  }
  memoryRow(e, a, k) {
    const m = this.c.t.memory.find(r => r.entity === e && r.agent === a && r.id === k);
    if (!m) throw new IccError('Unknown memory.');
    const x = this.meta.get({ entity: e, agent: a, memory: k }) || {};
    return { ...m, category: x.category ?? 'semantic', priority: x.priority ?? 50, pinned: x.pinned ?? 0, archived: x.archived ?? 0, board: x.board ?? 0, version: x.version ?? 0 };
  }
  metaOf(d, source) {
    const category = d.category ?? 'semantic', priority = d.priority ?? 50;
    if (!CATEGORIES.includes(category) || !isInt(priority) || priority < 0 || priority > 100) throw new IccError('Invalid category or priority.');
    const board = d.board === true;
    if (source !== 'Owner input' && board) throw new IccError('Use Library silos for document sharing.');
    if (board && (category !== 'shared' || d.share_consent !== true)) throw new IccError('Authorize shared memory explicitly.');
    if (category === 'corrective' && source !== 'Owner input') throw new IccError('Corrections must be entered by the owner.');
    return { category, priority, pinned: d.pinned === true ? 1 : 0, archived: d.archived === true ? 1 : 0, board: board ? 1 : 0 };
  }
  saveMemory(e, a, d) {
    const reason = field(d, 'reason', 300);
    let key = d.id, version, source;
    const plain = r => { const { seq, ...rest } = r; return rest; };
    if (key) {
      const row = this.memoryRow(e, a, key);
      if (!isInt(d.version) || d.version !== row.version) throw new IccError('Memory changed; reload before saving.');
      source = row.source;
      let title, body;
      if (source !== 'Owner input') {
        if (d.title !== row.title || d.body !== row.body) throw new IccError('Source snapshots are immutable. Refresh their library assignment.');
        ({ title, body } = row);
      } else { title = field(d, 'title', 180); body = field(d, 'body', 1000000); }
      // Validate before anything is written.
      this.metaOf(d, source);
      version = row.version + 1;
      this.memoryRevision.insert({ id: uid(), entity: e, agent: a, memory: key, reason, created: now(), body: JSON.stringify(plain(row)) });
      if (body !== row.body || d.archived === true || (row.board && d.board !== true)) this.c.silos.invalidate(e, a, new Set([key]));
      this.c.t.memory.update(m => m.id === key && m.entity === e && m.agent === a, { title, body });
    } else {
      source = 'Owner input'; key = uid(); version = 1;
      const title = field(d, 'title', 180), body = field(d, 'body', 1000000);
      this.metaOf(d, source);
      this.c.t.memory.insert({ id: key, entity: e, agent: a, title, source, created: now(), body });
    }
    this.meta.put({ entity: e, agent: a, memory: key, ...this.metaOf(d, source), version });
    // Every saved version goes into the revision history; nothing is silently replaced.
    this.memoryRevision.insert({ id: uid(), entity: e, agent: a, memory: key, reason: 'Saved: ' + reason, created: now(), body: JSON.stringify(plain(this.memoryRow(e, a, key))) });
    return { id: key, version };
  }
  forget(e, a, k) {
    const row = this.memoryRow(e, a, k);
    if (this.c.silos.activeItemFor(e, a, k)) throw new IccError('Remove this source through Library silos.');
    const { seq, ...rest } = row;
    this.memoryRevision.insert({ id: uid(), entity: e, agent: a, memory: k, reason: 'Owner removed from active memory', created: now(), body: JSON.stringify(rest) });
    this.c.t.memory.remove(m => m.entity === e && m.agent === a && m.id === k);
    this.meta.remove(x => x.entity === e && x.agent === a && x.memory === k);
    this.c.training.unlinkMemory(e, a, k);
    this.c.silos.invalidate(e, a, new Set([k]));
    return { ok: true };
  }
  // Traits are authoring controls, not measured psychometric data. No secret or private data in a persona.
  instructions(p, board = false) {
    return ('Character style: ' + p.style + '\nPersonality settings (0–100 design preferences, not psychological scores): ' + pyJson(p.traits) + '\nBiography (fictional): ' + p.biography
      + '\nValues: ' + p.values + '\nInterests: ' + p.interests + '\nHabits: ' + p.habits + '\nProfessional boundaries: ' + p.boundaries + '\nReporting: ' + p.reporting
      + '\nDuties: ' + p.duties + '\nAuthority: ' + p.authority + '\nApproval: ' + p.approval + '\nPerformance goals: ' + p.kpis + '\nDevelopment: ' + p.development
      + '\nRecall mode: ' + p.recall + (p.recall === 'exact' ? '. Locate exact evidence and quote brief excerpts with source locators; do not claim flawless recall.' : '.')
      + (board ? '\nUse a professional tone in the ICC.' : '')).slice(0, 8500);
  }
  dispatch(e, op, d) {
    const a = d.agent; this.c.person(a);
    if (op === 'studio-detail') return this.detail(e, a);
    if (op === 'studio-save') return this.saveProfile(e, a, d);
    if (op === 'studio-restore') {
      const r = this.personaRevision.find(x => x.id === d.id && x.entity === e && x.agent === a);
      if (!r) throw new IccError('Unknown profile revision.');
      return this.saveProfile(e, a, { profile: JSON.parse(r.body), reason: 'Restore revision ' + r.version, version: d.version });
    }
    if (op === 'studio-memory-save') return this.saveMemory(e, a, d);
    if (op === 'studio-memory-read') {
      const r = this.memoryRow(e, a, d.id);
      r.history = this.memoryRevision.all(x => x.entity === e && x.agent === a && x.memory === r.id).reverse();
      return r;
    }
    if (op === 'studio-memory-remove') return this.forget(e, a, d.id);
    if (op === 'studio-review') {
      const title = field(d, 'title', 180), observation = field(d, 'observation', 5000), action = field(d, 'action', 5000, false);
      this.review.insert({ id: uid(), entity: e, agent: a, title, action, created: now(), observation });
      return { ok: true };
    }
    throw new IccError('Unknown development action.');
  }
  export(e) { return Object.fromEntries([['persona', this.persona], ['persona_revision', this.personaRevision], ['memory_meta', this.meta], ['memory_revision', this.memoryRevision], ['development_review', this.review]].map(([n, t]) => [n, t.all(r => r.entity === e)])); }
}
// Python's json.dumps spacing, so the agent's instructions read the same as in OrdoDesk.
const pyJson = o => '{' + Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ') + '}';

module.exports = { Studio, TRAITS, CATEGORIES };
