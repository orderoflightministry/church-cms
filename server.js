#!/usr/bin/env node
// DRMA™: a local web app whose data lives as Markdown notes in an Obsidian vault.
// Run `node server.js` and open http://localhost:4580
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Store, fileSafe } = require('./lib/store');
const { Books, BookError, TYPES, today } = require('./lib/books');
const { Kit, TEMPLATES, csvCell } = require('./lib/kit');
const { Recon } = require('./lib/recon');
const { Volunteers } = require('./lib/volunteers');
const { Care, KINDS: CARE_KINDS } = require('./lib/care');
const { Receipts } = require('./lib/receipts');
const { Audit } = require('./lib/audit');
const { Budgets } = require('./lib/budgets');
const { Events } = require('./lib/events');
const { Astrology } = require('./lib/astrology');
const { importIcs, Correspondence, VaultBrowser } = require('./lib/imports');
const { ensureEntityReminders, ensureChurchReminders } = require('./lib/compliance-ca');
const { Messages } = require('./lib/messages');
const { sendText, sendEmails } = require('./lib/mailer');
const wordpress = require('./lib/wordpress');
const { pullPrayers } = require('./lib/prayers');
const { Tasks, STATUSES: TASK_STATUSES, PRIORITIES: TASK_PRIORITIES } = require('./lib/tasks');
const { postChat, chatKind } = require('./lib/chat');
const { createZip, readZip } = require('./lib/zip');
const { Org } = require('./lib/org');
const { OrgChart } = require('./lib/orgchart');
const { Ops, TAX_FORMS, WASTE_REASONS, WORKER_TYPES, PERIODS } = require('./lib/ops');
const { Legal } = require('./lib/legal');
const { Citator } = require('./lib/citator');
const { Lexicon } = require('./lib/lexicon');
const { Enterprise, registerEnterpriseRoutes } = require('./lib/enterprise');
const { Marks, registerMarksRoutes } = require('./lib/marks');
const { Registers, registerRegisterRoutes } = require('./lib/registers');
const { Tokens, STEPS } = require('./lib/tokens');
const security = require('./lib/security');
const { LocalAI } = require('./lib/ai');
const { Council } = require('./lib/council');
const { Vault } = require('./lib/silos');
const { registerIccRoutes } = require('./lib/icc-routes');
const { Projects, Strategy, Sops, Purchasing, registerPlanningRoutes } = require('./lib/planning');
const { Profiles, registerProfileRoutes } = require('./lib/profiles');

// DRMA_DEMO=1 (npm run demo) uses its own settings file and the demonstration vault, never the live ones.
const DEMO = process.env.DRMA_DEMO === '1';
const CONFIG_FILE = process.env.DRMA_CONFIG || path.join(__dirname, DEMO ? 'config.demo.json' : 'config.json');
// Passwords, keys and tokens: in ~/.drma, outside the app folder and the vault. Any left in config.json move there at start.
// Settings can move them to another folder (secrets_dir in the settings file).
const secretsDirSet = (() => { try { return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')).secrets_dir || ''; } catch { return ''; } })();
const secrets = new security.Secrets(process.env.DRMA_SECRETS || (secretsDirSet ? path.join(secretsDirSet, path.basename(security.defaultSecretsFile(DEMO))) : security.defaultSecretsFile(DEMO)));
try { const gone = secrets.purgeRetired(CONFIG_FILE); if (gone) console.log(`Deleted ${gone} OneSignal setting(s): DRMA does not use third-party push services.`); } catch (e) { console.error('Could not remove retired settings:', e.message); }
try { const moved = secrets.migrate(CONFIG_FILE); if (moved) console.log(`Moved ${moved} password(s) and key(s) out of ${path.basename(CONFIG_FILE)} into ${secrets.file}.`); } catch (e) { console.error('Could not move secrets out of the settings file:', e.message); }
const DEFAULT_VAULT = path.join(__dirname, DEMO ? 'DRMA Demonstration Vault' : 'Demo Vault');
// Vaults started before the DRMA™ name keep their "Church CMS" folder; new vaults use "DRMA".
const defaultAppFolder = vault => fs.existsSync(path.join(vault, 'Church CMS')) ? 'Church CMS' : 'DRMA';
const loadConfig = () => {
  const c = secrets.merged(CONFIG_FILE);
  return { vault: process.env.VAULT || c.vault || DEFAULT_VAULT, appFolder: c.appFolder || defaultAppFolder(process.env.VAULT || c.vault || DEFAULT_VAULT), port: Number(process.env.PORT || c.port || (DEMO ? 4581 : 4580)),
    layout: process.env.LAYOUT || c.layout || '', courtlistener_token: process.env.COURTLISTENER_TOKEN || c.courtlistener_token || '' };
};
// Settings go to config.json beside the app; secrets such as the CourtListener token go to the secrets file. Neither enters the vault.
const saveConfig = full => secrets.save(CONFIG_FILE, full);
const writeConfig = changes => saveConfig({ ...secrets.merged(CONFIG_FILE), ...changes });
let config = loadConfig();
const store = new Store(config.vault, config.appFolder, config.layout);
// The program folder, the backups and the sign-in file stay out of records, notes, zips and served files wherever they are kept.
const excludeOwnFolders = () => store.setExcluded({ dirs: [__dirname, path.dirname(secrets.file)], files: [secrets.file, CONFIG_FILE], backupDir: backupDir() });
const layouts = require('./lib/layout');
const books = new Books(store);
const kit = new Kit(store);
const org = new Org(store, books);
const orgchart = new OrgChart(store, org);
const ops = new Ops(store, books, org);
const recon = new Recon(store, books);
const vol = new Volunteers(store, books);
const care = new Care(store, books);
const receipts = new Receipts(store, books);
const audit = new Audit(store);
const budgets = new Budgets(store, books);
// Accounts for texting, email and the website live in config.json beside the app, never in the vault.
const rawConfig = () => secrets.merged(CONFIG_FILE);
const msgConfig = () => rawConfig().messaging || {};
const events = new Events(store, books);
const messages = new Messages(store, books, events, msgConfig);
messages.org = org;
const tasks = new Tasks(store, books, org, msgConfig);
const tokens = new Tokens({ audit, books, org, ops, tasks, receipts, budgets });
// The names a signed-in person's tokens are recorded under: the account's name and email, the person it is linked to,
// and every officer record of that person or with that email.
function tokenNames(user) {
  const norm = v => String(v || '').trim().toLowerCase();
  const person = user.person ? books.contact(user.person) : null;
  const officers = org.officers().filter(o => (user.person && String(o.person) === String(user.person)) || (user.email && norm(o.email_shown) === norm(user.email)));
  return [user.name, user.email, person && person.name, ...officers.map(o => o.display)].filter(Boolean);
}
// Stock counted before inventory posted to the accounts goes on the books once, against Opening Balance Equity.
try { const posted = org.postOpeningInventory(); if (posted.length) console.log(`Put ${posted.length} inventory item(s) on the books.`); } catch (e) { console.error('Could not post opening inventory:', e.message); }
const legal = new Legal(store, books);
const citator = new Citator(store, () => config.courtlistener_token);
const lexicon = new Lexicon(store);

const MIME = { '.html': 'text/html; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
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
  contacts: () => toCSV(['id', 'member_id', 'name', 'kind', 'membership_status', 'household', 'email', 'phone', 'mobile', 'address', 'photo', 'member_since', 'baptism_date', 'birthday', 'anniversary', 'no_texts', 'no_email', 'envelope', 'roles', 'programs', 'notes'], books.contacts().map(c => ({ ...c, programs: (c.programs || []).join('; ') }))),
  programs: () => toCSV(['id', 'name', 'kind', 'status', 'entity', 'budget', 'start', 'end', 'description'], books.programs()),
  entities: () => toCSV(['id', 'name', 'legal_name', 'kind', 'ein', 'state', 'incorporated', 'parent', 'address', 'city_state_zip', 'contact_name', 'phone', 'email', 'website', 'logo'], books.entities()),
  gifts: () => toCSV(['batch', 'date', 'donor', 'envelope', 'fund', 'program', 'amount', 'method', 'check_no', 'deductible', 'memo'], org.gifts().map(x => ({ ...x, donor: books.contact(x.donor)?.name || '', envelope: books.contact(x.donor)?.envelope || '', fund: books.fund(x.fund)?.name || x.fund, program: books.program(x.program)?.name || '' }))),
  officers: () => toCSV(['entity', 'body', 'title', 'display', 'member_id', 'email', 'phone', 'term_start', 'term_end', 'current', 'resolution'], org.officers().map(o => ({ ...o, entity: books.entityProfile(o.entity).name, member_id: o.member_id_shown, email: o.email_shown, phone: o.phone_shown }))),
  // A corporation's own events when one is named (the Events Calendar's Export); otherwise all of them.
  events: (entity) => toCSV(['date', 'end_date', 'start', 'end', 'title', 'category', 'location', 'ministry', 'capacity', 'registered', 'attended'], events.all(entity || undefined).map(e => ({ ...e, ministry: books.program(e.program)?.name || '', registered: e.count, attended: e.attended }))),
  officer_tasks: () => toCSV(['created', 'title', 'assigned', 'due', 'priority', 'status', 'done_on', 'assigned_by', 'details'], tasks.all().map(x => ({ ...x, assigned: x.names.join('; ') }))),
  event_registrations: () => toCSV(['date', 'event', 'name', 'member_id', 'email', 'mobile', 'guests', 'checked_in', 'registered_at', 'source'], events.all().flatMap(e => e.registrations.map(r => { const c = books.contact(r.contact); return { date: e.date, event: e.title, name: c?.name || r.name, member_id: c?.member_id || '', email: c ? c.email : r.email, mobile: c ? c.mobile || c.phone : r.phone, guests: r.guests, checked_in: r.checked_in ? 'yes' : '', registered_at: r.at, source: r.source }; }))),
  volunteer_hours: () => toCSV(['date', 'role', 'ministry', 'name', 'hours'], vol.shifts().flatMap(sh => sh.people.filter(p => p.served).map(p => ({ date: sh.date, role: sh.role, ministry: books.program(sh.program)?.name || '', name: books.contact(p.contact)?.name || p.contact, hours: p.hours })))),
  waste: () => toCSV(['id', 'date', 'item', 'qty', 'unit', 'unit_cost', 'value', 'reason', 'status', 'journal', 'recorded_by', 'notes'], ops.waste()),
  employees: () => toCSV(['id', 'name', 'worker_type', 'title', 'pay_type', 'rate', 'pay_frequency', 'housing_allowance', 'email', 'phone', 'hire_date', 'active'], ops.employees()),
  payroll: () => toCSV(['run', 'pay_date', 'status', 'name', 'worker_type', 'hours', 'gross', 'housing', 'federal', 'state', 'ss', 'medicare', 'other', 'net', 'er_ss', 'er_medicare', 'futa', 'suta'],
    ops.runs().flatMap(r => r.lines.map(l => ({ ...l, run: r.id, pay_date: r.pay_date, status: r.status })))),
  compliance: () => toCSV(['title', 'frequency', 'due', 'next_due', 'area', 'entity', 'remind_days', 'owner_email', 'active', 'notes'], ops.compliance()),
  inventory: () => toCSV(['location', 'name', 'category', 'quantity', 'unit', 'unit_cost', 'value', 'reorder_level', 'low', 'sku'], org.items()),
  journal: () => toCSV(['entry', 'date', 'memo', 'reference', 'status', 'source', 'account', 'account_name', 'fund', 'entity', 'program', 'category', 'line_memo', 'debit', 'credit'],
    books.journal().flatMap(j => j.lines.map(l => ({ entry: j.id, date: j.date, memo: j.memo, reference: j.reference, status: j.status, source: j.source,
      account: l.account, account_name: books.account(l.account)?.name || '', fund: l.fund, entity: l.entity, program: l.program, category: l.category, line_memo: l.memo, debit: l.debit || '', credit: l.credit || '' })))),
  invoices: () => toCSV(['id', 'contact', 'date', 'due_date', 'status', 'total', 'paid', 'balance', 'reference'], books.invoices().map(i => ({ ...i, contact: books.contact(i.contact)?.name || i.contact }))),
  bills: () => toCSV(['id', 'contact', 'date', 'due_date', 'status', 'total', 'paid', 'balance', 'reference'], books.bills().map(i => ({ ...i, contact: books.contact(i.contact)?.name || i.contact }))),
  matters: () => toCSV(['id', 'title', 'kind', 'status', 'court', 'case_number', 'client', 'responsible', 'rate', 'opened', 'closed'], legal.matters().map(m => ({ ...m, client: books.contact(m.client)?.name || '' }))),
  time: () => toCSV(['id', 'matter', 'date', 'kind', 'timekeeper', 'description', 'hours', 'rate', 'amount', 'billable', 'status', 'invoice'], legal.timeEntries()),
  trust: () => toCSV(['id', 'matter', 'date', 'kind', 'amount', 'payee', 'invoice', 'memo', 'status', 'journal'], legal.trustTransactions().map(x => ({ ...x, payee: books.contact(x.payee)?.name || '' }))),
  // Listed on Import and Export: one row per bank reconciliation, and one per receipt.
  reconcile: () => toCSV(['id', 'account', 'entity', 'statement_date', 'statement_balance', 'status', 'cleared_count', 'statement_lines', 'created'],
    recon.list().map(r => ({ ...r, account: books.account(r.account) ? `${r.account} ${books.account(r.account).name}` : r.account, cleared_count: r.cleared.length, statement_lines: r.statement.length }))),
  receipts: () => toCSV(['id', 'date', 'vendor', 'amount', 'link', 'entity', 'notes', 'file'], receipts.list()),
  calendar: () => toCSV(['id', 'date', 'time', 'end_time', 'kind', 'title', 'matter', 'location', 'done', 'notes'], legal.events()),
};

// Column names other programs use for the same thing (Slack's member export, spreadsheets), so their files import as they are.
const pick = (r, ...keys) => { for (const k of keys) { const v = r[k] ?? r[k.replace(/_/g, ' ')] ?? r[k.replace(/_/g, '-')]; if (v !== undefined && String(v).trim() !== '') return String(v).trim(); } return ''; };
const personName = r => pick(r, 'name', 'fullname', 'full_name', 'displayname', 'display_name') || [pick(r, 'first_name', 'firstname'), pick(r, 'last_name', 'lastname')].filter(Boolean).join(' ') || pick(r, 'username');
// Slack's export lists bots and deactivated people too; they are not people to import.
const notAPerson = r => /^(bot|deactivated)/i.test(pick(r, 'status')) || /@slack-bots\.com$/i.test(pick(r, 'email'));

function importCSV(kind, text) {
  const rows = parseCSV(text).map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [String(k).trim().toLowerCase(), v])));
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
    if (notAPerson(r)) { ok--; return; }
    r = { ...r, name: personName(r) };
    if (!r.name) throw new BookError('No name: add a name column (or fullname, display name or username).');
    const ex = books.contacts().find(c => c.name.toLowerCase() === r.name.toLowerCase() || (r.email && c.email && c.email.toLowerCase() === r.email.toLowerCase()));
    const progs = books.programs();
    const programs = r.programs ? r.programs.split(/[;,]/).map(x => x.trim()).filter(Boolean).map(x => progs.find(p => p.id === x || p.name.toLowerCase() === x.toLowerCase())?.id).filter(Boolean) : undefined;
    books.saveContact({ ...r, kind: (r.kind || 'member').toLowerCase(), programs }, ex?.id);
  });
  else if (kind === 'officers') each(r => {
    // One officer per row. Slack's member export works as it is: the Slack name is the office, with its
    // mailbox and member ID. An existing officer with the same Slack ID or email is updated, not duplicated.
    if (notAPerson(r)) { ok--; return; }
    const title = pick(r, 'title', 'office', 'position') || pick(r, 'username');
    const name = pick(r, 'name', 'fullname', 'full_name', 'displayname', 'display_name') || title;
    const email = pick(r, 'email'), chat = pick(r, 'slack_member_id', 'chat_id', 'member_id_slack', 'userid', 'user_id');
    if (!title) throw new BookError('No office: add a title column.');
    const all = org.officers();
    const ex = all.find(o => (chat && o.chat_id === chat) || (email && String(o.email || '').toLowerCase() === email.toLowerCase()));
    const entity = pick(r, 'entity');
    org.saveOfficer({ ...(ex || {}), name, title, email, chat_id: chat || ex?.chat_id || '', body: pick(r, 'body') || ex?.body || 'Officers',
      entity: entity ? (books.entities().find(e => e.id === entity || e.name.toLowerCase() === entity.toLowerCase())?.id || 'main') : ex?.entity || 'main',
      term_start: pick(r, 'term_start') || ex?.term_start || '', term_end: pick(r, 'term_end') || ex?.term_end || '', phone: pick(r, 'phone') || ex?.phone || '', person: ex?.person || '' }, ex?.id);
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
    settings, config: { vault: store.vault, appFolder: store.appFolder, layout: store.layout ? store.layout.name : 'drma' },
    kitTypes: store.layout ? Object.entries(layouts.KITS).filter(([k]) => k !== 'church').map(([k, v]) => ({ id: k, label: v.label, dir: v.dir, folders: v.folders })) : [],
    kitRoots: kit.roots().map(r => ({ entity: r.id || '', label: r.label })), kitchenFolders: kit.kitchenFolders(), kitchenEntity: books.kitchenEntity(),
    accounts: books.accounts(), homeBanks: books.homeBanks(), funds: books.funds(), contacts: books.contacts(), types: TYPES,
    entities: books.entities(), programs: books.programs(),
    logos: fs.readdirSync(logoDir).filter(f => /\.(png|jpe?g|gif|svg|webp)$/i.test(f)),
    kitFolders: kit.folders(), templates: Object.fromEntries(Object.entries(TEMPLATES).map(([k, t]) => [k, { title: t.title, folder: t.folder }])),
    sync_warnings: syncWarnings(),
    today: today(), courtlistener: !!config.courtlistener_token,
    matters: legal.matters().map(m => ({ id: m.id, title: m.title, status: m.status, client: m.client, entity: m.entity, rate: m.rate, kind: m.kind })),
  };
}
const strip = o => Array.isArray(o) ? o.map(strip) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, strip(v)])) : o;

