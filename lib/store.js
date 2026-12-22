// Vault storage: every record is a Markdown note with YAML frontmatter inside
// the app folder of an Obsidian vault, so Obsidian can read, search and link it.
// Files are re-read on every request, so edits made in Obsidian show up here.
const fs = require('fs');
const path = require('path');
const { readNote, writeNote } = require('./yaml');
const seed = require('./seed');
const layouts = require('./layout');

class Store {
  constructor(vaultPath, appFolder, layoutName) {
    this.setRoot(vaultPath, appFolder, layoutName);
  }

  // layoutName: 'drma' keeps everything in the app folder, 'numbered' uses the vault's numbered
  // sections (see lib/layout.js); anything else picks 'numbered' when the vault is laid out that way.
  setRoot(vaultPath, appFolder = 'DRMA', layoutName) {
    this.vault = path.resolve(vaultPath);
    const numbered = layoutName === 'numbered' || (layoutName !== 'drma' && layouts.detect(this.vault));
    this.layout = numbered ? layouts.NUMBERED : null;
    this.appFolder = this.layout ? this.layout.appFolder : appFolder;
    this.root = path.join(this.vault, ...this.appFolder.split('/'));
    fs.mkdirSync(this.root, { recursive: true });
    if (!fs.existsSync(path.join(this.root, 'Settings', 'Organization.md'))) seed.install(this);
    else seed.upgrade(this);
  }

  // ---------- where collections live ----------
  // The mapping entry for a collection (longest matching name), with the rest of the path after it.
  mapped(rel) {
    if (!this.layout) return null;
    const key = Object.keys(this.layout.map).filter(k => rel === k || rel.startsWith(k + '/')).sort((a, b) => b.length - a.length)[0];
    return key ? { key, spec: this.layout.map[key], rest: rel.slice(key.length + 1) } : null;
  }

  // The church and every entity that has a folder in the vault, with its kit type.
  entityRoots() {
    if (!this.layout) return [];
    const church = { id: 'main', dir: path.join(this.vault, this.layout.churchDir), kit: layouts.KITS.church, kitchen: false };
    const ents = this.list('Entities').filter(e => e.folder).map(e => ({ id: String(e.id), name: e.name, dir: path.join(this.vault, ...String(e.folder).split('/')),
      kit: layouts.kitFor(e.kit_type, e.name), kitchen: e.kitchen === true || e.kitchen === 'true' }));
    return [church, ...ents];
  }
  kitchenRoot() { return this.entityRoots().find(r => r.kitchen) || null; }

  // A folder of an entity's kit by role: accounting, permits, assets, contracts, minutes, governance, kitchen or root.
  roleDir(r, role) {
    if (role === 'root') return r.dir;
    if (role === 'kitchen') return path.join(r.dir, ...layouts.kitchenLayout(r.kit).dir.split('/'));
    return path.join(r.dir, r.kit[role] || '');
  }

  // A collection's folder in one kit: its own place when the kit names one (the church kit), else the role folder.
  kitDir(r, m, role, tail) {
    const place = r.kit.places && r.kit.places[m.key];
    if (place) return path.join(r.dir, ...place.split('/'), ...(m.rest ? m.rest.split('/') : []));
    return path.join(this.roleDir(r, role), ...tail);
  }

  // Folders that hold a collection. With an entity, only that entity's folder (where a record is saved);
  // without one, every entity's (where records are listed from).
  dirs(rel, entity) {
    const m = this.mapped(rel);
    if (!m) return [path.join(this.root, ...rel.split('/'))];
    const tail = [m.spec.sub, m.rest].filter(Boolean).join('/').split('/').filter(Boolean);
    if (m.spec.vault) return [path.join(this.vault, ...m.spec.vault.split('/'), ...(m.rest ? m.rest.split('/') : []))];
    const roots = this.entityRoots();
    if (m.spec.main) return [this.kitDir(roots[0], m, m.spec.main, tail)];
    if (m.spec.kitchen) {
      const k = roots.find(r => r.kitchen);
      if (!k) return [path.join(this.root, ...rel.split('/'))];
      const part = m.spec.kitchenSub ? [layouts.kitchenLayout(k.kit).place(m.spec.kitchenSub)] : [];
      return [path.join(this.roleDir(k, m.spec.kitchen), ...part, ...tail)];
    }
    const pick = entity === undefined ? roots : [roots.find(r => r.id === String(entity || 'main')) || roots[0]];
    const out = pick.map(r => this.kitDir(r, m, m.spec.entity, tail));
    const k = m.spec.kitchenPlace && entity === undefined && this.kitchenPlaceDir(m);
    return k ? [...out, k] : out;
  }

