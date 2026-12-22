// Builds the demonstration vault: fictional organizations, people, projects and balanced example
// transactions that show multi-entity administration. Everything is made through the app's own
// engine, so the examples follow the same rules as real records.
//
// Safety:
// - It only ever writes into a new, empty folder, or into a vault it built before (Settings say
//   demonstration: true). It refuses any other vault, so it can never post to live books.
// - Every name is fictional and marked. No government identification numbers are entered:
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


// The AI Council's 13 officers, from the personnel registry and their full biographies in public/personnel.
// Fictional personas (the registry marks them so). Their pages show the portrait, role, short profile, duties
// from the registry's position description, and the full biography under Full bio.
function seedCouncilOfficers(store, org) {
  const base = path.join(__dirname, '..', 'public', 'personnel');
  let reg; try { reg = JSON.parse(fs.readFileSync(path.join(base, 'registry', 'Agent Registry.json'), 'utf8')).agents; } catch { return 0; }
  const have = new Set(org.officers().map(o => String(o.name || '').toLowerCase()));
  const photos = store.p('Assets', 'Photos'); fs.mkdirSync(photos, { recursive: true });
  const read = f => { try { return fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'); } catch { return ''; } };
  let n = 0;
  for (const a of reg) {
    if (have.has(a.name.toLowerCase())) continue;
    const bioFile = read(path.join(base, 'biographies', `${a.agent_id}.md`));
    const bio = bioFile.replace(/^---\n[\s\S]*?\n---\n/, '').replace(/^\s*# .*\n/, '').trim();
    const summary = ((bio.match(/^\*([^*][\s\S]*?)\*\s*$/m) || [])[1] || '').trim();
    const prof = read(path.join(base, 'registry', 'Profiles', `${a.name}.md`));
    const pos = (prof.match(/## Position description\n+([\s\S]*?)(?=\n## |$)/) || [])[1] || '';
    const duties = pos.split('\n').map(l => l.replace(/^\s*[-*]\s+/, '').trim()).filter(Boolean).join('\n');
    let photo = '';
    const head = path.join(base, a.portrait || `Headshots/${a.name}.png`);
    if (fs.existsSync(head)) { const f = `${a.agent_id}${path.extname(head)}`; fs.copyFileSync(head, path.join(photos, f)); photo = `Assets/Photos/${f}`; }
    org.saveOfficer({ name: a.name, title: a.role, body: 'AI Council', entity: 'main', department: a.department || '', photo, summary, bio, duties,
      notes: 'AI Council officer: a fictional persona from the ICC personnel registry.' });
    n++;
  }
  return n;
}


// A year of fictional activity across every screen, so each page has something to show and test. Added once
// (Settings: demo_year: true), to a new demo or to an existing one, without deleting anything. Every record is
// marked and made through the app's own rules, so the books balance. Returns the steps that failed.
async function seedYear(store, books, org) {
  const st = store.readSettings();
  if (st.demo_year) return [];
  // Marked first, so a second copy of DRMA starting at the same moment cannot add the year again.
  store.writeSettings({ ...st, demo_year: true });
  const errors = [], step = async (name, f) => { try { await f(); } catch (e) { errors.push(`${name}: ${e.message}`); } };
  const { Events } = require('./events'), { Care } = require('./care'), { Volunteers } = require('./volunteers'), { Tasks } = require('./tasks');
  const { Legal } = require('./legal'), { Budgets } = require('./budgets'), { Ops } = require('./ops');
  const { Projects, Strategy, Sops, Purchasing } = require('./planning'), { Correspondence } = require('./imports');
  const events = new Events(store, books), care = new Care(store, books), vols = new Volunteers(store, books), legal = new Legal(store, books);
  const budgets = new Budgets(store, books), ops = new Ops(store, books, org), tasks = new Tasks(store, books, org, () => ({}));
  const pad = n => String(n).padStart(2, '0'), d = (m, day) => `2026-${pad(m)}-${pad(day)}`;
  const MONTHS = [4, 5, 6, 7, 8, 9, 10, 11, 12];
  const latest = m => m === 12 ? 14 : 28;   // nothing after mid-December

  // Members of the church.
  const people = [];
  await step('members', () => {
    for (const [name, extra] of [['Avery Sample', { household: 'Sample household' }], ['Riley Example', {}], ['Quinn Placeholder', {}],
      ['Drew Specimen', { household: 'Specimen household' }], ['Taylor Fictional', {}], ['Jamie Testcase', {}]])
      people.push(books.saveContact({ name, kind: 'member', membership_status: 'member', email: '', member_since: '2025-09-07', ...extra, notes: '' }));
  });
  const all = () => people.length ? people : books.contacts().filter(c => c.kind === 'member');

  // Giving: a batch every month, posted to the books, and two pledges.
  await step('giving', () => {
    for (const m of MONTHS) {
      const gifts = all().slice(0, 5).map((p, i) => ({ donor: p.id, fund: i === 4 ? 'building' : i === 3 ? 'missions' : 'general', amount: 600 + i * 150 + m * 20, method: i % 2 ? 'Online' : 'Check', check_no: i % 2 ? '' : String(1000 + m * 10 + i) }));
      if (m === 10) gifts.push({ donor: all()[0].id, fund: 'general', amount: 150, method: 'Check', goods: 'Harvest dinner ticket', goods_value: 40 });
      const b = org.saveBatch({ date: d(m, 7), deposit_account: '1000', entity: 'main', memo: `Sunday offerings, ${m}/2026`, gifts });
      org.postBatch(b.id);
    }
    org.savePledge({ donor: all()[4].id, fund: 'building', amount: 1200, start: '2026-04-01', end: '2026-12-31', frequency: 'monthly', campaign: 'Building fund' });
    org.savePledge({ donor: all()[3].id, fund: 'missions', amount: 600, start: '2026-04-01', end: '2026-12-31', frequency: 'monthly', campaign: 'Missions' });
  });

  // Bills and invoices for the church: utilities and insurance each month, some paid; a facility rental invoiced.
  await step('bills and invoices', () => {
    const vendor = books.saveContact({ name: 'Sample Utility Company', kind: 'vendor', email: '' });
    const renter = books.saveContact({ name: 'Example Community Group', kind: 'customer', email: '' });
    for (const m of MONTHS) {
      const bill = books.saveDoc('bill', { entity: 'main', contact: vendor.id, date: d(m, 3), due_date: d(m, 20), reference: `UTIL-${m}`, notes: '',
        lines: [{ description: `Electricity and water, ${m}/2026`, qty: 1, rate: 210 + m * 4, account: '5100', fund: 'general' }] });
      books.postDoc('bill', bill.id);
      if (m < 11) books.payDoc('bill', bill.id, { date: d(m, 18), amount: 210 + m * 4, account: '1000', method: 'Check', reference: String(2000 + m) });
    }
    for (const m of [5, 8, 11]) {
      const inv = books.saveDoc('invoice', { entity: 'main', contact: renter.id, date: d(m, 1), due_date: d(m, 30), reference: `RENT-${m}`, notes: '',
        lines: [{ description: 'Fellowship hall rental', qty: 1, rate: 300, account: '4300', fund: 'general' }] });
      books.postDoc('invoice', inv.id);
      if (m !== 11) books.payDoc('invoice', inv.id, { date: d(m, 20), amount: 300, account: '1000', method: 'Check', reference: `R${m}` });
    }
  });

  // Payroll: a staff member and a minister, paid monthly.
  await step('payroll', () => {
    const staff = ops.saveEmployee({ name: 'Sam Example', title: 'Office Administrator', worker_type: 'w2', pay_type: 'salary', rate: 14400, pay_frequency: 'monthly', entity: 'main', fund: 'general', expense_account: '5010', hire_date: '2026-04-01', w4_on_file: true, i9_on_file: true });
    const pastor = ops.saveEmployee({ name: 'Pat Placeholder', title: 'Pastor', worker_type: 'clergy', pay_type: 'salary', rate: 24000, pay_frequency: 'monthly', housing_allowance: 600, entity: 'main', fund: 'general', expense_account: '5000', hire_date: '2026-04-01', w4_on_file: true, i9_on_file: true });
    for (const m of MONTHS) {
      const r = ops.saveRun({ pay_date: d(m, latest(m)), period_start: d(m, 1), period_end: d(m, latest(m)), bank_account: '1000', memo: `Payroll ${m}/2026`, lines: [{ employee: staff.id }, { employee: pastor.id }] });
      ops.postRun(r.id);
    }
  });

  // A budget for the year.
  await step('budget', () => budgets.save({ year: '2026', entity: 'main', lines: [['4000', 36000], ['4100', 9000], ['4200', 8000], ['4300', 900], ['5000', 18000], ['5010', 10800], ['5100', 2600], ['5130', 1200], ['5200', 800]].map(([account, amount]) => ({ account, amount })) }));

  // Events with sign-ups and check-ins.
  await step('events', () => {
    const svc = events.save({ title: 'Sunday Worship', date: '2026-11-01', start: '10:00', end: '11:30', location: 'Sanctuary', category: 'Worship service', registration: false, repeat: 'weekly', repeat_count: 8 });
    const dinner = events.save({ title: 'Harvest Dinner', date: '2026-10-17', start: '17:30', end: '19:30', location: 'Fellowship hall', category: 'Fellowship', registration: true, capacity: 60 });
    all().slice(0, 4).forEach((p, i) => events.register(dinner.id, { contact: p.id, guests: i % 2 }));
    events.checkIn(dinner.id, 0); events.checkIn(dinner.id, 1);
    const study = events.save({ title: 'Bible Study', date: '2026-12-22', start: '19:00', end: '20:00', location: 'Room 2', category: 'Bible study', registration: true, capacity: 15 });
    all().slice(2, 5).forEach(p => events.register(study.id, { contact: p.id, guests: 0 }));
    void svc;
  });

  // Care log and volunteers.
  await step('care', () => {
    care.save({ contact: all()[1].id, date: '2026-11-04', kind: 'hospital visit', summary: 'Visited after surgery', follow_up: '2026-11-18', by: 'Presiding Elder' });
    care.save({ contact: all()[2].id, date: '2026-11-20', kind: 'phone call', summary: 'Called to check in', by: 'Office' });
    care.save({ contact: all()[3].id, date: '2026-12-02', kind: 'prayer request', summary: 'Asked for prayer for family travel', private: true, by: 'Office' });
  });
  await step('volunteers', () => {
    const sh = vols.saveShift({ role: 'Greeter', date: '2026-11-08', start: '09:30', end: '10:30', location: 'Front doors', needed: 2, notes: '' });
    vols.signUp(sh.id, all()[0].id); vols.signUp(sh.id, all()[1].id);
    vols.record(sh.id, [{ contact: all()[0].id, served: true }, { contact: all()[1].id, served: true }]);
    const k = vols.saveShift({ role: 'Kitchen prep', date: '2026-12-20', start: '15:00', end: '17:00', location: 'Kitchen', needed: 3, notes: '' });
    vols.signUp(k.id, all()[2].id);
  });

  // Officer tasks: one done, one open, one overdue.
  await step('tasks', async () => {
    const off = org.officers().filter(o => o.current && o.entity === 'main');
    const who = off.slice(0, 2).map(o => o.id);
    const a = await tasks.save({ title: 'Renew the property insurance', assigned: who, due: '2026-11-15', priority: 'High', status: 'Open', details: 'Compare two quotes and renew before the policy lapses.', notify_email: false, notify_chat: false });
    await tasks.addUpdate(a.id, { text: 'Policy renewed.', by: 'Office', status: 'Done', notify: false });
    await tasks.save({ title: 'Prepare the 2027 budget draft', assigned: who, due: '2027-01-10', priority: 'Normal', status: 'In progress', details: 'Draft by ministry, for the council\'s January meeting.', notify_email: false, notify_chat: false });
    await tasks.save({ title: 'Collect conflict of interest statements', assigned: who, due: '2026-12-01', priority: 'Normal', status: 'Open', details: 'One signed statement from each officer and council member.', notify_email: false, notify_chat: false });
  });

  // Compliance: some reminders marked done.
  await step('compliance', () => {
    for (const c of ops.compliance().filter(x => x.active && (x.entity || 'main') === 'main').slice(0, 4)) {
      const occ = ops.occurrences(c, '2026-04-01', '2026-12-14');
      if (occ.length) ops.completeCompliance(c.id, occ[0]);
    }
  });

  // Correspondence.
  await step('correspondence', () => new Correspondence(store).import([
    { name: 'letter.eml', text: 'From: Example Community Group <group@example.org>\nTo: office@example.org\nSubject: Fellowship hall booking for November\nDate: Mon, 02 Nov 2026 09:15:00 -0800\nMessage-ID: <demo-hall@example.org>\n\nWe would like to book the fellowship hall again in November.' },
    { name: 'reply.eml', text: 'From: office@example.org\nTo: Example Community Group <group@example.org>\nSubject: Re: Fellowship hall booking for November\nDate: Tue, 03 Nov 2026 11:02:00 -0800\nMessage-ID: <demo-hall-reply@example.org>\n\nThe hall is yours on the 14th.' },
  ], { entity: 'main' }));

  // Projects: milestones; strategy: an objective with key results; SOPs; a purchase order.
  await step('planning', () => {
    const projects = new Projects(store, books), strategy = new Strategy(store, books, { org, budgets });
    const bp = books.program('building-project');
    if (bp) { projects.save({ ...bp, status: 'active', start: '2026-04-01', end: '2027-06-30' });
      const m1 = projects.saveMilestone('building-project', { title: 'Architect chosen', due: '2026-06-30', status: 'completed' });
      const first = m1.milestones[0];
      projects.saveMilestone('building-project', { title: 'Permits filed', due: '2026-12-01', status: 'active', depends: first.id });
      projects.saveMilestone('building-project', { title: 'Ground breaking', due: '2027-03-15', status: 'planned' }); }
    const o = strategy.saveObjective({ title: 'Build a six-month reserve', owner: 'Treasurer', status: 'active', start: '2026-04-01', due: '2027-03-31', entity: 'main', description: 'Six months of operating costs held in the bank, so the church can meet a bad month without borrowing.' });
    strategy.saveKeyResult(o.id, { title: 'Cash and bank reaches $20,000', kpi: 'cash', start_value: 5000, target: 20000, unit: '$', due: '2027-03-31' });
    strategy.saveKeyResult(o.id, { title: 'Monthly giving above $900', start_value: 600, current: 820, target: 900, unit: '$', due: '2026-12-31' });
    const sops = new Sops(store);
    sops.save({ title: 'Counting the Sunday offering', number: 'SOP-001', owner: 'Treasurer', status: 'approved', review_by: '2027-06-30', purpose: 'Two unrelated people count and sign the deposit report.', steps: '1. Count together.\n2. Both sign the deposit report.\n3. Deposit the same day.', entity: 'main' });
    sops.save({ title: 'Opening the building', number: 'SOP-002', owner: 'Office', status: 'draft', purpose: 'Unlock, lights, heating.', steps: '1. Unlock the front doors.\n2. Lights and heating on.', entity: 'main' });
    const item = org.items().find(i => /notebooks/i.test(i.name));
    if (item) { const po = new Purchasing(store, books, org).save({ supplier: 'Specimen Laboratory Supplies', date: '2026-11-20', entity: item.entity, lines: [{ item: item.id, qty: 10, unit_cost: 8 }], note: 'Notebooks for the research project.' });
      new Purchasing(store, books, org).setStatus(po.id, 'ordered'); }
  });

  // The Curia: a matter on the church's Cases screens, with time and a docket entry.
  await step('curia', () => {
    const client = all()[5];
    const m = legal.saveMatter({ title: 'Contract cause: hall rental dispute', kind: 'Contract cause', client: client.id, opened: '2026-11-10', status: 'open', responsible: 'Chancellor', rate: 0, description: 'Dispute over the deposit for the fellowship hall rental.', entity: 'main' });
    legal.addDocket(m.id, { date: '2026-11-10', entry: 'Petition received' });
    legal.saveTime({ matter: m.id, date: '2026-11-12', hours: 1.5, description: 'Reviewed the petition', billable: false, kind: 'time' });
    legal.saveEvent({ matter: m.id, date: '2026-12-18', time: '10:00', kind: 'Hearing', title: 'First hearing' });
  });

  store.writeSettings({ ...store.readSettings(), demo_year: true });
  return errors;
}


// More for the demo: the Lexicon (the definitions written for the vault, kept in demo-data/lexicon), council tasks,
// a closed council meeting with its turns and minutes, and church minutes. Added once (Settings: demo_extras: true).
// The council's turns are fictional sample text: the demo cannot assume the local AI engine is running.
async function seedExtras(store) {
  const st = store.readSettings();
  if (st.demo_extras) return [];
  store.writeSettings({ ...st, demo_extras: true });
  const errors = [], step = async (name, f) => { try { await f(); } catch (e) { errors.push(`${name}: ${e.message}`); } };
  await step('lexicon', () => {
    const from = path.join(__dirname, '..', 'demo-data', 'lexicon'), to = path.join(store.vault, '000. ARCHIVE', '900. LEXICON', '999. LEXICON INBOX');
    fs.mkdirSync(to, { recursive: true });
    for (const f of fs.readdirSync(from).filter(f => f.endsWith('.md'))) if (!fs.existsSync(path.join(to, f))) fs.copyFileSync(path.join(from, f), path.join(to, f));
  });
  await step('council', async () => {
    const { Council } = require('./council');
    const council = new Council(path.join(store.root, 'ICC'), path.join(__dirname, '..', 'public', 'personnel', 'registry'), null);
    const E = 'main';
    await council.dispatch(E, 'task-create', { agent: 'clara-holmes', title: 'Draft the 2027 budget narrative', details: 'Summarize this year against the budget and propose next year\'s totals.' });
    await council.dispatch(E, 'task-create', { agent: 'kaylie-miller', title: 'Prepare the minutes of the November council meeting', details: 'From the meeting record.' });
    const m = await council.dispatch(E, 'create-meeting', { title: 'Building fund planning', people: ['helena-ward', 'clara-holmes', 'leila-mensah', 'mateo-alvarez'],
      agenda: 'Plan the next steps of the building project: the permits, the fund-raising campaign and the budget.' });
    const say = (agent, body) => council.t.turn.insert({ id: require('crypto').randomBytes(6).toString('hex'), entity: E, meeting: m.id, agent, model: agent === 'owner' ? 'human' : 'sample text', sources: '[]', created: new Date().toISOString(), body });
    say('owner', 'Thank you all. The architect is chosen; the permits are next.');
    say('helena-ward', 'I will keep the permit timeline on the project board and report each milestone.');
    say('clara-holmes', 'The building fund stands where the books show it; I recommend we set a pledge goal before ground breaking.');
    say('leila-mensah', 'I can draft a campaign plan for the congregation.\nDELEGATE | nadia-rahman | Campaign announcement draft | One page for the newsletter.');
    say('mateo-alvarez', 'I will gather three contractor estimates once the permits are filed.');
    council.t.task.insert({ id: require('crypto').randomBytes(6).toString('hex'), entity: E, meeting: m.id, sender: 'leila-mensah', recipient: 'nadia-rahman', title: 'Campaign announcement draft', details: 'One page for the newsletter.', status: 'proposed', created: new Date().toISOString(), result: '' });
    await council.dispatch(E, 'close', { id: m.id });
  });
  await step('church minutes', () => {
    const dir = path.join(store.vault, '004. CHURCH RECORDS', '44. MINUTES');
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, '2026-11-15 Council of Elders, regular meeting.md');
    if (!fs.existsSync(f)) fs.writeFileSync(f, `---
title: "2026-11-15 Council of Elders, regular meeting"
category: Minutes
date: 2026-11-15
tags:
  - church-cms/kit
---
# Minutes: Council of Elders, regular meeting

**Date:** 15 November 2026 · **Called to order:** 7:00 p.m. by the Presiding Elder · **Present:** Casey Placeholder, Avery Sample, Riley Example · **Quorum:** present

1. **Minutes** of the October meeting approved as read.
2. **Treasurer's report** received and filed.
3. **Building project:** the report on the permits was heard. *Moved* by Avery Sample, *seconded* by Riley Example, that a pledge campaign begin in January. *Carried.*
4. **Adjourned** at 8:05 p.m.

Secretary: ______________________
`);
  });
  return errors;
}

function build(vault) {
  if (!isDemoVault(vault)) throw new Error(`${vault} is not an empty folder or a demonstration vault. The demonstration is only built in its own vault.`);
  const fresh = !fs.existsSync(vault) || !fs.readdirSync(vault).filter(f => !f.startsWith('.')).length;
  // The same numbered sections as a real DRMA vault.
  for (const d of ['003. ENTITIES', '004. CHURCH RECORDS', '005. PEOPLE', '006. OPERATIONS']) fs.mkdirSync(path.join(vault, d), { recursive: true });
  const store = new Store(vault, 'DRMA', 'numbered');
  const books = new Books(store), org = new Org(store, books), recon = new Recon(store, books);
  if (!fresh && books.journal().length) { seedCouncilOfficers(store, org); return { store, books, built: false }; }

  store.writeSettings({ ...store.readSettings(), demonstration: true, name: 'Fellowship of the Sample Valley',
    legal_name: 'Fellowship of the Sample Valley', ein: '', ...ADDRESS, email: 'office@example.org', phone: '555-0100' });

  for (const [code, name, type, group] of DEMO_ACCOUNTS) if (!books.account(code)) books.saveAccount({ code, name, type, group, description: '' });

  // The organizations. The church (main) is the ecclesiastical organization; the others stand on their own.
  const ent = (name, kit_type, kind, extra = {}) => books.saveEntity({ name, kit_type, kind, state: 'CA', ein: '', parent: 'none', ...ADDRESS, ...extra });
  const sole = ent('Example Proprietor Consulting', 'sole', 'California sole proprietorship',
    { legal_name: 'Alex Sample, doing business as Example Proprietor Consulting', description: 'Sole proprietorship: professional services, research and development, and software.' });
  const corp = ent('Sample Research Corporation', 'corporation', 'Corporation',
    { legal_name: 'Sample Research Corporation', description: 'A customer of the proprietorship and a research participant.' });
  const inst = ent('Placeholder Institute of Learning', 'nonprofit', 'Independent participating institution',
    { legal_name: 'Placeholder Institute of Learning', description: 'Independent institution: shares a research project without common ownership or authority.' });

  // People and organizations: customers, vendors and professional service providers.
  const c = (name, kind, extra = {}) => books.saveContact({ name, kind, email: '', ...extra });
  const customerCorp = c('Sample Research Corporation', 'customer', { notes: 'The demonstration corporation, as a customer of the proprietorship.' });
  const customerInst = c('Placeholder Institute of Learning', 'customer');
  const lawOffice = c('Sample Law Office', 'vendor', { roles: 'Professional service provider: legal' });
  const accountants = c('Example Accounting Services', 'vendor', { roles: 'Professional service provider: accounting' });
  const equipment = c('Placeholder Equipment Supply', 'vendor');
  const software = c('Example Software Licensing Co.', 'vendor');
  const lab = c('Specimen Laboratory Supplies', 'vendor');
  const alex = c('Alex Sample', 'member', { roles: 'Proprietor' });
  const jordan = c('Jordan Example', 'member');
  const casey = c('Casey Placeholder', 'member');
  const morgan = c('Morgan Specimen', 'member');

  // Officers and authorized representatives: the person (a legal person), the office (a functional capacity)
  // and the organization they act for are kept separate.
  org.saveOfficer({ person: alex.id, title: 'Proprietor', body: 'Officers', entity: sole.id, term_start: '2026-01-01', notes: '' });
  org.saveOfficer({ person: jordan.id, title: 'President', body: 'Officers', entity: corp.id, term_start: '2026-01-01', notes: '' });
  org.saveOfficer({ person: jordan.id, title: 'Authorized Representative', body: 'Officers', entity: corp.id, term_start: '2026-01-01', notes: 'Signs research agreements for the corporation (demonstration).' });
  org.saveOfficer({ person: casey.id, title: 'Presiding Elder', body: 'Elders', entity: 'main', term_start: '2026-01-01', notes: '' });
  org.saveOfficer({ person: morgan.id, title: 'Director', body: 'Board of Directors', entity: inst.id, term_start: '2026-01-01', notes: '' });
  seedCouncilOfficers(store, org);

  // Research and development projects.
  const rd1 = books.saveProgram({ name: 'RD-001 Sample Ledger Engine', kind: 'project', entity: sole.id, leader: alex.name, start: '2026-01-05', goal: 'A ledger engine prototype.', description: 'Research and development project.' });
  const rd2 = books.saveProgram({ name: 'RD-002 Shared Archive Study', kind: 'project', entity: inst.id, leader: morgan.name, start: '2026-02-01', goal: 'A study shared with the proprietorship under a services agreement, without common ownership.', description: 'Research project.' });

  // Institutional property and resources.
  org.saveItem({ name: 'Archival storage boxes', location: 'Office', entity: inst.id, category: 'Supplies', unit: 'box', unit_cost: 12, quantity: 40, cost_account: '5340', notes: '' });
  org.saveItem({ name: 'Laboratory notebooks', location: 'Office', entity: sole.id, program: rd1.id, category: 'Research materials', unit: 'each', unit_cost: 8, quantity: 25, cost_account: '5620', notes: '' });

  const je = (date, memo, entity, lines, reference = '') => books.saveEntry({ date, memo: `${memo}`, reference, lines: lines.map(([account, debit, credit, extra = {}]) => ({ account, debit, credit, entity, fund: 'general', memo, ...extra })) });
  const doc = (kind, entity, contact, date, lines, reference) => {
    const d = books.saveDoc(kind, { entity, contact: contact.id, date, reference, notes: '', lines: lines.map(([description, rate, account, program = '']) => ({ description, qty: 1, rate, account, program, fund: 'general' })) });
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
  const labBill = doc('bill', S, lab, '2026-02-12', [['Research materials for RD-001', 340, '5610', rd1.id], ['Instrument calibration for RD-001', 260, '5610', rd1.id]], 'SLS-2201');
  // 8. Accounts payable: a software license, paid in part.
  const swBill = doc('bill', S, software, '2026-02-20', [['Annual development tool license', 900, '5310']], 'ESL-77');
  books.payDoc('bill', swBill.id, { date: '2026-03-05', amount: 400, account: '1000', method: 'Check', reference: '1001' });
  books.payDoc('bill', labBill.id, { date: '2026-03-12', amount: 600, account: '1000', method: 'Check', reference: '1002' });
  // 9. Accounts receivable: consulting and research services to the corporation, paid in part.
  const inv1 = doc('invoice', S, customerCorp, '2026-02-28', [['Consulting services, February', 2400, '4820'], ['Research and development services, RD-001', 1800, '4810', rd1.id]], 'PO-17');
  books.payDoc('invoice', inv1.id, { date: '2026-03-20', amount: 2000, account: '1000', method: 'ACH', reference: 'ACH-0001' });
  doc('invoice', S, customerInst, '2026-03-15', [['Software license, archive tools, one year', 1200, '4830']], 'PIL-0003');
  // A transfer between the proprietor and the business: a withdrawal.
  je('2026-03-25', 'Proprietor withdrawal', S, [['3220', 300, 0], ['1000', 0, 300]], 'WD-001');
  // The corporation and the institution keep their own books.
  je('2026-01-02', 'Opening capital', corp.id, [['1000', 25000, 0], ['3900', 0, 25000]], 'OPEN-CORP');
  // The corporation records the same invoice on its own books, as its payable, and its partial payment.
  je('2026-02-28', `Invoice ${inv1.id} from Example Proprietor Consulting`, corp.id, [['5320', 2400, 0], ['5610', 1800, 0], ['2000', 0, 4200]], inv1.id);
  je('2026-03-20', `Partial payment of invoice ${inv1.id}`, corp.id, [['2000', 2000, 0], ['1000', 0, 2000]], 'ACH-0001');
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
  rec('SVC-010', { title: 'Valuation of services performed by the proprietor, Q1', date: '2026-03-31', project: rd1.id,
    memorandum: [{ label: 'Internal service valuation', amount: 6000, basis: '40 hours at a standard rate of 150.00' }], notes: 'Demonstration. The proprietor\'s own services are valued here for analysis only; they are not wages and are not posted.\n' });
  rec('LIA-001', { title: 'Legal services obligation documented by promissory note NOTE-001', date: '2026-02-10', contact: lawOffice.id, transactions: [note.id],
    memorandum: [{ label: 'Projected interest to maturity', amount: 45, basis: 'Remaining principal at the note rate' }], notes: 'Demonstration. The obligation was recognized once, by the January accrual; the note documents it.\n' });
  rec('EXP-001', { title: 'Business insurance paid personally by the proprietor', date: '2026-01-08', transactions: [personal.id], notes: 'Demonstration. Recorded as an expense and a capital contribution.\n' });
  rec('CRD-002', { title: 'Research credit eligibility, RD-001', date: '2026-03-31', project: rd1.id, transactions: [labBill.id],
    memorandum: [{ label: 'Hypothetical research credit (not claimed)', amount: 60, basis: '10% of qualified research expenditures of 600.00 (illustration only)' }], notes: 'Demonstration. A hypothetical amount for analysis; no credit is claimed or recorded.\n' });

  return { store, books, built: true, entities: { sole, corp, inst }, projects: { rd1, rd2 } };
}

// Sample records for the screens that start empty: strategy, SOPs and workflows, marks, the client trust ledger, inventory and
// purchase orders. Added once, to a new demo or an existing one (Settings: demo_samples: true); nothing is deleted.
async function seedSamples(store) {
  const st = store.readSettings();
  if (st.demo_samples) return [];
  store.writeSettings({ ...st, demo_samples: true });
  const errors = [], step = async (name, f) => { try { await f(); } catch (e) { errors.push(`${name}: ${e.message}`); } };
  const books = new Books(store), org = new Org(store, books);
  const { Projects, Strategy, Sops, Purchasing } = require('./planning'), { Budgets } = require('./budgets'), { Legal } = require('./legal'), { Marks } = require('./marks');
  const strategy = new Strategy(store, books, { org, budgets: new Budgets(store, books) }), sops = new Sops(store), purchasing = new Purchasing(store, books, org);
  const sole = books.entities().find(e => /proprietor/i.test(`${e.kind} ${e.name}`)) || { id: 'main' };

  await step('strategy', () => {
    const o1 = strategy.saveObjective({ title: 'Open the community kitchen to the public', owner: 'Kitchen Manager', status: 'active', start: '2026-09-01', due: '2027-06-30', entity: 'main',
      description: 'Serve two community meals a week from the fellowship hall kitchen, with a food establishment permit and trained volunteers.' });
    strategy.saveKeyResult(o1.id, { title: 'Food establishment permit issued', start_value: 0, current: 0, target: 1, unit: 'permit', due: '2027-01-31' });
    strategy.saveKeyResult(o1.id, { title: 'Volunteers with food handler cards', start_value: 2, current: 7, target: 12, unit: 'people', due: '2027-03-31' });
    strategy.saveKeyResult(o1.id, { title: 'Meals served each month', start_value: 0, current: 0, target: 400, unit: 'meals', due: '2027-06-30' });
    const o2 = strategy.saveObjective({ title: 'Grow regular monthly giving', owner: 'Treasurer', status: 'active', start: '2026-07-01', due: '2027-06-30', entity: 'main',
      description: 'Move members from occasional gifts to a monthly pledge, so the budget can be planned a year ahead.' });
    strategy.saveKeyResult(o2.id, { title: 'Households with a monthly pledge', start_value: 8, current: 14, target: 25, unit: 'households', due: '2027-06-30' });
    strategy.saveKeyResult(o2.id, { title: 'Pledged giving each month', start_value: 900, current: 1350, target: 2500, unit: '$', due: '2027-06-30' });
    const o3 = strategy.saveObjective({ title: 'Win two new consulting clients', owner: 'Proprietor', status: 'planned', start: '2027-01-01', due: '2027-12-31', entity: sole.id,
      description: 'Add two clients on retainer to steady the practice\'s income.' });
    strategy.saveKeyResult(o3.id, { title: 'Clients on retainer', start_value: 1, current: 1, target: 3, unit: 'clients', due: '2027-12-31' });
  });

  await step('sops and workflows', () => {
    sops.save({ kind: 'sop', title: 'Handling and storing cooked food', number: 'SOP-003', owner: 'Kitchen Manager', status: 'approved', review_by: '2027-09-30', entity: 'main',
      purpose: 'Keep food out of the temperature danger zone from cooking to serving.',
      steps: 'Cook to the safe internal temperature and check it with a probe thermometer.\nHold hot food at 135°F or above, cold food at 41°F or below.\nCool cooked food from 135°F to 70°F within two hours, then to 41°F within four more.\nLabel stored food with its name and date; use or discard within seven days.\nRecord temperatures on the kitchen log at each step.' });
    sops.save({ kind: 'sop', title: 'Paying a bill', number: 'SOP-004', owner: 'Treasurer', status: 'approved', review_by: '2027-06-30', entity: 'main',
      purpose: 'Every payment is approved, recorded and matched to its bill before money leaves the bank.',
      steps: 'Enter the bill with its invoice attached as a receipt.\nA second officer approves bills over $500.\nPay by check or bank transfer, never in cash.\nRecord the payment on the bill the same day.' });
    sops.save({ kind: 'workflow', title: 'Welcoming a new member', number: 'WF-001', owner: 'Secretary', status: 'approved', review_by: '2027-06-30', entity: 'main',
      purpose: 'From first visit to membership, each step has an owner and is recorded.',
      steps: 'Visitor card received and entered in People.\nWelcome letter sent within a week.\nMembership class attended.\nMembership approved by the council and entered in the register.\nMember ID card issued.' });
    sops.save({ kind: 'workflow', title: 'Buying supplies', number: 'WF-002', owner: 'Treasurer', status: 'approved', review_by: '2027-06-30', entity: 'main',
      purpose: 'Supplies are ordered against a budget line and received into inventory.',
      steps: 'Need raised and checked against the budget.\nPurchase order drafted and approved.\nOrder placed with the supplier.\nGoods received and counted into inventory.\nSupplier\'s bill entered and paid.' });
    sops.save({ kind: 'workflow', title: 'Closing the month', number: 'WF-003', owner: 'Treasurer', status: 'draft', entity: 'main',
      purpose: 'The books for each month are complete and reconciled by the 15th of the next.',
      steps: 'All deposits and bills for the month entered.\nEach bank account reconciled to its statement.\nReceipts matched to their entries.\nStatement of activities reviewed against the budget.\nReport sent to the council.' });
  });

  await step('marks', () => {
    const marks = new Marks(store, books);
    marks.saveSeal({ name: 'Corporate seal', custodian: 'Secretary', matrix_date: '2026-04-15', entity: 'main', notes: 'Embossing seal for certificates and minutes.' });
    marks.saveSeal({ name: 'Seal of the proprietor', custodian: 'Proprietor', matrix_date: '2026-05-01', entity: sole.id, notes: 'Stamp for contracts and invoices.' });
    marks.saveTrademark({ mark: 'Fellowship of the Sample Valley', classes: '41, 45', goods: 'Religious instruction; ministerial services', filed: '2026-06-10', serial_no: '90000001', entity: 'main' });
  });

  await step('client trust ledger', () => {
    const legal = new Legal(store, books);
    let m = legal.matters()[0];
    if (!m) { const client = books.contacts()[0]; m = legal.saveMatter({ title: 'Contract cause: hall rental dispute', kind: 'Contract cause', client: client.id, opened: '2026-11-10', status: 'open', responsible: 'Chancellor', rate: 0, entity: 'main' }); }
    legal.recordTrust({ matter: m.id, kind: 'deposit', date: '2026-11-12', amount: 750, memo: 'Deposit toward costs' });
    legal.recordTrust({ matter: m.id, kind: 'disbursement', date: '2026-11-20', amount: 120, memo: 'Filing fee' });
  });

  await step('inventory', () => {
    for (const x of [
      { name: 'Hymnals', location: 'Sanctuary', category: 'Worship', unit: 'each', unit_cost: 18, quantity: 120, reorder_level: 20 },
      { name: 'Communion cups', location: 'Sanctuary', category: 'Worship', unit: 'box', unit_cost: 24, quantity: 6, reorder_level: 2 },
      { name: 'Coffee', location: 'Kitchen', category: 'Hospitality', unit: 'lb', unit_cost: 9.5, quantity: 14, reorder_level: 5 },
      { name: 'Paper plates', location: 'Kitchen', category: 'Hospitality', unit: 'pack', unit_cost: 6, quantity: 10, reorder_level: 4 },
      { name: 'Printer paper', location: 'Office', category: 'Office', unit: 'ream', unit_cost: 7, quantity: 12, reorder_level: 5 },
    ]) if (!org.items().some(i => i.name === x.name && i.location === x.location)) org.saveItem({ ...x, entity: 'main' });
  });

  await step('purchase orders', () => {
    const item = (name, loc) => org.items().find(i => i.name === name && i.location === loc);
    const coffee = item('Coffee', 'Kitchen'), plates = item('Paper plates', 'Kitchen'), paper = item('Printer paper', 'Office');
    if (coffee && plates) { const po = purchasing.save({ supplier: 'Valley Restaurant Supply', date: '2026-12-01', due: '2026-12-10', entity: 'main', lines: [{ item: coffee.id, qty: 20, unit_cost: 9.25 }, { item: plates.id, qty: 10, unit_cost: 5.75 }], note: 'For the December community meals.' });
      purchasing.setStatus(po.id, 'ordered'); purchasing.receive(po.id, '2026-12-08'); }
    if (paper) { const po = purchasing.save({ supplier: 'Sampletown Office Supply', date: '2026-12-12', due: '2026-12-20', entity: 'main', lines: [{ item: paper.id, qty: 10, unit_cost: 6.8 }], note: 'Bulletins for Advent and Christmas.' });
      purchasing.setStatus(po.id, 'ordered'); }
  });
  return errors;
}

module.exports = { build, seedYear, seedExtras, seedSamples, isDemoVault, DEMO_ACCOUNTS };