// The app folder plus, in a numbered vault, every note DRMA™ keeps in the vault's own sections.
// File names in the zip are paths from the top of the vault.
function backupZip() {
  const files = [...store.walk(store.root).filter(f => !store.rel(f).startsWith('Backups/')), ...store.recordFiles()]
    .map(f => ({ name: store.vaultRel(f), data: fs.readFileSync(f), mtime: fs.statSync(f).mtime }));
  return createZip(files);
}

// A new entity's corporate kit: in a numbered vault, its type's folders inside its own folder (and the kitchen
// folders only for the entity that runs the kitchen); otherwise a folder under Corporate Kit / Sub-Corporations.
// Folders that already exist are left as they are.
// An earlier version kept the kitchen's records in <kit>/10. KITCHEN/101. RECIPES and so on. They move, part by part,
// into the kitchen folder under the permits folder (6. MISC FORMS - PERMITS/6.1 KITCHEN/6.1.1 RECIPES ...). A note
// whose name is already taken there stays where it was. The app's own table of contents notes in the old folders are
// removed (new ones are written), and the empty old folders with them.
function moveOldKitchen(r, K) {
  const old = path.join(r.dir, '10. KITCHEN');
  if (!fs.existsSync(old) || path.resolve(old) === path.resolve(r.dir, ...K.dir.split('/'))) return;
  const { readNote } = require('./lib/yaml');
  const appToc = f => { try { return f.endsWith('.md') && readNote(fs.readFileSync(f, 'utf8')).data.drma === 'toc'; } catch { return false; } };
  const target = path.join(r.dir, ...K.dir.split('/'));
  const partDir = name => { const part = name.replace(/^[\d.]+\s+/, ''); const f = K.folders.find(x => x.replace(/^[\d.]+\s+/, '') === part); return f ? path.join(target, f) : path.join(target, name); };
  const move = (from, toDir) => {
    for (const e of fs.readdirSync(from, { withFileTypes: true })) {
      const src = path.join(from, e.name);
      if (e.isDirectory()) { move(src, path.join(toDir, e.name)); continue; }
      if (appToc(src)) { fs.rmSync(src); continue; }
      fs.mkdirSync(toDir, { recursive: true });
      const dst = path.join(toDir, e.name);
      if (!fs.existsSync(dst)) fs.renameSync(src, dst);
    }
    if (!fs.readdirSync(from).length) fs.rmdirSync(from);
  };
  for (const e of fs.readdirSync(old, { withFileTypes: true })) {
    const src = path.join(old, e.name);
    if (e.isDirectory()) move(src, partDir(e.name));
    else if (appToc(src)) fs.rmSync(src);
    else if (!fs.existsSync(path.join(target, e.name))) fs.renameSync(src, path.join(target, e.name));
  }
  if (!fs.readdirSync(old).length) fs.rmdirSync(old);
  // The kit's own table of contents, if the app wrote it, loses its link to the old folder.
  const rootToc = fs.readdirSync(r.dir).find(f => /^00\. TOC, /.test(f) && f.endsWith('.md'));
  const tocFile = rootToc && path.join(r.dir, rootToc);
  if (tocFile && appToc(tocFile) && !fs.existsSync(old)) fs.writeFileSync(tocFile, fs.readFileSync(tocFile, 'utf8').split('\n').filter(l => !l.includes('/10. KITCHEN/')).join('\n'));
}

