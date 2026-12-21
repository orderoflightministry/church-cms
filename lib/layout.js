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
// The church's own kit in 004, as approved by the user: her nine folders, each with sub-folders numbered by
// adding a digit (411, 412 …), the way 800 becomes 810 in her archive. The registers in 45 are named after her
// register templates. The church's books are in 46, the slot her trust and association kits keep money records in.
const P = '46. PERMITS, LICENSES AND TAXES';
const CHURCH_TREE = {
  '41. FORMATION': ['411. CHARTER AND ARTICLES', '412. STATEMENT OF FAITH AND CREED', '413. EIN AND IRS LETTERS', '414. STATE FILINGS', '415. HISTORY'],
  '42. OPERATING AGREEMENT AND BYLAWS': ['421. BYLAWS AND CONSTITUTION', '422. CANONS AND RULES', '423. AMENDMENTS', '424. POLICIES'],
  '43. GOVERNANCE': ['431. OFFICES', '432. OFFICERS AND BOARD', '433. CLERGY', '434. STAFF AND EMPLOYEES', '435. VOLUNTEERS', '436. MINISTRIES AND COMMITTEES',
    '437. PASTORAL CARE', '438. CONTRACTS AND AGREEMENTS'],
  '44. MINUTES': ['441. BOARD AND COUNCIL', '442. CONGREGATIONAL MEETINGS', '443. COMMITTEES', '444. RESOLUTIONS AND DECREES'],
  '45. CERTIFICATES AND SEALS': ['451. BAPTISMS AND CONFIRMATIONS', '452. MARRIAGES AND BANNS', '453. BURIALS AND NECROLOGY', '454. MEMBERS AND PROFESSIONS',
    '455. ORDINATIONS AND COMMISSIONS', '456. SEALS'],
  [P]: ['461. PERMITS AND LICENSES', '462. TAX EXEMPTION', '463. ACCOUNTS AND LEDGERS', '464. GIVING AND PLEDGES', '465. PAYROLL', '466. TAX FILINGS',
    '467. BUDGETS AND FINANCIAL REPORTS', '468. PROPERTY AND INSURANCE', '469. GRANTS'],
  '47. PUBLICATIONS': ['471. LITURGIES AND ORDERS OF SERVICE', '472. PRAYERS AND DEVOTIONS', '473. SERMONS AND TEACHINGS', '474. HYMNS AND MUSIC',
    '475. CURRICULUM AND CLASSES', '476. BULLETINS AND NEWSLETTERS', '477. WEBSITE AND MEDIA', '478. PLANS AND PRESS', '479. NOTICES'],
  '48. FORMS AND TEMPLATES': ['481. MEMBERSHIP FORMS', '482. REGISTER AND SACRAMENT FORMS', '483. GIVING FORMS AND RECEIPTS', '484. VOLUNTEER AND CONSENT FORMS',
    '485. EVENT AND FACILITY FORMS', '486. AGREEMENTS AND CONTRACTS', '487. MEETING AND REPORTING TEMPLATES'],
  '49. LEXICON': ['491. ECCLESIASTICAL TERMS'],
};
// One-line descriptions shown in the church kit's table of contents notes.
const CHURCH_ABOUT = {
  '413. EIN AND IRS LETTERS': 'EIN letter, 508(c)(1)(A) or 501(c)(3) status', '414. STATE FILINGS': 'registrations, annual reports, registered agent',
  '415. HISTORY': 'founding history and timeline', '424. POLICIES': 'conflict of interest, child safety, record retention, whistleblower',
  '431. OFFICES': 'OFFICE notes; the duties themselves are in 000 / 300', '432. OFFICERS AND BOARD': 'appointments, oaths, commissions, officer roster',
  '433. CLERGY': 'letters of call, credentials', '434. STAFF AND EMPLOYEES': 'personnel files; confidential',
  '435. VOLUNTEERS': 'applications, background checks, safety training', '436. MINISTRIES AND COMMITTEES': "each ministry's charter, leaders and plans",
  '437. PASTORAL CARE': 'confidential', '438. CONTRACTS AND AGREEMENTS': 'employment, service, leases',
  '451. BAPTISMS AND CONFIRMATIONS': 'also catechumens', '454. MEMBERS AND PROFESSIONS': 'membership register',
  '46. PERMITS, LICENSES AND TAXES': "permits, tax exemption and the church's books", '462. TAX EXEMPTION': 'federal, state and property tax',
  '463. ACCOUNTS AND LEDGERS': 'journal, chart of accounts, funds', '464. GIVING AND PLEDGES': 'confidential',
  '468. PROPERTY AND INSURANCE': 'deeds, leases, insurance, asset inventory', '475. CURRICULUM AND CLASSES': 'Sunday school, Bible study, catechesis',
  '456. SEALS': 'seal impressions',
  '469. GRANTS': 'grant strategy, applications and funding requests', '478. PLANS AND PRESS': 'plans, pitch decks, press kit; white papers are in 007 / 71 / 7120',
  '479. NOTICES': 'public notices issued by the church',
  '487. MEETING AND REPORTING TEMPLATES': 'agenda, minutes, resolution and report templates',
  '482. REGISTER AND SACRAMENT FORMS': 'copies of the 000 / 400 register templates', '491. ECCLESIASTICAL TERMS': 'see 000 / 900 / ECCLESIASTICAL LEXICON',
};
const CHURCH_FOLDERS = Object.entries(CHURCH_TREE).flatMap(([top, subs]) => [top, ...subs.map(s => `${top}/${s}`)]);
const CHURCH_ROLES = { accounting: `${P}/463. ACCOUNTS AND LEDGERS`, permits: `${P}/461. PERMITS AND LICENSES`, assets: `${P}/468. PROPERTY AND INSURANCE`,
  contracts: '43. GOVERNANCE/434. STAFF AND EMPLOYEES', minutes: '44. MINUTES/441. BOARD AND COUNCIL', governance: '43. GOVERNANCE/432. OFFICERS AND BOARD' };
