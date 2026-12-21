// Library silos: exact, versioned grants of vault folders or documents to one agent, per entity.
// The agent works from a copy (snapshot) of each granted document. Ported from OrdoDesk v0.7 silos.py.
// PDF sources are not read yet (OrdoDesk needed the optional pypdf package): convert them to Markdown or text first.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { IccError, field, now, uid } = require('./council');

const SUPPORTED = new Set(['.md', '.txt']);
const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const stem = p => path.posix.basename(p, path.posix.extname(p));

// A vault folder, with every path checked to stay inside it (no "..", no links out).
class Vault {
  constructor(root, excluded = () => false) { this.root = root ? fs.realpathSync(root) : null; this.excluded = excluded; }
  resolve(rel) {
    if (!this.root) throw new IccError('Connect a vault first.');
    const full = path.resolve(this.root, String(rel).replace(/^[\\/]+/, ''));
    const real = fs.existsSync(full) ? fs.realpathSync(full) : full;
    if (real !== this.root && !real.startsWith(this.root + path.sep)) throw new IccError('That path is outside the vault.');
    if (this.excluded(real)) throw new IccError('That folder is DRMA\'s own and is not shared.');
    return real;
  }
  rel(full) { return path.relative(this.root, full).split(path.sep).join('/'); }
}