function ensureKit(e, isNew) {
  if (store.layout) {
    const r = store.entityRoots().find(x => x.id === e.id);
    if (!r) return;
    for (const f of r.kit.folders) fs.mkdirSync(path.join(r.dir, f), { recursive: true });
    const K = layouts.kitchenLayout(r.kit);
    const kitchen = r.kitchen ? [K.dir, ...K.folders.map(f => `${K.dir}/${f}`)] : [];
    if (r.kitchen) { for (const f of K.folders) fs.mkdirSync(path.join(r.dir, ...K.dir.split('/'), f), { recursive: true }); moveOldKitchen(r, K); }
    // A table of contents in the entity's folder and in each of its kit folders, unless one is there already.
    require('./lib/toc').writeTocs(store.vault, r.dir, [...r.kit.folders, ...kitchen], r.kit.about);
    return;
  }
  if (isNew) for (const f of ['Articles of Incorporation', 'Bylaws', 'Board Minutes', 'Resolutions', 'State Filings', 'IRS and Tax']) fs.mkdirSync(store.p('Corporate Kit', 'Sub-Corporations', fileSafe(e.name), f), { recursive: true });
}

// Entities saved before a kit change get any missing kit folders and TOC notes.
function ensureKits() {
  if (store.layout) for (const e of store.list('Entities')) { try { ensureKit(e, false); } catch (err) { console.error(err.message); } }
}

// ---------- routing ----------
const routes = [];
const route = (method, pattern, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn });

const enterprise = new Enterprise(store, books, { org, kit });
registerEnterpriseRoutes(route, enterprise);
registerMarksRoutes(route, new Marks(store, books));
registerRegisterRoutes(route, new Registers(store, books));
// The AI Council (from OrdoDesk): local-only AI, records as notes in the vault's DRMA folder under ICC/.
const ai = new LocalAI();
const PERSONNEL = path.join(__dirname, 'public', 'personnel', 'registry');
let councilCache = null;
// An approved council task becomes an Officer Task, given to the officer chosen on approval (or the officer whose name or
// office matches the agent's), with the due date chosen and the agent's draft, if one was written.
async function councilToOfficerTask(entity, task, agent, pick = {}) {
  const norm = v => String(v || '').trim().toLowerCase();
  const current = org.officers().filter(o => o.current);
  const here = current.filter(o => (o.entity || 'main') === entity);
  const match = list => agent && (list.find(o => norm(o.display) === norm(agent.display_name) || norm(o.name) === norm(agent.display_name))
    || list.find(o => norm(o.title) === norm(agent.role)));
  const officer = (pick.officer && current.find(o => String(o.id) === String(pick.officer))) || match(here) || match(current);
  const details = [task.details, task.result ? `Draft by ${agent ? agent.display_name : task.recipient}:\n\n${task.result}` : ''].filter(Boolean).join('\n\n');
  const t = await tasks.save({ title: task.title, details, due: pick.due || '', assigned: officer ? [officer.id] : [], allow_unassigned: true,
    assigned_by: 'Council', entity, council_task: task.id });
  return t.id;
}
const council = () => { const dir = path.join(store.root, 'ICC'); if (!councilCache || councilCache.dir !== dir) { councilCache = new Council(dir, PERSONNEL, ai); councilCache.onApproved = councilToOfficerTask; councilCache.officerTask = id => tasks.task(id); councilCache.dateOptions = (e, m, shared) => { try { return astrology.dateOptions(e, m, shared); } catch (err) { console.error('dates:', err.message); return null; } }; } return councilCache; };
const vault = () => new Vault(store.vault, f => store.isExcluded(f));
registerIccRoutes(route, { council, vault, ai });
// Planning and operations (from OrdoDesk): project milestones and dependencies, strategy, SOPs and workflows, purchase orders.
registerPlanningRoutes(route, { projects: new Projects(store, books), strategy: new Strategy(store, books, { org, budgets }), sops: new Sops(store), purchasing: new Purchasing(store, books, org) });
// Officer and entity pages: their documents, filed in the corporate kit.
registerProfileRoutes(route, new Profiles(store, books, org, kit));
route('GET', '/api/state', () => state());
route('GET', '/api/lexicon', () => lexicon.list());
route('GET', '/api/lexicon/entry', (b, p, q) => lexicon.read(q.get('path')));
// First run: name the organization and say what kind it is. A business keeps the church's accounts, programs and
// filings only where they already have activity; the rest are set inactive and can be turned back on.
route('POST', '/api/setup', (b) => {
  const type = ['church', 'nonprofit', 'business'].includes(b.org_type) ? b.org_type : 'church';
  const name = String(b.name || '').trim();
  if (!name) throw new BookError('Enter the name of the organization.');
  const s = store.readSettings();
  s.name = name; s.legal_name = String(b.legal_name || '').trim() || (!s.legal_name || s.legal_name === 'Your Organization, Inc.' ? name : s.legal_name); s.org_type = type;
  if (type !== 'church' && s.invoice_footer === 'Thank you for your support of our ministry.') s.invoice_footer = '';
  store.writeSettings(s);
  if (type === 'business') {
    for (const id of ['4000', '4010', '4100', '4200', '5000', '5035', '5200', '5210', '5220', '5400']) {
      const a = books.account(id);
      if (a && a.active && !books.accountUsed(id)) store.save('Accounts', { ...a, active: false }, a._file ? path.basename(a._file) : `${id}.md`);
    }
    const used = new Set(books.journal().flatMap(j => j.lines.map(l => l.program)));
    for (const p of books.programs()) if (p.entity === 'main' && p.active && !used.has(p.id) && ['worship', 'children', 'youth', 'outreach', 'missions', 'building-project'].includes(p.id))
      store.save('Programs', { ...p, status: 'closed' }, path.basename(p._file));
    const usedFunds = new Set(books.journal().flatMap(j => j.lines.map(l => l.fund)));
    for (const f of books.funds()) if (f.active && f.restriction === 'restricted' && !usedFunds.has(f.id) && ['building', 'missions', 'benevolence'].includes(f.id))
      store.save('Funds', { ...f, active: false }, path.basename(f._file));
    for (const c of store.list('Compliance')) if (c.active !== false && (c.entity || 'main') === 'main' && /^(Clergy housing|Year-end giving statements|Form 990 \/ 990-EZ|Property tax exemption)/.test(c.title))
      store.save('Compliance', { ...c, active: false }, path.basename(c._file));
  }
  return state();
});
route('POST', '/api/settings', (b) => {
  const s = store.readSettings();
  const allowed = ['org_type', 'name', 'legal_name', 'ein', 'address', 'city_state_zip', 'phone', 'email', 'website', 'logo', 'accent_color', 'currency_symbol', 'fiscal_year_start',
    'invoice_prefix', 'bill_prefix', 'journal_prefix', 'next_invoice_number', 'next_bill_number', 'next_journal_number', 'default_terms_days', 'invoice_footer',
    'require_fund_balance', 'categories', 'document_categories', 'payment_instructions',
    'batch_prefix', 'next_batch_number', 'statement_text', 'membership_statuses', 'officer_bodies', 'inventory_locations',
    'member_prefix', 'next_member_number', 'waste_expense_account', 'waste_credit_account', 'payroll_ss_rate', 'payroll_medicare_rate', 'payroll_ss_wage_base',
    'payroll_addl_medicare_threshold', 'payroll_futa_rate', 'payroll_suta_rate', 'payroll_futa_wage_base', 'payroll_suta_wage_base', 'form1099_threshold', 'compliance_email',
    'wishes_on', 'wishes_channel', 'wishes_hour', 'birthday_message', 'anniversary_message', 'event_reminder_message', 'reminder_channel', 'event_categories',
    'matter_prefix', 'next_matter_number', 'time_prefix', 'next_time_number', 'trust_prefix', 'next_trust_number', 'event_prefix', 'next_event_number',
    'default_hourly_rate', 'fee_account', 'expense_account', 'trust_bank_account', 'trust_liability_account', 'citator_folder', 'citator_fetch_limit', 'instruments_entity', 'instruments_folder',
    'matter_kinds', 'party_roles', 'event_kinds', 'positive_law_titles', 'incorporated'];
  for (const k of allowed) if (b[k] !== undefined) s[k] = b[k];
  for (const k of ['payroll_ss_rate', 'payroll_medicare_rate', 'payroll_ss_wage_base', 'payroll_addl_medicare_threshold', 'payroll_futa_rate', 'payroll_suta_rate', 'payroll_futa_wage_base', 'payroll_suta_wage_base', 'form1099_threshold']) if (s[k] !== undefined) s[k] = Math.max(0, Number(s[k]) || 0);
  for (const k of ['next_invoice_number', 'next_bill_number', 'next_journal_number', 'next_batch_number', 'next_member_number', 'default_terms_days']) s[k] = Math.max(0, parseInt(s[k], 10) || 0) || 1;
  for (const k of ['next_matter_number', 'next_time_number', 'next_trust_number', 'next_event_number']) if (s[k] !== undefined) s[k] = Math.max(0, parseInt(s[k], 10) || 0) || 1;
  if (s.default_hourly_rate !== undefined) s.default_hourly_rate = Math.max(0, Number(s.default_hourly_rate) || 0);
  if (s.citator_fetch_limit !== undefined) s.citator_fetch_limit = Math.min(50, Math.max(1, parseInt(s.citator_fetch_limit, 10) || 10));
  store.writeSettings(s);
  const added = ensureChurchReminders(ops, s);
  return { ...state(), notice: added ? 'The Statement of Information (every two years) was added to the Compliance Calendar.' : '' };
});
// Choosing the vault: a folder browser on this computer, and a look at what a folder holds before DRMA™ switches to it.
const vaultPathOf = v => path.resolve(String(v || '').trim().replace(/^~(?=$|[\\/])/, require('os').homedir()));
function vaultPreview(full, appFolderIn, layoutIn) {
  const out = { path: full, exists: fs.existsSync(full) && fs.statSync(full).isDirectory() };
  if (!out.exists) return out;
  out.obsidian = fs.existsSync(path.join(full, '.obsidian'));
  // Books already in the folder win over the form's app folder, wherever they are.
  const hasBooks = a => fs.existsSync(path.join(full, ...a.split('/'), 'Settings', 'Organization.md'));
  const found = [appFolderIn && fileSafe(appFolderIn), layouts.NUMBERED.appFolder, 'DRMA', 'Church CMS'].filter(Boolean).find(hasBooks);
  const numbered = found ? found === layouts.NUMBERED.appFolder : layoutIn === 'numbered' || (layoutIn !== 'drma' && layouts.detect(full));
  out.layout = numbered ? 'numbered' : 'drma';
  const appFolder = numbered ? layouts.NUMBERED.appFolder : found || fileSafe(appFolderIn || defaultAppFolder(full));
  out.appFolder = appFolder;
  const root = path.join(full, ...appFolder.split('/'));
  out.records_folder = path.join(full, ...appFolder.split('/'));
  out.has_books = fs.existsSync(path.join(root, 'Settings', 'Organization.md'));
  if (out.has_books) {
    try { out.name = (fs.readFileSync(path.join(root, 'Settings', 'Organization.md'), 'utf8').match(/^name:\s*["']?(.*?)["']?\s*$/m) || [])[1] || ''; } catch {}
    let files = 0, latest = 0;
    const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('.') || files > 50000) continue; const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f); else if (e.isFile()) { files++; const m = fs.statSync(f).mtimeMs; if (m > latest) latest = m; } } };
    try { walk(root); } catch {}
    out.files = files; out.latest = latest ? new Date(latest).toISOString() : '';
  }
  out.current = path.resolve(full) === path.resolve(store.vault);
  return out;
}
route('GET', '/api/config/browse', (b, p, q, user) => {
  if (user && user.role !== 'owner') throw new BookError('Only the owner can choose the vault.');
  const at = q.get('path') || '';
  if (!at) {
    if (process.platform === 'win32') return { path: '', parent: null, folders: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l => l + ':\\').filter(d => { try { return fs.existsSync(d); } catch { return false; } }).map(d => ({ name: d, path: d })) };
    return { path: '', parent: null, folders: [{ name: '/', path: '/' }, { name: require('os').homedir(), path: require('os').homedir() }] };
  }
  const full = vaultPathOf(at);
  if (!fs.existsSync(full) || !fs.statSync(full).isDirectory()) throw new BookError('That folder does not exist.');
  let folders = [];
  try { folders = fs.readdirSync(full, { withFileTypes: true }).filter(e => e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('$')).map(e => ({ name: e.name, path: path.join(full, e.name) })).sort((x, y) => x.name.localeCompare(y.name)); } catch { throw new BookError('This folder cannot be opened.'); }
  const up = path.dirname(full);
  return { path: full, parent: up === full ? '' : up, obsidian: fs.existsSync(path.join(full, '.obsidian')), folders };
});
route('GET', '/api/config/preview', (b, p, q, user) => {
  if (user && user.role !== 'owner') throw new BookError('Only the owner can choose the vault.');
  if (!String(q.get('path') || '').trim()) throw new BookError('Enter the vault folder path.');
  return vaultPreview(vaultPathOf(q.get('path')), q.get('appFolder') || '', q.get('layout') || '');
});
// Where DRMA™ keeps things: the program folder, the vault, the daily backups and the sign-in file.
const inside = (p, root) => { const a = path.resolve(p).toLowerCase(), r = path.resolve(root).toLowerCase(); return a === r || a.startsWith(r + path.sep); };
const backupCount = dir => { try { return fs.readdirSync(dir).filter(f => /^drma-backup-\d{4}-\d{2}-\d{2}\.zip$/.test(f)).length; } catch { return 0; } };
const places = () => ({ program: __dirname, vault: store.vault, backups: backupDir(), backups_count: backupCount(backupDir()), secrets: path.dirname(secrets.file), secrets_fixed: !!process.env.DRMA_SECRETS });
const ownerOnly = user => { if (user && user.role !== 'owner') throw new BookError('Only the owner can change where DRMA keeps things.'); };
const newFolder = f => {
  const v = String(f || '').trim(); if (!v) throw new BookError('Choose a folder.');
  const full = vaultPathOf(v);
  if (!fs.existsSync(full) || !fs.statSync(full).isDirectory()) throw new BookError('That folder does not exist.');
  return full;
};
route('GET', '/api/config/places', (b, p, q, user) => { ownerOnly(user); return places(); });
route('GET', '/api/config/place-check', (b, p, q, user) => { ownerOnly(user); const full = newFolder(q.get('path')); return { path: full, in_vault: inside(full, store.vault), in_program: inside(full, __dirname), synced: security.syncedPlace(full) || '' }; });
// Backups: existing backup files are copied into the new folder; the old folder keeps its own.
route('POST', '/api/config/backups', (b, p, q, user) => {
  ownerOnly(user);
  const full = newFolder(b.folder), old = backupDir();
  let copied = 0;
  if (path.resolve(full) !== path.resolve(old) && fs.existsSync(old))
    for (const f of fs.readdirSync(old).filter(f => /^drma-backup-\d{4}-\d{2}-\d{2}\.zip$/.test(f)))
      if (!fs.existsSync(path.join(full, f))) { fs.copyFileSync(path.join(old, f), path.join(full, f)); copied++; }
  writeConfig({ backup_dir: full });
  excludeOwnFolders();
  return { ...places(), copied };
});
// Sign-in and saved passwords: the file is copied into the new folder and used from there; the old copy is left in place.
route('POST', '/api/config/secrets', (b, p, q, user) => {
  ownerOnly(user);
  if (process.env.DRMA_SECRETS) throw new BookError('This copy of DRMA was started with DRMA_SECRETS set, so the sign-in file stays where that names.');
  const full = newFolder(b.folder), to = path.join(full, path.basename(secrets.file));
  if (path.resolve(to) === path.resolve(secrets.file)) return places();
  const risk = inside(full, store.vault) ? 'inside the vault' : security.syncedPlace(full) ? `in ${security.syncedPlace(full)}` : inside(full, __dirname) ? 'inside the program folder' : '';
  if (risk && !b.accept_risk) throw new BookError(`That folder is ${risk}. Nothing was changed.`);
  const now = fs.existsSync(secrets.file) ? fs.readFileSync(secrets.file) : Buffer.from('{}');
  if (fs.existsSync(to) && !fs.readFileSync(to).equals(now)) throw new BookError(`A different ${path.basename(to)} is already in that folder. Nothing was changed.`);
  fs.writeFileSync(to, now, { mode: 0o600 });
  secrets.file = to;
  writeConfig({ secrets_dir: full });
  excludeOwnFolders();
  return places();
});
route('POST', '/api/config', (b) => {
  if (DEMO) throw new BookError('The demonstration always uses the demonstration vault. Start DRMA normally to choose your own vault.');
  const vault = String(b.vault || '').trim();
  if (!vault) throw new BookError('Enter the vault folder path.');
  const full = vaultPathOf(vault);
  if (!fs.existsSync(full)) throw new BookError('That folder does not exist. Create the vault in Obsidian first, or check the path.');
  const appFolder = fileSafe(b.appFolder || defaultAppFolder(full));
  const layout = ['drma', 'numbered'].includes(b.layout) ? b.layout : '';
  const look = vaultPreview(full, b.appFolder, layout);
  if (!look.has_books && !b.start_new) throw new BookError(`No DRMA records were found in ${look.records_folder}. Nothing was changed. To begin new books there, tick "Start new books in this folder".`);
  if (look.has_books) return useVault(full, look.appFolder, look.layout);
  return useVault(full, appFolder, layout);
});
function useVault(full, appFolder, layout) {
  store.setRoot(full, appFolder, layout);
  excludeOwnFolders();
  ensureKits();
  saveConfig({ ...rawConfig(), vault: full, appFolder, layout });
  config = loadConfig();
  return state();
}

