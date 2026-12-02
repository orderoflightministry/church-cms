#!/usr/bin/env node
// DRMA: a local web app whose data lives as Markdown notes in an Obsidian vault.
// The vault folder keeps its original default name, "Church CMS", so existing vaults keep working; it can be changed in Settings.
// Run `node server.js` and open http://localhost:4580
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Store, fileSafe } = require('./lib/store');
const { Books, BookError, TYPES, today } = require('./lib/books');
const { Kit, TEMPLATES, csvCell } = require('./lib/kit');
const { createZip, readZip } = require('./lib/zip');
const { Org } = require('./lib/org');
const { Legal } = require('./lib/legal');
const { Citator } = require('./lib/citator');
const { Enterprise, registerEnterpriseRoutes } = require('./lib/enterprise');

const CONFIG_FILE = path.join(__dirname, 'config.json');
const loadConfig = () => {
  const c = fs.existsSync(CONFIG_FILE) ? JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) : {};
  return { vault: process.env.VAULT || c.vault || path.join(__dirname, 'Demo Vault'), appFolder: c.appFolder || 'Church CMS', port: Number(process.env.PORT || c.port || 4580),
    courtlistener_token: process.env.COURTLISTENER_TOKEN || c.courtlistener_token || '' };
};
// config.json sits next to server.js, outside the vault, so secrets such as the CourtListener token never enter the vault.
const writeConfig = changes => {
  const c = fs.existsSync(CONFIG_FILE) ? JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) : {};
  fs.writeFileSync(CONFIG_FILE, JSON.stringify({ ...c, ...changes }, null, 2));
};
let config = loadConfig();
const store = new Store(config.vault, config.appFolder);
const books = new Books(store);
const kit = new Kit(store);
const org = new Org(store, books);
const legal = new Legal(store, books);
const citator = new Citator(store, () => config.courtlistener_token);

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.pdf': 'application/pdf', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8', '.json': 'application/json', '.zip': 'application/zip',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };

// ---------- CSV ----------
function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = String(text).replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const clean = rows.filter(r => r.some(c => c.trim()));
  if (!clean.length) return [];
  const head = clean[0].map(h => h.trim().toLowerCase().replace(/\s+/g, '_'));
  return clean.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}
const toCSV = (cols, rows) => [cols.join(','), ...rows.map(r => cols.map(c => csvCell(r[c])).join(','))].join('\n');

