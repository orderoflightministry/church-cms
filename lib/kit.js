// Corporate kit: governing documents stored in vault folders. Each uploaded
// file gets a companion note holding its properties, which embeds the file so
// Obsidian previews it.
const fs = require('fs');
const path = require('path');
const { readNote, writeNote } = require('./yaml');
const { fileSafe } = require('./store');
const { createZip, readZip } = require('./zip');

const NOTE_SUFFIX = '.meta.md';

class Kit {
  constructor(store) { this.s = store; }
  get dir() { return this.s.p('Corporate Kit'); }

  folders() {
    fs.mkdirSync(this.dir, { recursive: true });
    const walk = (d, prefix = '') => fs.readdirSync(d, { withFileTypes: true })
      .filter(e => e.isDirectory() && !e.name.startsWith('.'))
      .sort((a, b) => a.name.localeCompare(b.name))
      .flatMap(e => [prefix + e.name, ...walk(path.join(d, e.name), prefix + e.name + '/')]);
    return walk(this.dir);
  }

  folderPath(folder) {
    const full = path.resolve(this.dir, folder || '');
    if (full !== this.dir && !full.startsWith(this.dir + path.sep)) throw new Error('Invalid folder');
    return full;
  }

  documents() {
    const out = [];
    for (const full of this.s.walk(this.dir)) {
      const name = path.basename(full);
      if (name.endsWith(NOTE_SUFFIX)) continue;
      const folder = path.relative(this.dir, path.dirname(full)).split(path.sep).join('/');
      const metaFile = full + NOTE_SUFFIX;
      let meta = {};
      if (name.endsWith('.md')) { try { meta = readNote(fs.readFileSync(full, 'utf8')).data; } catch {} }
      else if (fs.existsSync(metaFile)) meta = readNote(fs.readFileSync(metaFile, 'utf8')).data;
      const st = fs.statSync(full);
      out.push({
        path: this.s.rel(full), folder, name, size: st.size, modified: st.mtime.toISOString(),
        isNote: name.endsWith('.md'),
        title: meta.title || name.replace(/\.[^.]+$/, ''), category: meta.category || '', date: meta.date || '',
        tags: [].concat(meta.tags || []).map(String).filter(t => t !== 'church-cms/kit'), description: meta.description || '',
      });
    }
    return out.sort((a, b) => (a.folder + a.name).localeCompare(b.folder + b.name));
  }

  addFolder(name, parent = '') {
    const clean = fileSafe(name);
    const full = this.folderPath(path.join(parent || '', clean));
    if (fs.existsSync(full)) throw new Error('That folder already exists.');
    fs.mkdirSync(full, { recursive: true });
  }

  renameFolder(folder, newName) {
    const from = this.folderPath(folder);
    if (from === this.dir) throw new Error('Choose a folder.');
    const to = path.join(path.dirname(from), fileSafe(newName));
    if (fs.existsSync(to)) throw new Error('A folder with that name exists.');
    fs.renameSync(from, to);
  }

  deleteFolder(folder) {
    const full = this.folderPath(folder);
    if (full === this.dir) throw new Error('Choose a folder.');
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
    if (!full.startsWith(this.dir)) throw new Error('Not a kit document.');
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
    if (!full.startsWith(this.dir)) throw new Error('Not a kit document.');
    fs.rmSync(full, { force: true });
    fs.rmSync(full + NOTE_SUFFIX, { force: true });
  }

  fromTemplate(folder, template, fields, settings) {
    const t = TEMPLATES[template];
    if (!t) throw new Error('Unknown template.');
    const date = fields.date || new Date().toISOString().slice(0, 10);
    const title = fields.title || `${t.title} ${date}`;
    const body = t.body({ ...fields, date, org: settings.legal_name || settings.name });
    const data = { title, category: t.category, date, kind: template, tags: ['church-cms/kit', t.tag] };
    const dir = this.folderPath(folder || t.folder);
    fs.mkdirSync(dir, { recursive: true });
    const full = path.join(dir, this.uniqueName(dir, `${fileSafe(title)}.md`));
    fs.writeFileSync(full, writeNote(data, body));
    return this.s.rel(full);
  }

  exportZip(folder) {
    const base = this.folderPath(folder);
    const files = this.s.walk(base).map(f => ({ name: path.relative(this.dir, f).split(path.sep).join('/'), data: fs.readFileSync(f), mtime: fs.statSync(f).mtime }));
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
      const parts = e.name.split('/').filter(p => p && p !== '..' && p !== '.' && !p.startsWith('__MACOSX'));
      if (!parts.length || parts[parts.length - 1].startsWith('.') || e.name.includes('__MACOSX')) continue;
      if (parts[parts.length - 1] === 'Corporate Kit Index.csv') continue;
      const file = parts.pop();
      const dir = this.folderPath(path.join(targetFolder || '', ...parts.map(fileSafe)));
      fs.mkdirSync(dir, { recursive: true });
      const full = path.join(dir, fileSafe(file));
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
