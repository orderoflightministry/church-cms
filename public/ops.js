// DRMA™ operations screens: kitchen waste log, payroll, tax filing worksheets and
// the compliance calendar. Shares helpers and state (S) with app.js and modules.js.

const yearNow = () => S.today.slice(0, 4);
const yearOptions = sel => { const y = Number(yearNow()); return [y, y - 1, y - 2, y - 3].map(v => `<option ${String(v) === String(sel) ? 'selected' : ''}>${v}</option>`).join(''); };
const sel = (name, opts, cur) => `<select name="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;

// ---------- kitchen waste log ----------
views.waste = async (id) => {
  const d = await get('/api/waste');
  if (id) return showWaste(d.entries.find(w => w.id === id));
  main(`<h1>Kitchen Waste Log<span class="grow"></span><a class="btn" href="/export/waste.csv">CSV</a><button onclick="window.print()">Print</button><button class="primary" onclick="editWaste()">Record waste</button></h1>
    <p class="muted">Each entry posts to the journal: its value moves from kitchen food costs into Food Waste and Spoilage, so losses show on your reports. Pick an inventory item and the count goes down too. Each entry is also saved as a note in this folder.</p>
    <div class="grid"><div class="panel stat"><div class="label">Total lost (all time)</div><div class="value">${money(d.summary.total)}</div></div>
      <div class="panel"><strong>By reason</strong>${d.summary.byReason.map(r => `<div class="row"><span>${esc(r.key)}</span><span class="n">${money(r.value)}</span></div>`).join('') || '<p class="muted">None yet</p>'}</div>
      <div class="panel"><strong>Top items</strong>${d.summary.byItem.slice(0, 5).map(r => `<div class="row"><span>${esc(r.key)}</span><span class="n">${money(r.value)}</span></div>`).join('') || '<p class="muted">None yet</p>'}</div></div>
    ${d.entries.length ? `<table><tr><th>No.</th><th>Date</th><th>Item</th><th class="n">Qty</th><th>Reason</th><th>Journal</th><th>Status</th><th class="n">Value</th></tr>
      ${d.entries.map(w => `<tr class="click ${w.status === 'void' ? 'void' : ''}" onclick="location.hash='#/waste/${encodeURIComponent(w.id)}'"><td>${esc(w.id)}</td><td>${esc(w.date)}</td><td>${esc(w.item)}</td><td class="n">${w.qty} ${esc(w.unit)}</td><td>${esc(w.reason)}</td><td>${esc(w.journal)}</td><td>${pill(w.status)}</td><td class="n">${money(w.value)}</td></tr>`).join('')}</table>`
      : '<p class="muted">Nothing recorded yet. Example: Wednesday you lost 6 lb of chicken worth $110. Record it here and the $110 is booked in the journal.</p>'}`);
};

// Kitchen screens shown inside their Corporate Kit / Kitchen folders. They post to the books as before.
// Which kit folder each one opens in comes from the server: DRMA's Corporate Kit / Kitchen, or in a numbered
// vault the KITCHEN folder (and the permits folder) of the entity that runs the kitchen.
const KITCHEN_TOOLS = {
  waste: () => views.waste(),
  inventory: () => views.inventory('kitchen'),
  permits: async () => {
    const rows = (await get('/api/compliance')).filter(c => c.active && /kitchen/i.test(c.area || ''));
    main(`<h1>Kitchen Permits and Certifications<span class="grow"></span><a class="btn" href="#/compliance">Compliance Calendar</a></h1>
      ${rows.length ? `<table><tr><th>Reminder</th><th>Next due</th><th></th></tr>${rows.map(c => `<tr><td>${esc(c.title)}<div class="muted" style="font-size:12px">${esc(c.notes)}</div></td><td>${esc(c.next_due)}${c.overdue.length ? ' <span class="pill void">overdue</span>' : ''}</td><td class="right"><a class="btn small" href="${googleCal(c)}" target="_blank">Google</a></td></tr>`).join('')}</table>`
        : '<p class="muted">No kitchen reminders. Add them in the Compliance Calendar with the area Kitchen.</p>'}
      <p class="muted">Keep copies of the health permit and each food handler or manager card in this folder.</p>`);
  },
};

const kitchenTool = folder => { const k = Object.entries(S.kitchenFolders || {}).find(([key, f]) => f === folder && KITCHEN_TOOLS[key]); return k ? KITCHEN_TOOLS[k[0]] : null; };
const kitchenLink = key => S.kitchenFolders && S.kitchenFolders[key] ? '#/kit/' + encodeURIComponent(S.kitchenFolders[key]) : '#/inventory';
function showWaste(w) {
  if (!w) return main('<p class="bad">Waste record not found.</p>');
  const day = new Date(w.date + 'T12:00:00Z').toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' });
  main(`<h1><a href="${kitchenLink('waste')}">Waste Log</a> / ${esc(w.id)} ${pill(w.status)}<span class="grow"></span>
    ${w.status !== 'void' ? `<button onclick="editWaste('${esc(w.id)}')">Edit</button><button class="danger" onclick="voidWaste('${esc(w.id)}')">Void</button>` : `<button class="danger" onclick="deleteWaste('${esc(w.id)}')">Delete</button>`}</h1>
    <div class="panel"><p style="font-size:16px">${esc(day)} ${esc(w.date)}: lost <strong>${w.qty} ${esc(w.unit)} of ${esc(w.item)}</strong> (${esc(w.reason)}). That equates to <strong>${money(w.value)}</strong>.</p>
      <table><tr><th>Debit</th><th>Credit</th><th class="n">Amount</th></tr><tr><td>${esc(acctName(w.expense_account))}</td><td>${esc(acctName(w.credit_account))}</td><td class="n">${money(w.value)}</td></tr></table>
      <p>Journal entry: ${w.journal ? `<a href="javascript:void 0" onclick="viewEntry('${esc(w.journal)}')">${esc(w.journal)}</a>` : '—'} · Fund ${esc(fundName(w.fund))}${w.program ? ' · ' + esc(programName(w.program)) : ''}${hasEntities() ? ' · ' + esc(entityName(w.entity)) : ''}</p>
      ${w.recorded_by ? `<p class="muted">Recorded by ${esc(w.recorded_by)}</p>` : ''}${w.notes ? `<p style="white-space:pre-wrap">${esc(w.notes)}</p>` : ''}</div>`);
}

async function editWaste(id) {
  const [d, items] = await Promise.all([get('/api/waste'), get('/api/inventory')]);
  const w = id ? d.entries.find(x => x.id === id) : { date: S.today, unit: 'lb', reason: 'spoiled', program: S.programs.find(p => p.id === 'kitchen') ? 'kitchen' : '', fund: defaultFund(), entity: S.kitchenEntity || 'main' };
  const kitchen = items.filter(i => /kitchen/i.test(i.location) || i.program === 'kitchen');
  const list = (kitchen.length ? kitchen : items);
  modal(`<h1>${id ? 'Edit waste ' + esc(id) : 'Record kitchen waste'}</h1><form id="wf">
    <div class="row"><label>Date<input type="date" name="date" value="${esc(w.date)}" required></label>
      <label>Inventory item (optional)<select name="inventory_item"><option value="">Not tracked in inventory</option>${list.map(i => `<option value="${esc(i.id)}" data-unit="${esc(i.unit)}" data-cost="${i.unit_cost}" ${i.id === w.inventory_item ? 'selected' : ''}>${esc(i.name)} (${esc(i.location)}, ${i.quantity} ${esc(i.unit)} on hand)</option>`).join('')}</select></label></div>
    <div class="row"><label>Item<input name="item" value="${esc(w.item)}" placeholder="e.g. Chicken thighs"></label><label>Quantity lost<input type="number" step="any" name="qty" value="${w.qty || ''}" required></label>
      <label>Unit<input name="unit" value="${esc(w.unit)}" list="units"><datalist id="units">${['lb', 'oz', 'kg', 'each', 'case', 'gal', 'qt', 'dozen', 'pan', 'portion'].map(u => `<option>${u}</option>`).join('')}</datalist></label></div>
    <div class="row"><label>Unit cost<input type="number" step="any" name="unit_cost" value="${w.unit_cost || ''}"></label><label>…or total value lost<input type="number" step="0.01" name="value" value="${w.value || ''}"></label>
      <label>Reason${sel('reason', d.reasons.map(r => [r, r]), w.reason)}</label></div>
    <p class="muted" id="wcalc"></p>
    <div class="row"><label>Fund<select name="fund">${fundOptions(w.fund)}</select></label><label>Program<select name="program">${programOptions(w.program)}</select></label>${hasEntities() ? `<label>Entity<select name="entity">${entityOptions(w.entity)}</select></label>` : ''}<label>Recorded by<input name="recorded_by" value="${esc(w.recorded_by)}"></label></div>
    <label>Notes<textarea name="notes" placeholder="What happened, and how to prevent it">${esc(w.notes)}</textarea></label>
    <div class="actions"><button class="primary">${id ? 'Save and repost' : 'Record and post to journal'}</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  const f = $('#wf');
  const calc = () => {
    const v = Number(f.elements.value.value) || (Number(f.elements.qty.value) * Number(f.elements.unit_cost.value));
    $('#wcalc').textContent = v ? `This books ${money(v)} to ${acctName(S.settings.waste_expense_account || '5530')}.` : '';
  };
  f.elements.inventory_item.onchange = () => { const o = f.elements.inventory_item.selectedOptions[0]; if (o.value) { f.elements.unit.value = o.dataset.unit; if (!f.elements.unit_cost.value) f.elements.unit_cost.value = o.dataset.cost; if (!f.elements.namedItem('item').value) f.elements.namedItem('item').value = o.textContent.split(' (')[0]; } calc(); };
  ['qty', 'unit_cost', 'value'].forEach(k => f.elements[k].addEventListener('input', calc)); calc();
  f.onsubmit = async e => { e.preventDefault(); const r = await act(() => post('/api/waste', { ...form(f), originalId: id }), 'Recorded and posted'); closeModal(); location.hash = `#/waste/${encodeURIComponent(r.id)}`; render(); };
}
async function voidWaste(id) { if (!confirm(`Void ${id}? Its journal entry is reversed and any inventory count is restored.`)) return; await act(() => post(`/api/waste/${encodeURIComponent(id)}/void`), 'Voided'); render(); }
async function deleteWaste(id) { if (!confirm(`Delete ${id}?`)) return; await act(() => api('DELETE', `/api/waste/${encodeURIComponent(id)}`), 'Deleted'); location.hash = kitchenLink('waste'); }