const EXPORTS = {
  accounts: () => toCSV(['code', 'name', 'type', 'group', 'role', 'active', 'description'], books.accounts()),
  funds: () => toCSV(['id', 'name', 'restriction', 'active', 'description'], books.funds()),
  contacts: () => toCSV(['id', 'name', 'kind', 'membership_status', 'household', 'email', 'phone', 'address', 'member_since', 'baptism_date', 'birthday', 'envelope', 'roles', 'programs', 'notes'], books.contacts().map(c => ({ ...c, programs: (c.programs || []).join('; ') }))),
  programs: () => toCSV(['id', 'name', 'kind', 'status', 'entity', 'budget', 'start', 'end', 'description'], books.programs()),
  entities: () => toCSV(['id', 'name', 'legal_name', 'kind', 'ein', 'state', 'incorporated', 'parent', 'address', 'city_state_zip'], books.entities()),
  gifts: () => toCSV(['batch', 'date', 'donor', 'envelope', 'fund', 'program', 'amount', 'method', 'check_no', 'deductible', 'memo'], org.gifts().map(x => ({ ...x, donor: books.contact(x.donor)?.name || '', envelope: books.contact(x.donor)?.envelope || '', fund: books.fund(x.fund)?.name || x.fund, program: books.program(x.program)?.name || '' }))),
  officers: () => toCSV(['entity', 'body', 'title', 'display', 'term_start', 'term_end', 'current', 'resolution'], org.officers().map(o => ({ ...o, entity: books.entityProfile(o.entity).name }))),
  inventory: () => toCSV(['location', 'name', 'category', 'quantity', 'unit', 'unit_cost', 'value', 'reorder_level', 'low', 'sku'], org.items()),
  journal: () => toCSV(['entry', 'date', 'memo', 'reference', 'status', 'source', 'account', 'account_name', 'fund', 'entity', 'program', 'category', 'line_memo', 'debit', 'credit'],
    books.journal().flatMap(j => j.lines.map(l => ({ entry: j.id, date: j.date, memo: j.memo, reference: j.reference, status: j.status, source: j.source,
      account: l.account, account_name: books.account(l.account)?.name || '', fund: l.fund, entity: l.entity, program: l.program, category: l.category, line_memo: l.memo, debit: l.debit || '', credit: l.credit || '' })))),
  invoices: () => toCSV(['id', 'contact', 'date', 'due_date', 'status', 'total', 'paid', 'balance', 'reference'], books.invoices().map(i => ({ ...i, contact: books.contact(i.contact)?.name || i.contact }))),
  bills: () => toCSV(['id', 'contact', 'date', 'due_date', 'status', 'total', 'paid', 'balance', 'reference'], books.bills().map(i => ({ ...i, contact: books.contact(i.contact)?.name || i.contact }))),
  matters: () => toCSV(['id', 'title', 'kind', 'status', 'court', 'case_number', 'client', 'responsible', 'rate', 'opened', 'closed'], legal.matters().map(m => ({ ...m, client: books.contact(m.client)?.name || '' }))),
  time: () => toCSV(['id', 'matter', 'date', 'kind', 'timekeeper', 'description', 'hours', 'rate', 'amount', 'billable', 'status', 'invoice'], legal.timeEntries()),
  trust: () => toCSV(['id', 'matter', 'date', 'kind', 'amount', 'payee', 'invoice', 'memo', 'status', 'journal'], legal.trustTransactions().map(x => ({ ...x, payee: books.contact(x.payee)?.name || '' }))),
  calendar: () => toCSV(['id', 'date', 'time', 'end_time', 'kind', 'title', 'matter', 'location', 'done', 'notes'], legal.events()),
};