class Silos {
  constructor(c) {
    this.c = c;
    this.silo = c.table('silo');
    this.item = c.table('silo_item', { key: ['grant_id', 'path'] });
    this.cut = c.table('history_cutoff', { key: ['entity', 'agent'] });
  }
  rows(e, a) {
    this.c.person(a);
    return this.silo.all(g => g.entity === e && g.agent === a).sort((p, q) => (p.created < q.created ? 1 : p.created > q.created ? -1 : q.seq - p.seq))
      .map(g => ({ ...g, items: this.item.all(i => i.entity === e && i.agent === a && i.grant_id === g.id).sort((p, q) => (p.path < q.path ? -1 : 1)).map(i => ({ path: i.path, memory: i.memory, hash: i.hash })) }));
  }
  cutoff(e, a) { return this.cut.get({ entity: e, agent: a })?.created || ''; }
  // Memories an agent may use in ICC meetings: those from active grants marked for the board.
  boardMemories(e, a) {
    const live = new Set(this.silo.all(g => g.entity === e && g.agent === a && g.board === 1 && !g.revoked).map(g => g.id));
    return new Set(this.item.all(i => live.has(i.grant_id)).map(i => i.memory));
  }
  activeItemFor(e, a, mem) {
    const live = new Set(this.silo.all(g => !g.revoked).map(g => g.id));
    return this.item.find(i => i.entity === e && i.agent === a && i.memory === mem && live.has(i.grant_id));
  }
  scan(v, rel, kind) {
    if (!v || !v.root) throw new IccError('Connect a vault first.');
    if (!rel || rel === '.' || rel === '/') throw new IccError('Choose a specific folder or document, not the entire vault.');
    const target = v.resolve(rel), canon = v.rel(target);
    let paths;
    if (kind === 'file') {
      if (!fs.existsSync(target) || !fs.statSync(target).isFile() || !SUPPORTED.has(path.extname(target).toLowerCase())) throw new IccError('Choose a Markdown or text document. (PDFs: convert to Markdown or text first.)');
      paths = [canon];
    } else if (kind === 'folder') {
      if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) throw new IccError('Choose an existing folder.');
      paths = [];
      const walk = dir => {
        const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((p, q) => (p.name < q.name ? -1 : 1));
        for (const f of entries.filter(x => x.isFile())) {
          if (f.name.startsWith('.') || !SUPPORTED.has(path.extname(f.name).toLowerCase()) || (v.excluded && v.excluded(path.join(dir, f.name)))) continue;
          paths.push(v.rel(path.join(dir, f.name)));
          if (paths.length > 200) throw new IccError('Folder contains more than 200 supported documents; choose a smaller folder.');
        }
        for (const d of entries.filter(x => x.isDirectory() && !x.name.startsWith('.') && !(v.excluded && v.excluded(path.join(dir, x.name))))) walk(path.join(dir, d.name));
      };
      walk(target);
    } else throw new IccError('Choose folder or file.');
    const result = []; let size = 0;
    for (const r of [...paths].sort()) {
      const p = v.resolve(r);
      if (fs.statSync(p).size > 20e6) throw new IccError('Source exceeds 20 MB: ' + r);
      const text = fs.readFileSync(p, 'utf8').replace(/^﻿/, '');
      if (!text.trim()) continue;
      if (text.length > 1000000) throw new IccError('Note exceeds per-source memory limit: ' + r);
      size += Buffer.byteLength(text);
      if (size > 20e6) throw new IccError('Folder exceeds 20 MB; choose a smaller folder.');
      result.push({ path: r, hash: sha(text), bytes: Buffer.byteLength(text), body: text });
    }
    if (!result.length) throw new IccError('No nonempty supported sources found.');
    return { root: v.root, canon, rows: result };
  }
  manifest(root, canon, rows) { return sha(JSON.stringify([root, canon, rows.map(r => [r.path, r.hash])])); }
  preview(v, rel, kind) {
    const { root, canon, rows } = this.scan(v, rel, kind);
    return { root, path: canon, kind, manifest: this.manifest(root, canon, rows), items: rows.map(r => ({ path: r.path, hash: r.hash, bytes: r.bytes })) };
  }
  // Stops reuse of prior chat, and removes approved AI study notes built on the affected sources.
  invalidate(e, a, removed) {
    this.cut.put({ entity: e, agent: a, created: now() });
    for (const s of this.c.training.studies(e, a)) if (JSON.parse(s.source_snapshot).some(r => removed.has(r.id)))
      this.c.t.memory.remove(m => m.entity === e && m.agent === a && m.source === 'Owner-approved AI study notes: ' + s.id);
  }
  grant(e, a, v, d, replaceId = null) {
    this.c.person(a);
    if (d.consent !== true) throw new IccError('Authorize copying the reviewed sources.');
    const kind = field(d, 'kind', 20);
    const { root, canon, rows } = this.scan(v, field(d, 'path', 2000), kind);
    if (d.manifest !== this.manifest(root, canon, rows)) throw new IccError('Source contents changed. Preview again before granting.');
    const stamp = now(), board = d.board === true ? 1 : 0;
    let key, old = new Map(), links = new Map(), meta = new Map();
    if (replaceId) {
      const g = this.silo.find(x => x.id === replaceId && x.entity === e && x.agent === a && !x.revoked);
      if (!g || g.root !== root || g.path !== canon || g.kind !== kind) throw new IccError('Grant location differs; make a new assignment.');
      key = g.id;
      old = new Map(this.item.all(i => i.grant_id === key).map(i => [i.path, i]));
      const fresh = new Map(rows.map(r => [r.path, r]));
      const removed = new Set([...old].filter(([p, r]) => !fresh.has(p) || fresh.get(p).hash !== r.hash).map(([, r]) => r.memory));
      // Changed sources keep their training-module links and memory settings, under a new memory id so past assessments keep their provenance.
      for (const [p, r] of old) if (removed.has(r.memory)) {
        links.set(p, this.c.training.modulesFor(e, a, r.memory));
        const prior = this.c.studio.meta.get({ entity: e, agent: a, memory: r.memory });
        if (prior) meta.set(p, prior);
        this.c.t.memory.remove(m => m.id === r.memory && m.entity === e && m.agent === a);
        this.c.training.unlinkMemory(e, a, r.memory);
        this.item.remove(i => i.grant_id === key && i.path === p);
      }
      if (removed.size) this.invalidate(e, a, removed);
      this.silo.update(x => x.id === key, { board, updated: stamp });
    } else {
      key = uid();
      this.silo.insert({ id: key, entity: e, agent: a, root, path: canon, kind, board, created: stamp, updated: stamp, revoked: null });
    }
    for (const r of rows) {
      const prev = old.get(r.path);
      if (prev && prev.hash === r.hash && this.c.t.memory.find(m => m.id === prev.memory && m.entity === e && m.agent === a)) continue;
      const mid = uid();
      this.c.t.memory.insert({ id: mid, entity: e, agent: a, title: stem(r.path), source: r.path, created: stamp, body: r.body });
      this.item.put({ entity: e, agent: a, grant_id: key, path: r.path, memory: mid, hash: r.hash });
      if (meta.has(r.path)) { const { seq, ...m } = meta.get(r.path); this.c.studio.meta.put({ ...m, memory: mid }); }
      for (const module of links.get(r.path) || []) this.c.training.link(e, a, module, mid, stamp);
    }
    const first = this.item.all(i => i.grant_id === key).sort((p, q) => (p.path < q.path ? -1 : 1))[0];
    return { id: key, count: rows.length, memory: first.memory };
  }
  revoke(e, a, k) {
    const g = this.silo.find(x => x.id === k && x.entity === e && x.agent === a && !x.revoked);
    if (!g) throw new IccError('Unknown active library assignment.');
    const ids = new Set(this.item.all(i => i.grant_id === k).map(i => i.memory));
    for (const mid of ids) { this.c.t.memory.remove(m => m.id === mid && m.entity === e && m.agent === a); this.c.training.unlinkMemory(e, a, mid); }
    this.invalidate(e, a, ids);
    this.silo.update(x => x.id === k, { revoked: now() });
    return { ok: true };
  }
  dispatch(e, op, d, v = null) {
    const a = d.agent; this.c.person(a);
    if (op === 'silo-state') return this.rows(e, a);
    if (op === 'silo-preview') return this.preview(v, field(d, 'path', 2000), field(d, 'kind', 20));
    if (op === 'silo-grant') return this.grant(e, a, v, d);
    if (op === 'silo-refresh') return this.grant(e, a, v, d, d.id);
    if (op === 'silo-revoke') return this.revoke(e, a, d.id);
    throw new IccError('Unknown silo action.');
  }
  importOne(e, a, v, d) {
    if (d.consent !== true) throw new IccError('Authorize the selected source.');
    const p = this.preview(v, field(d, 'path', 2000), 'file');
    const r = this.grant(e, a, v, { ...p, consent: true, board: false });
    return { id: r.memory, grant: r.id };
  }
  export(e) { return { silo: this.silo.all(r => r.entity === e), silo_item: this.item.all(r => r.entity === e), history_cutoff: this.cut.all(r => r.entity === e) }; }
}

module.exports = { Silos, Vault, SUPPORTED };
