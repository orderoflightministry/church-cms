// First-run content for a new vault: settings, a church chart of accounts,
// funds, corporate kit folders and an Obsidian home note.
const fs = require('fs');
const { writeNote } = require('./yaml');

const ACCOUNTS = [
  ['1000', 'Operating Checking', 'asset', 'Cash', 'bank'],
  ['1010', 'Savings', 'asset', 'Cash', 'bank'],
  ['1020', 'Petty Cash', 'asset', 'Cash', 'bank'],
  ['1100', 'Accounts Receivable', 'asset', 'Receivables', 'receivable'],
  ['1200', 'Prepaid Expenses', 'asset', 'Other Current Assets'],
  ['1500', 'Land and Buildings', 'asset', 'Fixed Assets'],
  ['1510', 'Furniture and Equipment', 'asset', 'Fixed Assets'],
  ['1590', 'Accumulated Depreciation', 'asset', 'Fixed Assets'],
  ['1050', 'Client Trust Account', 'asset', 'Cash', 'trust'],
  ['1300', 'Due From Related Entities', 'asset', 'Other Current Assets'],
  ['1400', 'Inventory', 'asset', 'Other Current Assets'],
  ['1410', 'Kitchen Inventory', 'asset', 'Other Current Assets'],
  ['1420', 'Farm Inventory', 'asset', 'Other Current Assets'],
  ['2000', 'Accounts Payable', 'liability', 'Current Liabilities', 'payable'],
  ['2050', 'Client Trust Funds Held', 'liability', 'Current Liabilities', 'trust_liability'],
  ['2100', 'Payroll Liabilities', 'liability', 'Current Liabilities'],
  ['2200', 'Accrued Expenses', 'liability', 'Current Liabilities'],
  ['2300', 'Deferred Revenue', 'liability', 'Current Liabilities'],
  ['2110', 'Federal Income Tax Withheld', 'liability', 'Current Liabilities'],
  ['2120', 'Social Security and Medicare Payable', 'liability', 'Current Liabilities'],
  ['2130', 'State Income Tax Withheld', 'liability', 'Current Liabilities'],
  ['2140', 'Federal Unemployment (FUTA) Payable', 'liability', 'Current Liabilities'],
  ['2150', 'State Unemployment (SUTA) Payable', 'liability', 'Current Liabilities'],
  ['2400', 'Due To Related Entities', 'liability', 'Current Liabilities'],
  ['2500', 'Mortgage Payable', 'liability', 'Long-Term Liabilities'],
  ['3000', 'Net Assets Without Donor Restrictions', 'equity', 'Net Assets'],
  ['3100', 'Net Assets With Donor Restrictions', 'equity', 'Net Assets'],
  ['3900', 'Opening Balance Equity', 'equity', 'Net Assets'],
  ['4000', 'Tithes and Offerings', 'revenue', 'Contributions'],
  ['4010', 'Designated Gifts', 'revenue', 'Contributions'],
  ['4100', 'Building Fund Contributions', 'revenue', 'Contributions'],
  ['4200', 'Missions Contributions', 'revenue', 'Contributions'],
  ['4050', 'In-Kind Contributions', 'revenue', 'Contributions'],
  ['4300', 'Facility Rental Income', 'revenue', 'Program and Other Income'],
  ['4400', 'Event and Program Income', 'revenue', 'Program and Other Income'],
  ['4450', 'Professional Service Fees', 'revenue', 'Program and Other Income'],
  ['4460', 'Reimbursed Matter Expenses', 'revenue', 'Program and Other Income'],
  ['4500', 'Interest Income', 'revenue', 'Program and Other Income'],
  ['4600', 'Kitchen and Food Service Sales', 'revenue', 'Enterprise Income'],
  ['4700', 'Farm Produce Sales', 'revenue', 'Enterprise Income'],
  ['4900', 'Other Income', 'revenue', 'Program and Other Income'],
  ['5000', 'Pastoral Salaries', 'expense', 'Personnel'],
  ['5010', 'Staff Salaries and Wages', 'expense', 'Personnel'],
  ['5020', 'Payroll Taxes', 'expense', 'Personnel'],
  ['5030', 'Benefits and Housing Allowance', 'expense', 'Personnel'],
  ['5035', 'Clergy Housing Allowance', 'expense', 'Personnel'],
  ['5040', 'Contract Labor (1099)', 'expense', 'Personnel'],
  ['5100', 'Utilities', 'expense', 'Facilities'],
  ['5110', 'Rent and Mortgage Interest', 'expense', 'Facilities'],
  ['5120', 'Repairs and Maintenance', 'expense', 'Facilities'],
  ['5130', 'Insurance', 'expense', 'Facilities'],
  ['5200', 'Worship and Music', 'expense', 'Ministry'],
  ['5210', 'Children and Youth Ministry', 'expense', 'Ministry'],
  ['5220', 'Outreach and Missions', 'expense', 'Ministry'],
  ['5300', 'Office Supplies', 'expense', 'Administration'],
  ['5310', 'Software and Subscriptions', 'expense', 'Administration'],
  ['5320', 'Professional Fees', 'expense', 'Administration'],
  ['5330', 'Bank Fees', 'expense', 'Administration'],
  ['5400', 'Benevolence', 'expense', 'Ministry'],
  ['5500', 'Kitchen Food and Supplies', 'expense', 'Enterprises'],
  ['5510', 'Farm Seed, Feed and Supplies', 'expense', 'Enterprises'],
  ['5520', 'Farm Equipment and Fuel', 'expense', 'Enterprises'],
  ['5530', 'Food Waste and Spoilage', 'expense', 'Enterprises'],
  ['5600', 'Project Costs', 'expense', 'Projects'],
  ['5900', 'Depreciation Expense', 'expense', 'Facilities'],
];