function importCSV(kind, text) {
  const rows = parseCSV(text);
  if (!rows.length) throw new BookError('The file has no rows.');
  const errors = []; let ok = 0;
  const each = (fn) => rows.forEach((r, i) => { try { fn(r); ok++; } catch (e) { errors.push(`Row ${i + 2}: ${e.message}`); } });
  if (kind === 'accounts') each(r => {
    const ex = books.account(r.code);
    books.saveAccount({ code: r.code, name: r.name, type: (r.type || '').toLowerCase(), group: r.group, role: r.role, description: r.description, active: !/^(false|no|0)$/i.test(r.active || '') }, ex ? ex.id : null);
  });
  else if (kind === 'funds') each(r => {
    const ex = books.funds().find(f => f.id === r.id || f.name.toLowerCase() === (r.name || '').toLowerCase());
    books.saveFund({ name: r.name, restriction: (r.restriction || '').toLowerCase(), description: r.description, active: !/^(false|no|0)$/i.test(r.active || '') }, ex?.id);
  });
  else if (kind === 'contacts') each(r => {
    const ex = books.contacts().find(c => c.name.toLowerCase() === (r.name || '').toLowerCase());
    const progs = books.programs();
    const programs = r.programs ? r.programs.split(/[;,]/).map(x => x.trim()).filter(Boolean).map(x => progs.find(p => p.id === x || p.name.toLowerCase() === x.toLowerCase())?.id).filter(Boolean) : undefined;
    books.saveContact({ ...r, kind: (r.kind || 'member').toLowerCase(), programs }, ex?.id);
  });
  else if (kind === 'programs') each(r => {
    const ex = books.programs().find(p => p.name.toLowerCase() === (r.name || '').toLowerCase());
    books.saveProgram({ ...ex, ...Object.fromEntries(Object.entries(r).filter(([, v]) => v !== '')), kind: (r.kind || ex?.kind || 'ministry').toLowerCase() }, ex?.id);
  });
  else if (kind === 'gifts') {
    // Gifts from another church system: grouped into one posted batch per batch column (or per date).
    const bank = books.accounts().find(a => a.role === 'bank' && a.active);
    const findDonor = r => {
      if (!r.donor && !r.envelope) return '';
      const c = books.contacts().find(c => (r.envelope && String(c.envelope) === r.envelope) || (r.donor && c.name.toLowerCase() === r.donor.toLowerCase()));
      return c ? c.id : books.saveContact({ name: r.donor, kind: 'donor', envelope: r.envelope || '' }).id;
    };
    const fundId = v => !v ? '' : (books.funds().find(f => f.id === v || f.name.toLowerCase() === v.toLowerCase())?.id || v);
    const progId = v => !v ? '' : (books.programs().find(p => p.id === v || p.name.toLowerCase() === v.toLowerCase())?.id || v);
    const groups = new Map();
    rows.forEach((r, i) => { const k = `${r.batch || ''}|${r.date}|${r.deposit_account || ''}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push({ ...r, _row: i + 2 }); });
    for (const [, g] of groups) {
      try {
        const b = org.saveBatch({ date: g[0].date, deposit_account: g[0].deposit_account || bank?.id, memo: g[0].batch ? `Imported ${g[0].batch}` : 'Imported',
          gifts: g.map(r => ({ donor: findDonor(r), fund: fundId(r.fund), program: progId(r.program), amount: r.amount, method: r.method, check_no: r.check_no, memo: r.memo, deductible: !/^(false|no|0)$/i.test(r.deductible || '') })) });
        org.postBatch(b.id); ok += g.length;
      } catch (e) { errors.push(`Rows from ${g[0]._row}: ${e.message}`); }
    }
  }
  else if (kind === 'journal') {
    const funds = books.funds();
    const fundId = v => !v ? '' : (funds.find(f => f.id === v || f.name.toLowerCase() === v.toLowerCase())?.id || v);
    const groups = new Map();
    rows.forEach((r, i) => { const k = r.entry || r.reference || `${r.date}|${r.memo}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push({ ...r, _row: i + 2 }); });
    for (const [k, g] of groups) {
      try {
        books.saveEntry({ date: g[0].date, memo: g[0].memo, reference: g[0].reference || '', lines: g.map(r => ({ account: r.account, fund: fundId(r.fund), category: r.category, memo: r.line_memo, debit: r.debit, credit: r.credit })) });
        ok++;
      } catch (e) { errors.push(`Entry "${k}" (row ${g[0]._row}): ${e.message}`); }
    }
  } else throw new BookError('Unknown import type.');
  return { imported: ok, errors };
}

// ---------- state ----------
function state() {
  const settings = store.readSettings();
  const logoDir = store.p('Assets', 'Logos');
  fs.mkdirSync(logoDir, { recursive: true });
  return {
    settings, config: { vault: store.vault, appFolder: store.appFolder },
    accounts: books.accounts(), funds: books.funds(), contacts: books.contacts(), types: TYPES,
    entities: books.entities(), programs: books.programs(),
    logos: fs.readdirSync(logoDir).filter(f => /\.(png|jpe?g|gif|svg|webp)$/i.test(f)),
    kitFolders: kit.folders(), templates: Object.fromEntries(Object.entries(TEMPLATES).map(([k, t]) => [k, { title: t.title, folder: t.folder }])),
    today: today(), courtlistener: !!config.courtlistener_token,
    matters: legal.matters().map(m => ({ id: m.id, title: m.title, status: m.status, client: m.client, entity: m.entity, rate: m.rate, kind: m.kind })),
  };
}
const strip = o => Array.isArray(o) ? o.map(strip) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, strip(v)])) : o;

