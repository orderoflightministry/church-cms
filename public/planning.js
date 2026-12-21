// DRMA™ planning and operations screens: the project board and timeline, milestones on each project,
// strategy (objectives, key results, indicators from the books), the SOP and workflow register, and purchase orders.
// Shares helpers and state (S) with app.js and modules.js.

const wsq = () => 'entity=' + encodeURIComponent(WS());
const PSTAT = ['planned', 'active', 'on-hold', 'completed', 'closed'];
const PSTAT_LABEL = { planned: 'Planned', active: 'Active', 'on-hold': 'On hold', completed: 'Completed', closed: 'Closed' };
let boardTab = 'board';
const fmtKpi = (k, v) => v === null || v === undefined ? '—' : k.kind === 'money' ? money(v) : k.kind === 'percent' ? `${v}%` : Number(v).toLocaleString();
const progressBar = pct => `<div style="background:var(--line);border-radius:99px;height:8px;overflow:hidden"><div style="width:${Math.max(0, Math.min(100, pct))}%;height:100%;background:var(--accent)"></div></div>`;

// ---------- Project board and timeline ----------
views.projectboard = async () => {
  const items = await get('/api/projects/overview?' + wsq());
  const tabsHtml = `<div class="tabs no-print">${[['board', 'Board'], ['timeline', 'Timeline']].map(([k, l]) => `<button class="${boardTab === k ? 'primary' : ''}" onclick="boardTab='${k}';render()">${l}</button>`).join(' ')}</div>`;
  const flags = p => `${p.overdue ? '<span class="pill void">overdue</span> ' : ''}${p.blocked ? `<span class="pill partial" title="Waits on ${esc(p.depends_name)}">waiting on ${esc(p.depends_name)}</span>` : ''}`;
  let body;
  if (boardTab === 'board') {
    body = `<p class="muted no-print">Drag a card to another column to change its status, or open it to add milestones.</p>
      <div style="display:grid;grid-template-columns:repeat(${PSTAT.length},minmax(170px,1fr));gap:10px;overflow-x:auto">${PSTAT.map(s => `<div class="panel" data-col="${s}" ondragover="event.preventDefault()" ondrop="dropCard(event,'${s}')" style="min-height:200px;padding:10px">
        <h2 style="margin:0 0 8px;font-size:14px">${PSTAT_LABEL[s]} <span class="muted">${items.filter(p => p.status === s).length}</span></h2>
        ${items.filter(p => p.status === s).map(p => `<div class="card" draggable="true" ondragstart="event.dataTransfer.setData('text/plain','${esc(p.id)}')" style="border:1px solid var(--line);border-radius:6px;padding:8px;margin-bottom:8px;cursor:grab;background:var(--panel)">
          <a href="#/program/${encodeURIComponent(p.id)}"><strong>${esc(p.name)}</strong></a><br><small class="muted">${esc(p.kind)}${p.leader ? ' · ' + esc(contactName(p.leader)) : ''}</small>
          ${p.milestones.length ? `<div style="margin:6px 0 2px">${progressBar(100 * p.done / p.milestones.length)}</div><small class="muted">${p.done} of ${p.milestones.length} milestones</small>` : ''}
          ${p.end ? `<br><small class="muted">Due ${esc(p.end)}</small>` : ''}<div>${flags(p)}</div>
          <select class="no-print" style="margin-top:6px;font-size:12px" onchange="moveCard('${esc(p.id)}',this.value)" aria-label="Move ${esc(p.name)}">${PSTAT.map(x => `<option value="${x}" ${x === s ? 'selected' : ''}>${PSTAT_LABEL[x]}</option>`).join('')}</select></div>`).join('')}</div>`).join('')}</div>`;
  } else {
    const dated = items.filter(p => p.start || p.end || p.milestones.length);
    const dates = dated.flatMap(p => [p.start, p.end, ...p.milestones.map(m => m.due)]).filter(Boolean).sort();
    if (!dates.length) body = '<p class="muted">Give projects a start and end date, or milestones, to see them on the timeline.</p>';
    else {
      const first = new Date(dates[0].slice(0, 7) + '-01T00:00:00'), lastD = new Date(dates.at(-1) + 'T00:00:00');
      const months = []; for (let d = new Date(first); d <= lastD; d.setMonth(d.getMonth() + 1)) months.push(new Date(d));
      const end = new Date(months.at(-1)); end.setMonth(end.getMonth() + 1);
      const span = end - first, pos = s => Math.max(0, Math.min(100, 100 * (new Date(s + 'T00:00:00') - first) / span));
      const now = pos(S.today);
      body = `<div class="panel" style="overflow-x:auto"><div style="min-width:${Math.max(600, months.length * 70)}px">
        <div style="display:grid;grid-template-columns:200px 1fr;align-items:end"><div></div><div style="display:flex">${months.map(m => `<div style="flex:1;font-size:11px;border-left:1px solid var(--line);padding-left:3px" class="muted">${m.toLocaleString(undefined, { month: 'short' })} ${m.getFullYear()}</div>`).join('')}</div></div>
        ${dated.map(p => { const s = p.start || p.milestones[0]?.due || p.end, e = p.end || p.milestones.at(-1)?.due || p.start;
          return `<div style="display:grid;grid-template-columns:200px 1fr;align-items:center;border-top:1px solid var(--line);min-height:34px">
          <div style="padding-right:8px"><a href="#/program/${encodeURIComponent(p.id)}">${esc(p.name)}</a>${p.depends ? `<br><small class="muted">after ${esc(p.depends_name)}</small>` : ''}</div>
          <div style="position:relative;height:28px">
            <div style="position:absolute;left:${now}%;top:0;bottom:0;border-left:2px dashed var(--accent);opacity:.5" title="Today"></div>
            <div title="${esc(p.name)}: ${esc(s)} to ${esc(e)}" style="position:absolute;left:${pos(s)}%;width:${Math.max(1, pos(e) - pos(s))}%;top:9px;height:10px;border-radius:5px;background:${p.overdue ? '#c92a2a' : 'var(--accent)'};opacity:${p.status === 'completed' || p.status === 'closed' ? .45 : .85}"></div>
            ${p.milestones.map(m => `<div title="${esc(m.title)} · ${esc(m.due)} · ${esc(m.status)}" style="position:absolute;left:calc(${pos(m.due)}% - 6px);top:7px;width:12px;height:12px;transform:rotate(45deg);background:${m.status === 'completed' ? '#2b8a3e' : m.overdue ? '#c92a2a' : '#e67700'};border:1px solid var(--panel)"></div>`).join('')}
          </div></div>`; }).join('')}
        <p class="muted" style="margin-top:10px"><small>Bars run from start to end. Diamonds are milestones: green done, orange to come, red overdue. The dashed line is today.</small></p></div></div>`;
    }
  }
  main(`<h1>Project Board<span class="grow"></span><button onclick="window.print()">Print</button><button class="primary" onclick="editProgram()">Add</button></h1>${tabsHtml}${body}`);
};
async function moveCard(id, status) {
  const p = S.programs.find(x => x.id === id); if (!p || p.status === status) return;
  S = await act(() => post('/api/programs', { ...p, status, originalId: id }), `Moved to ${PSTAT_LABEL[status]}`); render();
}
function dropCard(e, status) { e.preventDefault(); moveCard(e.dataTransfer.getData('text/plain'), status); }

