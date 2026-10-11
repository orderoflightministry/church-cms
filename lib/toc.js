// Table of contents notes for kit folders, named the vault's way: "00. TOC, <FOLDER NAME>.md". Each lists the
// folders inside (linked to their own TOC) and, through Obsidian's built-in embedded search, every note in the
// folder, so it stays current without plugins. A TOC is written once: a folder that already has a TOC note
// (the user's or the app's) is left alone, so edits to it are kept.
const fs = require('fs');
const path = require('path');
const { writeNote } = require('./yaml');

const bare = name => name.replace(/^[\d.]+\s+/, '');
const tocName = dir => `00. TOC, ${bare(path.basename(dir))}.md`;
const findToc = dir => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\bTOC\b/i.test(f) && f.endsWith('.md')).sort()[0] : undefined;
const hasToc = dir => !!findToc(dir);
// The note a link to a folder's TOC points at: the TOC already there, else the one written here.
const tocOf = dir => (findToc(dir) || tocName(dir)).slice(0, -3);

// Writes a TOC in `dir` and in each of the kit folders below it (relative paths, parents before children).
// `vault` is the vault root, for link paths; `about` maps a folder name to a one-line description.
function writeTocs(vault, dir, folders, about = {}) {
  const rel = d => path.relative(vault, d).split(path.sep).join('/');
  const all = [dir, ...folders.map(f => path.join(dir, ...f.split('/')))];
  for (const d of all) {
    if (!fs.existsSync(d) || hasToc(d)) continue;
    const children = all.filter(c => path.dirname(c) === d);
    const parent = all.find(p => p === path.dirname(d));
    const name = bare(path.basename(d));
    const lines = [`# ${name}`, ''];
    if (about[path.basename(d)]) lines.push(about[path.basename(d)], '');
    if (parent) lines.push(`Up: [[${rel(parent)}/${tocOf(parent)}|${bare(path.basename(parent))}]]`, '');
    if (children.length) {
      lines.push('## Folders', '');
      for (const c of children) lines.push(`- [[${rel(c)}/${tocOf(c)}|${path.basename(c)}]]${about[path.basename(c)] ? ` (${about[path.basename(c)]})` : ''}`);
      lines.push('');
    }
    lines.push('## Notes here and in the folders below', '', '```query', `path:"${rel(d)}/" -file:"00. TOC"`, '```', '');
    fs.writeFileSync(path.join(d, tocName(d)), writeNote({ drma: 'toc', title: `TOC, ${name}`, tags: ['toc'] }, lines.join('\n')));
  }
}

module.exports = { writeTocs, tocName };