function backupZip() {
  const files = store.walk(store.root).filter(f => !store.rel(f).startsWith('Backups/'))
    .map(f => ({ name: `${store.appFolder}/${store.rel(f)}`, data: fs.readFileSync(f), mtime: fs.statSync(f).mtime }));
  return createZip(files);
}

// ---------- routing ----------
const routes = [];
const route = (method, pattern, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn });

registerEnterpriseRoutes(route, new Enterprise(store, books));
route('GET', '/api/state', () => state());
route('POST', '/api/settings', (b) => {
  const s = store.readSettings();
  const allowed = ['name', 'legal_name', 'ein', 'address', 'city_state_zip', 'phone', 'email', 'website', 'logo', 'accent_color', 'currency_symbol', 'fiscal_year_start',
    'invoice_prefix', 'bill_prefix', 'journal_prefix', 'next_invoice_number', 'next_bill_number', 'next_journal_number', 'default_terms_days', 'invoice_footer',
    'require_fund_balance', 'categories', 'document_categories', 'payment_instructions',
    'batch_prefix', 'next_batch_number', 'statement_text', 'membership_statuses', 'officer_bodies', 'inventory_locations',
    'matter_prefix', 'next_matter_number', 'time_prefix', 'next_time_number', 'trust_prefix', 'next_trust_number', 'event_prefix', 'next_event_number',
    'default_hourly_rate', 'fee_account', 'expense_account', 'trust_bank_account', 'trust_liability_account', 'citator_folder', 'citator_fetch_limit',
    'matter_kinds', 'party_roles', 'event_kinds', 'positive_law_titles'];
  for (const k of allowed) if (b[k] !== undefined) s[k] = b[k];
  for (const k of ['next_invoice_number', 'next_bill_number', 'next_journal_number', 'next_batch_number', 'default_terms_days']) s[k] = Math.max(0, parseInt(s[k], 10) || 0) || 1;
  for (const k of ['next_matter_number', 'next_time_number', 'next_trust_number', 'next_event_number']) if (s[k] !== undefined) s[k] = Math.max(0, parseInt(s[k], 10) || 0) || 1;
  if (s.default_hourly_rate !== undefined) s.default_hourly_rate = Math.max(0, Number(s.default_hourly_rate) || 0);
  if (s.citator_fetch_limit !== undefined) s.citator_fetch_limit = Math.min(50, Math.max(1, parseInt(s.citator_fetch_limit, 10) || 10));
  store.writeSettings(s);
  return state();
});
route('POST', '/api/config', (b) => {
  const vault = String(b.vault || '').trim();
  if (!vault) throw new BookError('Enter the vault folder path.');
  const full = path.resolve(vault.replace(/^~(?=$|[\\/])/, require('os').homedir()));
  if (!fs.existsSync(full)) throw new BookError('That folder does not exist. Create the vault in Obsidian first, or check the path.');
  const appFolder = fileSafe(b.appFolder || 'Church CMS');
  store.setRoot(full, appFolder);
  writeConfig({ vault: full, appFolder });
  config = loadConfig();
  return state();
});

route('POST', '/api/logos', (b) => {
  const name = fileSafe(b.filename || 'logo.png');
  if (!/\.(png|jpe?g|gif|svg|webp)$/i.test(name)) throw new BookError('Logos must be PNG, JPG, GIF, SVG or WEBP images.');
  const dir = store.p('Assets', 'Logos');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), Buffer.from(b.data, 'base64'));
  const s = store.readSettings();
  if (!s.logo || b.makePrimary) { s.logo = name; store.writeSettings(s); }
  return state();
});
route('DELETE', '/api/logos/:name', (b, p) => {
  const name = decodeURIComponent(p.name);
  fs.rmSync(store.safe(`Assets/Logos/${path.basename(name)}`), { force: true });
  const s = store.readSettings();
  if (s.logo === name) { s.logo = ''; store.writeSettings(s); }
  return state();
});