const FUNDS = [
  ['general', 'General Fund', 'unrestricted', 'Day-to-day operations.', '4000'],
  ['building', 'Building Fund', 'restricted', 'Gifts given for buildings and capital projects.', '4100'],
  ['missions', 'Missions Fund', 'restricted', 'Gifts designated for missions.', '4200'],
  ['benevolence', 'Benevolence Fund', 'restricted', 'Gifts designated for helping people in need.', '4010'],
];

const PROGRAMS = [
  ['worship', 'Worship and Music', 'ministry'],
  ['children', 'Children\'s Ministry', 'ministry'],
  ['youth', 'Youth Ministry', 'ministry'],
  ['outreach', 'Outreach and Evangelism', 'ministry'],
  ['missions', 'Missions', 'mission'],
  ['kitchen', 'Kitchen', 'enterprise'],
  ['farm', 'Farm', 'enterprise'],
  ['building-project', 'Building Project', 'project'],
];

const KITCHEN_FOLDERS = ['SOPs', 'Recipes', 'Inventory Management', 'Waste Log', 'Portion Controls', 'Health Permits and Food Certification Cards'];

// Starter compliance calendar. Dates are the usual U.S. due dates; confirm each against current IRS and state rules.
const COMPLIANCE = [
  ['Form 941 quarterly payroll tax return', 'quarterly', '01-31,04-30,07-31,10-31', 'Federal', 'File Form 941 for the quarter that just ended (only if you have W-2 employees).'],
  ['Payroll tax deposits', 'monthly', '15', 'Federal', 'Deposit withheld income tax, Social Security and Medicare by the 15th for monthly depositors.'],
  ['W-2 and W-3 to employees and SSA', 'annually', '01-31', 'Federal', 'Give W-2s to employees and file W-2s with Form W-3.'],
  ['1099-NEC to contractors and IRS', 'annually', '01-31', 'Federal', 'Send 1099-NEC to contractors paid at or above the reporting threshold and file with the IRS.'],
  ['Form 940 annual federal unemployment (FUTA)', 'annually', '01-31', 'Federal', 'Churches are generally exempt from FUTA; file if a sub-corporation is not.'],
  ['Year-end giving statements', 'annually', '01-31', 'Donors', 'Send contribution acknowledgments for the prior year.'],
  ['Form 990-T unrelated business income (kitchen, farm sales)', 'annually', '05-15', 'Federal', 'Due the 15th day of the 5th month after year end if gross unrelated business income is $1,000 or more.'],
  ['Form 990 / 990-EZ / 990-N for sub-corporations', 'annually', '05-15', 'Federal', 'Churches are exempt from filing Form 990; separately incorporated non-church entities may not be. 990-N if gross receipts are normally $50,000 or less; 990-EZ under $200,000 in receipts and $500,000 in assets; Form 990 otherwise. Due the 15th day of the 5th month after the fiscal year ends. https://www.irs.gov/charities-non-profits/form-990-series-which-forms-do-exempt-organizations-file-filing-phase-in'],
  ['Form 1120 for for-profit subsidiaries', 'annually', '04-15', 'Federal', 'Calendar-year C corporations file by April 15.'],
  ['State annual report', 'annually', '03-31', 'State', 'File the annual report with the Secretary of State for each entity. Change the date to your state\'s deadline. California corporations file a Statement of Information (SI-100) every two years instead; a California nonprofit sub-corporation gets its own reminders when it is added.'],
  ['State sales tax return (kitchen and farm sales)', 'quarterly', '01-20,04-20,07-20,10-20', 'State', 'If you collect sales tax. Change dates to your state\'s schedule.'],
  ['State unemployment (SUTA) report', 'quarterly', '01-31,04-30,07-31,10-31', 'State', 'If your state requires it for your employees.'],
  ['Clergy housing allowance resolution', 'annually', '12-15', 'Governance', 'Board adopts next year\'s housing allowance before January 1.'],
  ['Annual board meeting and officer elections', 'annually', '01-15', 'Governance', 'Hold the annual meeting, record minutes and update the officer roster.'],
  ['Conflict of interest statements', 'annually', '01-31', 'Governance', 'Collect signed statements from officers and directors.'],
  ['Property tax exemption check', 'annually', '02-15', 'Local', 'In California, exemption claims are filed with the county assessor by February 15 (Revenue and Taxation Code 255). A religious exemption, once granted, stays in effect until the property changes hands or is no longer used for religious purposes; tell the assessor by February 15 if it no longer qualifies (RTC 257(c)). The welfare exemption needs an Organizational Clearance Certificate from the Board of Equalization (RTC 254.6). https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=RTC&sectionNum=257.'],
  ['Insurance policy review and renewal', 'annually', '07-01', 'Risk', 'Review property, liability, auto and directors and officers coverage.'],
  ['Kitchen health permit renewal', 'annually', '12-31', 'Kitchen', 'Renew the food service health permit.'],
  ['Food handler and manager certification cards', 'annually', '06-30', 'Kitchen', 'Check expiration dates on food handler and certified food manager cards.'],
];

