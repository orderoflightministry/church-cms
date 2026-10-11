// Vault layouts. By default DRMA™ keeps everything in its own folder (DRMA/Journal, DRMA/Contacts, …).
// The "numbered" layout instead saves each record into a vault that is already organized with numbered
// sections (003. ENTITIES, 004. CHURCH RECORDS, 005. PEOPLE, 006. OPERATIONS …): each entity's books go in
// its own corporate kit, people in 005, invoices and projects in 006. Folders the user already has are
// used as they are; DRMA™ only adds the folders it needs and never writes over a note it did not create.
const fs = require('fs');
const path = require('path');

// Corporate kit folders by entity type, copied from the vault's own kits. Each role names the folder
// that holds that kind of record: accounting (journal, tax filings, payroll), permits (licenses, food
// safety cards, inspections), assets (inventory), contracts (employee files), minutes and governance.
const CHURCH_FOLDERS = ['41. FORMATION', '42. OPERATING AGREEMENT AND BYLAWS', '43. GOVERNANCE', '44. MINUTES', '45. CERTIFICATES AND SEALS',
  '46. PERMITS, LICENSES AND TAXES', '47. PUBLICATIONS', '48. FORMS AND TEMPLATES', '49. LEXICON'];
const CHURCH_ROLES = { accounting: '46. PERMITS, LICENSES AND TAXES', permits: '46. PERMITS, LICENSES AND TAXES', assets: '46. PERMITS, LICENSES AND TAXES',
  contracts: '43. GOVERNANCE', minutes: '44. MINUTES', governance: '43. GOVERNANCE' };
const LLC_FOLDERS = ['1. FORMATION AND CHARTER', '2. OPERATING AGREEMENT', '3. MINUTES AND GOVERNANCE', '4. CERTIFICATES', '5. MEMBERSHIP LEDGER',
  '6. MISC FORMS - PERMITS', '7. ASSETS AND RECORDS', '8. TAXES AND ACCOUNTING', '9. CONTRACTS AND AGREEMENTS'];
const BUSINESS_ROLES = { accounting: '8. TAXES AND ACCOUNTING', permits: '6. MISC FORMS - PERMITS', assets: '7. ASSETS AND RECORDS',
  contracts: '9. CONTRACTS AND AGREEMENTS', minutes: '3. MINUTES AND GOVERNANCE', governance: '3. MINUTES AND GOVERNANCE' };
const KITS = {
  llc: { label: 'LLC', dir: 'LLC', folders: LLC_FOLDERS, ...BUSINESS_ROLES },
  corporation: { label: 'Corporation', dir: 'CORP', folders: ['1. INCORPORATORS STATEMENT', '2. ARTICLES OF INCORPORATION', '3. MINUTES AND GOVERNANCE', '4. STOCK CERTIFICATES',
    '5. OFFICER LEDGER', '6. MISC FORMS - PERMITS', '7. ASSETS AND RECORDS', '8. TAXES AND ACCOUNTING', '9. CONTRACTS AND AGREEMENTS'], ...BUSINESS_ROLES },
  sole: { label: 'Sole proprietor', dir: 'SOLE PROPRIETOR', folders: LLC_FOLDERS.filter(f => !f.startsWith('2.')), ...BUSINESS_ROLES },
  trust: { label: 'Trust', dir: 'TRUSTS', folders: ['1. CERTIFICATE', '2. DECLARATION', '3. TRUSTEES', '4. MINUTES', '5. CERTIFICATES', '6. REPORTING', '7. PUBLICATIONS', '8. FORMS', '9. LEXICON'],
    accounting: '6. REPORTING', permits: '8. FORMS', assets: '6. REPORTING', contracts: '8. FORMS', minutes: '4. MINUTES', governance: '2. DECLARATION' },
  association: { label: 'Association or order', dir: '', folders: ['1. FOUNDATION', '2. GOVERNING AUTHORITY', '3. OFFICERS', '4. OFFICIAL RECORDS', '5. CERTIFICATIONS', '6. ADMINISTRATION',
    '7. PUBLICATIONS', '8. FORMS', '9. REFERENCE'],
    accounting: '6. ADMINISTRATION', permits: '5. CERTIFICATIONS', assets: '4. OFFICIAL RECORDS', contracts: '6. ADMINISTRATION', minutes: '4. OFFICIAL RECORDS', governance: '2. GOVERNING AUTHORITY' },
  // A nonprofit corporation gets its own folder in 003 with the same nine-folder kit as an LLC.
  nonprofit: { label: 'Nonprofit', dir: 'NON-PROFITS', folders: LLC_FOLDERS, ...BUSINESS_ROLES },
  church: { label: 'Church', dir: '', folders: CHURCH_FOLDERS, ...CHURCH_ROLES },
};