route('DELETE', '/api/contacts/:id', (b, p) => {
  const id = decodeURIComponent(p.id);
  if (org.contactUsed(id)) throw new BookError('This person has gifts, pledges or offices on record.');
  if (legal.contactUsed(id)) throw new BookError('This person is a client, party or trust payee on a matter.');
  books.deleteContact(id); return state();
});
route('POST', '/api/entities', (b) => {
  const isNew = !b.originalId;
  const e = books.saveEntity(b, b.originalId);
  // A new sub-corporation gets its own corporate kit folders.
  if (isNew) for (const f of ['Articles of Incorporation', 'Bylaws', 'Board Minutes', 'Resolutions', 'State Filings', 'IRS and Tax']) fs.mkdirSync(store.p('Corporate Kit', 'Sub-Corporations', fileSafe(e.name), f), { recursive: true });
  return state();
});
route('DELETE', '/api/entities/:id', (b, p) => {
  const id = decodeURIComponent(p.id);
  if (legal.matters().some(m => m.entity === id)) throw new BookError('This entity has matters. Move or close them first.');
  books.deleteEntity(id); return state();
});
route('POST', '/api/programs', (b) => { books.saveProgram(b, b.originalId); return state(); });
route('DELETE', '/api/programs/:id', (b, p) => { books.deleteProgram(decodeURIComponent(p.id)); return state(); });

route('GET', '/api/giving', () => org.batches());
route('POST', '/api/giving', (b) => org.saveBatch(b, b.originalId));
route('POST', '/api/giving/:id/post', (b, p) => org.postBatch(decodeURIComponent(p.id)));
route('POST', '/api/giving/:id/void', (b, p) => org.voidBatch(decodeURIComponent(p.id)));
route('DELETE', '/api/giving/:id', (b, p) => { org.deleteBatch(decodeURIComponent(p.id)); return { ok: true }; });
route('GET', '/api/gifts', (b, p, q) => org.gifts({ from: q.get('from') || undefined, to: q.get('to') || undefined, donor: q.get('donor') || undefined }));
route('GET', '/api/statements', (b, p, q) => {
  const year = q.get('year') || today().slice(0, 4);
  const ids = q.get('donor') ? [q.get('donor')] : org.donorsForYear(year);
  return { year, settings: store.readSettings(), statements: ids.map(id => org.statement(id, year)) };
});
route('GET', '/api/pledges', () => org.pledges());
route('POST', '/api/pledges', (b) => org.savePledge(b, b.originalId));
route('DELETE', '/api/pledges/:id', (b, p) => { org.deletePledge(decodeURIComponent(p.id)); return { ok: true }; });
route('GET', '/api/officers', () => org.officers());
route('POST', '/api/officers', (b) => org.saveOfficer(b, b.originalId));
route('DELETE', '/api/officers/:id', (b, p) => { org.deleteOfficer(decodeURIComponent(p.id)); return { ok: true }; });
route('POST', '/api/officers/roster', (b) => ({ path: org.rosterToKit(b.entity) }));
route('GET', '/api/inventory', () => org.items());
route('POST', '/api/inventory', (b) => org.saveItem(b, b.originalId));
route('POST', '/api/inventory/:id/move', (b, p) => org.moveItem(decodeURIComponent(p.id), b));
route('DELETE', '/api/inventory/:id', (b, p) => { org.deleteItem(decodeURIComponent(p.id)); return { ok: true }; });

for (const [plural, save, del] of [['accounts', 'saveAccount', 'deleteAccount'], ['funds', 'saveFund', 'deleteFund'], ['contacts', 'saveContact', 'deleteContact']]) {
  route('POST', `/api/${plural}`, (b) => { books[save](b, b.originalId); return state(); });
  route('DELETE', `/api/${plural}/:id`, (b, p) => { books[del](decodeURIComponent(p.id)); return state(); });
}

