// Corporate kit: governing documents stored in vault folders. Each uploaded
// file gets a companion note holding its properties, which embeds the file so
// Obsidian previews it.
const fs = require('fs');
const path = require('path');
const { readNote, writeNote } = require('./yaml');
const { fileSafe } = require('./store');
const { createZip, readZip } = require('./zip');
const { today } = require('./books');

const NOTE_SUFFIX = '.meta.md';

class Kit {
  constructor(store) { this.s = store; }
  get dir() { return this.s.p('Corporate Kit'); }

  // The kit's top folders. Normally one: DRMA/Corporate Kit. In a numbered vault, each entity's own kit
  // folder is a top folder under its name (the church's is 004. CHURCH RECORDS), so folder paths start
  // with that name, e.g. "Lux Farm LLC/8. TAXES AND ACCOUNTING".
  roots() {
    if (!this.s.layout) return [{ label: '', dir: this.dir }];
    const settings = this.s.readSettings();
    return this.s.entityRoots().map(r => ({ id: r.id, label: fileSafe(r.id === 'main' ? (settings.name || 'Church') : r.name), dir: r.dir, kit: r.kit, kitchen: r.kitchen, type: r.kit.label }));
  }

  // Kit paths of the kitchen's screens and of where a template is saved by default.
  kitchenFolders() {
    if (!this.s.layout) return { waste: 'Kitchen/Waste Log', inventory: 'Kitchen/Inventory Management', permits: 'Kitchen/Health Permits and Food Certification Cards', sops: 'Kitchen/SOPs', recipes: 'Kitchen/Recipes', portions: 'Kitchen/Portion Controls' };
    const k = this.roots().find(r => r.kitchen);
    if (!k) return {};
    const K = require('./layout').kitchenLayout(k.kit), at = key => `${k.label}/${K.dir}/${K.place(key)}`;
    return { waste: at('waste'), inventory: at('inventory'), permits: `${k.label}/${k.kit.permits}`, sops: at('sops'), recipes: at('recipes'), portions: at('portions') };
  }
  templateFolder(t) {
    if (!this.s.layout) return t.folder;
    const kf = this.kitchenFolders();
    const kitchen = { 'Kitchen/SOPs': kf.sops, 'Kitchen/Recipes': kf.recipes, 'Kitchen/Portion Controls': kf.portions, 'Kitchen/Inventory Management': kf.inventory, 'Kitchen/Health Permits and Food Certification Cards': kf.permits };
    if (t.folder in kitchen) { if (!kitchen[t.folder]) throw new Error('Mark the entity that runs the kitchen first (Sub-Corporations, Edit details).'); return kitchen[t.folder]; }
    const church = this.roots()[0];
    const named = church.kit.templates && church.kit.templates[t.folder];
    return `${church.label}/${named || (t.folder === 'Board Minutes' ? church.kit.minutes : church.kit.governance)}`;
  }

