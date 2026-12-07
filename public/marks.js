// Marks (seals, endorsements, banker's acceptances) and Tokens. Shares helpers and state (S) with app.js.

const MARK_TABS = [['seals', 'Seals'], ['endorsements', 'Endorsements'], ['acceptances', "Banker's Acceptances"], ['trademarks', 'Trademarks']];
let MK = null;
const mine = r => (r.entity || 'main') === WS();
const mkUse = x => x ? `${x.date}` : '';

views.marks = async (tab = 'seals') => {
  MK = await get('/api/marks');
  const tabs = `<div class="tabs">${MARK_TABS.map(([k, l]) => `<a href="#/marks/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</div>`;
  if (tab === 'trademarks') {
    const rows = MK.trademarks.filter(mine);
    main(`<h1>Marks<span class="grow"></span><button class="primary" onclick="editTrademark()">Add trademark</button></h1>${tabs}
      ${rows.length ? `<table><tr><th>Mark</th><th>Classes</th><th>Status</th><th>Serial no.</th><th>Filed</th><th>Registration no.</th><th>Registered</th><th>Renewal due</th></tr>
      ${rows.map(x => `<tr><td class="click" onclick='editTrademark(${JSON.stringify(x.id)})'>${esc(x.mark)}</td><td>${esc(x.classes)}</td><td>${pill(x.status)}</td><td>${esc(x.serial_no)}</td><td>${esc(x.filed)}</td><td>${esc(x.registration_no)}</td><td>${esc(x.registered)}</td><td>${esc(x.renewal_due)}</td></tr>`).join('')}</table>` : '<p class="muted">No trademarks recorded.</p>'}`);
  } else if (tab === 'endorsements') {
    const rows = MK.endorsements.filter(mine), kind = k => (MK.kinds.find(x => x[0] === k) || [, k])[1];
    main(`<h1>Marks<span class="grow"></span><button class="primary" onclick="newEndorsement()">Record endorsement</button></h1>${tabs}
      ${rows.length ? `<table><tr><th>Date</th><th>Kind</th><th>Instrument</th><th>Endorsee</th><th class="num">Amount</th><th>Endorsed by</th><th>Journal</th><th></th></tr>
      ${rows.map(x => `<tr><td>${esc(x.date)}</td><td>${esc(kind(x.kind))}</td><td>${esc(x.instrument)}</td><td>${esc(x.endorsee || x.account)}</td><td class="num">${x.amount ? money(x.amount) : ''}</td><td>${esc(x.endorsed_by)}${x.authorization ? `<div class="muted" style="font-size:12px">${esc(x.authorization)}</div>` : ''}</td><td>${esc(x.journal)}</td>
        <td>${x.status === 'void' ? pill('void') : `<button class="small" onclick='voidEndorsement(${JSON.stringify(x.id)})'>Void</button>`}</td></tr>`).join('')}</table>` : '<p class="muted">No endorsements recorded.</p>'}`);
  } else if (tab === 'acceptances') {
    const rows = MK.acceptances.filter(mine);
    main(`<h1>Marks<span class="grow"></span><button class="primary" onclick="newAcceptance()">Record acceptance acquired</button></h1>${tabs}
      ${rows.length ? `<table><tr><th>Accepting bank</th><th class="num">Face amount</th><th class="num">Price paid</th><th>Acquired</th><th>Maturity</th><th>Status</th><th></th></tr>
      ${rows.map(x => `<tr><td>${esc(x.bank)}</td><td class="num">${money(x.face)}</td><td class="num">${money(x.price)}</td><td>${esc(x.acquired)}</td><td>${esc(x.maturity)}</td><td>${pill(x.status)}${x.paid_date ? ` ${esc(x.paid_date)}` : ''}</td>
        <td>${x.status === 'held' ? `<button class="small" onclick='payAcceptance(${JSON.stringify(x.id)})'>Record paid at maturity</button> ` : ''}${x.status !== 'void' ? `<button class="small" onclick='voidAcceptance(${JSON.stringify(x.id)})'>Void</button>` : ''}</td></tr>`).join('')}</table>` : "<p class=\"muted\">No banker's acceptances recorded.</p>"}`);
  } else {
    const rows = MK.seals.filter(mine);
    main(`<h1>Marks<span class="grow"></span><button class="primary" onclick="editSeal()">Add seal</button></h1>${tabs}
      ${rows.length ? `<table><tr><th>Seal</th><th>Custodian</th><th>Matrix commissioned</th><th>Uses</th><th>Last used</th><th>Status</th><th></th></tr>
      ${rows.map(x => `<tr><td class="click" onclick='editSeal(${JSON.stringify(x.id)})'>${esc(x.name)}</td><td>${esc(x.custodian)}</td><td>${esc(x.matrix_date)}</td><td>${x.uses.length}</td><td>${esc(mkUse(x.uses[x.uses.length - 1]))}</td>
        <td>${pill(x.status)}${x.retired_date ? ` ${esc(x.retired_date)}` : ''}</td>
        <td>${x.status === 'active' ? `<button class="small" onclick='useSeal(${JSON.stringify(x.id)})'>Record use</button> <button class="small" onclick='retireSeal(${JSON.stringify(x.id)})'>Retire</button>` : ''}</td></tr>`).join('')}</table>` : '<p class="muted">No seals recorded.</p>'}`);
  }
};

