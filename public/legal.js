// Case management screens: matters, docket, calendar, time and billing, the
// client trust ledger and the citator. Shares helpers and state (S) with app.js and modules.js.

const matterName = id => { const m = (S.matters || []).find(x => x.id === id); return m ? `${m.id} ${m.title}` : id || ''; };
const matterOptions = (sel, blank = 'Choose…', openOnly = false) => `<option value="">${blank}</option>` + (S.matters || [])
  .filter(m => !openOnly || m.status !== 'closed' || m.id === sel).map(m => `<option value="${esc(m.id)}" ${m.id === sel ? 'selected' : ''}>${esc(m.id)} ${esc(m.title)}</option>`).join('');
const listOptions = (key, sel) => (S.settings[key] || []).map(x => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('');
const hrs = n => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const qs = o => Object.entries(o).filter(([, v]) => v !== '' && v !== undefined && v !== null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

// ---------- matters ----------
let matterTab = 'open';
views.matters = async () => {
  const all = await get('/api/matters');
  main(`<h1>Matters<span class="grow"></span><a class="btn" href="/export/matters.csv">Export CSV</a><button class="primary" onclick="editMatter()">New matter</button></h1>
    ${tabs('mtabs', [['open', 'Open'], ['pending', 'Pending'], ['closed', 'Closed'], ['all', 'All']], matterTab)}
    <div class="panel row no-print"><label>Search<input id="mq" placeholder="Title, number, court, client…"></label></div><div id="mlist"></div>`);
  const draw = () => {
    const q = $('#mq').value.toLowerCase();
    const rows = all.filter(m => (matterTab === 'all' || m.status === matterTab) && (!q || [m.id, m.title, m.court, m.case_number, contactName(m.client), m.kind].join(' ').toLowerCase().includes(q)));
    $('#mlist').innerHTML = rows.length ? `<table><tr><th>No.</th><th>Title</th><th>Kind</th><th>Client</th><th>Court or tribunal</th><th>Case no.</th><th>Opened</th><th>Status</th></tr>
      ${rows.map(m => `<tr class="click" onclick="location.hash='#/matter/${encodeURIComponent(m.id)}'"><td>${esc(m.id)}</td><td>${esc(m.title)}</td><td>${esc(m.kind)}</td><td>${esc(contactName(m.client))}</td>
        <td>${esc(m.court)}</td><td>${esc(m.case_number)}</td><td>${esc(m.opened)}</td><td>${pill(m.status)}</td></tr>`).join('')}</table>`
      : '<p class="muted">No matters here. A matter is any case, cause, estate or engagement you track: open one to record its parties, docket, time, trust funds and deadlines.</p>';
  };
  onTabs('mtabs', k => { matterTab = k; draw(); });
  $('#mq').addEventListener('input', draw); draw();
};

function partyRow(p = {}) {
  return `<tr><td style="width:180px"><select name="role">${listOptions('party_roles', p.role || 'Client')}</select></td>
    <td><select name="contact">${personOptions(p.contact, 'Not in the directory: type a name')}</select></td>
    <td><input name="name" value="${p.contact ? '' : esc(p.name)}" placeholder="Name, if not in the directory"></td>
    <td><button class="small" type="button" onclick="this.closest('tr').remove()">✕</button></td></tr>`;
}
async function editMatter(id) {
  const m = id ? (await get(`/api/matters/${encodeURIComponent(id)}`)).matter : { status: 'open', opened: S.today, parties: [], rate: S.settings.default_hourly_rate || '' };
  const f = (k, l, t = 'text', extra = '') => `<label>${l}<input type="${t}" name="${k}" value="${esc(m[k])}" ${extra}></label>`;
  modal(`<h1>${id ? 'Edit ' + esc(m.id) : 'New matter'}</h1><form id="mf">
    <div class="row">${f('title', 'Title', 'text', 'required placeholder="e.g. Estate of [DECEDENT]"')}<label>Kind<select name="kind">${listOptions('matter_kinds', m.kind)}</select></label>
      <label class="fit">Status<select name="status">${['open', 'pending', 'closed'].map(x => `<option ${x === m.status ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
    <div class="row"><label>Client<select name="client">${personOptions(m.client, 'No client')}</select></label>${f('responsible', 'Responsible person')}${f('rate', 'Hourly rate', 'number', 'step="0.01" min="0"')}</div>
    <div class="row">${f('court', 'Court or tribunal')}${f('case_number', 'Case or docket number')}${f('opened', 'Opened', 'date')}${m.status === 'closed' ? f('closed', 'Closed', 'date') : ''}</div>
    ${hasEntities() ? `<label>Handled by<select name="entity">${entityOptions(m.entity || WS())}</select></label>` : ''}
    <label>Description<textarea name="description">${esc(m.description)}</textarea></label>
    <h2>Parties</h2><table class="lines"><thead><tr><th>Role</th><th>Person or organization</th><th>Or name</th><th></th></tr></thead><tbody id="mparties">${(m.parties.length ? m.parties : [{}]).map(partyRow).join('')}</tbody></table>
    <button class="small" type="button" onclick="$('#mparties').insertAdjacentHTML('beforeend', partyRow())">Add party</button>
    <div class="actions"><button class="primary">Save matter</button>${id ? '<button type="button" class="danger" id="mdel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#mf').onsubmit = async e => {
    e.preventDefault();
    const parties = $$('#mparties tr').map(tr => Object.fromEntries($$('select,input', tr).map(i => [i.name, i.value])));
    const r = await act(() => post('/api/matters', { ...form($('#mf')), parties, originalId: id }), 'Matter saved');
    await refresh(); closeModal(); location.hash = `#/matter/${encodeURIComponent(r.id)}`; render();
  };
  if (id) $('#mdel').onclick = async () => { if (confirm(`Delete ${id}? Only matters with no time, trust or calendar records can be deleted.`)) { await act(() => api('DELETE', `/api/matters/${encodeURIComponent(id)}`), 'Deleted'); await refresh(); location.hash = '#/matters'; } };
}

let matterPageTab = 'docket';
views.matter = async id => {
  const d = await get(`/api/matters/${encodeURIComponent(id)}`);
  const m = d.matter, t = d.totals;
  const line = (l, v) => v ? `<div><span class="muted">${l}:</span> ${v}</div>` : '';
  main(`<h1><a href="#/matters">Matters</a> / ${esc(m.id)} ${pill(m.status)}<span class="grow"></span>
      <button onclick="editMatter('${esc(m.id)}')">Edit</button><button onclick="editTime(null,'${esc(m.id)}')">Add time</button><button onclick="editTime(null,'${esc(m.id)}','expense')">Add expense</button>
      <button onclick="billMatter('${esc(m.id)}')">Bill unbilled</button><button onclick="trustForm('${esc(m.id)}','deposit')">Trust deposit</button><button onclick="editCaseDate(null,'${esc(m.id)}')">Add date</button></h1>
    <h2 style="margin-top:0">${esc(m.title)}</h2>
    <div class="grid"><div class="panel">${line('Kind', esc(m.kind))}${line('Client', m.client ? `<a href="#/person/${encodeURIComponent(m.client)}">${esc(contactName(m.client))}</a>` : '')}
      ${line('Court or tribunal', esc(m.court))}${line('Case no.', esc(m.case_number))}${line('Responsible', esc(m.responsible))}${line('Rate', m.rate ? money(m.rate) + ' an hour' : '')}
      ${line('Opened', esc(m.opened))}${line('Closed', esc(m.closed))}${hasEntities() ? line('Handled by', esc(entityName(m.entity))) : ''}
      ${m.description ? `<p style="white-space:pre-wrap">${esc(m.description)}</p>` : ''}</div>
      <div class="panel"><div class="grid">
        <div class="stat"><div class="label">Hours recorded</div><div class="value">${hrs(t.hours)}</div></div>
        <div class="stat"><div class="label">Unbilled</div><div class="value">${money(t.unbilled)}</div></div>
        <div class="stat"><div class="label">Owed on invoices</div><div class="value">${money(t.outstanding)}</div></div>
        <div class="stat"><div class="label">Held in trust</div><div class="value ${t.trust < 0 ? 'bad' : ''}">${money(t.trust)}</div></div></div></div></div>
    ${tabs('mptabs', [['docket', 'Docket'], ['parties', 'Parties'], ['time', 'Time and expenses'], ['invoices', 'Invoices'], ['trust', 'Trust ledger'], ['calendar', 'Calendar']], matterPageTab)}<div id="mpout"></div>`);
  const draw = k => {
    matterPageTab = k;
    const out = $('#mpout');
    if (k === 'docket') {
      const rows = m.docket.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
      out.innerHTML = `<div class="actions no-print" style="margin:0 0 10px"><button onclick="addDocket('${esc(m.id)}')">Add docket entry</button></div>` + (rows.length
        ? `<table><tr><th>Date</th><th>Entry</th><th>Filed by</th><th>Document</th><th></th></tr>${rows.map(x => `<tr><td>${esc(x.date)}</td><td>${esc(x.entry)}</td><td>${esc(x.filed_by)}</td><td>${esc(x.document)}</td>
          <td class="no-print"><button class="small danger" onclick="delDocket('${esc(m.id)}','${esc(x.id)}')">✕</button></td></tr>`).join('')}</table>` : '<p class="muted">No docket entries yet. Record each filing, order and hearing in date order.</p>');
    } else if (k === 'parties') {
      out.innerHTML = m.parties.length ? `<table><tr><th>Role</th><th>Name</th></tr>${m.parties.map(p => `<tr><td>${esc(p.role)}</td><td>${p.contact ? `<a href="#/person/${encodeURIComponent(p.contact)}">${esc(p.name)}</a>` : esc(p.name)}</td></tr>`).join('')}</table>` : '<p class="muted">No parties recorded. Add them with Edit.</p>';
    } else if (k === 'time') out.innerHTML = timeTable(d.time, false);
    else if (k === 'invoices') {
      out.innerHTML = d.invoices.length ? `<table><tr><th>No.</th><th>Date</th><th>Status</th><th class="n">Total</th><th class="n">Balance</th></tr>${d.invoices.map(i => `<tr class="click" onclick="location.hash='#/invoice/${encodeURIComponent(i.id)}'"><td>${esc(i.id)}</td><td>${esc(i.date)}</td><td>${pill(i.status)}</td><td class="n">${money(i.total)}</td><td class="n">${money(i.balance)}</td></tr>`).join('')}</table>`
        : '<p class="muted">No invoices yet. Bill unbilled turns the billable time and expenses into a draft invoice to the client.</p>';
    } else if (k === 'trust') {
      let run = 0;
      out.innerHTML = `<div class="actions no-print" style="margin:0 0 10px"><button onclick="trustForm('${esc(m.id)}','deposit')">Deposit</button><button onclick="trustForm('${esc(m.id)}','disbursement')">Disbursement</button><button onclick="trustForm('${esc(m.id)}','transfer')">Transfer for earned fees</button></div>` +
        (d.trust.length ? `<table><tr><th>Date</th><th>No.</th><th>Kind</th><th>Payee or invoice</th><th>Memo</th><th>Status</th><th class="n">Amount</th><th class="n">Balance</th><th></th></tr>${d.trust.map(x => {
          if (x.status !== 'void') run += (x.kind === 'deposit' ? 1 : -1) * Math.round(x.amount * 100);
          return `<tr class="${x.status === 'void' ? 'void' : ''}"><td>${esc(x.date)}</td><td>${esc(x.id)}</td><td>${esc(x.kind)}</td><td>${esc(x.payee ? contactName(x.payee) : x.invoice)}</td><td>${esc(x.memo)}</td><td>${pill(x.status)}</td>
            <td class="n">${x.kind === 'deposit' ? '' : '-'}${money(x.amount)}</td><td class="n">${money(run / 100)}</td><td class="no-print">${x.status !== 'void' ? `<button class="small danger" onclick="voidTrust('${esc(x.id)}', '${esc(x.kind)}')">Void</button>` : ''}</td></tr>`;
        }).join('')}</table>` : '<p class="muted">No money held in trust for this matter.</p>');
    } else out.innerHTML = `<div class="actions no-print" style="margin:0 0 10px"><button onclick="editCaseDate(null,'${esc(m.id)}')">Add date</button></div>${eventTable(d.events)}`;
  };
  onTabs('mptabs', draw); draw(matterPageTab);
};
function addDocket(id) {
  modal(`<h1>Docket entry for ${esc(id)}</h1><form id="dkf"><div class="row"><label class="fit">Date<input type="date" name="date" value="${S.today}" required></label><label>Filed by<input name="filed_by"></label></div>
    <label>Entry<textarea name="entry" required placeholder="e.g. Petition for probate filed"></textarea></label><label>Document (file name or vault link)<input name="document"></label>
    <div class="actions"><button class="primary">Add</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#dkf').onsubmit = async e => { e.preventDefault(); await act(() => post(`/api/matters/${encodeURIComponent(id)}/docket`, form($('#dkf'))), 'Docket entry added'); closeModal(); matterPageTab = 'docket'; render(); };
}
async function delDocket(id, entry) { if (!confirm('Delete this docket entry?')) return; await act(() => api('DELETE', `/api/matters/${encodeURIComponent(id)}/docket/${encodeURIComponent(entry)}`), 'Deleted'); render(); }
function billMatter(id) {
  modal(`<h1>Bill ${esc(id)}</h1><form id="bmf"><p>Every billable, unbilled time and expense entry on this matter goes onto one draft invoice to the client. Review the draft, then post it.</p>
    <label class="fit">Invoice date<input type="date" name="date" value="${S.today}"></label>
    <div class="actions"><button class="primary">Create draft invoice</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#bmf').onsubmit = async e => { e.preventDefault(); const inv = await act(() => post(`/api/matters/${encodeURIComponent(id)}/bill`, form($('#bmf'))), 'Draft invoice created'); closeModal(); location.hash = `#/invoice/${encodeURIComponent(inv.id)}`; };
}

// ---------- time and expenses ----------
function timeTable(rows, showMatter = true) {
  if (!rows.length) return '<p class="muted">No time or expenses recorded.</p>';
  return `<table><tr><th>Date</th><th>No.</th>${showMatter ? '<th>Matter</th>' : ''}<th>By</th><th>Description</th><th class="n">Hours</th><th class="n">Rate</th><th class="n">Amount</th><th>Status</th></tr>
    ${rows.map(t => `<tr class="click" onclick="editTime('${esc(t.id)}')"><td>${esc(t.date)}</td><td>${esc(t.id)}</td>${showMatter ? `<td>${esc(matterName(t.matter))}</td>` : ''}<td>${esc(t.timekeeper)}</td>
      <td>${t.kind === 'expense' ? '<span class="muted">Expense:</span> ' : ''}${esc(t.description)}${t.billable ? '' : ' <span class="muted">(not billable)</span>'}</td>
      <td class="n">${t.kind === 'time' ? hrs(t.hours) : ''}</td><td class="n">${t.kind === 'time' ? money(t.rate) : ''}</td><td class="n">${money(t.amount)}</td>
      <td>${t.status === 'billed' ? `<a href="#/invoice/${encodeURIComponent(t.invoice)}" onclick="event.stopPropagation()">${esc(t.invoice)}</a>` : pill(t.billable ? 'unbilled' : 'internal')}</td></tr>`).join('')}
    <tr class="total"><td colspan="${showMatter ? 5 : 4}">Total</td><td class="n">${hrs(rows.filter(t => t.kind === 'time').reduce((s, t) => s + t.hours, 0))}</td><td></td><td class="n">${money(rows.reduce((s, t) => s + t.amount, 0))}</td><td></td></tr></table>`;
}
views.time = async () => {
  main(`<h1>Time and Billing<span class="grow"></span><a class="btn" href="/export/time.csv">Export CSV</a><button onclick="editTime(null,'','expense')">Add expense</button><button class="primary" onclick="editTime()">Add time</button></h1>
    <div class="panel row no-print"><label>Matter<select id="tm">${matterOptions('', 'All matters')}</select></label><label class="fit">From<input type="date" id="tf"></label><label class="fit">To<input type="date" id="tt"></label>
      <label>Status<select id="ts"><option value="">Any</option><option value="unbilled">Unbilled</option><option value="billed">Billed</option></select></label></div><div id="tlist"></div>`);
  const draw = async () => { $('#tlist').innerHTML = timeTable(await get(`/api/time?${qs({ matter: $('#tm').value, from: $('#tf').value, to: $('#tt').value, status: $('#ts').value })}`)); };
  ['#tm', '#tf', '#tt', '#ts'].forEach(s => $(s).addEventListener('change', draw)); draw();
};
async function editTime(id, matterId, kind) {
  const t = id ? (await get('/api/time')).find(x => x.id === id) : { matter: matterId || '', date: S.today, kind: kind || 'time', billable: true };
  if (!t) return toast('Entry not found', true);
  const billed = t.status === 'billed';
  const isExp = t.kind === 'expense';
  modal(`<h1>${id ? esc(t.id) : isExp ? 'Add expense' : 'Add time'}</h1>${billed ? `<p class="warn">Billed on invoice ${esc(t.invoice)}. Void that invoice to change this entry.</p>` : ''}<form id="tef"><input type="hidden" name="kind" value="${esc(t.kind)}">
    <div class="row"><label>Matter<select name="matter" required>${matterOptions(t.matter, 'Choose…', !id)}</select></label><label class="fit">Date<input type="date" name="date" value="${esc(t.date)}" required></label></div>
    <label>${isExp ? 'Expense' : 'Work performed'}<textarea name="description" required>${esc(t.description)}</textarea></label>
    <div class="row">${isExp ? `<label>Amount<input type="number" step="0.01" name="amount" value="${t.amount || ''}" required></label>`
      : `<label>Hours<input type="number" step="0.01" min="0" name="hours" value="${t.hours || ''}" required></label><label>Rate (blank uses the matter rate)<input type="number" step="0.01" min="0" name="rate" value="${id ? t.rate : ''}"></label>`}
      <label>By<input name="timekeeper" value="${esc(t.timekeeper)}"></label></div>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="billable" ${t.billable ? 'checked' : ''} style="width:auto"> Billable to the client</label>
    <div class="actions">${billed ? '' : '<button class="primary">Save</button>'}${id && !billed ? '<button type="button" class="danger" id="tedel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Close</button></div></form>`);
  $('#tef').onsubmit = async e => { e.preventDefault(); const v = form($('#tef')); await act(() => post('/api/time', { ...v, billable: !!v.billable, originalId: id || undefined }), 'Saved'); closeModal(); render(); };
  if (id && !billed) $('#tedel').onclick = async () => { if (confirm('Delete this entry?')) { await act(() => api('DELETE', `/api/time/${encodeURIComponent(id)}`), 'Deleted'); closeModal(); render(); } };
}

// ---------- trust ----------
async function trustForm(matterId, kind) {
  const d = await get(`/api/matters/${encodeURIComponent(matterId)}`);
  const invs = d.invoices.filter(i => i.status === 'open' || i.status === 'partial');
  const banks = S.accounts.filter(a => a.role === 'bank' && a.active);
  const title = { deposit: 'Deposit to trust', disbursement: 'Disbursement from trust', transfer: 'Transfer earned fees to operating' }[kind];
  modal(`<h1>${title}: ${esc(matterId)}</h1><p class="muted">Held in trust for this matter: <strong>${money(d.totals.trust)}</strong>. A disbursement or transfer can never exceed it.</p>
    <form id="trf"><input type="hidden" name="kind" value="${kind}"><input type="hidden" name="matter" value="${esc(matterId)}">
    <div class="row"><label class="fit">Date<input type="date" name="date" value="${S.today}" required></label><label>Amount<input type="number" step="0.01" name="amount" required></label>
      ${kind === 'disbursement' ? `<label>Paid to<select name="payee">${personOptions('', 'Choose…')}</select></label>` : ''}</div>
    ${kind === 'transfer' ? (invs.length ? `<div class="row"><label>Invoice paid<select name="invoice">${invs.map(i => `<option value="${esc(i.id)}">${esc(i.id)} · balance ${money(i.balance)}</option>`).join('')}</select></label>
      <label>Operating account receiving the fees<select name="account">${banks.map(a => `<option value="${esc(a.id)}">${esc(a.code)} ${esc(a.name)}</option>`).join('')}</select></label></div>` : '<p class="bad">This matter has no posted, unpaid invoice. Bill the matter and post the invoice first.</p>') : ''}
    <div class="row"><label>Memo<input name="memo"></label><label>Reference or check no.<input name="reference"></label></div>
    <div class="actions"><button class="primary" ${kind === 'transfer' && !invs.length ? 'disabled' : ''}>Record</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#trf').onsubmit = async e => { e.preventDefault(); await act(() => post('/api/trust', form($('#trf'))), 'Recorded and posted to the books'); closeModal(); matterPageTab = 'trust'; render(); };
}
async function voidTrust(id, kind) { if (!confirm(kind === 'transfer' ? `Void ${id}? The money returns to trust and the invoice payment it made is voided, so that balance is owed again.` : `Void ${id}? Its journal entry is voided too.`)) return; await act(() => post(`/api/trust/${encodeURIComponent(id)}/void`), 'Voided'); render(); }
views.trust = async () => {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const to = q.get('to') || S.today, statement = q.get('statement') || '';
  const [r, all] = await Promise.all([get(`/api/trust-report?${qs({ to, statement })}`), get('/api/trust')]);
  main(`<h1>Client Trust Ledger<span class="grow"></span><a class="btn" href="/export/trust.csv">Export CSV</a><button onclick="window.print()">Print or save PDF</button></h1>
    <form class="panel row no-print" id="trr"><label class="fit">As of<input type="date" name="to" value="${esc(to)}"></label><label class="fit">Bank statement balance<input type="number" step="0.01" name="statement" value="${esc(statement)}" placeholder="optional"></label><div class="fit"><button class="primary">Reconcile</button></div></form>
    <div class="panel ${r.reconciled ? 'good' : 'bad'}"><strong>${r.reconciled ? 'Reconciled.' : 'Not reconciled.'}</strong> The matter ledgers, the trust bank account and the trust liability account${r.statement === null ? '' : ' and the bank statement'} must all agree.
      ${r.negative.length ? `<br>Matters with a negative balance: ${r.negative.map(esc).join(', ')}` : ''}</div>
    <table><tr><th>Three-way reconciliation as of ${esc(r.asOf)}</th><th class="n">Balance</th></tr>
      <tr><td>Total of the matter ledgers</td><td class="n">${money(r.ledgerTotal)}</td></tr>
      <tr><td>Trust bank account in the books (${esc(r.bank.code)} ${esc(r.bank.name)})</td><td class="n">${money(r.bank.balance)}</td></tr>
      <tr><td>Trust liability account (${esc(r.liability.code)} ${esc(r.liability.name)})</td><td class="n">${money(r.liability.balance)}</td></tr>
      ${r.statement === null ? '' : `<tr><td>Bank statement</td><td class="n">${money(r.statement)}</td></tr>`}</table>
    <h2>Balance held for each matter</h2>${r.ledgers.length ? `<table><tr><th>Matter</th><th>Client</th><th>Status</th><th class="n">Balance</th></tr>${r.ledgers.map(x => `<tr class="click" onclick="matterPageTab='trust';location.hash='#/matter/${encodeURIComponent(x.id)}'"><td>${esc(x.id)} ${esc(x.title)}</td><td>${esc(contactName(x.client))}</td><td>${pill(x.status)}</td><td class="n ${x.balance < 0 ? 'bad' : ''}">${money(x.balance)}</td></tr>`).join('')}</table>` : '<p class="muted">No money is held in trust.</p>'}
    <h2>All trust transactions</h2>${all.length ? `<table><tr><th>Date</th><th>No.</th><th>Matter</th><th>Kind</th><th>Memo</th><th>Status</th><th class="n">Amount</th></tr>${all.slice().reverse().map(x => `<tr class="${x.status === 'void' ? 'void' : ''}"><td>${esc(x.date)}</td><td>${esc(x.id)}</td><td>${esc(matterName(x.matter))}</td><td>${esc(x.kind)}</td><td>${esc(x.memo)}</td><td>${pill(x.status)}</td><td class="n">${x.kind === 'deposit' ? '' : '-'}${money(x.amount)}</td></tr>`).join('')}</table>` : ''}`);
  $('#trr').onsubmit = e => { e.preventDefault(); location.hash = `#/trust?${qs(form($('#trr')))}`; };
};

// ---------- calendar ----------
function eventTable(rows) {
  if (!rows.length) return '<p class="muted">Nothing on the calendar.</p>';
  return `<table><tr><th>Date</th><th>Time</th><th>Kind</th><th>Title</th><th>Matter</th><th>Location</th><th>Done</th></tr>
    ${rows.map(e => `<tr class="click ${e.done ? 'void' : ''}" onclick="editCaseDate('${esc(e.id)}')"><td>${esc(e.date)}</td><td>${esc(e.time)}${e.end_time ? '–' + esc(e.end_time) : ''}</td><td>${esc(e.kind)}</td><td>${esc(e.title)}</td>
      <td>${esc(matterName(e.matter))}</td><td>${esc(e.location)}</td><td>${e.done ? '✓' : ''}</td></tr>`).join('')}</table>`;
}
views.calendar = async () => {
  const end = new Date(S.today + 'T00:00:00Z'); end.setUTCDate(end.getUTCDate() + 90);
  main(`<h1>Calendar<span class="grow"></span><a class="btn" href="/export/calendar.ics" title="Add to Outlook, Google, Apple or Thunderbird calendar">Download .ics</a><button class="primary" onclick="editCaseDate()">New date</button></h1>
    <div class="panel row no-print"><label class="fit">From<input type="date" id="cf" value="${S.today}"></label><label class="fit">To<input type="date" id="ct" value="${end.toISOString().slice(0, 10)}"></label>
      <label>Matter<select id="cm">${matterOptions('', 'All matters')}</select></label><label class="fit" style="display:flex;gap:6px;align-items:center;margin-top:18px"><input type="checkbox" id="cd" style="width:auto"> Show done</label></div><div id="clist"></div>`);
  const draw = async () => {
    const rows = (await get(`/api/calendar?${qs({ from: $('#cf').value, to: $('#ct').value, matter: $('#cm').value })}`)).filter(e => $('#cd').checked || !e.done);
    const days = {}; for (const e of rows) (days[e.date] ||= []).push(e);
    $('#clist').innerHTML = rows.length ? Object.keys(days).map(dt => `<h2>${esc(new Date(dt + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }))}</h2>${eventTable(days[dt])}`).join('') : '<p class="muted">Nothing scheduled in this period.</p>';
  };
  ['#cf', '#ct', '#cm', '#cd'].forEach(s => $(s).addEventListener('change', draw)); draw();
};
async function editCaseDate(id, matterId) {
  const e = id ? (await get('/api/calendar')).find(x => x.id === id) : { date: S.today, kind: 'Hearing', matter: matterId || '' };
  if (!e) return toast('Event not found', true);
  modal(`<h1>${id ? 'Edit date' : 'New date'}</h1><form id="evf">
    <div class="row"><label>Title<input name="title" value="${esc(e.title)}" required></label><label class="fit">Kind<select name="kind">${listOptions('event_kinds', e.kind)}</select></label></div>
    <div class="row"><label class="fit">Date<input type="date" name="date" value="${esc(e.date)}" required></label><label class="fit">Time<input type="time" name="time" value="${esc(e.time)}"></label><label class="fit">Ends<input type="time" name="end_time" value="${esc(e.end_time)}"></label>
      <label>Matter<select name="matter">${matterOptions(e.matter, 'None')}</select></label></div>
    <label>Location<input name="location" value="${esc(e.location)}"></label><label>Notes<textarea name="notes">${esc(e.notes)}</textarea></label>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="done" ${e.done ? 'checked' : ''} style="width:auto"> Done</label>
    <div class="actions"><button class="primary">Save</button>${id ? '<button type="button" class="danger" id="evdel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#evf').onsubmit = async ev => { ev.preventDefault(); const v = form($('#evf')); await act(() => post('/api/calendar', { ...v, done: !!v.done, originalId: id || undefined }), 'Saved'); closeModal(); render(); };
  if (id) $('#evdel').onclick = async () => { if (confirm('Delete this date?')) { await act(() => api('DELETE', `/api/calendar/${encodeURIComponent(id)}`), 'Deleted'); closeModal(); render(); } };
}

// ---------- citator ----------
let citeRows = [], citeText = '', citeNote = '', citeNext = null, citeNotes = [], citeTotal = 0, citeStatutes = [];
const SIGNAL_TEXT = { negative: 'Negative language near the citation', caution: 'Cautionary language near the citation', positive: 'Positive language near the citation', neutral: 'No signal words near the citation', 'none found': 'No negative or cautionary language found in the opinions read' };
views.citator = async () => {
  const records = await get('/api/citator/records').catch(() => []);
  main(`<h1>Citator</h1>
    ${S.courtlistener ? '' : `<div class="panel warn">Add your CourtListener API token in <a href="#/settings">Settings</a> (Case management). A free account at courtlistener.com provides one.</div>`}
    <p class="muted">Checks the case citations in a text against CourtListener (Free Law Project): it identifies each case, counts the later opinions that cite it, and shows the passages where later opinions use words such as overruled, abrogated or distinguished near the citation. It also lists every United States Code section in the text with a link to the official text and whether its title is positive law. It finds and ranks; you read the passages and the current text and record the conclusion. It is not a Shepard's or KeyCite report.</p>
    <form class="panel" id="ctf"><div class="row"><label>Note in the vault (path from the vault folder)<input name="note" value="${esc(citeNote)}" placeholder="e.g. 005. PEOPLE/56. TEACHERS AND INFLUENCERS/SEDM/POLICY DOCUMENT, U.C.C. REDEMPTION.md"></label></div>
      <label>Or paste the text<textarea name="text" style="min-height:120px">${esc(citeText)}</textarea></label>
      <div class="actions"><button class="primary">Find citations</button></div></form>
    <div id="ctout">${citeRows.length ? citeTable() : ''}</div><div id="ctan"></div>
    ${clSearchPanel('opinions', 'Case law search')}
    ${clSearchPanel('oral', 'Oral arguments')}
    <h2>Citator records</h2>${records.length ? `<table><tr><th>Checked</th><th>Authority</th><th>Signal</th><th>Conclusion</th><th>Confirmed by</th><th>Note</th></tr>${records.map(r => `<tr><td>${esc(r.checked)}</td><td>${esc(r.authority)}${r.citation ? ', ' + esc(r.citation) : ''}</td><td>${esc(r.signal)}</td><td>${pill(r.conclusion)}</td><td>${esc(r.confirmed_by)}</td><td class="muted">${esc(r.path)}</td></tr>`).join('')}</table>` : '<p class="muted">No records yet.</p>'}`);
  $('#ctf').onsubmit = async e => {
    e.preventDefault();
    const v = form($('#ctf')); citeNote = v.note.trim(); citeText = v.text;
    citeRows = []; citeNext = null; citeStatutes = [];
    try { citeStatutes = await post('/api/citator/statutes', citeNote ? { note: citeNote } : { text: citeText }); } catch (err) { return toast(err.message, true); }
    if (!S.courtlistener) { $('#ctout').innerHTML = citeTable(); return; }
    await citeLookup(0);
  };
  for (const kind of ['opinions', 'oral']) $(`#clsf-${kind}`).onsubmit = e => { e.preventDefault(); clSearch[kind] = { ...clSearch[kind], params: form($(`#clsf-${kind}`)), results: [], count: 0, cursor: '' }; clRun(kind); };
};
// Case law and oral argument search (CourtListener).
const clSearch = { opinions: { params: {}, results: [], count: 0, cursor: '' }, oral: { params: {}, results: [], count: 0, cursor: '' } };
function clSearchPanel(kind, title) {
  const p = clSearch[kind].params, oa = kind === 'oral';
  return `<h2>${title}</h2><form class="panel" id="clsf-${kind}">
    <div class="row"><label>Search for<input name="q" value="${esc(p.q || '')}"></label><label>Court (CourtListener court ids, e.g. scotus ca9)<input name="court" value="${esc(p.court || '')}"></label></div>
    <div class="row"><label>${oa ? 'Argued' : 'Filed'} on or after<input type="date" name="after" value="${esc(p.after || '')}"></label><label>${oa ? 'Argued' : 'Filed'} on or before<input type="date" name="before" value="${esc(p.before || '')}"></label>
      <label>Order<select name="order">${[['relevance', 'Relevance'], ['newest', 'Newest first'], ['oldest', 'Oldest first']].map(([v, l]) => `<option value="${v}"${p.order === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <div class="actions"><button class="primary">Search</button></div></form><div id="clsout-${kind}">${clResults(kind)}</div>`;
}
async function clRun(kind) {
  const st = clSearch[kind], out = $(`#clsout-${kind}`);
  out.innerHTML = clResults(kind) + '<p class="muted">Asking CourtListener…</p>';
  let r;
  try { r = await post('/api/citator/search', { ...st.params, kind, cursor: st.cursor || undefined }); } catch (err) { out.innerHTML = clResults(kind); return toast(err.message, true); }
  st.results = [...st.results, ...r.results]; st.count = r.count; st.cursor = r.cursor;
  out.innerHTML = clResults(kind);
}
const clDuration = s => s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '';
function clResults(kind) {
  const st = clSearch[kind];
  if (!st.params.q) return '';
  const link = (u, t) => u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t);
  const more = st.cursor ? `<div class="actions"><button class="small" onclick="clRun('${kind}')">More results</button></div>` : '';
  if (!st.results.length) return '<p class="muted">No results.</p>';
  const rows = kind === 'oral'
    ? `<tr><th>Argued</th><th>Case</th><th>Court</th><th>Docket</th><th>Judges</th><th class="n">Length</th><th>Audio</th></tr>${st.results.map(x => `<tr><td>${esc(x.date_argued)}</td><td>${link(x.url, x.case_name)}${x.snippet ? `<div class="muted" style="font-size:12px">${esc(x.snippet)}</div>` : ''}</td><td>${esc(x.court)}</td><td>${esc(x.docket_number)}</td><td>${esc(x.judge)}</td><td class="n">${clDuration(x.duration)}</td>
      <td>${x.mp3 ? `<audio controls preload="none" src="${esc(x.mp3)}" style="width:220px"></audio><div>${link(x.mp3, 'Download MP3')}</div>` : x.source_url ? link(x.source_url, 'Court file') : ''}</td></tr>`).join('')}`
    : `<tr><th>Filed</th><th>Case</th><th>Citation</th><th>Court</th><th>Docket</th></tr>${st.results.map(x => `<tr><td>${esc(x.date_filed)}</td><td>${link(x.url, x.case_name)}${x.snippet ? `<div class="muted" style="font-size:12px">${esc(x.snippet)}</div>` : ''}</td><td>${esc(x.citation)}</td><td>${esc(x.court)}</td><td>${esc(x.docket_number)}</td></tr>`).join('')}`;
  return `<p class="muted">${st.results.length} of ${st.count} result${st.count === 1 ? '' : 's'}</p><table>${rows}</table>${more}`;
}
async function citeLookup(offset) {
  $('#ctout').innerHTML = (citeRows.length ? citeTable() : '') + '<p class="muted">Asking CourtListener…</p>'; $('#ctan').innerHTML = '';
  let r;
  try { r = await post('/api/citator/lookup', { ...(citeNote ? { note: citeNote } : { text: citeText }), offset }); } catch (err) { $('#ctout').innerHTML = citeRows.length ? citeTable() : ''; return toast(err.message, true); }
  citeRows = [...citeRows, ...r.rows]; citeNext = r.next; citeNotes = r.notes; citeTotal = r.total;
  $('#ctout').innerHTML = citeTable();
}
function citeTable() {
  const label = { 200: 'Found', 404: 'Not in CourtListener', 300: 'Ambiguous', 400: 'Reporter not recognized', 429: 'Over the 250-citation limit' };
  const more = citeNext === null ? '' : `<div class="panel warn">${citeNotes.map(esc).join(' ')} Checked ${Math.round(citeNext / citeTotal * 100)}% of the text. <button class="small" onclick="citeLookup(${citeNext})">Continue</button></div>`;
  if (!citeRows.length && !S.courtlistener) return `<p class="muted">Case citations need the CourtListener token (Settings). Statutes are checked without it.</p>${statuteTable()}`;
  return `<h2>${citeRows.length} case citation${citeRows.length === 1 ? '' : 's'} found</h2>${more}<table><tr><th>Citation</th><th>Case</th><th>Where it appears</th><th>Lookup</th><th></th></tr>
    ${citeRows.map((r, i) => r.clusters.length ? r.clusters.map((c, j) => `<tr><td>${esc(r.citation)}</td><td>${c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.case_name)}</a>` : esc(c.case_name)}<div class="muted" style="font-size:11px">${esc(c.date_filed)} · ${esc(c.citations.join(', '))}</div></td>
      <td class="muted" style="font-size:12px">${esc(r.context)}</td><td>${esc(label[r.status] || r.status)}</td><td><button class="small" onclick="analyzeCite(${i},${j})">Check treatment</button></td></tr>`).join('')
      : `<tr><td>${esc(r.citation)}</td><td class="muted">${esc(r.error)}</td><td class="muted" style="font-size:12px">${esc(r.context)}</td><td>${esc(label[r.status] || r.status)}</td><td></td></tr>`).join('')}</table>
    <p class="muted">Law reviews, id. and supra citations are not looked up.</p>${statuteTable()}`;
}
function statuteTable() {
  if (!citeStatutes.length) return '';
  return `<h2>${citeStatutes.length} United States Code section${citeStatutes.length === 1 ? '' : 's'}</h2>
    <p class="muted">Found in the text by DRMA; CourtListener does not look up statutes. Open the official text, check that the section is current and read its notes for amendments, repeal or transfer, then save the record. For a non-positive law title the Statutes at Large prevail where the wording differs (1 U.S.C. §204).</p>
    <table><tr><th>Section</th><th>Cited as</th><th>Title</th><th class="n">Times</th><th>Where it first appears</th><th></th></tr>
    ${citeStatutes.map((x, i) => `<tr><td><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.citation)}</a></td><td>${esc(x.subsections.map(s => x.citation + s).join(', ') || x.as_written)}</td>
      <td>${x.positive ? '<span class="pill paid">positive law</span>' : '<span class="pill partial">non-positive</span>'}</td><td class="n">${x.count}</td><td class="muted" style="font-size:12px">${esc(x.context)}</td>
      <td><button class="small" onclick="statuteRecord(${i})">Record</button></td></tr>`).join('')}</table>`;
}
function statuteRecord(i) {
  const x = citeStatutes[i];
  modal(`<h1>Citator record: ${esc(x.citation)}</h1><p><a href="${esc(x.url)}" target="_blank" rel="noopener">Open the official text</a> · Title ${x.title} is ${x.positive ? 'a positive law title (legal evidence of the law)' : 'not a positive law title (prima facie evidence; the Statutes at Large prevail)'}.</p>
    <form id="srf"><div class="row"><label>Cited for (the proposition)<input name="proposition"></label><label>Cited in<input name="cited_in" value="${esc(citeNote)}"></label></div>
    <label>Currency and history (from the section's notes)<textarea name="history" placeholder="e.g. Current through Pub. L. ...; amended ...; or repealed by ..."></textarea></label>
    ${x.positive ? '' : '<label>Enacting Act and Statutes at Large citation<input name="stat" placeholder="e.g. Act of June 5, 1933, ch. 48, 48 Stat. 112"></label>'}
    <div class="row"><label>Conclusion<select name="conclusion"><option>pending review</option><option>in force</option><option>in force as amended</option><option>repealed, transferred or renumbered</option></select></label><label>Confirmed by<input name="confirmed_by"></label></div>
    <label>Reason<textarea name="reason"></textarea></label>
    <div class="actions"><button class="primary">Save record to the vault</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#srf').onsubmit = async e => { e.preventDefault(); const r = await act(() => post('/api/citator/statute-record', { ...form($('#srf')), statute: x })); toast(`Saved: ${r.path}`); closeModal(); render(); };
}
let lastAnalysis = null;
async function analyzeCite(i, j) {
  const r = citeRows[i], c = r.clusters[j];
  $('#ctan').innerHTML = `<div class="panel"><p class="muted">Reading the opinions that cite ${esc(c.case_name)}… this takes a few seconds per opinion.</p></div>`;
  $('#ctan').scrollIntoView({ behavior: 'smooth' });
  let a;
  try { a = await post('/api/citator/analyze', { cluster: c.id, opinions: c.opinions, case_name: c.case_name, citation: r.citation }); } catch (err) { $('#ctan').innerHTML = ''; return toast(err.message, true); }
  lastAnalysis = a;
  $('#ctan').innerHTML = `<div class="panel"><h2 style="margin-top:0">${esc(a.case_name)}, ${esc(a.citation)}</h2>
    <div class="grid"><div class="stat"><div class="label">Opinions citing it</div><div class="value">${a.citingCount}</div></div><div class="stat"><div class="label">With negative words</div><div class="value">${a.candidates}</div></div>
      <div class="stat"><div class="label">Read</div><div class="value">${a.read.length}</div></div><div class="stat"><div class="label">Signal</div><div class="value ${a.signal === 'negative' ? 'bad' : a.signal === 'caution' ? 'warn' : ''}" style="font-size:16px">${esc(SIGNAL_TEXT[a.signal] || a.signal)}</div></div></div>
    ${a.notes.map(n => `<p class="muted">${esc(n)}</p>`).join('')}
    ${a.read.map(o => `<h3 style="margin:16px 0 6px">${o.url ? `<a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(o.case_name || 'Opinion ' + o.opinion)}</a>` : esc(o.case_name || 'Opinion ' + o.opinion)} <span class="muted" style="font-weight:400">${esc(o.date_filed)} ${esc(o.court)}</span> ${pill(o.level)}</h3>
      ${o.passages.length ? o.passages.map(p => `<blockquote style="margin:6px 0;padding:6px 10px;border-left:3px solid ${p.level === 'negative' ? 'var(--bad)' : p.level === 'caution' ? 'var(--warn)' : 'var(--line)'}">${esc(p.text)}${p.word ? `<div class="muted" style="font-size:11px">Signal word: ${esc(p.word)}</div>` : ''}</blockquote>`).join('') : '<p class="muted">The citation could not be located in this opinion\'s text; open it to read.</p>'}`).join('')}
    <form id="crf" style="margin-top:16px"><h2>Save the citator record</h2>
      <div class="row"><label>Cited for (the proposition)<input name="proposition"></label><label>Cited in (note or instrument)<input name="cited_in" value="${esc(citeNote)}"></label></div>
      <label>Subsequent history (from the official reports)<textarea name="history" placeholder="e.g. Overruled by …"></textarea></label>
      <div class="row"><label>Conclusion<select name="conclusion"><option>pending review</option><option>good law</option><option>good law with caution</option><option>not good law</option></select></label><label>Confirmed by<input name="confirmed_by" placeholder="Reviewer name or office"></label></div>
      <label>Reason<textarea name="reason"></textarea></label>
      <div class="actions"><button class="primary">Save record to the vault</button></div></form></div>`;
  $('#crf').onsubmit = async e => { e.preventDefault(); const rec = await act(() => post('/api/citator/record', { ...form($('#crf')), analysis: lastAnalysis }), 'Record saved'); toast(`Saved: ${rec.path}`); render(); };
}
