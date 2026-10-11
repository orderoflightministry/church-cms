// Operations that feed the books: the kitchen waste log, payroll, tax filing
// worksheets and the compliance calendar. Each one writes Markdown notes in the
// vault and, where money moves, a journal entry linked back to its source.
const { fileSafe } = require('./store');
const { BookError, cents, money, today, slug, addDays } = require('./books');

const fail = msg => { throw new BookError(msg); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const esc = s => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const num = (v, d = 0) => (v === '' || v === undefined || v === null || isNaN(Number(v)) ? d : Number(v));
const WASTE_FOLDER = 'Corporate Kit/Kitchen/Waste Log';
const WASTE_REASONS = ['spoiled', 'expired', 'dropped or damaged', 'overproduction', 'plate waste', 'freezer or power failure', 'recalled', 'other'];
const WORKER_TYPES = { w2: 'W-2 employee', clergy: 'Minister (W-2, no FICA withheld)', contractor: '1099 contractor' };
const PERIODS = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };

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
  // Food Waste and Spoilage, and a linked inventory item is reduced as spoiled.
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
    // A typed dollar value wins; otherwise quantity times unit cost.
    const valueC = num(input.value) > 0 ? cents(input.value) : Math.round(qty * cents(unitCost));
    if (valueC <= 0) fail('Enter the dollar value lost, or a unit cost.');
    const expense = String(input.expense_account || st.waste_expense_account || '5530');
    const credit = String(input.credit_account || st.waste_credit_account || '5500');
    for (const a of [expense, credit]) if (!this.b.account(a)) fail(`Account ${a} is not in the chart of accounts. Choose the waste accounts in Settings.`);
    const d = this.defaults();
    const w = {
      id: existing ? existing.id : this.s.nextNumber('waste', x => !!this.wasteEntry(x)), type: 'waste', date: input.date, item, inventory_item: inv?.id || '',
      qty, unit: String(input.unit || inv?.unit || 'lb'), unit_cost: unitCost, value: money(valueC), reason: String(input.reason || 'spoiled'),
      program: input.program ?? existing?.program ?? d.kitchen, fund: input.fund || existing?.fund || d.fund, entity: input.entity || existing?.entity || 'main',
      expense_account: expense, credit_account: credit, recorded_by: String(input.recorded_by || ''), notes: String(input.notes || ''),
      status: 'posted', journal: '', tags: ['church-cms/waste', 'church-cms/kitchen'],
    };
    if (existing) this.undoWaste(existing);
    const memo = `Waste ${w.id}: ${w.qty} ${w.unit} ${w.item} (${w.reason})`;
    const line = { fund: w.fund, entity: w.entity, program: w.program, memo };
    const je = this.b.saveEntry({ date: w.date, memo, reference: w.id, source: 'waste', source_id: w.id,
      lines: [{ ...line, account: expense, debit: w.value }, { ...line, account: credit, credit: w.value }] }, null, { allowSystem: true });
    w.journal = je.id;
    if (inv) this.org.moveItem(inv.id, { date: w.date, qty: w.qty, reason: 'spoiled', note: `Waste log ${w.id}` });
    return this.writeWaste(w, je);
  }

  undoWaste(w) {
    if (w.journal && this.b.entry(w.journal)) this.b.voidEntry(w.journal, { allowSystem: true });
    if (w.inventory_item && this.org.item(w.inventory_item)) this.org.moveItem(w.inventory_item, { date: today(), qty: w.qty, reason: 'adjust', note: `Reversed waste log ${w.id}` });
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

  wasteSummary({ from, to } = {}) {
    const rows = this.waste().filter(w => w.status !== 'void' && (!from || w.date >= from) && (!to || w.date <= to));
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
      if (r.status !== 'posted' || r.id === exceptRun || r.pay_date.slice(0, 4) !== y || r.pay_date >= payDate) continue;
      for (const l of r.lines) if (l.employee === employee) wagesC += cents(l.fica_wages);
    }
    return wagesC;
  }

  // Work out one employee's check. Typed withholding amounts override the employee defaults.
  computeLine(e, input, payDate, runId) {
    const st = this.s.readSettings();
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
    const futaC = e.worker_type === 'clergy' ? 0 : Math.round(grossC * num(st.payroll_futa_rate) / 100);
    const sutaC = e.worker_type === 'clergy' ? 0 : Math.round(grossC * num(st.payroll_suta_rate) / 100);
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
    const thresholdC = cents(this.s.readSettings().form1099_threshold || 2000);
    const list = Object.values(people).map(p => { const e = this.employee(p.employee) || {}; return { ...p, email: e.email || '', tin_last4: e.tin_last4 || '', address: e.address || '' }; });
    const w2 = list.filter(p => p.worker_type !== 'contractor').map(p => ({ employee: p.employee, name: p.name, tin_last4: p.tin_last4, worker_type: p.worker_type,
      box1_wages: money(p.c.gross), box2_federal: money(p.c.federal), box3_ss_wages: money(p.c.ss_wages || 0), box4_ss_withheld: money(p.c.ss),
      box5_medicare_wages: money(p.c.fica_wages), box6_medicare_withheld: money(p.c.medicare), box14_housing: money(p.c.housing),
      box16_state_wages: money(p.c.gross), box17_state_tax: money(p.c.state) }));
    const nec = list.filter(p => p.worker_type === 'contractor').map(p => ({ employee: p.employee, name: p.name, tin_last4: p.tin_last4, address: p.address, box1_nonemployee_comp: money(p.c.gross), required: p.c.gross >= thresholdC }));
    return { year: String(year), quarters, w2, nec, threshold: money(thresholdC) };
  }

  // ===================== tax filing worksheets =====================
  // Each worksheet groups ledger totals into the lines of an IRS form. Accounts map by
  // their group and type unless an account names its own line in `tax_line_<form>`.
  taxWorksheet(form, year, entity) {
    const F = TAX_FORMS[form];
    if (!F) fail('Unknown form.');
    const from = `${year}-01-01`, to = `${year}-12-31`;
    const o = { from, to, entity: entity || undefined };
    const bal = this.b.balances(o), bs = this.b.balances({ ...o, from: undefined });
    const signed = (a, v) => (a.type === 'asset' || a.type === 'expense' ? v : -v);
    const lines = Object.fromEntries(F.lines.map(l => [l.line, { ...l, amount: 0, accounts: [] }]));
    for (const a of this.b.accounts()) {
      const v = ['asset', 'liability', 'equity'].includes(a.type) ? bs.get(a.id) : bal.get(a.id);
      if (!v) continue;
      const line = a[`tax_line_${F.key}`] || F.map(a);
      if (!line || !lines[line]) continue;
      lines[line].amount += signed(a, v);
      lines[line].accounts.push({ id: a.id, name: `${a.code} ${a.name}`, amount: money(signed(a, v)), override: !!a[`tax_line_${F.key}`] });
    }
    const amounts = Object.fromEntries(Object.values(lines).map(l => [l.line, l.amount]));
    for (const l of F.lines) if (l.total) amounts[l.line] = lines[l.line].amount = l.total(amounts);
    const prof = this.b.entityProfile(entity || 'main');
    return { form, title: F.title, year: String(year), entity: entity || 'main', organization: prof.legal_name || prof.name, ein: prof.ein || '', note: F.note,
      lines: F.lines.map(l => ({ line: l.line, label: l.label, section: l.section, total: !!l.total, amount: money(lines[l.line].amount), accounts: lines[l.line].accounts })),
      choices: F.lines.filter(l => !l.total).map(l => ({ line: l.line, label: l.label })) };
  }

  setTaxLine(form, account, line) {
    const F = TAX_FORMS[form];
    if (!F) fail('Unknown form.');
    const a = this.b.account(account);
    if (!a) fail('Account not found.');
    if (line && !F.lines.some(l => l.line === line && !l.total)) fail('Unknown form line.');
    const { _file, _body, ...rest } = a;
    const rec = { ...rest };
    if (line) rec[`tax_line_${F.key}`] = line; else delete rec[`tax_line_${F.key}`];
    this.s.save('Accounts', rec, require('path').basename(_file));
    return { ok: true };
  }

  filings() { return this.s.list('Tax Filings').sort((a, b) => String(b.year + b.form).localeCompare(String(a.year + a.form))); }

  // Save a worksheet snapshot as a filing record you can mark prepared, filed and accepted.
  saveFiling(input) {
    const ws = this.taxWorksheet(input.form, input.year, input.entity);
    const existing = this.filings().find(f => f.form === ws.form && String(f.year) === ws.year && (f.entity || 'main') === ws.entity);
    const prof = this.b.entityProfile(ws.entity);
    const id = existing?.id || slug(`${ws.year} ${ws.form} ${prof.name}`, this.filings().map(f => f.id));
    const sym = this.s.readSettings().currency_symbol || '$';
    const rec = { id, form: ws.form, year: ws.year, entity: ws.entity, status: input.status || existing?.status || 'prepared', filed_date: String(input.filed_date ?? existing?.filed_date ?? ''),
      confirmation: String(input.confirmation ?? existing?.confirmation ?? ''), preparer: String(input.preparer ?? existing?.preparer ?? ''), notes: String(input.notes ?? existing?.notes ?? ''),
      snapshot: today(), lines: ws.lines.map(l => ({ line: l.line, label: l.label, amount: l.amount })), tags: ['church-cms/tax-filing'] };
    const body = `# ${ws.title}: ${ws.year}\n\n**${esc(ws.organization)}**${ws.ein ? ` · EIN ${ws.ein}` : ''} · Status: ${rec.status}${rec.filed_date ? ` · Filed ${rec.filed_date}` : ''}\n\n`
      + `| Line | Description | Amount |\n|---|---|---:|\n${ws.lines.map(l => `| ${l.line} | ${l.total ? `**${esc(l.label)}**` : esc(l.label)} | ${sym}${Number(l.amount).toFixed(2)} |`).join('\n')}\n\n`
      + `> Worksheet built from the ledger on ${rec.snapshot}. ${ws.note} Have a tax professional review it before filing.\n`;
    return this.s.save('Tax Filings', rec, `${ws.year}/${fileSafe(`${ws.form} ${prof.name}`)}.md`, body);
  }

  // ===================== compliance calendar =====================
  compliance() {
    const t = today();
    return this.s.list('Compliance').map(c => {
      // Nothing counts as overdue from before the item was added to the calendar.
      const start = isDate(c.start) ? c.start : t;
      const occ = this.occurrences(c, start > addDays(t, -400) ? start : addDays(t, -400), addDays(t, 400));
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
    else for (let y = y0; y <= y1; y++) for (const md of due) { const [m, d] = md.split('-').map(Number); if (m && d) out.push(clamp(y, m, d)); }
    return [...new Set(out)].filter(d => d >= from && d <= to).sort();
  }

  saveCompliance(input, originalId) {
    const existing = originalId ? this.s.get('Compliance', originalId) : null;
    const title = String(input.title || '').trim();
    if (!title) fail('Enter what is due.');
    const frequency = ['annually', 'semiannually', 'quarterly', 'monthly', 'once'].includes(input.frequency) ? input.frequency : 'annually';
    const due = String(input.due || '').split(',').map(s => s.trim()).filter(Boolean);
    const ok = frequency === 'once' ? due.every(isDate) : frequency === 'monthly' ? due.every(d => /^\d{1,2}$/.test(d) && d >= 1 && d <= 31) : due.every(d => /^\d{2}-\d{2}$/.test(d));
    if (!due.length || !ok) fail(frequency === 'once' ? 'Enter the due date.' : frequency === 'monthly' ? 'Enter the day of the month it is due, like 15.' : 'Enter due dates as month-day, like 04-15. Separate several with commas.');
    const id = existing ? existing.id : slug(title, this.s.list('Compliance').map(c => c.id));
    const c = { id, title, frequency, due: due.join(','), area: String(input.area || ''), entity: input.entity || 'main', remind_days: num(input.remind_days, 14), start: existing?.start || (isDate(input.start) ? input.start : today()),
      owner_email: String(input.owner_email || ''), notes: String(input.notes || ''), active: input.active !== false && input.active !== 'false', completed: existing?.completed || [], tags: ['church-cms/compliance'] };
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

// ---------- IRS form line maps (summaries; the lines match the 2025 forms) ----------
const g = a => String(a.group || '');
const TAX_FORMS = {
  990: {
    key: '990', title: 'Form 990 worksheet (Parts VIII, IX and X)',
    note: 'Churches and their integrated auxiliaries are not required to file Form 990; separately organized nonprofits usually are.',
    map: a => a.type === 'revenue' ? (g(a) === 'Contributions' ? 'VIII-1h' : /interest/i.test(a.name) ? 'VIII-3' : /rent/i.test(a.name) ? 'VIII-6a' : g(a) === 'Enterprise Income' || /program|event/i.test(a.name) ? 'VIII-2g' : 'VIII-11e')
      : a.type === 'expense' ? (/pastor|salar|wage/i.test(a.name) ? 'IX-7' : /housing|benefit/i.test(a.name) ? 'IX-9' : /payroll tax/i.test(a.name) ? 'IX-10' : /professional|contract/i.test(a.name) ? 'IX-11g' : /utilit|rent|mortgage|repair/i.test(a.name) ? 'IX-16' : /office|software/i.test(a.name) ? 'IX-13' : /insurance/i.test(a.name) ? 'IX-23' : /depreciation/i.test(a.name) ? 'IX-22' : /benevolence|missions|outreach/i.test(a.name) ? 'IX-2' : 'IX-24e')
      : a.type === 'asset' ? (g(a) === 'Cash' ? 'X-1' : g(a) === 'Receivables' ? 'X-4' : g(a) === 'Fixed Assets' ? 'X-10' : 'X-15') : a.type === 'liability' ? (/payable/i.test(a.name) && g(a) === 'Current Liabilities' ? 'X-17' : /mortgage/i.test(a.name) ? 'X-23' : 'X-25') : 'X-net',
    lines: [
      { line: 'VIII-1h', section: 'Part VIII Revenue', label: 'Contributions, gifts and grants' },
      { line: 'VIII-2g', section: 'Part VIII Revenue', label: 'Program service revenue (kitchen, farm, events)' },
      { line: 'VIII-3', section: 'Part VIII Revenue', label: 'Investment income (interest, dividends)' },
      { line: 'VIII-6a', section: 'Part VIII Revenue', label: 'Gross rents' },
      { line: 'VIII-11e', section: 'Part VIII Revenue', label: 'Other revenue' },
      { line: 'VIII-12', section: 'Part VIII Revenue', label: 'Total revenue', total: x => x['VIII-1h'] + x['VIII-2g'] + x['VIII-3'] + x['VIII-6a'] + x['VIII-11e'] },
      { line: 'IX-2', section: 'Part IX Expenses', label: 'Grants and assistance to individuals (benevolence, missions)' },
      { line: 'IX-7', section: 'Part IX Expenses', label: 'Other salaries and wages' },
      { line: 'IX-9', section: 'Part IX Expenses', label: 'Other employee benefits' },
      { line: 'IX-10', section: 'Part IX Expenses', label: 'Payroll taxes' },
      { line: 'IX-11g', section: 'Part IX Expenses', label: 'Fees for services (professional, contract labor)' },
      { line: 'IX-13', section: 'Part IX Expenses', label: 'Office expenses' },
      { line: 'IX-16', section: 'Part IX Expenses', label: 'Occupancy' },
      { line: 'IX-22', section: 'Part IX Expenses', label: 'Depreciation' },
      { line: 'IX-23', section: 'Part IX Expenses', label: 'Insurance' },
      { line: 'IX-24e', section: 'Part IX Expenses', label: 'All other expenses' },
      { line: 'IX-25', section: 'Part IX Expenses', label: 'Total functional expenses', total: x => ['IX-2', 'IX-7', 'IX-9', 'IX-10', 'IX-11g', 'IX-13', 'IX-16', 'IX-22', 'IX-23', 'IX-24e'].reduce((t, k) => t + x[k], 0) },
      { line: 'I-19', section: 'Summary', label: 'Revenue less expenses', total: x => x['VIII-12'] - x['IX-25'] },
      { line: 'X-1', section: 'Part X Balance Sheet (end of year)', label: 'Cash' },
      { line: 'X-4', section: 'Part X Balance Sheet (end of year)', label: 'Accounts receivable' },
      { line: 'X-10', section: 'Part X Balance Sheet (end of year)', label: 'Land, buildings and equipment, net' },
      { line: 'X-15', section: 'Part X Balance Sheet (end of year)', label: 'Other assets' },
      { line: 'X-16', section: 'Part X Balance Sheet (end of year)', label: 'Total assets', total: x => x['X-1'] + x['X-4'] + x['X-10'] + x['X-15'] },
      { line: 'X-17', section: 'Part X Balance Sheet (end of year)', label: 'Accounts payable and accrued expenses' },
      { line: 'X-23', section: 'Part X Balance Sheet (end of year)', label: 'Secured mortgages and notes payable' },
      { line: 'X-25', section: 'Part X Balance Sheet (end of year)', label: 'Other liabilities' },
      { line: 'X-26', section: 'Part X Balance Sheet (end of year)', label: 'Total liabilities', total: x => x['X-17'] + x['X-23'] + x['X-25'] },
      { line: 'X-net', section: 'Part X Balance Sheet (end of year)', label: 'Net assets at start of year (equity accounts)' },
      { line: 'X-33', section: 'Part X Balance Sheet (end of year)', label: 'Total net assets (assets less liabilities)', total: x => x['X-16'] - x['X-26'] },
    ],
  },
  '990-EZ': {
    key: '990ez', title: 'Form 990-EZ worksheet (Parts I and II)',
    note: 'Form 990-EZ is for organizations with gross receipts under $200,000 and total assets under $500,000.',
    map: a => a.type === 'revenue' ? (g(a) === 'Contributions' ? '1' : /interest/i.test(a.name) ? '4' : g(a) === 'Enterprise Income' || /program|event|rent/i.test(a.name) ? '2' : '8')
      : a.type === 'expense' ? (/benevolence|missions|outreach/i.test(a.name) ? '10' : /pastor|salar|wage|housing|benefit|payroll/i.test(a.name) ? '12' : /professional|contract/i.test(a.name) ? '13' : /utilit|rent|mortgage|repair|insurance/i.test(a.name) ? '14' : /office|software/i.test(a.name) ? '15' : '16')
      : a.type === 'asset' ? (g(a) === 'Cash' ? '22' : g(a) === 'Fixed Assets' ? '23' : '24') : a.type === 'liability' ? '26' : 'net',
    lines: [
      { line: '1', section: 'Part I Revenue', label: 'Contributions, gifts, grants' },
      { line: '2', section: 'Part I Revenue', label: 'Program service revenue' },
      { line: '4', section: 'Part I Revenue', label: 'Investment income' },
      { line: '8', section: 'Part I Revenue', label: 'Other revenue' },
      { line: '9', section: 'Part I Revenue', label: 'Total revenue', total: x => x['1'] + x['2'] + x['4'] + x['8'] },
      { line: '10', section: 'Part I Expenses', label: 'Grants and similar amounts paid' },
      { line: '12', section: 'Part I Expenses', label: 'Salaries, other compensation and employee benefits' },
      { line: '13', section: 'Part I Expenses', label: 'Professional fees and other payments to independent contractors' },
      { line: '14', section: 'Part I Expenses', label: 'Occupancy, rent, utilities and maintenance' },
      { line: '15', section: 'Part I Expenses', label: 'Printing, publications, postage and shipping' },
      { line: '16', section: 'Part I Expenses', label: 'Other expenses' },
      { line: '17', section: 'Part I Expenses', label: 'Total expenses', total: x => x['10'] + x['12'] + x['13'] + x['14'] + x['15'] + x['16'] },
      { line: '18', section: 'Part I', label: 'Excess or (deficit) for the year', total: x => x['9'] - x['17'] },
      { line: '22', section: 'Part II Balance Sheet', label: 'Cash, savings and investments' },
      { line: '23', section: 'Part II Balance Sheet', label: 'Land and buildings' },
      { line: '24', section: 'Part II Balance Sheet', label: 'Other assets' },
      { line: '25', section: 'Part II Balance Sheet', label: 'Total assets', total: x => x['22'] + x['23'] + x['24'] },
      { line: '26', section: 'Part II Balance Sheet', label: 'Total liabilities' },
      { line: 'net', section: 'Part II Balance Sheet', label: 'Net assets at start of year (equity accounts)' },
      { line: '27', section: 'Part II Balance Sheet', label: 'Net assets or fund balances', total: x => x['25'] - x['26'] },
    ],
  },
  '990-T': {
    key: '990t', title: 'Form 990-T worksheet (unrelated business income)',
    note: 'Only income from a regularly carried on trade or business unrelated to the exempt purpose is taxable. Volunteer-run activities and sales of donated goods are excluded. Review each account mapped here.',
    map: a => a.type === 'revenue' && g(a) === 'Enterprise Income' ? 'gross' : a.type === 'expense' && g(a) === 'Enterprises' ? (/waste|spoil/i.test(a.name) ? 'other' : /supplies|seed|feed|food/i.test(a.name) ? 'cogs' : 'other') : '',
    lines: [
      { line: 'gross', section: 'Unrelated trade or business', label: 'Gross receipts or sales' },
      { line: 'cogs', section: 'Unrelated trade or business', label: 'Cost of goods sold' },
      { line: 'profit', section: 'Unrelated trade or business', label: 'Gross profit', total: x => x.gross - x.cogs },
      { line: 'other', section: 'Deductions', label: 'Other directly connected deductions' },
      { line: 'ubti', section: 'Deductions', label: 'Unrelated business taxable income before the $1,000 specific deduction', total: x => x.profit - x.other },
      { line: 'specific', section: 'Deductions', label: 'Specific deduction', total: x => Math.min(100000, Math.max(0, x.ubti)) },
      { line: 'taxable', section: 'Tax', label: 'Unrelated business taxable income', total: x => Math.max(0, x.ubti - x.specific) },
      { line: 'tax', section: 'Tax', label: 'Estimated tax at the 21% corporate rate', total: x => Math.round(x.taxable * 0.21) },
    ],
  },
  1120: {
    key: '1120', title: 'Form 1120 worksheet (for-profit subsidiary)',
    note: 'For a sub-corporation taxed as a C corporation. Run it for that entity only.',
    map: a => a.type === 'revenue' ? (/interest/i.test(a.name) ? '5' : /rent/i.test(a.name) ? '6' : g(a) === 'Contributions' ? '10' : '1a')
      : a.type === 'expense' ? (/supplies|seed|feed|food/i.test(a.name) && g(a) === 'Enterprises' ? '2' : /salar|wage|pastor/i.test(a.name) ? '13' : /repair/i.test(a.name) ? '14' : /rent|mortgage/i.test(a.name) ? '16' : /payroll tax/i.test(a.name) ? '17' : /depreciation/i.test(a.name) ? '20' : /benefit|housing/i.test(a.name) ? '24' : '26') : '',
    lines: [
      { line: '1a', section: 'Income', label: 'Gross receipts or sales' },
      { line: '2', section: 'Income', label: 'Cost of goods sold' },
      { line: '3', section: 'Income', label: 'Gross profit', total: x => x['1a'] - x['2'] },
      { line: '5', section: 'Income', label: 'Interest' },
      { line: '6', section: 'Income', label: 'Gross rents' },
      { line: '10', section: 'Income', label: 'Other income' },
      { line: '11', section: 'Income', label: 'Total income', total: x => x['3'] + x['5'] + x['6'] + x['10'] },
      { line: '13', section: 'Deductions', label: 'Salaries and wages' },
      { line: '14', section: 'Deductions', label: 'Repairs and maintenance' },
      { line: '16', section: 'Deductions', label: 'Rents' },
      { line: '17', section: 'Deductions', label: 'Taxes and licenses' },
      { line: '20', section: 'Deductions', label: 'Depreciation' },
      { line: '24', section: 'Deductions', label: 'Employee benefit programs' },
      { line: '26', section: 'Deductions', label: 'Other deductions' },
      { line: '27', section: 'Deductions', label: 'Total deductions', total: x => x['13'] + x['14'] + x['16'] + x['17'] + x['20'] + x['24'] + x['26'] },
      { line: '28', section: 'Tax', label: 'Taxable income before special deductions', total: x => x['11'] - x['27'] },
      { line: '31', section: 'Tax', label: 'Estimated tax at 21%', total: x => Math.round(Math.max(0, x['28']) * 0.21) },
    ],
  },
};
// Line amounts and totals are worked in cents and shown in dollars.

module.exports = { Ops, TAX_FORMS, WASTE_REASONS, WORKER_TYPES, PERIODS };