// Collections with their own folder in the church kit, instead of the role folder plus the collection's name.
const CHURCH_PLACES = {
  Giving: `${P}/464. GIVING AND PLEDGES/Giving`, Pledges: `${P}/464. GIVING AND PLEDGES/Pledges`, 'Payroll/Runs': `${P}/465. PAYROLL`,
  'Payroll/Employees': '43. GOVERNANCE/434. STAFF AND EMPLOYEES', 'Tax Filings': `${P}/466. TAX FILINGS`, Reports: `${P}/467. BUDGETS AND FINANCIAL REPORTS`, Budgets: `${P}/467. BUDGETS AND FINANCIAL REPORTS/Budgets`,
  'Corporate Kit/Officers and Directors': '43. GOVERNANCE/432. OFFICERS AND BOARD',
  'Volunteers/Shifts': '43. GOVERNANCE/435. VOLUNTEERS/Shifts',
  'Care Log': '43. GOVERNANCE/437. PASTORAL CARE',
  'Marks/Seals': '45. CERTIFICATES AND SEALS/456. SEALS',
};
// Where the kit's document templates are saved for the church.
const CHURCH_TEMPLATES = { 'Board Minutes': '44. MINUTES/441. BOARD AND COUNCIL', Resolutions: '44. MINUTES/444. RESOLUTIONS AND DECREES',
  'Officers and Directors': '43. GOVERNANCE/432. OFFICERS AND BOARD', Policies: '42. OPERATING AGREEMENT AND BYLAWS/424. POLICIES' };
// Where version 1 of the numbered layout kept the church's records, so they can be moved into the kit above.
const CHURCH_V1 = { Journal: `${P}/Journal`, Accounts: `${P}/Accounts`, Funds: `${P}/Funds`, Giving: `${P}/Giving`, Pledges: `${P}/Pledges`, Reports: `${P}/Reports`,
  'Tax Filings': `${P}/Tax Filings`, 'Payroll/Runs': `${P}/Payroll`, 'Payroll/Employees': '43. GOVERNANCE/Employees', Inventory: `${P}/Inventory` };
