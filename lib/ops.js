// Operations that feed the books: the kitchen waste log, payroll, tax filing
// worksheets and the compliance calendar. Each one writes Markdown notes in the
// vault and, where money moves, a journal entry linked back to its source.
const { fileSafe } = require('./store');
const { BookError, cents, money, today, slug, addDays } = require('./books');
const { FORMS: TAX_FORMS, REF } = require('./taxforms');

const fail = msg => { throw new BookError(msg); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const esc = s => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
// Value of a quantity at a unit cost in cents, worked out the same way as the inventory list.
const valueOf = (qty, cost) => Math.round(Number((Number(qty || 0) * Number(cost || 0) * 100).toFixed(6)));
const num = (v, d = 0) => (v === '' || v === undefined || v === null || isNaN(Number(v)) ? d : Number(v));
const WASTE_FOLDER = 'Corporate Kit/Kitchen/Waste Log';
const GAAP_FOLDER = 'Tax Filings/Saved Filings';
const GAAP_TYPES = ['1120', '990', '1041', '1041-ES', '1040', '1040-ES', 'SchC'];
const WASTE_REASONS = ['spoiled', 'expired', 'dropped or damaged', 'overproduction', 'plate waste', 'freezer or power failure', 'recalled', 'other'];
const WORKER_TYPES = { w2: 'W-2 employee', clergy: 'Minister (W-2, no FICA withheld)', contractor: '1099 contractor' };
const PERIODS = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };

// 1099-NEC reporting threshold by the year the payments were made: $600 through 2025; $2,000 for 2026 (P.L. 119-21);
// $2,100 for 2027 (inflation adjusted). https://www.irs.gov/publications/p15 and https://www.irs.gov/instructions/i1099mec
// Later years use the amount in Settings until the IRS publishes theirs.
const FORM1099_THRESHOLDS = { 2026: 2000, 2027: 2100 };
function form1099Threshold(year, setting) {
  const y = Number(year);
  if (FORM1099_THRESHOLDS[y]) return FORM1099_THRESHOLDS[y];
  if (y <= 2025) return 600;
  return Number(setting) || FORM1099_THRESHOLDS[2027];
}

class Ops {
  constructor(store, books, org) { this.s = store; this.b = books; this.org = org; }

  // Pick a starting fund and program for kitchen records.
  defaults() {
    const funds = this.b.funds();
    const fund = (funds.find(f => f.restriction === 'unrestricted' && f.active) || funds[0] || {}).id || '';
    const kitchen = this.b.programs().find(p => p.id === 'kitchen') || this.b.programs().find(p => /kitchen/i.test(p.name));
    return { fund, kitchen: kitchen?.id || '' };
  }

  // ===================== kitchen waste log =====================
  waste() {
    return this.s.list(WASTE_FOLDER).filter(w => w.type === 'waste')
      .map(w => ({ ...w, qty: num(w.qty), unit_cost: num(w.unit_cost), value: num(w.value), status: w.status || 'posted' }))
      .sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  }
  wasteEntry(id) { return this.waste().find(w => w.id === String(id)); }

  // Saving a waste record posts it: the value moves from kitchen food costs into
  // Food Waste and Spoilage, and a linked inventory item is reduced as spoiled (its value comes out of the inventory account).
  saveWaste(input, originalId) {
    const st = this.s.readSettings();
    const existing = originalId ? this.wasteEntry(originalId) : null;
    if (originalId && !existing) fail('Waste record not found.');
    if (existing?.status === 'void') fail('A voided record cannot be edited.');
    if (!isDate(input.date)) fail('Enter the date.');
    const inv = input.inventory_item ? this.org.item(input.inventory_item) : null;
    if (input.inventory_item && !inv) fail('That inventory item no longer exists.');
    const item = String(input.item || inv?.name || '').trim();
    if (!item) fail('What was lost? Enter the item.');
    const qty = num(input.qty);
    if (qty <= 0) fail('Enter how much was lost.');
    const unitCost = input.unit_cost !== '' && input.unit_cost !== undefined ? num(input.unit_cost) : num(inv?.unit_cost);
    // A tracked inventory item on the books is lost at its inventory value, so its account keeps matching its stock.
    // Otherwise a typed dollar value wins, then quantity times unit cost.
    const onBooks = inv && (inv.opening_journal || inv.movements.some(m => m.journal));
    const valueC = onBooks ? valueOf(inv.quantity, inv.unit_cost) - valueOf(Math.round((inv.quantity - qty) * 1000) / 1000, inv.unit_cost)
      : num(input.value) > 0 ? cents(input.value) : valueOf(qty, unitCost);
    if (valueC <= 0) fail('Enter the dollar value lost, or a unit cost.');
    const expense = String(input.expense_account || st.waste_expense_account || '5530');
    // Waste of a tracked inventory item comes out of that item's inventory account; untracked food out of kitchen food costs.
    const credit = String(inv ? this.org.itemAccounts(inv).asset_account : input.credit_account || st.waste_credit_account || '5500');
    for (const a of [expense, credit]) if (!this.b.account(a)) fail(`Account ${a} is not in the chart of accounts. Choose the waste accounts in Settings.`);
    const d = this.defaults();
    const w = {
      id: existing ? existing.id : this.s.nextNumber('waste', x => !!this.wasteEntry(x)), type: 'waste', date: input.date, item, inventory_item: inv?.id || '',
      qty, unit: String(input.unit || inv?.unit || 'lb'), unit_cost: unitCost, value: money(valueC), reason: String(input.reason || 'spoiled'),
      program: input.program ?? existing?.program ?? d.kitchen, fund: input.fund || existing?.fund || d.fund, entity: input.entity || existing?.entity || this.b.kitchenEntity(),
      expense_account: expense, credit_account: credit, recorded_by: String(input.recorded_by || ''), notes: String(input.notes || ''),
      status: 'posted', journal: '', tags: ['church-cms/waste', 'church-cms/kitchen'],
    };
    if (existing) this.undoWaste(existing);
    const memo = `Waste ${w.id}: ${w.qty} ${w.unit} ${w.item} (${w.reason})`;
    const line = { fund: w.fund, entity: w.entity, program: w.program, memo };
    const je = this.b.saveEntry({ date: w.date, memo, reference: w.id, source: 'waste', source_id: w.id,
      lines: [{ ...line, account: expense, debit: w.value }, { ...line, account: credit, credit: w.value }] }, null, { allowSystem: true });
    w.journal = je.id;
    if (inv) this.org.moveItem(inv.id, { date: w.date, qty: w.qty, reason: 'spoiled', note: `Waste log ${w.id}` }, { post: false });
    return this.writeWaste(w, je);
  }

  undoWaste(w) {
    if (w.journal && this.b.entry(w.journal)) this.b.voidEntry(w.journal, { allowSystem: true });
    if (w.inventory_item && this.org.item(w.inventory_item)) this.org.moveItem(w.inventory_item, { date: today(), qty: w.qty, reason: 'adjust', note: `Reversed waste log ${w.id}` }, { post: false });
  }