// Only an entity marked as running a kitchen gets these, in a KITCHEN folder of its kit. Its health
// permits and food safety cards go in the kit's permits folder.
const KITCHEN_DIR = 'KITCHEN';
const KITCHEN_FOLDERS = ['SOPs', 'Recipes', 'Inventory Management', 'Waste Log', 'Portion Controls'];

// Where each of DRMA™'s collections lives. `vault`: a fixed folder. `main`: the church's kit.
// `entity`: the kit of the entity the record belongs to. `kitchen`: the kit of the entity that runs the kitchen.
// Anything not listed (Settings, Compliance, Assets, Backups) stays in the app folder.
const NUMBERED = {
  name: 'numbered',
  appFolder: '006. OPERATIONS/DRMA',
  entitiesDir: '003. ENTITIES',
  churchDir: '004. CHURCH RECORDS',
  map: {
    Contacts: { vault: '005. PEOPLE/54. MEMBERS AND AFFILIATES' },
    Officers: { vault: '005. PEOPLE/53. OFFICERS AND BOARD MEMBERS' },
    Invoices: { vault: '006. OPERATIONS/67. INVOICES/Invoices' },
    Bills: { vault: '006. OPERATIONS/67. INVOICES/Bills' },
    Programs: { vault: '006. OPERATIONS/Projects' },
    Entities: { vault: '003. ENTITIES', depth: 3 },
    Accounts: { main: 'accounting', sub: 'Accounts' },
    Funds: { main: 'accounting', sub: 'Funds' },
    Giving: { main: 'accounting', sub: 'Giving' },
    Pledges: { main: 'accounting', sub: 'Pledges' },
    Reports: { main: 'accounting', sub: 'Reports' },
    Journal: { entity: 'accounting', sub: 'Journal' },
    'Tax Filings': { entity: 'accounting', sub: 'Tax Filings' },
    'Payroll/Runs': { entity: 'accounting', sub: 'Payroll' },
    'Payroll/Employees': { entity: 'contracts', sub: 'Employees' },
    Inventory: { entity: 'assets', sub: 'Inventory' },
    'Corporate Kit/Kitchen/Health Permits and Food Certification Cards': { kitchen: 'permits', sub: '' },
    'Corporate Kit/Kitchen': { kitchen: 'kitchen', sub: '' },
    'Corporate Kit/Officers and Directors': { main: 'governance', sub: '' },
    'Corporate Kit': { main: 'root', sub: '' },
  },
};

// A vault already laid out in numbered sections gets the numbered layout, unless DRMA™ already keeps its
// own folder there.
function detect(vault) {
  const has = d => fs.existsSync(path.join(vault, d));
  return has('003. ENTITIES') && has('004. CHURCH RECORDS') && has('005. PEOPLE') && !has(path.join('DRMA', 'Settings', 'Organization.md'));
}

// Default folder for a new entity: 003. ENTITIES/<TYPE>/<NAME>, like the trusts; associations sit directly in 003.
function entityFolder(kitType, name) {
  const k = KITS[kitType] || KITS.llc;
  const clean = String(name).replace(/[\\/:*?"<>|#^\[\]]/g, '-').replace(/\s+/g, ' ').trim().toUpperCase();
  return [NUMBERED.entitiesDir, k.dir, clean].filter(Boolean).join('/');
}

module.exports = { KITS, KITCHEN_DIR, KITCHEN_FOLDERS, NUMBERED, detect, entityFolder };