const FOLDERS = ['Events', 'Messages', 'Journal', 'Receipts', 'Budgets', 'Bank Reconciliations', 'Volunteers/Shifts', 'Care Log', 'Invoices', 'Bills', 'Contacts', 'Reports', 'Assets/Logos', 'Entities', 'Programs', 'Giving', 'Pledges', 'Officers', 'Inventory/Kitchen', 'Inventory/Farm', 'Payroll/Employees', 'Payroll/Runs', 'Tax Filings', 'Compliance', 'Assets/Photos', 'Matters', 'Time', 'Trust', 'Calendar', 'Citator',
  ...KITCHEN_FOLDERS.map(f => `Corporate Kit/Kitchen/${f}`)];

const KIT_FOLDERS = [
  'Articles of Incorporation', 'Bylaws', 'Board Minutes', 'Resolutions', 'IRS and Tax Exemption',
  'State Filings', 'Officers and Directors', 'Policies', 'Contracts and Leases', 'Insurance', 'Property and Deeds',
];

const SETTINGS = {
  name: 'Your Organization',
  legal_name: 'Your Organization, Inc.',
  ein: '',
  address: '123 Main Street',
  city_state_zip: 'Anytown, ST 00000',
  phone: '',
  email: '',
  website: '',
  logo: '',
  accent_color: '#a8854a',
  currency_symbol: '$',
  fiscal_year_start: '01-01',
  invoice_prefix: 'INV-',
  bill_prefix: 'BILL-',
  journal_prefix: 'JE-',
  next_invoice_number: 1,
  next_bill_number: 1,
  next_journal_number: 1,
  default_terms_days: 30,
  invoice_footer: 'Thank you for your support of our ministry.',
  require_fund_balance: false,
  categories: ['Worship', 'Children', 'Youth', 'Missions', 'Outreach', 'Facilities', 'Administration', 'Events'],
  document_categories: ['Governance', 'Finance', 'Legal', 'Tax', 'Property', 'HR', 'Insurance'],
};

