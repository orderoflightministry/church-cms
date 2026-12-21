// Marks (seals, trademarks) and Tokens. Shares helpers and state (S) with app.js.

const MARK_TABS = [['seals', 'Seals'], ['trademarks', 'Trademarks']];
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
// ---------- tokens ----------
// The Token Index tab is for the owner and trustees only; the server sends no index to anyone else.
views.tokens = async (tab = 'awards', who = '') => {
  if (tab === 'person') return tokensPerson(who);
  const TOKEN_TABS = ['owner', 'trustee'].includes(ME().role) ? [['awards', 'Awards'], ['index', 'Token Index']] : [['awards', 'Awards']];
  if (!TOKEN_TABS.some(([k]) => k === tab)) tab = 'awards';
  const d = await get('/api/tokens');
  const tabs = `<div class="tabs">${TOKEN_TABS.map(([k, l]) => `<a href="#/tokens/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</div>`;
  const head = `<h1>Tokens<span class="grow"></span><button onclick="window.print()">Print</button></h1>${tabs}`;
  if (tab === 'index') return main(`${head}<table><tr><th>Code</th><th>Activity</th><th class="num">Tokens</th><th class="num">Daily limit per person</th><th class="num">Awards</th><th class="num">Total</th></tr>
    ${d.byCode.map(c => `<tr><td>${esc(c.code)}</td><td>${esc(c.activity)}</td><td class="num">${c.tokens}</td><td class="num">${c.limit || ''}</td><td class="num">${c.count}</td><td class="num">${c.total}</td></tr>`).join('')}</table>
    <h2>Steps on the Compliance Item</h2>
    <table><tr><th>Step</th><th>Frequency</th><th>Code</th></tr>${d.steps.map(x => `<tr><td>${esc(x.step)}</td><td>${esc(x.frequency)}</td><td>${esc(x.code)}</td></tr>`).join('')}</table>`);
  // Someone who is not the owner or a trustee sees only their own tokens, so their page opens straight away.
  if (!['owner', 'trustee'].includes(ME().role)) return tokensPerson(d.people[0]?.who || '', d);
  main(`${head}<div class="cards">${d.people.map(p => `<div class="card click" onclick='location.hash="#/tokens/person/"+encodeURIComponent(${JSON.stringify(p.who)})'><div class="muted">${esc(p.who)}</div><div style="font-size:24px;font-weight:600">${p.total} DRMA</div><div class="muted">${p.count} awards</div></div>`).join('') || '<p class="muted">No tokens awarded yet.</p>'}</div>
    ${d.awards.length ? `<table><tr><th>When</th><th>Who</th><th>Code</th><th>Activity</th><th>Record</th><th class="num">Tokens</th></tr>${d.awards.map(a => `<tr><td>${esc(a.when)}</td><td>${esc(a.who)}</td><td>${esc(a.code)}</td><td>${esc(a.activity)}</td><td>${esc(a.record)}</td><td class="num">${a.tokens}</td></tr>`).join('')}</table>` : '<p class="muted">No awards yet.</p>'}`);
};