  voidWaste(id) {
    const w = this.wasteEntry(id);
    if (!w) fail('Waste record not found.');
    if (w.status === 'void') return w;
    this.undoWaste(w);
    return this.writeWaste({ ...w, status: 'void' });
  }

  deleteWaste(id) {
    const w = this.wasteEntry(id);
    if (!w) fail('Waste record not found.');
    if (w.status !== 'void') fail('Void it first so the journal entry is reversed.');
    this.s.remove(WASTE_FOLDER, id);
  }

  writeWaste(w, je) {
    je = je || (w.journal ? this.b.entry(w.journal) : null);
    const sym = this.s.readSettings().currency_symbol || '$';
    const day = new Date(w.date + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
    const body = `# Waste ${w.id}: ${w.item}\n\n${w.status === 'void' ? '**VOID** (journal entry reversed)\n\n' : ''}${day} ${w.date}: lost **${w.qty} ${w.unit} of ${w.item}** (${w.reason}). That equates to **${sym}${Number(w.value).toFixed(2)}**.\n\n`
      + `| Debit | Credit | Amount |\n|---|---|---:|\n| ${esc(this.acct(w.expense_account))} | ${esc(this.acct(w.credit_account))} | ${sym}${Number(w.value).toFixed(2)} |\n\n`
      + `${je ? `Journal entry: ${this.b.link(je, je.id, false)}\n` : ''}${w.notes ? `\n## Notes\n\n${w.notes}\n` : ''}`;
    const { _file, _body, ...clean } = w;
    return this.s.save(WASTE_FOLDER, clean, `${w.date} ${fileSafe(w.id)} ${fileSafe(w.item)}.md`, body);
  }

  acct(id) { const a = this.b.account(id); return a ? `${a.code} ${a.name}` : String(id); }

  wasteSummary({ from, to, entity } = {}) {
    const rows = this.waste().filter(w => w.status !== 'void' && (!from || w.date >= from) && (!to || w.date <= to) && (!entity || (w.entity || 'main') === entity));
    const by = key => Object.values(rows.reduce((m, w) => { const k = w[key] || '—'; (m[k] ||= { key: k, count: 0, value: 0 }); m[k].count++; m[k].value += cents(w.value); return m; }, {}))
      .map(x => ({ ...x, value: money(x.value) })).sort((a, b) => b.value - a.value);
    return { from, to, count: rows.length, total: money(rows.reduce((t, w) => t + cents(w.value), 0)), byReason: by('reason'), byItem: by('item') };
  }

  // ===================== payroll =====================
  employees() {
    return this.s.list('Payroll/Employees').map(e => ({ ...e, rate: num(e.rate), housing_allowance: num(e.housing_allowance), federal_withholding: num(e.federal_withholding),
      federal_pct: num(e.federal_pct), state_withholding: num(e.state_withholding), state_pct: num(e.state_pct), other_deduction: num(e.other_deduction), active: e.active !== false }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  employee(id) { return this.employees().find(e => e.id === String(id)); }

  saveEmployee(input, originalId) {
    const existing = originalId ? this.employee(originalId) : null;
    const person = input.person ? this.b.contact(input.person) : null;
    if (input.person && !person) fail('Unknown person.');
    const name = String(input.name || person?.name || '').trim();
    if (!name) fail('Enter a name or choose a person.');
    if (!WORKER_TYPES[input.worker_type || 'w2']) fail('Choose the worker type.');
    if (this.employees().some(e => e.id !== existing?.id && e.name.toLowerCase() === name.toLowerCase())) fail(`${name} is already on payroll.`);
    const type = input.worker_type || 'w2';
    const tin = String(input.tin_last4 || '').replace(/\D/g, '').slice(-4);
    const e = {
      id: existing ? existing.id : slug(name, this.employees().map(x => x.id)), name, person: person?.id || '', worker_type: type,
      title: String(input.title || ''), pay_type: input.pay_type === 'hourly' ? 'hourly' : 'salary', rate: num(input.rate),
      pay_frequency: PERIODS[input.pay_frequency] ? input.pay_frequency : 'biweekly',
      housing_allowance: type === 'clergy' ? num(input.housing_allowance) : 0,
      federal_withholding: num(input.federal_withholding), federal_pct: num(input.federal_pct),
      state_withholding: num(input.state_withholding), state_pct: num(input.state_pct), other_deduction: num(input.other_deduction), other_deduction_label: String(input.other_deduction_label || ''),
      expense_account: String(input.expense_account || (type === 'clergy' ? '5000' : type === 'contractor' ? '5040' : '5010')),
      fund: input.fund || this.defaults().fund, program: input.program || '', entity: input.entity || 'main',
      email: String(input.email || ''), phone: String(input.phone || ''), address: String(input.address || ''), tin_last4: tin,
      w4_on_file: String(input.w4_on_file || ''), w9_on_file: String(input.w9_on_file || ''), i9_on_file: String(input.i9_on_file || ''),
      hire_date: String(input.hire_date || ''), end_date: String(input.end_date || ''), active: input.active !== false && input.active !== 'false', notes: String(input.notes || ''),
      tags: ['church-cms/payroll', `church-cms/${type}`],
    };
    if (!this.b.account(e.expense_account)) fail(`Account ${e.expense_account} is not in the chart of accounts.`);
    return this.s.save('Payroll/Employees', e, `${fileSafe(name)}.md`, existing ? '' : `# ${name}\n\n${WORKER_TYPES[type]}. Pay history is in the pay runs that link here.\n`);
  }
  deleteEmployee(id) {
    if (this.runs().some(r => r.lines.some(l => l.employee === id))) fail('This person has pay runs. Mark them inactive instead.');
    if (!this.s.remove('Payroll/Employees', id)) fail('Not found.');
  }

  runs() {
    return this.s.list('Payroll/Runs').map(r => ({ ...r, status: r.status || 'draft', lines: (r.lines || []).map(l => ({ ...l })) }))
      .sort((a, b) => (b.pay_date + b.id).localeCompare(a.pay_date + a.id));
  }
  run(id) { return this.runs().find(r => r.id === String(id)); }

  // Year-to-date wages before this pay date, for the Social Security wage base and Additional Medicare.
  ytd(employee, payDate, exceptRun) {
    const y = payDate.slice(0, 4);
    let wagesC = 0;
    for (const r of this.runs()) {
      // Runs paid earlier, and other runs already posted on the same day, count toward this one's wage bases.
      if (r.status !== 'posted' || r.id === exceptRun || r.pay_date.slice(0, 4) !== y || r.pay_date > payDate) continue;
      for (const l of r.lines) if (l.employee === employee) wagesC += cents(l.fica_wages);
    }
    return wagesC;
  }

  // Work out one employee's check. Typed withholding amounts override the employee defaults.
  computeLine(e, input, payDate, runId) {
    // Unemployment rates are the employer's: a sub-corporation's own rates, where set, replace the ones in Settings
    // (a church is usually exempt from FUTA; an LLC is not).
    const base = this.s.readSettings(), en = e.entity && e.entity !== 'main' ? this.b.entity(e.entity) : null;
    const own = k => en && en[k] !== undefined && en[k] !== '' && !isNaN(Number(en[k]));
    const st = { ...base, ...(own('futa_rate') ? { payroll_futa_rate: Number(en.futa_rate) } : {}), ...(own('suta_rate') ? { payroll_suta_rate: Number(en.suta_rate) } : {}),
      ...(own('suta_wage_base') ? { payroll_suta_wage_base: Number(en.suta_wage_base) } : {}) };
    const n = PERIODS[e.pay_frequency] || 26;
    const hours = num(input.hours);
    const typedGross = input.gross !== undefined && input.gross !== '';
    const grossC = typedGross ? cents(input.gross) : e.pay_type === 'hourly' ? Math.round(hours * cents(e.rate)) : Math.round(cents(e.rate) / n);
    const housingC = e.worker_type === 'clergy' ? cents(input.housing ?? e.housing_allowance) : 0;
    const pick = (k, pctKey, baseC) => input[k] !== undefined && input[k] !== '' ? cents(input[k]) : e[k] ? cents(e[k]) : Math.round(baseC * num(e[pctKey]) / 100);
    const line = { employee: e.id, name: e.name, worker_type: e.worker_type, hours, gross: money(grossC), housing: money(housingC) };
    if (e.worker_type === 'contractor') {
      return { ...line, fica_wages: 0, federal: 0, state: 0, ss: 0, medicare: 0, other: 0, net: money(grossC), er_ss: 0, er_medicare: 0, futa: 0, suta: 0 };
    }
    // Ministers pay their own Social Security and Medicare (SECA), so none is withheld or matched.
    const ficaC = e.worker_type === 'clergy' ? 0 : grossC;
    const ytdC = this.ytd(e.id, payDate, runId);
    const baseC = cents(st.payroll_ss_wage_base || 184500);
    const ssWagesC = Math.max(0, Math.min(ficaC, baseC - ytdC));
    const ssC = Math.round(ssWagesC * num(st.payroll_ss_rate, 6.2) / 100);
    const medC = Math.round(ficaC * num(st.payroll_medicare_rate, 1.45) / 100);
    const thresholdC = cents(st.payroll_addl_medicare_threshold || 200000);
    const addlC = Math.round(Math.max(0, Math.min(ficaC, ytdC + ficaC - thresholdC)) * 0.9 / 100);
    const fedC = pick('federal_withholding', 'federal_pct', grossC);
    const stateC = pick('state_withholding', 'state_pct', grossC);
    const otherC = input.other !== undefined && input.other !== '' ? cents(input.other) : cents(e.other_deduction);
    const netC = grossC + housingC - fedC - stateC - ssC - medC - addlC - otherC;
    if (netC < 0) fail(`${e.name}'s deductions are more than the pay.`);
    // FUTA is due on the first $7,000 of each employee's wages in a year; SUTA on the state's wage base when one is set.
    const capped = (baseKey, def) => { const b = cents(num(st[baseKey]) || def); return b ? Math.max(0, Math.min(grossC, b - ytdC)) : grossC; };
    const futaC = e.worker_type === 'clergy' ? 0 : Math.round(capped('payroll_futa_wage_base', 7000) * num(st.payroll_futa_rate) / 100);
    const sutaC = e.worker_type === 'clergy' ? 0 : Math.round(capped('payroll_suta_wage_base', 0) * num(st.payroll_suta_rate) / 100);
    return { ...line, fica_wages: money(ficaC), ss_wages: money(ssWagesC), federal: money(fedC), state: money(stateC), ss: money(ssC), medicare: money(medC + addlC), additional_medicare: money(addlC),
      other: money(otherC), net: money(netC), er_ss: money(ssC), er_medicare: money(medC), futa: money(futaC), suta: money(sutaC) };
  }

  saveRun(input, originalId) {
    const existing = originalId ? this.run(originalId) : null;
    if (originalId && !existing) fail('Pay run not found.');
    if (existing && existing.status !== 'draft') fail('Only a draft pay run can be changed. Void it and start a new one.');
    if (!isDate(input.pay_date)) fail('Enter the pay date.');
    const bank = this.b.account(input.bank_account);
    if (!bank || bank.role !== 'bank') fail('Choose the bank account the pay comes from.');
    const id = existing ? existing.id : this.s.nextNumber('payrun', x => !!this.run(x));
    const lines = (input.lines || []).filter(l => l.employee).map(l => {
      const e = this.employee(l.employee);
      if (!e) fail('An employee on this run no longer exists.');
      return this.computeLine(e, l, input.pay_date, id);
    });
    if (!lines.length) fail('Add at least one person to pay.');
    const r = { id, pay_date: input.pay_date, period_start: String(input.period_start || ''), period_end: String(input.period_end || ''), bank_account: bank.id,
      memo: String(input.memo || ''), status: 'draft', journal: '', lines, ...this.runTotals(lines), tags: ['church-cms/payroll-run'] };
    return this.writeRun(r);
  }

  runTotals(lines) {
    const t = k => money(lines.reduce((s, l) => s + cents(l[k]), 0));
    return { total_gross: t('gross'), total_housing: t('housing'), total_net: t('net'), total_withheld: money(lines.reduce((s, l) => s + cents(l.federal) + cents(l.state) + cents(l.ss) + cents(l.medicare) + cents(l.other), 0)),
      total_employer_tax: money(lines.reduce((s, l) => s + cents(l.er_ss) + cents(l.er_medicare) + cents(l.futa) + cents(l.suta), 0)) };
  }

  // Post: wages and employer taxes to expense, withholding to payroll liabilities, net pay out of the bank.
  postRun(id) {
    const r = this.run(id);
    if (!r) fail('Pay run not found.');
    if (r.status !== 'draft') fail('This pay run is already posted.');
    const need = ['2100', '2110', '2120', '2130', '2140', '2150', '5020', '5035'];
    for (const a of need) if (!this.b.account(a)) fail(`Payroll needs account ${a}. Add it to the chart of accounts.`);
    const merged = new Map();
    const add = (account, side, c, e, memo) => {
      if (!c) return;
      const key = [account, side, e.fund, e.entity, e.program].join('|');
      const x = merged.get(key) || { account, fund: e.fund, entity: e.entity, program: e.program, memo, c: 0, side };
      x.c += c; merged.set(key, x);
    };
    for (const l of r.lines) {
      const e = this.employee(l.employee) || { fund: this.defaults().fund, entity: 'main', program: '', expense_account: '5010' };
      add(e.expense_account, 'debit', cents(l.gross), e, l.worker_type === 'contractor' ? 'Contract labor' : 'Wages');
      add('5035', 'debit', cents(l.housing), e, 'Housing allowance');
      add('5020', 'debit', cents(l.er_ss) + cents(l.er_medicare) + cents(l.futa) + cents(l.suta), e, 'Employer payroll taxes');
      add('2110', 'credit', cents(l.federal), e, 'Federal income tax withheld');
      add('2120', 'credit', cents(l.ss) + cents(l.medicare) + cents(l.er_ss) + cents(l.er_medicare), e, 'Social Security and Medicare');
      add('2130', 'credit', cents(l.state), e, 'State income tax withheld');
      add('2140', 'credit', cents(l.futa), e, 'FUTA');
      add('2150', 'credit', cents(l.suta), e, 'SUTA');
      add('2100', 'credit', cents(l.other), e, 'Other deductions');
      add(r.bank_account, 'credit', cents(l.net), e, 'Net pay');
    }
    const lines = [...merged.values()].map(x => ({ account: x.account, fund: x.fund, entity: x.entity, program: x.program, memo: x.memo, [x.side]: money(x.c) }));
    const je = this.b.saveEntry({ date: r.pay_date, memo: `Payroll ${r.id}${r.period_end ? ` · period ending ${r.period_end}` : ''}`, reference: r.id, source: 'payroll', source_id: r.id, lines }, null, { allowSystem: true });
    return this.writeRun({ ...r, status: 'posted', journal: je.id });
  }

  voidRun(id) {
    const r = this.run(id);
    if (!r) fail('Pay run not found.');
    if (r.status === 'void') return r;
    if (r.journal && this.b.entry(r.journal)) this.b.voidEntry(r.journal, { allowSystem: true });
    return this.writeRun({ ...r, status: 'void' });
  }
  deleteRun(id) {
    const r = this.run(id);
    if (!r) fail('Pay run not found.');
    if (r.status === 'posted') fail('Void a posted pay run instead of deleting it.');
    this.s.remove('Payroll/Runs', id);
  }

  writeRun(r) {
    const sym = this.s.readSettings().currency_symbol || '$';
    const m = v => v ? `${sym}${Number(v).toFixed(2)}` : '';
    const je = r.journal ? this.b.entry(r.journal) : null;
    const body = `# Pay run ${r.id}\n\n${r.status === 'void' ? '**VOID**\n\n' : ''}Pay date ${r.pay_date}${r.period_start ? ` · Period ${r.period_start} to ${r.period_end}` : ''} · Status: ${r.status}\n\n`
      + `| Name | Type | Gross | Housing | Federal | State | SS | Medicare | Other | Net |\n|---|---|---:|---:|---:|---:|---:|---:|---:|---:|\n`
      + r.lines.map(l => { const e = this.employee(l.employee); return `| ${e ? this.b.link(e, e.name) : esc(l.name)} | ${WORKER_TYPES[l.worker_type] || ''} | ${m(l.gross)} | ${m(l.housing)} | ${m(l.federal)} | ${m(l.state)} | ${m(l.ss)} | ${m(l.medicare)} | ${m(l.other)} | ${m(l.net)} |`; }).join('\n')
      + `\n| **Total** | | **${m(r.total_gross)}** | ${m(r.total_housing)} | | | | | | **${m(r.total_net)}** |\n\nEmployer taxes: ${m(r.total_employer_tax) || sym + '0.00'}\n${je ? `\nJournal entry: ${this.b.link(je, je.id, false)}\n` : ''}`;
    const { _file, _body, ...clean } = r;
    return this.s.save('Payroll/Runs', clean, `${r.pay_date.slice(0, 4)}/${fileSafe(r.id)}.md`, body);
  }

  // Quarterly 941-style totals and year-end W-2 / 1099-NEC figures from posted pay runs.
  payrollSummary(year, entity) {
    const runs = this.runs().filter(r => r.status === 'posted' && r.pay_date.startsWith(String(year)));
    const empOk = l => !entity || (this.employee(l.employee)?.entity || 'main') === entity;
    const quarters = [1, 2, 3, 4].map(q => {
      const ls = runs.filter(r => Math.ceil(Number(r.pay_date.slice(5, 7)) / 3) === q).flatMap(r => r.lines).filter(l => l.worker_type !== 'contractor' && empOk(l));
      const s = k => ls.reduce((t, l) => t + cents(l[k]), 0);
      const ssW = s('ss_wages'), medW = s('fica_wages'), addl = s('additional_medicare');
      const st = this.s.readSettings();
      const ssTax = Math.round(ssW * 2 * num(st.payroll_ss_rate, 6.2) / 100), medTax = Math.round(medW * 2 * num(st.payroll_medicare_rate, 1.45) / 100);
      return { quarter: q, employees: new Set(ls.map(l => l.employee)).size, line2_wages: money(s('gross')), line3_federal_withheld: money(s('federal')),
        line5a_ss_wages: money(ssW), line5a_tax: money(ssTax), line5c_medicare_wages: money(medW), line5c_tax: money(medTax), line5d_addl_medicare: money(addl),
        line6_total_taxes: money(s('federal') + ssTax + medTax + addl), deposits: money(s('federal') + s('ss') + s('medicare') + s('er_ss') + s('er_medicare')) };
    });
    const people = {};
    for (const r of runs) for (const l of r.lines) {
      if (!empOk(l)) continue;
      const p = (people[l.employee] ||= { employee: l.employee, name: l.name, worker_type: l.worker_type, c: {} });
      for (const k of ['gross', 'housing', 'federal', 'state', 'ss', 'medicare', 'fica_wages', 'ss_wages']) p.c[k] = (p.c[k] || 0) + cents(l[k]);
    }
    const thresholdC = cents(form1099Threshold(year, this.s.readSettings().form1099_threshold));
    const list = Object.values(people).map(p => { const e = this.employee(p.employee) || {}; return { ...p, email: e.email || '', tin_last4: e.tin_last4 || '', address: e.address || '' }; });
    const w2 = list.filter(p => p.worker_type !== 'contractor').map(p => ({ employee: p.employee, name: p.name, tin_last4: p.tin_last4, worker_type: p.worker_type,
      box1_wages: money(p.c.gross), box2_federal: money(p.c.federal), box3_ss_wages: money(p.c.ss_wages || 0), box4_ss_withheld: money(p.c.ss),
      box5_medicare_wages: money(p.c.fica_wages), box6_medicare_withheld: money(p.c.medicare), box14_housing: money(p.c.housing),
      box16_state_wages: money(p.c.gross), box17_state_tax: money(p.c.state) }));
    const nec = list.filter(p => p.worker_type === 'contractor').map(p => ({ employee: p.employee, name: p.name, tin_last4: p.tin_last4, address: p.address, box1_nonemployee_comp: money(p.c.gross), required: p.c.gross >= thresholdC }));
    return { year: String(year), quarters, w2, nec, threshold: money(thresholdC) };
  }

  // ===================== tax filing worksheets =====================
  // Every line of each covered part of the IRS form, in the form's order (lib/taxforms.js).
  // Amount lines total the ledger accounts mapped to them (an account's own choice in
  // `tax_line_<form>` wins over the default), or the figure typed for that line.
  // Totals follow the form's own arithmetic and can be overridden by typing a figure.
  worksheetRecord(form, year, entity, copy = 1) {
    return this.s.list('Tax Filings').find(r => r.kind === 'worksheet' && r.form === form && String(r.year) === String(year) && (r.entity || 'main') === (entity || 'main') && (Number(r.copy) || 1) === (Number(copy) || 1));
  }

  // Forms filed once for each partner (Schedule K-1): every copy saved for this year and entity, named by the partner.
  taxCopies(form, year, entity) {
    const recs = this.s.list('Tax Filings').filter(r => r.kind === 'worksheet' && r.form === form && String(r.year) === String(year) && (r.entity || 'main') === (entity || 'main'));
    const name = r => { const e = (r.entries || []).find(x => String(x.line) === 'II-F' && x.text); return e ? String(e.text).split(/[\n,]/)[0].trim() : ''; };
    const out = recs.map(r => ({ n: Number(r.copy) || 1, name: name(r) })).sort((a, b) => a.n - b.n);
    if (!out.some(c => c.n === 1)) out.unshift({ n: 1, name: '' });
    return out;
  }

  taxWorksheet(form, year, entity, copy = 1) {
    const F = TAX_FORMS[form];
    if (!F) fail('Unknown form.');
    if (!/^\d{4}$/.test(String(year))) fail('Choose a tax year.');
    const ent = entity || 'main';
    copy = F.copies ? Math.max(1, parseInt(copy, 10) || 1) : 1;
    const o = { from: `${year}-01-01`, to: `${year}-12-31`, entity: ent };
    const flow = this.b.balances(o);
    const endBal = this.b.balances({ ...o, from: undefined });
    const beginBal = this.b.balances({ ...o, from: undefined, to: `${Number(year) - 1}-12-31` });
    const signed = (a, v) => (a.type === 'asset' || a.type === 'expense' ? v : -v);
    const byId = Object.fromEntries(F.lines.map(l => [l.id, l]));
    const accounts = this.b.accounts();
    // Net assets on a balance sheet include every year's revenue less expenses not yet closed to equity,
    // split by whether the fund the income was booked to is donor restricted.
    const acct = Object.fromEntries(accounts.map(a => [a.id, a]));
    const restricted = new Set(this.b.funds().filter(f => f.restriction === 'restricted').map(f => f.id));
    const closingAt = to => {
      const out = { all: 0, restricted: 0, unrestricted: 0 };
      for (const l of this.b.postedLines({ to, entity: ent })) {
        const a = acct[l.account];
        if (!a || (a.type !== 'revenue' && a.type !== 'expense')) continue;
        const v = cents(l.credit) - cents(l.debit);
        out.all += v; out[restricted.has(l.fund) ? 'restricted' : 'unrestricted'] += v;
      }
      return out;
    };
    const ledger = {};
    // Where a line's ledger figures land: its 'end' (and 'begin') column unless the form puts them elsewhere.
    const place = l => ({ end: l.at?.end || (l.single || l.amountCols.includes('end') ? 'end' : l.amountCols[0]), begin: l.at?.begin || 'begin' });
    const put = (l, name, end, begin, override, accountId) => {
      const x = (ledger[l.id] ||= { cols: {}, accounts: [] }), p = place(l);
      x.cols[p.end] = (x.cols[p.end] || 0) + end;
      if (l.bs) x.cols[p.begin] = (x.cols[p.begin] || 0) + begin;
      if (accountId) x.accounts.push({ id: accountId, name, amount: money(end), begin: money(begin), override });
    };
    for (const a of accounts) {
      const own = a[`tax_line_${F.key}`];
      const id = own && byId[own]?.kind === 'a' ? own : F.map(a);
      const l = byId[id];
      if (!l || l.kind !== 'a') continue;
      const sign = l.neg ? -1 : 1;
      const end = l.bs ? signed(a, endBal.get(a.id) || 0) : signed(a, flow.get(a.id) || 0);
      const begin = l.bs ? signed(a, beginBal.get(a.id) || 0) : 0;
      if (!end && !begin) continue;
      put(l, `${a.code} ${a.name}`, sign * end, sign * begin, !!own && own === id, a.id);
    }
    if (F.lines.some(l => l.closing)) {
      const endC = closingAt(`${year}-12-31`), beginC = closingAt(`${Number(year) - 1}-12-31`);
      for (const l of F.lines) if (l.closing) put(l, '', endC[l.closing === true ? 'all' : l.closing], beginC[l.closing === true ? 'all' : l.closing]);
    }
    // Typed figures: { line, col, value, text }. Older records kept value (end), begin and text on one entry.
    const rec = this.worksheetRecord(form, year, ent, copy);
    const typedV = {}, texts = {};
    for (const e of rec?.entries || []) {
      const line = String(e.line);
      if (e.col) { if (e.value !== undefined && e.value !== '') typedV[`${line}|${e.col}`] = e.value; if (e.text !== undefined && e.text !== '') texts[`${line}|${e.col}`] = String(e.text); continue; }
      if (e.value !== undefined && e.value !== '') typedV[`${line}|end`] = e.value;
      if (e.begin !== undefined && e.begin !== '') typedV[`${line}|begin`] = e.begin;
      if (e.text !== undefined && e.text !== '') texts[`${line}|`] = String(e.text);
    }
    // A partner's copy takes the partner's share of the partnership return's figures, by the percentages typed in item J.
    if (F.share) {
      const pct = k => { const v = Number(String(texts[k] || '').replace(/[%\s]/g, '')); return isFinite(v) && String(texts[k] || '').trim() !== '' ? v / 100 : null; };
      const profit = pct('J-Profit|end'), loss = pct('J-Loss|end') ?? profit, capBegin = pct('J-Capital|begin') ?? pct('J-Profit|begin') ?? profit;
      if (profit !== null) {
        const src = this.taxWorksheet(F.share.form, year, ent);
        const v = (id, col) => { const l = src.lines.find(x => x.id === id); return Math.round((Number(col ? l?.values?.[col] : l?.amount) || 0) * 100); };
        for (const [to, from] of Object.entries(F.share.lines)) {
          const l = byId[to]; if (!l) continue;
          const [id, col] = from.split('@'), amt = v(id, col);
          const share = col === 'begin' ? capBegin : amt < 0 ? loss : profit;
          if (amt && share !== null) put(l, '', Math.round(amt * share), 0);
        }
      }
    }
    const memo = new Map(), compiled = new Map(), busy = new Set();
    const helpers = [x => Math.max(0, x), Math.min, Math.round];
    const val = (id, col) => {
      const l = byId[id];
      if (!l || ['x', 'r', 'h'].includes(l.kind)) return 0;
      const c = l.single ? 'end' : col;
      if (!l.single && !l.amountCols.includes(c)) return 0;
      const key = `${id}|${c}`;
      if (memo.has(key)) return memo.get(key);
      if (busy.has(key)) fail(`Line ${id} refers back to itself.`);
      busy.add(key);
      const src = l.f && typeof l.f === 'object' ? l.f[c] : l.f;
      let out;
      if (key in typedV) out = cents(typedV[key]);
      else if (src) {
        if (!compiled.has(src)) compiled.set(src, new Function('v', 'col', 'max0', 'min', 'round', `return ${src.replace(REF, (m, ref, at) => `v(${JSON.stringify(ref)}, ${at ? JSON.stringify(at) : 'col'})`)};`));
        out = Math.round(compiled.get(src)(val, c, ...helpers));
      } else out = ledger[id]?.cols[c] ?? (l.def && c === place(l).end ? cents(l.def) : 0);
      busy.delete(key); memo.set(key, out);
      return out;
    };
    const prof = this.b.entityProfile(ent);
    return {
      form, title: F.title, formYear: F.year, year: String(year), entity: ent, copy, copies: F.copies ? this.taxCopies(form, year, ent) : null, organization: prof.legal_name || prof.name, ein: prof.ein || '', note: F.note,
      sections: F.sectionList,
      lines: F.lines.map(l => {
        const amounts = l.kind === 'h' ? [] : l.single ? ['end'] : l.amountCols;
        const values = Object.fromEntries(amounts.map(c => [c, money(val(l.id, c))]));
        const typed = Object.fromEntries(amounts.filter(c => `${l.id}|${c}` in typedV).map(c => [c, typedV[`${l.id}|${c}`]]));
        const textCols = Object.fromEntries(l.cols.filter(c => !amounts.includes(c)).map(c => [c, texts[`${l.id}|${c}`] ?? '']));
        return {
          id: l.id, line: l.blank ? '' : l.line, label: l.label, section: l.section, sec: l.sec, kind: l.kind, bs: l.bs, memo: !!l.memo, options: l.options || null, ask: l.text || '', hint: l.hint || '',
          cols: l.kind === 'h' ? [] : l.single ? ['end'] : l.cols, values, typedCols: typed, textCols,
          amount: ['x', 'r', 'h'].includes(l.kind) ? null : values.end ?? values[amounts[0]] ?? null, begin: 'begin' in values ? values.begin : null,
          ledger: ledger[l.id] ? money(ledger[l.id].cols[place(l).end] || 0) : null, typed: Object.keys(typed).length > 0, text: texts[`${l.id}|`] ?? '',
          typed_value: typed.end ?? '', typed_begin: typed.begin ?? '', accounts: ledger[l.id]?.accounts || [],
        };
      }),
      choices: F.lines.filter(l => l.kind === 'a').map(l => ({ id: l.id, line: l.line, section: l.section, label: l.label })),
    };
  }

  // Choose the form line for one account (blank goes back to the default).
  setTaxLine(form, account, line) {
    const F = TAX_FORMS[form];
    if (!F) fail('Unknown form.');
    const a = this.b.account(account);
    if (!a) fail('Account not found.');
    if (line && !F.lines.some(l => l.id === line && l.kind === 'a')) fail('Unknown form line.');
    const { _file, _body, ...rest } = a;
    const rec = { ...rest };
    if (line) rec[`tax_line_${F.key}`] = line; else delete rec[`tax_line_${F.key}`];
    this.s.save('Accounts', rec, require('path').basename(_file));
    return { ok: true };
  }

  // Type a figure (or a checkbox/text answer) for one line. Blank clears it so the ledger figure is used.
  // Type a figure, a checkbox or a written answer for one line (and column). Blank clears it so the ledger figure is used.
  setTaxEntry({ form, year, entity, line, col, value, begin, text, copy }) {
    const F = TAX_FORMS[form];
    if (!F) fail('Unknown form.');
    const l = F.lines.find(x => x.id === line);
    if (!l || l.kind === 'r' || l.kind === 'h') fail('Unknown form line.');
    const num = v => { if (v === undefined || v === null || String(v).trim() === '') return ''; const n = Number(String(v).replace(/[$,\s]/g, '')); if (!isFinite(n)) fail('Enter a dollar amount.'); return n; };
    const ent = entity || 'main';
    copy = F.copies ? Math.max(1, parseInt(copy, 10) || 1) : 1;
    const rec = this.worksheetRecord(form, year, ent, copy);
    // Rewrite this line's entries as one entry per column.
    const mine = (rec?.entries || []).filter(e => String(e.line) === line);
    const others = (rec?.entries || []).filter(e => String(e.line) !== line);
    const cur = {};
    for (const e of mine) {
      if (e.col) cur[e.col] = { value: e.value ?? '', text: e.text ?? '' };
      else { if (e.value !== undefined && e.value !== '') cur.end = { ...(cur.end || {}), value: e.value }; if (e.begin !== undefined && e.begin !== '') cur.begin = { ...(cur.begin || {}), value: e.begin }; if (e.text) cur[''] = { text: e.text }; }
    }
    const amountCols = l.single ? ['end'] : l.amountCols;
    if (col !== undefined && col !== null && col !== '') {
      if (amountCols.includes(col)) cur[col] = { value: num(value) };
      else if (l.cols.includes(col)) cur[col] = { text: String(text ?? value ?? '') };
      else fail('That column is not on this line.');
    } else {
      if (value !== undefined && l.kind !== 'x') cur.end = { value: num(value) };
      if (begin !== undefined && l.bs) cur.begin = { value: num(begin) };
      if (text !== undefined) cur[''] = { text: String(text ?? '') };
    }
    const entries = [...others];
    for (const [c, e] of Object.entries(cur)) {
      const v = e.value ?? '', t = e.text ?? '';
      if (v === '' && t === '') continue;
      entries.push(c ? { line, col: c, value: v, text: t } : { line, value: '', begin: '', text: t });
    }
    const prof = this.b.entityProfile(ent);
    const part = F.copies ? ` Partner ${copy}` : '';
    const id = rec?.id || slug(`worksheet ${year} ${form} ${prof.name}${part}`, this.s.list('Tax Filings').map(f => f.id));
    const { _file, _body, ...base } = rec || {};
    this.s.save('Tax Filings', { ...base, id, kind: 'worksheet', form, year: String(year), entity: ent, ...(F.copies ? { copy } : {}), entries, tags: ['church-cms/tax-worksheet'] },
      `Worksheets/${year} ${fileSafe(`${form} ${prof.name}${part}`)}.md`, `# ${F.title}: ${year} figures typed in DRMA™\n\nThe ${form} worksheet uses these typed figures in place of ledger totals.\n`);
    return this.taxWorksheet(form, year, ent, copy);
  }

  filings() { return this.s.list('Tax Filings').filter(r => r.kind !== 'worksheet' && r.kind !== 'gaap-filing').sort((a, b) => String(b.year + b.form).localeCompare(String(a.year + a.form))); }

  // Save a worksheet snapshot as a filing record you can mark prepared, filed and accepted.
  saveFiling(input) {
    const ws = this.taxWorksheet(input.form, input.year, input.entity, input.copy);
    const existing = this.filings().find(f => f.form === ws.form && String(f.year) === ws.year && (f.entity || 'main') === ws.entity && (Number(f.copy) || 1) === ws.copy);
    const prof = this.b.entityProfile(ws.entity);
    const part = ws.copies ? ` Partner ${ws.copy}` : '';
    const id = existing?.id || slug(`${ws.year} ${ws.form} ${prof.name}${part}`, this.filings().map(f => f.id));
    const sym = this.s.readSettings().currency_symbol || '$';
    const m = v => v === null || v === undefined ? '' : `${sym}${Number(v).toFixed(2)}`;
    // Columns other than the main amount and beginning of year, written as "(B) Program service: $10.00; (A) Name and title: …".
    const colLabel = (l, c) => ((ws.sections[l.sec] || { cols: [] }).cols.find(x => x.key === c) || { label: c }).label;
    const other = l => [...Object.entries(l.values || {}).filter(([c]) => c !== 'end' && c !== 'begin').map(([c, v]) => `${colLabel(l, c)}: ${m(v)}`),
      ...Object.entries(l.textCols || {}).filter(([, t]) => t).map(([c, t]) => `${colLabel(l, c)}: ${t}`)].join('; ');
    const rec = { id, form: ws.form, year: ws.year, entity: ws.entity, ...(ws.copies ? { copy: ws.copy } : {}), status: input.status || existing?.status || 'prepared', filed_date: String(input.filed_date ?? existing?.filed_date ?? ''),
      confirmation: String(input.confirmation ?? existing?.confirmation ?? ''), preparer: String(input.preparer ?? existing?.preparer ?? ''), notes: String(input.notes ?? existing?.notes ?? ''),
      snapshot: today(), lines: ws.lines.filter(l => l.kind !== 'r').map(l => ({ line: l.id, amount: l.amount ?? '', begin: l.begin ?? '', text: l.text || '', other: other(l) })), tags: ['church-cms/tax-filing'] };
    let section = '';
    const rows = ws.lines.map(l => {
      const head = l.sec !== section ? `| | **${esc(l.section)}** | | | |\n` : '';
      section = l.sec;
      const label = l.kind === 't' ? `**${esc(l.label)}**` : esc(l.label);
      return `${head}| ${l.line} | ${label} | ${l.bs ? m(l.begin) : ''} | ${l.kind === 'x' ? esc(l.text) : ['r', 'h'].includes(l.kind) ? '' : m(l.amount)}${l.kind !== 'x' && l.text ? ` (${esc(l.text)})` : ''} | ${esc(other(l))} |`;
    });
    const body = `# ${ws.title}: ${ws.year}\n\n**${esc(ws.organization)}**${ws.ein ? ` · EIN ${ws.ein}` : ''} · Status: ${rec.status}${rec.filed_date ? ` · Filed ${rec.filed_date}` : ''}\n\n`
      + `| Line | Description | Beginning of year | Amount | Other columns |\n|---|---|---:|---:|---|\n${rows.join('\n')}\n\n`
      + `> Worksheet built from the ledger on ${rec.snapshot}, using the line numbers on the ${ws.formYear} form. ${ws.note} Have a tax professional review it before filing.\n`;
    return this.s.save('Tax Filings', rec, `${ws.year}/${fileSafe(`${ws.form} ${prof.name}${part}`)}.md`, body);
  }

  // ===================== saved filings from the GAAP filing forms =====================
  // The seven filing forms copied from redressright.me/GAAP.html save here, one note per filing,
  // with every field in the order the form shows it and the same text as the form's TXT export.
  gaapFilings() {
    return this.s.list(GAAP_FOLDER).filter(r => r.kind === 'gaap-filing').sort((a, b) => String(a.saved_at).localeCompare(String(b.saved_at)));
  }
  saveGaapFiling(input) {
    const type = String(input.filing_type || '');
    if (!GAAP_TYPES.includes(type)) fail('Unknown filing type.');
    const fields = (Array.isArray(input.fields) ? input.fields : []).map(f => ({ field: String(f.field || ''), label: String(f.label || f.field || ''), value: String(f.value ?? '') })).filter(f => f.field);
    const rows = (Array.isArray(input.rows) ? input.rows : []).map(r => ({ list: String(r.list || ''), name: String(r.name || ''), tin: String(r.tin || ''), amount: String(r.amount || ''), percent: String(r.percent || '') }));
    const id = String(input.id || Date.now());
    const savedAt = String(input.saved_at || new Date().toISOString());
    const v = k => (fields.find(f => f.field === k) || {}).value || '';
    const name = v('corpName') || v('orgName') || v('trustName') || v('trustNameES') || [v('firstName1040'), v('lastName1040')].filter(Boolean).join(' ') || v('name1040ES') || v('proprietorName') || 'Unnamed';
    const rec = { id, kind: 'gaap-filing', filing_type: type, name, entity: String(input.entity || 'main'), saved_at: savedAt, fields, rows, tags: ['church-cms/tax-filing'] };
    const listName = { subsidiary: 'Consolidated subsidiary', beneficiary: 'Beneficiary' };
    const body = `# Form ${type} - Tax Filing Report\n\nSaved: ${savedAt}\n\n${'='.repeat(60)}\n\n`
      + fields.map(f => `${f.label}: ${f.value === '' ? '(not entered)' : f.value}`).join('\n\n')
      + (rows.length ? '\n\n' + rows.map(r => `${listName[r.list] || r.list}: ${[r.name, r.tin, r.amount, r.percent && r.percent + '%'].filter(Boolean).join(', ')}`).join('\n\n') : '')
      + `\n\n${'='.repeat(60)}\n\nTHIS DOCUMENT IS A LEGAL RECORD UNDER UNIVERSAL LAW\n`;
    return this.s.save(GAAP_FOLDER, rec, `Form ${fileSafe(type)} ${fileSafe(name)} ${id}.md`, body);
  }
  deleteGaapFiling(id) {
    const f = this.gaapFilings().find(r => r.id === String(id));
    if (!f) fail('Filing not found.');
    this.s.remove(GAAP_FOLDER, f.id);
    return { ok: true };
  }
  // Ledger figures for "Fill from the books": every line of the IRS worksheet with its amount and
  // beginning-of-year figure, plus the organization's name, EIN and address.
  gaapBooks(form, year, entity) {
    const ws = this.taxWorksheet(form, year, entity);
    const prof = this.b.entityProfile(ws.entity);
    const csz = String(prof.city_state_zip || '').match(/^(.*?),\s*([A-Za-z]{2})\s+(\S+)$/) || [];
    const lines = {}, begin = {};
    for (const l of ws.lines) { lines[l.id] = Number(l.amount) || 0; begin[l.id] = Number(l.begin) || 0; }
    return { year: ws.year, entity: ws.entity, name: prof.legal_name || prof.name || '', ein: prof.ein || '', address: prof.address || '', city: csz[1] || prof.city_state_zip || '', state: csz[2] || '', zip: csz[3] || '', website: prof.website || '', lines, begin };
  }

  // ===================== compliance calendar =====================
  compliance() {
    const t = today();
    return this.s.list('Compliance').map(c => {
      // Nothing counts as overdue from before the item was added to the calendar.
      const start = isDate(c.start) ? c.start : t;
      // Looks three years ahead, so a one-time deadline years away (such as the 27-month IRS deadline) still shows its date.
      const occ = this.occurrences(c, start > addDays(t, -400) ? start : addDays(t, -400), addDays(t, 1100));
      const done = new Set((c.completed || []).map(String));
      const open = occ.filter(d => !done.has(d));
      const overdue = open.filter(d => d < t);
      const next = open.find(d => d >= t) || '';
      return { ...c, remind_days: num(c.remind_days, 14), active: c.active !== false, completed: [...done], overdue, next_due: overdue[0] || next,
        days: (overdue[0] || next) ? Math.round((Date.parse(overdue[0] || next) - Date.parse(t)) / 864e5) : null };
    }).sort((a, b) => String(a.next_due || '9999').localeCompare(String(b.next_due || '9999')) || a.title.localeCompare(b.title));
  }
  complianceItem(id) { return this.compliance().find(c => c.id === String(id)); }

  // Due dates between two dates. `due` holds MM-DD dates (annual or quarterly), a day of the month (monthly) or a full date (once).
  occurrences(c, from, to) {
    const out = [], due = String(c.due || '').split(',').map(s => s.trim()).filter(Boolean);
    const y0 = Number(from.slice(0, 4)), y1 = Number(to.slice(0, 4));
    const clamp = (y, m, d) => { const last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return `${y}-${String(m).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`; };
    if (c.frequency === 'once') due.filter(isDate).forEach(d => out.push(d));
    else if (c.frequency === 'monthly') for (let y = y0; y <= y1; y++) for (let m = 1; m <= 12; m++) for (const d of due) out.push(clamp(y, m, Number(d)));
    // Every two years: from anchor_year on, in the years that differ from it by an even number.
    else for (let y = y0; y <= y1; y++) { if (c.frequency === 'biennially' && (y < Number(c.anchor_year || y) || (y - Number(c.anchor_year || y)) % 2)) continue; for (const md of due) { const [m, d] = md.split('-').map(Number); if (m && d) out.push(clamp(y, m, d)); } }
    return [...new Set(out)].filter(d => d >= from && d <= to).sort();
  }

  saveCompliance(input, originalId) {
    const existing = originalId ? this.s.get('Compliance', originalId) : null;
    const title = String(input.title || '').trim();
    if (!title) fail('Enter what is due.');
    const frequency = ['annually', 'biennially', 'semiannually', 'quarterly', 'monthly', 'once'].includes(input.frequency) ? input.frequency : 'annually';
    const due = String(input.due || '').split(',').map(s => s.trim()).filter(Boolean);
    const ok = frequency === 'once' ? due.every(isDate) : frequency === 'monthly' ? due.every(d => /^\d{1,2}$/.test(d) && d >= 1 && d <= 31) : due.every(d => /^\d{2}-\d{2}$/.test(d));
    if (!due.length || !ok) fail(frequency === 'once' ? 'Enter the due date.' : frequency === 'monthly' ? 'Enter the day of the month it is due, like 15.' : 'Enter due dates as month-day, like 04-15. Separate several with commas.');
    const id = existing ? existing.id : slug(title, this.s.list('Compliance').map(c => c.id));
    const step = require('./tokens').STEPS.some(x => x.step === input.step) ? input.step : '';
    const c = { id, title, step, frequency, due: due.join(','), area: String(input.area || ''), entity: input.entity || 'main', remind_days: num(input.remind_days, 14), start: existing?.start || (isDate(input.start) ? input.start : today()),
      owner_email: String(input.owner_email || ''), notes: String(input.notes || ''), active: input.active !== false && input.active !== 'false', completed: existing?.completed || [], tags: ['church-cms/compliance'] };
    if (frequency === 'biennially') c.anchor_year = Number(input.anchor_year) || Number(existing?.anchor_year) || Number(today().slice(0, 4));
    if (input.source || existing?.source) c.source = String(input.source || existing.source);
    return this.s.save('Compliance', c, `${fileSafe(title)}.md`, existing ? '' : `# ${title}\n\n${c.notes}\n`);
  }
  completeCompliance(id, date, undo) {
    const c = this.s.get('Compliance', id);
    if (!c) fail('Not found.');
    if (!isDate(date)) fail('Which due date was completed?');
    const done = new Set((c.completed || []).map(String));
    if (undo) done.delete(date); else done.add(date);
    const { _file, _body, ...rest } = c;
    return this.s.save('Compliance', { ...rest, completed: [...done].sort() }, require('path').basename(_file));
  }
  deleteCompliance(id) { if (!this.s.remove('Compliance', id)) fail('Not found.'); }

  // Calendar file for Thunderbird, Outlook, Apple Calendar or Google Calendar: each due date
  // repeats on its schedule, with an alert ahead of time and another on the day.
  ics(ids) {
    const s = this.s.readSettings();
    const items = this.compliance().filter(c => c.active && (!ids || ids.includes(c.id)));
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const fold = line => line.length <= 74 ? line : line.match(/.{1,73}/g).join('\r\n ');
    const txt = v => String(v || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
    const ev = [];
    for (const c of items) {
      const org = this.b.entityProfile(c.entity).name;
      const desc = `${c.notes}\n\n${org}${c.area ? ' · ' + c.area : ''}\nFrom DRMA™ compliance calendar.`;
      const series = c.frequency === 'once' ? c.due.split(',').map(d => ({ start: d, rule: '' }))
        : c.frequency === 'monthly' ? c.due.split(',').map(d => ({ start: this.nextFrom(c, d), rule: `RRULE:FREQ=MONTHLY;BYMONTHDAY=${Number(d)}` }))
        : c.due.split(',').map(md => ({ start: this.nextFrom(c, md), rule: 'RRULE:FREQ=YEARLY' }));
      series.forEach((x, i) => {
        if (!x.start) return;
        const d = x.start.replace(/-/g, ''), end = addDays(x.start, 1).replace(/-/g, '');
        ev.push(['BEGIN:VEVENT', `UID:${c.id}-${i}@drma.local`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${end}`, x.rule,
          `SUMMARY:${txt(`Due: ${c.title}${c.entity !== 'main' ? ` (${org})` : ''}`)}`, `DESCRIPTION:${txt(desc)}`, `CATEGORIES:${txt(c.area || 'Compliance')}`, 'TRANSP:TRANSPARENT',
          ...(c.remind_days > 0 ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${txt(`${c.title} is due in ${c.remind_days} days`)}`, `TRIGGER:-P${c.remind_days}D`, 'END:VALARM'] : []),
          'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${txt(`${c.title} is due today`)}`, 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT'].filter(Boolean).map(fold).join('\r\n'));
      });
    }
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ordo Lux Publishing//DRMA//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', fold(`X-WR-CALNAME:${txt(`${s.name} compliance (DRMA™)`)}`), ...ev, 'END:VCALENDAR', ''].join('\r\n');
  }
  // The next date on or after today for one due-date spec, for the start of a repeating event.
  nextFrom(c, spec) { return this.occurrences({ ...c, due: spec }, today(), addDays(today(), 400))[0] || ''; }
}

module.exports = { Ops, form1099Threshold, TAX_FORMS, WASTE_REASONS, WORKER_TYPES, PERIODS };
