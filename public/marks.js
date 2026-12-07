// Marks (seals, endorsements, banker's acceptances) and Tokens. Shares helpers and state (S) with app.js.

const MARK_TABS = [['seals', 'Seals'], ['endorsements', 'Endorsements'], ['acceptances', "Banker's Acceptances"]];
let MK = null;
const mine = r => (r.entity || 'main') === WS();
const mkUse = x => x ? `${x.date}` : '';

views.marks = async (tab = 'seals') => {
  MK = await get('/api/marks');
  const tabs = `<div class="tabs">${MARK_TABS.map(([k, l]) => `<a href="#/marks/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</div>`;
  if (tab === 'endorsements') {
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
const TOKEN_TABS = [['awards', 'Awards'], ['steps', 'Business Steps'], ['index', 'Token Index']];
const EVERY = { once: 'Once', year: 'Each year', quarter: 'Each quarter', each: 'Each record', auto: 'Earned in the app' };
let STP = null;
views.tokens = async (tab = 'awards') => {
  const d = await get('/api/tokens');
  const tabs = `<div class="tabs">${TOKEN_TABS.map(([k, l]) => `<a href="#/tokens/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</div>`;
  const head = `<h1>Tokens<span class="grow"></span><button onclick="window.print()">Print</button></h1>${tabs}`;
  if (tab === 'index') return main(`${head}<table><tr><th>Code</th><th>Activity</th><th class="num">Tokens</th><th class="num">Daily limit per person</th><th class="num">Awards</th><th class="num">Total</th></tr>
    ${d.byCode.map(c => `<tr><td>${esc(c.code)}</td><td>${esc(c.activity)}</td><td class="num">${c.tokens}</td><td class="num">${c.limit || 'none'}</td><td class="num">${c.count}</td><td class="num">${c.total}</td></tr>`).join('')}</table>`);
  if (tab === 'steps') {
    STP = await get('/api/steps');
    const done = STP.done.filter(mine), count = Object.fromEntries(d.byCode.map(c => [c.code, c.count]));
    const parts = [...new Set(STP.steps.map(x => x.part))];
    return main(`${head}${parts.map(part => `<h2>${esc(part)}</h2>
      <table><tr><th>Step</th><th>Section</th><th>Code</th><th class="num">Tokens</th><th>When</th><th>Recorded</th><th></th></tr>
      ${STP.steps.filter(x => x.part === part).map(x => { const mineDone = done.filter(r => r.code === x.code);
        return `<tr><td>${esc(x.step)}</td><td>${esc(x.section)}</td><td>${esc(x.code)}</td><td class="num">${x.tokens}</td><td>${EVERY[x.every]}</td>
        <td>${x.every === 'auto' ? `${count[x.code] || 0} awards` : mineDone.map(r => `<div>${esc(r.date)} · ${esc(r.proof)} <button class="small" onclick='deleteStep(${JSON.stringify(r.id)})'>Delete</button></div>`).join('') || '—'}</td>
        <td>${x.every === 'auto' || (x.every === 'once' && mineDone.length) ? '' : `<button class="small" onclick='recordStep(${JSON.stringify(x.code)})'>Record step</button>`}</td></tr>`; }).join('')}</table>`).join('')}`);
  }
  main(`${head}<div class="cards">${d.people.map(p => `<div class="card"><div class="muted">${esc(p.who)}</div><div style="font-size:24px;font-weight:600">${p.total} DRMA</div><div class="muted">${p.count} awards</div></div>`).join('') || '<p class="muted">No tokens awarded yet.</p>'}</div>
    ${d.awards.length ? `<table><tr><th>When</th><th>Who</th><th>Code</th><th>Activity</th><th>Record</th><th class="num">Tokens</th></tr>${d.awards.map(a => `<tr><td>${esc(a.when)}</td><td>${esc(a.who)}</td><td>${esc(a.code)}</td><td>${esc(a.activity)}</td><td>${esc(a.record)}</td><td class="num">${a.tokens}</td></tr>`).join('')}</table>` : '<p class="muted">No awards yet.</p>'}`);
};
function recordStep(code) {
  const x = STP.steps.find(s => s.code === code);
  modal(`<h1>${esc(x.step)}</h1><form id="stf">${mkEntity()}<input type="hidden" name="code" value="${esc(code)}">
    <div class="row"><label>Date<input type="date" name="date" value="${S.today}" required></label><label>By<input name="by"></label></div>
    <label>Proof<input name="proof" required placeholder="Document in the kit, or filing or reference number"></label>
    <label>Notes<textarea name="notes"></textarea></label>
    <div class="actions"><button class="primary">Save</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#stf').onsubmit = e => { e.preventDefault(); mkSave('/api/steps', form($('#stf')), 'Recorded'); };
}
async function deleteStep(id) { if (confirm(`Delete ${id}? Its tokens are withdrawn.`)) { await act(() => api('DELETE', `/api/steps/${encodeURIComponent(id)}`), 'Deleted'); render(); } }
