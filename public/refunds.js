// ---------- Refund Claims (Tax Filings) ----------
// Her TRCF page (public/trcf.html, trcf.js, trcf.css) first, as on redressright.me/TRCF.html. Underneath, Forms 4466,
// 1120-X and 1139 line for line as printed (Rev. December 2025), filled from the books of the organization worked in.
let refState = { year: '', entity: '', tab: '4466' };
const REF_TABS = [['4466', 'Form 4466'], ['1120x', 'Form 1120-X'], ['1139', 'Form 1139']];
let trcfHtml = null;

views.refunds = async (tab) => {
  if (tab && REF_TABS.some(([k]) => k === tab)) refState.tab = tab;
  refState.year ||= String(Number(yearNow()) - 1);
  refState.entity = WS();
  const [d, page] = await Promise.all([get(`/api/refunds?year=${refState.year}&entity=${encodeURIComponent(refState.entity)}`), trcfHtml || fetch('/trcf.html').then(r => r.text())]);
  trcfHtml = page;
  window.__ref = d;
  const E = d.entries;
  main(`<h1>Tax Filings<span class="grow"></span><button onclick="window.print()">Print</button></h1>
    <div class="tabs no-print"><a href="#/tax">Filing forms</a><a href="#/refunds" class="on">Refund Claims</a></div>
    <div class="panel row no-print"><label class="fit">Tax year<select id="rty">${yearOptions(refState.year)}</select></label>
      <button style="flex:0 0 auto;align-self:flex-end;margin-bottom:10px" onclick="trcfFillFromBooks()">Fill from the books</button>
      <span class="grow"></span><button class="primary" style="flex:0 0 auto;align-self:flex-end;margin-bottom:10px" onclick="saveRefunds()">Save worksheet</button></div>
    <div id="trcf" class="keep-table">${page}</div>
    <details id="refws" ${refState.wsOpen ? 'open' : ''}><summary><h2 style="display:inline">Every IRS line (Forms 4466, 1120-X, 1139)</h2></summary>
    <div class="tabs no-print" style="margin-top:10px">${REF_TABS.map(([k, l]) => `<a href="javascript:void 0" data-t="${k}" class="${refState.tab === k ? 'on' : ''}">${l}</a>`).join('')}</div>
    <div id="refbody" class="keep-table"></div></details>`);
  $('#rty').onchange = e => { refState.year = e.target.value; render(); };
  $('#refws').addEventListener('toggle', () => { refState.wsOpen = $('#refws').open; });
  const draw = () => { $('#refbody').innerHTML = REF_DRAW[refState.tab](d, E); bindRef(d, E, draw); };
  $('#refws').querySelectorAll('[data-t]').forEach(a => a.onclick = () => { refState.tab = a.dataset.t; $('#refws').querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === a)); draw(); });
  draw();
  if (typeof trcfInit === 'function') trcfInit();
};

// Her calculator's fields, filled with the ledger's figures for the year and organization.
function trcfFillFromBooks() {
  const d = window.__ref; if (!d) return;
  const put = (id, v) => { const i = document.getElementById(id); if (i && v !== undefined) { i.value = Math.round(v * 100) / 100; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); } };
  put('currentYearIncome', d.books.income); put('totalDeductions', d.books.deductions); put('badDebtAmount', d.books.bad_debts); put('estimatedTaxPaid', d.books.estimated_tax);
  put('priorYear1Income', (d.prior[0] || {}).taxable); put('priorYear2Income', (d.prior[1] || {}).taxable);
  toast('Filled from the books');
}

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
const refHead = (form, title, rev) => `<div class="panel"><div style="display:flex;gap:12px;align-items:baseline;flex-wrap:wrap"><strong style="font-size:18px">Form ${form}</strong><span>${title}</span><span class="muted">(Rev. ${rev})</span></div></div>`;

const REF_DRAW = {
  '4466': (d, E) => {
    const deps = [0, 1, 2, 3, 4, 5].map(i => refNum(E, `4466.dep${i}.amt`, 0));
    const depTotal = deps.reduce((a, b) => a + b, 0);
    const l1 = refNum(E, '4466.1', depTotal || d.books.estimated_tax), l2 = refNum(E, '4466.2');
    const l3 = l1 + l2, l4 = refNum(E, '4466.4', Math.max(0, d.books.taxable) * d.rate), l6 = refNum(E, '4466.5a') + refNum(E, '4466.5b');
    const l7 = l4 - l6, l8 = l3 - l7, ok = l8 >= 0.1 * l7 && l8 >= 500;
    const row = (n, cap, cell) => `<tr><td class="ln">${n}</td><td>${cap}</td><td class="n">${cell}</td></tr>`;
    return refHead('4466', 'Corporation Application for Quick Refund of Overpayment of Estimated Tax', 'December 2025')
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
      ${row('b', 'Routing number', refTx(E, '4466.8b'))}${row('c', 'Type: Checking or Savings', refTx(E, '4466.8c', 'Checking'))}${row('d', 'Account number', refTx(E, '4466.8d'))}</table>
      <h2>Record of Estimated Tax Deposits</h2><table class="irs"><tr><th>Date of deposit</th><th class="n">Amount</th></tr>
      ${[0, 1, 2, 3, 4, 5].map(i => `<tr><td>${refTx(E, `4466.dep${i}.date`, 'YYYY-MM-DD')}</td><td class="n">${refIn(E, `4466.dep${i}.amt`)}</td></tr>`).join('')}
      <tr><td class="muted">Total</td><td class="n">${refOut(depTotal)}</td></tr></table>`;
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
    return refHead('1120-X', 'Amended U.S. Corporation Income Tax Return', 'December 2025')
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
    const yn = (k, q) => `<tr><td class="ln">${k}</td><td>${q}</td><td>${refTx(E, '1139.' + k, 'Yes / No')}</td></tr>`;
    return refHead('1139', 'Corporation Application for Tentative Refund', 'December 2025')
      + `      <table class="irs"><tr><td class="ln">1</td><td colspan="2">Reason(s) for filing. See instructions, attach computation.</td></tr>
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
</table>
      <table class="irs"><tr><td class="ln">29</td><td>Overpayment of tax due to a claim of right adjustment under section 1341(b)(1) (attach computation)</td><td class="n">${refIn(E, '1139.29')}</td></tr>
      <tr><td class="ln">30</td><td colspan="2">Complete the direct deposit information for any refund from line(s) 28 and/or line 29.</td></tr>
      <tr><td class="ln">a</td><td>Routing number</td><td>${refTx(E, '1139.30a')}</td></tr><tr><td class="ln">b</td><td>Type: Checking or Savings</td><td>${refTx(E, '1139.30b', 'Checking')}</td></tr><tr><td class="ln">c</td><td>Account number</td><td>${refTx(E, '1139.30c')}</td></tr></table>`;
  },

};

