// Storage for the AI Council: one Markdown note per record, in the vault, readable in Obsidian.
// Replaces OrdoDesk's SQLite tables. Each table is a folder; each record a note whose frontmatter
// holds the fields (one `key: JSON value` line each) and whose body holds the long text field, if the table has one.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const enc = v => JSON.stringify(v === undefined ? null : v);
function writeNote(row, bodyField) {
  const lines = Object.entries(row).filter(([k]) => k !== bodyField && !k.startsWith('_')).map(([k, v]) => `${k}: ${enc(v)}`);
  return `---\n${lines.join('\n')}\n---\n${bodyField ? String(row[bodyField] ?? '') : ''}`;
}
function readNote(text, bodyField) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return null;
  const row = {};
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(': ');
    if (i > 0) { try { row[line.slice(0, i)] = JSON.parse(line.slice(i + 2)); } catch { row[line.slice(0, i)] = line.slice(i + 2); } }
  }
  if (bodyField) row[bodyField] = m[2];
  return row;
}

class Table {
  // key: the field names that identify a record (SQLite's primary key). bodyField: the long text kept as the note's body.
  constructor(dir, name, { key = ['id'], body = null } = {}) {
    this.dir = path.join(dir, name); this.key = key; this.bodyField = body; this.cache = null; this.seq = 0;
  }
  keyOf(r) { return this.key.map(k => String(r[k] ?? '')).join('\u0000'); }
  fileOf(r) {
    const k = this.keyOf(r);
    const name = this.key.length === 1 && /^[A-Za-z0-9_-]{1,80}$/.test(k) ? k : crypto.createHash('sha1').update(k).digest('hex').slice(0, 24);
    return path.join(this.dir, `${name}.md`);
  }
  load() {
    if (this.cache) return this.cache;
    this.cache = new Map();
    if (fs.existsSync(this.dir)) for (const f of fs.readdirSync(this.dir)) {
      if (!f.endsWith('.md')) continue;
      let r; try { r = readNote(fs.readFileSync(path.join(this.dir, f), 'utf8'), this.bodyField); } catch { continue; }
      if (!r) continue;
      this.cache.set(this.keyOf(r), r);
      this.seq = Math.max(this.seq, Number(r._seq ?? r.seq) || 0);
    }
    return this.cache;
  }
  // Records in the order they were first written (SQLite's rowid order).
  all(pred = () => true) { return [...this.load().values()].filter(pred).sort((a, b) => (a.seq || 0) - (b.seq || 0)).map(r => ({ ...r })); }
  find(pred) { return this.all(pred)[0] || null; }
  get(keyRow) { const r = this.load().get(this.keyOf(keyRow)); return r ? { ...r } : null; }
  write(r) { fs.mkdirSync(this.dir, { recursive: true }); const f = this.fileOf(r), tmp = `${f}.tmp`; fs.writeFileSync(tmp, writeNote(r, this.bodyField)); fs.renameSync(tmp, f); }
  // INSERT: refuses a record whose key is taken.
  insert(row) {
    const map = this.load();
    if (map.has(this.keyOf(row))) throw new Error(`Duplicate record in ${path.basename(this.dir)}.`);
    const r = { ...row, seq: ++this.seq };
    this.write(r); map.set(this.keyOf(r), r); return { ...r };
  }
  // INSERT OR IGNORE
  insertIgnore(row) { return this.load().has(this.keyOf(row)) ? null : this.insert(row); }
  // INSERT OR REPLACE: a replaced record goes to the end, as in SQLite.
  put(row) { this.load().delete(this.keyOf(row)); const r = { ...row, seq: ++this.seq }; this.write(r); this.cache.set(this.keyOf(r), r); return { ...r }; }
  // UPDATE ... WHERE: returns how many records changed.
  update(pred, changes) {
    let n = 0;
    for (const [k, r] of this.load()) if (pred(r)) { const u = { ...r, ...changes }; this.write(u); this.cache.set(k, u); n++; }
    return n;
  }
  // DELETE ... WHERE
  remove(pred) {
    let n = 0;
    for (const [k, r] of [...this.load()]) if (pred(r)) { fs.rmSync(this.fileOf(r), { force: true }); this.cache.delete(k); n++; }
    return n;
  }
}

module.exports = { Table, readNote, writeNote };