// ---------- payroll ----------
let payTab = 'runs';
views.payroll = async () => {
  const d = await get('/api/payroll');
  main(`<h1>Payroll<span class="grow"></span><button onclick="editEmployee()">Add employee or contractor</button><button class="primary" onclick="editRun()">New pay run</button></h1>
    ${tabs('ptabs', [['runs', 'Pay runs'], ['people', 'Employees and contractors'], ['941', 'Quarterly (941)'], ['year', 'Year end (W-2 and 1099)']], payTab)}<div id="pout"></div>
    <p class="muted" style="margin-top:20px">Payroll figures are worksheets for your filings. Federal and state income tax withholding comes from each person's W-4 entries. Ministers are paid without Social Security or Medicare withholding (they pay self-employment tax), and their housing allowance is kept out of box 1 wages. Have a payroll professional review before filing.</p>`);
  const draw = async k => {
    payTab = k;
    if (k === 'runs') $('#pout').innerHTML = d.runs.length ? `<table><tr><th>No.</th><th>Pay date</th><th>Period</th><th class="n">People</th><th>Status</th><th class="n">Gross</th><th class="n">Net pay</th><th class="n">Employer taxes</th></tr>
      ${d.runs.map(r => `<tr class="click ${r.status === 'void' ? 'void' : ''}" onclick="location.hash='#/payrun/${encodeURIComponent(r.id)}'"><td>${esc(r.id)}</td><td>${esc(r.pay_date)}</td><td>${esc(r.period_start)}${r.period_end ? ' – ' + esc(r.period_end) : ''}</td><td class="n">${r.lines.length}</td><td>${pill(r.status)}</td><td class="n">${money(Number(r.total_gross) + Number(r.total_housing))}</td><td class="n">${money(r.total_net)}</td><td class="n">${money(r.total_employer_tax)}</td></tr>`).join('')}</table>`
      : `<p class="muted">${d.employees.length ? 'No pay runs yet. Start one with New pay run.' : 'Add your employees, ministers and contractors first, then start a pay run.'}</p>`;
    else if (k === 'people') $('#pout').innerHTML = d.employees.length ? `<table><tr><th>Name</th><th>Type</th><th>Title</th><th>Pay</th><th>Email</th><th>Phone</th><th>Status</th></tr>
      ${d.employees.map(e => `<tr class="click ${e.active ? '' : 'void'}" onclick='editEmployee(${JSON.stringify(e.id)})'><td>${esc(e.name)}</td><td>${esc(d.types[e.worker_type])}</td><td>${esc(e.title)}</td><td>${money(e.rate)} ${e.pay_type === 'hourly' ? '/ hour' : '/ year'} · ${esc(e.pay_frequency)}</td><td>${mailLink(e.email)}</td><td>${telLink(e.phone)}</td><td>${e.active ? 'Active' : 'Inactive'}</td></tr>`).join('')}</table>`
      : '<p class="muted">No one on payroll yet.</p>';
    else {
      $('#pout').innerHTML = `<div class="panel row no-print"><label class="fit">Year<select id="py">${yearOptions(yearNow())}</select></label>${hasEntities() ? `<label>Entity<select id="pe">${viewEntityOptions('', true)}</select></label>` : ''}<div class="fit"><button onclick="window.print()">Print</button></div></div><div id="psum"></div>`;
      const go = async () => {
        const s = await get(`/api/payroll/summary?year=${$('#py').value}&entity=${encodeURIComponent($('#pe')?.value || '')}`);
        $('#psum').innerHTML = k === '941' ? `<table><tr><th>Form 941 line</th>${s.quarters.map(q => `<th class="n">Q${q.quarter}</th>`).join('')}</tr>
          ${[['employees', '1 Employees paid'], ['line2_wages', '2 Wages, tips and compensation'], ['line3_federal_withheld', '3 Federal income tax withheld'], ['line5a_ss_wages', '5a Taxable Social Security wages'], ['line5a_tax', '5a Social Security tax (12.4%)'],
            ['line5c_medicare_wages', '5c Taxable Medicare wages'], ['line5c_tax', '5c Medicare tax (2.9%)'], ['line5d_addl_medicare', '5d Additional Medicare withholding'], ['line6_total_taxes', '6/12 Total taxes'], ['deposits', 'Deposits recorded in payroll']]
            .map(([key, l]) => `<tr><td>${l}</td>${s.quarters.map(q => `<td class="n">${key === 'employees' ? q[key] : money(q[key])}</td>`).join('')}</tr>`).join('')}</table>
          <p class="muted">Ministers' wages count on line 2 and their withholding on line 3, but not on lines 5a and 5c.</p>`
          : `<h2>W-2 worksheet</h2>${s.w2.length ? `<table><tr><th>Employee</th><th>SSN</th><th class="n">1 Wages</th><th class="n">2 Fed. tax</th><th class="n">3 SS wages</th><th class="n">4 SS tax</th><th class="n">5 Medicare wages</th><th class="n">6 Medicare tax</th><th class="n">14 Housing</th><th class="n">17 State tax</th></tr>
            ${s.w2.map(w => `<tr><td>${esc(w.name)}</td><td>${w.tin_last4 ? '•••-••-' + esc(w.tin_last4) : ''}</td><td class="n">${money(w.box1_wages)}</td><td class="n">${money(w.box2_federal)}</td><td class="n">${money(w.box3_ss_wages)}</td><td class="n">${money(w.box4_ss_withheld)}</td><td class="n">${money(w.box5_medicare_wages)}</td><td class="n">${money(w.box6_medicare_withheld)}</td><td class="n">${money(w.box14_housing)}</td><td class="n">${money(w.box17_state_tax)}</td></tr>`).join('')}</table>` : '<p class="muted">No W-2 pay this year.</p>'}
            <h2>1099-NEC worksheet</h2>${s.nec.length ? `<table><tr><th>Contractor</th><th>TIN</th><th class="n">Box 1 nonemployee compensation</th><th>File a 1099-NEC?</th></tr>
            ${s.nec.map(n => `<tr><td>${esc(n.name)}</td><td>${n.tin_last4 ? '••' + esc(n.tin_last4) : ''}</td><td class="n">${money(n.box1_nonemployee_comp)}</td><td>${n.required ? '<strong>Yes</strong>' : `No (under ${money(s.threshold)})`}</td></tr>`).join('')}</table>` : '<p class="muted">No contractor pay this year.</p>'}
            <p class="muted">Contractors paid through bills instead of pay runs are not included here. Check the Payables ledger too.</p>`;
      };
      $('#py').onchange = go; if ($('#pe')) $('#pe').onchange = go; go();
    }
  };
  onTabs('ptabs', draw); draw(payTab);
};