  // Folders of other kits inside this one (an LLC kit folder that also holds other LLCs' folders) belong to those kits.
  nested(r, roots = this.roots()) { return new Set(roots.filter(x => x !== r && x.dir !== r.dir).map(x => path.resolve(x.dir))); }
  walkKit(r, roots) {
    const skip = this.nested(r, roots), out = [];
    const go = d => { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('.')) continue; const f = path.join(d, e.name); if (this.s.isExcluded && this.s.isExcluded(f)) continue; if (e.isDirectory()) { if (!skip.has(path.resolve(f))) go(f); } else out.push(f); } };
    go(r.dir); return out;
  }

  folders() {
    const walk = (d, prefix = '', skip = new Set()) => fs.readdirSync(d, { withFileTypes: true })
      .filter(e => e.isDirectory() && !e.name.startsWith('.') && !skip.has(path.resolve(d, e.name)))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      .flatMap(e => [prefix + e.name, ...walk(path.join(d, e.name), prefix + e.name + '/', skip)]);
    if (!this.s.layout) { fs.mkdirSync(this.dir, { recursive: true }); return walk(this.dir); }
    const roots = this.roots();
    return roots.filter(r => fs.existsSync(r.dir)).flatMap(r => [r.label, ...walk(r.dir, r.label + '/', this.nested(r, roots))]);
  }

  folderPath(folder) {
    if (this.s.layout) {
      const [label, ...rest] = String(folder || '').split('/').filter(Boolean);
      const r = this.roots().find(x => x.label === label);
      if (!r) throw new Error('Choose a folder');
      const full = path.resolve(r.dir, ...rest);
      if (full !== r.dir && !full.startsWith(r.dir + path.sep)) throw new Error('Invalid folder');
      return full;
    }
    const full = path.resolve(this.dir, folder || '');
    if (full !== this.dir && !full.startsWith(this.dir + path.sep)) throw new Error('Invalid folder');
    return full;
  }
  // The kit folder (as shown in the app) that a file is in, or null when it is outside every kit.
  folderOf(full, roots = this.roots()) {
    const inside = roots.map(r => ({ r, rel: path.relative(r.dir, path.dirname(full)) })).filter(x => !x.rel.startsWith('..') && !path.isAbsolute(x.rel));
    if (!inside.length) return null;
    const { r, rel } = inside.sort((a, b) => b.r.dir.length - a.r.dir.length)[0]; // the innermost kit
    return [r.label, ...rel.split(path.sep)].filter(Boolean).join('/');
  }
  isRoot(full) { return this.roots().some(r => path.resolve(r.dir) === path.resolve(full)); }

  documents() {
    const out = [];
    const roots = this.roots();
    for (const r of roots) for (const full of this.walkKit(r, roots)) {
      const name = path.basename(full);
      if (name.endsWith(NOTE_SUFFIX)) continue;
      const folder = this.folderOf(full, roots);
      const metaFile = full + NOTE_SUFFIX;
      let meta = {};
      if (name.endsWith('.md')) { try { meta = readNote(fs.readFileSync(full, 'utf8')).data; } catch {} }
      else if (fs.existsSync(metaFile)) meta = readNote(fs.readFileSync(metaFile, 'utf8')).data;
      if (meta.drma) continue; // DRMA™'s own records (journal entries, filings) are shown on their own screens
      const st = fs.statSync(full);
      out.push({
        path: this.s.rel(full), folder, name, size: st.size, modified: st.mtime.toISOString(),
        isNote: name.endsWith('.md'),
        title: meta.title || name.replace(/\.[^.]+$/, ''), category: meta.category || '', date: meta.date || '',
        tags: [].concat(meta.tags || []).map(String).filter(t => t !== 'church-cms/kit'), description: meta.description || '',
      });
    }
    return out.sort((a, b) => (a.folder + '/' + a.name).localeCompare(b.folder + '/' + b.name, undefined, { numeric: true }));
  }

  addFolder(name, parent = '') {
    const clean = fileSafe(name);
    const full = this.folderPath([parent, clean].filter(Boolean).join('/'));
    if (fs.existsSync(full)) throw new Error('That folder already exists.');
    fs.mkdirSync(full, { recursive: true });
  }

  renameFolder(folder, newName) {
    const from = this.folderPath(folder);
    if (from === this.dir || this.isRoot(from)) throw new Error('Choose a folder inside the kit. Change an entity\'s own folder in its details.');
    const to = path.join(path.dirname(from), fileSafe(newName));
    if (fs.existsSync(to)) throw new Error('A folder with that name exists.');
    fs.renameSync(from, to);
  }

  deleteFolder(folder) {
    const full = this.folderPath(folder);
    if (full === this.dir || this.isRoot(full)) throw new Error('Choose a folder.');
    if (this.s.walk(full).length) throw new Error('Move or delete the documents in this folder first.');
    fs.rmSync(full, { recursive: true, force: true });
  }

  uniqueName(dir, name) {
    const ext = path.extname(name), base = path.basename(name, ext);
    let n = name, i = 2;
    while (fs.existsSync(path.join(dir, n))) n = `${base} (${i++})${ext}`;
    return n;
  }

  writeMeta(full, meta) {
    const name = path.basename(full);
    const data = { title: meta.title || name.replace(/\.[^.]+$/, ''), category: meta.category || '', date: meta.date || '',
      description: meta.description || '', file: `[[${this.s.vaultRel(full)}]]`,
      tags: ['church-cms/kit', ...(Array.isArray(meta.tags) ? meta.tags : String(meta.tags || '').split(',')).map(t => String(t).trim()).filter(Boolean).filter(t => t !== 'church-cms/kit')] };
    fs.writeFileSync(full + NOTE_SUFFIX, writeNote(data, `# ${data.title}\n\n${data.description}\n\n![[${this.s.vaultRel(full)}]]\n`));
  }

  upload(folder, filename, buffer, meta = {}) {
    const dir = this.folderPath(folder);
    fs.mkdirSync(dir, { recursive: true });
    const name = this.uniqueName(dir, fileSafe(filename).replace(/\.meta\.md$/, '.md'));
    const full = path.join(dir, name);
    fs.writeFileSync(full, buffer);
    if (!name.endsWith('.md')) this.writeMeta(full, meta);
    return this.s.rel(full);
  }

  updateMeta(rel, meta) {
    const full = this.s.safe(rel);
    if (this.folderOf(full) === null) throw new Error('Not a kit document.');
    let target = full;
    if (meta.folder !== undefined) {
      const dir = this.folderPath(meta.folder);
      if (dir !== path.dirname(full)) {
        target = path.join(dir, this.uniqueName(dir, path.basename(full)));
        fs.renameSync(full, target);
        if (fs.existsSync(full + NOTE_SUFFIX)) fs.rmSync(full + NOTE_SUFFIX);
      }
    }
    if (!target.endsWith('.md')) this.writeMeta(target, meta);
    return this.s.rel(target);
  }

  remove(rel) {
    const full = this.s.safe(rel);
    if (this.folderOf(full) === null) throw new Error('Not a kit document.');
    fs.rmSync(full, { force: true });
    fs.rmSync(full + NOTE_SUFFIX, { force: true });
  }

  fromTemplate(folder, template, fields, settings) {
    const t = TEMPLATES[template];
    if (!t) throw new Error('Unknown template.');
    const date = fields.date || today();
    const title = fields.title || `${t.title} ${date}`;
    const dir = this.folderPath(folder || this.templateFolder(t));
    const owner = this.s.entityRoots().filter(r => r.id !== 'main' && (dir === r.dir || dir.startsWith(r.dir + path.sep))).sort((a, b) => b.dir.length - a.dir.length)[0];
    const ent = owner && this.s.list('Entities').find(e => String(e.id) === owner.id);
    const org = ent ? (ent.legal_name || ent.name) : (settings.legal_name || settings.name);
    const body = t.body({ ...fields, date, org });
    const data = { title, category: t.category, date, kind: template, tags: ['church-cms/kit', t.tag] };
    fs.mkdirSync(dir, { recursive: true });
    const full = path.join(dir, this.uniqueName(dir, `${fileSafe(title)}.md`));
    fs.writeFileSync(full, writeNote(data, body));
    return this.s.rel(full);
  }

  exportZip(folder) {
    const r = this.s.layout && folder ? this.roots().find(x => x.label === folder.split('/')[0]) : null;
    const base = folder ? this.folderPath(folder) : null;
    const roots = this.roots();
    const files = (this.s.layout && !folder ? roots.flatMap(x => this.walkKit(x, roots)) : r ? this.walkKit(r, roots).filter(f => f.startsWith(base + path.sep)) : this.s.walk(base || this.dir)).map(f => ({ name: this.s.layout ? `${this.folderOf(f, roots)}/${path.basename(f)}` : path.relative(this.dir, f).split(path.sep).join('/'), data: fs.readFileSync(f), mtime: fs.statSync(f).mtime }));
    const docs = this.documents().filter(d => !folder || d.folder === folder || d.folder.startsWith(folder + '/'));
    const index = ['Folder,File,Title,Category,Date,Tags,Description', ...docs.map(d => [d.folder, d.name, d.title, d.category, d.date, d.tags.join('; '), d.description].map(csvCell).join(','))].join('\n');
    files.push({ name: 'Corporate Kit Index.csv', data: Buffer.from(index) });
    return createZip(files);
  }

  importZip(buffer, targetFolder = '') {
    const entries = readZip(buffer);
    const metas = new Map(entries.filter(e => e.name.endsWith(NOTE_SUFFIX)).map(e => [e.name.slice(0, -NOTE_SUFFIX.length), readNote(e.data.toString('utf8')).data]));
    let count = 0;
    for (const e of entries) {
      if (e.name.endsWith(NOTE_SUFFIX)) continue;
      // Zips made by Windows (PowerShell's Compress-Archive) write folder paths with backslashes.
      const parts = e.name.split(/[\\/]/).filter(p => p && p !== '..' && p !== '.' && !p.startsWith('__MACOSX'));
      if (!parts.length || parts[parts.length - 1].startsWith('.') || e.name.includes('__MACOSX')) continue;
      if (parts[parts.length - 1] === 'Corporate Kit Index.csv') continue;
      const file = parts.pop();
      const dir = this.folderPath([targetFolder, ...parts.map(fileSafe)].filter(Boolean).join('/'));
      fs.mkdirSync(dir, { recursive: true });
      // A document already in the kit is never overwritten: the same file is skipped, a different one is kept beside it.
      let full = path.join(dir, fileSafe(file));
      if (fs.existsSync(full)) {
        if (fs.readFileSync(full).equals(e.data)) continue;
        full = path.join(dir, this.uniqueName(dir, fileSafe(file)));
      }
      fs.writeFileSync(full, e.data);
      if (!file.endsWith('.md')) this.writeMeta(full, metas.get(e.name) || {});
      count++;
    }
    return count;
  }
}

