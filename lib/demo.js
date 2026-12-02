// Builds the demonstration vault: fictional organizations, people, projects and balanced example
// transactions that show multi-entity administration. Everything is made through the app's own
// engine, so the examples follow the same rules as real records.
//
// Safety:
// - It only ever writes into a new, empty folder, or into a vault it built before (Settings say
//   demonstration: true). It refuses any other vault, so it can never post to live books.
// - Every name is fictional and marked (DEMO). No government identification numbers are entered:
//   EIN fields are left blank.
// - Entities are independent (no parent), so shared transactions do not imply common ownership or authority.
const fs = require('fs');
const path = require('path');
const { Store } = require('./store');
const { Books } = require('./books');
const { Org } = require('./org');
const { Recon } = require('./recon');
const { Kit } = require('./kit');
const { Enterprise, FORMS } = require('./enterprise');

// Demonstration accounts. Existing accounts are reused where the chart already has one
// (1000 bank, 1100 receivables, 1200 prepaid, 1510 equipment, 2000 payables, 2200 accrued expenses,
// 4450 professional service fees, 4900 other income, 5130 insurance, 5310 software, 5320 professional fees).
const DEMO_ACCOUNTS = [
  ['1150', 'Notes Receivable', 'asset', 'Receivables'],
  ['1520', 'Software and Intangible Assets', 'asset', 'Fixed Assets'],
  ['2210', 'Accrued Professional Service Obligations', 'liability', 'Current Liabilities'],
  ['2600', 'Notes Payable', 'liability', 'Long-Term Liabilities'],
  ['2610', 'Interest Payable', 'liability', 'Current Liabilities'],
  ['2620', 'Equipment Financing Obligations', 'liability', 'Long-Term Liabilities'],
  ['3200', 'Proprietor Capital', 'equity', 'Proprietor Equity'],
  ['3210', 'Capital Contributions', 'equity', 'Proprietor Equity'],
  ['3220', 'Proprietor Withdrawals', 'equity', 'Proprietor Equity'],
  ['3230', 'Accumulated Operating Results', 'equity', 'Proprietor Equity'],
  ['4810', 'Research and Development Services', 'revenue', 'Business Revenue'],
  ['4820', 'Consulting Services', 'revenue', 'Business Revenue'],
  ['4830', 'Software Licensing', 'revenue', 'Business Revenue'],
  ['5340', 'Documentary Administration', 'expense', 'Administration'],
  ['5350', 'Occupational Resources', 'expense', 'Administration'],
  ['5610', 'Research and Development', 'expense', 'Projects'],
  ['5620', 'Equipment and Materials', 'expense', 'Projects'],
  ['5700', 'Interest Expense', 'expense', 'Financing'],
  ['5800', 'Other Operating Expenditures', 'expense', 'Administration'],
];

const ADDRESS = { address: '100 Example Way', city_state_zip: 'Sampletown, CA 00000' };

function isDemoVault(vault) {
  if (!fs.existsSync(vault)) return true;
  const entries = fs.readdirSync(vault).filter(f => !f.startsWith('.'));
  if (!entries.length) return true;
  const settings = ['DRMA', '006. OPERATIONS/DRMA', 'Church CMS'].map(d => path.join(vault, ...d.split('/'), 'Settings', 'Organization.md')).find(f => fs.existsSync(f));
  return !!settings && /^demonstration: true$/m.test(fs.readFileSync(settings, 'utf8'));
}

