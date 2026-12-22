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
const MAX_NOTE = 1000000, MAX_FILE = 20e6, MAX_TOTAL = 20e6;

// [[target]], [[target|label]], [[target#heading]] and ![[embeds]], outside code, as Obsidian reads them.
function wikilinks(text) {
  const plain = String(text).replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  const out = [];
  for (const m of plain.matchAll(/!?\[\[([^\[\]\n]+?)\]\]/g)) {
    const target = m[1].split('|')[0].split('#')[0].split('^')[0].replace(/\\/g, '/').trim();
    if (target && !out.includes(target)) out.push(target);
  }
  return out;
}
// The same links with the heading each points to, if any: [[note#Chapter]] or [[note#Part#Chapter]] (the last heading counts).
function wikilinkRefs(text) {
  const plain = String(text).replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  const out = [], seen = new Set();
  for (const m of plain.matchAll(/!?\[\[([^\[\]\n]+?)\]\]/g)) {
    const [left, ...hashes] = m[1].split('|')[0].split('#');
    const target = left.split('^')[0].replace(/\\/g, '/').trim();
    const last = hashes.filter(h => h.trim()).pop() || '';
    const heading = last.startsWith('^') ? '' : last.trim();
    const key = target + '#' + heading.toLowerCase();
    if (target && !seen.has(key)) { seen.add(key); out.push({ target, heading }); }
  }
  return out;
}
const headingKey = h => h.replace(/[#^[\]|:\\/*"<>?]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
// One heading's section of a note: from the heading down to the next heading of the same or a higher level.
function section(text, heading) {
  const lines = text.split(/\r?\n/), want = headingKey(heading);
  let start = -1, level = 0, fence = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) { fence = !fence; continue; }
    const m = !fence && lines[i].match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (!m) continue;
    if (start < 0) { if (headingKey(m[2]) === want) { start = i; level = m[1].length; } }
    else if (m[1].length <= level) return lines.slice(start, i).join('\n');
  }
  return start < 0 ? null : lines.slice(start).join('\n');
}
// A book card: a short note that is little more than a title and a link to the book.
const isCard = text => String(text).replace(/^---[\s\S]*?\n---/, '').replace(/!?\[\[[^\]]*\]\]/g, '').replace(/^#+ .*$/gm, '').replace(/\s+/g, '').length < 200;

// Every file in the vault by name and by path (lower case), leaving out hidden folders and DRMA's own folders.
function vaultIndex(v) {
  const byName = new Map(), byPath = new Map();
  const walk = dir => {
    let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const f of entries) {
      if (f.name.startsWith('.')) continue;
      const full = path.join(dir, f.name);
      if (v.excluded && v.excluded(full)) continue;
      if (f.isDirectory()) walk(full);
      else if (f.isFile()) {
        const r = v.rel(full), k = f.name.toLowerCase();
        byPath.set(r.toLowerCase(), r);
        if (!byName.has(k)) byName.set(k, []);
        byName.get(k).push(r);
      }
    }
  };
  walk(v.root);
  return { byName, byPath };
}
const dirOf = r => { const d = path.posix.dirname(r); return d === '.' ? '' : d; };
const join = (d, n) => (d ? d + '/' + n : n);
// Obsidian's choice among files of the same name: the one beside the linking note, then the shortest path.
const closest = (list, from) => [...list].sort((p, q) => (dirOf(p) === dirOf(from) ? 0 : 1) - (dirOf(q) === dirOf(from) ? 0 : 1) || p.length - q.length || (p < q ? -1 : 1))[0];

function resolveLink(idx, target, from) {
  const name = target.replace(/^\/+/, '');
  const tries = path.posix.extname(name) && idx.byName.has(path.posix.basename(name).toLowerCase()) ? [name] : [name + '.md', name];
  for (const t of tries) {
    if (t.includes('/')) {
      const exact = idx.byPath.get(t.toLowerCase());
      if (exact) return exact;
      const rel = path.posix.normalize(join(dirOf(from), t));
      if (!rel.startsWith('..') && idx.byPath.get(rel.toLowerCase())) return idx.byPath.get(rel.toLowerCase());
      const list = (idx.byName.get(path.posix.basename(t).toLowerCase()) || []).filter(r => r.toLowerCase().endsWith('/' + t.toLowerCase()));
      if (list.length) return closest(list, from);
    } else {
      const list = idx.byName.get(t.toLowerCase());
      if (list) return closest(list, from);
    }
  }
  return null;
}