// ---------- share ledger ----------
let SH = null;
views.shares = async () => {
  SH = await get(`/api/shares?entity=${encodeURIComponent(WS())}`);
  const rows = SH.entries.filter(mine).slice().reverse();
  main(`<h1>Share Ledger<span class="grow"></span><button onclick="shareEntry('transfer')">Record transfer</button><button class="primary" onclick="shareEntry('issue')">Issue shares or units</button></h1>
    <h2>Holders now</h2>
    ${SH.holdings.length ? `<table><tr><th>Holder</th><th>Class</th><th class="num">Shares or units</th></tr>${SH.holdings.map(h => `<tr><td>${esc(h.holder)}</td><td>${esc(h.class)}</td><td class="num">${h.units}</td></tr>`).join('')}</table>` : '<p class="muted">No shares or units issued.</p>'}
    <h2>Ledger</h2>
    ${rows.length ? `<table><tr><th>Date</th><th>Entry</th><th>To</th><th>From</th><th>Class</th><th class="num">Shares or units</th><th>Certificate no.</th><th class="num">Consideration</th><th></th></tr>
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
    ${rows.length ? `<table><tr><th>Asset</th><th>Placed in service</th><th class="num">Cost</th><th class="num">Useful life (years)</th><th class="num">Yearly depreciation</th><th>Account</th><th>Journal entry</th></tr>
    ${rows.map(x => `<tr><td class="click" onclick='editAsset(${JSON.stringify(x.id)})'>${esc(x.name)}</td><td>${esc(x.in_service)}</td><td class="num">${money(x.cost)}</td><td class="num">${x.life_years}</td><td class="num">${money(x.yearly)}</td><td>${x.account ? esc(acctName(x.account)) : ''}</td><td>${x.journal ? `<a href="#" onclick='event.preventDefault();viewEntry(${JSON.stringify(x.journal)})'>${esc(x.journal)}</a>` : ''}</td></tr>`).join('')}</table>` : '<p class="muted">No assets recorded.</p>'}`);
};
function editAsset(id) {
  const x = id ? FA.find(a => a.id === id) : {};
  modal(`<h1>${id ? esc(x.name) : 'Add asset'}</h1><form id="faf">${mkEntity(x.entity)}
    <div class="row"><label>Asset<input name="name" value="${esc(x.name)}" required></label><label>Serial no.<input name="serial" value="${esc(x.serial)}"></label><label>Location<input name="location" value="${esc(x.location)}"></label></div>
    <div class="row"><label>Cost<input type="number" step="0.01" name="cost" value="${esc(x.cost)}" required></label><label>Placed in service<input type="date" name="in_service" value="${esc(x.in_service)}" required></label><label>Useful life (years)<input type="number" step="any" name="life_years" value="${esc(x.life_years)}" required></label><label>Salvage value<input type="number" step="0.01" name="salvage" value="${esc(x.salvage)}"></label></div>
    <div class="row"><label>Asset account<select name="account">${accountOptions(x.account || '1510', ['asset'])}</select></label>
    <label>Paid from<select name="paid_from">${accountOptions(x.paid_from || (S.accounts.find(a => a.role === 'bank' && a.active !== false) || {}).id || '', ['asset', 'liability'])}</select></label></div>
    <label>Notes<textarea name="notes">${esc(x.notes)}</textarea></label>
    <div class="actions"><button class="primary">Save</button>${id ? '<button type="button" class="danger" id="fadel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#faf').onsubmit = e => { e.preventDefault(); mkSave('/api/fixed-assets', { ...form($('#faf')), originalId: id }, 'Saved'); };
  if ($('#fadel')) $('#fadel').onclick = async () => { if (confirm(`Delete ${x.name}?`)) { await act(() => api('DELETE', `/api/fixed-assets/${encodeURIComponent(id)}`), 'Deleted'); render(); } };
}

// One person's tokens: their total and every award made to them.
async function tokensPerson(who, data) {
  const d = data || await get('/api/tokens');
  const mine = (d.awards || []).filter(a => a.who === who);
  const total = mine.reduce((t, a) => t + a.tokens, 0);
  const back = ['owner', 'trustee'].includes(ME().role) ? '<a href="#/tokens">All people</a>' : '';
  main(`<h1>${esc(who || 'My tokens')}<span class="grow"></span><button onclick="window.print()">Print</button></h1>${back}
    <div class="cards"><div class="card"><div style="font-size:24px;font-weight:600">${total} DRMA</div><div class="muted">${mine.length} awards</div></div></div>
    ${mine.length ? `<table><tr><th>When</th><th>Code</th><th>Activity</th><th>Record</th><th class="num">Tokens</th></tr>${mine.map(a => `<tr><td>${esc(a.when)}</td><td>${esc(a.code)}</td><td>${esc(a.activity)}</td><td>${esc(a.record)}</td><td class="num">${a.tokens}</td></tr>`).join('')}</table>` : '<p class="muted">No awards yet.</p>'}`);
}
