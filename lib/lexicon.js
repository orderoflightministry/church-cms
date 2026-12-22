// The Lexicon: the definition notes kept in the vault's 000. ARCHIVE/900. LEXICON, read as they are.
const fs = require('fs');
const path = require('path');

const LEXICON_DIR = ['000. ARCHIVE', '900. LEXICON'];

class Lexicon {
  constructor(store) { this.store = store; }
  dir() { return path.join(this.store.vault, ...LEXICON_DIR); }
  // Every .md note in the Lexicon folder and its subfolders.
  list() {
    const root = this.dir();
    if (!fs.existsSync(root)) return { folder: LEXICON_DIR.join('/'), entries: [] };
    const entries = [];
    const walk = (d, rel) => {
      for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        if (f.name.startsWith('.')) continue;
        const p = path.join(d, f.name), r = rel ? rel + '/' + f.name : f.name;
        if (f.isDirectory()) walk(p, r);
        else if (/\.md$/i.test(f.name)) entries.push({ path: r, name: f.name.replace(/\.md$/i, ''), term: f.name.replace(/\.md$/i, '').replace(/^DEF, /i, ''), group: rel || '' });
      }
    };
    walk(root, '');
    entries.sort((a, b) => a.term.localeCompare(b.term, undefined, { sensitivity: 'base' }));
    return { folder: LEXICON_DIR.join('/'), entries };
  }
  read(rel) {
    const root = this.dir(), file = path.resolve(root, String(rel || ''));
    if (!file.startsWith(root + path.sep) || !/\.md$/i.test(file) || !fs.existsSync(file)) throw new Error('Lexicon entry not found.');
    return { path: rel, name: path.basename(file, '.md'), text: fs.readFileSync(file, 'utf8') };
  }
}

module.exports = { Lexicon, LEXICON_DIR };
