// Business steps: how to start a corporation and how to manage a business, step by step, from the SBA business guide
// (10 steps to start your business; Launch your business; Manage your business) and IRS Publication 583. Each step
// earns tokens. A step the app already records (an entity formed, a kit template, a reconciliation) earns under that
// code when it is done; every other step is recorded here with its date and proof, and earns under its own code.
const { fileSafe } = require('./store');
const { BookError } = require('./books');

const FOLDER = 'Business Steps';
const fail = msg => { throw new BookError(msg); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

// [code, part, section, step, tokens, every]. every: once, year, quarter, or each (each record, named by its proof).
// A code from the Token Index (ENT-1, KIT-1 …) in place of a new one means the app already awards the step.
const S = 'Start a corporation', M = 'Manage a business';
const STEPS = [
  ['STR-1', S, 'Conduct market research', 'Market research written and filed in the kit', 10, 'once'],
  ['STR-2', S, 'Write your business plan', 'Business plan written and filed in the kit', 15, 'once'],
  ['STR-3', S, 'Fund your business', 'Funding received and posted (capital contributed or loan recorded)', 15, 'each'],
  ['STR-4', S, 'Pick your business location', 'Business location chosen, with zoning and local requirements checked', 10, 'once'],
  ['ENT-1', S, 'Choose a business structure', 'Entity formed with its corporate kit', 50, 'auto'],
  ['STR-5', S, 'Choose your business name', 'Business name searched and registered (state, DBA or trademark where used)', 10, 'each'],
  ['KIT-1', S, 'Register your business', 'Articles of incorporation or organization filed with the state and kept in the kit', 25, 'auto'],
  ['STR-6', S, 'Register your business', 'Registered agent appointed', 10, 'once'],
  ['STR-7', S, 'Get federal and state tax IDs', 'Employer Identification Number (EIN) obtained and its letter filed in the kit', 15, 'once'],
  ['STR-8', S, 'Get federal and state tax IDs', 'State tax ID obtained', 10, 'each'],
  ['STR-9', S, 'Apply for licenses and permits', 'Business license or permit obtained', 10, 'each'],
  ['KCH-3', S, 'Apply for licenses and permits', 'Food permit or food handler card recorded with its expiry as a compliance reminder', 10, 'auto'],
  ['STR-10', S, 'Open a business bank account', 'Business bank account opened', 15, 'each'],
  ['STR-11', S, 'Get business insurance', 'Business insurance policy in force', 10, 'each'],
  ['KIT-1', S, 'Corporate formalities', 'Bylaws or operating agreement adopted and kept in the kit', 25, 'auto'],
  ['KIT-2', S, 'Corporate formalities', 'Organizational meeting held and its minutes made in the kit', 15, 'auto'],
  ['OFF-1', S, 'Corporate formalities', 'Officers and directors appointed with term and authority', 10, 'auto'],
  ['STR-12', S, 'Corporate formalities', 'Shares issued or membership interests recorded in the ledger', 15, 'each'],
  ['STR-13', S, 'Corporate formalities', 'Tax year and accounting method chosen', 5, 'once'],
  ['STR-14', S, 'Corporate formalities', 'S corporation election filed (Form 2553), where chosen', 10, 'once'],
  ['STR-15', S, 'Register your business', 'Registered to do business in another state (foreign qualification)', 10, 'each'],
  ['STR-16', S, 'Register your business', 'Initial report or tax board registration filed with the state', 10, 'once'],

  ['BNK-1', M, 'Manage your finances', 'Bank reconciliation finished at 0.00 for one account and one month', 25, 'auto'],
  ['BUD-1', M, 'Manage your finances', 'Annual budget adopted', 25, 'auto'],
  ['RPT-1', M, 'Manage your finances', 'Financial report (balance sheet, cash flow) saved to the vault', 10, 'auto'],
  ['MNG-1', M, 'Manage your finances', 'Accountant or bookkeeper engaged and the agreement filed in the kit', 10, 'each'],
  ['MNG-2', M, 'Hire and manage employees', 'Employee hired with Form W-4 and Form I-9 on file', 5, 'each'],
  ['MNG-3', M, 'Hire and manage employees', 'New hire reported to the state new hire directory', 5, 'each'],
  ['MNG-4', M, 'Hire and manage employees', 'Payroll run posted', 5, 'auto'],
  ['MNG-5', M, 'Hire and manage employees', "Workers' compensation coverage in force", 10, 'year'],
  ['MNG-6', M, 'Pay taxes', 'Employment tax return filed (Form 941 or Form 943)', 15, 'quarter'],
  ['MNG-7', M, 'Pay taxes', 'Federal unemployment tax return filed (Form 940)', 15, 'year'],
  ['MNG-8', M, 'Pay taxes', 'Forms W-2 and W-3 filed and given to employees', 10, 'year'],
  ['MNG-9', M, 'Pay taxes', 'Forms 1099-NEC and 1099-MISC filed and given to payees', 10, 'year'],
  ['MNG-10', M, 'Pay taxes', 'Income tax return filed (Form 1120, 1120-S, 1065 or Schedule C)', 25, 'year'],
  ['MNG-11', M, 'Pay taxes', 'Estimated tax paid', 5, 'quarter'],
  ['MNG-12', M, 'Pay taxes', 'State tax return filed', 15, 'year'],
  ['MNG-13', M, 'Pay taxes', 'Sales tax return filed', 5, 'each'],
  ['KIT-2', M, 'Stay legally compliant', 'Annual meeting of directors or members held and its minutes made in the kit', 15, 'auto'],
  ['MNG-14', M, 'Stay legally compliant', 'Annual report or biennial statement filed with the state', 15, 'year'],
  ['MNG-15', M, 'Stay legally compliant', 'Franchise tax paid, where it applies', 10, 'year'],
  ['MNG-16', M, 'Stay legally compliant', 'License or permit renewed', 10, 'each'],
  ['MNG-17', M, 'Stay legally compliant', 'Required employee-rights posters displayed', 5, 'year'],
  ['KIT-1', M, 'Stay legally compliant', 'Articles of amendment filed after a change and kept in the kit', 25, 'auto'],
  ['MNG-18', M, 'Stay legally compliant', 'Health coverage reported to the IRS (50 or more employees)', 10, 'year'],
  ['CMP-1', M, 'Stay legally compliant', 'Compliance item marked done before its due date', 15, 'auto'],
  ['MNG-19', M, 'Buy assets and equipment', 'Asset bought or leased and recorded in the books', 5, 'each'],
  ['MNG-20', M, 'Buy assets and equipment', 'Lease reviewed and filed in the kit', 10, 'each'],
  ['MNG-21', M, 'Marketing and sales', 'Marketing plan written and filed in the kit', 15, 'once'],
  ['MNG-22', M, 'Marketing and sales', 'Marketing plan measured and updated', 10, 'year'],
  ['MNG-23', M, 'Marketing and sales', 'Payment method set up (merchant account, check policy, online payments)', 5, 'each'],
  ['MNG-24', M, 'Marketing and sales', 'Form 8300 filed for cash over $10,000', 10, 'each'],
  ['MNG-25', M, 'Strengthen your cybersecurity', 'Cybersecurity plan written and filed in the kit', 15, 'once'],
  ['MNG-26', M, 'Strengthen your cybersecurity', 'Staff trained on cybersecurity', 10, 'year'],
  ['MNG-27', M, 'Strengthen your cybersecurity', 'Access reviewed (multi-factor authentication on, departed users removed)', 5, 'quarter'],
  ['EXP-1', M, 'Strengthen your cybersecurity', 'Kit exported or full backup taken', 10, 'auto'],
  ['MNG-28', M, 'Prepare for emergencies', 'Business risk assessed', 10, 'year'],
  ['MNG-29', M, 'Prepare for emergencies', 'Emergency response plan written and filed in the kit', 15, 'once'],
  ['MNG-30', M, 'Prepare for emergencies', 'Emergency response plan practiced with staff', 10, 'year'],
  ['MNG-31', M, 'Close or sell your business', 'Decision to close or sell agreed in writing', 15, 'once'],
  ['MNG-32', M, 'Close or sell your business', 'Dissolution filed in each state where registered', 25, 'each'],
  ['MNG-33', M, 'Close or sell your business', 'Registrations, permits, licenses and trade names cancelled', 10, 'once'],
  ['MNG-34', M, 'Close or sell your business', 'Final tax returns filed and the EIN account closed', 25, 'once'],
  ['MNG-35', M, 'Close or sell your business', 'Business valuation obtained', 15, 'once'],
  ['MNG-36', M, 'Close or sell your business', 'Sale agreement signed and filed in the kit', 25, 'once'],
].map(([code, part, section, step, tokens, every]) => ({ code, part, section, step, tokens, every }));
// The codes recorded on this screen (the rest are earned where the app records them).
const OWN = STEPS.filter(s => s.every !== 'auto');

class Steps {
  constructor(store, books) { this.s = store; this.b = books; }
  list() { return this.s.list(FOLDER).map(x => ({ ...x, entity: x.entity || 'main' })).sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id)); }
  period(step, date, proof) {
    if (step.every === 'once') return 'once';
    if (step.every === 'year') return date.slice(0, 4);
    if (step.every === 'quarter') return `${date.slice(0, 4)}-Q${Math.ceil(Number(date.slice(5, 7)) / 3)}`;
    return fileSafe(proof).slice(0, 60);
  }
  record(input) {
    const step = OWN.find(s => s.code === input.code); if (!step) fail('Choose the step.');
    if (!isDate(input.date)) fail('Enter the date the step was done.');
    const proof = String(input.proof || '').trim(); if (!proof) fail('Enter the proof: the document in the kit, or the filing or reference number.');
    const entity = String(input.entity || 'main');
    if (entity !== 'main' && !this.b.entities().some(e => e.id === entity)) fail('Unknown organization.');
    const period = this.period(step, input.date, proof);
    const id = `${step.code} ${entity} ${period}`;
    if (this.list().some(x => x.id === id)) fail(step.every === 'once' ? 'This step is already recorded.' : step.every === 'each' ? 'This proof is already recorded for this step.' : `This step is already recorded for ${period}.`);
    const x = { id, code: step.code, entity, date: input.date, period, proof, by: String(input.by || '').trim(), notes: String(input.notes || '').trim() };
    const body = `# ${step.step}\n\n${step.part} · ${step.section}\n\nDate: ${x.date}\nProof: ${x.proof}${x.by ? `\nBy: ${x.by}` : ''}\n${x.notes ? `\n${x.notes}\n` : ''}`;
    return this.s.save(FOLDER, { ...x, tags: ['church-cms/business-steps'] }, `${fileSafe(id)}.md`, body);
  }
  remove(id) { if (!this.s.remove(FOLDER, id)) fail('Step not found.'); }
}

module.exports = { Steps, STEPS, OWN, FOLDER };