route('POST', '/api/logos', (b) => {
  const name = fileSafe(b.filename || 'logo.png');
  if (!/\.(png|jpe?g|gif|svg|webp)$/i.test(name)) throw new BookError('Logos must be PNG, JPG, GIF, SVG or WEBP images.');
  const dir = store.p('Assets', 'Logos');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), Buffer.from(b.data, 'base64'));
  const s = store.readSettings();
  if ((!s.logo && !b.forEntity) || b.makePrimary) { s.logo = name; store.writeSettings(s); }
  return state();
});
// Headshots for people and officers; corporate logos go through /api/logos.
route('POST', '/api/photos', (b) => {
  const ext = (path.extname(b.filename || '').toLowerCase() || '.png');
  if (!/^\.(png|jpe?g|gif|webp)$/.test(ext)) throw new BookError('Photos must be PNG, JPG, GIF or WEBP images.');
  const name = `${fileSafe(b.name || 'photo').replace(/\s+/g, '-')}-${Date.now()}${ext}`;
  const dir = store.p('Assets', 'Photos');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), Buffer.from(b.data || '', 'base64'));
  return { path: `Assets/Photos/${name}` };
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
  ensureKit(e, isNew);
  // A California nonprofit corporation gets its state and federal filing reminders on the compliance calendar.
  const added = ensureEntityReminders(ops, books.entity(e.id));
  return { ...state(), notice: added ? `${added} filing reminder${added === 1 ? ' was' : 's were'} added to the Compliance Calendar.` : '' };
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
  const entity = q.get('entity') && books.entity(q.get('entity')) ? q.get('entity') : 'main';
  const ids = q.get('donor') ? [q.get('donor')] : org.donorsForYear(year, entity);
  const settings = store.readSettings(), profile = books.entityProfile(entity);
  // The church uses the wording in Settings. Another organization uses its own, or the IRS statement with no religious wording.
  const wording = entity === 'main' ? settings.statement_text : profile.statement_text || 'No goods or services were provided in exchange for these contributions, except as listed above.';
  return { year, settings, profile, wording, statements: ids.map(id => org.statement(id, year, entity)) };
});
route('GET', '/api/pledges', () => org.pledges());
route('POST', '/api/pledges', (b) => org.savePledge(b, b.originalId));
route('DELETE', '/api/pledges/:id', (b, p) => { org.deletePledge(decodeURIComponent(p.id)); return { ok: true }; });
route('GET', '/api/officers', () => org.officers());
// Correspondence: email imported from .eml and .mbox files saved on this computer. Nothing connects to a mail server.
const correspondence = new Correspondence(store);
route('GET', '/api/correspondence', (b, p, q) => correspondence.all(q.get('entity') || ''));
route('GET', '/api/correspondence/:id', (b, p) => correspondence.get(decodeURIComponent(p.id)));
route('POST', '/api/correspondence/import', (b) => correspondence.import(b.files, { entity: b.entity, direction: b.direction }));
route('DELETE', '/api/correspondence/:id', (b, p) => correspondence.remove(decodeURIComponent(p.id)));
// Vault browser: folders, notes and search across the vault, read only.
const browser = () => new VaultBrowser(store.vault, f => store.isExcluded(f));
route('GET', '/api/vault/list', (b, p, q) => browser().list(q.get('path') || ''));
route('GET', '/api/vault/file', (b, p, q) => browser().read(q.get('path') || ''));
route('GET', '/api/vault/search', (b, p, q) => browser().search(q.get('q') || ''));
route('POST', '/api/officers', (b) => org.saveOfficer(b, b.originalId));
route('DELETE', '/api/officers/:id', (b, p) => { org.deleteOfficer(decodeURIComponent(p.id)); return { ok: true }; });
// The organizational chart: its boxes and lines, and moving an officer to report to another box.
route('GET', '/api/orgchart', (b, p, q) => orgchart.chart(q.get('entity') || 'main'));
route('POST', '/api/orgchart', (b) => orgchart.saveChart(b));
route('POST', '/api/officers/:id/reports-to', (b, p, q, user) => {
  const id = decodeURIComponent(p.id), seen = acct.visible(user), o = org.officers().find(x => x.id === id);
  if (o && seen && !seen.includes(o.entity)) throw new BookError('This account may not change that corporation\'s records.');
  return orgchart.setReportsTo(id, b.reports_to);
});
route('POST', '/api/officers/roster', (b) => ({ path: org.rosterToKit(b.entity) }));
route('GET', '/api/inventory', () => org.items());
route('POST', '/api/inventory', (b) => org.saveItem(b, b.originalId));
route('POST', '/api/inventory/:id/move', (b, p) => org.moveItem(decodeURIComponent(p.id), b));
route('POST', '/api/inventory/:id/transfer', (b, p) => org.transferItem(decodeURIComponent(p.id), b));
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
route('POST', '/api/citator/search', async (b) => citator.search(b));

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
      // With an entity chosen, every figure on the dashboard is that entity's own.
      const entity = o.entity, mine = x => !entity || (x.entity || 'main') === entity;
      return { from, to, activities: books.activities({ from, to, entity }), giving: org.givingReport({ from, to, entity }),
        members: people.filter(c => /^member$/i.test(c.membership_status || '')).length, people: people.filter(c => ['member', 'donor'].includes(c.kind)).length,
        programs: books.programReport({ from, to, entity }).filter(p => p.status === 'active'), lowStock: org.items().filter(i => i.low && mine(i)).map(i => ({ id: i.id, name: i.name, location: i.location, quantity: i.quantity, unit: i.unit })), funds: books.fundBalances({ to, entity }), cash: (bal => books.accounts().filter(a => a.role === 'bank').map(a => ({ code: a.code, name: a.name, balance: (bal.get(a.id) || 0) / 100 })))(books.balances({ to, entity })),
        ar: books.aging('invoice', { to, entity }), ap: books.aging('bill', { to, entity }), recent: books.journal().filter(j => !entity || j.lines.some(l => l.entity === entity)).slice(-8).reverse(),
        compliance: ops.compliance().filter(c => c.active && c.next_due && c.days <= 45 && mine(c)).slice(0, 10), waste: ops.wasteSummary({ from, to, entity }), legal: legal.upcoming(14),
        executive: executiveSummary(entity, to) };
    }
  }
  throw new BookError('Unknown report.');
});
// The Executive summary at the top of the dashboard: six months of income and expenses, the project portfolio,
// task completion, recent activity from the Audit Log, and the organizations and officers.
function executiveSummary(entity, to) {
  // Read the posted lines once for the six months (working out each month's full report took seconds).
  const first = new Date(Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 6, 1)).toISOString().slice(0, 10);
  const type = new Map(books.accounts().map(a => [a.id, a.type]));
  const months = [];
  for (let i = 5; i >= 0; i--) months.push({ month: new Date(Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1 - i, 1)).toISOString().slice(0, 7), income: 0, expenses: 0 });
  const byMonth = new Map(months.map(m => [m.month, m]));
  for (const l of books.postedLines({ from: first, to, entity })) {
    const m = byMonth.get(String(l.date).slice(0, 7)), t = type.get(l.account); if (!m) continue;
    if (t === 'revenue') m.income += Number(l.credit || 0) - Number(l.debit || 0);
    else if (t === 'expense') m.expenses += Number(l.debit || 0) - Number(l.credit || 0);
  }
  for (const m of months) { m.income = Math.round(m.income * 100) / 100; m.expenses = Math.round(m.expenses * 100) / 100; }
  const projects = new Projects(store, books).overview(entity), soon = addDaysISO(to, 30);
  const open = projects.filter(p => !['completed', 'closed'].includes(p.status));
  const taskList = tasks.all(), done = taskList.filter(t => t.status === 'Done').length, counted = taskList.filter(t => t.status !== 'Cancelled').length;
  let activity = [];
  try { for (const m of audit.months()) { activity = activity.concat(audit.rows(m)); if (activity.length >= 40) break; } } catch {}
  activity = activity.filter(r => !/^sign-in$/.test(r.area)).sort((a, b) => String(b.when).localeCompare(String(a.when))).slice(0, 8);
  const officers = org.officers().filter(o => o.current && (!entity || o.entity === entity));
  return { months,
    portfolio: { active: projects.filter(p => p.status === 'active').length, upcoming: open.flatMap(p => p.milestones.filter(m => m.status !== 'completed' && m.due >= to && m.due <= soon)).length,
      at_risk: open.filter(p => p.overdue || p.blocked || p.milestones.some(m => m.overdue)).length, completed: projects.filter(p => ['completed', 'closed'].includes(p.status)).length },
    tasks: { done, counted, open: taskList.filter(t => t.open).length, overdue: taskList.filter(t => t.open && t.due && t.due < to).length },
    activity, officers: officers.length, entities: books.entities().filter(e => e.active !== false).map(e => ({ id: e.id, name: e.name, kind: e.kind || '' })) };
}
const addDaysISO = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
route('POST', '/api/reports/save', (b) => {
  const name = `${fileSafe(b.title || 'Report')} ${today()}.md`;
  // A report is filed with the books of the organization it is for.
  const full = path.join(store.layout ? store.dirs('Reports', b.entity || 'main')[0] : store.p('Reports'), name);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, `---\ntitle: ${JSON.stringify(b.title || 'Report')}\ndate: ${today()}\ntags:\n  - church-cms/report\n---\n${b.markdown || ''}\n`);
  return { path: store.rel(full) };
});

