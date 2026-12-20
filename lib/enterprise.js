// Enterprise Administration: records made on the Master Instrument's forms and registers (Volume III),
// tied to the organizations, people, projects and transactions already in DRMA™.
//
// Rules:
// - Records are memorandum records. They never post to the ledger: amounts on them (service valuations,
//   projected liabilities, hypothetical credits) are analysis only. A record can point to journal entries,
//   invoices and bills that were posted the normal way, so nothing is recognized twice.
// - Records are append-only. Each save is a new revision note (00000001.md, 00000002.md, …) carrying a
//   SHA-256 digest of its content and the previous revision's digest, so any later edit is detectable.
// - Nothing here adopts, executes or amends a governing instrument. Instruments filed in the Corporate Kit
//   keep adopted: false until the organization adopts them by its own act.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { writeNote } = require('./yaml');
const { BookError, today } = require('./books');
const { fileSafe } = require('./store');

const FORMS = Object.freeze(JSON.parse(fs.readFileSync(path.join(__dirname, 'enterprise-forms.json'), 'utf8')));
const FOLDER = 'Enterprise Administration';
// The six volumes of the documentary architecture, named as the Master Instrument names them.
const VOLUMES = Object.freeze(require('./enterprise-volumes.json'));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const digest = b => crypto.createHash('sha256').update(b).digest('hex');
const fail = m => { throw new BookError(m); };
const str = (v, max, label) => { const s = String(v ?? ''); if (s.length > max) fail(`${label} is too long (maximum ${max} characters).`); return s; };
const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));

class Enterprise {
  constructor(store, books, { org, kit } = {}) { this.s = store; this.b = books; this.org = org; this.kit = kit; }

  // The catalog, each form marked with whether its own text is written in the vault (its own fields then come from it).
  catalog() { return Object.fromEntries(Object.entries(FORMS).map(([k, f]) => [k, { ...f, written: !!this.formNote(k) }])); }