function accountBody(store, a) {
  return `# ${a.code} ${a.name}\n\nType: ${a.type} · Group: ${a.group}\n\nEvery journal entry that uses this account links here, so the backlinks pane lists its activity.\n`;
}

function install(store) {
  const w = (rel, data, body) => {
    const f = store.p(...rel.split('/'));
    // In a numbered vault, mark DRMA™'s notes so they are told apart from the user's own notes in shared folders.
    if (store.layout && !rel.startsWith('Settings/')) data = { ...data, drma: rel.split('/').slice(0, -1).join('/') };
    fs.mkdirSync(require('path').dirname(f), { recursive: true });
    fs.writeFileSync(f, writeNote(data, body));
  };
  // A numbered vault starts at the current version: there is nothing older to upgrade, and the shared folders
  // (people, projects) hold the user's own notes, which the upgrade steps must not touch.
  w('Settings/Organization.md', store.layout ? { ...SETTINGS_V2, ...SETTINGS_V3, ...SETTINGS, schema_version: 4 } : SETTINGS, '# Organization settings\n\nEdited from the app\'s Settings page. You can also edit these properties here in Obsidian.\n');
  for (const [code, name, type, group, role] of ACCOUNTS) {
    const a = { id: code, code, name, type, group, role: role || '', active: true, description: '' };
    w(`Accounts/${code} ${name}.md`, { ...a, tags: ['church-cms/account'] }, accountBody(store, a));
  }
  for (const [id, name, restriction, description, revenue_account] of FUNDS) {
    w(`Funds/${name}.md`, { id, name, restriction, revenue_account, description, active: true, tags: ['church-cms/fund'] }, `# ${name}\n\n${description}\n`);
  }
  if (store.layout) {
    COMPLIANCE.forEach(([title, frequency, due, area, notes], i) => w(`Compliance/${title.replace(/[\\/:*?"<>|#^\[\]]/g, '-')}.md`,
      { id: `c${String(i + 1).padStart(3, '0')}`, title, frequency, due, area, entity: 'main', remind_days: 14, start: new Date().toISOString().slice(0, 10), owner_email: '', notes, active: true, completed: [], tags: ['church-cms/compliance'] }, `# ${title}\n\n${notes}\n`));
    for (const [id, name, kind] of PROGRAMS) w(`Programs/${name}.md`, { id, name, kind, status: 'active', entity: 'main', leader: '', fund: kind === 'mission' ? 'missions' : kind === 'project' ? 'building' : '', budget: 0, start: '', end: '', goal: '', description: '', tags: ['church-cms/program', `church-cms/${kind}`] }, `# ${name}\n\n## Notes\n\n`);
    upgrade(store, w);
    return homeNumbered(store);
  }
  for (const f of KIT_FOLDERS) fs.mkdirSync(store.p('Corporate Kit', f), { recursive: true });
  upgrade(store, w);
  const base = store.appFolder;
  fs.writeFileSync(store.p('DRMA Home.md'), `# DRMA™

This folder is managed by DRMA™. Every account, fund, journal entry, invoice, bill, contact and corporate kit document is a note you can open, search and link in Obsidian.

- [[${base}/Settings/Organization|Organization settings]]
- Accounts: \`${base}/Accounts\`
- Funds: \`${base}/Funds\`
- Journal: \`${base}/Journal\`
- Invoices: \`${base}/Invoices\`
- Bills: \`${base}/Bills\`
- People: \`${base}/Contacts\`
- Giving batches: \`${base}/Giving\` · Pledges: \`${base}/Pledges\`
- Ministries and projects: \`${base}/Programs\`
- Officers and directors: \`${base}/Officers\`
- Sub-corporations: \`${base}/Entities\`
- Inventory: \`${base}/Inventory\`
- Matters: \`${base}/Matters\` · Time: \`${base}/Time\` · Trust: \`${base}/Trust\` · Calendar: \`${base}/Calendar\` · Citator records: \`${base}/Citator\`
- Corporate kit: \`${base}/Corporate Kit\`
- Saved reports: \`${base}/Reports\`

## Open invoices (needs the Dataview plugin)

\`\`\`dataview
TABLE contact, date, due_date, total, balance, status
FROM "${base}/Invoices"
WHERE status != "paid" AND status != "void" AND status != "draft"
SORT due_date ASC
\`\`\`

## Recent journal entries (needs the Dataview plugin)

\`\`\`dataview
TABLE date, memo, total, status
FROM "${base}/Journal"
SORT date DESC
LIMIT 20
\`\`\`
`);
}