// ---------- kitchen waste log ----------
route('GET', '/api/waste', (b, p, q) => ({ entries: ops.waste(), summary: ops.wasteSummary({ from: q.get('from') || undefined, to: q.get('to') || undefined, entity: q.get('entity') || undefined }), reasons: WASTE_REASONS }));
route('POST', '/api/waste', (b) => ops.saveWaste(b, b.originalId));
route('POST', '/api/waste/:id/void', (b, p) => ops.voidWaste(decodeURIComponent(p.id)));
route('DELETE', '/api/waste/:id', (b, p) => { ops.deleteWaste(decodeURIComponent(p.id)); return { ok: true }; });

// ---------- payroll ----------
// Receipts.
route('GET', '/api/receipts', (b, p, q) => receipts.list({ link: q.get('link') || undefined }));
route('POST', '/api/receipts', (b) => receipts.save(b, b.originalId));
route('DELETE', '/api/receipts/:id', (b, p) => { receipts.remove(decodeURIComponent(p.id)); return { ok: true }; });

// Budgets and year-end close.
route('GET', '/api/budgets', (b, p, q) => { const year = q.get('year') || today().slice(0, 4), entity = q.get('entity') || 'main'; return { year, entity, budget: budgets.get(year, entity) || null, lastYear: budgets.actuals(String(Number(year) - 1), entity), closed_through: budgets.closed(), fiscal: budgets.fiscal(year) }; });
route('POST', '/api/budgets', (b) => budgets.save(b));
route('GET', '/api/budgets/report', (b, p, q) => budgets.report({ year: q.get('year') || undefined, from: q.get('from') || undefined, to: q.get('to') || undefined, entity: q.get('entity') || undefined }));
route('POST', '/api/close', (b) => budgets.close(b.year));
route('POST', '/api/close/reopen', () => budgets.reopen());

// Audit log.
route('GET', '/api/tokens', () => tokens.summary());
// Who is signed in, for the app: their role, the corporation open now and the ones they may open.
function meOf(u) {
  u = u || { role: 'owner', ws: 'main' };
  const may = u.role === 'owner' ? allEntityIds() : u.entities || [u.ws];
  return { role: u.role, role_label: acct.ROLE_LABELS[u.role], name: u.name || '', email: u.email || accounts.ownerEmail(), ws: u.ws || 'main',
    can_switch: ['owner', 'trustee', 'elder'].includes(u.role), may: may.map(id => ({ id, name: entityName(id) })) };
}
// A member's own page: their name and their giving statement for the year.
route('GET', '/api/me', (b, p, q, u) => {
  const me = meOf(u), person = u && u.person ? books.contact(u.person) : null, year = Number(q.get('year')) || new Date().getFullYear();
  return { ...me, person: person ? { id: person.id, name: person.name } : null, year,
    statement: person ? org.statement(person.id, year, 'main') : null };
});
// Accounts (owner only: see lib/accounts.js). The owner's own email is set here too.
const accountsOr = f => { try { return f(); } catch (e) { if (e instanceof acct.AccountError) throw new BookError(e.message); throw e; } };
route('GET', '/api/users', () => ({ owner_email: accounts.ownerEmail(), accounts: accounts.list(), roles: acct.ROLES, corporations: allEntityIds().map(id => ({ id, name: entityName(id) })) }));
route('POST', '/api/users', b => accountsOr(() => { const a = accounts.save(b); if (b.id) sessions.endUser(a.id); return a; }));
route('POST', '/api/users/:id/delete', (b, p) => accountsOr(() => { sessions.endUser(p.id); return accounts.remove(p.id); }));
route('POST', '/api/users/owner-email', b => accountsOr(() => ({ owner_email: accounts.setOwnerEmail(b.email) })));
route('GET', '/api/tokens/steps', () => STEPS);
route('GET', '/api/audit', (b, p, q) => { const months = audit.months(); const month = q.get('month') || months[0] || ''; return { months, month, rows: month ? audit.rows(month) : [] }; });

// Contact history and pastoral care.
route('GET', '/api/care', (b, p, q) => ({ entries: care.entries({ contact: q.get('contact') || undefined }), followUps: care.followUps(), kinds: CARE_KINDS }));
route('POST', '/api/care', (b) => care.save(b, b.originalId));
route('POST', '/api/care/:id/done', (b, p) => care.setDone(decodeURIComponent(p.id), b.done !== false));
route('DELETE', '/api/care/:id', (b, p) => { care.remove(decodeURIComponent(p.id)); return { ok: true }; });

