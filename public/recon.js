// DRMA™ bank reconciliation: import the bank's statement CSV, match it to the journal and close each month
// when the cleared balance equals the statement. Shares helpers and state (S) with app.js.

views.reconcile = async (id) => {
  if (id) return showRecon(id);
  // Working in a sub-corporation, only its own reconciliations are listed.
  const list = (await get('/api/recon')).filter(r => WS() === 'main' || r.entity === WS());
  const banks = S.accounts.filter(a => a.role === 'bank' && a.active);
  main(`<h1>Bank Reconciliation<span class="grow"></span><button class="primary" onclick="startRecon()">Reconcile a statement</button></h1>
    <p class="muted">Each month, enter the statement's ending date and balance, import the bank's CSV download, and tick what cleared the bank. When the difference is 0.00 the month is finished. Each reconciliation is saved as a note next to the books.</p>
    ${list.length ? `<table><tr><th>Account</th>${hasEntities() ? '<th>Entity</th>' : ''}<th>Statement date</th><th class="n">Ending balance</th><th class="n">Difference</th><th>Status</th></tr>
      ${list.map(r => `<tr class="click" onclick="location.hash='#/reconcile/${encodeURIComponent(r.id)}'"><td>${esc(r.account_name)}</td>${hasEntities() ? `<td>${r.entity ? esc(entityName(r.entity)) : 'All'}</td>` : ''}<td>${esc(r.statement_date)}</td><td class="n">${money(r.statement_balance)}</td>
        <td class="n ${Number(r.difference) ? 'bad' : ''}">${money(r.difference)}</td><td>${pill(r.status === 'finished' ? 'finished' : 'in progress')}${r.unmatched ? ` <span class="muted">${r.unmatched} not in the books</span>` : ''}</td></tr>`).join('')}</table>`
      : `<p class="muted">${banks.length ? 'Nothing reconciled yet. Start with your oldest unreconciled statement.' : 'Mark your bank accounts with the role "Bank or cash" in the Chart of Accounts first.'}</p>`}`);
};

