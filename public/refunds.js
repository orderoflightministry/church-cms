// ---------- Refund Claims (Tax Filings) ----------
// Adapted from the TRCF page at redressright.me/TRCF.html. Forms 4466, 1120-X and 1139 are laid out line for line
// as printed (Rev. December 2025), filled from the books of the organization being worked in. Rules the TRCF page
// stated that have since changed are given in their current form, with the source, on the Code reference tab.
let refState = { year: '', entity: '', tab: '4466' };
const REF_TABS = [['4466', 'Form 4466'], ['1120x', 'Form 1120-X'], ['1139', 'Form 1139'], ['checklist', 'Documentation'], ['reference', 'Code reference']];

views.refunds = async (tab) => {
  if (tab) refState.tab = tab;
  refState.year ||= String(Number(yearNow()) - 1);
  refState.entity = WS();
  const d = await get(`/api/refunds?year=${refState.year}&entity=${encodeURIComponent(refState.entity)}`);
  window.__ref = d;
  const E = d.entries, prof = entityProfile(refState.entity);
  main(`<h1>Tax Filings<span class="grow"></span><button onclick="window.print()">Print</button></h1>
    <div class="tabs no-print"><a href="#/tax">Filing forms</a><a href="#/refunds" class="on">Refund Claims</a></div>
    <div class="panel row no-print"><label class="fit">Tax year<select id="rty">${yearOptions(refState.year)}</select></label>
      <div class="fit muted" style="align-self:flex-end;margin-bottom:12px">${esc(prof.legal_name || prof.name)}${prof.ein ? ' · EIN ' + esc(prof.ein) : ''}. Figures marked <span class="pill">books</span> come from the ledger for this year; type over any of them.</div>
      <span class="grow"></span><button class="primary" style="flex:0 0 auto;align-self:flex-end;margin-bottom:10px" onclick="saveRefunds()">Save worksheet</button></div>
    <div class="tabs no-print">${REF_TABS.map(([k, l]) => `<a href="#/refunds/${k}" class="${refState.tab === k ? 'on' : ''}">${l}</a>`).join('')}</div>
    <div id="refbody" class="keep-table"></div>`);
  $('#rty').onchange = e => { refState.year = e.target.value; render(); };
  const draw = () => { $('#refbody').innerHTML = REF_DRAW[refState.tab](d, E); bindRef(d, E, draw); };
  draw();
};

// One amount cell: an input holding the typed figure, or the default from the books (shown as placeholder value).
const refNum = (E, key, dflt) => { const v = E[key]; return v === undefined || v === '' ? (dflt ?? 0) : Number(v) || 0; };
const refIn = (E, key, dflt, books) => `<input class="refin" data-k="${key}" inputmode="decimal" value="${E[key] ?? ''}" placeholder="${dflt ? Number(dflt).toFixed(2) : ''}">${books && !(key in E && E[key] !== '') && dflt ? '<span class="pill">books</span>' : ''}`;
const refOut = v => `<span class="refout">${money(v)}</span>`;
const refTx = (E, key, ph = '') => `<input class="refin" data-k="${key}" data-t="1" value="${esc(E[key] ?? '')}" placeholder="${esc(ph)}">`;
function bindRef(d, E, draw) {
  $('#refbody').querySelectorAll('.refin').forEach(i => i.addEventListener('change', () => { if (i.value === '') delete E[i.dataset.k]; else E[i.dataset.k] = i.dataset.t ? i.value : i.value.replace(/[$,\s]/g, ''); draw(); }));
  $('#refbody').querySelectorAll('.refchk').forEach(i => i.addEventListener('change', () => { d.checks[i.dataset.k] = i.checked; }));
  const ta = $('#refbody textarea[data-k]'); if (ta) ta.addEventListener('input', () => { E[ta.dataset.k] = ta.value; });
}
async function saveRefunds() {
  const d = window.__ref;
  await act(() => post('/api/refunds', { year: d.year, entity: d.entity, entries: d.entries, checks: d.checks }), 'Saved to Tax Filings in the vault');
}
const refHead = (form, title, rev, note) => `<div class="panel"><div style="display:flex;gap:12px;align-items:baseline;flex-wrap:wrap"><strong style="font-size:18px">Form ${form}</strong><span>${title}</span><span class="muted">(Rev. ${rev})</span></div>${note ? `<p class="muted" style="margin:8px 0 0">${note}</p>` : ''}</div>`;