async function editEmployee(id) {
  const d = await get('/api/payroll');
  const e = id ? d.employees.find(x => x.id === id) : { worker_type: 'w2', pay_type: 'salary', pay_frequency: 'biweekly', fund: defaultFund(), entity: WS(), active: true };
  const f = (k, l, t = 'text', extra = '') => `<label>${l}<input type="${t}" name="${k}" value="${esc(e[k] ?? '')}" ${t === 'number' ? 'step="any"' : ''} ${extra}></label>`;
  modal(`<h1>${id ? esc(e.name) : 'Add employee or contractor'}</h1><form id="emf">
    <div class="row"><label>Person in People<select name="person">${personOptions(e.person, 'Not in People (type a name)')}</select></label>${f('name', '…or name')}${f('title', 'Job title')}</div>
    <div class="row"><label>Type${sel('worker_type', Object.entries(d.types), e.worker_type)}</label><label>Paid by${sel('pay_type', [['salary', 'Salary (yearly)'], ['hourly', 'Hourly']], e.pay_type)}</label>${f('rate', 'Annual salary or hourly rate', 'number')}<label>How often${sel('pay_frequency', d.periods.map(p => [p, p]), e.pay_frequency)}</label></div>
    <div class="row" id="housing">${f('housing_allowance', 'Housing allowance per paycheck (ministers)', 'number')}</div>
    <h2>Withholding per paycheck (from the W-4)</h2>
    <div class="row">${f('federal_withholding', 'Federal income tax ($)', 'number')}${f('federal_pct', '…or federal %', 'number')}${f('state_withholding', 'State income tax ($)', 'number')}${f('state_pct', '…or state %', 'number')}</div>
    <div class="row">${f('other_deduction', 'Other deduction ($)', 'number')}${f('other_deduction_label', 'Other deduction is for')}</div>
    <h2>Books</h2>
    <div class="row"><label>Wage expense account<select name="expense_account">${accountOptions(e.expense_account || '', ['expense'])}</select></label><label>Fund<select name="fund">${fundOptions(e.fund)}</select></label><label>Program<select name="program">${programOptions(e.program)}</select></label>${hasEntities() ? `<label>Entity<select name="entity">${entityOptions(e.entity)}</select></label>` : ''}</div>
    <h2>Contact</h2>
    <div class="row">${f('email', 'Email', 'email')}${f('phone', 'Phone')}${f('tin_last4', 'Last 4 of SSN or TIN', 'text', 'maxlength="4" inputmode="numeric"')}</div>
    <label>Mailing address (for W-2 or 1099)<textarea name="address">${esc(e.address)}</textarea></label>
    <div class="row">${f('w4_on_file', 'Form W-4 on file', 'date')}${f('w9_on_file', 'Form W-9 on file', 'date')}${f('i9_on_file', 'Form I-9 on file', 'date')}</div>
    <div class="row">${f('hire_date', 'Start date', 'date')}${f('end_date', 'End date', 'date')}<label style="display:flex;gap:8px;align-items:center;margin-top:18px"><input type="checkbox" name="active" ${e.active ? 'checked' : ''} style="width:auto"> Active</label></div>
    <p class="muted">Only the last four digits of a Social Security number are stored. Keep W-4 and W-9 forms in the corporate kit.</p>
    <div class="actions"><button class="primary">Save</button>${id ? '<button type="button" class="danger" id="emdel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  const fm = $('#emf');
  const sync = () => { $('#housing').style.display = fm.elements.worker_type.value === 'clergy' ? '' : 'none'; if (!id) fm.elements.expense_account.value = { clergy: '5000', contractor: '5040', w2: '5010' }[fm.elements.worker_type.value]; };
  fm.elements.worker_type.onchange = sync; sync();
  if (!id) fm.elements.expense_account.value = '5010';
  fm.onsubmit = async ev => { ev.preventDefault(); const v = form(fm); await act(() => post('/api/payroll/employees', { ...v, active: !!v.active, originalId: id }), 'Saved'); payTab = 'people'; render(); };
  if (id) $('#emdel').onclick = async () => { if (confirm(`Delete ${e.name}?`)) { await act(() => api('DELETE', `/api/payroll/employees/${encodeURIComponent(id)}`), 'Deleted'); render(); } };
}

async function editRun(id) {
  const d = await get('/api/payroll');
  const r = id ? d.runs.find(x => x.id === id) : { pay_date: S.today, lines: d.employees.filter(e => e.active).map(e => ({ employee: e.id })) };
  const banks = banksFor(WS());
  const row = l => { const e = d.employees.find(x => x.id === l.employee) || {}; return `<tr data-emp="${esc(l.employee)}"><td><label style="display:flex;gap:6px;align-items:center;margin:0"><input type="checkbox" name="pay" checked style="width:auto">${esc(e.name || l.name)}</label><span class="muted" style="font-size:11px">${esc(d.types[e.worker_type] || '')}</span></td>
    <td style="width:80px">${e.pay_type === 'hourly' ? `<input type="number" step="any" name="hours" value="${l.hours || ''}" placeholder="Hours">` : '<span class="muted">salary</span>'}</td>
    <td style="width:110px"><input type="number" step="0.01" name="gross" value="${id ? l.gross : ''}" placeholder="Auto"></td>
    <td style="width:100px">${e.worker_type === 'contractor' ? '' : `<input type="number" step="0.01" name="federal" value="${id ? l.federal : ''}" placeholder="W-4">`}</td>
    <td style="width:100px">${e.worker_type === 'contractor' ? '' : `<input type="number" step="0.01" name="state" value="${id ? l.state : ''}" placeholder="W-4">`}</td></tr>`; };
  modal(`<h1>${id ? 'Edit pay run ' + esc(id) : 'New pay run'}</h1><form id="rf">
    <div class="row"><label>Pay date<input type="date" name="pay_date" value="${esc(r.pay_date)}" required></label><label>Period start<input type="date" name="period_start" value="${esc(r.period_start)}"></label><label>Period end<input type="date" name="period_end" value="${esc(r.period_end)}"></label>
      <label>Paid from<select name="bank_account">${banks.map(a => `<option value="${esc(a.id)}" ${a.id === r.bank_account ? 'selected' : ''}>${esc(a.code)} ${esc(a.name)}</option>`).join('')}</select></label></div>
    <table><tr><th>Pay</th><th>Hours</th><th>Gross</th><th>Federal tax</th><th>State tax</th></tr>${r.lines.map(row).join('')}</table>
    <p class="muted">Leave Gross blank to use the salary or hours times rate. Leave withholding blank to use each person's W-4 entries. Social Security and Medicare are worked out for you.</p>
    <label>Memo<input name="memo" value="${esc(r.memo)}"></label>
    <div class="actions"><button class="primary">Save draft and review</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#rf').onsubmit = async ev => {
    ev.preventDefault();
    const v = form($('#rf'));
    v.lines = $$('#rf tr[data-emp]').filter(tr => $('[name=pay]', tr).checked).map(tr => ({ employee: tr.dataset.emp, ...Object.fromEntries($$('input[type=number]', tr).map(i => [i.name, i.value])) }));
    const saved = await act(() => post('/api/payroll/runs', { ...v, originalId: id }), 'Draft saved');
    closeModal(); location.hash = `#/payrun/${encodeURIComponent(saved.id)}`; render();
  };
}

