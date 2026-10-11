// Vault storage: every record is a Markdown note with YAML frontmatter inside
// the app folder of an Obsidian vault, so Obsidian can read, search and link it.
// Files are re-read on every request, so edits made in Obsidian show up here.
const fs = require('fs');
const path = require('path');
const { readNote, writeNote } = require('./yaml');
const seed = require('./seed');

class Store {
  constructor(vaultPath, appFolder) {
    this.setRoot(vaultPath, appFolder);
  }

  setRoot(vaultPath, appFolder = 'DRMA') {
    this.vault = path.resolve(vaultPath);
    this.appFolder = appFolder;
    this.root = path.join(this.vault, appFolder);
    fs.mkdirSync(this.root, { recursive: true });
    if (!fs.existsSync(this.p('Settings', 'Organization.md'))) seed.install(this);
    else seed.upgrade(this);
  }

  p(...parts) { return path.join(this.root, ...parts); }

  // Resolve a path relative to the app folder, refusing anything that escapes it.
  safe(rel) {
    const full = path.resolve(this.root, rel);
    if (full !== this.root && !full.startsWith(this.root + path.sep)) throw new Error('Path outside the vault folder');
    return full;
  }

  rel(full) { return path.relative(this.root, full).split(path.sep).join('/'); }

  // Path of a file relative to the vault root, for Obsidian wikilinks.
  vaultRel(full) { return path.relative(this.vault, full).split(path.sep).join('/'); }

  walk(dir, filter = () => true) {
    const out = [];
    if (!fs.existsSync(dir)) return out;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) out.push(...this.walk(full, filter));
      else if (filter(full)) out.push(full);
    }
    return out;
  }

  readFile(full) {
    const { data, body } = readNote(fs.readFileSync(full, 'utf8'));
    return { ...data, _file: full, _body: body };
  }

  // A collection is a folder of notes that each carry an `id` in frontmatter.
  list(folder) {
    return this.walk(this.p(folder), f => f.endsWith('.md'))
      .map(f => { try { return this.readFile(f); } catch { return null; } })
      .filter(r => r && r.id !== undefined && r.id !== null)
      .map(r => ({ ...r, id: String(r.id) }));
  }

  get(folder, id) { return this.list(folder).find(r => r.id === String(id)); }

  save(folder, record, fileName, body = '') {
    const existing = this.get(folder, record.id);
    const target = this.p(folder, fileName);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const clean = {};
    for (const [k, v] of Object.entries(record)) if (!k.startsWith('_')) clean[k] = v;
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

  // Hand out the next sequential number for invoices, bills and journal entries.
  // `taken` says whether a number is already in use, so a counter that was set back never overwrites a record.
  nextNumber(kind, taken = () => false) {
    const s = this.readSettings();
    const key = `next_${kind}_number`;
    const prefix = s[`${kind}_prefix`] ?? { invoice: 'INV-', bill: 'BILL-', journal: 'JE-', batch: 'GB-', member: 'M-', waste: 'W-', payrun: 'PR-' }[kind];
    const fmt = n => `${prefix}${String(n).padStart({ journal: 6, member: 5 }[kind] || 4, '0')}`;
    let n = Number(s[key] || 1);
    while (taken(fmt(n))) n++;
    s[key] = n + 1;
    this.writeSettings(s);
    return fmt(n);
  }
}

function fileSafe(s) {
  return String(s).replace(/[\\/:*?"<>|#^\[\]]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled';
}

module.exports = { Store, fileSafe };