// Brings an existing vault up to the current version without touching user data:
// adds new folders, starter programs and any missing starter accounts.
function upgrade(store, w) {
  w = w || ((rel, data, body) => { const f = store.p(...rel.split('/')); fs.mkdirSync(require('path').dirname(f), { recursive: true }); fs.writeFileSync(f, writeNote(data, body)); });
  upgradeV2(store, w);
  upgradeCases(store, w);
}

function upgradeV2(store, w) {
  w = w || ((rel, data, body) => { const f = store.p(...rel.split('/')); fs.mkdirSync(require('path').dirname(f), { recursive: true }); fs.writeFileSync(f, writeNote(data, body)); });
  const settingsFile = store.p('Settings', 'Organization.md');
  const { readNote } = require('./yaml');
  const note = readNote(fs.readFileSync(settingsFile, 'utf8'));
  const version = Number(note.data.schema_version || 1);
  // A numbered vault's folders are made when something is saved there; only the app's own are made up front.
  for (const d of FOLDERS) if (!store.layout || !store.mapped(d)) fs.mkdirSync(store.p(...d.split('/')), { recursive: true });
  if (store.layout) churchKit(store);
  if (version >= 4) return;
  // Add any starter accounts this version introduced; never touches accounts that exist.
  const have = new Set(fs.readdirSync(store.p('Accounts')).map(f => f.split(' ')[0]));
  for (const [code, name, type, group, role] of ACCOUNTS) {
    if (have.has(code)) continue;
    const a = { id: code, code, name, type, group, role: role || '', active: true, description: '' };
    w(`Accounts/${code} ${name}.md`, { ...a, tags: ['church-cms/account'] }, accountBody(store, a));
    have.add(code);
  }
  if (version < 2) upgradeTo2(store, w, have);
  // Version 4 adds only accounts (kitchen and farm inventory, in-kind gifts), done above.
  if (version >= 3) { const cur = readNote(fs.readFileSync(settingsFile, 'utf8')); fs.writeFileSync(settingsFile, writeNote({ ...cur.data, schema_version: 4 }, cur.body)); return; }
  // Version 3: compliance calendar and member IDs for people already on file.
  if (!fs.readdirSync(store.p('Compliance')).some(f => f.endsWith('.md'))) {
    COMPLIANCE.forEach(([title, frequency, due, area, notes], i) => w(`Compliance/${title.replace(/[\\/:*?"<>|#^\[\]]/g, '-')}.md`,
      { id: `c${String(i + 1).padStart(3, '0')}`, title, frequency, due, area, entity: 'main', remind_days: 14, start: new Date().toISOString().slice(0, 10), owner_email: '', notes, active: true, completed: [], tags: ['church-cms/compliance'] }, `# ${title}\n\n${notes}\n`));
  }
  let next = 1;
  const people = fs.existsSync(store.p('Contacts')) ? fs.readdirSync(store.p('Contacts')).filter(f => f.endsWith('.md')) : [];
  for (const f of people.sort()) {
    const file = store.p('Contacts', f), n = readNote(fs.readFileSync(file, 'utf8'));
    if (n.data.member_id || ['vendor', 'customer', 'organization'].includes(n.data.kind)) continue;
    fs.writeFileSync(file, writeNote({ ...n.data, member_id: `M-${String(next++).padStart(5, '0')}` }, n.body));
  }
  const fresh = readNote(fs.readFileSync(settingsFile, 'utf8'));
  fs.writeFileSync(settingsFile, writeNote({ ...SETTINGS_V2, ...SETTINGS_V3, ...fresh.data, next_member_number: Math.max(Number(fresh.data.next_member_number || 1), next), schema_version: 4 }, fresh.body));
}