  // The kitchen folder a collection's kitchen records go in (such as 6.1 KITCHEN/6.1.3 INVENTORY), when an entity runs the kitchen.
  kitchenPlaceDir(m) {
    const k = this.entityRoots().find(r => r.kitchen);
    return k ? path.join(this.roleDir(k, 'kitchen'), layouts.kitchenLayout(k.kit).place(m.spec.kitchenPlace)) : null;
  }

  // The entity a record belongs to, for collections kept per entity.
  entityOf(record) {
    if (record.entity) return String(record.entity);
    const line = (record.lines || []).find(l => l && l.entity);
    return line ? String(line.entity) : 'main';
  }

  p(...parts) {
    const rel = parts.join('/');
    return this.layout ? this.dirs(rel, 'main')[0] : path.join(this.root, ...parts);
  }

  // Paths handed to the browser: relative to the app folder, or "~/" plus the path from the vault's top
  // for files kept elsewhere in the vault. Nothing outside the vault is ever served or written.
  safe(rel) {
    if (String(rel).startsWith('~/')) {
      const full = path.resolve(this.vault, rel.slice(2));
      if (full !== this.vault && !full.startsWith(this.vault + path.sep)) throw new Error('Path outside the vault folder');
      return full;
    }
    const full = path.resolve(this.root, rel);
    if (full !== this.root && !full.startsWith(this.root + path.sep)) throw new Error('Path outside the vault folder');
    return full;
  }

  rel(full) {
    const r = path.relative(this.root, full);
    if (!r.startsWith('..') && !path.isAbsolute(r)) return r.split(path.sep).join('/');
    return '~/' + this.vaultRel(full);
  }

  // Path of a file relative to the vault root, for Obsidian wikilinks.
  vaultRel(full) { return path.relative(this.vault, full).split(path.sep).join('/'); }

  // DRMA™'s own folders and files when they are kept in the vault: the program folder, the daily backups and the
  // sign-in file. They are never read as records or notes, put in a zip, or served.
  setExcluded({ dirs = [], files = [], backupDir = '' } = {}) {
    const ok = d => d && !isWithin(this.root, d); // a folder holding the books themselves is never shut out whole
    this.excludedDirs = dirs.filter(ok).map(d => path.resolve(d));
    this.excludedFiles = files.filter(Boolean).map(f => path.resolve(f));
    this.backupDir = backupDir ? path.resolve(backupDir) : '';
    if (this.backupDir && ok(this.backupDir)) this.excludedDirs.push(this.backupDir);
  }
  isExcluded(full) {
    const f = path.resolve(full);
    if ((this.excludedDirs || []).some(d => isWithin(f, d))) return true;
    if ((this.excludedFiles || []).some(x => same(f, x))) return true;
    return !!this.backupDir && same(path.dirname(f), this.backupDir) && /^drma-backup-\d{4}-\d{2}-\d{2}\.zip(\.tmp)?$/.test(path.basename(f));
  }