// ---------- case management ----------
route('GET', '/api/matters', () => legal.matters());
route('GET', '/api/matters/:id', (b, p) => legal.matterDetail(decodeURIComponent(p.id)));
route('POST', '/api/matters', (b) => legal.saveMatter(b, b.originalId));
route('DELETE', '/api/matters/:id', (b, p) => { legal.deleteMatter(decodeURIComponent(p.id)); return { ok: true }; });
route('POST', '/api/matters/:id/docket', (b, p) => legal.addDocket(decodeURIComponent(p.id), b));
route('DELETE', '/api/matters/:id/docket/:entry', (b, p) => legal.deleteDocket(decodeURIComponent(p.id), decodeURIComponent(p.entry)));
route('POST', '/api/matters/:id/bill', (b, p) => legal.billMatter(decodeURIComponent(p.id), b));
route('GET', '/api/time', (b, p, q) => legal.timeEntries({ matter: q.get('matter') || undefined, from: q.get('from') || undefined, to: q.get('to') || undefined, status: q.get('status') || undefined }));
route('POST', '/api/time', (b) => legal.saveTime(b, b.originalId));
route('DELETE', '/api/time/:id', (b, p) => { legal.deleteTime(decodeURIComponent(p.id)); return { ok: true }; });
route('GET', '/api/trust', (b, p, q) => legal.trustTransactions({ matter: q.get('matter') || undefined }));
route('POST', '/api/trust', (b) => legal.recordTrust(b));
route('POST', '/api/trust/:id/void', (b, p) => legal.voidTrust(decodeURIComponent(p.id)));
route('GET', '/api/trust-report', (b, p, q) => legal.trustReport({ to: q.get('to') || undefined, statement: q.get('statement') ?? undefined }));
route('GET', '/api/calendar', (b, p, q) => legal.events({ matter: q.get('matter') || undefined, from: q.get('from') || undefined, to: q.get('to') || undefined }));
route('POST', '/api/calendar', (b) => legal.saveEvent(b, b.originalId));
route('DELETE', '/api/calendar/:id', (b, p) => { legal.deleteEvent(decodeURIComponent(p.id)); return { ok: true }; });
route('POST', '/api/config/courtlistener', (b) => {
  const token = String(b.token || '').trim();
  if (token && !/^[A-Za-z0-9]{20,64}$/.test(token)) throw new BookError('That does not look like a CourtListener token (letters and numbers only).');
  writeConfig({ courtlistener_token: token });
  config = loadConfig();
  return state();
});
route('POST', '/api/citator/lookup', async (b) => citator.lookup(b.note ? citator.readVaultNote(b.note) : b.text, { offset: b.offset }));
route('POST', '/api/citator/analyze', async (b) => citator.analyze(b));
route('POST', '/api/citator/statutes', (b) => citator.statutes(b.note ? citator.readVaultNote(b.note) : b.text));
route('POST', '/api/citator/record', (b) => citator.saveRecord(b));
route('POST', '/api/citator/statute-record', (b) => citator.saveStatuteRecord(b));
route('GET', '/api/citator/records', () => citator.records());

route('GET', '/api/journal', () => books.journal());
route('POST', '/api/journal', (b) => books.saveEntry(b, b.originalId));
route('POST', '/api/journal/:id/void', (b, p) => books.voidEntry(decodeURIComponent(p.id)));

for (const kind of ['invoice', 'bill']) {
  const base = `/api/${kind}s`;
  route('GET', base, () => books.docs(kind));
  route('POST', base, (b) => books.saveDoc(kind, b, b.originalId));
  route('POST', `${base}/:id/post`, (b, p) => books.postDoc(kind, decodeURIComponent(p.id)));
  route('POST', `${base}/:id/pay`, (b, p) => books.payDoc(kind, decodeURIComponent(p.id), b));
  route('POST', `${base}/:id/void`, (b, p) => books.voidDoc(kind, decodeURIComponent(p.id)));
  route('POST', `${base}/:id/payments/:journal/void`, (b, p) => books.voidPayment(kind, decodeURIComponent(p.id), decodeURIComponent(p.journal)));
  route('DELETE', `${base}/:id`, (b, p) => { books.deleteDoc(kind, decodeURIComponent(p.id)); return { ok: true }; });
}