function csvCell(v) { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }

const TEMPLATES = {
  minutes: {
    title: 'Board Meeting Minutes', folder: 'Board Minutes', category: 'Governance', tag: 'minutes',
    body: f => `# Minutes of the Board of Directors\n\n**${f.org}**\n\n- Date: ${f.date}\n- Location: ${f.location || ''}\n- Presiding: ${f.chair || ''}\n- Recording secretary: ${f.secretary || ''}\n\n## Attendance\n\n- Present:\n- Absent:\n- Quorum present: yes / no\n\n## Call to order\n\nThe meeting was called to order at ____.\n\n## Approval of prior minutes\n\n## Financial report\n\n## Old business\n\n## New business\n\n## Resolutions adopted\n\n## Adjournment\n\nThe meeting adjourned at ____.\n\n---\n\nSecretary: ______________________  Date: ________\n`,
  },
  notice: {
    title: 'Notice of Meeting', folder: 'Board Minutes', category: 'Governance', tag: 'notice',
    body: f => `# Notice of Meeting\n\n**${f.org}**\n\nTo: ______________________\n\nNotice is given that ${f.subject ? `the ${f.subject}` : 'a meeting'} of ${f.org} will be held on ________ at ____, at ______________________, for the following purposes:\n\n1. \n2. \n3. \n\nDated ${f.date}.\n\nSecretary: ______________________\n`,
  },
  waiver: {
    title: 'Waiver of Notice', folder: 'Board Minutes', category: 'Governance', tag: 'waiver',
    body: f => `# Waiver of Notice\n\n**${f.org}**\n\nThe undersigned waive notice of ${f.subject ? `the ${f.subject}` : 'the meeting'} of ${f.org} held on ________ at ____, at ______________________, and consent to the transaction of any business that comes before it.\n\nDated ${f.date}.\n\n| Name | Signature | Date |\n|---|---|---|\n| | | |\n| | | |\n| | | |\n`,
  },
  resolution: {
    title: 'Board Resolution', folder: 'Resolutions', category: 'Governance', tag: 'resolution',
    body: f => `# Resolution of the Board of Directors\n\n**${f.org}**\n\nResolution no. ${f.number || '____'} · Adopted ${f.date}\n\nWHEREAS, ${f.whereas || '____'};\n\nNOW, THEREFORE, BE IT RESOLVED that ${f.resolved || '____'}.\n\n## Vote\n\n- For:\n- Against:\n- Abstaining:\n\n## Certification\n\nI certify that the above resolution was duly adopted by the Board of Directors at a meeting held on ${f.date}, at which a quorum was present.\n\nSecretary: ______________________  Date: ________\n`,
  },
  officers: {
    title: 'Officers and Directors Roster', folder: 'Officers and Directors', category: 'Governance', tag: 'roster',
    body: f => `# Officers and Directors\n\n**${f.org}** · as of ${f.date}\n\n| Name | Office | Term start | Term end | Contact |\n|---|---|---|---|---|\n| | President / Senior Pastor | | | |\n| | Secretary | | | |\n| | Treasurer | | | |\n| | Director | | | |\n`,
  },
  conflict: {
    title: 'Conflict of Interest Statement', folder: 'Policies', category: 'Governance', tag: 'policy',
    body: f => `# Annual Conflict of Interest Statement\n\n**${f.org}** · ${f.date}\n\nName: ______________________  Position: ______________________\n\n1. I have received and read the conflict of interest policy.\n2. I agree to comply with the policy.\n3. I understand the organization is charitable and must engage primarily in activities that accomplish its exempt purposes.\n\nDisclosures (if any):\n\n\nSignature: ______________________  Date: ________\n`,
  },
  sop: {
    title: 'Kitchen SOP', folder: 'Kitchen/SOPs', category: 'Kitchen', tag: 'kitchen-sop',
    body: f => `# Standard Operating Procedure: ${f.subject || '____'}\n\n**${f.org}** · Kitchen · Effective ${f.date}\n\n- SOP no.: ${f.number || '____'}\n- Owner: ${f.owner || '____'}\n- Review by: ________\n\n## Purpose\n\n## Scope\n\n## Food safety and allergen notes\n\n## Equipment and supplies\n\n## Steps\n\n1. \n2. \n3. \n\n## Critical limits (temperatures, times)\n\n| Check | Limit | Corrective action |\n|---|---|---|\n| Cold holding | 41°F or below | |\n| Hot holding | 135°F or above | |\n| Cooking (poultry) | 165°F | |\n\n## Records kept\n\nApproved by: ______________________  Date: ________\n`,
  },
  recipe: {
    title: 'Recipe Card', folder: 'Kitchen/Recipes', category: 'Kitchen', tag: 'kitchen-recipe',
    body: f => `# ${f.subject || 'Recipe'}\n\n**${f.org}** · Kitchen\n\n- Yield: ____ portions\n- Portion size: ____\n- Prep time: ____ · Cook time: ____\n- Allergens: ____\n\n## Ingredients\n\n| Ingredient | Quantity | Unit | Unit cost | Cost |\n|---|---:|---|---:|---:|\n| | | | | |\n| | | | | |\n| **Batch cost** | | | | |\n\nCost per portion: batch cost ÷ yield = ____\n\n## Method\n\n1. \n2. \n\n## Holding and serving\n\n## Notes\n`,
  },
  portion: {
    title: 'Portion Control Chart', folder: 'Kitchen/Portion Controls', category: 'Kitchen', tag: 'kitchen-portion',
    body: f => `# Portion Control Chart\n\n**${f.org}** · Kitchen · ${f.date}\n\n| Menu item | Portion size | Serving utensil | Portions per pan or batch | Cost per portion |\n|---|---|---|---:|---:|\n| | | | | |\n| | | | | |\n| | | | | |\n\n## Scoop and ladle guide\n\n| Utensil | Holds |\n|---|---|\n| #8 scoop | 4 oz (1/2 cup) |\n| #12 scoop | 2.67 oz (1/3 cup) |\n| #16 scoop | 2 oz (1/4 cup) |\n| 4 oz ladle | 1/2 cup |\n| 8 oz ladle | 1 cup |\n`,
  },
  'inventory-sheet': {
    title: 'Kitchen Inventory Count', folder: 'Kitchen/Inventory Management', category: 'Kitchen', tag: 'kitchen-inventory',
    body: f => `# Kitchen Inventory Count\n\n**${f.org}** · ${f.date} · Counted by: ${f.owner || '____'}\n\nUse the app's Kitchen and Farm Inventory screen for live counts; this sheet is for walk-in, freezer and dry storage counts on paper.\n\n| Item | Location | Unit | Par level | On hand | Order | Unit cost | Value |\n|---|---|---|---:|---:|---:|---:|---:|\n| | Walk-in | | | | | | |\n| | Freezer | | | | | | |\n| | Dry storage | | | | | | |\n\nTotal value: ________\n`,
  },
  permit: {
    title: 'Health Permit or Food Certification Record', folder: 'Kitchen/Health Permits and Food Certification Cards', category: 'Kitchen', tag: 'kitchen-permit',
    body: f => `# ${f.subject || 'Health permit or certification'}\n\n**${f.org}** · Recorded ${f.date}\n\n| Holder | Type | Number | Issued by | Issued | Expires |\n|---|---|---|---|---|---|\n| ${f.owner || ''} | Food service permit / Food handler card / Certified food protection manager | | | | |\n\nAttach a scan of the permit or card in this folder. Add the expiration date to the Compliance Calendar so you are reminded before it lapses.\n`,
  },
};

module.exports = { Kit, TEMPLATES, csvCell };