function startRecon() {
  const banks = banksFor(WS());
  modal(`<h1>Reconcile a statement</h1><form id="rf">
    <div class="row"><label>Bank account<select name="account">${banks.map(a => `<option value="${esc(a.id)}">${esc(a.code)} ${esc(a.name)}</option>`).join('')}</select></label>
      ${hasEntities() ? `<label>Entity<select name="entity">${WS() === 'main' ? `<option value="">All entities using this account</option>${entityOptions('')}` : viewEntityOptions()}</select></label>` : ''}</div>
    <div class="row"><label>Statement ending date<input type="date" name="statement_date" value="${esc(S.today)}" required></label>
      <label>Statement ending balance<input type="number" step="0.01" name="statement_balance" required></label></div>
    <p class="muted">Both are printed on the bank statement. If each entity has its own bank account under the same account number, choose the entity.</p>
    <div class="actions"><button class="primary">Start</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#rf').onsubmit = async e => { e.preventDefault(); const r = await act(() => post('/api/recon', form($('#rf'))), 'Started'); closeModal(); location.hash = `#/reconcile/${encodeURIComponent(r.id)}`; };
}

const reconUrl = (id, tail = '') => `/api/recon/${encodeURIComponent(id)}${tail}`;

async function showRecon(id, d) {
  d = d || await get(reconUrl(id));
  const open = d.status !== 'finished';
  const ins = d.lines.filter(l => l.amount > 0), outs = d.lines.filter(l => l.amount < 0);
  const box = l => `<input type="checkbox" ${l.cleared ? 'checked' : ''} ${open ? '' : 'disabled'} onclick="event.stopPropagation(); toggleCleared('${esc(d.id)}', '${esc(l.key)}', this.checked)">`;
  const rows = ls => ls.length ? `<table><tr><th style="width:32px">✓</th><th>Date</th><th>Entry</th><th>Memo</th><th class="n">Amount</th></tr>
    ${ls.map(l => `<tr class="${l.cleared ? '' : 'muted'}"><td>${box(l)}</td><td>${esc(l.date)}</td><td><a href="javascript:void 0" onclick="viewEntry('${esc(l.entry)}')">${esc(l.entry)}</a>${l.reference ? ` <span class="muted">${esc(l.reference)}</span>` : ''}</td><td>${esc(l.memo)}</td><td class="n">${money(Math.abs(l.amount))}</td></tr>`).join('')}</table>` : '<p class="muted">None.</p>';
  const unmatched = d.lines.filter(l => !d.statement.some(x => x.match === l.key));
  const stmt = d.statement.length ? `<h2>Bank statement lines</h2><table><tr><th>Date</th><th>Description</th><th class="n">Amount</th><th>In the books</th></tr>
    ${d.statement.map((x, i) => `<tr><td>${esc(x.date)}</td><td>${esc(x.description)}${x.reference ? ` <span class="muted">${esc(x.reference)}</span>` : ''}</td><td class="n">${money(x.amount)}</td>
      <td>${x.match ? `<a href="javascript:void 0" onclick="viewEntry('${esc(x.match.split('#')[0])}')">${esc(x.match.split('#')[0])}</a>${open ? ` <button class="small" onclick="matchLine('${esc(d.id)}', ${i}, '')">Unmatch</button>` : ''}`
        : open ? `<span class="bad">Not found</span> <button class="small" onclick="addFromStatement('${esc(d.id)}', ${i})">Add to books</button>${unmatched.some(l => Number(l.amount) === Number(x.amount)) ? ` <button class="small" onclick="pickMatch('${esc(d.id)}', ${i})">Match</button>` : ''}` : '<span class="bad">Not in the books</span>'}</td></tr>`).join('')}</table>` : '';
  main(`<h1><a href="#/reconcile">Bank Reconciliation</a> / ${esc(d.account_name)}, ${esc(d.statement_date)} ${pill(open ? 'in progress' : 'finished')}<span class="grow"></span>
    ${open ? `<label class="btn" style="cursor:pointer">Import statement CSV<input type="file" accept=".csv,text/csv" hidden onchange="importStatement('${esc(d.id)}', this)"></label>
      <button onclick="editReconHeader('${esc(d.id)}')">Edit statement</button><button class="danger" onclick="deleteRecon('${esc(d.id)}')">Delete</button>
      <button class="primary" ${Number(d.difference) ? 'disabled title="The difference must be 0.00"' : ''} onclick="finishRecon('${esc(d.id)}')">Finish</button>`
      : `<button onclick="window.print()">Print</button><button onclick="reopenRecon('${esc(d.id)}')">Reopen</button>`}</h1>
    ${d.warning ? `<div class="panel bad">${esc(d.warning)}</div>` : ''}
    <div class="grid">
      <div class="panel stat"><div class="label">Statement ending balance</div><div class="value">${money(d.statement_balance)}</div></div>
      <div class="panel stat"><div class="label">Cleared balance</div><div class="value">${money(d.cleared_balance)}</div><div class="muted">${money(d.opening)} at the last reconciliation</div></div>
      <div class="panel stat"><div class="label">Difference</div><div class="value ${Number(d.difference) ? 'bad' : 'good'}">${money(d.difference)}</div><div class="muted">${Number(d.difference) ? 'Tick what cleared, or add missing items' : 'Balanced'}</div></div>
      <div class="panel stat"><div class="label">Outstanding (not yet cleared)</div><div class="value">${money(d.outstanding)}</div><div class="muted">Book balance ${money(d.book_balance)}</div></div>
    </div>
    ${open && !d.statement.length ? '<p class="muted">Tip: download this month from your bank as CSV and import it. Matching amounts within ten days are ticked for you, and anything missing from the books (fees, interest, automatic payments) can be added in one click.</p>' : ''}
    ${stmt}
    <h2>Deposits and other additions</h2>${rows(ins)}
    <h2>Checks, payments and other withdrawals</h2>${rows(outs)}`);
}

async function toggleCleared(id, key, on) {
  const d = await get(reconUrl(id));
  const set = new Set(d.cleared);
  on ? set.add(key) : set.delete(key);
  showRecon(id, await act(() => post(reconUrl(id), { cleared: [...set] })));
}
async function importStatement(id, input) {
  const f = input.files[0]; if (!f) return;
  const d = await act(() => fileText(f).then(csv => post(reconUrl(id, '/import'), { csv })));
  toast(`Imported ${d.imported} line${d.imported === 1 ? '' : 's'}${d.skipped ? `, ${d.skipped} already there` : ''}. ${d.unmatched ? d.unmatched + ' not found in the books.' : 'All found in the books.'}`);
  showRecon(id, d);
}
async function matchLine(id, index, key) { showRecon(id, await act(() => post(reconUrl(id, '/match'), { index, key }))); }
async function pickMatch(id, index) {
  const d = await get(reconUrl(id));
  const x = d.statement[index];
  const taken = new Set(d.statement.map(s => s.match).filter(Boolean));
  const opts = d.lines.filter(l => !taken.has(l.key) && Number(l.amount) === Number(x.amount));
  modal(`<h1>Match ${esc(x.date)} ${money(x.amount)}</h1><p>${esc(x.description)}</p>
    <table>${opts.map(l => `<tr class="click" onclick="closeModal(); matchLine('${esc(id)}', ${index}, '${esc(l.key)}')"><td>${esc(l.date)}</td><td>${esc(l.entry)}</td><td>${esc(l.memo)}</td><td class="n">${money(l.amount)}</td></tr>`).join('')}</table>
    <div class="actions"><button type="button" onclick="closeModal()">Cancel</button></div>`);
}
async function addFromStatement(id, index) {
  const d = await get(reconUrl(id));
  const x = d.statement[index];
  const guess = x.amount > 0 ? (S.accounts.find(a => /interest/i.test(a.name) && a.type === 'revenue') || {}).id : (S.accounts.find(a => /bank.*(fee|charge)|service charge/i.test(a.name)) || {}).id;
  modal(`<h1>Add to the books</h1><p>${esc(x.date)} · ${esc(x.description)} · <strong>${money(x.amount)}</strong></p><form id="af">
    <p class="muted">${x.amount > 0 ? 'Money came in. Choose where it came from (for example Interest Income).' : 'Money went out. Choose what it paid for (for example Bank Fees).'}</p>
    <div class="row"><label>Account<select name="account">${accountOptions(guess || '')}</select></label><label>Fund<select name="fund">${fundOptions(defaultFund())}</select></label><label>Program<select name="program">${programOptions('')}</select></label></div>
    <label>Memo<input name="memo" value="${esc(x.description)}"></label>
    <div class="actions"><button class="primary">Post to journal and clear</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#af').onsubmit = async e => { e.preventDefault(); const r = await act(() => post(reconUrl(id, '/add-entry'), { index, ...form($('#af')) }), 'Posted'); closeModal(); await refresh(); showRecon(id, r); };
}
async function editReconHeader(id) {
  const d = await get(reconUrl(id));
  modal(`<h1>Edit statement</h1><form id="ef"><div class="row"><label>Statement ending date<input type="date" name="statement_date" value="${esc(d.statement_date)}" required></label>
    <label>Statement ending balance<input type="number" step="0.01" name="statement_balance" value="${d.statement_balance}" required></label></div>
    <div class="actions"><button class="primary">Save</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#ef').onsubmit = async e => { e.preventDefault(); const r = await act(() => post(reconUrl(id), form($('#ef'))), 'Saved'); closeModal(); showRecon(id, r); };
}
async function finishRecon(id) { showRecon(id, await act(() => post(reconUrl(id, '/finish')), 'Reconciled')); }
async function reopenRecon(id) { if (!confirm('Reopen this reconciliation? Its cleared items can be changed again.')) return; showRecon(id, await act(() => post(reconUrl(id, '/reopen')), 'Reopened')); }
async function deleteRecon(id) { if (!confirm('Delete this reconciliation? Journal entries are not touched.')) return; await act(() => api('DELETE', reconUrl(id)), 'Deleted'); location.hash = '#/reconcile'; }