route('GET', '/api/reports/:type', (b, p, q) => {
  const o = { from: q.get('from') || undefined, to: q.get('to') || undefined, fund: q.get('fund') || undefined, account: q.get('account') || undefined,
    entity: q.get('entity') || undefined, program: q.get('program') || undefined };
  switch (p.type) {
    case 'trial-balance': return books.trialBalance(o);
    case 'balance-sheet': return books.balanceSheet(o);
    case 'activities': return books.activities(o);
    case 'funds': return books.fundBalances(o);
    case 'ledger': return books.ledger(o);
    case 'programs': return books.programReport(o);
    case 'giving': return org.givingReport(o);
    case 'ar-aging': return books.aging('invoice', o);
    case 'ap-aging': return books.aging('bill', o);
    case 'dashboard': {
      const to = today();
      const yr = to.slice(0, 4) + '-' + (store.readSettings().fiscal_year_start || '01-01');
      const from = yr <= to ? yr : `${Number(to.slice(0, 4)) - 1}-${yr.slice(5)}`;
      const people = books.contacts();
      return { from, to, activities: books.activities({ from, to }), giving: org.givingReport({ from, to }),
        members: people.filter(c => /^member$/i.test(c.membership_status || '')).length, people: people.filter(c => ['member', 'donor'].includes(c.kind)).length,
        programs: books.programReport({ from, to }).filter(p => p.status === 'active'), lowStock: org.items().filter(i => i.low).map(i => ({ id: i.id, name: i.name, location: i.location, quantity: i.quantity, unit: i.unit })), funds: books.fundBalances({ to }), cash: books.accounts().filter(a => a.role === 'bank').map(a => ({ code: a.code, name: a.name, balance: (books.balances({ to }).get(a.id) || 0) / 100 })),
        ar: books.aging('invoice', { to }), ap: books.aging('bill', { to }), recent: books.journal().slice(-8).reverse(), legal: legal.upcoming(14) };
    }
  }
  throw new BookError('Unknown report.');
});
route('POST', '/api/reports/save', (b) => {
  const name = `${fileSafe(b.title || 'Report')} ${today()}.md`;
  const full = path.join(store.p('Reports'), name);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, `---\ntitle: ${JSON.stringify(b.title || 'Report')}\ndate: ${today()}\ntags:\n  - church-cms/report\n---\n${b.markdown || ''}\n`);
  return { path: store.rel(full) };
});

route('GET', '/api/kit', () => ({ folders: kit.folders(), documents: kit.documents() }));
route('POST', '/api/kit/folders', (b) => { kit.addFolder(b.name, b.parent); return { folders: kit.folders() }; });
route('POST', '/api/kit/folders/rename', (b) => { kit.renameFolder(b.folder, b.name); return { folders: kit.folders() }; });
route('POST', '/api/kit/folders/delete', (b) => { kit.deleteFolder(b.folder); return { folders: kit.folders() }; });
route('POST', '/api/kit/upload', (b) => ({ path: kit.upload(b.folder, b.filename, Buffer.from(b.data, 'base64'), b.meta || {}) }));
route('POST', '/api/kit/meta', (b) => ({ path: kit.updateMeta(b.path, b) }));
route('POST', '/api/kit/delete', (b) => { kit.remove(b.path); return { ok: true }; });
route('POST', '/api/kit/template', (b) => ({ path: kit.fromTemplate(b.folder, b.template, b.fields || {}, store.readSettings()) }));
route('POST', '/api/kit/import', (b) => ({ imported: kit.importZip(Buffer.from(b.data, 'base64'), b.folder) }));