views.payrun = async id => {
  const d = await get('/api/payroll');
  const r = d.runs.find(x => x.id === id);
  if (!r) return main('<p class="bad">Pay run not found.</p>');
  const m = v => Number(v) ? money(v) : '';
  main(`<h1><a href="#/payroll">Payroll</a> / ${esc(r.id)} ${pill(r.status)}<span class="grow"></span><button onclick="window.print()">Print</button>
    ${r.status === 'draft' ? `<button onclick="editRun('${esc(id)}')">Edit</button><button class="danger" onclick="runAct('${esc(id)}','delete')">Delete</button><button class="primary" onclick="runAct('${esc(id)}','post')">Post to journal</button>` : r.status === 'posted' ? `<button class="danger" onclick="runAct('${esc(id)}','void')">Void</button>` : ''}</h1>
    <p>Pay date ${esc(r.pay_date)}${r.period_start ? ` · Period ${esc(r.period_start)} to ${esc(r.period_end)}` : ''} · Paid from ${esc(acctName(r.bank_account))}${r.journal ? ` · Journal <a href="javascript:void 0" onclick="viewEntry('${esc(r.journal)}')">${esc(r.journal)}</a>` : ''}</p>
    <table><tr><th>Name</th><th class="n">Hours</th><th class="n">Gross</th><th class="n">Housing</th><th class="n">Federal</th><th class="n">State</th><th class="n">Soc. Sec.</th><th class="n">Medicare</th><th class="n">Other</th><th class="n">Net pay</th><th class="n">Employer taxes</th></tr>
    ${r.lines.map(l => `<tr><td>${esc(l.name)}<div class="muted" style="font-size:11px">${esc(d.types[l.worker_type])}</div></td><td class="n">${l.hours || ''}</td><td class="n">${m(l.gross)}</td><td class="n">${m(l.housing)}</td><td class="n">${m(l.federal)}</td><td class="n">${m(l.state)}</td><td class="n">${m(l.ss)}</td><td class="n">${m(l.medicare)}</td><td class="n">${m(l.other)}</td><td class="n"><strong>${money(l.net)}</strong></td><td class="n">${m(Number(l.er_ss) + Number(l.er_medicare) + Number(l.futa) + Number(l.suta))}</td></tr>`).join('')}
    <tr class="total"><td>Total</td><td></td><td class="n">${money(r.total_gross)}</td><td class="n">${m(r.total_housing)}</td><td colspan="5" class="n">Withheld ${money(r.total_withheld)}</td><td class="n">${money(r.total_net)}</td><td class="n">${money(r.total_employer_tax)}</td></tr></table>
    ${r.status === 'draft' ? '<p class="muted">Check the figures, then Post to journal. Posting books wages and employer taxes as expenses, withholding as payroll liabilities, and net pay out of the bank account.</p>' : ''}`);
};
async function runAct(id, what) {
  if (what === 'void' && !confirm(`Void ${id}? Its journal entry is voided too.`)) return;
  if (what === 'delete') { if (!confirm(`Delete draft ${id}?`)) return; await act(() => api('DELETE', `/api/payroll/runs/${encodeURIComponent(id)}`), 'Deleted'); location.hash = '#/payroll'; return; }
  await act(() => post(`/api/payroll/runs/${encodeURIComponent(id)}/${what}`), what === 'post' ? 'Posted to the journal' : 'Voided'); render();
}