// Events calendar, sign-ups, check-in and the church website.
const publishEvent = async e => {
  if (!e.publish && !e.wp_id) return { published: false };
  try {
    if (!e.publish) { await wordpress.unpublishEvent(msgConfig(), e.wp_id); events.setWpId(e.id, ''); return { published: false }; }
    const r = await wordpress.publishEvent(msgConfig(), e, store.readSettings().name);
    if (r.id) events.setWpId(e.id, r.id);
    return { published: true, url: r.url };
  } catch (err) { return { published: false, warning: `Saved, but not put on the website: ${err.message}` }; }
};
route('GET', '/api/events', (b, p, q) => {
  const from = q.get('from'), to = q.get('to'), entity = q.get('entity') || 'main';
  return { events: from && to ? events.between(from, to, entity) : events.all(entity), categories: store.readSettings().event_categories || [], website: entity === 'main' && !!(msgConfig().wp_url && msgConfig().wp_user && msgConfig().wp_app_password) };
});
route('GET', '/api/events/:id', (b, p) => { const e = events.event(decodeURIComponent(p.id)); if (!e) throw new BookError('Event not found.'); return e; });
route('POST', '/api/events', async (b) => {
  const saved = events.save(b, b.originalId);
  const web = [];
  for (const id of saved.made) { const r = await publishEvent(events.event(id)); if (r.warning) { web.push(r.warning); break; } }
  return { ...events.event(saved.id), made: saved.made, warning: web[0] || '' };
});
route('DELETE', '/api/events/:id', async (b, p) => {
  const e = events.remove(decodeURIComponent(p.id));
  if (e.wp_id) { try { await wordpress.unpublishEvent(msgConfig(), e.wp_id); } catch (err) { return { ok: true, warning: `Deleted here, but still on the website: ${err.message}` }; } }
  return { ok: true };
});
// Calendars from other programs, as .ics files chosen on this computer.
route('POST', '/api/events/import-ics', (b) => importIcs(events, b.text, { category: b.category, program: b.program, entity: b.entity }));
// Astrological Calendar: astronomical events, planetary hours and periods, the officers' natal charts, and dates found for
// a purpose and approved onto the Events Calendar.
const astrology = new Astrology(events, () => council());
route('GET', '/api/astrology', (b, p, q) => astrology.state(q.get('month') || astrology.months().find(m => m === today().slice(0, 7)) || astrology.months()[0], q.get('entity') || 'main'));
route('GET', '/api/astrology/day', (b, p, q) => astrology.day(q.get('date'), Number(q.get('anchor') ?? 6)));
route('POST', '/api/astrology/recommend', (b) => astrology.recommend({ ...b, entity: String(b.entity || 'main') }));
route('POST', '/api/astrology/approve', (b) => astrology.approve({ ...b, entity: String(b.entity || 'main') }));
route('POST', '/api/astrology/cancel', (b) => astrology.cancel(b, String(b.entity || 'main')));
route('POST', '/api/astrology/convene', (b) => astrology.convene(b, String(b.entity || 'main')));
route('POST', '/api/astrology/review', (b) => astrology.review(b, String(b.entity || 'main')));
route('POST', '/api/astrology/proposal-approve', (b) => astrology.approveProposal(b, String(b.entity || 'main')));
route('POST', '/api/astrology/proposal-dismiss', (b) => astrology.dismissProposal(b, String(b.entity || 'main')));
route('POST', '/api/events/:id/register', (b, p) => events.register(decodeURIComponent(p.id), b));
route('POST', '/api/events/:id/unregister', (b, p) => events.unregister(decodeURIComponent(p.id), Number(b.index)));
route('POST', '/api/events/:id/checkin', (b, p) => events.checkIn(decodeURIComponent(p.id), Number(b.index), b.on !== false));
route('POST', '/api/events/:id/checkin-member', (b, p) => events.checkInMember(decodeURIComponent(p.id), b.member_id));
route('POST', '/api/events/:id/publish', async (b, p) => {
  const e = events.event(decodeURIComponent(p.id));
  if (!e) throw new BookError('Event not found.');
  if (e.entity !== 'main') throw new BookError('Only the church\'s events go on the website.');
  const r = await wordpress.publishEvent(msgConfig(), e, store.readSettings().name);
  if (r.id) events.setWpId(e.id, r.id);
  return { ...events.event(e.id), url: r.url };
});

// Messages: texts and emails, reminders, and birthday and anniversary wishes.
const secretFlags = () => {
  const c = msgConfig();
  return { twilio_sid: c.twilio_sid || '', twilio_from: c.twilio_from || '', twilio_service: c.twilio_service || '', twilio_token_set: !!c.twilio_token,
    smtp_host: c.smtp_host || '', smtp_port: c.smtp_port || '', smtp_security: c.smtp_security || '', smtp_user: c.smtp_user || '', smtp_from: c.smtp_from || '', smtp_from_name: c.smtp_from_name || '', smtp_pass_set: !!c.smtp_pass,
    wp_url: c.wp_url || '', wp_user: c.wp_user || '', wp_app_password_set: !!c.wp_app_password, wp_drma_key_set: !!c.wp_drma_key,
    chat_webhook_set: !!c.chat_webhook, chat_app: c.chat_webhook ? chatKind(c.chat_webhook) : '', ready: messages.ready() };
};
route('GET', '/api/messages', () => ({ log: messages.log().slice(0, 200), ready: messages.ready(), settings: messages.settings(), upcoming: messages.upcoming(30), households: [...new Set(books.contacts().map(c => c.household).filter(Boolean))].sort() }));
route('GET', '/api/messages/:id', (b, p) => { const m = messages.entry(decodeURIComponent(p.id)); if (!m) throw new BookError('Message not found.'); return m; });
route('POST', '/api/messages/preview', (b) => {
  const list = messages.recipients(b.to);
  const text = list.filter(r => r.mobile && !r.no_texts).length, email = list.filter(r => r.email && !r.no_email).length;
  return { total: list.length, text, email, none: list.filter(r => !(r.mobile && !r.no_texts) && !(r.email && !r.no_email)).map(r => r.name) };
});
route('POST', '/api/messages/send', (b) => messages.send({ channel: b.channel, subject: String(b.subject || ''), body: String(b.body || ''), to: b.to, title: b.title, news: !!b.news, chat: !!b.chat }));
// Prayer requests from the members app on the website, into the Care Log.
const fetchPrayers = () => pullPrayers(msgConfig, books, care);
route('POST', '/api/care/pull-prayers', async () => {
  if (!messages.ready().app) throw new BookError('The members app is not connected yet. Add the site address and DRMA connection key in Messages, Set up.');
  return { added: await fetchPrayers() };
});
route('POST', '/api/messaging/app-test', async () => {
  const r = await wordpress.appPing(msgConfig());
  return { ok: true, name: r.name, app: r.app, events_calendar: r.events_calendar };
});
route('POST', '/api/messages/run', async () => ({ sent: (await messages.tick()).length + (await tasks.sendReminders()).length }));
route('GET', '/api/messaging/config', () => secretFlags());
route('POST', '/api/messaging/config', (b) => {
  const raw = rawConfig(), c = { ...(raw.messaging || {}) };
  for (const k of ['twilio_sid', 'twilio_from', 'twilio_service', 'smtp_host', 'smtp_port', 'smtp_security', 'smtp_user', 'smtp_from', 'smtp_from_name', 'wp_url', 'wp_user']) if (b[k] !== undefined) c[k] = String(b[k]).trim();
  // Passwords are only replaced when a new one is typed; "clear" removes it.
  for (const k of ['twilio_token', 'smtp_pass', 'wp_app_password', 'wp_drma_key', 'chat_webhook']) { if (b[k] === 'clear') delete c[k]; else if (b[k]) c[k] = String(b[k]).trim(); }
  saveConfig({ ...raw, messaging: c });
  return secretFlags();
});
route('POST', '/api/messaging/test', async (b) => {
  const c = msgConfig();
  if (b.channel === 'chat') { const r = await postChat(c, `Test from DRMA™ for ${store.readSettings().name || 'your church'}. Officer tasks and messages will be posted here.`); return { ok: true, app: r.app }; }
  if (b.channel === 'text') { await sendText(c, b.to, `Test message from DRMA™ for ${store.readSettings().name || 'your church'}.`); return { ok: true }; }
  const [r] = await sendEmails(c, [{ to: String(b.to || ''), subject: 'DRMA™ test email', text: `Test email from DRMA™ for ${store.readSettings().name || 'your church'}. Email is working.` }]);
  if (!r.ok) throw new BookError(r.error);
  return { ok: true };
});

// Officer tasks: given to officers and directors, with email and team chat notices and reminders.
route('GET', '/api/tasks', () => ({ tasks: tasks.all(), statuses: TASK_STATUSES, priorities: TASK_PRIORITIES, ready: tasks.ready(),
  officers: org.officers().filter(o => o.current).map(o => ({ id: o.id, display: o.display, title: o.title, entity: o.entity, person: o.person, email: o.email_shown, chat_id: o.chat_id || '' })) }));
route('POST', '/api/tasks', (b) => tasks.save(b, b.originalId));
route('POST', '/api/tasks/:id/update', (b, p) => tasks.addUpdate(decodeURIComponent(p.id), b));
route('POST', '/api/tasks/:id/notify', async (b, p) => { const x = tasks.task(decodeURIComponent(p.id)); if (!x) throw new BookError('Task not found.'); return { sent: await tasks.notify(x, 'reminder' === b.why ? 'reminder' : 'new') }; });
route('DELETE', '/api/tasks/:id', (b, p) => { tasks.remove(decodeURIComponent(p.id)); return { ok: true }; });

// Volunteers.
route('GET', '/api/volunteers', (b, p, q) => ({ shifts: vol.shifts(), volunteers: vol.volunteers(), hours: vol.hours({ from: q.get('from') || undefined, to: q.get('to') || undefined }) }));
route('POST', '/api/volunteers/shifts', (b) => vol.saveShift(b, b.originalId));
route('DELETE', '/api/volunteers/shifts/:id', (b, p) => { vol.deleteShift(decodeURIComponent(p.id)); return { ok: true }; });
route('POST', '/api/volunteers/shifts/:id/signup', (b, p) => vol.signUp(decodeURIComponent(p.id), b.contact));
route('POST', '/api/volunteers/shifts/:id/drop', (b, p) => vol.drop(decodeURIComponent(p.id), b.contact));
route('POST', '/api/volunteers/shifts/:id/record', (b, p) => vol.record(decodeURIComponent(p.id), b.rows));
route('POST', '/api/volunteers/clearance/:id', (b, p) => vol.saveClearance(decodeURIComponent(p.id), b));

// Bank reconciliation.
route('GET', '/api/recon', () => recon.list().map(r => { const d = recon.detail(r.id); return { id: d.id, account: d.account, account_name: d.account_name, entity: d.entity, statement_date: d.statement_date, statement_balance: d.statement_balance, difference: d.difference, status: d.status, unmatched: d.unmatched }; }));
route('POST', '/api/recon', (b) => recon.detail(recon.start(b).id));
route('GET', '/api/recon/:id', (b, p) => recon.detail(decodeURIComponent(p.id)));
route('POST', '/api/recon/:id', (b, p) => recon.update(decodeURIComponent(p.id), b));
route('POST', '/api/recon/:id/import', (b, p) => recon.importStatement(decodeURIComponent(p.id), parseCSV(b.csv || '')));
route('POST', '/api/recon/:id/match', (b, p) => recon.match(decodeURIComponent(p.id), b.index, b.key || ''));
route('POST', '/api/recon/:id/add-entry', (b, p) => recon.addEntry(decodeURIComponent(p.id), b.index, b));
route('POST', '/api/recon/:id/finish', (b, p) => recon.finish(decodeURIComponent(p.id)));
route('POST', '/api/recon/:id/reopen', (b, p) => recon.reopen(decodeURIComponent(p.id)));
route('DELETE', '/api/recon/:id', (b, p) => { recon.remove(decodeURIComponent(p.id)); return { ok: true }; });