  // A form's own note: the Volume III folder of the instruments kit, then the notes at the vault root, found by the
  // line "**Form Reference:** V03-FRM-<form>" near its head.
  formNote(formId) { return this.formIndex().get(`V03-FRM-${formId}`) || null; }
  // Every written form note by its reference, read once and kept for half a minute.
  formIndex() {
    if (this._fi && Date.now() - this._fi.at < 30000) return this._fi.map;
    const map = new Map();
    const look = f => { try { const m = fs.readFileSync(f, 'utf8').slice(0, 1500).match(/Form Reference:\**\s*(V03-FRM-[A-Z]+-\d+)\b/); if (m && !map.has(m[1])) map.set(m[1], f); } catch {} };
    const walk = (d, deep) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('.')) continue; const f = path.join(d, e.name); if (e.isDirectory()) { if (deep) walk(f, deep); } else if (e.name.endsWith('.md')) look(f); } };
    try { const d = this.kit && this.kit.folderPath(this.volumeFolder('III')); if (d && fs.existsSync(d)) walk(d, true); } catch {}
    if (this.s.vault && fs.existsSync(this.s.vault)) walk(this.s.vault, false);
    this._fi = { at: Date.now(), map };
    return map;
  }

  // The form's own fields, read from its note: its parts (## PART ...), sections (### 1.01. ...), blank lines
  // ("Label:"), tick-lists ("- [ ] ...") and tables, in order, with its own words between them.
  formSchema(formId) {
    const f = this.formNote(formId);
    if (!f) return null;
    const text = fs.readFileSync(f, 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '');
    const lines = text.split(/\r?\n/);
    const meta = { title: '', reference: `V03-FRM-${formId}`, version: '', governing: '', schedules: '' };
    const parts = []; let cur = null, sec = '';
    const keys = new Set(); const key = k => { let x = k, i = 2; while (keys.has(x)) x = `${k} (${i++})`; keys.add(x); return x; };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let m;
      if ((m = line.match(/^#\s+(.+)/)) && !cur) { if (!/^VOLUME/i.test(m[1])) meta.title = m[1].trim(); continue; }
      if (!cur && (m = line.match(/^\*\*(Version|Governing Provisions|Associated Schedules):\*\*\s*(.*)/))) { meta[{ Version: 'version', 'Governing Provisions': 'governing', 'Associated Schedules': 'schedules' }[m[1]]] = m[2].trim(); continue; }
      if ((m = line.match(/^##\s+(.+)/))) { if (/^END OF FORM/i.test(m[1])) break; cur = { heading: m[1].trim(), items: [] }; parts.push(cur); sec = (m[1].match(/^PART\s+([IVXLC]+)/) || [, m[1]])[1]; continue; }
      if (!cur) continue;
      if ((m = line.match(/^###\s+(.+)/))) { cur.items.push({ type: 'heading', text: m[1].trim() }); sec = (m[1].match(/^([\d.]+)/) || [, m[1]])[1].replace(/\.$/, ''); continue; }
      if (/^- \[ \]\s+/.test(line)) {
        const options = []; while (i < lines.length && /^- \[ \]\s+/.test(lines[i])) options.push(lines[i++].replace(/^- \[ \]\s+/, '').trim()); i--;
        cur.items.push({ type: 'checks', key: key(`${sec} | ticks`), options }); continue;
      }
      if (/^\|/.test(line) && /^\|[\s|:-]+\|\s*$/.test(lines[i + 1] || '')) {
        const columns = line.split('|').slice(1, -1).map(c => c.trim()); let rows = 0; i += 2;
        while (i < lines.length && /^\|/.test(lines[i])) { rows++; i++; } i--;
        cur.items.push({ type: 'table', key: key(`${sec} | ${columns[0]}`), columns, rows: Math.max(rows, 1) }); continue;
      }
      if ((m = line.match(/^([^|#*][^:]{0,160}):\s*$/))) { cur.items.push({ type: 'field', key: key(`${sec} | ${m[1].trim()}`), label: m[1].trim() }); continue; }
      if (line.trim()) cur.items.push({ type: 'text', text: line.trim() });
    }
    return { form: formId, path: path.relative(this.s.vault, f).split(path.sep).join('/'), ...meta, parts };
  }

  catalogRaw() { return FORMS; }
  form(id) { return Object.hasOwn(FORMS, id) ? FORMS[id] : null; }
  volumes() { return VOLUMES; }

  root() { return this.s.p(FOLDER); }
  directory(id) {
    if (!UUID.test(String(id))) fail('Invalid enterprise record ID.');
    const root = this.root();
    for (const p of [root, path.join(root, id)]) {
      if (fs.existsSync(p) && (!fs.lstatSync(p).isDirectory() || fs.lstatSync(p).isSymbolicLink())) fail('Invalid enterprise folder.');
    }
    return path.join(root, id);
  }

  // Every revision of a record, oldest first, after checking the digest chain.
  history(id) {
    const dir = this.directory(id);
    if (!fs.existsSync(dir)) return [];
    const files = fs.readdirSync(dir).filter(f => /^\d{8}\.md$/.test(f)).sort();
    let prev = null;
    return files.map((f, i) => {
      const full = path.join(dir, f);
      if (!fs.lstatSync(full).isFile() || fs.lstatSync(full).isSymbolicLink()) fail('Invalid revision file.');
      const raw = fs.readFileSync(full, 'utf8'), r = this.s.readFile(full);
      const { _file, _body, ...data } = r;
      if (data.record_id !== id || data.revision !== i + 1 || f !== String(i + 1).padStart(8, '0') + '.md' || data.previous_digest !== (prev || 'none')) fail(`Record ${id}: revision chain mismatch at revision ${i + 1}.`);
      const { content_digest, ...metadata } = data;
      if (digest(writeNote(metadata, _body)) !== content_digest || raw !== writeNote(data, _body)) fail(`Record ${id}: revision ${i + 1} was changed after it was saved.`);
      prev = content_digest;
      return { ...data, notes: _body };
    });
  }

  list() {
    const root = this.root();
    if (!fs.existsSync(root)) return [];
    if (!fs.lstatSync(root).isDirectory() || fs.lstatSync(root).isSymbolicLink()) fail('Invalid enterprise folder.');
    return fs.readdirSync(root).filter(x => UUID.test(x)).map(id => this.history(id).at(-1)).filter(Boolean)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || a.form.localeCompare(b.form));
  }
  record(id) { return this.history(id).at(-1) || fail('Record not found.'); }

  entityOk(id) { return id === 'main' || !!this.b.entity(id); }
  // A reference to a posted transaction: a journal entry, invoice or bill that exists.
  transaction(ref) {
    const id = String(ref);
    const j = this.b.entry && this.b.entry(id);
    if (j) return { id, kind: 'journal', date: j.date, memo: j.memo, amount: j.total, status: j.status, entity: (j.lines[0] || {}).entity || 'main' };
    for (const kind of ['invoice', 'bill']) {
      const d = this.b.doc && this.b.doc(kind, id);
      if (d) return { id, kind, date: d.date, memo: this.b.contact(d.contact)?.name || '', amount: d.total, balance: d.balance, status: d.status, entity: d.entity };
    }
    return null;
  }

  save(input, id) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Invalid record.');
    const allowed = ['form', 'entity', 'title', 'date', 'project', 'contact', 'officers', 'transactions', 'memorandum', 'governing', 'evidence', 'fields', 'entries', 'notes', 'expected_revision'];
    const extra = Object.keys(input).filter(k => !allowed.includes(k));
    if (extra.length) fail(`Unexpected field: ${extra.join(', ')}.`);
    const form = this.form(input.form);
    if (!form) fail('Choose a form from the catalog.');
    if (typeof input.entity !== 'string' || !this.entityOk(input.entity)) fail('Choose an existing organization.');
    const title = str(input.title, 200, 'Title').trim();
    if (!title) fail('Title is required.');
    const date = input.date === undefined || input.date === '' ? today() : String(input.date);
    if (!isDate(date)) fail('Enter a valid date.');
    const project = str(input.project, 120, 'Project');
    if (project && !this.b.program(project)) fail('Unknown project.');
    const contact = str(input.contact, 120, 'Contact');
    if (contact && !this.b.contact(contact)) fail('Unknown contact.');
    const officers = (input.officers || []).map(String);
    if (!Array.isArray(input.officers ?? [])) fail('Officers must be a list.');
    const known = new Set((this.org ? this.org.officers() : this.s.list('Officers')).map(o => String(o.id)));
    for (const o of officers) if (!known.has(o)) fail(`Unknown officer or representative: ${o}.`);
    const transactions = [...new Set((input.transactions || []).map(x => String(x).trim()).filter(Boolean))];
    for (const t of transactions) if (!this.transaction(t)) fail(`No journal entry, invoice or bill is numbered ${t}.`);
    // Memorandum amounts: analysis only, never posted.
    const memorandum = (input.memorandum || []).filter(m => m && (m.label || m.amount)).map(m => {
      const amount = Number(m.amount);
      if (!Number.isFinite(amount)) fail(`Memorandum amount "${m.label || ''}" is not a number.`);
      return { label: str(m.label, 200, 'Memorandum label').trim() || 'Amount', amount: Math.round(amount * 100) / 100, basis: str(m.basis, 500, 'Basis') };
    });
    const governing = str(input.governing, 1000, 'Governing articles and schedules');
    const evidence = (input.evidence || []).map(x => str(x, 500, 'Evidence').trim()).filter(Boolean);
    const fields = {};
    const want = form.fields || [];
    for (const [k, v] of Object.entries(input.fields || {})) {
      if (!want.includes(k)) fail(`"${k}" is not a field of ${input.form}.`);
      fields[k] = str(v, 10000, k);
    }
    const notes = str(input.notes, 100000, 'Notes');
    // The form's own fields, when its text is written in the vault: each blank line, tick-list and table by its key.
    const schema = this.formSchema(input.form);
    const okKeys = new Set(schema ? schema.parts.flatMap(p => p.items.filter(x => x.key).map(x => x.key)) : []);
    const entries = [];
    for (const [k, v] of Object.entries(input.entries || {})) {
      if (!okKeys.has(k)) fail(`"${k}" is not a line of form ${input.form}.`);
      const value = typeof v === 'string' ? v : JSON.stringify(v);
      if (value && value !== '[]' && value !== '""') entries.push({ key: k, value: str(value, 20000, k) });
    }

    const recordId = id || crypto.randomUUID(), history = this.history(recordId), last = history.at(-1);
    if (id && !last) fail('Record not found.');
    if (last && (input.expected_revision !== last.revision || input.form !== last.form)) fail('Revision conflict: this record changed since you opened it, or its form was changed. Reopen it and try again.');
    const metadata = {
      drma: 'enterprise-record', record_id: recordId, revision: history.length + 1, form: input.form, form_title: form.title,
      entity: input.entity, title, date, project, contact, officers, transactions, memorandum, governing, evidence, fields, entries,
      record_context: this.s.readSettings().demonstration ? 'demonstration' : 'live', posting: 'memorandum',
      created_at: new Date().toISOString(), previous_digest: last?.content_digest || 'none',
      tags: ['church-cms/enterprise', `church-cms/form/${input.form}`],
    };
    const content_digest = digest(writeNote(metadata, notes));
    const dir = this.directory(recordId);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, String(metadata.revision).padStart(8, '0') + '.md'), writeNote({ ...metadata, content_digest }, notes), { flag: 'wx' });
    return { ...metadata, content_digest, notes };
  }

  // Memorandum totals by organization and form. These never appear in the ledger or the financial statements.
  memorandumSummary() {
    const rows = {};
    for (const r of this.list()) for (const m of r.memorandum || []) {
      const k = `${r.entity}|${r.form}|${m.label}`;
      rows[k] = rows[k] || { entity: r.entity, form: r.form, label: m.label, amount: 0, records: 0 };
      rows[k].amount = Math.round((rows[k].amount + Number(m.amount)) * 100) / 100;
      rows[k].records++;
    }
    return Object.values(rows);
  }

  // ---------- documents filled in from the records ----------
  entityFacts(id) {
    const st = this.s.readSettings();
    const e = id === 'main' ? { name: st.name, legal_name: st.legal_name, kind: 'Church', ein: st.ein, state: st.state || '', address: st.address, city_state_zip: st.city_state_zip } : this.b.entity(id) || {};
    return { name: e.name || '', legal_name: e.legal_name || e.name || '', kind: e.kind || '', ein: e.ein || '', state: e.state || '', address: [e.address, e.city_state_zip].filter(Boolean).join(', ') };
  }
  officersOf(entity, only) {
    const all = this.org ? this.org.officers() : this.s.list('Officers');
    return all.filter(o => (only && only.length ? only.includes(String(o.id)) : (o.entity || 'main') === entity))
      .map(o => ({ id: o.id, name: o.name, title: o.title, body: o.body, entity: o.entity || 'main', term_start: o.term_start || '', term_end: o.term_end || '' }));
  }

  // A draft document for a record, filled in from the organization, officers, project, transactions and
  // memorandum amounts. The person edits it before saving; nothing is filed until they do.
  document(id) {
    const r = this.record(id);
    const form = this.form(r.form) || { title: r.form_title, fields: [] };
    const e = this.entityFacts(r.entity);
    const officers = this.officersOf(r.entity, r.officers);
    const p = r.project ? this.b.program(r.project) : null;
    const c = r.contact ? this.b.contact(r.contact) : null;
    const tx = (r.transactions || []).map(t => this.transaction(t)).filter(Boolean);
    const m = n => Number(n || 0).toFixed(2);
    const cell = v => String(v ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
    const out = [];
    const schema = this.formSchema(r.form);
    if (schema) return this.documentFromForm(r, schema, this.fillValues(r, e, p, c, tx));
    const template = this.formTemplate(r.form);
    if (template) {
      const fill = this.fillValues(r, e, p, c, tx);
      // The form's own text, word for word, with only its blank lines that the records answer filled in.
      const body = template.text.split('\n').map(line => { const m = line.match(/^([^:|#]{2,80}):\s*$/); return m && fill[m[1].trim()] ? `${m[1]}: ${fill[m[1].trim()]}` : line; }).join('\n').trim();
      return { title: `${r.form} ${r.title}`, body: body + '\n', folder: this.defaultFolder(r) };
    }
    out.push(`# ${r.form} — ${form.title}`, '');
    out.push(`**${r.title}**`, '');
    out.push('| | |', '|---|---|');
    out.push(`| Form | ${cell(r.form)} ${cell(form.title)} |`);
    out.push(`| Date | ${cell(r.date)} |`);
    out.push(`| Organization | ${cell(e.name)} |`);
    out.push(`| Legal name | ${cell(e.legal_name)} |`);
    if (e.kind) out.push(`| Kind | ${cell(e.kind)} |`);
    out.push(`| Entity identifier | ${cell(r.entity)}${e.ein ? ` · EIN ${cell(e.ein)}` : ''} |`);
    if (e.address) out.push(`| Address | ${cell(e.address)} |`);
    if (p) out.push(`| Project | ${cell(p.name)} |`);
    if (c) out.push(`| Counterparty | ${cell(c.name)} |`);
    out.push(`| Record | ${cell(r.record_id)}, revision ${r.revision} |`);
    out.push(`| Governing articles and schedules | ${cell(r.governing) || '—'} |`);
    out.push('');
    if (officers.length) {
      out.push('## Officers and authorized representatives', '', '| Name | Capacity | Body | Organization | Term |', '|---|---|---|---|---|');
      for (const o of officers) out.push(`| ${cell(o.name)} | ${cell(o.title)} | ${cell(o.body)} | ${cell(this.entityFacts(o.entity).name)} | ${cell([o.term_start, o.term_end].filter(Boolean).join(' to '))} |`);
      out.push('');
    }
    if (form.fields && form.fields.length) {
      out.push('## Particulars', '');
      for (const f of form.fields) out.push(`**${f}:** ${r.fields?.[f] || '________________'}`, '');
    }
    if (tx.length) {
      out.push('## Transactions on the books', '', '| Reference | Kind | Date | Description | Amount | Status |', '|---|---|---|---|---:|---|');
      for (const t of tx) out.push(`| ${cell(t.id)} | ${t.kind} | ${cell(t.date)} | ${cell(t.memo)} | ${m(t.amount)}${t.balance !== undefined ? ` (balance ${m(t.balance)})` : ''} | ${cell(t.status)} |`);
      out.push('');
    }
    if ((r.memorandum || []).length) {
      out.push('## Memorandum amounts', '', '| Item | Amount | Basis |', '|---|---:|---|');
      for (const x of r.memorandum) out.push(`| ${cell(x.label)} | ${m(x.amount)} | ${cell(x.basis)} |`);
      out.push('');
    }
    if ((r.evidence || []).length) {
      out.push('## Supporting evidence', '');
      for (const x of r.evidence) out.push(`- ${/\.md$/i.test(x) ? `[[${x.replace(/\.md$/i, '')}]]` : x}`);
      out.push('');
    }
    if (String(r.notes || '').trim()) out.push('## Notes', '', String(r.notes).trim(), '');
    out.push('## Signatures', '');
    for (const o of officers.length ? officers : [{ name: '', title: '' }]) out.push(`______________________________  Date: __________`, `${o.name || 'Name'}${o.title ? `, ${o.title}` : ''}`, '');
    return { title: `${r.form} ${r.title}`, body: out.join('\n') + '\n', folder: this.defaultFolder(r) };
  }

  // The form's own note, word for word, with the record's entries written into its blank lines, ticks and tables.
  // Blank lines the record leaves empty but the books answer (organization, record, preparation date) are filled too.
  documentFromForm(r, schema, fill) {
    const got = Object.fromEntries((r.entries || []).map(x => [x.key, x.value]));
    const json = v => { try { return JSON.parse(v); } catch { return v; } };
    const text = fs.readFileSync(path.join(this.s.vault, ...schema.path.split('/')), 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '');
    const items = schema.parts.flatMap(p => p.items.filter(x => x.key));
    let n = 0; const out = []; const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]; const it = items[n];
      if (it && it.type === 'field' && line.match(/^([^|#*][^:]{0,160}):\s*$/)) { const v = got[it.key] || fill[it.label] || ''; out.push(v ? `${it.label}: ${v}` : line); n++; continue; }
      if (it && it.type === 'checks' && /^- \[ \]\s+/.test(line)) { const on = new Set([].concat(json(got[it.key] || '[]'))); while (i < lines.length && /^- \[ \]\s+/.test(lines[i])) { const o = lines[i].replace(/^- \[ \]\s+/, '').trim(); out.push(`- [${on.has(o) ? 'x' : ' '}] ${o}`); i++; } i--; n++; continue; }
      if (it && it.type === 'table' && /^\|/.test(line) && /^\|[\s|:-]+\|\s*$/.test(lines[i + 1] || '')) {
        out.push(line, lines[i + 1]); i += 2; const blank = []; while (i < lines.length && /^\|/.test(lines[i])) blank.push(lines[i++]); i--;
        const rows = [].concat(json(got[it.key] || '[]')).filter(rw => Array.isArray(rw) && rw.some(c => String(c || '').trim()));
        for (const rw of rows) out.push('| ' + it.columns.map((_, ci) => String(rw[ci] || '').replace(/\|/g, '\\|')).join(' | ') + ' |');
        if (!rows.length) out.push(...blank);
        n++; continue;
      }
      out.push(line);
    }
    return { title: `${r.form} ${r.title}`, body: out.join('\n').trim() + '\n', folder: this.defaultFolder(r) };
  }

  // The printable part of a form's own text, from its note in Volume III (document_id V03-FRM-<form>).
  formTemplate(formId) {
    let dir; try { dir = this.kit && this.kit.folderPath(this.volumeFolder('III')); } catch { return null; }
    if (!dir || !fs.existsSync(dir)) return null;
    const want = `V03-FRM-${formId}`;
    const find = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { const x = find(f); if (x) return x; } else if (e.name.endsWith('.md')) { const n = this.s.readFile(f); if (String(n.document_id || '') === want || e.name.startsWith(want + ' ') || e.name === want + '.md') return { n, f }; } } return null; };
    const hit = find(dir);
    if (!hit) return null;
    const lines = String(hit.n._body || '').split('\n');
    const start = lines.findIndex(l => /^\d+\. Standardized printable form/.test(l));
    if (start < 0) return null;
    return { text: lines.slice(start + 1).join('\n'), path: this.s.vaultRel ? this.s.vaultRel(hit.f) : this.s.rel(hit.f), document_id: want, version: hit.n.version || '' };
  }
  // Values for the form's blank lines that the records answer for certain. Everything else is left for the preparer.
  fillValues(r, e, p, c, tx) {
    const v = {};
    const org = e.legal_name ? `${e.legal_name} (${r.entity})` : r.entity;
    v['Participating Entity Reference'] = org;
    v['Associated Organization'] = e.legal_name;
    v['Enterprise Reference'] = r.record_id;
    v['Record Revision'] = v['Controlling Revision'] = String(r.revision);
    v['Actual Preparation Date'] = v['Preparation Date'] = v['Actual Record Preparation Date'] = today();
    if (p) v['Research Project Reference'] = v['Associated Project Reference'] = v['Associated Research Project'] = v['Associated Project'] = p.name;
    if (tx.length) { v['Originating Transaction Identifier'] = tx.map(t => t.id).join(', '); v['Actual Transaction Date'] = tx[0].date; }
    if (c) v['Service Provider'] = c.name;
    if ((r.evidence || []).length) v['Supporting Evidence'] = r.evidence.join('; ');
    for (const k of Object.keys(v)) if (!v[k]) delete v[k];
    return v;
  }

  // Where documents and the six volumes live: the Corporate Kit of the organization chosen in Settings
  // (instruments_entity), in the folder named there (instruments_folder).
  instrumentsRoot() {
    if (!this.kit) fail('Corporate Kit is not available.');
    const st = this.s.readSettings();
    const base = String(st.instruments_folder || 'Master Instrument').trim();
    if (!this.s.layout) return base;
    const want = st.instruments_entity || 'main';
    const root = this.kit.roots().find(r => (r.id || 'main') === want) || this.kit.roots()[0];
    return `${root.label}/${base}`;
  }
  volumeFolder(n) { const v = VOLUMES.find(x => x.number === n); return v ? `${this.instrumentsRoot()}/${v.folder}` : this.instrumentsRoot(); }
  defaultFolder(r) { const f = this.form(r.form); return this.volumeFolder(f?.volume || 'III'); }

  // Create the six volume folders when the person asks. Existing folders and notes are left as they are.
  setupVolumes() {
    const made = [];
    for (const v of VOLUMES) {
      const dir = this.kit.folderPath(this.volumeFolder(v.number));
      if (!fs.existsSync(dir)) { fs.mkdirSync(dir, { recursive: true }); made.push(v.folder); }
    }
    return { root: this.instrumentsRoot(), made };
  }
  // What each volume holds: notes with their document ID, version, status and whether they were adopted.
  volumeContents() {
    return VOLUMES.map(v => {
      const folder = this.volumeFolder(v.number);
      let dir; try { dir = this.kit.folderPath(folder); } catch { dir = null; }
      const docs = [];
      const walk = d => { if (!d || !fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('.')) continue; const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (e.name.endsWith('.md') && !e.name.endsWith('.meta.md')) { const n = this.s.readFile(f); docs.push({ path: this.s.rel(f), title: n.title || e.name.replace(/\.md$/, ''), document_id: n.document_id || '', version: n.version || '', status: n.status || '', completeness: n.completeness || '', adopted: n.adopted === true }); } } };
      walk(dir);
      return { ...v, path: folder, exists: !!dir && fs.existsSync(dir), documents: docs.sort((a, b) => String(a.document_id || a.title).localeCompare(String(b.document_id || b.title), undefined, { numeric: true })) };
    });
  }

  // Save an edited document into the Corporate Kit. It never writes over an existing note.
  fileDocument(id, { title, body, folder }) {
    const r = this.record(id);
    const t = str(title, 200, 'Title').trim() || `${r.form} ${r.title}`;
    const text = str(body, 200000, 'Document');
    if (!text.trim()) fail('The document is empty.');
    const dir = this.kit.folderPath(folder || this.defaultFolder(r));
    fs.mkdirSync(dir, { recursive: true });
    const name = this.kit.uniqueName(dir, `${fileSafe(t)}.md`);
    const data = { drma: 'enterprise-document', title: t, form: r.form, record_id: r.record_id, revision: r.revision, entity: r.entity, date: r.date, adopted: false, tags: ['church-cms/kit', 'church-cms/enterprise'] };
    fs.writeFileSync(path.join(dir, name), writeNote(data, text), { flag: 'wx' });
    return { path: this.s.rel(path.join(dir, name)) };
  }
}

function registerEnterpriseRoutes(route, enterprise) {
  route('GET', '/api/enterprise/forms', () => enterprise.catalog());
  route('GET', '/api/enterprise/forms/:id/schema', (_, p) => enterprise.formSchema(decodeURIComponent(p.id)));
  route('GET', '/api/enterprise/volumes', () => enterprise.volumeContents());
  route('POST', '/api/enterprise/volumes/setup', () => enterprise.setupVolumes());
  route('GET', '/api/enterprise/memorandum', () => enterprise.memorandumSummary());
  route('GET', '/api/enterprise/records', () => enterprise.list());
  route('POST', '/api/enterprise/records', b => enterprise.save(b));
  route('GET', '/api/enterprise/records/:id', (_, p) => enterprise.history(p.id));
  route('POST', '/api/enterprise/records/:id', (b, p) => enterprise.save(b, p.id));
  route('GET', '/api/enterprise/records/:id/document', (_, p) => enterprise.document(p.id));
  route('POST', '/api/enterprise/records/:id/document', (b, p) => enterprise.fileDocument(p.id, b));
}

module.exports = { Enterprise, registerEnterpriseRoutes, FORMS, VOLUMES };