const REF_DRAW = {
  '4466': (d, E) => {
    const deps = [0, 1, 2, 3, 4, 5].map(i => refNum(E, `4466.dep${i}.amt`, 0));
    const depTotal = deps.reduce((a, b) => a + b, 0);
    const l1 = refNum(E, '4466.1', depTotal || d.books.estimated_tax), l2 = refNum(E, '4466.2');
    const l3 = l1 + l2, l4 = refNum(E, '4466.4', Math.max(0, d.books.taxable) * d.rate), l6 = refNum(E, '4466.5a') + refNum(E, '4466.5b');
    const l7 = l4 - l6, l8 = l3 - l7, ok = l8 >= 0.1 * l7 && l8 >= 500;
    const row = (n, cap, cell) => `<tr><td class="ln">${n}</td><td>${cap}</td><td class="n">${cell}</td></tr>`;
    return refHead('4466', 'Corporation Application for Quick Refund of Overpayment of Estimated Tax', 'December 2025',
      'Filed "after the end of the corporation\'s tax year, and no later than the due date for filing the corporation\'s tax return (not including extensions)", and before the return itself. The IRS acts on it within 45 days. (Instructions for Form 4466, 12/2025.)')
      + `<table class="irs"><tr><th></th><th></th><th class="n">Amount</th></tr>
      ${row('1', 'Estimated income tax paid during the tax year', refIn(E, '4466.1', depTotal || d.books.estimated_tax, !depTotal))}
      ${row('2', 'Overpayment of income tax from prior year credited to this year\'s estimated tax', refIn(E, '4466.2'))}
      ${row('3', 'Total. Add lines 1 and 2', refOut(l3))}
      ${row('4', 'Enter total tax from the appropriate line of your tax return. See instructions', refIn(E, '4466.4', Math.max(0, d.books.taxable) * d.rate, true))}
      ${row('5a', 'Personal holding company tax, if any, included on line 4', refIn(E, '4466.5a'))}
      ${row('b', 'Estimated refundable tax credit for federal tax on fuels', refIn(E, '4466.5b'))}
      ${row('6', 'Total. Add lines 5a and 5b', refOut(l6))}
      ${row('7', 'Expected income tax liability for the tax year. Subtract line 6 from line 4', refOut(l7))}
      ${row('8a', '<strong>Overpayment of estimated tax.</strong> Subtract line 7 from line 3. If this amount is at least 10% of line 7 <strong>and</strong> at least $500, the corporation is eligible for a quick refund. Otherwise, do not file this form.', refOut(l8))}
      <tr><td></td><td colspan="2" class="${ok ? 'good' : 'warn'}">${ok ? 'Eligible: line 8a is at least 10% of line 7 and at least $500.' : 'Not eligible on these figures: line 8a must be at least 10% of line 7 and at least $500.'}</td></tr>
      ${row('b', 'Routing number', refTx(E, '4466.8b'))}${row('c', 'Type: Checking or Savings', refTx(E, '4466.8c', 'Checking'))}${row('d', 'Account number', refTx(E, '4466.8d'))}</table>
      <h2>Record of Estimated Tax Deposits</h2><table class="irs"><tr><th>Date of deposit</th><th class="n">Amount</th></tr>
      ${[0, 1, 2, 3, 4, 5].map(i => `<tr><td>${refTx(E, `4466.dep${i}.date`, 'YYYY-MM-DD')}</td><td class="n">${refIn(E, `4466.dep${i}.amt`)}</td></tr>`).join('')}
      <tr><td class="muted">Total of deposits (used for line 1 when entered)</td><td class="n">${refOut(depTotal)}</td></tr></table>`;
  },

  '1120x': (d, E) => {
    const col = (k, a) => ({ a: refNum(E, `X.${k}.a`, a), b: refNum(E, `X.${k}.b`), get c() { return E[`X.${k}.c`] !== undefined && E[`X.${k}.c`] !== '' ? Number(E[`X.${k}.c`]) : this.a + this.b; } });
    const L1 = col(1, d.books.income), L2 = col(2, d.books.deductions);
    const L3 = { a: L1.a - L2.a, b: L1.b - L2.b, c: L1.c - L2.c };
    const L4 = { a: refNum(E, 'X.4.a', Math.max(0, L3.a) * d.rate), b: 0 }; L4.c = refNum(E, 'X.4.c', Math.max(0, L3.c) * d.rate); L4.b = L4.c - L4.a;
    const P = k => col(k, 0);
    const p5a = P('5a'), p5b = P('5b'), p5c = P('5c'), p5e = P('5e'), p5f = P('5f'), p5g = P('5g');
    const p5d = { a: p5a.a + p5b.a - p5c.a, b: p5a.b + p5b.b - p5c.b, c: p5a.c + p5b.c - p5c.c };
    const l6 = refNum(E, 'X.6'), l7 = p5d.c + p5e.c + p5f.c + p5g.c + l6, l8 = refNum(E, 'X.8'), l9 = l7 - l8;
    const l10 = Math.max(0, L4.c - l9), l11 = Math.max(0, l9 - L4.c);
    const three = (n, cap, r, k, books) => `<tr><td class="ln">${n}</td><td>${cap}</td>
      <td class="n">${k ? refIn(E, `X.${k}.a`, r.a, books) : refOut(r.a)}</td><td class="n">${k ? refIn(E, `X.${k}.b`) : refOut(r.b)}</td><td class="n">${refOut(r.c)}</td></tr>`;
    const one = (n, cap, cell) => `<tr><td class="ln">${n}</td><td colspan="3">${cap}</td><td class="n">${cell}</td></tr>`;
    return refHead('1120-X', 'Amended U.S. Corporation Income Tax Return', 'December 2025',
      '"Generally, Form 1120-X must be filed within 3 years after the date the corporation filed its original return or within 2 years after the date the corporation paid the tax (if filing a claim for a refund), whichever is later." A claim based on a carryback is measured from the due date (including extensions) of the return for the year of the loss or credit. (Instructions for Form 1120-X, 12/2025.)')
      + `<table class="irs"><tr><th></th><th><strong>Part I</strong> Income and Deductions</th><th class="n">(a) As originally reported or as previously adjusted</th><th class="n">(b) Net change, increase or (decrease), explain in Part II</th><th class="n">(c) Correct amount</th></tr>
      ${three('1', 'Total income', L1, 1, true)}${three('2', 'Total deductions', L2, 2, true)}${three('3', 'Taxable income. Subtract line 2 from line 1', L3)}
      <tr><td class="ln">4</td><td>Total tax</td><td class="n">${refIn(E, 'X.4.a', Math.max(0, L3.a) * d.rate)}</td><td class="n">${refOut(L4.b)}</td><td class="n">${refIn(E, 'X.4.c', Math.max(0, L3.c) * d.rate)}</td></tr>
      <tr><th></th><th colspan="4">Payments and Credits</th></tr>
      ${three('5a', 'Overpayment in prior year allowed as a credit', p5a, '5a')}${three('b', 'Estimated tax payments', p5b, '5b')}${three('c', 'Refund applied for on Form 4466', p5c, '5c')}
      ${three('d', 'Subtract line 5c from the sum of lines 5a and 5b', p5d)}${three('e', 'Tax deposited with Form 7004', p5e, '5e')}${three('f', 'Credit from Form 2439', p5f, '5f')}
      ${three('g', 'Credit for federal tax on fuels and other refundable credits or similar items', p5g, '5g')}
      ${one('6', 'Tax deposited or paid with (or after) the filing of the original return', refIn(E, 'X.6'))}
      ${one('7', 'Add lines 5d through 6, column (c)', refOut(l7))}${one('8', 'Overpayment, if any, as shown on original return or as later adjusted', refIn(E, 'X.8'))}
      ${one('9', 'Subtract line 8 from line 7', refOut(l9))}
      <tr><th></th><th colspan="4">Tax Due or Overpayment</th></tr>
      ${one('10', '<strong>Tax due.</strong> If line 4, column (c), exceeds line 9, enter the excess', refOut(l10))}
      ${one('11', '<strong>Overpayment.</strong> If line 9 exceeds line 4, column (c), enter the excess', refOut(l11))}
      ${one('12', 'Enter the amount of line 11 you want: <strong>Credited to 20__ Estimated tax</strong> / <strong>Refunded</strong>', refTx(E, 'X.12', 'Refunded'))}</table>
      <div class="panel"><strong>Part II</strong> Explanation of Changes to Items in Part I <span class="muted">(Enter the line number from Part I for the items you are changing, and give the reason for each change. Show any computation in detail.)</span>
      <label style="margin-top:8px"><input type="checkbox" class="refchk" data-k="X.carryback" ${d.checks['X.carryback'] ? 'checked' : ''} style="width:auto"> If the change is due to a net operating loss carryback, a capital loss carryback, or a general business credit carryback, see Carryback Claims in the instructions, and check here</label>
      <textarea data-k="X.partII" style="min-height:140px">${esc(E['X.partII'] || '')}</textarea></div>`;
  },

  '1139': (d, E) => {
    const y = Number(d.year), nol = Math.max(0, -d.books.taxable);
    const span = y <= 2017 ? 'Losses from tax years before 2018 carry back 2 years and forward 20.' : y <= 2020 ? 'Losses arising in tax years beginning in 2018, 2019 or 2020 may be carried back 5 years (IRC §172(b)(1)(D)).'
      : 'For losses incurred in tax years beginning after December 31, 2020, "only farming losses ... and losses of an insurance company, other than a life insurance company ... can be carried back. The carryback for these losses is 2 years." Other losses carry forward to each later year, limited to 80% of taxable income (IRC §172(a)(2), §172(b)(1)(A); Instructions for Form 1139).';
    // Carryback years, earliest first: 2 for most losses (farming and non-life insurance after 2020), up to 5 for 2018 to 2020 (three shown, as on the form).
    const n = y >= 2018 && y <= 2020 ? 3 : 2;
    const pairs = d.prior.slice(0, n).reverse().map((py, i) => ({ i, year: py.year, tx: py.taxable || 0 }));
    let left = refNum(E, '1139.1a', nol);
    const cols = pairs.map(p => {
      const k = s => `1139.${p.i}.${s}`;
      const b11 = refNum(E, k('11a'), p.tx), a11 = b11, a12 = refNum(E, k('12b')), a13 = a11 - a12;
      const a14 = refNum(E, k('14b'), Math.max(0, Math.min(left, a13))); left -= a14;
      const a15 = a13 - a14, b13 = b11;
      const t16b = refNum(E, k('16a'), Math.max(0, b11) * d.rate), t16a = refNum(E, k('16b'), Math.max(0, a15) * d.rate);
      const B = { 11: b11, 13: b13, 16: t16b }, A = { 11: a11, 12: a12, 13: a13, 14: a14, 15: a15, 16: t16a };
      for (const [o, s] of [[B, 'a'], [A, 'b']]) { o[17] = refNum(E, k('17' + s)); o[18] = refNum(E, k('18' + s)); o[19] = o[16] + o[17] + o[18]; o[20] = refNum(E, k('20' + s)); o[21] = refNum(E, k('21' + s)); o[22] = o[20] + o[21]; o[23] = o[19] - o[22]; o[24] = refNum(E, k('24' + s)); o[25] = refNum(E, k('25' + s)); o[26] = o[23] + o[24] + o[25]; }
      B[27] = A[26]; B[28] = B[26] - B[27];
      return { p, k, B, A };
    });
    const ord = n => ['', '1st', '2nd', '3rd', '4th', '5th'][n] || n + 'th';
    const cell = (c, side, line, input, dflt) => { const o = side === 'a' ? c.B : c.A; const shade = (side === 'a' && [12, 13, 14, 15].includes(line)) || (side === 'b' && [27, 28].includes(line)); if (shade) return '<td class="shade"></td>';
      return `<td class="n">${input ? refIn(E, c.k(`${line}${side}`), dflt !== undefined ? dflt : o[line], line === 11 && side === 'a') : refOut(o[line])}</td>`; };
    const LINES = [[11, 'Taxable income from tax return', 'a'], [12, '<strong>Capital loss carryback</strong> (see instructions)', 'b'], [13, 'Subtract line 12 from line 11'], [14, '<strong>NOL deduction</strong> (see instructions)', 'b'],
      [15, 'Taxable income. Subtract line 14 from line 13'], [16, '<strong>Income tax</strong>', 'ab'], [17, 'Alternative minimum tax', 'ab'], [18, 'Base erosion minimum tax (attach Form 8991)', 'ab'], [19, 'Add lines 16 through 18'],
      [20, 'General business credit (see instructions)', 'ab'], [21, 'Other credits (see instructions)', 'ab'], [22, 'Total credits. Add lines 20 and 21'], [23, 'Subtract line 22 from line 19'],
      [24, 'Personal holding company tax (Sch. PH (Form 1120))', 'ab'], [25, 'Other taxes (see instructions)', 'ab'], [26, 'Total tax liability. Add lines 23 through 25'],
      [27, 'Enter amount from "After carryback" column on line 26 for each year'], [28, '<strong>Decrease in tax.</strong> Subtract line 27 from line 26']];
    const total28 = cols.reduce((t, c) => t + Math.max(0, c.B[28]), 0);
    const yn = (k, q) => `<tr><td class="ln">${k}</td><td>${q}</td><td>${refTx(E, '1139.' + k, 'Yes / No')}</td></tr>`;
    return refHead('1139', 'Corporation Application for Tentative Refund', 'December 2025',
      '"Generally, the corporation must file Form 1139 within 12 months of the end of the tax year in which an NOL, net capital loss, unused credit, or claim of right adjustment arose." Do not file with the corporation\'s income tax return; file separately. (Instructions for Form 1139.)')
      + `<div class="panel warn">${esc(span)}</div>
      <table class="irs"><tr><td class="ln">1</td><td colspan="2">Reason(s) for filing. See instructions, attach computation.</td></tr>
      <tr><td class="ln">a</td><td>Net operating loss (NOL)</td><td class="n">${refIn(E, '1139.1a', nol, true)}</td></tr>
      <tr><td class="ln">b</td><td>Net capital loss</td><td class="n">${refIn(E, '1139.1b')}</td></tr><tr><td class="ln">c</td><td>Unused general business credit</td><td class="n">${refIn(E, '1139.1c')}</td></tr><tr><td class="ln">d</td><td>Other</td><td class="n">${refIn(E, '1139.1d')}</td></tr>
      <tr><td class="ln">2</td><td colspan="2">Return for year of loss, unused credit, or overpayment under section 1341(b)(1).</td></tr>
      <tr><td class="ln">a</td><td>Tax year ended</td><td>${refTx(E, '1139.2a', d.books.to)}</td></tr><tr><td class="ln">b</td><td>Date tax return filed</td><td>${refTx(E, '1139.2b')}</td></tr><tr><td class="ln">c</td><td>Service center where filed</td><td>${refTx(E, '1139.2c')}</td></tr>
      ${yn('3', 'If this application is for an unused credit created by another carryback, enter ending date for the tax year of the first carryback')}
      ${yn('4', 'Did a loss result in the release of a foreign tax credit, or is the corporation carrying back a general business credit that was released because of the release of a foreign tax credit?')}
      ${yn('5a', 'Was a consolidated return filed for any carryback year or did the corporation join a consolidated group?')}${yn('6a', 'If Form 1138 has been filed, was an extension of time granted for filing the return for the tax year of the NOL?')}
      ${yn('7', 'If the corporation changed its accounting period, enter the date permission to change was granted')}${yn('8', 'If this is an application for a dissolved corporation, enter date of dissolution')}
      ${yn('9', 'Has the corporation filed a petition in Tax Court for the year or years to which the carryback is to be applied?')}${yn('10', 'Is any part of the decrease in tax due to a loss or credit resulting from a reportable transaction required to be disclosed? If "Yes," attach Form 8886')}</table>
      <h2>Computation of Decrease in Tax</h2>
      <table class="irs"><tr><th></th><th></th>${cols.map(c => `<th colspan="2" class="n">${ord(Number(d.year) - Number(c.p.year))} preceding tax year ended ${esc(c.p.year)}</th>`).join('')}</tr>
      <tr><th></th><th></th>${cols.map((c, i) => `<th class="n">(${'ace'[i]}) Before carryback</th><th class="n">(${'bdf'[i]}) After carryback</th>`).join('')}</tr>
      ${LINES.map(([n, cap, inp = '']) => `<tr><td class="ln">${n}</td><td>${cap}</td>${cols.map(c => cell(c, 'a', n, inp.includes('a') && n !== 12 && n !== 14) + cell(c, 'b', n, inp.includes('b') && n !== 11, n === 16 ? c.A[16] : undefined)).join('')}</tr>`).join('')}
      <tr><td></td><td colspan="${1 + cols.length * 2}" class="muted">Total decrease in tax (line 28, all years): <strong>${money(total28)}</strong>. NOL not absorbed by these years: ${money(Math.max(0, left))}.</td></tr></table>
      <table class="irs"><tr><td class="ln">29</td><td>Overpayment of tax due to a claim of right adjustment under section 1341(b)(1) (attach computation)</td><td class="n">${refIn(E, '1139.29')}</td></tr>
      <tr><td class="ln">30</td><td colspan="2">Complete the direct deposit information for any refund from line(s) 28 and/or line 29.</td></tr>
      <tr><td class="ln">a</td><td>Routing number</td><td>${refTx(E, '1139.30a')}</td></tr><tr><td class="ln">b</td><td>Type: Checking or Savings</td><td>${refTx(E, '1139.30b', 'Checking')}</td></tr><tr><td class="ln">c</td><td>Account number</td><td>${refTx(E, '1139.30c')}</td></tr></table>`;
  },

  checklist: (d) => {
    const L = [['Required Documentation Checklist (bad debt)', ['Arbitration Award or Court Judgment', 'Collection Efforts Documentation (letters, emails, calls)', 'Board Resolution or Management Approval', 'Bad Debt Calculation Workpapers', 'Estimated Tax Payment Confirmations (1120-W, EFTPS)', 'General Ledger showing bad debt entry', 'Written bad debt accounting policy']],
      ['Form 4466 attachments', ['Copy of estimated tax payment vouchers (Form 1120-W)', 'EFTPS payment confirmations', 'Bad debt calculation worksheet', 'Supporting documentation for bad debt claim']],
      ['Financial Instrument Documentation Checklist', ['Original Purchase/Investment Documentation', 'Board Resolution Authorizing Investment', 'Current Fair Market Value Appraisal', 'Business Purpose Memorandum', 'Accounting Entries and General Ledger', 'Legal Analysis of Instrument Terms', 'Tax Elections and Compliance Documentation', 'Regulatory Compliance Documentation']],
      ['Interest Refund Documentation Checklist', ['Original Interest/Loan Agreements', 'Interest Calculation Worksheets', 'Payment Records and Schedules', 'Tax Elections and Method Changes', 'IRC §163(j) Limitation Calculations', 'OID Computation Schedules', 'Market Discount Election Documentation', 'Bond Premium Amortization Election', 'Interest Capitalization Records', 'Applicable Federal Rate Documentation', 'Prior Year Tax Return Copies', 'Interest Carryforward Schedules', 'Comprehensive Audit Defense File']],
      ['Information Return Documentation Checklist', ['Original Information Returns Filed', 'Corrected Information Returns (Red Copy)', 'Payee Statements (Copy B/C)', 'Contractor/Service Agreements', 'Payment Records and Invoices', 'Bank Records and Cancelled Checks', 'General Ledger Entries', 'Backup Withholding Documentation', 'Partnership Agreement', 'Schedule K-1 Documentation', 'Partnership Basis Calculations', 'Distribution Records', 'IRS Penalty Notices', 'Penalty Abatement Requests', 'Worker Classification Determination', 'IRS Correction Correspondence']]];
    return `<div class="cards">${L.map(([h, items], gi) => `<div class="card"><span class="name">${esc(h)}</span>${items.map((it, ii) => `<label style="color:var(--text);margin:2px 0"><input type="checkbox" class="refchk" data-k="chk.${gi}.${ii}" ${d.checks[`chk.${gi}.${ii}`] ? 'checked' : ''} style="width:auto;margin-right:6px">${esc(it)}</label>`).join('')}</div>`).join('')}</div>
      <p class="muted">Ticks are saved with the worksheet. Checklists as on the TRCF page.</p>`;
  },

  reference: () => `<div class="panel">Each rule the TRCF page states, checked on 2 December 2026 against the Internal Revenue Code (Cornell LII) and the current IRS instructions. <strong>Confirmed</strong>: as the page says. <strong>Corrected</strong>: the current rule replaces the page's. <strong>Not verified</strong>: not found in the sources read.</div>
    <table class="irs ref"><tr><th>TRCF page</th><th>Status</th><th>Current rule</th><th>Source</th></tr>
    ${REF_RULES.map(([topic, page, st, rule, src]) => `<tr><td><strong>${esc(topic)}</strong><div class="muted">${esc(page)}</div></td><td><span class="pill ${st === 'Confirmed' ? 'paid' : st === 'Corrected' ? 'partial' : 'draft'}">${st}</span></td><td>${esc(rule)}</td><td>${src.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(t)}</a>`).join('<br>')}</td></tr>`).join('')}</table>`,
};

const LII = s => `https://www.law.cornell.edu/uscode/text/26/${s}`;
const REF_RULES = [
  ['Corporate tax rate', '2024 schedule of graduated rates, 15% to 39%', 'Corrected', 'A flat 21 percent of taxable income for tax years beginning after 2017. The graduated table applied to years before 2018.', [['IRC §11(b)', LII(11)]]],
  ['NOL carryback and carryforward', '2 years back, 20 years forward', 'Corrected', 'Losses from tax years beginning after 2020 carry back only if farming losses or non-life insurance company losses (2 years). Other losses carry forward to each later year; the deduction is limited to 80% of taxable income. Losses arising in 2018 to 2020 could be carried back 5 years.', [['IRC §172', LII(172)], ['Instructions for Form 1139', 'https://www.irs.gov/instructions/i1139']]],
  ['Form 4466 deadline', 'March 15, no extensions', 'Corrected', 'After the end of the tax year and no later than the return\'s due date, not including extensions; before the return is filed. Overpayment must be at least 10% of expected liability and at least $500. Mailed to the Internal Revenue Service Center, Ogden, UT 84201.', [['Instructions for Form 4466 (12/2025)', 'https://www.irs.gov/instructions/i4466']]],
  ['Form 1120-X time limit', '3 years from original due date', 'Corrected', 'Within 3 years after the original return was filed, or 2 years after the tax was paid, whichever is later. A return filed early is treated as filed on the due date. Carryback claims: 3 years after the due date (including extensions) of the loss year.', [['Instructions for Form 1120-X (12/2025)', 'https://www.irs.gov/instructions/i1120x']]],
  ['Form 1139 deadline', 'Within 12 months after the end of the NOL year', 'Confirmed', 'Within 12 months of the end of the tax year in which the NOL, net capital loss, unused credit or claim of right adjustment arose.', [['Instructions for Form 1139', 'https://www.irs.gov/instructions/i1139']]],
  ['Bad debts, IRC §166', 'Deduction for debts that become worthless', 'Confirmed', '"There shall be allowed as a deduction any debt which becomes worthless within the taxable year." Partial worthlessness is allowed at the Secretary\'s discretion. Nonbusiness bad debts are short-term capital losses.', [['IRC §166', LII(166)]]],
  ['Losses, IRC §165', 'Realized loss recognition on instruments', 'Confirmed', 'Losses sustained and not compensated are deductible; capital losses only as allowed by §§1211 and 1212. A worthless security is treated as sold on the last day of the year.', [['IRC §165', LII(165)]]],
  ['Mark-to-market, IRC §475', 'Trader election gives ordinary treatment', 'Confirmed', 'Dealers mark securities to market. A trader may elect under §475(f); the election gives ordinary gain or loss and binds later years unless revoked with consent.', [['IRC §475', LII(475)]]],
  ['Hedging, IRC §1221(a)(7)', 'Business hedges get ordinary treatment', 'Confirmed', 'A hedging transaction is not a capital asset if "clearly identified as such before the close of the day on which it was acquired."', [['IRC §1221', LII(1221)]]],
  ['Captive insurance, IRC §831', 'Captive investment losses are ordinary deductions', 'Corrected', 'A small insurance company may elect §831(b) (premium ceiling $2,200,000 before inflation adjustment). Micro-captive transactions are listed transactions (Treas. Reg. §1.6011-10) or transactions of interest (§1.6011-11) under rules effective January 14, 2025, with disclosure duties. The page\'s statement on investment losses was not verified.', [['IRC §831', LII(831)], ['Treas. Reg. §1.6011-10', 'https://www.law.cornell.edu/cfr/text/26/1.6011-10'], ['Treas. Reg. §1.6011-11', 'https://www.law.cornell.edu/cfr/text/26/1.6011-11']]],
  ['ESOP guarantees', 'Guarantee payments are deductible compensation', 'Not verified', 'No support found. IRC §404(k) allows a deduction for certain dividends on employer securities, and §404(a)(9) for contributions applied to repay an ESOP loan. Neither mentions guarantee payments.', [['IRC §404', LII(404)]]],
  ['Supply chain finance; reorganization instruments', 'Guarantee payments and platform losses are deductible; CVRs, earnouts, breakup fees', 'Not verified', 'Not checked against a Code section.', []],
  ['Economic substance, IRC §7701(o)', 'Four-part list', 'Confirmed', 'Two-part test: the transaction changes the taxpayer\'s economic position in a meaningful way apart from federal income tax effects, and the taxpayer has a substantial purpose apart from those effects.', [['IRC §7701', LII(7701)]]],
  ['Acquisitions to avoid tax, IRC §269', 'Anti-abuse rule', 'Confirmed', 'The Secretary may disallow a benefit where the principal purpose of acquiring control (50% of vote or value) is evasion or avoidance of federal income tax.', [['IRC §269', LII(269)]]],
  ['Business interest, IRC §163(j)', '30% of ATI; small business exception $27 million', 'Corrected', 'Limit of 30% of adjusted taxable income confirmed. The small business test is the gross receipts test of §448(c): $25,000,000 three-year average, adjusted for inflation each year (current figure not verified). ATI is computed without depreciation, amortization or depletion deductions.', [['IRC §163', LII(163)], ['IRC §448', LII(448)]]],
  ['OID de minimis, IRC §1273', '0.25% times years to maturity', 'Confirmed', 'OID is treated as zero if less than 1/4 of 1 percent of the stated redemption price times the number of complete years to maturity.', [['IRC §1273', LII(1273)]]],
  ['Bond premium, IRC §171', 'Election to amortize', 'Confirmed', 'Applies only if the taxpayer elects; the election binds later years.', [['IRC §171', LII(171)]]],
  ['Capitalized interest, IRC §263A(f)', 'Exception: production period 2 years or less and cost under $1 million', 'Corrected', 'Interest is capitalized only for property with a long useful life, an estimated production period over 2 years, or a production period over 1 year and cost over $1,000,000.', [['IRC §263A', LII('263A')]]],
  ['Imputed interest, IRC §483', 'Deferred payment sales over $3,000', 'Corrected', 'Does not apply if it can be determined at the time of sale that the price cannot exceed $3,000; payments must be due more than 6 months after the sale, some more than 1 year after.', [['IRC §483', LII(483)]]],
  ['Form 1099-NEC threshold', '$600 or more', 'Corrected', '$2,000 for payments made after December 31, 2025 (Pub. L. 119-21), adjusted for inflation after 2026. Due January 31 to the IRS and the recipient (confirmed).', [['IRC §6041', LII(6041)], ['Instructions for Forms 1099-MISC and 1099-NEC', 'https://www.irs.gov/instructions/i1099mec']]],
  ['Backup withholding, IRC §3406', '24% rate; refund on Form 843', 'Corrected', 'The statute sets the rate as the fourth lowest rate under §1(c) (24% under current brackets). Form 843 as the refund vehicle was not verified.', [['IRC §3406', LII(3406)], ['About Form 843', 'https://www.irs.gov/forms-pubs/about-form-843']]],
  ['Information return penalties, IRC §6721/§6722', '$50 to $570 per return (2024)', 'Corrected', 'Statutory base amounts are indexed for inflation. For returns due in 2025 the IRS instructions give $60, $130 and $340 per return, and at least $680 for intentional disregard (read from a summary of the page; 2026 figures not verified).', [['IRC §6721', LII(6721)], ['General Instructions for Certain Information Returns', 'https://www.irs.gov/instructions/i1099gi']]],
  ['Electronic filing', 'Required for 250+ returns', 'Corrected', 'Required at 10 returns, counting all information returns together, for returns due on or after January 1, 2024.', [['General Instructions for Certain Information Returns', 'https://www.irs.gov/instructions/i1099gi']]],
  ['Record retention', 'At least 4 years', 'Corrected', 'Keep copies at least 3 years from the due date; 4 years where backup withholding was imposed, and for Form 1099-C.', [['General Instructions for Certain Information Returns', 'https://www.irs.gov/instructions/i1099gi']]],
  ['Partnership adjustments', 'IRC §§6221-6241; amended returns or AAR', 'Corrected', 'Adjustments are determined at the partnership level (§6221). A paper administrative adjustment request is made on Form 1065-X; an electronic one on Form 1065 with box G(5) checked and Form 8082.', [['IRC §6221', LII(6221)], ['Instructions for Form 1065', 'https://www.irs.gov/instructions/i1065']]],
  ['Worker classification', 'Section 530 relief; VCSP; Form 8919', 'Confirmed', 'Form 8952 applies for the Voluntary Classification Settlement Program. Form 8919 is for a worker treated as a contractor to report uncollected Social Security and Medicare tax. Section 530 relief not verified.', [['About Form 8952', 'https://www.irs.gov/forms-pubs/about-form-8952'], ['About Form 8919', 'https://www.irs.gov/forms-pubs/about-form-8919']]],
];