// Milestones and the dependency, added to each project's page.
const baseProgramView = views.program;
views.program = async id => {
  await baseProgramView(id);
  const p = (await get('/api/projects/overview')).find(x => x.id === id); if (!p) return;
  const box = document.createElement('div');
  box.innerHTML = `<h2>Milestones<span class="grow"></span><button class="primary no-print" onclick='editMilestone(${JSON.stringify(id)})'>Add a milestone</button></h2>
    ${p.depends ? `<p>Waits on <a href="#/program/${encodeURIComponent(p.depends)}">${esc(p.depends_name)}</a>${p.blocked ? ' <span class="pill partial">not finished yet</span>' : ' <span class="pill paid">finished</span>'}</p>` : ''}
    ${p.milestones.length ? `<table><tr><th>Due</th><th>Milestone</th><th>Owner</th><th>After</th><th>Status</th><th></th></tr>${p.milestones.map(m => `<tr class="${m.status === 'completed' ? 'void' : ''}">
      <td class="${m.overdue ? 'bad' : ''}">${esc(m.due)}${m.overdue ? ' (overdue)' : ''}</td><td>${esc(m.title)}${m.note ? `<br><small class="muted">${esc(m.note)}</small>` : ''}</td><td>${esc(m.owner)}</td>
      <td>${esc(p.milestones.find(x => x.id === m.depends)?.title || '')}${m.blocked ? ' <span class="pill partial">waiting</span>' : ''}</td><td>${pill(m.status)}</td>
      <td class="no-print"><button onclick='editMilestone(${JSON.stringify(id)},${JSON.stringify(m.id)})'>Change</button></td></tr>`).join('')}</table>` : '<p class="muted">No milestones yet.</p>'}`;
  ($('#main') || document.body).append(box);
};
async function editMilestone(program, mid) {
  const p = (await get('/api/projects/overview')).find(x => x.id === program);
  const m = p.milestones.find(x => x.id === mid) || { status: 'planned' };
  modal(`<h1>${mid ? 'Change milestone' : 'Add a milestone'}</h1><form id="msf">
    <label>Milestone<input name="title" value="${esc(m.title)}" required maxlength="180"></label>
    <div class="row"><label>Due<input type="date" name="due" value="${esc(m.due)}" required></label><label>Status<select name="status">${['planned', 'active', 'completed'].map(s => `<option ${s === m.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <label>Owner<input name="owner" value="${esc(m.owner)}"></label></div>
    <label>Comes after<select name="depends"><option value="">—</option>${p.milestones.filter(x => x.id !== mid).map(x => `<option value="${esc(x.id)}" ${x.id === m.depends ? 'selected' : ''}>${esc(x.title)} (${esc(x.due)})</option>`).join('')}</select></label>
    <label>Note<input name="note" value="${esc(m.note)}"></label>
    <div class="actions"><button class="primary">Save</button>${mid ? '<button type="button" class="danger" id="msdel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#msf').onsubmit = async e => { e.preventDefault(); await act(() => post('/api/projects/milestone', { ...form($('#msf')), program, id: mid }), 'Saved'); closeModal(); render(); };
  if (mid) $('#msdel').onclick = async () => { if (!confirm('Delete this milestone?')) return; await act(() => post('/api/projects/milestone/delete', { program, id: mid }), 'Deleted'); closeModal(); render(); };
}

// ---------- Strategy ----------
views.strategy = async () => {
  const d = await get('/api/strategy?' + wsq());
  main(`<h1>Strategy<span class="grow"></span><button onclick="window.print()">Print</button><button class="primary" onclick="editObjective()">Add an objective</button></h1>
    <p class="muted">Objectives and the key results that measure them. A key result can read its figure straight from the books, so it is always up to date.</p>
    <h2>Indicators from the books (this year)</h2><div class="grid">${d.kpis.map(k => `<div class="panel" style="margin:0"><small class="muted">${esc(k.label)}</small><div style="font-size:20px;font-weight:600">${fmtKpi(k, k.value)}</div></div>`).join('')}</div>
    <h2>Objectives</h2>${d.objectives.length ? d.objectives.map(o => `<div class="panel"><h2 style="margin-top:0">${esc(o.title)} ${pill(o.status)}<span class="grow"></span><button class="no-print" onclick='editObjective(${JSON.stringify(o.id)})'>Change</button></h2>
      <p class="muted">${o.owner ? `Owner: ${esc(o.owner)} · ` : ''}${esc(o.start || '—')} to ${esc(o.due || '—')} · ${o.progress}% of the way</p>${progressBar(o.progress)}
      ${o.description ? `<p>${esc(o.description)}</p>` : ''}
      ${o.key_results.length ? `<table style="margin-top:10px"><tr><th>Key result</th><th class="n">Start</th><th class="n">Now</th><th class="n">Target</th><th style="width:140px">Progress</th><th>Due</th><th></th></tr>${o.key_results.map(k => `<tr><td>${esc(k.title)}${k.kpi ? ` <small class="muted">(from the books)</small>` : ''}</td>
        <td class="n">${Number(k.start_value).toLocaleString()} ${esc(k.unit)}</td><td class="n">${Number(k.current).toLocaleString()} ${esc(k.unit)}</td><td class="n">${Number(k.target).toLocaleString()} ${esc(k.unit)}</td><td>${progressBar(k.progress)}<small class="muted">${k.progress}%</small></td><td>${esc(k.due)}</td>
        <td class="no-print"><button onclick='editKeyResult(${JSON.stringify(o.id)},${JSON.stringify(k.id)})'>Change</button></td></tr>`).join('')}</table>` : '<p class="muted">No key results yet.</p>'}
      <div class="actions no-print"><button onclick='editKeyResult(${JSON.stringify(o.id)})'>Add a key result</button></div></div>`).join('') : '<p class="muted">No objectives yet.</p>'}`);
};
async function editObjective(id) {
  const o = id ? (await get('/api/strategy?' + wsq())).objectives.find(x => x.id === id) : { status: 'planned' };
  modal(`<h1>${id ? 'Change objective' : 'Add an objective'}</h1><form id="obf"><label>Objective<input name="title" value="${esc(o.title)}" required maxlength="180" placeholder="For example: Build a six-month reserve"></label>
    <div class="row"><label>Owner<input name="owner" value="${esc(o.owner)}"></label><label>Status<select name="status">${['planned', 'active', 'on hold', 'completed'].map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label></div>
    <div class="row"><label>Start<input type="date" name="start" value="${esc(o.start)}"></label><label>Due<input type="date" name="due" value="${esc(o.due)}"></label></div>
    <label>Description<textarea name="description" rows="3">${esc(o.description)}</textarea></label>
    <div class="actions"><button class="primary">Save</button>${id ? '<button type="button" class="danger" id="obdel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#obf').onsubmit = async e => { e.preventDefault(); await act(() => post('/api/strategy/objective', { ...form($('#obf')), id, entity: WS() }), 'Saved'); closeModal(); render(); };
  if (id) $('#obdel').onclick = async () => { if (!confirm('Delete this objective and its key results?')) return; await act(() => post('/api/strategy/objective/delete', { id }), 'Deleted'); closeModal(); render(); };
}
async function editKeyResult(objective, kid) {
  const d = await get('/api/strategy?' + wsq());
  const k = d.objectives.find(o => o.id === objective).key_results.find(x => x.id === kid) || { start_value: 0, kpi: '' };
  modal(`<h1>${kid ? 'Change key result' : 'Add a key result'}</h1><form id="krf"><label>Key result<input name="title" value="${esc(k.title)}" required maxlength="180" placeholder="For example: Cash on hand reaches $60,000"></label>
    <label>Read from the books<select name="kpi" onchange="$('#krcur').hidden=!!this.value"><option value="">No, I'll enter the figure</option>${d.kpis.map(x => `<option value="${x.key}" ${x.key === k.kpi ? 'selected' : ''}>${esc(x.label)} (now ${fmtKpi(x, x.value)})</option>`).join('')}</select></label>
    <div class="row"><label>Start<input type="number" step="any" name="start_value" value="${k.start_value}"></label><label id="krcur" ${k.kpi ? 'hidden' : ''}>Now<input type="number" step="any" name="current" value="${k.kpi ? 0 : (k.current ?? 0)}"></label>
      <label>Target<input type="number" step="any" name="target" value="${k.target ?? ''}" required></label><label>Unit<input name="unit" value="${esc(k.unit)}" placeholder="$, people, %"></label><label>Due<input type="date" name="due" value="${esc(k.due)}"></label></div>
    <div class="actions"><button class="primary">Save</button>${kid ? '<button type="button" class="danger" id="krdel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#krf').onsubmit = async e => { e.preventDefault(); await act(() => post('/api/strategy/key-result', { ...form($('#krf')), objective, id: kid }), 'Saved'); closeModal(); render(); };
  if (kid) $('#krdel').onclick = async () => { if (!confirm('Delete this key result?')) return; await act(() => post('/api/strategy/key-result/delete', { objective, id: kid }), 'Deleted'); closeModal(); render(); };
}

// ---------- SOPs and workflows ----------
views.sops = async () => {
  const list = await get('/api/sops?' + wsq());
  main(`<h1>SOPs and Workflows<span class="grow"></span><button onclick="window.print()">Print</button><button class="primary" onclick="editSop()">Add</button></h1>
    <p class="muted">The register of standard operating procedures and workflows. Each one is a note in the corporate kit (SOPs and Workflows). Changing an approved one raises its version.</p>
    ${list.length ? `<table><tr><th>No.</th><th>Title</th><th>Kind</th><th>Owner</th><th>Version</th><th>Status</th><th>Review by</th><th></th></tr>${list.map(x => `<tr class="${x.status === 'retired' ? 'void' : ''}"><td>${esc(x.number)}</td><td>${esc(x.title)}</td><td>${x.kind === 'sop' ? 'SOP' : 'Workflow'}</td><td>${esc(x.owner)}</td><td>${x.version}</td>
      <td>${pill(x.status)}${x.approved ? ` <small class="muted">${esc(x.approved)}</small>` : ''}</td><td class="${x.overdue ? 'bad' : ''}">${esc(x.review_by)}${x.overdue ? ' (due)' : ''}</td>
      <td class="no-print" style="white-space:nowrap"><button onclick='viewSop(${JSON.stringify(x.id)})'>Open</button> <button onclick='editSop(${JSON.stringify(x.id)})'>Change</button></td></tr>`).join('')}</table>` : '<p class="muted">None yet.</p>'}`);
};
async function viewSop(id) {
  const x = (await get('/api/sops?' + wsq())).find(y => y.id === id);
  modal(`<h1>${x.kind === 'sop' ? 'Standard Operating Procedure' : 'Workflow'}: ${esc(x.title)}</h1><p class="muted">${x.number ? esc(x.number) + ' · ' : ''}Version ${x.version} · ${esc(x.status)}${x.approved ? ' ' + esc(x.approved) : ''}${x.owner ? ' · Owner ' + esc(x.owner) : ''}${x.review_by ? ' · Review by ' + esc(x.review_by) : ''}</p>
    ${x.purpose ? `<h2>Purpose</h2><p>${esc(x.purpose)}</p>` : ''}<h2>${x.kind === 'sop' ? 'Steps' : 'Stages'}</h2><ol>${x.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <div class="actions"><button onclick="window.print()">Print</button><button onclick="closeModal()">Close</button></div>`);
}
async function editSop(id) {
  const x = id ? (await get('/api/sops?' + wsq())).find(y => y.id === id) : { kind: 'sop', status: 'draft', steps: [] };
  modal(`<h1>${id ? 'Change' : 'Add an SOP or workflow'}</h1><form id="sof">
    <div class="row"><label>Kind<select name="kind"><option value="sop" ${x.kind === 'sop' ? 'selected' : ''}>Standard operating procedure</option><option value="workflow" ${x.kind === 'workflow' ? 'selected' : ''}>Workflow</option></select></label>
      <label>Number<input name="number" value="${esc(x.number)}" placeholder="SOP-01"></label><label>Status<select name="status">${['draft', 'approved', 'retired'].map(s => `<option ${s === x.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label></div>
    <label>Title<input name="title" value="${esc(x.title)}" required maxlength="180"></label>
    <div class="row"><label>Owner<input name="owner" value="${esc(x.owner)}"></label><label>Review by<input type="date" name="review_by" value="${esc(x.review_by)}"></label></div>
    <label>Purpose<textarea name="purpose" rows="2">${esc(x.purpose)}</textarea></label>
    <label>Steps, one per line<textarea name="steps" rows="8" required>${esc(x.steps.join('\n'))}</textarea></label>
    <div class="actions"><button class="primary">Save</button>${id && x.status !== 'approved' ? '<button type="button" class="danger" id="sodel">Delete</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#sof').onsubmit = async e => { e.preventDefault(); await act(() => post('/api/sops', { ...form($('#sof')), id, entity: WS() }), 'Saved'); closeModal(); render(); };
  if ($('#sodel')) $('#sodel').onclick = async () => { if (!confirm('Delete this procedure?')) return; await act(() => post('/api/sops/delete', { id }), 'Deleted'); closeModal(); render(); };
}

// ---------- Purchase orders ----------
const PO_PILL = { draft: 'draft', ordered: 'open', received: 'paid', cancelled: 'void' };
views.purchasing = async () => {
  const d = await get('/api/purchasing?' + wsq());
  main(`<h1>Purchase Orders<span class="grow"></span><button class="primary" onclick="editPO()">Raise an order</button></h1>
    <p class="muted">Order stock from a supplier. When the delivery arrives, Receive adds it to inventory and posts it to the books, as a purchase does.</p>
    ${d.suggestions.length ? `<div class="panel warn"><strong>${d.suggestions.length} item${d.suggestions.length > 1 ? 's are' : ' is'} at or below the reorder level.</strong>
      <table><tr><th>Item</th><th>Location</th><th class="n">On hand</th><th class="n">Reorder at</th><th class="n">Suggested</th></tr>${d.suggestions.map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.location)}</td><td class="n">${s.on_hand} ${esc(s.unit)}</td><td class="n">${s.reorder_level}</td><td class="n">${s.qty} ${esc(s.unit)}</td></tr>`).join('')}</table>
      <div class="actions"><button class="primary" onclick="editPO(null,true)">Raise an order for these</button></div></div>` : ''}
    ${d.orders.length ? `<table><tr><th>No.</th><th>Supplier</th><th>Date</th><th>Needed by</th><th class="n">Total</th><th>Status</th><th></th></tr>${d.orders.map(p => `<tr class="${p.status === 'cancelled' ? 'void' : ''}"><td>${esc(p.number)}</td><td>${esc(p.supplier)}</td><td>${esc(p.date)}</td><td>${esc(p.due)}</td><td class="n">${money(p.total)}</td>
      <td><span class="pill ${PO_PILL[p.status]}">${esc(p.status)}</span>${p.received ? ` <small class="muted">${esc(p.received)}</small>` : ''}</td><td class="no-print" style="white-space:nowrap"><button onclick='viewPO(${JSON.stringify(p.id)})'>Open</button>
      ${p.status === 'draft' ? ` <button onclick='editPO(${JSON.stringify(p.id)})'>Change</button> <button class="primary" onclick='poStatus(${JSON.stringify(p.id)},"ordered")'>Mark ordered</button>` : ''}
      ${p.status === 'ordered' ? ` <button class="primary" onclick='receivePO(${JSON.stringify(p.id)})'>Receive</button>` : ''}
      ${['draft', 'ordered'].includes(p.status) ? ` <button class="danger" onclick='poStatus(${JSON.stringify(p.id)},"cancelled")'>Cancel</button>` : ''}</td></tr>`).join('')}</table>` : '<p class="muted">No purchase orders yet.</p>'}`);
};
async function editPO(id, fromSuggestions) {
  const [d, inv] = await Promise.all([get('/api/purchasing?' + wsq()), get('/api/inventory')]);
  const items = (Array.isArray(inv) ? inv : inv.items || []).filter(i => (i.entity || 'main') === WS());
  if (!items.length) return toast('This workspace has no inventory items yet. Add them in Inventory first.', true);
  const p = id ? d.orders.find(x => x.id === id) : { lines: fromSuggestions ? d.suggestions.map(s => ({ item: s.item, qty: s.qty, unit_cost: s.unit_cost })) : [{}] };
  const line = (l = {}) => `<div class="row poline"><label>Item<select name="item"><option value="">—</option>${items.map(i => `<option value="${esc(i.id)}" ${i.id === l.item ? 'selected' : ''}>${esc(i.name)} (${esc(i.location || 'General')}, ${esc(i.unit)})</option>`).join('')}</select></label>
    <label>Quantity<input type="number" step="any" min="0" name="qty" value="${l.qty ?? ''}"></label><label>Unit price<input type="number" step="0.01" min="0" name="unit_cost" value="${l.unit_cost ?? ''}"></label></div>`;
  modal(`<h1>${id ? 'Change ' + esc(p.number) : 'Raise a purchase order'}</h1><form id="pof">
    <div class="row"><label>Supplier<input name="supplier" value="${esc(p.supplier)}" required></label><label>Date<input type="date" name="date" value="${esc(p.date || S.today)}"></label><label>Needed by<input type="date" name="due" value="${esc(p.due)}"></label></div>
    <div id="polines">${p.lines.map(line).join('')}</div><div class="actions"><button type="button" id="poadd">Add a line</button></div>
    <label>Note<textarea name="note" rows="2">${esc(p.note)}</textarea></label>
    <div class="actions"><button class="primary">Save as draft</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#poadd').onclick = () => $('#polines').insertAdjacentHTML('beforeend', line());
  $('#pof').onsubmit = async e => {
    e.preventDefault(); const v = form($('#pof'));
    const lines = $$('#pof .poline').map(r => ({ item: r.querySelector('[name=item]').value, qty: Number(r.querySelector('[name=qty]').value), unit_cost: r.querySelector('[name=unit_cost]').value === '' ? undefined : Number(r.querySelector('[name=unit_cost]').value) })).filter(l => l.item);
    await act(() => post('/api/purchasing', { id, supplier: v.supplier, date: v.date, due: v.due, note: v.note, lines, entity: WS() }), 'Saved'); closeModal(); render();
  };
}
async function viewPO(id) {
  const p = (await get('/api/purchasing?' + wsq())).orders.find(x => x.id === id);
  modal(`<h1>Purchase order ${esc(p.number)}</h1><p><strong>Supplier:</strong> ${esc(p.supplier)} · <strong>Date:</strong> ${esc(p.date)}${p.due ? ` · <strong>Needed by:</strong> ${esc(p.due)}` : ''} · <span class="pill ${PO_PILL[p.status]}">${esc(p.status)}</span>${p.received ? ` received ${esc(p.received)}` : ''}</p>
    <table><tr><th>Item</th><th class="n">Quantity</th><th class="n">Unit price</th><th class="n">Amount</th></tr>${p.lines.map(l => `<tr><td>${esc(l.name)}</td><td class="n">${l.qty} ${esc(l.unit)}</td><td class="n">${money(l.unit_cost)}</td><td class="n">${money(l.qty * l.unit_cost)}</td></tr>`).join('')}
    <tr><th colspan="3">Total</th><th class="n">${money(p.total)}</th></tr></table>${p.note ? `<p>${esc(p.note)}</p>` : ''}
    <div class="actions"><button onclick="window.print()">Print</button><button onclick="closeModal()">Close</button></div>`);
}
async function poStatus(id, status) {
  if (status === 'cancelled' && !confirm('Cancel this purchase order?')) return;
  await act(() => post('/api/purchasing/status', { id, status }), status === 'ordered' ? 'Marked as ordered' : 'Cancelled'); render();
}
function receivePO(id) {
  modal(`<h1>Receive the delivery</h1><form id="rcf"><p class="muted">Every line is added to inventory as purchased, and posted to the books at each item's unit cost.</p>
    <label>Date received<input type="date" name="date" value="${esc(S.today)}" required></label>
    <div class="actions"><button class="primary">Receive</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#rcf').onsubmit = async e => { e.preventDefault(); await act(() => post('/api/purchasing/receive', { id, date: form($('#rcf')).date }), 'Received into inventory'); closeModal(); render(); };
}