route('POST', '/api/import/:kind', (b, p) => importCSV(p.kind, b.text));
route('POST', '/api/restore', (b) => {
  const entries = readZip(Buffer.from(b.data, 'base64'));
  const prefix = entries.every(e => e.name.startsWith(store.appFolder + '/')) ? store.appFolder + '/' : '';
  fs.mkdirSync(store.p('Backups'), { recursive: true });
  fs.writeFileSync(store.p('Backups', `before-restore-${Date.now()}.zip`), backupZip());
  let n = 0;
  for (const e of entries) {
    const rel = e.name.slice(prefix.length);
    if (!rel || rel.split('/').some(s => s === '..')) continue;
    const full = store.safe(rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, e.data); n++;
  }
  return { restored: n };
});

function send(res, code, body, type = 'application/json', extra = {}) {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = decodeURIComponent(url.pathname);
  try {
    // Downloads
    const exp = pathname.match(/^\/export\/(\w+)\.csv$/);
    if (exp && EXPORTS[exp[1]]) return send(res, 200, '﻿' + EXPORTS[exp[1]](), 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="${exp[1]}-${today()}.csv"` });
    if (pathname === '/export/calendar.ics') return send(res, 200, legal.ics(), 'text/calendar; charset=utf-8', { 'Content-Disposition': `attachment; filename="calendar-${today()}.ics"` });
    if (pathname === '/export/backup.zip') return send(res, 200, backupZip(), 'application/zip', { 'Content-Disposition': `attachment; filename="drma-backup-${today()}.zip"` });
    if (pathname === '/export/kit.zip') {
      const folder = url.searchParams.get('folder') || '';
      return send(res, 200, kit.exportZip(folder), 'application/zip', { 'Content-Disposition': `attachment; filename="${encodeURIComponent((folder || 'Corporate Kit').replace(/\//g, ' - '))}-${today()}.zip"` });
    }
    if (pathname.startsWith('/vault/')) {
      const full = store.safe(pathname.slice(7));
      if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return send(res, 404, { error: 'Not found' });
      const dl = url.searchParams.has('download') ? { 'Content-Disposition': `attachment; filename="${encodeURIComponent(path.basename(full))}"` } : {};
      return send(res, 200, fs.readFileSync(full), MIME[path.extname(full).toLowerCase()] || 'application/octet-stream', dl);
    }
    if (pathname.startsWith('/api/')) {
      for (const r of routes) {
        const m = r.method === req.method && pathname.match(r.re);
        if (!m) continue;
        let body = {};
        if (req.method !== 'GET') {
          const chunks = []; let size = 0;
          for await (const c of req) { size += c.length; if (size > 300e6) throw new BookError('Upload is too large.'); chunks.push(c); }
          body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
        }
        return send(res, 200, strip(await r.fn(body, m.groups || {}, url.searchParams)));
      }
      return send(res, 404, { error: 'Not found' });
    }
    // Static app
    const file = path.join(__dirname, 'public', pathname === '/' ? 'index.html' : pathname);
    if (!file.startsWith(path.join(__dirname, 'public')) || !fs.existsSync(file)) return send(res, 404, 'Not found', 'text/plain');
    return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || 'application/octet-stream');
  } catch (e) {
    const known = e instanceof BookError || /vault|folder|Path|zip|template|kit|exists/i.test(e.message);
    if (!known) console.error(e);
    return send(res, known ? 400 : 500, { error: e.message });
  }
});

if (require.main === module) {
  server.listen(config.port, '127.0.0.1', () => {
    console.log(`DRMA is running at http://localhost:${config.port}`);
    console.log(`Vault folder: ${path.join(store.vault, store.appFolder)}`);
  });
}
module.exports = { server, books, store, kit, org, legal, citator, parseCSV };
