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
  ['2000', 'Accounts Payable', 'liability', 'Current Liabilities', 'payable'],
  ['2050', 'Client Trust Funds Held', 'liability', 'Current Liabilities', 'trust_liability'],
  ['2100', 'Payroll Liabilities', 'liability', 'Current Liabilities'],
  ['2200', 'Accrued Expenses', 'liability', 'Current Liabilities'],
  ['2300', 'Deferred Revenue', 'liability', 'Current Liabilities'],
  ['2400', 'Due To Related Entities', 'liability', 'Current Liabilities'],
  ['2500', 'Mortgage Payable', 'liability', 'Long-Term Liabilities'],
  ['3000', 'Net Assets Without Donor Restrictions', 'equity', 'Net Assets'],
  ['3100', 'Net Assets With Donor Restrictions', 'equity', 'Net Assets'],
  ['3900', 'Opening Balance Equity', 'equity', 'Net Assets'],
  ['4000', 'Tithes and Offerings', 'revenue', 'Contributions'],
  ['4010', 'Designated Gifts', 'revenue', 'Contributions'],
  ['4100', 'Building Fund Contributions', 'revenue', 'Contributions'],
  ['4200', 'Missions Contributions', 'revenue', 'Contributions'],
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

const FOLDERS = ['Journal', 'Invoices', 'Bills', 'Contacts', 'Reports', 'Assets/Logos', 'Entities', 'Programs', 'Giving', 'Pledges', 'Officers', 'Inventory/Kitchen', 'Inventory/Farm', 'Matters', 'Time', 'Trust', 'Calendar', 'Citator'];

const KIT_FOLDERS = [
  'Articles of Incorporation', 'Bylaws', 'Board Minutes', 'Resolutions', 'IRS and Tax Exemption',
  'State Filings', 'Officers and Directors', 'Policies', 'Contracts and Leases', 'Insurance', 'Property and Deeds',
];

const SETTINGS = {
  name: 'My Church',
  legal_name: 'My Church, Inc.',
  ein: '',
  address: '123 Main Street',
  city_state_zip: 'Anytown, ST 00000',
  phone: '',
  email: '',
  website: '',
  logo: '',
  accent_color: '#3b5bdb',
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
    fs.mkdirSync(require('path').dirname(f), { recursive: true });
    fs.writeFileSync(f, writeNote(data, body));
  };
  w('Settings/Organization.md', SETTINGS, '# Organization settings\n\nEdited from the app\'s Settings page. You can also edit these properties here in Obsidian.\n');
  for (const [code, name, type, group, role] of ACCOUNTS) {
    const a = { id: code, code, name, type, group, role: role || '', active: true, description: '' };
    w(`Accounts/${code} ${name}.md`, { ...a, tags: ['church-cms/account'] }, accountBody(store, a));
  }
  for (const [id, name, restriction, description, revenue_account] of FUNDS) {
    w(`Funds/${name}.md`, { id, name, restriction, revenue_account, description, active: true, tags: ['church-cms/fund'] }, `# ${name}\n\n${description}\n`);
  }
  for (const f of KIT_FOLDERS) fs.mkdirSync(store.p('Corporate Kit', f), { recursive: true });
  upgrade(store, w);
  const base = store.appFolder;
  fs.writeFileSync(store.p('Church CMS Home.md'), `# ${base}

This folder is managed by DRMA. Every account, fund, journal entry, invoice, bill, contact and corporate kit document is a note you can open, search and link in Obsidian.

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
  upgradeV3(store, w);
}

function upgradeV2(store, w) {
  w = w || ((rel, data, body) => { const f = store.p(...rel.split('/')); fs.mkdirSync(require('path').dirname(f), { recursive: true }); fs.writeFileSync(f, writeNote(data, body)); });
  const settingsFile = store.p('Settings', 'Organization.md');
  const { readNote } = require('./yaml');
  const note = readNote(fs.readFileSync(settingsFile, 'utf8'));
  const version = Number(note.data.schema_version || 1);
  for (const d of FOLDERS) fs.mkdirSync(store.p(...d.split('/')), { recursive: true });
  if (version >= 2) return;
  const have = new Set(fs.readdirSync(store.p('Accounts')).map(f => f.split(' ')[0]));
  for (const [code, name, type, group, role] of ACCOUNTS) {
    if (have.has(code)) continue;
    const a = { id: code, code, name, type, group, role: role || '', active: true, description: '' };
    w(`Accounts/${code} ${name}.md`, { ...a, tags: ['church-cms/account'] }, accountBody(store, a));
  }
  if (!fs.readdirSync(store.p('Programs')).length) {
    for (const [id, name, kind] of PROGRAMS) w(`Programs/${name}.md`, { id, name, kind, status: 'active', entity: 'main', leader: '', fund: kind === 'mission' ? 'missions' : kind === 'project' ? 'building' : '', budget: 0, start: '', end: '', goal: '', description: '', tags: ['church-cms/program', `church-cms/${kind}`] }, `# ${name}\n\n## Notes\n\n`);
  }
  const defaults = Object.fromEntries(FUNDS.map(f => [f[0], f[4]]));
  for (const f of fs.readdirSync(store.p('Funds')).filter(x => x.endsWith('.md'))) {
    const file = store.p('Funds', f), n = readNote(fs.readFileSync(file, 'utf8'));
    if (!n.data.revenue_account && defaults[n.data.id] && have.has(defaults[n.data.id])) fs.writeFileSync(file, writeNote({ ...n.data, revenue_account: defaults[n.data.id] }, n.body));
  }
  for (const f of ['Sub-Corporations']) fs.mkdirSync(store.p('Corporate Kit', f), { recursive: true });
  const data = { ...SETTINGS_V2, ...note.data, schema_version: 2 };
  fs.writeFileSync(settingsFile, writeNote(data, note.body));
}

// Version 3 adds case management: matters, time, trust ledger, calendar and citator.
// It adds the trust and fee accounts if missing and the new settings, and changes nothing else.
function upgradeV3(store, w) {
  const settingsFile = store.p('Settings', 'Organization.md');
  const { readNote } = require('./yaml');
  const note = readNote(fs.readFileSync(settingsFile, 'utf8'));
  if (Number(note.data.schema_version || 1) >= 3) return;
  const have = new Set(fs.readdirSync(store.p('Accounts')).map(f => f.split(' ')[0]));
  for (const [code, name, type, group, role] of ACCOUNTS) {
    if (have.has(code) || !LEGAL_ACCOUNTS.includes(code)) continue;
    const a = { id: code, code, name, type, group, role: role || '', active: true, description: '' };
    w(`Accounts/${code} ${name}.md`, { ...a, tags: ['church-cms/account'] }, accountBody(store, a));
  }
  fs.writeFileSync(settingsFile, writeNote({ ...SETTINGS_V3, ...note.data, schema_version: 3 }, note.body));
}

const LEGAL_ACCOUNTS = ['1050', '2050', '4450', '4460'];
const SETTINGS_V3 = {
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

module.exports = { install, upgrade, accountBody, KIT_FOLDERS };