function upgradeTo2(store, w, have) {
  const { readNote } = require('./yaml');
  if (!fs.readdirSync(store.p('Programs')).length) {
    for (const [id, name, kind] of PROGRAMS) w(`Programs/${name}.md`, { id, name, kind, status: 'active', entity: 'main', leader: '', fund: kind === 'mission' ? 'missions' : kind === 'project' ? 'building' : '', budget: 0, start: '', end: '', goal: '', description: '', tags: ['church-cms/program', `church-cms/${kind}`] }, `# ${name}\n\n## Notes\n\n`);
  }
  const defaults = Object.fromEntries(FUNDS.map(f => [f[0], f[4]]));
  for (const f of fs.readdirSync(store.p('Funds')).filter(x => x.endsWith('.md'))) {
    const file = store.p('Funds', f), n = readNote(fs.readFileSync(file, 'utf8'));
    if (!n.data.revenue_account && defaults[n.data.id] && have.has(defaults[n.data.id])) fs.writeFileSync(file, writeNote({ ...n.data, revenue_account: defaults[n.data.id] }, n.body));
  }
  for (const f of ['Sub-Corporations']) fs.mkdirSync(store.p('Corporate Kit', f), { recursive: true });
}

// The church's kit in a numbered vault: adds any of its folders that are missing (existing folders and notes are
// left as they are), then moves DRMA™'s own church records from where the first numbered layout kept them.
function churchKit(store) {
  const path = require('path');
  const { readNote } = require('./yaml');
  const layouts = require('./layout');
  const church = path.join(store.vault, store.layout.churchDir);
  for (const f of layouts.KITS.church.folders) fs.mkdirSync(path.join(church, ...f.split('/')), { recursive: true });
  // The church root keeps the user's own TOC; each kit folder gets one if it has none.
  require('./toc').writeTocs(store.vault, church, layouts.KITS.church.folders, layouts.KITS.church.about);
  for (const [key, old] of Object.entries(layouts.CHURCH_V1)) {
    const from = path.join(church, ...old.split('/'));
    const to = store.dirs(key, 'main')[0];
    if (!fs.existsSync(from) || path.resolve(from) === path.resolve(to)) continue;
    const move = (dir, dest) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const src = path.join(dir, e.name), dst = path.join(dest, e.name);
        if (e.isDirectory()) { move(src, dst); continue; }
        if (!e.name.endsWith('.md') || fs.existsSync(dst)) continue;
        let mine = false;
        try { mine = !!readNote(fs.readFileSync(src, 'utf8')).data.drma; } catch (_) {}
        if (!mine) continue;
        fs.mkdirSync(dest, { recursive: true });
        fs.renameSync(src, dst);
      }
      if (!fs.readdirSync(dir).length) fs.rmdirSync(dir);
    };
    move(from, to);
  }
}

// The app folder's home note in a numbered vault: where each kind of record is kept.
function homeNumbered(store) {
  const L = store.layout;
  const kit = require('./layout').KITS;
  fs.writeFileSync(store.p('DRMA Home.md'), `# DRMA™

DRMA™ keeps its records in this vault's own sections. Each record is a note with \`drma\` in its properties, so it is told apart from your own notes.

| Record | Where |
|---|---|
| People and members | \`${L.map.Contacts.vault}\` |
| Officers and board members | \`${L.map.Officers.vault}\` |
| Invoices and bills | \`${L.map.Invoices.vault}\`, \`${L.map.Bills.vault}\` |
| Ministries and projects | \`${L.map.Programs.vault}\` |
| Each entity and its corporate kit | \`${L.entitiesDir}/<TYPE>/<NAME>\` |
| The church's books: journal, accounts and funds (463), giving and pledges (464), payroll (465), tax filings (466), reports (467) | \`${L.churchDir}/46. PERMITS, LICENSES AND TAXES\` |
| The church's minutes, officers, staff files, registers, liturgies and forms | its kit folders 41 to 49 in \`${L.churchDir}\` |
| An entity's journal, tax filings and payroll | its \`${kit.llc.accounting}\` folder (LLC and corporation) or the equivalent for its type |
| Volunteer shifts and hours | \`${L.churchDir}/43. GOVERNANCE/435. VOLUNTEERS/Shifts\` |
| Contact history and pastoral care (confidential) | \`${L.churchDir}/43. GOVERNANCE/437. PASTORAL CARE\` |
| Receipts (photos and PDFs) | a \`Receipts\` folder next to each set of books (the church's in 463) |
| Audit log of every change | \`${L.appFolder}/Audit Log\` |
| Bank reconciliations | a \`Bank Reconciliations\` folder next to each set of books (the church's in 463) |
| An entity's inventory | its \`${kit.llc.assets}\` folder |
| Employee files | its \`${kit.llc.contracts}\` folder |
| Kitchen SOPs, recipes, inventory, waste log, portion controls | the \`KITCHEN\` folder of the entity that runs the kitchen |
| Kitchen permits, food safety cards, health inspections | that entity's \`${kit.llc.permits}\` folder |
| Settings, compliance calendar, logos, backups | this folder |
`);
}