  walk(dir, filter = () => true, depth = Infinity) {
    const out = [];
    if (!fs.existsSync(dir)) return out;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue;
      const full = path.join(dir, e.name);
      if (this.isExcluded(full)) continue;
      if (e.isDirectory()) { if (depth > 0) out.push(...this.walk(full, filter, depth - 1)); }
      else if (filter(full)) out.push(full);
    }
    return out;
  }

  // Notes are parsed once and kept until the file's size or modified time changes: in a numbered vault every list
  // reads the shared folders, so without this each screen re-read thousands of the vault's own notes.
  readFile(full) {
    const st = fs.statSync(full);
    this.noteCache ||= new Map();
    const hit = this.noteCache.get(full);
    let note;
    if (hit && hit.mtime === st.mtimeMs && hit.size === st.size) note = hit.note;
    else { note = readNote(fs.readFileSync(full, 'utf8')); this.noteCache.set(full, { mtime: st.mtimeMs, size: st.size, note }); }
    return { ...structuredClone(note.data), _file: full, _body: note.body };
  }

  // A collection is a folder of notes that each carry an `id` in frontmatter. In a numbered vault the
  // folders are shared with the user's own notes, so only notes DRMA™ wrote (marked `drma: <collection>`) count.
  list(folder) {
    const m = this.mapped(folder);
    const seen = new Set();
    const files = this.dirs(folder).flatMap(d => this.walk(d, f => f.endsWith('.md'), m?.spec.depth ?? Infinity)).filter(f => !seen.has(f) && seen.add(f));
    return files
      .map(f => { try { return this.readFile(f); } catch { return null; } })
      .filter(r => r && r.id !== undefined && r.id !== null && (!this.layout || r.drma === folder || String(r.drma || '').startsWith(folder + '/')))
      .map(r => ({ ...r, id: String(r.id) }));
  }

  get(folder, id) { return this.list(folder).find(r => r.id === String(id)); }

  save(folder, record, fileName, body = '') {
    const existing = this.get(folder, record.id);
    const m = this.mapped(folder);
    let dir = this.dirs(folder, m && m.spec.entity ? this.entityOf(record) : 'main')[0];
    // A kitchen record of the entity that runs the kitchen goes in its kitchen folder, without the location sub-folder.
    const kitchenDir = m && m.spec.kitchenPlace && String(record.location || '').toLowerCase() === String(m.spec.kitchenLocation).toLowerCase()
      && this.entityRoots().find(r => r.kitchen)?.id === this.entityOf(record) ? this.kitchenPlaceDir(m) : null;
    if (kitchenDir) { dir = kitchenDir; fileName = fileName.split('/').pop(); }
    let target = path.join(dir, ...fileName.split('/'));
    // Never write over a note the user made (or another record) that happens to have the same name.
    if (this.layout && fs.existsSync(target) && (!existing || path.resolve(existing._file) !== path.resolve(target))) {
      let other = null; try { other = this.readFile(target); } catch {}
      if (!other || other.drma !== folder || String(other.id) !== String(record.id)) {
        const ext = path.extname(target), base = target.slice(0, -ext.length);
        let i = 2; while (fs.existsSync(`${base} (${i})${ext}`)) i++;
        target = `${base} (${i})${ext}`;
      }
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const clean = {};
    for (const [k, v] of Object.entries(record)) if (!k.startsWith('_')) clean[k] = v;
    if (this.layout) clean.drma = folder;
    // Keep anything the user wrote below the frontmatter in Obsidian when no new body is generated.
    const finalBody = body || (existing ? existing._body : '');
    fs.writeFileSync(target, writeNote(clean, finalBody));
    if (existing && path.resolve(existing._file) !== path.resolve(target)) fs.rmSync(existing._file, { force: true });
    return { ...clean, _file: target };
  }

  remove(folder, id) {
    const existing = this.get(folder, id);
    if (existing) fs.rmSync(existing._file, { force: true });
    return !!existing;
  }

  // Every note DRMA™ keeps outside its app folder (numbered vaults), for backups.
  recordFiles() {
    if (!this.layout) return [];
    const seen = new Set();
    for (const key of Object.keys(this.layout.map)) for (const r of this.list(key)) if (r._file) seen.add(r._file);
    return [...seen].filter(f => this.rel(f).startsWith('~/'));
  }

  readSettings() {
    // If the app folder was moved or deleted while running, start it fresh.
    if (!fs.existsSync(this.p('Settings', 'Organization.md'))) { fs.mkdirSync(this.root, { recursive: true }); seed.install(this); }
    const s = this.readFile(this.p('Settings', 'Organization.md'));
    delete s._file; delete s._body;
    return s;
  }

  writeSettings(s) {
    const file = this.p('Settings', 'Organization.md');
    const body = readNote(fs.readFileSync(file, 'utf8')).body;
    const clean = {};
    for (const [k, v] of Object.entries(s)) if (!k.startsWith('_')) clean[k] = v;
    fs.writeFileSync(file, writeNote(clean, body));
  }

  // Hand out the next sequential number for invoices, bills, journal entries, matters and the other numbered records.
  // `taken` says whether a number is already in use, so a counter that was set back never overwrites a record.
  nextNumber(kind, taken = () => false) {
    const s = this.readSettings();
    const key = `next_${kind}_number`;
    const prefix = s[`${kind}_prefix`] ?? { invoice: 'INV-', bill: 'BILL-', journal: 'JE-', batch: 'GB-', member: 'M-', waste: 'W-', payrun: 'PR-', receipt: 'RCPT-', matter: 'MAT-', time: 'TE-', trust: 'TR-', event: 'EV-' }[kind] ?? '';
    const fmt = n => `${prefix}${String(n).padStart({ journal: 6, member: 5 }[kind] || 4, '0')}`;
    let n = Number(s[key] || 1);
    while (taken(fmt(n))) n++;
    s[key] = n + 1;
    this.writeSettings(s);
    return fmt(n);
  }
}

// Paths compared the way the computer does: without regard to case on Windows and macOS.
const norm = p => { const r = path.resolve(p); return process.platform === 'linux' ? r : r.toLowerCase(); };
const same = (a, b) => norm(a) === norm(b);
const isWithin = (p, dir) => { const a = norm(p), d = norm(dir); return a === d || a.startsWith(d.endsWith(path.sep) ? d : d + path.sep); };

function fileSafe(s) {
  return String(s).replace(/[\\/:*?"<>|#^\[\]]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled';
}

module.exports = { Store, fileSafe, isWithin };