const LLC_FOLDERS = ['1. FORMATION AND CHARTER', '2. OPERATING AGREEMENT', '3. MINUTES AND GOVERNANCE', '4. CERTIFICATES', '5. MEMBERSHIP LEDGER',
  '6. MISC FORMS - PERMITS', '7. ASSETS AND RECORDS', '8. TAXES AND ACCOUNTING', '9. CONTRACTS AND AGREEMENTS'];
const BUSINESS_ROLES = { accounting: '8. TAXES AND ACCOUNTING', permits: '6. MISC FORMS - PERMITS', assets: '7. ASSETS AND RECORDS',
  contracts: '9. CONTRACTS AND AGREEMENTS', minutes: '3. MINUTES AND GOVERNANCE', governance: '3. MINUTES AND GOVERNANCE' };
const KITS = {
  llc: { label: 'LLC', dir: 'LLC', folders: LLC_FOLDERS, ...BUSINESS_ROLES },
  corporation: { label: 'Corporation', dir: 'CORP', folders: ['1. INCORPORATORS STATEMENT', '2. ARTICLES OF INCORPORATION', '3. MINUTES AND GOVERNANCE', '4. STOCK CERTIFICATES',
    '5. OFFICER LEDGER', '6. MISC FORMS - PERMITS', '7. ASSETS AND RECORDS', '8. TAXES AND ACCOUNTING', '9. CONTRACTS AND AGREEMENTS'], ...BUSINESS_ROLES },
  // The vault's SOLE PROPRIETOR kit keeps all nine LLC folders, 2. OPERATING AGREEMENT included.
  sole: { label: 'Sole proprietor', dir: 'SOLE PROPRIETOR', folders: LLC_FOLDERS, ...BUSINESS_ROLES },
  trust: { label: 'Trust', dir: 'TRUSTS', folders: ['1. CERTIFICATE', '2. DECLARATION', '3. TRUSTEES', '4. MINUTES', '5. CERTIFICATES', '6. REPORTING', '7. PUBLICATIONS', '8. FORMS', '9. LEXICON'],
    accounting: '6. REPORTING', permits: '8. FORMS', assets: '6. REPORTING', contracts: '8. FORMS', minutes: '4. MINUTES', governance: '2. DECLARATION' },
  association: { label: 'Association or order', dir: '', folders: ['1. FOUNDATION', '2. GOVERNING AUTHORITY', '3. OFFICERS', '4. OFFICIAL RECORDS', '5. CERTIFICATIONS', '6. ADMINISTRATION',
    '7. PUBLICATIONS', '8. FORMS', '9. REFERENCE'],
    accounting: '6. ADMINISTRATION', permits: '5. CERTIFICATIONS', assets: '4. OFFICIAL RECORDS', contracts: '6. ADMINISTRATION', minutes: '4. OFFICIAL RECORDS', governance: '2. GOVERNING AUTHORITY' },
  // The kits below are copied from the vault's 003. ENTITIES/31. CORPORATION KITS folder, folder names unchanged.
  nonprofit: { label: 'Nonprofit', dir: 'NON-PROFITS', folders: ['31. FORMATION', '32. OPERATING AGREEMENT AND BYLAWS', '33. GOVERNANCE', '34. MINUTES', '35. CERTIFICATES AND SEALS',
    '36. PERMITS, LICENSES AND TAXES', '37. PUBLICATIONS', '38. FORMS AND TEMPLATES', '39. LEXICON'],
    accounting: '36. PERMITS, LICENSES AND TAXES', permits: '36. PERMITS, LICENSES AND TAXES', assets: '36. PERMITS, LICENSES AND TAXES', contracts: '33. GOVERNANCE', minutes: '34. MINUTES', governance: '33. GOVERNANCE' },
  pha: { label: 'Private health association', dir: 'PRIVATE HEALTH ASSOCIATION', folders: ['1. ARTICLES OF ASSOCIATION', '2. CONSTITUTION AND BYLAWS', '3. OFFICERS', '4. MINUTES', '5. CERTIFICATES',
    '6. MEMBERSHIP AND CONSENTS', '7. PUBLICATIONS', '8. FORMS', '9. LEXICON', '10. {NAME} ACCOUNTS'],
    accounting: '10. {NAME} ACCOUNTS', permits: '5. CERTIFICATES', assets: '10. {NAME} ACCOUNTS', contracts: '6. MEMBERSHIP AND CONSENTS', minutes: '4. MINUTES', governance: '3. OFFICERS' },
  pma: { label: 'Private membership association', dir: 'PRIVATE MEMBERSHIP ASSOCIATION', folders: ['1. ARTICLES OF ASSOCIATION', '2. CONSTITUTION AND BYLAWS', '3. OFFICERS', '4. MINUTES AND ACTS',
    '5. CERTIFICATES', '6. MEMBERSHIP', '7. PUBLICATIONS', '8. FORMS', '9. LEXICON', '10. {NAME} ACCOUNTS'],
    accounting: '10. {NAME} ACCOUNTS', permits: '5. CERTIFICATES', assets: '10. {NAME} ACCOUNTS', contracts: '4. MINUTES AND ACTS', minutes: '4. MINUTES AND ACTS', governance: '3. OFFICERS' },
  publishing: { label: 'Publishing company', dir: 'PUBLISHING COMPANY', folders: ['1. FORMATION', '2. MANDATE OF PUBLICATION', '3. OFFICERS', '4. MINUTES', '5. CERTIFICATES',
    '6. PUBLICATION RECORDS', '7. PUBLICATIONS', '8. FORMS', '9. LEXICON', '10. {NAME} ACCOUNTS'],
    accounting: '10. {NAME} ACCOUNTS', permits: '5. CERTIFICATES', assets: '10. {NAME} ACCOUNTS', contracts: '6. PUBLICATION RECORDS', minutes: '4. MINUTES', governance: '3. OFFICERS' },
  church: { label: 'Church', dir: '', folders: CHURCH_FOLDERS, ...CHURCH_ROLES, places: CHURCH_PLACES, templates: CHURCH_TEMPLATES, about: CHURCH_ABOUT },
};

