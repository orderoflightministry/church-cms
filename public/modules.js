// Church operations screens: people, giving, ministries and projects, officers,
// sub-corporations and inventory. Shares helpers and state (S) with app.js.

const PERSON_KINDS = ['member', 'attender', 'visitor', 'donor', 'customer', 'vendor', 'organization', 'other'];
const chipList = key => S.settings[key] || [];
const tabs = (id, items, cur) => `<div class="tabs no-print" id="${id}">${items.map(([k, l]) => `<a href="javascript:void 0" data-k="${esc(k)}" class="${k === cur ? 'on' : ''}">${esc(l)}</a>`).join('')}</div>`;
const onTabs = (id, fn) => { $('#' + id).onclick = e => { const k = e.target.dataset.k; if (k === undefined) return; $$(`#${id} a`).forEach(a => a.classList.toggle('on', a === e.target)); fn(k); }; };
const bar = pct => `<div style="background:var(--line);border-radius:4px;height:8px;min-width:80px"><div style="width:${Math.min(100, pct || 0)}%;height:8px;border-radius:4px;background:${pct > 100 ? 'var(--bad)' : 'var(--accent)'}"></div></div>`;
const personOptions = (sel, blank = 'Choose…') => `<option value="">${blank}</option>` + S.contacts.map(c => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}${c.envelope ? ' #' + esc(c.envelope) : ''}</option>`).join('');

// ---------- people ----------
views.people = async () => {
  main(`<h1>People<span class="grow"></span><button onclick="window.print()">Print directory</button><a class="btn" href="/export/id-cards.zip" title="A spreadsheet of members with their photos and Member ID QR codes, for IDCreator or another badge maker">ID cards</a><button class="primary" onclick="editPerson()">Add person or organization</button></h1>
    <div class="panel row no-print">
      <label>Search<input id="pq" placeholder="Name, Member ID, email, phone, household…"></label>
      <label>Type<select id="pk"><option value="">All types</option>${PERSON_KINDS.map(k => `<option>${k}</option>`).join('')}</select></label>
      <label>Membership<select id="ps"><option value="">Any status</option>${chipList('membership_statuses').map(x => `<option>${esc(x)}</option>`).join('')}</select></label>
      <label>Serves in<select id="pp">${programOptions('', 'Any ministry')}</select></label>
      <label class="fit" style="display:flex;gap:6px;align-items:center;margin-top:18px"><input type="checkbox" id="ph" style="width:auto"> Group by household</label></div>
    <div id="plist"></div>`);
  const draw = () => {
    const q = $('#pq').value.toLowerCase(), k = $('#pk').value, st = $('#ps').value, pr = $('#pp').value;
    const rows = S.contacts.filter(c => (!k || c.kind === k) && (!st || c.membership_status === st) && (!pr || (c.programs || []).includes(pr))
      && (!q || [c.name, c.member_id, c.email, c.phone, c.mobile, c.household, c.envelope, c.roles].join(' ').toLowerCase().includes(q)));
    const row = c => `<tr class="click" onclick="location.hash='#/person/${encodeURIComponent(c.id)}'"><td class="who">${avatar(c.photo, c.name, 32)}${esc(c.name)}</td><td>${esc(c.member_id)}</td><td>${esc(c.kind)}</td><td>${esc(c.membership_status)}</td><td>${esc(c.household)}</td>
      <td>${mailLink(c.email)}</td><td>${telLink(c.phone || c.mobile)}</td><td class="muted">${(c.programs || []).map(programName).map(esc).join(', ')}</td></tr>`;
    const head = '<tr><th>Name</th><th>Member ID</th><th>Type</th><th>Membership</th><th>Household</th><th>Email</th><th>Phone</th><th>Serves in</th></tr>';
    if (!rows.length) return $('#plist').innerHTML = '<p class="muted">No one matches.</p>';
    if ($('#ph').checked) {
      const groups = {};
      for (const c of rows) (groups[c.household || c.name] ||= []).push(c);
      $('#plist').innerHTML = Object.keys(groups).sort().map(h => `<h2>${esc(h)} household</h2><table>${head}${groups[h].map(row).join('')}</table>`).join('');
    } else $('#plist').innerHTML = `<p class="muted">${rows.length} ${rows.length === 1 ? 'person' : 'people'}</p><table>${head}${rows.map(row).join('')}</table>`;
  };
  ['#pq', '#pk', '#ps', '#pp', '#ph'].forEach(s => $(s).addEventListener('input', draw)); draw();
};
views.contacts = views.people;

function editPerson(id) {
  const c = S.contacts.find(x => x.id === id) || { kind: 'member', programs: [] };
  const f = (k, l, t = 'text') => `<label>${l}<input type="${t}" name="${k}" value="${esc(c[k])}"></label>`;
  modal(`<h1>${id ? esc(c.name) : 'Add person or organization'}</h1><form id="pf">
    ${imageField('photo', c.photo, 'Headshot')}
    <div class="row">${f('name', 'Full name')}${f('member_id', 'Member ID')}<label>Type<select name="kind">${PERSON_KINDS.map(k => `<option ${k === c.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      <label>Membership<select name="membership_status"><option value="">—</option>${chipList('membership_statuses').map(x => `<option ${x === c.membership_status ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label></div>
    <div class="row">${f('household', 'Household')}${f('envelope', 'Giving envelope no.')}</div>
    <div class="row">${f('email', 'Email', 'email')}${f('phone', 'Phone')}${f('mobile', 'Mobile')}</div>
    <p class="muted" style="margin-top:-6px">Leave Member ID blank to assign the next number automatically. Vendors, customers and organizations don't get one.</p>
    <label>Address<textarea name="address">${esc(c.address)}</textarea></label>
    <div class="row">${f('member_since', 'Member since', 'date')}${f('baptism_date', 'Baptism date', 'date')}${f('birthday', 'Birthday', 'date')}${f('anniversary', 'Wedding anniversary', 'date')}</div>
    <div class="row"><label class="fit"><span>No text messages</span><input type="checkbox" name="no_texts" ${c.no_texts ? 'checked' : ''}></label><label class="fit"><span>No emails</span><input type="checkbox" name="no_email" ${c.no_email ? 'checked' : ''}></label></div>
    ${f('roles', 'Roles and gifts (usher, choir, cook…)')}
    <label>Serves in</label><div class="chips">${S.programs.map(p => `<label style="display:inline-flex;gap:4px;align-items:center;margin:0 12px 6px 0;color:var(--text)"><input type="checkbox" name="programs" value="${esc(p.id)}" style="width:auto" ${(c.programs || []).includes(p.id) ? 'checked' : ''}>${esc(p.name)}</label>`).join('')}</div>
    <label>Notes<textarea name="notes">${esc(c.notes)}</textarea></label>
    <div class="actions"><button class="primary">Save</button>${id ? '<button type="button" class="danger" id="pdel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  bindImageFields($('#pf'), () => $('#pf [name=name]').value);
  $('#pf').onsubmit = async e => {
    e.preventDefault();
    const v = form($('#pf')); v.programs = $$('#pf [name=programs]:checked').map(i => i.value); v.no_texts = !!v.no_texts; v.no_email = !!v.no_email;
    S = await act(() => post('/api/contacts', { ...v, originalId: id }), 'Saved'); render();
  };
  if (id) $('#pdel').onclick = async () => { if (confirm(`Delete ${c.name}?`)) { S = await act(() => api('DELETE', `/api/contacts/${encodeURIComponent(id)}`), 'Deleted'); location.hash = '#/people'; } };
}

views.person = async id => {
  const c = S.contacts.find(x => x.id === id);
  if (!c) return main('<p class="bad">Person not found.</p>');
  const [gifts, pledges, officers, invoices, bills] = await Promise.all([get(`/api/gifts?donor=${encodeURIComponent(id)}`), get('/api/pledges'), get('/api/officers'), get('/api/invoices'), get('/api/bills')]);
  const years = [...new Set(gifts.map(g => g.date.slice(0, 4)))].sort().reverse();
  const docs = [...invoices.map(d => ({ ...d, kind: 'invoice' })), ...bills.map(d => ({ ...d, kind: 'bill' }))].filter(d => d.contact === id);
  const line = (l, v) => v ? `<div><span class="muted">${l}:</span> ${v}</div>` : '';
  main(`<h1><a href="#/people">People</a> / ${esc(c.name)}<span class="grow"></span><button onclick="editPerson('${esc(id)}')">Edit</button></h1>
    <div class="grid"><div class="panel"><div class="profile">${avatar(c.photo, c.name, 96)}<div><div class="profile-name">${esc(c.name)}</div>${c.member_id ? `<div class="muted">Member ID ${esc(c.member_id)}</div>` : ''}</div></div>
      ${line('Type', esc(c.kind))}${line('Membership', esc(c.membership_status))}${line('Household', esc(c.household))}${line('Envelope', esc(c.envelope))}
      ${line('Email', mailLink(c.email))}${line('Phone', telLink(c.phone))}${line('Mobile', telLink(c.mobile))}${line('Address', esc(c.address).replace(/\n/g, '<br>'))}
      ${line('Member since', esc(c.member_since))}${line('Baptized', esc(c.baptism_date))}${line('Birthday', esc(c.birthday))}${line('Anniversary', esc(c.anniversary))}${c.no_texts || c.no_email ? line('Messages', [c.no_texts && 'no texts', c.no_email && 'no emails'].filter(Boolean).join(', ')) : ''}${line('Roles', esc(c.roles))}
      ${line('Serves in', (c.programs || []).map(p => `<a href="#/program/${encodeURIComponent(p)}">${esc(programName(p))}</a>`).join(', '))}
      ${c.notes ? `<p style="white-space:pre-wrap">${esc(c.notes)}</p>` : ''}</div>
    <div class="panel"><div class="stat"><div class="label">Lifetime giving</div><div class="value">${money(gifts.reduce((t, g) => t + g.amount, 0))}</div></div>
      ${years.map(y => `<div class="row" style="margin-top:8px"><span>${y}: ${money(gifts.filter(g => g.date.startsWith(y)).reduce((t, g) => t + g.amount, 0))}</span><a class="btn small fit" href="#/statements/${y}/${encodeURIComponent(id)}">Statement</a></div>`).join('')}</div></div>
    ${officers.filter(o => o.person === id).length ? `<h2>Offices held</h2><table><tr><th>Office</th><th>Body</th><th>Entity</th><th>Term</th></tr>${officers.filter(o => o.person === id).map(o => `<tr><td>${esc(o.title)}</td><td>${esc(o.body)}</td><td>${esc(entityName(o.entity))}</td><td>${esc(o.term_start)} – ${esc(o.term_end || (o.current ? 'present' : ''))}</td></tr>`).join('')}</table>` : ''}
    <h2>Contact history<span class="grow"></span><button class="small no-print" onclick="editCare(null, '${esc(id)}')">Add</button></h2><div id="care-list"><p class="muted">Loading…</p></div>
    ${pledges.filter(p => p.donor === id).length ? `<h2>Pledges</h2>${pledgeTable(pledges.filter(p => p.donor === id))}` : ''}
    <h2>Gifts</h2>${gifts.length ? `<table><tr><th>Date</th><th>Batch</th><th>Fund</th><th>Program</th><th>Method</th><th class="n">Amount</th></tr>${gifts.slice().reverse().map(g => `<tr><td>${esc(g.date)}</td><td><a href="#/giving/${encodeURIComponent(g.batch)}">${esc(g.batch)}</a></td><td>${esc(fundName(g.fund))}</td><td>${esc(programName(g.program))}</td><td>${esc(g.method)} ${esc(g.check_no)}</td><td class="n">${money(g.amount)}</td></tr>`).join('')}</table>` : '<p class="muted">No gifts recorded.</p>'}
    ${docs.length ? `<h2>Invoices and bills</h2><table><tr><th>No.</th><th>Date</th><th>Status</th><th class="n">Total</th><th class="n">Balance</th></tr>${docs.map(d => `<tr class="click" onclick="location.hash='#/${d.kind}/${encodeURIComponent(d.id)}'"><td>${esc(d.id)}</td><td>${esc(d.date)}</td><td>${pill(d.status)}</td><td class="n">${money(d.total)}</td><td class="n">${money(d.balance)}</td></tr>`).join('')}</table>` : ''}`);
  drawPersonCare(id);
};

// ---------- giving ----------
let givingTab = 'batches';
views.giving = async (batchId) => {
  if (batchId) return showBatch(batchId);
  main(`<h1>Giving<span class="grow"></span><button onclick="editPledge()">New pledge</button><button class="primary" onclick="editBatch()">Enter giving</button></h1>
    ${tabs('gtabs', [['batches', 'Deposit batches'], ['pledges', 'Pledges and campaigns'], ['statements', 'Giving statements']], givingTab)}<div id="gout"></div>`);
  const draw = async k => {
    givingTab = k;
    if (k === 'batches') {
      const b = await get('/api/giving');
      $('#gout').innerHTML = b.length ? `<table><tr><th>Batch</th><th>Date</th><th>Memo</th><th>Deposit to</th><th class="n">Gifts</th><th>Status</th><th class="n">Total</th></tr>
        ${b.map(g => `<tr class="click ${g.status === 'void' ? 'void' : ''}" onclick="location.hash='#/giving/${encodeURIComponent(g.id)}'"><td>${esc(g.id)}</td><td>${esc(g.date)}</td><td>${esc(g.memo)}</td><td>${esc(acctName(g.deposit_account))}</td><td class="n">${g.gifts.length}</td><td>${pill(g.status)}</td><td class="n">${money(g.total)}</td></tr>`).join('')}</table>`
        : '<p class="muted">No giving entered yet. Each Sunday or deposit becomes one batch: enter every check and the loose cash, then post it to the books.</p>';
    } else if (k === 'pledges') {
      $('#gout').innerHTML = pledgeTable(await get('/api/pledges'), true);
    } else {
      const y = String(Number(S.today.slice(0, 4)) - (Number(S.today.slice(5, 7)) <= 2 ? 1 : 0));
      $('#gout').innerHTML = `<div class="panel row"><label class="fit">Year<input type="number" id="sy" value="${y}" style="width:100px"></label><label>Donor<select id="sd">${personOptions('', 'Everyone who gave that year')}</select></label>
        <div class="fit"><button class="primary" onclick="location.hash='#/statements/'+$('#sy').value+'/'+encodeURIComponent($('#sd').value)">Prepare statements</button></div></div>
        <p class="muted">Statements open as printable pages, one per donor. Use Print or save PDF to mail or email them. Change the wording in Settings.</p>`;
    }
  };
  onTabs('gtabs', draw); draw(givingTab);
};

function pledgeTable(rows, actions) {
  if (!rows.length) return '<p class="muted">No pledges yet. Use pledges for building campaigns, missions commitments or annual stewardship.</p>';
  return `<table><tr><th>Donor</th><th>Campaign</th><th>Fund</th><th>Period</th><th class="n">Pledged</th><th class="n">Given</th><th style="width:120px">Progress</th><th class="n">Remaining</th></tr>
    ${rows.map(p => `<tr class="${actions ? 'click' : ''}" ${actions ? `onclick='editPledge(${JSON.stringify(p.id)})'` : ''}><td>${esc(contactName(p.donor))}</td><td>${esc(p.campaign)}</td><td>${esc(fundName(p.fund))}${p.program ? ' · ' + esc(programName(p.program)) : ''}</td>
      <td>${esc(p.start)} – ${esc(p.end)}</td><td class="n">${money(p.amount)}</td><td class="n">${money(p.paid)}</td><td>${bar(p.percent)}<span class="muted" style="font-size:11px">${p.percent}%</span></td><td class="n">${money(p.remaining)}</td></tr>`).join('')}
    <tr class="total"><td colspan="4">Total</td><td class="n">${money(rows.reduce((t, p) => t + p.amount, 0))}</td><td class="n">${money(rows.reduce((t, p) => t + p.paid, 0))}</td><td></td><td class="n">${money(rows.reduce((t, p) => t + p.remaining, 0))}</td></tr></table>`;
}

async function editPledge(id) {
  const p = id ? (await get('/api/pledges')).find(x => x.id === id) : { start: S.today, frequency: 'one-time' };
  modal(`<h1>${id ? 'Edit pledge' : 'New pledge'}</h1><form id="plf"><div class="row"><label>Donor<select name="donor" required>${personOptions(p.donor)}</select></label><label>Campaign<input name="campaign" value="${esc(p.campaign)}" placeholder="e.g. 2027 Building Campaign"></label></div>
    <div class="row"><label>Amount<input type="number" step="0.01" name="amount" value="${p.amount || ''}" required></label><label>Fund<select name="fund"><option value="">Any fund</option>${fundOptions(p.fund)}</select></label><label>Program<select name="program">${programOptions(p.program, 'Any')}</select></label></div>
    <div class="row"><label>Start<input type="date" name="start" value="${esc(p.start)}"></label><label>End<input type="date" name="end" value="${esc(p.end)}"></label>
      <label>Frequency<select name="frequency">${['one-time', 'weekly', 'monthly', 'quarterly', 'annually'].map(x => `<option ${x === p.frequency ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
    <label>Notes<textarea name="notes">${esc(p.notes)}</textarea></label>
    <p class="muted">Progress counts this donor's posted gifts to the fund and program between the start and end dates.</p>
    <div class="actions"><button class="primary">Save</button>${id ? '<button type="button" class="danger" id="pldel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#plf').onsubmit = async e => { e.preventDefault(); await act(() => post('/api/pledges', { ...form($('#plf')), originalId: id }), 'Pledge saved'); givingTab = 'pledges'; render(); };
  if (id) $('#pldel').onclick = async () => { if (confirm('Delete this pledge?')) { await act(() => api('DELETE', `/api/pledges/${encodeURIComponent(id)}`), 'Deleted'); render(); } };
}

const METHODS = ['Check', 'Cash', 'Online', 'Card', 'ACH / bank transfer', 'Stock', 'In-kind', 'Other'];
function giftRow(g = {}) {
  return `<tr><td style="min-width:180px"><select name="donor">${personOptions(g.donor, 'Anonymous / loose')}</select></td>
    <td style="width:80px"><input name="envelope" placeholder="Env #" value=""></td>
    <td><select name="fund">${fundOptions(g.fund || defaultFund())}</select></td>
    <td><select name="program">${programOptions(g.program)}</select></td>
    <td><select name="method">${METHODS.map(m => `<option ${m === (g.method || 'Check') ? 'selected' : ''}>${m}</option>`).join('')}</select></td>
    <td style="width:90px"><input name="check_no" value="${esc(g.check_no)}" placeholder="Check #"></td>
    <td style="width:110px"><input name="amount" type="number" step="0.01" value="${g.amount || ''}"></td>
    <td style="width:150px"><input name="goods" value="${esc(g.goods)}" placeholder="Received: dinner…" title="Goods or services the donor received in return"></td>
    <td style="width:90px"><input name="goods_value" type="number" step="0.01" min="0" value="${g.goods_value || ''}" placeholder="Value" title="Fair market value of what the donor received"></td>
    <td style="width:70px;text-align:center"><input type="checkbox" name="deductible" style="width:auto" ${g.deductible === false ? '' : 'checked'} title="Tax deductible"></td>
    <td><button class="small" type="button" onclick="this.closest('tr').remove(); batchTotal()">✕</button></td></tr>`;
}
async function editBatch(id) {
  const g = id ? (await get('/api/giving')).find(x => x.id === id) : { date: S.today, gifts: [{}, {}, {}], deposit_account: (S.accounts.find(a => a.role === 'bank' && a.active) || {}).id };
  const banks = S.accounts.filter(a => a.type === 'asset' && a.active);
  modal(`<h1>${id ? 'Edit ' + esc(id) : 'Enter giving'}</h1><form id="gbf"><div class="row">
    <label class="fit">Deposit date<input type="date" name="date" value="${esc(g.date)}" required></label>
    <label>Deposited to<select name="deposit_account">${banks.map(a => `<option value="${esc(a.id)}" ${a.id === g.deposit_account ? 'selected' : ''}>${esc(a.code)} ${esc(a.name)}</option>`).join('')}</select></label>
    ${hasEntities() ? `<label>Received by<select name="entity">${entityOptions(g.entity || WS())}</select></label>` : ''}
    <label>Memo<input name="memo" value="${esc(g.memo)}" placeholder="e.g. Sunday 10/5 services"></label></div>
    <table class="lines"><thead><tr><th>Donor</th><th>Envelope</th><th>Fund</th><th>Program</th><th>Method</th><th>Check no.</th><th class="n">Amount</th><th>Received in return</th><th>Value</th><th>Deductible</th><th></th></tr></thead>
    <tbody id="gifts">${g.gifts.map(giftRow).join('')}</tbody>
    <tfoot><tr class="total"><td colspan="6"><button type="button" class="small" onclick="$('#gifts').insertAdjacentHTML('beforeend', giftRow())">Add gift</button> <span class="muted">Type an envelope number to fill in the donor.</span></td><td class="n" id="gtotal"></td><td colspan="2"></td></tr></tfoot></table>
    <div class="actions"><button class="primary">Save batch</button><button type="button" id="gbpost">Save and post to books</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#gifts').addEventListener('input', e => {
    if (e.target.name === 'envelope') {
      const c = S.contacts.find(x => x.envelope && String(x.envelope) === e.target.value.trim());
      if (c) $('[name=donor]', e.target.closest('tr')).value = c.id;
    }
    batchTotal();
  });
  batchTotal();
  const save = () => {
    const v = form($('#gbf'));
    const gifts = $$('#gifts tr').map(tr => ({ ...Object.fromEntries($$('select,input', tr).filter(i => i.type !== 'checkbox').map(i => [i.name, i.value])), deductible: $('[name=deductible]', tr).checked }));
    return act(() => post('/api/giving', { ...v, gifts, originalId: id }));
  };
  $('#gbf').onsubmit = async e => { e.preventDefault(); const r = await save(); toast('Batch saved'); closeModal(); location.hash = `#/giving/${encodeURIComponent(r.id)}`; };
  $('#gbpost').onclick = async () => { const r = await save(); await act(() => post(`/api/giving/${encodeURIComponent(r.id)}/post`), 'Posted to the books'); closeModal(); location.hash = `#/giving/${encodeURIComponent(r.id)}`; render(); };
}
function batchTotal() { $('#gtotal').textContent = money($$('#gifts [name=amount]').reduce((t, i) => t + Math.round(Number(i.value || 0) * 100), 0) / 100); }

async function showBatch(id) {
  const g = (await get('/api/giving')).find(x => x.id === id);
  if (!g) return main('<p class="bad">Batch not found.</p>');
  const byFund = {}; g.gifts.forEach(x => byFund[x.fund] = (byFund[x.fund] || 0) + x.amount);
  const byMethod = {}; g.gifts.forEach(x => byMethod[x.method] = (byMethod[x.method] || 0) + x.amount);
  main(`<h1 class="no-print"><a href="#/giving">Giving</a> / ${esc(g.id)} ${pill(g.status)}<span class="grow"></span>
    ${g.status === 'draft' ? `<button onclick="editBatch('${esc(g.id)}')">Edit</button><button class="primary" onclick="batchAction('${esc(g.id)}','post')">Post to books</button><button class="danger" onclick="batchAction('${esc(g.id)}','delete')">Delete</button>` : ''}
    ${g.status === 'posted' ? `<button class="danger" onclick="batchAction('${esc(g.id)}','void')">Void</button>` : ''}<button onclick="window.print()">Print deposit report</button></h1>
    <div class="doc"><div class="doc-head"><div><div class="doc-title">Deposit report ${esc(g.id)}</div><div>${esc(entityProfile(g.entity).legal_name)}</div><div class="muted">${esc(g.date)} · ${esc(g.memo)} · Deposited to ${esc(acctName(g.deposit_account))}</div></div>${logoImg(entityProfile(g.entity).logo)}</div>
    <table><tr><th>Donor</th><th>Fund</th><th>Program</th><th>Method</th><th>Check no.</th><th class="n">Amount</th></tr>
      ${g.gifts.map(x => `<tr><td>${x.donor ? `<a href="#/person/${encodeURIComponent(x.donor)}">${esc(contactName(x.donor))}</a>` : 'Anonymous / loose'}${x.deductible ? '' : ' <span class="muted">(not deductible)</span>'}${x.goods_value > 0 ? `<br><small class="muted">Received ${esc(x.goods)}, value ${money(x.goods_value)}</small>${x.amount > 75 && g.status === 'posted' ? ` <button class="small no-print" onclick='quidProQuo(${JSON.stringify(g.id)},${JSON.stringify(g.gifts.indexOf(x))})'>Disclosure</button>` : ''}` : ''}</td><td>${esc(fundName(x.fund))}</td><td>${esc(programName(x.program))}</td><td>${esc(x.method)}</td><td>${esc(x.check_no)}</td><td class="n">${money(x.amount)}</td></tr>`).join('')}
      <tr class="total"><td colspan="5">Total deposit</td><td class="n">${money(g.total)}</td></tr></table>
    <div class="grid" style="margin-top:16px"><table><tr><th>By fund</th><th class="n">Amount</th></tr>${Object.entries(byFund).map(([f, v]) => `<tr><td>${esc(fundName(f))}</td><td class="n">${money(v)}</td></tr>`).join('')}</table>
      <table><tr><th>By method</th><th class="n">Amount</th></tr>${Object.entries(byMethod).map(([m, v]) => `<tr><td>${esc(m)}</td><td class="n">${money(v)}</td></tr>`).join('')}</table></div>
    <p style="margin-top:30px">Counted by: ______________________ &nbsp; ______________________</p></div>
    ${g.journal ? `<p class="no-print">Posted as <a href="javascript:viewEntry('${esc(g.journal)}')">${esc(g.journal)}</a>.</p>` : '<p class="no-print muted">Not in the books until posted.</p>'}`);
}
async function batchAction(id, what) {
  if (what === 'void' && !confirm(`Void ${id}? Its journal entry is voided and the gifts drop off statements.`)) return;
  if (what === 'delete') { if (!confirm(`Delete draft ${id}?`)) return; await act(() => api('DELETE', `/api/giving/${encodeURIComponent(id)}`), 'Deleted'); location.hash = '#/giving'; return; }
  await act(() => post(`/api/giving/${encodeURIComponent(id)}/${what}`), what === 'post' ? 'Posted to the books' : 'Voided'); render();
}

// Written disclosure for a payment over $75 that is partly a gift and partly for goods or services (IRS quid pro quo rules).
async function quidProQuo(batchId, i) {
  const g = (await get('/api/giving')).find(x => x.id === batchId), x = g.gifts[i], p = entityProfile(g.entity);
  modal(`<div class="doc"><div class="doc-head"><div>${logoImg(p.logo)}<div style="margin-top:8px"><strong>${esc(p.legal_name || p.name)}</strong><br>${esc(p.address)}<br>${esc(p.city_state_zip)}${p.ein ? '<br>EIN ' + esc(p.ein) : ''}</div></div><div class="right"><div class="doc-title">Contribution Receipt</div><div>${esc(g.date)}</div></div></div>
    <p><strong>${esc(x.donor ? contactName(x.donor) : 'Donor')}</strong></p>
    <p>Thank you for your payment of ${money(x.amount)} received ${esc(g.date)}.</p>
    <p>In return you received ${esc(x.goods)}, with an estimated fair market value of ${money(x.goods_value)}. The amount of your contribution that is deductible for federal income tax purposes is limited to the excess of your payment over that value: ${money(Math.max(0, x.amount - x.goods_value))}.</p>
    <p class="muted no-print">Required for a payment of more than $75 made partly as a contribution and partly for goods or services. <a href="https://www.irs.gov/charities-non-profits/charitable-organizations/charitable-contributions-quid-pro-quo-contributions" target="_blank" rel="noopener">IRS</a></p>
    <div class="actions no-print"><button class="primary" onclick="window.print()">Print</button><button onclick="closeModal()">Close</button></div></div>`);
}
views.statements = async (year, donor) => {
  const r = await get(`/api/statements?year=${encodeURIComponent(year)}&entity=${encodeURIComponent(WS())}${donor ? '&donor=' + encodeURIComponent(donor) : ''}`);
  const s = { ...r.profile, logo: r.profile.logo };
  main(`<h1 class="no-print"><a href="#/giving">Giving</a> / ${esc(r.year)} statements (${r.statements.length})<span class="grow"></span><button class="primary" onclick="window.print()">Print or save PDF</button></h1>
    ${r.statements.length ? '' : '<p class="muted">No posted gifts for that year.</p>'}
    ${r.statements.map(st => `<div class="doc" style="margin-bottom:24px;page-break-after:always">
      <div class="doc-head"><div>${logoImg(s.logo)}<div style="margin-top:8px"><strong>${esc(s.legal_name || s.name)}</strong><br>${esc(s.address)}<br>${esc(s.city_state_zip)}${s.ein ? '<br>EIN ' + esc(s.ein) : ''}</div></div>
        <div class="right"><div class="doc-title">Giving Statement</div><div>January 1 – December 31, ${esc(r.year)}</div>${st.donor.envelope ? `<div class="muted">Envelope ${esc(st.donor.envelope)}</div>` : ''}</div></div>
      <p><strong>${esc(st.donor.name)}</strong>${st.donor.address ? '<br>' + esc(st.donor.address).replace(/\n/g, '<br>') : ''}</p>
      <p>Thank you for your faithful giving. This statement lists the contributions we received from you in ${esc(r.year)}.</p>
      <table><tr><th>Date</th><th>Fund</th><th>Method</th><th class="n">Amount</th></tr>
        ${st.gifts.map(x => `<tr><td>${esc(x.date)}</td><td>${esc(x.fund)}${x.deductible ? '' : ' (not deductible)'}${x.goods_value > 0 ? `<br><small>Received in return: ${esc(x.goods)}, estimated value ${money(x.goods_value)}</small>` : ''}</td><td>${esc(x.method)} ${esc(x.check_no)}</td><td class="n">${money(x.amount)}</td></tr>`).join('')}
        ${st.byFund.map(f => `<tr class="sub"><td colspan="3">Total ${esc(f.fund)}</td><td class="n">${money(f.total)}</td></tr>`).join('')}
        <tr class="total"><td colspan="3">Total contributions</td><td class="n">${money(st.total)}</td></tr>
        ${st.deductible !== st.total ? `<tr><td colspan="3">Tax-deductible portion</td><td class="n">${money(st.deductible)}</td></tr>` : ''}</table>
      <p style="margin-top:20px">${esc(r.wording)}</p>
      <p style="margin-top:30px">______________________<br>Treasurer</p></div>`).join('')}`);
};

// ---------- ministries and projects ----------
let programKind = '';
views.programs = async () => {
  const yr = S.today.slice(0, 4);
  const r = await get(`/api/reports/programs?from=${yr}-01-01&to=${S.today}`);
  main(`<h1>Ministries and Projects<span class="grow"></span><button class="primary" onclick="editProgram()">Add</button></h1>
    <p class="muted">Tag journal lines, invoices, bills and gifts with a ministry, mission, project or enterprise (like the kitchen or farm) to see what each one brings in and spends against its budget.</p>
    ${tabs('ktabs', [['', 'All'], ...Object.entries(PROGRAM_KINDS)], programKind)}<div id="kout"></div>`);
  const draw = k => {
    programKind = k;
    const rows = S.programs.filter(p => !k || p.kind === k);
    $('#kout').innerHTML = rows.length ? `<table><tr><th>Name</th><th>Type</th><th>Status</th><th>Leader</th>${hasEntities() ? '<th>Entity</th>' : ''}<th class="n">Spent ${yr}</th><th class="n">Budget</th><th style="width:120px">Used</th><th class="n">Income ${yr}</th></tr>
      ${rows.map(p => { const x = r.find(y => y.id === p.id) || {}; return `<tr class="click" onclick="location.hash='#/program/${encodeURIComponent(p.id)}'"><td>${esc(p.name)}</td><td class="muted">${esc(p.kind)}</td><td>${pill(p.status)}</td><td>${esc(contactName(p.leader))}</td>${hasEntities() ? `<td>${esc(entityName(p.entity))}</td>` : ''}
        <td class="n">${money(x.expense)}</td><td class="n">${p.budget ? money(p.budget) : ''}</td><td>${p.budget ? bar(x.used) + `<span class="muted" style="font-size:11px">${x.used}%</span>` : ''}</td><td class="n">${money(x.revenue)}</td></tr>`; }).join('')}</table>`
      : '<p class="muted">None yet.</p>';
  };
  onTabs('ktabs', draw); draw(programKind);
};

function editProgram(id) {
  const p = S.programs.find(x => x.id === id) || { kind: 'ministry', status: 'active', entity: WS() };
  modal(`<h1>${id ? esc(p.name) : 'Add ministry, mission, project or enterprise'}</h1><form id="prf">
    <div class="row"><label>Name<input name="name" value="${esc(p.name)}" required></label>
      <label>Type<select name="kind">${Object.entries(PROGRAM_KINDS).map(([k, l]) => `<option value="${k}" ${k === p.kind ? 'selected' : ''}>${l.replace(/s( \(.*)?$/, '')}</option>`).join('')}</select></label>
      <label>Status<select name="status">${['planned', 'active', 'on-hold', 'completed', 'closed'].map(x => `<option ${x === p.status ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
    <div class="row"><label>Leader<select name="leader">${personOptions(p.leader, '—')}</select></label>${hasEntities() ? `<label>Entity<select name="entity">${entityOptions(p.entity)}</select></label>` : ''}
      <label>Main fund<select name="fund"><option value="">—</option>${fundOptions(p.fund)}</select></label></div>
    <div class="row"><label>Annual budget (spending)<input type="number" step="0.01" name="budget" value="${p.budget || ''}"></label><label>Start<input type="date" name="start" value="${esc(p.start)}"></label><label>End<input type="date" name="end" value="${esc(p.end)}"></label></div>
    <label>Goal<input name="goal" value="${esc(p.goal)}" placeholder="e.g. Raise $250,000 for the new fellowship hall"></label>
    <label>Waits on (another project that must finish first)<select name="depends"><option value="">—</option>${S.programs.filter(x => x.id !== id).map(x => `<option value="${esc(x.id)}" ${x.id === p.depends ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
    <label>Description<textarea name="description">${esc(p.description)}</textarea></label>
    <div class="actions"><button class="primary">Save</button>${id ? '<button type="button" class="danger" id="prdel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#prf').onsubmit = async e => { e.preventDefault(); S = await act(() => post('/api/programs', { ...form($('#prf')), originalId: id }), 'Saved'); render(); };
  if (id) $('#prdel').onclick = async () => { if (confirm(`Delete ${p.name}?`)) { S = await act(() => api('DELETE', `/api/programs/${encodeURIComponent(id)}`), 'Deleted'); location.hash = '#/programs'; } };
}

views.program = async id => {
  const p = S.programs.find(x => x.id === id);
  if (!p) return main('<p class="bad">Not found.</p>');
  const yr = S.today.slice(0, 4);
  const [pa, journal, items, gifts] = await Promise.all([get(`/api/reports/activities?from=${yr}-01-01&to=${S.today}&program=${encodeURIComponent(id)}`), get('/api/journal'), get('/api/inventory'), get(`/api/gifts?from=${yr}-01-01`)]);
  const lines = journal.filter(j => j.status !== 'void').flatMap(j => j.lines.filter(l => l.program === id).map(l => ({ ...l, date: j.date, entry: j.id, entryMemo: j.memo }))).reverse().slice(0, 50);
  const people = S.contacts.filter(c => (c.programs || []).includes(id));
  const stock = items.filter(i => i.program === id || i.location.toLowerCase() === p.name.toLowerCase());
  const pgifts = gifts.filter(g => g.program === id);
  const used = p.budget ? Math.round(pa.expense.total / p.budget * 100) : 0;
  main(`<h1><a href="#/programs">Ministries and Projects</a> / ${esc(p.name)} ${pill(p.status)}<span class="grow"></span><a class="btn" href="#/reports/activities?from=${yr}-01-01&to=${S.today}&program=${encodeURIComponent(id)}">Full report</a><button onclick="editProgram('${esc(id)}')">Edit</button></h1>
    ${p.goal ? `<p><strong>Goal:</strong> ${esc(p.goal)}</p>` : ''}${p.description ? `<p style="white-space:pre-wrap">${esc(p.description)}</p>` : ''}
    <div class="grid">
      <div class="panel stat"><div class="label">Income ${yr}</div><div class="value">${money(pa.revenue.total)}</div></div>
      <div class="panel stat"><div class="label">Spent ${yr}</div><div class="value">${money(pa.expense.total)}</div></div>
      <div class="panel stat"><div class="label">Net ${yr}</div><div class="value ${pa.change < 0 ? 'bad' : 'good'}">${money(pa.change)}</div></div>
      ${p.budget ? `<div class="panel stat"><div class="label">Budget used</div><div class="value">${used}%</div>${bar(used)}</div>` : ''}
      ${pgifts.length ? `<div class="panel stat"><div class="label">Gifts designated ${yr}</div><div class="value">${money(pgifts.reduce((t, g) => t + g.amount, 0))}</div></div>` : ''}</div>
    <div class="muted">Leader: ${esc(contactName(p.leader)) || '—'}${hasEntities() ? ' · Entity: ' + esc(entityName(p.entity)) : ''}${p.fund ? ' · Fund: ' + esc(fundName(p.fund)) : ''}${p.start ? ` · ${esc(p.start)} – ${esc(p.end)}` : ''}</div>
    <h2>People serving (${people.length})</h2>${people.length ? people.map(c => `<a class="btn small" style="margin:0 6px 6px 0" href="#/person/${encodeURIComponent(c.id)}">${esc(c.name)}</a>`).join('') : '<p class="muted">Tick this ministry on a person\'s record to list them here.</p>'}
    ${stock.length ? `<h2>Inventory</h2><table><tr><th>Item</th><th class="n">On hand</th><th class="n">Value</th></tr>${stock.map(i => `<tr class="${i.low ? 'warn' : ''}"><td>${esc(i.name)}</td><td class="n">${i.quantity} ${esc(i.unit)}${i.low ? ' (low)' : ''}</td><td class="n">${money(i.value)}</td></tr>`).join('')}</table>` : ''}
    <h2>Recent transactions</h2>${lines.length ? `<table><tr><th>Date</th><th>Entry</th><th>Account</th><th>Memo</th><th class="n">Debit</th><th class="n">Credit</th></tr>${lines.map(l => `<tr><td>${esc(l.date)}</td><td><a href="javascript:viewEntry('${esc(l.entry)}')">${esc(l.entry)}</a></td><td>${esc(acctName(l.account))}</td><td>${esc(l.memo || l.entryMemo)}</td><td class="n">${l.debit ? money(l.debit) : ''}</td><td class="n">${l.credit ? money(l.credit) : ''}</td></tr>`).join('')}</table>` : '<p class="muted">Nothing tagged with this yet.</p>'}`);
};

// ---------- officers and directors ----------
let showPastOfficers = false;
views.officers = async () => {
  const all = await get('/api/officers');
  const rows = all.filter(o => showPastOfficers || o.current);
  const ents = [WS()];
  main(`<h1>${esc(navLabel('officers', 'Officers and Directors'))}<span class="grow"></span><button onclick="showPastOfficers=!showPastOfficers;render()">${showPastOfficers ? 'Current only' : 'Show past terms'}</button><button onclick="window.print()">Print</button><button onclick="location.hash='#/tasks'">Officer Tasks</button><button class="primary" onclick="editOfficer()">Add</button></h1>
    ${ents.map(e => { const r = rows.filter(o => o.entity === e); return `<h2>${esc(entityName(e))} <button class="small no-print" onclick="rosterToKit('${esc(e)}')">Save roster to corporate kit</button></h2>
      ${r.length ? `<div class="cards people">${r.map(o => `<div class="card profile click ${o.current ? '' : 'void'}" onclick="location.hash='#/officer/${encodeURIComponent(o.id)}'">
        <div class="profile-top">${avatar(o.photo_shown, o.display, 56)}<div><div class="name">${esc(o.title)}</div>
          <div>${o.person ? `<a href="#/person/${encodeURIComponent(o.person)}" onclick="event.stopPropagation()">${esc(o.display)}</a>` : esc(o.display)}</div></div></div>
        <div class="muted small">${[o.body, o.member_id_shown].filter(Boolean).map(esc).join(' · ')}</div>
        ${o.email_shown || o.phone_shown ? `<div class="small" onclick="event.stopPropagation()">${[mailLink(o.email_shown), telLink(o.phone_shown)].filter(Boolean).join(' · ')}</div>` : ''}
        <div class="muted small">${esc(o.term_start)} to ${esc(o.term_end || 'present')}${o.resolution ? ' · ' + esc(o.resolution) : ''}</div>
      </div>`).join('')}</div>` : '<p class="muted">No one recorded.</p>'}`; }).join('')}`);
};
async function editOfficer(id) {
  const o = id ? (await get('/api/officers')).find(x => x.id === id) : { body: chipList('officer_bodies')[0] || 'Board of Directors', entity: WS(), term_start: S.today };
  modal(`<h1>${id ? esc(o.title + ': ' + o.display) : 'Add officer, director or leader'}</h1><form id="of">
    <div class="row"><label>Person<select name="person">${personOptions(o.person, 'Not in People (type a name)')}</select></label><label>…or name<input name="name" value="${esc(o.person ? '' : o.name)}"></label></div>
    ${imageField('photo', o.photo, 'Headshot')}
    <div class="row"><label>Member ID<input name="member_id" value="${esc(o.member_id)}" placeholder="${esc(o.person ? (S.contacts.find(c => c.id === o.person)?.member_id || '') : 'Assigned automatically')}"></label><label>Email<input type="email" name="email" value="${esc(o.email)}"></label><label>Phone<input name="phone" value="${esc(o.phone)}"></label><label>Slack member ID<input name="chat_id" value="${esc(o.chat_id)}" placeholder="U0123ABCD (optional)" title="In Slack, open their profile, click the three dots, Copy member ID. Lets task posts @mention them."></label></div>
    <p class="muted" style="margin-top:-6px">For someone in People, leave these blank to use their headshot, Member ID, email and phone from People.</p>
    <div class="row"><label>Office or position<input name="title" value="${esc(o.title)}" list="titles" required placeholder="President, Secretary, Treasurer, Elder…"><datalist id="titles">${['President', 'Vice President', 'Secretary', 'Treasurer', 'Chair', 'Director', 'Senior Pastor', 'Elder', 'Deacon', 'Trustee', 'Registered Agent', 'Manager'].map(x => `<option>${x}</option>`).join('')}</datalist></label>
      <label>Body<select name="body">${chipList('officer_bodies').map(x => `<option ${x === o.body ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      ${hasEntities() ? `<label>Entity<select name="entity">${entityOptions(o.entity)}</select></label>` : ''}</div>
    <div class="row"><label>Term start<input type="date" name="term_start" value="${esc(o.term_start)}"></label><label>Term end<input type="date" name="term_end" value="${esc(o.term_end)}"></label><label>Elected or appointed by<input name="resolution" value="${esc(o.resolution)}" placeholder="e.g. Annual meeting 2026-01-12, Resolution 2026-03"></label></div>
    <h2>Profile page</h2>
    <div class="row"><label>Badge number<input name="badge_no" value="${esc(o.badge_no)}" placeholder="TOL-0013"></label><label>Badge issued<input type="date" name="badge_issued" value="${esc(o.badge_issued)}"></label><label>Badge expires<input type="date" name="badge_expires" value="${esc(o.badge_expires)}"></label></div>
    <label>Legal office (when the title does not say)<select name="legal_office">${[['', 'Use the title'], ['president', 'President'], ['chair', 'Chair of the board'], ['secretary', 'Secretary'], ['treasurer', 'Treasurer'], ['cfo', 'Chief financial officer'], ['other', 'None of these']].map(([v, l]) => `<option value="${v}" ${(o.legal_office || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p class="muted" style="margin-top:-6px">For a title such as Presiding Elder or Office of the Overseer, choose the office California law requires that it fills. In a California nonprofit or church, the secretary, treasurer or chief financial officer cannot also be the president or chair (Corporations Code 5213, 9213).</p>
    <div class="row"><label>Department<input name="department" value="${esc(o.department)}"></label><label>Reports to<input name="reports_to" value="${esc(o.reports_to)}" placeholder="Board of Directors, the President…"></label></div>
    <label>Profile (a short paragraph shown at the top of the page)<textarea name="summary" rows="3">${esc(o.summary)}</textarea></label>
    <label>Full biography (opens with Full bio)<textarea name="bio" rows="6">${esc(o.bio)}</textarea></label>
    <label>Role and duties, one per line<textarea name="duties" rows="5">${esc(o.duties)}</textarea></label>
    <label>Notes<textarea name="notes">${esc(o.notes)}</textarea></label>
    <div class="actions"><button class="primary">Save</button>${id ? `<button type="button" onclick='closeModal();editTask(null, ${JSON.stringify(id)})'>Give a task</button><button type="button" class="danger" id="odel">Delete</button>` : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  bindImageFields($('#of'), () => $('#of [name=name]').value || $('#of [name=person]').selectedOptions[0]?.text || 'officer');
  $('#of').onsubmit = async e => { e.preventDefault(); await act(() => post('/api/officers', { ...form($('#of')), originalId: id }), 'Saved'); render(); };
  if (id) $('#odel').onclick = async () => { if (confirm('Delete this record? To end a term, set the term end date instead.')) { await act(() => api('DELETE', `/api/officers/${encodeURIComponent(id)}`), 'Deleted'); render(); } };
}
async function rosterToKit(entity) { const r = await act(() => post('/api/officers/roster', { entity })); toast(`Saved to the corporate kit: ${r.path}`); }

// ---------- sub-corporations ----------
// An association's membership and consents are kept in its corporate kit's membership folder.
views.membership = () => {
  const e = S.entities.find(x => x.id === WS());
  const root = e ? entityKitFolder(e) : '';
  const k = e && (S.kitTypes || []).find(x => x.id === e.kit_type);
  const f = k && k.folders.find(x => /^\d+\. MEMBERSHIP/.test(x));
  location.replace('#/kit/' + encodeURIComponent([root, f].filter(Boolean).join('/')));
};
views.entities = async () => {
  const yr = S.today.slice(0, 4);
  // Pressing issues: compliance items past due and bills past their due date, by entity.
  const [comp, bills] = await Promise.all([get('/api/compliance'), get('/api/bills')]);
  const issues = id => [
    ...comp.filter(c => c.active && (c.entity || 'main') === id && c.overdue && c.overdue.length).map(c => `Overdue: ${c.title} (due ${c.overdue[0]})`),
    ...bills.filter(b => (b.entity || 'main') === id && ['open', 'partial'].includes(b.status) && b.due_date && b.due_date < S.today).map(b => `Bill ${b.id} past due since ${b.due_date}`),
  ];
  const card = (id, name, logo, href, title) => { const w = issues(id); return `<a class="card ent" href="${href}" title="${esc(title)}">${avatar(logoPath(logo), name, 56)}<span class="name">${esc(name)}</span>${w.length ? `<span class="warn-dot" title="${esc(w.join('; '))}">&#9888;</span>` : ''}</a>`; };
  main(`<h1>Sub-Corporations<span class="grow"></span><button class="primary" onclick="editEntity()">Add sub-corporation</button></h1>
    <p class="muted">Each sub-corporation (an LLC, auxiliary, school, farm or DBA) keeps its own balanced books inside the same ledger. Choose it on journal lines, giving, invoices and bills, then run any report for one entity or consolidated. Transactions between entities use the Due From (1300) and Due To (2400) accounts. Each one also gets its own corporate kit folder.</p>
    <div class="cards ents">${card('main', S.settings.name, S.settings.logo, '#/settings', 'Edit in Settings, Organization')}${S.entities.map(e => card(e.id, e.name, e.logo, '#/entity/' + encodeURIComponent(e.id), e.legal_name || e.name)).join('')}</div>
    ${S.entities.length ? `<div class="actions"><a class="btn" href="#/reports/balance-sheet">Balance sheets</a><a class="btn" href="#/reports/activities">Activities by entity</a><a class="btn" href="#/kit/${S.config.layout === 'numbered' ? '' : 'Sub-Corporations'}">Their corporate kits</a></div>` : ''}`);
};
// A sub-corporation's own page: its details, its inventory (the farm's stock lives here) and links to its books and kit.
views.entity = async (id) => {
  const e = S.entities.find(x => x.id === id);
  if (!e) return main('<p class="bad">Sub-corporation not found.</p>');
  main(`<h1 class="who"><a href="#/entities">Sub-Corporations</a>&nbsp;/&nbsp;${avatar(logoPath(e.logo), e.name, 32)}${esc(e.name)}<span class="grow"></span>
      <a class="btn" href="#/kit/${encodeURIComponent(entityKitFolder(e))}">Corporate kit</a><a class="btn" href="#/reports/balance-sheet">Balance sheet</a><button onclick="editEntity('${esc(e.id)}')">Edit details</button></h1>
    <div class="panel"><strong>${esc(e.legal_name || e.name)}</strong> · ${esc(e.kind)}${e.ein ? ' · EIN ' + esc(e.ein) : ''}${e.state ? ' · ' + esc(e.state) : ''}
      <div class="muted">${[e.address, e.city_state_zip].filter(Boolean).map(esc).join(', ')}</div><div>${[e.contact_name && esc(e.contact_name), mailLink(e.email), telLink(e.phone)].filter(Boolean).join(' · ')}</div>${e.description ? `<p style="white-space:pre-wrap">${esc(e.description)}</p>` : ''}</div>
    <div id="etool"></div>`);
  mainTarget = $('#etool'); try { await views.inventory('entity:' + e.id); } finally { mainTarget = null; }
};
// An entity's corporate kit as the Corporate Kit screen names it.
const entityKitFolder = e => S.config.layout === 'numbered' ? ((S.kitRoots || []).find(r => r.entity === e.id) || { label: e.name }).label : 'Sub-Corporations/' + e.name;
function editEntity(id) {
  const e = S.entities.find(x => x.id === id) || { kind: 'LLC', parent: 'main', active: true, kit_type: 'llc' };
  const numbered = S.config.layout === 'numbered';
  const kitFields = numbered ? `<div class="row"><label>Corporate kit<select name="kit_type" id="ekit">${S.kitTypes.map(k => `<option value="${k.id}" ${k.id === (e.kit_type || 'llc') ? 'selected' : ''}>${esc(k.label)}</option>`).join('')}</select></label>
      <label>Folder in the vault<input name="folder" value="${esc(e.folder)}" placeholder="Blank: a new folder in 003. ENTITIES"></label></div>
    <p class="muted" id="ekithelp" style="margin-top:-6px"></p>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="kitchen" ${e.kitchen === true || e.kitchen === 'true' ? 'checked' : ''} style="width:auto"> Runs a kitchen (adds the kitchen's SOPs, Recipes, Inventory Management, Waste Log and Portion Controls folders; permits and food safety cards go in its permits folder)</label>` : '';
  const f = (k, l, t = 'text') => `<label>${l}<input type="${t}" name="${k}" value="${esc(e[k])}"${t === 'number' ? ' step="any"' : ''}></label>`;
  modal(`<h1>${id ? esc(e.name) : 'Add sub-corporation'}</h1><form id="ef">
    ${imageField('logo', e.logo, 'Corporate logo', 'logo')}
    <div class="row">${f('name', 'Short name')}${f('legal_name', 'Legal name')}<label>Type<select name="kind">${(e.kind && !ENTITY_TYPES.some(([, l]) => l === e.kind) ? [e.kind] : []).concat(ENTITY_TYPES.filter(([t]) => t !== 'ministry').map(([, l]) => l)).map(x => `<option ${x === e.kind ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label></div>
    <div class="row">${f('ein', 'EIN')}${f('state', 'State of incorporation')}${f('incorporated', 'Date incorporated', 'date')}<label>Parent<select name="parent"><option value="none" ${e.parent === 'none' ? 'selected' : ''}>Independent (no parent)</option>${entityOptions(e.parent || 'main').replace(`value="${esc(id)}"`, `value="${esc(id)}" disabled`)}</select></label></div>
    <div class="row">${f('address', 'Street address')}${f('city_state_zip', 'City, state, ZIP')}${f('registered_agent', 'Registered agent')}<label>Fiscal year ends (month-day)<input name="fiscal_year_end" value="${esc(e.fiscal_year_end || '12-31')}" pattern="(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])" placeholder="12-31"></label></div>
    <p class="muted" style="margin-top:-6px">A California nonprofit (Type Non-Profit, state CA) gets its state and federal filing reminders on the Compliance Calendar, dated from the incorporation date and the fiscal year end.</p>
    <label>Giving statement wording (blank: "No goods or services were provided in exchange for these contributions, except as listed above.")<textarea name="statement_text" rows="2">${esc(e.statement_text || '')}</textarea></label>
    <div class="row">${f('contact_name', 'Contact person')}${f('phone', 'Phone')}${f('email', 'Email', 'email')}${f('website', 'Website')}</div>
    <p class="muted" style="margin-top:-6px">The logo prints on this corporation's invoices and reports. Without one, the church logo is used.</p>
    <label>Payment instructions (on its invoices)<textarea name="payment_instructions">${esc(e.payment_instructions || '')}</textarea></label>
    <div class="row">${f('invoice_footer', 'Invoice footer')}</div>
    <div class="row">${f('futa_rate', 'FUTA rate % (blank uses Settings)', 'number')}${f('suta_rate', 'State unemployment rate % (blank uses Settings)', 'number')}${f('suta_wage_base', 'State unemployment wage base (blank uses Settings)', 'number')}</div>
    ${kitFields}
    <label>Purpose and notes<textarea name="description">${esc(e.description)}</textarea></label>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="active" ${e.active ? 'checked' : ''} style="width:auto"> Active</label>
    <div class="actions"><button class="primary">Save</button>${id ? '<button type="button" class="danger" id="edel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  bindImageFields($('#ef'), () => $('#ef [name=name]').value);
  if (numbered) {
    const help = () => { const k = S.kitTypes.find(x => x.id === $('#ekit').value); const nm = ($('#ef [name=name]').value || 'NAME').toUpperCase();
      $('#ekithelp').textContent = `Kit folders: ${k.folders.join(' · ')}. ${$('#ef [name=folder]').value ? 'They are added to the folder above where missing; nothing there is moved.' : `New folder: 003. ENTITIES/${k.dir ? k.dir + '/' : ''}${nm}.`}`; };
    $('#ekit').onchange = help; $('#ef [name=name]').addEventListener('input', help); $('#ef [name=folder]').addEventListener('input', help); help();
  }
  $('#ef').onsubmit = async ev => { ev.preventDefault(); const v = form($('#ef')); S = await act(() => post('/api/entities', { ...v, active: !!v.active, kitchen: !!v.kitchen, originalId: id }), 'Saved'); if (S.notice) toast(S.notice); render(); };
  if (id) $('#edel').onclick = async () => { if (confirm(`Delete ${e.name}?`)) { S = await act(() => api('DELETE', `/api/entities/${encodeURIComponent(id)}`), 'Deleted'); render(); } };
}

// ---------- inventory ----------
let invLocation = '';
const IN_REASONS = ['received', 'purchased', 'harvested', 'donated in', 'produced'];
const OUT_REASONS = ['used', 'served', 'sold', 'donated', 'spoiled'];
// The kitchen's inventory is kept in Corporate Kit / Kitchen / Inventory Management; the main menu's
// inventory covers the farm and everything else.
const isKitchenItem = i => /^kitchen$/i.test(i.location || '') || i.program === 'kitchen';
let invScope = '';
// Scopes: 'kitchen' (inside Corporate Kit / Kitchen), 'entity:<id>' (a sub-corporation's own page,
// e.g. the farm) or '' (the church's other stock on the main menu).
views.inventory = async (scope) => {
  invScope = scope === 'kitchen' || String(scope || '').startsWith('entity:') ? scope : '';
  const kitchen = invScope === 'kitchen', ent = invScope.startsWith('entity:') ? invScope.slice(7) : '';
  const all = await get('/api/inventory');
  const items = all.filter(i => kitchen ? isKitchenItem(i) : !isKitchenItem(i) && (i.entity || 'main') === (ent || 'main'));
  const locs = kitchen || ent ? [] : [...new Set([...chipList('inventory_locations'), ...items.map(i => i.location).filter(Boolean)])].filter(l => !/^(kitchen|farm)$/i.test(l));
  if (!locs.includes(invLocation)) invLocation = '';
  main(`<h1>${kitchen ? 'Kitchen Inventory' : ent ? `${esc(entityName(ent))} Inventory` : 'Inventory'}<span class="grow"></span><button onclick="window.print()">Print count sheet</button>${kitchen ? '<button onclick="receiveFromFarm()">Receive from farm</button><button onclick="editWaste()">Record waste</button>' : ''}<button class="primary" onclick="editItem()">Add item</button></h1>
    ${kitchen ? '<p class="muted">Live counts for the kitchen. Use Receive from farm when the farm brings produce in: the kitchen goes up and the farm goes down by the same amount. Recording waste lowers the count and posts the loss to the journal.</p>'
      : ent ? '<p class="muted">Use Transfer on a row to send stock to the kitchen: the farm goes down and the kitchen goes up by the same amount.</p>' : `<p class="muted">The church's own stock. Kitchen inventory is in <a href="#/kit">Governance › Corporate Kit</a> › Kitchen › Inventory Management, and each sub-corporation's (such as the farm's) is on its page under <a href="#/entities">Governance › Sub-Corporations</a>.</p>${tabs('itabs', [['', 'All'], ...locs.map(l => [l, l])], invLocation)}`}
    <div class="panel row no-print"><label>Search<input id="iq"></label><label class="fit" style="display:flex;gap:6px;align-items:center;margin-top:18px"><input type="checkbox" id="ilow" style="width:auto"> Low stock only</label></div><div id="iout"></div>`);
  const draw = () => {
    const q = $('#iq').value.toLowerCase();
    const rows = items.filter(i => (!invLocation || i.location === invLocation) && (!$('#ilow').checked || i.low) && (!q || [i.name, i.category, i.sku].join(' ').toLowerCase().includes(q)));
    $('#iout').innerHTML = rows.length ? `<table><tr><th>Item</th><th>Location</th><th>Category</th><th class="n">On hand</th><th class="n">Reorder at</th><th class="n">Unit cost</th><th class="n">Value</th><th class="no-print"></th></tr>
      ${rows.map(i => `<tr><td><a href="javascript:itemHistory('${esc(i.id)}')">${esc(i.name)}</a>${i.low ? ' <span class="pill void">low</span>' : ''}</td><td>${esc(i.location)}</td><td class="muted">${esc(i.category)}</td><td class="n">${i.quantity} ${esc(i.unit)}</td><td class="n">${i.reorder_level || ''}</td><td class="n">${i.unit_cost ? money(i.unit_cost) : ''}</td><td class="n">${money(i.value)}</td>
        <td class="right no-print" style="white-space:nowrap"><button class="small" onclick="moveItem('${esc(i.id)}','in')">+ In</button> <button class="small" onclick="moveItem('${esc(i.id)}','out')">− Out</button> <button class="small" onclick="moveItem('${esc(i.id)}','count')">Count</button> <button class="small" onclick="transferItem('${esc(i.id)}')">Transfer</button> <button class="small" onclick="editItem('${esc(i.id)}')">Edit</button></td></tr>`).join('')}
      <tr class="total"><td colspan="6">Total value</td><td class="n">${money(rows.reduce((t, i) => t + i.value, 0))}</td><td></td></tr></table>`
      : '<p class="muted">No items here yet. Track pantry stock, kitchen supplies, seed, feed, harvests and anything else you count.</p>';
  };
  window.__items = all;
  if (!kitchen && !ent) onTabs('itabs', k => { invLocation = k; draw(); });
  $('#iq').addEventListener('input', draw); $('#ilow').addEventListener('input', draw); draw();
};
function editItem(id) {
  const ent = invScope.startsWith('entity:') ? invScope.slice(7) : '';
  const i = (window.__items || []).find(x => x.id === id) || { location: invScope === 'kitchen' ? 'Kitchen' : ent ? (/farm/i.test(entityName(ent)) ? 'Farm' : entityName(ent)) : invLocation || chipList('inventory_locations').find(l => !/^(kitchen|farm)$/i.test(l)) || '',
    entity: ent || (invScope === 'kitchen' ? S.kitchenEntity : '') || 'main', program: invScope === 'kitchen' && S.programs.find(p => p.id === 'kitchen') ? 'kitchen' : '', unit: 'each' };
  modal(`<h1>${id ? esc(i.name) : 'Add inventory item'}</h1><form id="itf">
    <div class="row"><label>Item<input name="name" value="${esc(i.name)}" required></label><label>Location<input name="location" list="ilocs" value="${esc(i.location)}"><datalist id="ilocs">${chipList('inventory_locations').map(x => `<option>${esc(x)}</option>`).join('')}</datalist></label>
      <label>Ministry or enterprise<select name="program">${programOptions(i.program)}</select></label></div>
    <div class="row"><label>Category<input name="category" value="${esc(i.category)}" placeholder="Produce, dry goods, feed, eggs…"></label><label>Unit<input name="unit" value="${esc(i.unit)}" placeholder="lb, case, dozen, bale"></label><label>SKU / code<input name="sku" value="${esc(i.sku)}"></label></div>
    <div class="row">${id ? '' : '<label>Starting quantity<input type="number" step="any" name="quantity"></label>'}<label>Reorder when at or below<input type="number" step="any" name="reorder_level" value="${i.reorder_level || ''}"></label><label>Unit cost<input type="number" step="0.01" name="unit_cost" value="${i.unit_cost || ''}"></label></div>
    <div class="row"><label>Inventory account<select name="asset_account"><option value="">Usual for this location</option>${S.accounts.filter(a => a.type === 'asset').map(a => `<option value="${esc(a.id)}" ${a.id === i.asset_account ? 'selected' : ''}>${esc(a.code)} ${esc(a.name)}</option>`).join('')}</select></label>
      <label>Cost account<select name="cost_account"><option value="">Usual for this location</option>${S.accounts.filter(a => a.type === 'expense').map(a => `<option value="${esc(a.id)}" ${a.id === i.cost_account ? 'selected' : ''}>${esc(a.code)} ${esc(a.name)}</option>`).join('')}</select></label></div>
    <p class="muted" style="margin-top:-6px">Counts post to the books at quantity × unit cost: stock in is debited to the inventory account, stock used or served goes to the cost account, spoilage to Food Waste and Spoilage, donated food in to In-Kind Contributions.</p>
    <label>Notes<textarea name="notes">${esc(i.notes)}</textarea></label>${id ? '' : `<input type="hidden" name="entity" value="${esc(i.entity)}">`}
    <div class="actions"><button class="primary">Save</button>${id ? '<button type="button" class="danger" id="itdel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#itf').onsubmit = async e => { e.preventDefault(); await act(() => post('/api/inventory', { ...form($('#itf')), originalId: id }), 'Saved'); render(); };
  if (id) $('#itdel').onclick = async () => { if (confirm(`Delete ${i.name} and its history?`)) { await act(() => api('DELETE', `/api/inventory/${encodeURIComponent(id)}`), 'Deleted'); render(); } };
}
function moveItem(id, dir) {
  const i = window.__items.find(x => x.id === id);
  const reasons = dir === 'in' ? IN_REASONS : dir === 'out' ? OUT_REASONS : ['count'];
  modal(`<h1>${dir === 'count' ? 'Physical count' : dir === 'in' ? 'Add to' : 'Take from'}: ${esc(i.name)}</h1><p class="muted">On hand now: ${i.quantity} ${esc(i.unit)}</p><form id="mvf"><div class="row">
    <label>Date<input type="date" name="date" value="${S.today}"></label><label>${dir === 'count' ? 'Counted quantity' : 'Quantity'} (${esc(i.unit)})<input type="number" step="any" name="qty" required></label>
    <label>Reason<select name="reason">${reasons.map(r => `<option>${r}</option>`).join('')}</select></label></div><label>Note<input name="note"></label>
    <div class="actions"><button class="primary">Save</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#mvf').onsubmit = async e => {
    e.preventDefault(); const v = form($('#mvf'));
    if (dir === 'in') v.qty = Math.abs(Number(v.qty));
    await act(() => post(`/api/inventory/${encodeURIComponent(id)}/move`, v), 'Recorded'); render();
  };
}
// Send stock from one location to another (farm to kitchen and back). One side goes down, the other goes up by the same amount.
function transferItem(id, to) {
  const i = window.__items.find(x => x.id === id);
  const locs = [...new Set([...chipList('inventory_locations'), ...window.__items.map(x => x.location).filter(Boolean)])].filter(l => l !== i.location);
  const dflt = to || (/^farm$/i.test(i.location) ? 'Kitchen' : /^kitchen$/i.test(i.location) ? 'Farm' : locs[0]);
  modal(`<h1>Transfer ${esc(i.name)}</h1><p class="muted">${esc(i.location)} has ${i.quantity} ${esc(i.unit)} on hand.</p><form id="trf"><div class="row">
    <label>To<select name="to_location">${locs.map(l => `<option ${l === dflt ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
    <label>Quantity (${esc(i.unit)})<input type="number" step="any" min="0" name="qty" required></label><label>Date<input type="date" name="date" value="${S.today}"></label></div>
    <label>Note<input name="note" placeholder="e.g. Saturday harvest"></label>
    <p class="muted" id="trmsg"></p>
    <div class="actions"><button class="primary">Transfer</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  const f = $('#trf'), msg = () => { const q = Number(f.elements.namedItem('qty').value) || 0; $('#trmsg').textContent = q ? `${f.elements.namedItem('to_location').value}: +${q} ${i.unit}. ${i.location}: −${q} ${i.unit}.` : ''; };
  f.oninput = msg;
  f.onsubmit = async e => { e.preventDefault(); await act(() => post(`/api/inventory/${encodeURIComponent(id)}/transfer`, form(f)), 'Transferred'); closeModal(); render(); };
}
function receiveFromFarm() {
  const farm = window.__items.filter(x => (/^farm$/i.test(x.location) || ((x.entity || 'main') !== 'main' && /farm/i.test(entityName(x.entity)))) && !isKitchenItem(x) && x.quantity > 0);
  if (!farm.length) return toast('The farm has nothing on hand to send. Add the farm’s items on its page under Sub-Corporations.');
  modal(`<h1>Receive from the farm</h1><form id="rff"><label>Farm item<select name="item">${farm.map(x => `<option value="${esc(x.id)}">${esc(x.name)} (${x.quantity} ${esc(x.unit)} on hand)</option>`).join('')}</select></label>
    <div class="actions"><button class="primary">Next</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#rff').onsubmit = e => { e.preventDefault(); transferItem($('#rff').elements.namedItem('item').value, 'Kitchen'); };
}
// Open an item where it lives (kitchen kit folder, a sub-corporation's page or Inventory) with its history showing.
views.item = async (id) => {
  const i = (await get('/api/inventory')).find(x => x.id === id);
  if (!i) return main('<p class="bad">That inventory item no longer exists.</p>');
  location.replace(isKitchenItem(i) ? kitchenLink('inventory') : (i.entity || 'main') !== 'main' ? '#/entity/' + encodeURIComponent(i.entity) : '#/inventory');
  setTimeout(() => window.__items && itemHistory(id), 700);
};
function itemHistory(id) {
  const i = window.__items.find(x => x.id === id);
  modal(`<h1>${esc(i.name)}</h1><p>${esc(i.location)} · On hand <strong>${i.quantity} ${esc(i.unit)}</strong> · Value ${money(i.value)}</p>
    <p class="muted">Books: ${esc(acctName(i.asset_account))} (inventory) and ${esc(acctName(i.cost_account))} (cost).</p>
    <table><tr><th>Date</th><th class="n">Change</th><th>Reason</th><th>Note</th><th>Journal</th></tr>${i.movements.slice().reverse().map(m => `<tr><td>${esc(m.date)}</td><td class="n ${m.qty < 0 ? 'bad' : 'good'}">${m.qty > 0 ? '+' : ''}${m.qty}</td><td>${esc(m.reason)}</td><td>${esc(m.note)}</td><td>${m.journal ? `<a href="javascript:void 0" onclick="viewEntry('${esc(m.journal)}')">${esc(m.journal)}</a>` : /waste log/i.test(m.note) ? '<span class="muted">waste log</span>' : ''}</td></tr>`).join('')}${i.opening_journal ? `<tr><td colspan="4" class="muted">Stock on hand put on the books</td><td><a href="javascript:void 0" onclick="viewEntry('${esc(i.opening_journal)}')">${esc(i.opening_journal)}</a></td></tr>` : ''}</table>
    <div class="actions"><button onclick="closeModal()">Close</button></div>`);
}

// Start once every script on the page has loaded, so no screen is drawn before its code is there.
window.addEventListener('DOMContentLoaded', () => refresh().then(render).catch(e => main(`<div class="panel bad">Could not reach the app server: ${esc(e.message)}</div>`)));