// Text versions of a book kept beside its card: "<name>.txt", or "<name>, part 1 of 3.txt" and so on.
function textVersions(idx, dir, names) {
  const files = [...idx.byPath.values()].filter(r => dirOf(r) === dir && path.posix.extname(r).toLowerCase() === '.txt');
  for (const n of names) {
    const base = n.toLowerCase();
    const whole = files.filter(r => stem(r).toLowerCase() === base);
    if (whole.length) return whole;
    const parts = files.map(r => [r, stem(r).toLowerCase().match(/^(.*), part (\d+) of (\d+)$/)]).filter(([, m]) => m && m[1] === base)
      .sort((p, q) => Number(p[1][2]) - Number(q[1][2])).map(([r]) => r);
    if (parts.length) return parts;
  }
  return [];
}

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
      if (fs.statSync(p).size > MAX_FILE) throw new IccError('Source exceeds 20 MB: ' + r);
      const text = fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
      if (!text.trim()) continue;
      if (text.length > MAX_NOTE) throw new IccError('Note exceeds per-source memory limit: ' + r);
      size += Buffer.byteLength(text);
      if (size > MAX_TOTAL) throw new IccError('Folder exceeds 20 MB; choose a smaller folder.');
      result.push({ path: r, hash: sha(text), bytes: Buffer.byteLength(text), body: text });
    }
    if (!result.length) throw new IccError('No nonempty supported sources found.');
    return { root: v.root, canon, rows: result, ...this.follow(v, result) };
  }
  // The notes and text files the granted notes link to, one level deep. A linked book card brings its text version.
  follow(v, rows) {
    const linked = new Map(), unreadable = [], have = new Set(rows.map(r => r.path));
    const sources = rows.filter(r => path.posix.extname(r.path).toLowerCase() === '.md').map(r => [r, wikilinkRefs(r.body)]).filter(([, l]) => l.length);
    if (!sources.length) return { linked: [], unreadable };
    const idx = vaultIndex(v);
    const miss = (link, from, p, reason) => { if (!unreadable.some(u => u.from === from && u.path === p && u.link === link)) unreadable.push({ link, from, path: p, reason }); };
    const read = r => {
      const p = v.resolve(r);
      if (fs.statSync(p).size > MAX_FILE) return { reason: 'Over 20 MB' };
      const text = fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
      if (!text.trim()) return { reason: 'Empty' };
      return { text };
    };
    const texts = new Map();
    const textOf = r => { if (!texts.has(r)) { try { texts.set(r, read(r)); } catch { texts.set(r, { reason: 'Not readable' }); } } return texts.get(r); };
    // Adds a whole file, or one heading's section of it (kept as "file#Heading").
    const add = (r, from, link, heading = '') => {
      if (have.has(r)) return true;
      let key = r, body, title = stem(r);
      if (heading) {
        if (have.has(r) || linked.has(r)) return true;
        const got = textOf(r);
        if (!got.text) { miss(link, from, r, got.reason); return false; }
        body = section(got.text, heading);
        if (!body) { miss(link, from, r, 'Heading not found'); return false; }
        key = r + '#' + heading; title = stem(r) + '#' + heading;
      }
      if (linked.has(key)) { const x = linked.get(key); if (!x.from.includes(from)) x.from.push(from); return true; }
      if (!body) {
        const got = textOf(r);
        if (!got.text) { miss(link, from, r, got.reason); return false; }
        body = got.text;
      }
      if (body.length > MAX_NOTE) { miss(link, from, key, 'Over 1,000,000 characters'); return false; }
      linked.set(key, { path: key, file: r, section: key === r ? '' : heading, title, hash: sha(body), bytes: Buffer.byteLength(body), body, from: [from], link });
      return true;
    };
    const refs = [];
    for (const [row, links] of sources) for (const l of links) refs.push({ row, ...l, hit: resolveLink(idx, l.target, row.path) });
    // Whole-note links first, so a section of a note that comes in whole is not repeated.
    refs.sort((p, q) => (p.heading ? 1 : 0) - (q.heading ? 1 : 0));
    for (const { row, target, heading, hit } of refs) {
      const link = target + (heading ? '#' + heading : '');
      if (!hit) { miss(link, row.path, '', 'Not found in the vault'); continue; }
      const ext = path.posix.extname(hit).toLowerCase();
      if (SUPPORTED.has(ext)) {
        if (!add(hit, row.path, link, ext === '.md' ? heading : '') || ext !== '.md' || have.has(hit) || heading) continue;
        // A book card: its text version sits beside it under the card's name, or the linked PDF's name.
        const card = linked.get(hit);
        if (!card || !isCard(card.body)) continue;
        const pdfs = wikilinks(card.body).map(l => resolveLink(idx, l, hit) || l).filter(t => path.posix.extname(t) && !SUPPORTED.has(path.posix.extname(t).toLowerCase()));
        if (!pdfs.length) continue;
        const found = textVersions(idx, dirOf(hit), [stem(hit), ...pdfs.map(t => stem(t))]);
        if (!found.length) miss(link, row.path, hit, 'No readable text');
        for (const t of found) add(t, row.path, link);
      } else {
        const found = textVersions(idx, dirOf(hit), [stem(hit)]);
        const elsewhere = found.length ? found : [closest(idx.byName.get((stem(hit) + '.txt').toLowerCase()) || [], hit)].filter(Boolean);
        if (elsewhere.length) for (const t of elsewhere) add(t, row.path, link);
        else miss(link, row.path, hit, 'No readable text');
      }
    }
    return { linked: [...linked.values()].sort((p, q) => (p.path < q.path ? -1 : 1)), unreadable };
  }
  manifest(root, canon, rows, linked = []) {
    const base = [root, canon, rows.map(r => [r.path, r.hash])];
    return sha(JSON.stringify(linked.length ? [...base, linked.map(r => [r.path, r.hash])] : base));
  }
  preview(v, rel, kind) {
    const { root, canon, rows, linked, unreadable } = this.scan(v, rel, kind);
    return { root, path: canon, kind, manifest: this.manifest(root, canon, rows, linked), items: rows.map(r => ({ path: r.path, hash: r.hash, bytes: r.bytes })),
      linked: linked.map(r => ({ path: r.path, file: r.file, section: r.section, hash: r.hash, bytes: r.bytes, from: r.from, link: r.link })), unreadable };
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
    const { root, canon, rows: own, linked } = this.scan(v, field(d, 'path', 2000), kind);
    if (d.manifest !== this.manifest(root, canon, own, linked)) throw new IccError('Source contents changed. Preview again before granting.');
    // Linked notes come in only when ticked in the preview.
    const include = new Set(Array.isArray(d.include) ? d.include.map(String) : []);
    const offered = new Set(linked.map(r => r.path));
    if ([...include].some(p => !offered.has(p))) throw new IccError('Source contents changed. Preview again before granting.');
    const rows = [...own, ...linked.filter(r => include.has(r.path))];
    if (rows.reduce((n, r) => n + r.bytes, 0) > MAX_TOTAL) throw new IccError('Together these exceed 20 MB; untick some linked notes.');
    const unticked = JSON.stringify(linked.filter(r => !include.has(r.path)).map(r => r.path));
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
      this.silo.update(x => x.id === key, { board, unticked, updated: stamp });
    } else {
      key = uid();
      this.silo.insert({ id: key, entity: e, agent: a, root, path: canon, kind, board, unticked, created: stamp, updated: stamp, revoked: null });
    }
    for (const r of rows) {
      const prev = old.get(r.path);
      if (prev && prev.hash === r.hash && this.c.t.memory.find(m => m.id === prev.memory && m.entity === e && m.agent === a)) continue;
      const mid = uid();
      this.c.t.memory.insert({ id: mid, entity: e, agent: a, title: r.title || stem(r.path), source: r.path, created: stamp, body: r.body });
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

module.exports = { Silos, Vault, SUPPORTED, wikilinks, wikilinkRefs, section, resolveLink, vaultIndex };