// Only an entity marked as running a kitchen gets these. Per enid (7 December 2026) the kitchen's records are a
// sub-folder of the kit's permits and licenses folder, numbered from it the way her binders number parts
// (6. MISC FORMS - PERMITS: 6.1 KITCHEN, 6.1.1 RECIPES ... 6.1.10 EQUIPMENT AND MAINTENANCE). The kitchen LLC keeps
// its own operating agreement, bylaws and the rest of its kit in the usual folders. The parts follow her Farm Operations Binder.
const KITCHEN_PARTS = ['RECIPES', 'STANDARD OPERATING PROCEDURES', 'INVENTORY', 'PRODUCTION AND BATCH LOGS', 'MENUS AND PORTION CONTROLS',
  'SUPPLIERS AND ORDERS', 'FOOD SAFETY RECORDS', 'FOOD WORKER CARDS AND TRAINING', 'WASTE, LOSS AND DONATIONS', 'EQUIPMENT AND MAINTENANCE'];
// The kitchen's screens and templates by the part each belongs in.
const KITCHEN_PART_OF = { recipes: 'RECIPES', sops: 'STANDARD OPERATING PROCEDURES', inventory: 'INVENTORY', portions: 'MENUS AND PORTION CONTROLS', waste: 'WASTE, LOSS AND DONATIONS' };
// The kitchen folder of a kit: its path from the kit's root, its sub-folders, and the sub-folder for a screen.
function kitchenLayout(kit) {
  const permits = (kit && kit.permits) || '6. MISC FORMS - PERMITS';
  const n = (permits.split('/').pop().match(/^(\d+)\./) || [, '6'])[1];
  const dirName = `${n}.1 KITCHEN`;
  const folders = KITCHEN_PARTS.map((p, i) => `${n}.1.${i + 1} ${p}`);
  return { dir: `${permits}/${dirName}`, dirName, folders, place: key => folders[KITCHEN_PARTS.indexOf(KITCHEN_PART_OF[key])] };
}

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
    Strategy: { vault: '006. OPERATIONS/Strategy' },
    'Purchase Orders': { entity: 'assets', sub: 'Purchase Orders' },
    Events: { vault: '006. OPERATIONS/CALENDARS/Events' },
    Entities: { vault: '003. ENTITIES', depth: 3 },
    Accounts: { main: 'accounting', sub: 'Accounts' },
    Funds: { main: 'accounting', sub: 'Funds' },
    Giving: { main: 'accounting', sub: 'Giving' },
    Pledges: { main: 'accounting', sub: 'Pledges' },
    Reports: { entity: 'accounting', sub: 'Reports' },
    Journal: { entity: 'accounting', sub: 'Journal' },
    'Tax Filings': { entity: 'accounting', sub: 'Tax Filings' },
    'Bank Reconciliations': { entity: 'accounting', sub: 'Bank Reconciliations' },
    Receipts: { entity: 'accounting', sub: 'Receipts' },
    Budgets: { entity: 'accounting', sub: 'Budgets' },
    'Volunteers/Shifts': { main: 'governance', sub: 'Volunteer Shifts' },
    'Care Log': { main: 'governance', sub: 'Care Log' },
    'Payroll/Runs': { entity: 'accounting', sub: 'Payroll' },
    'Marks/Seals': { entity: 'governance', sub: 'Seals' },
    'Marks/Endorsements': { entity: 'accounting', sub: 'Endorsements' },
    "Marks/Banker's Acceptances": { entity: 'accounting', sub: "Banker's Acceptances" },
    'Marks/Trademarks': { entity: 'governance', sub: 'Trademarks' },
    'Share Ledger': { entity: 'governance', sub: 'Share Ledger' },
    'Fixed Assets': { entity: 'assets', sub: 'Fixed Assets' },
    'Payroll/Employees': { entity: 'contracts', sub: 'Employees' },
    // The kitchen's own stock (location Kitchen) is kept in the kitchen folder's INVENTORY part (6.1 KITCHEN/6.1.3 INVENTORY) of the entity that runs the kitchen.
    Inventory: { entity: 'assets', sub: 'Inventory', kitchenPlace: 'inventory', kitchenLocation: 'Kitchen' },
    'Corporate Kit/Kitchen/Health Permits and Food Certification Cards': { kitchen: 'permits', sub: '' },
    'Corporate Kit/Kitchen/Waste Log': { kitchen: 'kitchen', sub: '', kitchenSub: 'waste' },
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