function build(vault) {
  if (!isDemoVault(vault)) throw new Error(`${vault} is not an empty folder or a demonstration vault. The demonstration is only built in its own vault.`);
  const fresh = !fs.existsSync(vault) || !fs.readdirSync(vault).filter(f => !f.startsWith('.')).length;
  // The same numbered sections as a real DRMA vault.
  for (const d of ['003. ENTITIES', '004. CHURCH RECORDS', '005. PEOPLE', '006. OPERATIONS']) fs.mkdirSync(path.join(vault, d), { recursive: true });
  const store = new Store(vault, 'DRMA', 'numbered');
  const books = new Books(store), org = new Org(store, books), recon = new Recon(store, books);
  if (!fresh && books.journal().length) return { store, books, built: false };

  store.writeSettings({ ...store.readSettings(), demonstration: true, name: 'Fellowship of the Sample Valley (DEMO)',
    legal_name: 'Fellowship of the Sample Valley (fictional demonstration organization)', ein: '', ...ADDRESS, email: 'office@example.org', phone: '555-0100' });

  for (const [code, name, type, group] of DEMO_ACCOUNTS) if (!books.account(code)) books.saveAccount({ code, name, type, group, description: 'Demonstration account.' });

  // The organizations. The church (main) is the ecclesiastical organization; the others stand on their own.
  const ent = (name, kit_type, kind, extra = {}) => books.saveEntity({ name, kit_type, kind, state: 'CA', ein: '', parent: 'none', ...ADDRESS, ...extra });
  const sole = ent('Example Proprietor Consulting (DEMO)', 'sole', 'California sole proprietorship',
    { legal_name: 'Alex Sample, doing business as Example Proprietor Consulting (fictional)', description: 'Demonstration sole proprietorship: professional services, research and development, and software.' });
  const corp = ent('Sample Research Corporation (DEMO)', 'corporation', 'Corporation',
    { legal_name: 'Sample Research Corporation (fictional)', description: 'Demonstration corporation: a customer of the proprietorship and a research participant.' });
  const inst = ent('Placeholder Institute of Learning (DEMO)', 'nonprofit', 'Independent participating institution',
    { legal_name: 'Placeholder Institute of Learning (fictional)', description: 'Demonstration independent institution: shares a research project without common ownership or authority.' });

  // People and organizations: customers, vendors and professional service providers.
  const c = (name, kind, extra = {}) => books.saveContact({ name, kind, email: '', ...extra });
  const customerCorp = c('Sample Research Corporation (DEMO)', 'customer', { notes: 'The demonstration corporation, as a customer of the proprietorship.' });
  const customerInst = c('Placeholder Institute of Learning (DEMO)', 'customer');
  const lawOffice = c('Sample Law Office (DEMO)', 'vendor', { roles: 'Professional service provider: legal' });
  const accountants = c('Example Accounting Services (DEMO)', 'vendor', { roles: 'Professional service provider: accounting' });
  const equipment = c('Placeholder Equipment Supply (DEMO)', 'vendor');
  const software = c('Example Software Licensing Co. (DEMO)', 'vendor');
  const lab = c('Specimen Laboratory Supplies (DEMO)', 'vendor');
  const alex = c('Alex Sample (DEMO)', 'member', { roles: 'Proprietor' });
  const jordan = c('Jordan Example (DEMO)', 'member');
  const casey = c('Casey Placeholder (DEMO)', 'member');
  const morgan = c('Morgan Specimen (DEMO)', 'member');

  // Officers and authorized representatives: the person (a legal person), the office (a functional capacity)
  // and the organization they act for are kept separate.
  org.saveOfficer({ person: alex.id, title: 'Proprietor', body: 'Officers', entity: sole.id, term_start: '2026-01-01', notes: 'Demonstration record.' });
  org.saveOfficer({ person: jordan.id, title: 'President', body: 'Officers', entity: corp.id, term_start: '2026-01-01', notes: 'Demonstration record.' });
  org.saveOfficer({ person: jordan.id, title: 'Authorized Representative', body: 'Officers', entity: corp.id, term_start: '2026-01-01', notes: 'Signs research agreements for the corporation (demonstration).' });
  org.saveOfficer({ person: casey.id, title: 'Presiding Elder', body: 'Elders', entity: 'main', term_start: '2026-01-01', notes: 'Demonstration record.' });
  org.saveOfficer({ person: morgan.id, title: 'Director', body: 'Board of Directors', entity: inst.id, term_start: '2026-01-01', notes: 'Demonstration record.' });

  // Research and development projects.
  const rd1 = books.saveProgram({ name: 'RD-DEMO-001 Sample Ledger Engine (DEMO)', kind: 'project', entity: sole.id, leader: alex.name, start: '2026-01-05', goal: 'Demonstration research project: a ledger engine prototype.', description: 'Fictional research and development project.' });
  const rd2 = books.saveProgram({ name: 'RD-DEMO-002 Shared Archive Study (DEMO)', kind: 'project', entity: inst.id, leader: morgan.name, start: '2026-02-01', goal: 'Demonstration study shared with the proprietorship under a services agreement, without common ownership.', description: 'Fictional research project.' });

  // Institutional property and resources.
  org.saveItem({ name: 'Archival storage boxes (DEMO)', location: 'Office', entity: inst.id, category: 'Supplies', unit: 'box', unit_cost: 12, quantity: 40, cost_account: '5340', notes: 'Demonstration property record.' });
  org.saveItem({ name: 'Laboratory notebooks (DEMO)', location: 'Office', entity: sole.id, program: rd1.id, category: 'Research materials', unit: 'each', unit_cost: 8, quantity: 25, cost_account: '5620', notes: 'Demonstration property record.' });

  const je = (date, memo, entity, lines, reference = '') => books.saveEntry({ date, memo: `${memo} (DEMO)`, reference, lines: lines.map(([account, debit, credit, extra = {}]) => ({ account, debit, credit, entity, fund: 'general', memo, ...extra })) });
  const doc = (kind, entity, contact, date, lines, reference) => {
    const d = books.saveDoc(kind, { entity, contact: contact.id, date, reference, notes: 'Demonstration record.', lines: lines.map(([description, rate, account, program = '']) => ({ description, qty: 1, rate, account, program, fund: 'general' })) });
    return books.postDoc(kind, d.id);
  };
  const S = sole.id;

  // 1. Capital contribution: the proprietor puts money into the business.
  je('2026-01-02', 'Capital contribution by the proprietor', S, [['1000', 10000, 0], ['3210', 0, 10000]], 'CAP-001');
  // 2. Personally funded business expenditure: paid from the proprietor's own account, recorded once as an
  //    expense and as the proprietor's contribution. The business bank account is not touched.
  const personal = je('2026-01-08', 'Business insurance paid personally by the proprietor', S, [['5130', 600, 0], ['3210', 0, 600]], 'PERS-001');
  // 3. Equipment acquired through financing: a down payment and a financing obligation for the rest.
  je('2026-01-15', 'Research workstation acquired: down payment and financing', S, [['1510', 4800, 0], ['1000', 0, 800], ['2620', 0, 4000]], 'FIN-001');
  // 4. External professional service liability: services received in January, not yet billed.
  je('2026-01-31', 'Legal services received in January, not yet billed', S, [['5320', 1500, 0], ['2210', 0, 1500]], 'ACCR-001');
  // 5. Promissory note documenting that underlying obligation. The firm's invoice SLO-0101 arrives and is
  //    settled by a promissory note: the accrued obligation becomes a note payable. No expense is recorded
  //    again and no bill is entered, so the expenditure is recognized once.
  const note = je('2026-02-10', 'Promissory note issued to Sample Law Office for invoice SLO-0101 (services accrued in January)', S, [['2210', 1500, 0], ['2600', 0, 1500]], 'NOTE-001');
  // 6. Partial payment and settlement of the note, with interest.
  je('2026-03-10', 'Partial payment on note NOTE-001, with interest', S, [['2600', 500, 0], ['5700', 15, 0], ['1000', 0, 515]], 'NOTE-001');
  // 7. Research expenditures, charged to the project.
  const labBill = doc('bill', S, lab, '2026-02-12', [['Research materials for RD-DEMO-001', 340, '5610', rd1.id], ['Instrument calibration for RD-DEMO-001', 260, '5610', rd1.id]], 'SLS-2201');
  // 8. Accounts payable: a software license, paid in part.
  const swBill = doc('bill', S, software, '2026-02-20', [['Annual development tool license', 900, '5310']], 'ESL-77');
  books.payDoc('bill', swBill.id, { date: '2026-03-05', amount: 400, account: '1000', method: 'Check', reference: '1001' });
  books.payDoc('bill', labBill.id, { date: '2026-03-12', amount: 600, account: '1000', method: 'Check', reference: '1002' });
  // 9. Accounts receivable: consulting and research services to the corporation, paid in part.
  const inv1 = doc('invoice', S, customerCorp, '2026-02-28', [['Consulting services, February', 2400, '4820'], ['Research and development services, RD-DEMO-001', 1800, '4810', rd1.id]], 'PO-DEMO-17');
  books.payDoc('invoice', inv1.id, { date: '2026-03-20', amount: 2000, account: '1000', method: 'ACH', reference: 'ACH-DEMO-1' });
  doc('invoice', S, customerInst, '2026-03-15', [['Software license, archive tools, one year', 1200, '4830']], 'PIL-DEMO-3');
  // A transfer between the proprietor and the business: a withdrawal.
  je('2026-03-25', 'Proprietor withdrawal', S, [['3220', 300, 0], ['1000', 0, 300]], 'WD-001');
  // The corporation and the institution keep their own books.
  je('2026-01-02', 'Opening capital', corp.id, [['1000', 25000, 0], ['3900', 0, 25000]], 'OPEN-CORP');
  // The corporation records the same invoice on its own books, as its payable, and its partial payment.
  je('2026-02-28', `Invoice ${inv1.id} from Example Proprietor Consulting`, corp.id, [['5320', 2400, 0], ['5610', 1800, 0], ['2000', 0, 4200]], inv1.id);
  je('2026-03-20', `Partial payment of invoice ${inv1.id}`, corp.id, [['2000', 2000, 0], ['1000', 0, 2000]], 'ACH-DEMO-1');
  je('2026-01-02', 'Opening balance', inst.id, [['1000', 8000, 0], ['3900', 0, 8000]], 'OPEN-INST');
  je('2026-01-03', 'Opening balance', 'main', [['1000', 5000, 0], ['3900', 0, 5000]], 'OPEN-MAIN');

  // 10. Financial reconciliation: the proprietorship's bank account for March, reconciled to a zero difference.
  //     The bank statement balance below is what the fictional bank reported; the last withdrawal had not cleared.
  const r = recon.start({ account: '1000', entity: S, statement_date: '2026-03-31', statement_balance: 0 });
  const lines = recon.detail(r.id).lines || recon.bankLines(recon.get(r.id));
  const cleared = lines.filter(l => !(l.reference === 'WD-001' || /withdrawal/i.test(l.memo || '')));
  const balance = cleared.reduce((t, l) => t + Math.round(Number(l.amount) * 100), 0) / 100;
  recon.update(r.id, { statement_balance: balance, cleared: cleared.map(l => l.key) });
  recon.finish(r.id);

  // Memorandum records on the Volume III forms: they point to the entries above and carry analysis amounts
  // (valuations, hypothetical credits) that never post. The six volume folders go in the proprietorship's kit.
  const kit = new Kit(store), admin = new Enterprise(store, books, { org, kit });
  store.writeSettings({ ...store.readSettings(), instruments_entity: S });
  admin.setupVolumes();
  const officer = org.officers().find(o => o.entity === S);
  const rec = (form, input) => Object.hasOwn(FORMS, form) && admin.save({ form, entity: S, officers: officer ? [officer.id] : [], ...input });
  rec('SVC-010', { title: 'Valuation of services performed by the proprietor, Q1 (DEMO)', date: '2026-03-31', project: rd1.id,
    memorandum: [{ label: 'Internal service valuation', amount: 6000, basis: '40 hours at a standard rate of 150.00 (fictional)' }], notes: 'Demonstration. The proprietor\'s own services are valued here for analysis only; they are not wages and are not posted.\n' });
  rec('LIA-001', { title: 'Legal services obligation documented by promissory note NOTE-001 (DEMO)', date: '2026-02-10', contact: lawOffice.id, transactions: [note.id],
    memorandum: [{ label: 'Projected interest to maturity', amount: 45, basis: 'Remaining principal at the note rate (fictional)' }], notes: 'Demonstration. The obligation was recognized once, by the January accrual; the note documents it.\n' });
  rec('EXP-001', { title: 'Business insurance paid personally by the proprietor (DEMO)', date: '2026-01-08', transactions: [personal.id], notes: 'Demonstration. Recorded as an expense and a capital contribution.\n' });
  rec('CRD-002', { title: 'Research credit eligibility, RD-DEMO-001 (DEMO)', date: '2026-03-31', project: rd1.id, transactions: [labBill.id],
    memorandum: [{ label: 'Hypothetical research credit (not claimed)', amount: 60, basis: '10% of qualified research expenditures of 600.00 (illustration only)' }], notes: 'Demonstration. A hypothetical amount for analysis; no credit is claimed or recorded.\n' });

  return { store, books, built: true, entities: { sole, corp, inst }, projects: { rd1, rd2 } };
}

module.exports = { build, isDemoVault, DEMO_ACCOUNTS };