route('GET', '/api/payroll', () => ({ employees: ops.employees(), runs: ops.runs(), types: WORKER_TYPES, periods: Object.keys(PERIODS) }));
route('POST', '/api/payroll/employees', (b) => ops.saveEmployee(b, b.originalId));
route('DELETE', '/api/payroll/employees/:id', (b, p) => { ops.deleteEmployee(decodeURIComponent(p.id)); return { ok: true }; });
route('POST', '/api/payroll/runs', (b) => ops.saveRun(b, b.originalId));
route('POST', '/api/payroll/runs/:id/post', (b, p) => ops.postRun(decodeURIComponent(p.id)));
route('POST', '/api/payroll/runs/:id/void', (b, p) => ops.voidRun(decodeURIComponent(p.id)));
route('DELETE', '/api/payroll/runs/:id', (b, p) => { ops.deleteRun(decodeURIComponent(p.id)); return { ok: true }; });
route('GET', '/api/payroll/summary', (b, p, q) => ops.payrollSummary(q.get('year') || today().slice(0, 4), q.get('entity') || undefined));

// ---------- tax filings ----------
const { Refunds } = require('./lib/refunds');
const refunds = new Refunds(store, books);
route('GET', '/api/refunds', (b, p, q) => refunds.get(q.get('year') || String(Number(today().slice(0, 4)) - 1), q.get('entity') || 'main'));
route('POST', '/api/refunds', (b) => refunds.save(b));
route('GET', '/api/tax', () => ({ forms: Object.entries(TAX_FORMS).map(([k, f]) => ({ form: k, title: f.title, year: f.year, lines: f.lines.length })), filings: ops.filings() }));
route('GET', '/api/tax/:form', (b, p, q) => ops.taxWorksheet(decodeURIComponent(p.form), q.get('year') || today().slice(0, 4), q.get('entity') || undefined, q.get('copy') || 1));
route('POST', '/api/tax/line', (b) => ops.setTaxLine(b.form, b.account, b.line));
route('POST', '/api/tax/entry', (b) => ops.setTaxEntry(b));
route('POST', '/api/tax/filings', (b) => ops.saveFiling(b));
route('GET', '/api/gaap-filings', () => ops.gaapFilings());
route('POST', '/api/gaap-filings', (b) => ops.saveGaapFiling(b));
route('DELETE', '/api/gaap-filings/:id', (b, p) => ops.deleteGaapFiling(decodeURIComponent(p.id)));
route('GET', '/api/gaap-filings/books', (b, p, q) => ops.gaapBooks(q.get('form'), q.get('year') || today().slice(0, 4), q.get('entity') || undefined));

// ---------- compliance calendar ----------
route('GET', '/api/compliance', () => ops.compliance());
route('POST', '/api/compliance', (b) => ops.saveCompliance(b, b.originalId));
route('POST', '/api/compliance/:id/done', (b, p) => ops.completeCompliance(decodeURIComponent(p.id), b.date, b.undo));
route('DELETE', '/api/compliance/:id', (b, p) => { ops.deleteCompliance(decodeURIComponent(p.id)); return { ok: true }; });

route('GET', '/api/kit', (b, p, q, user) => ({ folders: kit.folders(), documents: kit.documents().map(d => !user || user.role === 'owner' ? { ...d, abs: store.safe(d.path) } : d), roots: kit.roots().map(r => ({ id: r.id, label: r.label, type: r.type || '', folders: (r.kit && r.kit.folders || []).filter(f => !f.includes('/')) })) }));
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
  // Backups name files from the top of the vault; older ones from inside the app folder.
  const fromVault = entries.some(e => e.name.startsWith(store.appFolder + '/')) || entries.some(e => e.name.startsWith('~/'));
  fs.mkdirSync(store.p('Backups'), { recursive: true });
  fs.writeFileSync(store.p('Backups', `before-restore-${Date.now()}.zip`), backupZip());
  let n = 0;
  for (const e of entries) {
    const rel = e.name;
    if (!rel || rel.endsWith('/') || rel.split('/').some(s => s === '..')) continue;
    const full = fromVault ? store.safe('~/' + rel.replace(/^~\//, '')) : store.safe(rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, e.data); n++;
  }
  return { restored: n };
});

function send(res, code, body, type = 'application/json', extra = {}) {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

// ---------- Exports: saved into the exports folder on this computer, never handed to the browser ----------
// The browser's download goes wherever Windows puts it (often a cloud-synced Downloads folder). Instead, DRMA writes each
// export into its own exports folder and says where. The old /export and ?download addresses no longer send files.
function exportFor(pathname, url) {
    const exp = pathname.match(/^\/export\/(\w+)\.csv$/);
    if (exp && EXPORTS[exp[1]]) { const en = url && url.searchParams.get('entity'); return { name: `${exp[1]}${en && en !== 'main' ? '-' + fileSafe(en) : ''}-${today()}.csv`, data: Buffer.from('﻿' + EXPORTS[exp[1]](en || '')) }; }
    if (pathname === '/export/calendar.ics') return { name: `calendar-${today()}.ics`, data: Buffer.from(legal.ics()) };
    if (pathname === '/export/backup.zip') return { name: `drma-backup-${today()}.zip`, data: backupZip() };
    // Calendar file of compliance due dates, for Thunderbird, Outlook, Apple Calendar or Google Calendar.
    if (pathname === '/export/compliance.ics') {
      const ids = url.searchParams.get('id') ? url.searchParams.getAll('id') : null;
      return { name: `${ids && ids.length === 1 ? fileSafe(ids[0]) : 'compliance-calendar'}.ics`, data: Buffer.from(ops.ics(ids)) };
    }
    // Members for printing ID cards in IDCreator (or any badge maker): a spreadsheet plus each person's photo.
    if (pathname === '/export/id-cards.zip') {
      const s = store.readSettings();
      const status = url.searchParams.get('status') || '';
      const people = books.contacts().filter(c => c.member_id && !['vendor', 'customer', 'organization'].includes(c.kind) && (!status || c.membership_status === status));
      const files = [], used = new Set();
      const rows = people.map(c => {
        let photo = '';
        const src = c.photo ? store.safe(c.photo) : '';
        if (src && fs.existsSync(src)) {
          photo = `${fileSafe(c.member_id)}${path.extname(src).toLowerCase()}`;
          if (!used.has(photo)) { used.add(photo); files.push({ name: `photos/${photo}`, data: fs.readFileSync(src) }); }
        }
        const parts = c.name.trim().split(/\s+/);
        return { 'Member ID': c.member_id, 'First Name': parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0], 'Last Name': parts.length > 1 ? parts[parts.length - 1] : '', 'Full Name': c.name,
          Title: c.roles || '', Membership: c.membership_status || '', 'Member Since': c.member_since || '', Household: c.household || '', Email: c.email || '', Phone: c.mobile || c.phone || '',
          Birthday: c.birthday || '', Photo: photo, 'QR Code': c.member_id, Organization: s.name || '' };
      });
      const cols = ['Member ID', 'First Name', 'Last Name', 'Full Name', 'Title', 'Membership', 'Member Since', 'Household', 'Email', 'Phone', 'Birthday', 'Photo', 'QR Code', 'Organization'];
      files.unshift({ name: 'members.csv', data: Buffer.from('\ufeff' + toCSV(cols, rows)) });
      files.push({ name: 'README.txt', data: Buffer.from(`ID card data from DRMA(TM), ${today()}.\r\n\r\nmembers.csv has one row per member. The Photo column names the file in the photos folder.\r\nThe QR Code column holds the Member ID: point a QR code on your card design at that column, and the card can be scanned to check in at events.\r\n${people.length - files.filter(f => f.name.startsWith('photos/')).length} member(s) have no photo yet.\r\n`) });
      return { name: `id-cards-${today()}.zip`, data: createZip(files) };
    }
    if (pathname === '/export/kit.zip') {
      const folder = url.searchParams.get('folder') || '';
      return { name: `${fileSafe((folder || 'Corporate Kit').replace(/\//g, ' - '))}-${today()}.zip`, data: kit.exportZip(folder) };
    }
  if (pathname.startsWith('/vault/') && url.searchParams.has('download')) {
    const full = store.safe(pathname.slice(7));
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) throw new BookError('That file was not found.');
    return { name: path.basename(full), data: fs.readFileSync(full) };
  }
  return null;
}
const exportsDir = () => rawConfig().exports_dir || path.join(require('os').homedir(), 'DRMA Exports', fileSafe(path.basename(store.vault)));
function saveExport(name, data, what) {
  const dir = exportsDir(); fs.mkdirSync(dir, { recursive: true });
  const base = fileSafe(String(name || 'export').replace(/[\\/]/g, ' - ')) || 'export';
  const ext = path.extname(base), stem = base.slice(0, base.length - ext.length);
  let file = path.join(dir, base), i = 2;
  while (fs.existsSync(file)) file = path.join(dir, `${stem} (${i++})${ext}`);
  fs.writeFileSync(file, data);
  try { audit.write('export', 'saved', `${what || base} → ${file}`); } catch {}
  return { path: file, folder: dir, name: path.basename(file), synced: security.syncedPlace(dir) };
}
route('GET', '/api/exports/info', () => ({ folder: exportsDir(), synced: security.syncedPlace(exportsDir()), warnings: syncWarnings() }));
route('POST', '/api/exports/save', (b, p, q, user) => {
  const u = new URL(String(b.url || ''), 'http://localhost');
  if (acct.namesOther(acct.visible(user), u.searchParams, null)) throw new BookError('This account may not open that corporation.');
  const out = exportFor(decodeURIComponent(u.pathname), u);
  if (!out) throw new BookError('There is no such export.');
  // check: true builds the export and reports its name and size without writing anything (used by the click-through test).
  if (b.check === true) return { name: out.name, bytes: out.data.length };
  // deliver: true hands the file to the page, which asks where to save it (Save As), instead of writing it to the exports folder.
  if (b.deliver === true) return { id: out.name, name: out.name, type: out.name.endsWith('.zip') ? 'application/zip' : out.name.endsWith('.ics') ? 'text/calendar' : 'text/csv', data: out.data.toString('base64') };
  return saveExport(out.name, out.data, b.label);
});
// Files made in the page itself (a report's CSV, saved filings, council records).
route('POST', '/api/exports/write', b => {
  if (typeof b.data !== 'string' || !b.filename) throw new BookError('Nothing to save.');
  const data = Buffer.from(b.data, 'base64');
  if (data.length > 50e6) throw new BookError('That file is too large.');
  return saveExport(b.filename, data, b.label);
});
// Folders DRMA uses that sit inside OneDrive, Dropbox or another syncing service: their files are uploaded to that company.
function syncWarnings() {
  const places = [['DRMA program folder', __dirname], ['Vault', store.vault], ['Automatic backups', backupDir()], ['Exports', exportsDir()]];
  return places.map(([what, p]) => ({ what, path: p, service: security.syncedPlace(p) })).filter(x => x.service);
}