// ---------- tax filings ----------
// Every line of each covered part of the IRS form, in the form's order. Amount lines come from
// the ledger accounts mapped to them, or from a figure typed on the line. Totals follow the form.
let taxState = { form: '990', year: '', entity: '', hideEmpty: false };
views.tax = async () => {
  const [d, gaapHtml] = await Promise.all([get('/api/tax'), fetch('/gaap-filings.html').then(r => r.text())]);
  taxState.year ||= String(Number(yearNow()) - 1);
  // The entity follows the organization being worked in, so the picker, the worksheet and Fill from the books agree.
  if (!taxState.entity || taxState.ws !== WS()) { taxState.entity = WS(); taxState.ws = WS(); }
  const pickers = `<label class="fit">Tax year<select id="ty">${yearOptions(taxState.year)}</select></label>${hasEntities() ? `<label>Entity<select id="te">${viewEntityOptions(taxState.entity || WS())}</select></label>` : ''}`;
  // The seven filing forms copied from redressright.me/GAAP.html come first, exactly as on her page.
  // The every-line IRS worksheet and the filing records follow underneath.
  main(`<h1>Tax Filings<span class="grow"></span><button onclick="window.print()">Print</button></h1>
    <div class="tabs no-print"><a href="#/tax" class="on">Filing forms</a><a href="#/refunds">Refund Claims</a></div>
    <div class="panel row no-print">${pickers}<button style="flex:0 0 auto;align-self:flex-end;margin-bottom:10px" onclick="gaapFillFromBooks()">Fill from the books</button>
      <span class="muted" style="align-self:flex-end;margin-bottom:14px;font-size:12px">Choose a form below, then fill it with the ledger's figures for this year${hasEntities() ? ' and entity' : ''}.</span></div>
    ${gaapHtml}
    <details id="taxws" ${taxState.wsOpen ? 'open' : ''}><summary><h2 style="display:inline">Every IRS line (worksheet)</h2></summary>
    <div style="margin:10px 0"><button class="primary" onclick="saveTaxRecord()">Save to filing records</button></div>
    <div class="panel row no-print"><label>Form<select id="tf">${d.forms.filter(f => !TAX_FORMS[wsType()] || TAX_FORMS[wsType()].includes(String(f.form))).map(f => `<option value="${esc(f.form)}" ${f.form === taxState.form ? 'selected' : ''}>${esc(f.title)} (${f.lines} lines)</option>`).join('')}</select></label>
      <span id="tcopy"></span>
      <label class="fit" style="display:flex;gap:6px;align-items:center;margin-top:18px"><input type="checkbox" id="th" style="width:auto" ${taxState.hideEmpty ? 'checked' : ''}> Hide empty lines</label></div>
    <div id="tout"></div>
    <h2>Filing records</h2>${d.filings.length ? `<table><tr><th>Year</th><th>Form</th><th>Entity</th><th>Status</th><th>Filed</th><th>Confirmation</th><th>Snapshot</th></tr>
      ${d.filings.map(f => `<tr class="click" onclick='editTaxRecord(${JSON.stringify(f.id)})'><td>${esc(f.year)}</td><td>${esc(f.form)}${f.copy ? ` (${/1120-S/.test(f.form) ? 'Shareholder' : 'Partner'} ${esc(f.copy)})` : ''}</td><td>${esc(entityName(f.entity))}</td><td>${pill(f.status)}</td><td>${esc(f.filed_date)}</td><td>${esc(f.confirmation)}</td><td class="muted">${esc(f.snapshot)}</td></tr>`).join('')}</table>`
      : '<p class="muted">None yet. Save a worksheet to keep a dated copy in the vault and track when it was filed.</p>'}</details>`);
  $('#taxws').ontoggle = () => { taxState.wsOpen = $('#taxws').open; };
  updateFilingsList();
  const go = async () => {
    const key = `${$('#tf').value}|${$('#ty').value}|${$('#te')?.value || ''}`;
    if (key !== taxState.copyKey) taxState.copy = 1;
    Object.assign(taxState, { form: $('#tf').value, year: $('#ty').value, entity: $('#te')?.value || '', hideEmpty: $('#th').checked, copyKey: key });
    const w = await get(`/api/tax/${encodeURIComponent(taxState.form)}?year=${taxState.year}&entity=${encodeURIComponent(taxState.entity)}&copy=${taxState.copy || 1}`);
    // A form filed for each partner: pick the partner, or start the next one.
    const next = w.copies ? Math.max(...w.copies.map(c => c.n)) + 1 : 0;
    $('#tcopy').innerHTML = w.copies ? `<label>${esc(w.copyLabel)}<select id="tc">${[...w.copies, ...(w.copies.some(c => c.n === w.copy) ? [] : [{ n: w.copy, name: '' }])].map(c => `<option value="${c.n}" ${c.n === w.copy ? 'selected' : ''}>${esc(w.copyLabel)} ${c.n}${c.name ? `: ${esc(c.name)}` : ''}</option>`).join('')}<option value="${next}">Add a ${esc(w.copyLabel.toLowerCase())}</option></select></label>` : '';
    if ($('#tc')) $('#tc').onchange = e => { taxState.copy = Number(e.target.value); go(); };
    const sections = [...new Set(w.choices.map(c => c.section))];
    const lineSelect = (acct, cur) => `<select class="taxline" data-account="${esc(acct)}" style="width:auto;max-width:340px;font-size:11px;padding:1px 4px">
      <option value="">Default line</option>${sections.map(sec => `<optgroup label="${esc(sec)}">${w.choices.filter(c => c.section === sec).map(c => `<option value="${esc(c.id)}" ${c.id === cur ? 'selected' : ''}>Line ${esc(c.line)}: ${esc(c.label.length > 70 ? c.label.slice(0, 70) + '…' : c.label)}</option>`).join('')}</optgroup>`).join('')}</select>`;
    // One table per part, with that part's own columns (amount columns and written-entry columns).
    const cell = (l, c, text) => text
      ? `<input class="taxcol" data-line="${esc(l.id)}" data-col="${esc(c)}" value="${esc(l.textCols[c] || '')}" style="font-size:12px;padding:2px 4px;min-width:90px">`
      : `<span class="${c in l.typedCols ? 'typed' : ''}">${money(l.values[c])}</span><input class="taxval no-print" data-line="${esc(l.id)}" data-col="${esc(c)}" value="${esc(l.typedCols[c] ?? '')}" placeholder="${l.kind === 't' ? 'Override' : 'Type'}" style="width:90px;font-size:12px;padding:2px 4px;margin-left:6px">`;
    const answer = l => l.options ? `<select class="taxtext" data-line="${esc(l.id)}" style="width:auto;font-size:12px"><option value="">—</option>${l.options.map(o => `<option ${o === l.text ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
      : `<input class="taxtext" data-line="${esc(l.id)}" value="${esc(l.text)}" placeholder="${esc(l.ask || '')}" style="font-size:12px;padding:2px 4px;min-width:200px">`;
    const filled = l => l.text || Object.values(l.textCols).some(Boolean) || l.typed || Object.values(l.values).some(v => Number(v));
    const parts = w.sections.map((sec, si) => {
      const lines = w.lines.filter(l => l.sec === si && (!taxState.hideEmpty || filled(l)));
      if (!lines.length) return '';
      const onlyAnswers = lines.every(l => !['a', 't'].includes(l.kind));
      const rows = lines.map(l => {
        const accts = l.accounts.length ? `<div class="no-print">${l.accounts.map(a => `<div class="muted" style="font-size:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">${esc(a.name)}: ${money(a.amount)} ${lineSelect(a.id, a.override ? l.id : '')}${a.override ? '<span title="You chose this line">✎</span>' : ''}</div>`).join('')}</div>` : '';
        const extra = l.kind !== 'x' && (l.options || l.ask) ? `<div style="margin-top:3px">${answer(l)}</div>` : '';
        let cells;
        const span = onlyAnswers ? 1 : sec.cols.length;
        if (l.kind === 'h') cells = `<td colspan="${span}"></td>`;
        else if (l.kind === 'r') cells = `<td class="n" colspan="${span}"><span class="muted">Reserved</span></td>`;
        else if (l.kind === 'x') cells = `<td colspan="${span}" style="text-align:right">${answer(l)}</td>`;
        else cells = sec.cols.map(c => `<td class="n" style="white-space:nowrap">${l.cols.includes(c.key) ? cell(l, c.key, c.text) : ''}</td>`).join('');
        return `<tr class="${l.kind === 't' ? 'total' : ''}"><td style="white-space:nowrap">${esc(l.line)}</td><td style="min-width:280px">${esc(l.label)}${l.memo ? ' <span class="muted">(not added into totals)</span>' : ''}${l.hint ? `<div class="muted" style="font-size:12px">${esc(l.hint)}</div>` : ''}${extra}${accts}</td>${cells}</tr>`;
      }).join('');
      return `<h3>${esc(sec.title)}</h3><div style="overflow-x:auto"><table><tr><th style="width:70px">Line</th><th>Description</th>${onlyAnswers ? '<th class="n">Answer</th>' : sec.cols.map(c => `<th class="n" style="min-width:110px;max-width:180px;white-space:normal">${esc(c.label)}</th>`).join('')}</tr>${rows}</table></div>`;
    }).join('');
    $('#tout').innerHTML = `<div class="doc-head"><div><div class="doc-title">${esc(w.title)}</div><div>${esc(w.organization)}${w.ein ? ' · EIN ' + esc(w.ein) : ''}</div><div class="muted">Tax year ${esc(w.year)} · line numbers and wording from the ${esc(w.formYear)} IRS form</div></div></div>
      <p class="muted">${esc(w.note)} Every line of each part is listed in the form's order, with the form's own columns. Amounts come from the accounts mapped to each line; move an account with its dropdown, or type a figure in any column to use it instead (clear it to go back). Totals follow the form's own arithmetic. Have a tax professional review before filing.</p>
      ${parts || '<p class="muted">No lines have figures or answers yet.</p>'}`;
    $$('.taxline').forEach(s => s.onchange = async () => { await act(() => post('/api/tax/line', { form: taxState.form, account: s.dataset.account, line: s.value }), 'Line updated'); go(); });
    const entry = async (line, data) => { const y = scrollY; await act(() => post('/api/tax/entry', { form: taxState.form, year: taxState.year, entity: taxState.entity || WS(), copy: taxState.copy || 1, line, ...data }), 'Saved'); await go(); scrollTo(0, y); };
    $$('.taxval').forEach(i => i.onchange = () => entry(i.dataset.line, { col: i.dataset.col, value: i.value }));
    $$('.taxcol').forEach(i => i.onchange = () => entry(i.dataset.line, { col: i.dataset.col, text: i.value }));
    $$('.taxtext').forEach(i => i.onchange = () => entry(i.dataset.line, { text: i.value }));
  };
  ['#tf', '#ty', '#te', '#th'].forEach(s => { if ($(s)) $(s).onchange = go; }); if ($('#tf').value) go();
};
async function saveTaxRecord() {
  const r = await act(() => post('/api/tax/filings', { form: taxState.form, year: taxState.year, entity: taxState.entity || WS(), copy: taxState.copy || 1 }), 'Saved to Tax Filings in the vault');
  editTaxRecord(r.id);
}
async function editTaxRecord(id) {
  const f = (await get('/api/tax')).filings.find(x => x.id === id);
  if (!f) return;
  modal(`<h1>${esc(f.year)} ${esc(f.form)}: ${esc(entityName(f.entity))}</h1><form id="ff">
    <div class="row"><label>Status${sel('status', [['prepared', 'Prepared'], ['reviewed', 'Reviewed by preparer'], ['filed', 'Filed'], ['accepted', 'Accepted by IRS'], ['not required', 'Not required']], f.status)}</label><label>Date filed<input type="date" name="filed_date" value="${esc(f.filed_date)}"></label></div>
    <div class="row"><label>Confirmation or tracking number<input name="confirmation" value="${esc(f.confirmation)}"></label><label>Preparer<input name="preparer" value="${esc(f.preparer)}"></label></div>
    <label>Notes<textarea name="notes">${esc(f.notes)}</textarea></label>
    <p class="muted">Saving refreshes the figures from the ledger as of today.</p>
    <div class="actions"><button class="primary">Save</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#ff').onsubmit = async e => { e.preventDefault(); await act(() => post('/api/tax/filings', { ...form($('#ff')), form: f.form, year: f.year, entity: f.entity, copy: f.copy }), 'Saved'); render(); };
}

// ---------- compliance calendar ----------
const FREQ = [['annually', 'Every year'], ['semiannually', 'Twice a year'], ['quarterly', 'Every quarter'], ['monthly', 'Every month'], ['once', 'One time']];
const gDate = d => d.replace(/-/g, '');
// Links that open a new calendar event in Google Calendar or Outlook on the web, already filled in.
function googleCal(c) {
  const rule = { annually: 'RRULE:FREQ=YEARLY', semiannually: 'RRULE:FREQ=YEARLY', quarterly: 'RRULE:FREQ=YEARLY', monthly: 'RRULE:FREQ=MONTHLY' }[c.frequency];
  const p = new URLSearchParams({ action: 'TEMPLATE', text: `Due: ${c.title}`, dates: `${gDate(c.next_due)}/${gDate(addDay(c.next_due))}`, details: `${c.notes || ''}\n\nFrom the DRMA™ compliance calendar.` });
  if (rule && c.due.split(',').length === 1) p.set('recur', rule);
  return 'https://calendar.google.com/calendar/render?' + p;
}
const outlookCal = c => 'https://outlook.live.com/calendar/0/deeplink/compose?' + new URLSearchParams({ path: '/calendar/action/compose', rru: 'addevent', subject: `Due: ${c.title}`, startdt: c.next_due, enddt: addDay(c.next_due), allday: 'true', body: c.notes || '' });
const addDay = d => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
const reminderMail = c => {
  const to = c.owner_email || S.settings.compliance_email || '';
  return `mailto:${encodeURIComponent(to).replace(/%40/g, '@')}?` + new URLSearchParams({ subject: `Reminder: ${c.title} due ${c.next_due}`, body: `${c.title} is due ${c.next_due} for ${entityName(c.entity)}.\n\n${c.notes || ''}\n\nFrom the DRMA™ compliance calendar.` }).toString().replace(/\+/g, '%20');
};
views.compliance = async () => {
  const rows = (await get('/api/compliance')).filter(c => (c.entity || 'main') === WS());
  main(`<h1>Compliance Calendar<span class="grow"></span><a class="btn" href="/export/compliance.ics">Add all to my calendar (.ics)</a><button onclick="window.print()">Print</button><button class="primary" onclick="editCompliance()">Add reminder</button></h1>
    <div class="panel"><strong>Getting reminders into your email calendar</strong>
      <ul style="margin:6px 0 0 18px;padding:0"><li><strong>Thunderbird or Outlook (desktop):</strong> click <em>Add all to my calendar</em>, then open the downloaded .ics file. Each item repeats on its schedule with an alert ${'before'} it is due and another on the day.</li>
      <li><strong>Gmail / Google Calendar:</strong> use the <em>Google</em> link on a row, or import the .ics at calendar.google.com › Settings › Import and export.</li>
      <li><strong>Outlook.com:</strong> use the <em>Outlook</em> link on a row, or import the .ics.</li>
      <li><strong>Email:</strong> the <em>Email</em> link opens a reminder message in your default mail program.</li></ul></div>
    <div class="row no-print"><label>Show<select id="cf"><option value="">Everything active</option><option value="soon">Due in the next 60 days</option><option value="overdue">Overdue</option>${[...new Set(rows.map(r => r.area).filter(Boolean))].map(a => `<option value="area:${esc(a)}">${esc(a)}</option>`).join('')}<option value="inactive">Turned off</option></select></label></div>
    <div id="clist"></div>`);
  const draw = () => {
    const f = $('#cf').value;
    const list = rows.filter(c => f === 'inactive' ? !c.active : c.active && (!f || (f === 'soon' && c.days !== null && c.days <= 60) || (f === 'overdue' && c.overdue.length) || f === 'area:' + c.area));
    $('#clist').innerHTML = list.length ? `<table><tr><th>Due</th><th>What</th><th>Schedule</th><th>Area</th>${hasEntities() ? '<th>Entity</th>' : ''}<th class="no-print">Add to calendar</th><th class="no-print"></th></tr>
      ${list.map(c => `<tr><td style="white-space:nowrap"><strong>${esc(c.next_due || '—')}</strong><div class="${c.days < 0 ? 'bad' : c.days <= 14 ? 'warn' : 'muted'}" style="font-size:12px">${c.days === null ? '' : c.days < 0 ? `${-c.days} days overdue` : c.days === 0 ? 'Due today' : `in ${c.days} days`}</div></td>
        <td class="click" onclick='editCompliance(${JSON.stringify(c.id)})'>${esc(c.title)}<div class="muted" style="font-size:12px">${esc(c.notes)}</div></td><td>${esc((FREQ.find(x => x[0] === c.frequency) || [, c.frequency])[1])}<div class="muted" style="font-size:12px">${esc(c.due)}</div></td><td>${esc(c.area)}</td>${hasEntities() ? `<td>${esc(entityName(c.entity))}</td>` : ''}
        <td class="no-print" style="white-space:nowrap">${c.next_due ? `<a class="btn small" href="/export/compliance.ics?id=${encodeURIComponent(c.id)}" title="Thunderbird, Outlook, Apple Calendar">.ics</a> <a class="btn small" target="_blank" rel="noopener" href="${esc(googleCal(c))}">Google</a> <a class="btn small" target="_blank" rel="noopener" href="${esc(outlookCal(c))}">Outlook</a> <a class="btn small" href="${esc(reminderMail(c))}">Email</a>` : ''}</td>
        <td class="no-print">${c.next_due ? `<button class="small" onclick='doneCompliance(${JSON.stringify(c.id)}, ${JSON.stringify(c.next_due)})'>Mark done</button>` : ''}</td></tr>`).join('')}</table>` : '<p class="muted">Nothing here.</p>';
  };
  $('#cf').onchange = draw; draw();
};
async function doneCompliance(id, date) { await act(() => post(`/api/compliance/${encodeURIComponent(id)}/done`, { date }), `Marked done for ${date}`); render(); }
async function editCompliance(id) {
  const c = id ? (await get('/api/compliance')).find(x => x.id === id) : { frequency: 'annually', entity: WS(), remind_days: 14, active: true };
  const steps = await get('/api/tokens/steps');
  modal(`<h1>${id ? esc(c.title) : 'Add a compliance reminder'}</h1><form id="cmf">
    <label>What is due<input name="title" value="${esc(c.title)}" required></label>
    <label>Step<select name="step"><option value="">—</option>${steps.map(x => `<option ${x.step === c.step ? 'selected' : ''}>${esc(x.step)}</option>`).join('')}</select></label>
    <div class="row"><label>How often${sel('frequency', FREQ, c.frequency)}</label><label>Due<input name="due" value="${esc(c.due)}" placeholder="04-15" required></label><label>Remind me (days before)<input type="number" name="remind_days" value="${esc(c.remind_days)}"></label></div>
    <p class="muted" id="duehelp" style="margin-top:-6px"></p>
    <div class="row"><label>Area<input name="area" value="${esc(c.area)}" list="areas"><datalist id="areas">${['Federal', 'State', 'Local', 'Governance', 'Kitchen', 'Farm', 'Donors', 'Risk', 'Payroll'].map(a => `<option>${a}</option>`).join('')}</datalist></label>${hasEntities() ? `<label>Entity<select name="entity">${entityOptions(c.entity)}</select></label>` : ''}<label>Responsible person's email<input type="email" name="owner_email" value="${esc(c.owner_email)}"></label></div>
    <label>Notes<textarea name="notes">${esc(c.notes)}</textarea></label>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="active" ${c.active ? 'checked' : ''} style="width:auto"> Active</label>
    ${id && c.completed.length ? `<p class="muted">Completed: ${c.completed.map(esc).join(', ')}</p>` : ''}
    <div class="actions"><button class="primary">Save</button>${id ? '<button type="button" class="danger" id="cmdel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  const fm = $('#cmf');
  const help = () => $('#duehelp').textContent = { annually: 'Month and day, like 05-15.', semiannually: 'Two month-day dates, like 04-15, 10-15.', quarterly: 'Four month-day dates, like 01-31, 04-30, 07-31, 10-31.', monthly: 'Day of the month, like 15.', once: 'A full date, like 2027-03-01.' }[fm.elements.frequency.value];
  fm.elements.frequency.onchange = help; help();
  fm.onsubmit = async e => { e.preventDefault(); const v = form(fm); await act(() => post('/api/compliance', { ...v, active: !!v.active, originalId: id }), 'Saved'); render(); };
  if (id) $('#cmdel').onclick = async () => { if (confirm(`Delete ${c.title}?`)) { await act(() => api('DELETE', `/api/compliance/${encodeURIComponent(id)}`), 'Deleted'); render(); } };
}