// A kit for one entity. The association and publishing kits keep their books in a tenth folder named after the
// entity ("10. PWA ACCOUNTS"): {NAME} in a folder or role is the entity's name in capitals.
function kitFor(kitType, name) {
  const k = KITS[kitType] || KITS.llc;
  if (!JSON.stringify(k).includes('{NAME}')) return k;
  const up = String(name || '').replace(/[\\/:*?"<>|#^\[\]]/g, '-').replace(/\s+/g, ' ').trim().toUpperCase();
  const sub = v => typeof v === 'string' ? v.split('{NAME}').join(up) : Array.isArray(v) ? v.map(sub) : v;
  return Object.fromEntries(Object.entries(k).map(([key, v]) => [key, sub(v)]));
}

// Default folder for a new entity: 003. ENTITIES/<TYPE>/<NAME>, like the trusts; associations sit directly in 003.
function entityFolder(kitType, name) {
  const k = KITS[kitType] || KITS.llc;
  const clean = String(name).replace(/[\\/:*?"<>|#^\[\]]/g, '-').replace(/\s+/g, ' ').trim().toUpperCase();
  return [NUMBERED.entitiesDir, k.dir, clean].filter(Boolean).join('/');
}

module.exports = { CHURCH_V1, KITS, KITCHEN_PARTS, kitchenLayout, NUMBERED, detect, entityFolder, kitFor };