const mkEntity = sel => hasEntities() ? `<input type="hidden" name="entity" value="${esc(sel || WS())}">` : '';
async function mkSave(url, body, ok) { await act(() => post(url, body), ok); render(); }

function editSeal(id) {
  const x = id ? MK.seals.find(s => s.id === id) : {};
  modal(`<h1>${id ? esc(x.name) : 'Add seal'}</h1><form id="sf">${mkEntity(x.entity)}
    <label>Name<input name="name" value="${esc(x.name)}" required></label>
    <div class="row"><label>Custodian<input name="custodian" value="${esc(x.custodian)}" required></label><label>Matrix commissioned<input type="date" name="matrix_date" value="${esc(x.matrix_date)}"></label></div>
    <label>Notes<textarea name="notes">${esc(x.notes)}</textarea></label>
    ${id && x.uses.length ? `<table class="keep-table"><tr><th>Date</th><th>Instrument sealed</th><th>Affixed by</th><th>Authorized by</th></tr>${x.uses.map(u => `<tr><td>${esc(u.date)}</td><td>${esc(u.instrument)}</td><td>${esc(u.affixed_by)}</td><td>${esc(u.authorized_by)}</td></tr>`).join('')}</table>` : ''}
    <div class="actions"><button class="primary">Save</button>${id && !x.uses.length ? '<button type="button" class="danger" id="sdel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#sf').onsubmit = e => { e.preventDefault(); mkSave('/api/marks/seals', { ...form($('#sf')), originalId: id }, 'Saved'); };
  if ($('#sdel')) $('#sdel').onclick = async () => { if (confirm(`Delete ${x.name}?`)) { await act(() => api('DELETE', `/api/marks/seals/${encodeURIComponent(id)}`), 'Deleted'); render(); } };
}
function useSeal(id) {
  const x = MK.seals.find(s => s.id === id);
  modal(`<h1>Record use of ${esc(x.name)}</h1><form id="uf">
    <div class="row"><label>Date<input type="date" name="date" value="${S.today}" required></label><label>Instrument sealed<input name="instrument" required></label></div>
    <div class="row"><label>Affixed by<input name="affixed_by" value="${esc(x.custodian)}" required></label><label>Authorized by<input name="authorized_by"></label></div>
    <div class="actions"><button class="primary">Save</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#uf').onsubmit = e => { e.preventDefault(); mkSave(`/api/marks/seals/${encodeURIComponent(id)}/use`, form($('#uf')), 'Saved'); };
}
function retireSeal(id) {
  const x = MK.seals.find(s => s.id === id);
  modal(`<h1>Retire ${esc(x.name)}</h1><form id="rf">
    <div class="row"><label>Date of retirement<input type="date" name="date" value="${S.today}" required></label><label>Reason<input name="reason" placeholder="lost, compromised"></label></div>
    <div class="actions"><button class="primary">Retire</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#rf').onsubmit = e => { e.preventDefault(); mkSave(`/api/marks/seals/${encodeURIComponent(id)}/retire`, form($('#rf')), 'Retired'); };
}

function editTrademark(id) {
  const x = id ? MK.trademarks.find(t => t.id === id) : { status: 'in use' };
  modal(`<h1>${id ? esc(x.mark) : 'Add trademark'}</h1><form id="tmf">${mkEntity(x.entity)}
    <div class="row"><label>Mark<input name="mark" value="${esc(x.mark)}" required></label><label>Status${sel('status', ['in use', 'applied', 'registered', 'abandoned', 'cancelled'].map(s => [s, s]), x.status)}</label><label>Classes<input name="classes" value="${esc(x.classes)}"></label></div>
    <label>Goods and services<input name="goods" value="${esc(x.goods)}"></label>
    <div class="row"><label>Serial no.<input name="serial_no" value="${esc(x.serial_no)}"></label><label>Filed<input type="date" name="filed" value="${esc(x.filed)}"></label><label>Registration no.<input name="registration_no" value="${esc(x.registration_no)}"></label><label>Registered<input type="date" name="registered" value="${esc(x.registered)}"></label><label>Renewal due<input type="date" name="renewal_due" value="${esc(x.renewal_due)}"></label></div>
    <label>Notes<textarea name="notes">${esc(x.notes)}</textarea></label>
    <div class="actions"><button class="primary">Save</button>${id ? '<button type="button" class="danger" id="tmdel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#tmf').onsubmit = e => { e.preventDefault(); mkSave('/api/marks/trademarks', { ...form($('#tmf')), originalId: id }, 'Saved'); };
  if ($('#tmdel')) $('#tmdel').onclick = async () => { if (confirm(`Delete ${x.mark}?`)) { await act(() => api('DELETE', `/api/marks/trademarks/${encodeURIComponent(id)}`), 'Deleted'); render(); } };
}
function newEndorsement() {
  modal(`<h1>Record endorsement</h1><form id="ef">${mkEntity()}
    <label>Kind<select name="kind">${MK.kinds.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></label>
    <div class="row"><label>Date<input type="date" name="date" value="${S.today}" required></label><label data-k="instrument">Instrument<input name="instrument" placeholder="Check no. 1042"></label><label data-k="amount">Amount<input type="number" step="0.01" name="amount"></label></div>
    <div class="row"><label data-k="account">Deposited to<input name="account"></label><label data-k="endorsee"><span id="eel">Pay to the order of</span><input name="endorsee"></label></div>
    <div class="row"><label><span id="ebl">Endorsed by</span><input name="endorsed_by" required></label><label data-k="authorization"><span id="eal">Authorization</span><input name="authorization"></label></div>
    <div class="row" data-k="post"><label>Account the instrument was held in<select name="held_account"><option value="">—</option>${accountOptions('')}</select></label><label>Account the instrument settles<select name="settle_account"><option value="">—</option>${accountOptions('')}</select></label></div>
    <label>Notes<textarea name="notes"></textarea></label>
    <div class="actions"><button class="primary">Save</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  const f = $('#ef'), show = () => {
    const k = f.elements.kind.value, auth = k === 'authorization';
    const on = { instrument: !auth, amount: !auth, account: k === 'deposit', endorsee: k !== 'deposit' && k !== 'blank', authorization: k === 'without recourse' || k === 'authorization' || k === 'order' || k === 'blank', post: ['order', 'blank', 'without recourse'].includes(k) };
    f.querySelectorAll('[data-k]').forEach(el => el.style.display = on[el.dataset.k] ? '' : 'none');
    $('#eel').textContent = auth ? 'Officer authorized' : 'Pay to the order of';
    $('#ebl').textContent = auth ? 'Signed by (Treasurer)' : 'Endorsed by';
    $('#eal').textContent = k === 'without recourse' ? "OVERSEER's authorization" : auth ? 'Scope of the authorization' : 'Authorization';
  };
  f.elements.kind.onchange = show; show();
  f.onsubmit = e => { e.preventDefault(); mkSave('/api/marks/endorsements', form(f), 'Saved'); };
}
async function voidEndorsement(id) { if (confirm(`Void ${id}?`)) await mkSave(`/api/marks/endorsements/${encodeURIComponent(id)}/void`, {}, 'Voided'); }

function newAcceptance() {
  modal(`<h1>Record banker's acceptance acquired</h1><form id="af">${mkEntity()}
    <div class="row"><label>Accepting bank<input name="bank" required></label><label>Face amount<input type="number" step="0.01" name="face" required></label><label>Price paid<input type="number" step="0.01" name="price" required></label></div>
    <div class="row"><label>Date acquired<input type="date" name="acquired" value="${S.today}" required></label><label>Maturity date<input type="date" name="maturity" required></label></div>
    <div class="row"><label>Banker's acceptances account<select name="account" required><option value="">Choose…</option>${accountOptions('', ['asset'])}</select></label>
      <label>Paid from<select name="paid_from" required>${banksFor().map(a => `<option value="${esc(a.id)}">${esc(a.code)} ${esc(a.name)}</option>`).join('')}</select></label></div>
    <label>Notes<textarea name="notes"></textarea></label>
    <div class="actions"><button class="primary">Save and post to books</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#af').onsubmit = e => { e.preventDefault(); mkSave('/api/marks/acceptances', form($('#af')), 'Posted'); };
}
function payAcceptance(id) {
  const x = MK.acceptances.find(a => a.id === id);
  modal(`<h1>Record ${esc(x.bank)} paid at maturity</h1><form id="pf">
    <div class="row"><label>Date paid<input type="date" name="date" value="${esc(x.maturity)}" required></label>
      <label>Deposited to<select name="deposit_to">${banksFor(x.entity).map(a => `<option value="${esc(a.id)}">${esc(a.code)} ${esc(a.name)}</option>`).join('')}</select></label></div>
    <div class="row"><label>Face amount<input value="${money(x.face)}" disabled></label><label>Price paid<input value="${money(x.price)}" disabled></label><label>Interest earned<input value="${money(x.face - x.price)}" disabled></label></div>
    ${x.face > x.price ? `<label>Interest income account<select name="interest_account" required><option value="">Choose…</option>${accountOptions('', ['revenue'])}</select></label>` : ''}
    <div class="actions"><button class="primary">Save and post to books</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#pf').onsubmit = e => { e.preventDefault(); mkSave(`/api/marks/acceptances/${encodeURIComponent(id)}/pay`, form($('#pf')), 'Posted'); };
}
async function voidAcceptance(id) { if (confirm(`Void ${id} and its journal entries?`)) await mkSave(`/api/marks/acceptances/${encodeURIComponent(id)}/void`, {}, 'Voided'); }

// ---------- tokens ----------
const TOKEN_TABS = [['awards', 'Awards'], ['index', 'Token Index']];
views.tokens = async (tab = 'awards') => {
  const d = await get('/api/tokens');
  const tabs = `<div class="tabs">${TOKEN_TABS.map(([k, l]) => `<a href="#/tokens/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</div>`;
  const head = `<h1>Tokens<span class="grow"></span><button onclick="window.print()">Print</button></h1>${tabs}`;
  if (tab === 'index') return main(`${head}<table><tr><th>Code</th><th>Activity</th><th class="num">Tokens</th><th class="num">Daily limit per person</th><th class="num">Awards</th><th class="num">Total</th></tr>
    ${d.byCode.map(c => `<tr><td>${esc(c.code)}</td><td>${esc(c.activity)}</td><td class="num">${c.tokens}</td><td class="num">${c.limit || ''}</td><td class="num">${c.count}</td><td class="num">${c.total}</td></tr>`).join('')}</table>
    <h2>Steps on the Compliance Item</h2>
    <table><tr><th>Step</th><th>Frequency</th><th>Code</th></tr>${d.steps.map(x => `<tr><td>${esc(x.step)}</td><td>${esc(x.frequency)}</td><td>${esc(x.code)}</td></tr>`).join('')}</table>`);
  main(`${head}<div class="cards">${d.people.map(p => `<div class="card"><div class="muted">${esc(p.who)}</div><div style="font-size:24px;font-weight:600">${p.total} DRMA</div><div class="muted">${p.count} awards</div></div>`).join('') || '<p class="muted">No tokens awarded yet.</p>'}</div>
    ${d.awards.length ? `<table><tr><th>When</th><th>Who</th><th>Code</th><th>Activity</th><th>Record</th><th class="num">Tokens</th></tr>${d.awards.map(a => `<tr><td>${esc(a.when)}</td><td>${esc(a.who)}</td><td>${esc(a.code)}</td><td>${esc(a.activity)}</td><td>${esc(a.record)}</td><td class="num">${a.tokens}</td></tr>`).join('')}</table>` : '<p class="muted">No awards yet.</p>'}`);
};

// ---------- share ledger ----------
let SH = null;
views.shares = async () => {
  SH = await get(`/api/shares?entity=${encodeURIComponent(WS())}`);
  const rows = SH.entries.filter(mine).slice().reverse();
  main(`<h1>Share Ledger<span class="grow"></span><button onclick="shareEntry('transfer')">Record transfer</button><button class="primary" onclick="shareEntry('issue')">Issue shares or units</button></h1>
    <h2>Holders</h2>
    ${SH.holdings.length ? `<table><tr><th>Holder</th><th>Class</th><th class="num">Shares or units</th></tr>${SH.holdings.map(h => `<tr><td>${esc(h.holder)}</td><td>${esc(h.class)}</td><td class="num">${h.units}</td></tr>`).join('')}</table>` : '<p class="muted">No shares or units issued.</p>'}
    <h2>Ledger</h2>
    ${rows.length ? `<table><tr><th>Date</th><th>Entry</th><th>Holder</th><th>From</th><th>Class</th><th class="num">Shares or units</th><th>Certificate no.</th><th class="num">Consideration</th><th></th></tr>
    ${rows.map(x => `<tr><td>${esc(x.date)}</td><td>${x.kind === 'issue' ? 'Issue' : 'Transfer'}</td><td>${esc(x.holder)}</td><td>${esc(x.from)}</td><td>${esc(x.class)}</td><td class="num">${x.units}</td><td>${esc(x.certificate)}</td><td class="num">${x.consideration ? money(x.consideration) : ''}</td>
      <td><button class="small" onclick='deleteShare(${JSON.stringify(x.id)})'>Delete</button></td></tr>`).join('')}</table>` : ''}`);
};
function shareEntry(kind) {
  const holders = [...new Set(SH.holdings.map(h => h.holder))];
  modal(`<h1>${kind === 'issue' ? 'Issue shares or units' : 'Record transfer'}</h1><form id="shf">${mkEntity()}
    <div class="row"><label>Date<input type="date" name="date" value="${S.today}" required></label><label>Class<input name="class" value="Common" list="shcls"><datalist id="shcls">${['Common', 'Preferred', 'Membership units'].map(c => `<option>${c}</option>`).join('')}</datalist></label><label>Shares or units<input type="number" step="any" name="units" required></label></div>
    <div class="row">${kind === 'transfer' ? `<label>From<select name="from">${holders.map(h => `<option>${esc(h)}</option>`).join('')}</select></label>` : ''}<label>${kind === 'issue' ? 'Holder' : 'To'}<input name="holder" required></label><label>Certificate no.<input name="certificate"></label><label>Consideration<input type="number" step="0.01" name="consideration"></label></div>
    <label>Notes<textarea name="notes"></textarea></label>
    <div class="actions"><button class="primary">Save</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#shf').onsubmit = e => { e.preventDefault(); mkSave(`/api/shares/${kind}`, form($('#shf')), 'Saved'); };
}
async function deleteShare(id) { if (confirm(`Delete ${id}?`)) { await act(() => api('DELETE', `/api/shares/${encodeURIComponent(id)}`), 'Deleted'); render(); } }

// ---------- fixed asset register ----------
let FA = null;
views.assets = async () => {
  FA = await get('/api/fixed-assets');
  const rows = FA.filter(mine);
  main(`<h1>Fixed Assets<span class="grow"></span><button class="primary" onclick="editAsset()">Add asset</button></h1>
    ${rows.length ? `<table><tr><th>Asset</th><th>Placed in service</th><th class="num">Cost</th><th class="num">Useful life (years)</th><th class="num">Yearly depreciation</th><th>Account</th></tr>
    ${rows.map(x => `<tr><td class="click" onclick='editAsset(${JSON.stringify(x.id)})'>${esc(x.name)}</td><td>${esc(x.in_service)}</td><td class="num">${money(x.cost)}</td><td class="num">${x.life_years}</td><td class="num">${money(x.yearly)}</td><td>${x.account ? esc(acctName(x.account)) : ''}</td></tr>`).join('')}</table>` : '<p class="muted">No assets recorded.</p>'}`);
};
function editAsset(id) {
  const x = id ? FA.find(a => a.id === id) : {};
  modal(`<h1>${id ? esc(x.name) : 'Add asset'}</h1><form id="faf">${mkEntity(x.entity)}
    <div class="row"><label>Asset<input name="name" value="${esc(x.name)}" required></label><label>Serial no.<input name="serial" value="${esc(x.serial)}"></label><label>Location<input name="location" value="${esc(x.location)}"></label></div>
    <div class="row"><label>Cost<input type="number" step="0.01" name="cost" value="${esc(x.cost)}" required></label><label>Placed in service<input type="date" name="in_service" value="${esc(x.in_service)}" required></label><label>Useful life (years)<input type="number" step="any" name="life_years" value="${esc(x.life_years)}" required></label><label>Salvage value<input type="number" step="0.01" name="salvage" value="${esc(x.salvage)}"></label></div>
    <label>Asset account<select name="account"><option value="">—</option>${accountOptions(x.account || '', ['asset'])}</select></label>
    <label>Notes<textarea name="notes">${esc(x.notes)}</textarea></label>
    <div class="actions"><button class="primary">Save</button>${id ? '<button type="button" class="danger" id="fadel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#faf').onsubmit = e => { e.preventDefault(); mkSave('/api/fixed-assets', { ...form($('#faf')), originalId: id }, 'Saved'); };
  if ($('#fadel')) $('#fadel').onclick = async () => { if (confirm(`Delete ${x.name}?`)) { await act(() => api('DELETE', `/api/fixed-assets/${encodeURIComponent(id)}`), 'Deleted'); render(); } };
}