// Case management (merged from the case-management branch): matters, time, trust ledger, calendar and citator.
// Runs once, when the settings have no matter_prefix yet: matters, time, trust ledger, calendar and citator.
// It adds the trust and fee accounts if missing and the new settings, and changes nothing else.
function upgradeCases(store, w) {
  const settingsFile = store.p('Settings', 'Organization.md');
  const { readNote } = require('./yaml');
  const note = readNote(fs.readFileSync(settingsFile, 'utf8'));
  if (note.data.matter_prefix !== undefined) return;
  const have = new Set(fs.readdirSync(store.p('Accounts')).map(f => f.split(' ')[0]));
  for (const [code, name, type, group, role] of ACCOUNTS) {
    if (have.has(code) || !LEGAL_ACCOUNTS.includes(code)) continue;
    const a = { id: code, code, name, type, group, role: role || '', active: true, description: '' };
    w(`Accounts/${code} ${name}.md`, { ...a, tags: ['church-cms/account'] }, accountBody(store, a));
  }
  fs.writeFileSync(settingsFile, writeNote({ ...SETTINGS_CASES, ...note.data }, note.body));
}

const LEGAL_ACCOUNTS = ['1050', '2050', '4450', '4460'];
const SETTINGS_CASES = {
  matter_prefix: 'MAT-', next_matter_number: 1, time_prefix: 'TE-', next_time_number: 1,
  trust_prefix: 'TR-', next_trust_number: 1, event_prefix: 'EV-', next_event_number: 1,
  default_hourly_rate: 0, fee_account: '4450', expense_account: '4460',
  trust_bank_account: '1050', trust_liability_account: '2050', citator_folder: '', citator_fetch_limit: 10,
  matter_kinds: ['Civil', 'Criminal', 'Probate and estate', 'Trust administration', 'Ecclesiastical', 'Administrative', 'Tax', 'Transactional', 'Other'],
  party_roles: ['Client', 'Plaintiff', 'Petitioner', 'Defendant', 'Respondent', 'Appellant', 'Appellee', 'Counsel', 'Opposing counsel', 'Witness', 'Judge', 'Trustee', 'Beneficiary', 'Other'],
  event_kinds: ['Hearing', 'Deadline', 'Filing', 'Appointment', 'Meeting', 'Other'],
  positive_law_titles: ['1', '3', '4', '5', '9', '10', '11', '13', '14', '17', '18', '23', '28', '31', '32', '35', '36', '37', '38', '39', '40', '41', '44', '46', '49', '51', '54'],
};

const SETTINGS_V2 = {
  batch_prefix: 'GB-', next_batch_number: 1,
  statement_text: 'No goods or services were provided in exchange for these contributions other than intangible religious benefits.',
  membership_statuses: ['Member', 'Regular attender', 'Visitor', 'Inactive', 'Former member'],
  officer_bodies: ['Board of Directors', 'Officers', 'Elders', 'Deacons', 'Trustees', 'Staff', 'Committee'],
  inventory_locations: ['Kitchen', 'Farm', 'Office', 'Storage'],
};

const SETTINGS_V3 = {
  member_prefix: 'M-', next_member_number: 1,
  waste_expense_account: '5530', waste_credit_account: '5500',
  payroll_ss_rate: 6.2, payroll_medicare_rate: 1.45, payroll_ss_wage_base: 184500, payroll_addl_medicare_threshold: 200000,
  payroll_futa_rate: 0, payroll_suta_rate: 0, payroll_futa_wage_base: 7000, payroll_suta_wage_base: 0, form1099_threshold: 2000,
};

module.exports = { install, upgrade, accountBody, KIT_FOLDERS, KITCHEN_FOLDERS };