// The owner's sign-in. The password is set the first time DRMA is opened, and kept (hashed) in the secrets file.
const sessions = new security.Sessions();
const acct = require('./lib/accounts');
const accounts = new acct.Accounts(secrets);
const userOf = req => sessions.user(security.cookie(req, SESSION_COOKIE));
// Every corporation's id, the church ('main') first, and their names, for the sign-in choice.
const allEntityIds = () => ['main', ...books.entities().map(e => e.id)];
const entityName = id => id === 'main' ? (store.readSettings().name || 'The church') : (books.entity(id)?.name || id);
const SESSION_COOKIE = 'drma_session';
const passwordSet = () => !!secrets.read().password_hash;
const signedIn = req => sessions.valid(security.cookie(req, SESSION_COOKIE));
const sessionCookie = t => `${SESSION_COOKIE}=${t}; HttpOnly; SameSite=Strict; Path=/`;
const readBody = async req => { const chunks = []; let size = 0; for await (const c of req) { size += c.length; if (size > 1e5) throw new BookError('Request is too large.'); chunks.push(c); } return parseJson(chunks); };
// A request body that is not valid JSON is the sender's mistake: answer 400, not a server error.
function parseJson(chunks) { if (!chunks.length) return {}; try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new BookError('The request was not valid JSON.'); } }
async function authRoute(req, res, pathname) {
  if (pathname === '/api/auth/status' && req.method === 'GET') return send(res, 200, { setup: !passwordSet(), signed_in: signedIn(req), owner_email: !!accounts.ownerEmail(), name: (() => { try { return store.readSettings().name || ''; } catch { return ''; } })() });
  if (req.method !== 'POST') return send(res, 404, { error: 'Not found' });
  const b = await readBody(req);
  if (pathname === '/api/auth/setup') {
    if (passwordSet()) throw new BookError('A password is already set. Sign in instead.');
    const problem = security.passwordProblem(b.password);
    if (problem) throw new BookError(problem);
    if (b.password !== b.confirm) throw new BookError('The two passwords do not match.');
    secrets.write({ ...secrets.read(), password_hash: security.hashPassword(b.password) });
    if (b.email) try { accounts.setOwnerEmail(b.email); } catch (e) { throw new BookError(e.message); }
    try { audit.write('sign-in', 'password set', 'owner'); } catch {}
    return send(res, 200, { ok: true }, 'application/json', { 'Set-Cookie': sessionCookie(sessions.create({ role: 'owner', email: accounts.ownerEmail(), name: 'Owner', entities: allEntityIds(), ws: 'main' })) });
  }
  if (pathname === '/api/auth/login') {
    if (sessions.locked()) throw new BookError('Too many wrong passwords. Wait ten minutes, then try again.');
    const who = passwordSet() && accounts.verify(b.email, b.password, allEntityIds());
    if (!who) { sessions.failed(); throw new BookError('That email and password do not match an account.'); }
    if (!who.entities.length) throw new BookError('This account has no corporation to open. Ask the owner.');
    // The corporation to open: the one chosen, when this account may open it. With more than one to choose from, ask first.
    const choices = who.entities.map(id => ({ id, name: entityName(id) }));
    if (!b.ws && choices.length > 1) return send(res, 200, { choose: choices });
    const ws = b.ws || choices[0].id;
    if (!who.entities.includes(ws)) throw new BookError('This account may not open that corporation.');
    try { audit.write('sign-in', 'signed in', `${acct.ROLE_LABELS[who.role]} ${who.email} · ${entityName(ws)}`); } catch {}
    return send(res, 200, { ok: true, ws }, 'application/json', { 'Set-Cookie': sessionCookie(sessions.create({ ...who, ws })) });
  }
  if (pathname === '/api/auth/logout') {
    sessions.end(security.cookie(req, SESSION_COOKIE));
    return send(res, 200, { ok: true }, 'application/json', { 'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` });
  }
  // The owner, trustees and elders move between the corporations they may open; officers and members stay in the one they chose.
  if (pathname === '/api/auth/workspace') {
    const u = userOf(req);
    if (!u) return send(res, 401, { error: 'Sign in first.' });
    if (!['owner', 'trustee', 'elder'].includes(u.role)) throw new BookError('Sign out and sign in again to open another corporation.');
    const all = u.role === 'owner' ? allEntityIds() : u.entities;
    if (!all.includes(b.ws)) throw new BookError('This account may not open that corporation.');
    u.ws = b.ws;
    return send(res, 200, { ok: true, ws: u.ws });
  }
  if (pathname === '/api/auth/password' && userOf(req) && userOf(req).role !== 'owner') {
    accounts.changePassword(userOf(req).id, b.current, b.password);
    return send(res, 200, { ok: true });
  }
  if (pathname === '/api/auth/password') {
    if (!signedIn(req)) return send(res, 401, { error: 'Sign in first.' });
    if (!security.verifyPassword(b.current, secrets.read().password_hash)) throw new BookError('The current password is not right.');
    const problem = security.passwordProblem(b.password);
    if (problem) throw new BookError(problem);
    if (b.password !== b.confirm) throw new BookError('The two new passwords do not match.');
    secrets.write({ ...secrets.read(), password_hash: security.hashPassword(b.password) });
    sessions.endAll();
    try { audit.write('sign-in', 'password changed', 'owner'); } catch {}
    return send(res, 200, { ok: true }, 'application/json', { 'Set-Cookie': sessionCookie(sessions.create()) });
  }
  return send(res, 404, { error: 'Not found' });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = decodeURIComponent(url.pathname);
  try {
    // Requests must name this computer, and changes must come from DRMA's own pages.
    if (!security.hostAllowed(req, config.port)) return send(res, 403, 'DRMA only answers at http://localhost:' + config.port, 'text/plain');
    if (req.method !== 'GET' && req.method !== 'HEAD' && !security.originAllowed(req, config.port)) return send(res, 403, { error: 'Changes must come from DRMA itself.' });
    if (pathname === '/login') return send(res, 200, fs.readFileSync(path.join(__dirname, 'public', 'login.html')), MIME['.html']);
    if (pathname.startsWith('/api/auth/')) return await authRoute(req, res, pathname);
    if (!signedIn(req)) return pathname.startsWith('/api/') ? send(res, 401, { error: 'Sign in to DRMA.', signin: true }) : send(res, 302, '', 'text/plain', { Location: '/login' });
    // What this person may reach: by role, and only the corporations they may see.
    const user = userOf(req), seen = acct.visible(user);
    if (pathname.startsWith('/api/')) { const no = acct.allowed(user, req.method, pathname); if (no) return send(res, 403, { error: no }); if (acct.namesOther(seen, url.searchParams, null)) return send(res, 403, { error: 'This account may not open that corporation.' }); }
    if (user && user.role !== 'owner' && (pathname.startsWith('/export/') || pathname.startsWith('/vault/'))) return send(res, 403, { error: 'Only the owner can open vault files directly.' });
    // Files are not sent to the browser: exports are saved into the exports folder from inside DRMA.
    if (pathname.startsWith('/export/') || (pathname.startsWith('/vault/') && url.searchParams.has('download')))
      return send(res, 403, { error: 'Exports are saved into your exports folder from inside DRMA, not downloaded. See Guide 6, Activity 6.67.' });
    if (pathname.startsWith('/vault/')) {
      const full = store.safe(pathname.slice(7));
      if (store.isExcluded(full)) return send(res, 404, { error: 'Not found' });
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
          body = parseJson(chunks);
          if (acct.namesOther(seen, null, body)) return send(res, 403, { error: 'This account may not change that corporation\'s records.' });
        }
        let result = await r.fn(body, m.groups || {}, url.searchParams, user);
        if (pathname === '/api/state') result = { ...result, entities: seen ? result.entities.filter(e => seen.includes(e.id)) : result.entities, me: meOf(user) };
        // A member's app needs only the organization's name and look, not its contacts, accounts or files.
        if (pathname === '/api/state' && user && user.role === 'member') { const st = result.settings || {};
          result = { settings: { name: st.name, demonstration: st.demonstration, org_type: st.org_type, accent_color: st.accent_color, logo: st.logo }, config: {}, entities: [], contacts: [], accounts: [], programs: [], funds: [], matters: [], kitRoots: [], kitFolders: [], logos: result.logos, sync_warnings: [], today: result.today, me: result.me }; }
        // Anyone but the owner and trustees sees only their own tokens: the awards made to their name, email, person or officer record.
        if (pathname === '/api/tokens' && user && !['owner', 'trustee'].includes(user.role)) {
          const mine = tokens.summary(tokenNames(user));
          result = { people: mine.people, awards: mine.awards, total: mine.total };
        }
        result = acct.scope(result, seen);
        // Every change is written to the audit log; a failure to log never blocks the change.
        try { audit.record(req.method, pathname, body, result); } catch (e) { console.error('audit log:', e.message); }
        return send(res, 200, strip(result));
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

const backupDir = () => rawConfig().backup_dir || path.join(require('os').homedir(), 'DRMA Backups', fileSafe(path.basename(store.vault)));
excludeOwnFolders();

// Starts the web server. The demonstration (npm run demo) sends no reminders, wishes or messages.
function start() {
  ensureKits();
  // Event reminders and birthday and anniversary wishes go out, and prayer requests from the members app come in, while the app is running: checked shortly after
  // it starts and every 15 minutes. Nothing is sent until texting or email is set up in Settings.
  const run = () => {
    messages.tick().then(d => d.length && console.log(`Sent ${d.length} reminder(s) or wish(es).`)).catch(e => console.error('messages:', e.message));
    tasks.sendReminders().then(d => d.length && console.log(`Sent ${d.length} officer task reminder(s).`)).catch(e => console.error('task reminders:', e.message));
    fetchPrayers().then(a => a.length && console.log(`Added ${a.length} prayer request(s) from the members app.`)).catch(e => console.error('prayer requests:', e.message));
  };
  if (!DEMO) { setTimeout(run, 20000); setInterval(run, 15 * 60000); }
  // A backup zip of the vault's DRMA notes once a day, in the backup folder (Settings: backup_dir in config.json); the newest 30 are kept.
  const backup = () => {
    try { const r = security.dailyBackup(backupDir(), backupZip); if (r.made) { console.log(`Backup saved: ${r.file}`); try { audit.write('backup', 'automatic', path.basename(r.file)); } catch {} } }
    catch (e) { console.error('automatic backup:', e.message); }
  };
  if (!DEMO) { setTimeout(backup, 10000); setInterval(backup, 3 * 3600e3); }
  // Recurring council duties: queue due drafts every minute; draft one automatically when the local AI engine is running.
  if (!DEMO) setInterval(() => { try { const c = council(); c.workflow.tick(); c.workflow.worker().catch(e => console.error('duties:', e.message)); } catch (e) { console.error('duties:', e.message); } }, 60000);
  process.on('exit', () => { try { ai.process?.kill(); } catch {} });
  server.listen(config.port, '127.0.0.1', () => {
    console.log(`DRMA™ is running at http://localhost:${config.port}`);
    console.log(`Vault folder: ${path.join(store.vault, store.appFolder)}`);
    if (DEMO) console.log('Demonstration mode: fictional records only. Your own vault and settings are not used.');
  });
}
if (require.main === module) start();
module.exports = { start, server, secrets, sessions, council, ai, books, store, kit, org, ops, legal, citator, parseCSV };
