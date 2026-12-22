// ---------- Organizational chart ----------
// Boxes, lines and frames placed by hand and kept in the vault (one note per corporation). Each box shows the officers
// who hold it (their office is the box's name) and the officers whose Reports to names it. Clicking a box opens its
// wiki note in Obsidian; clicking an officer opens their profile page. In Edit mode boxes and officers can be dragged:
// moving an officer asks first, changes only their Reports to, and can be undone.
const OC = { chart: null, officers: [], editing: false, history: [], last: '' };
const ocKey = s => String(s || '').trim().toLowerCase();
const ocGrid = v => Math.round(v / 10) * 10;
const ocVaultName = () => String(S.config?.vault || '').split(/[\\/]/).filter(Boolean).pop() || '';
const ocWiki = link => /^(https?:|obsidian:|#\/)/.test(link) ? link : `obsidian://open?vault=${encodeURIComponent(ocVaultName())}&file=${encodeURIComponent(String(link).replace(/^~\//, '').replace(/\.md$/i, ''))}`;
const ocNames = b => [b.label, ...String(b.match || '').split(',')].map(ocKey).filter(Boolean);

// The officers that fill a box (their office is its name) and those that report to it.
function ocPlace() {
  const boxes = OC.chart.boxes.filter(b => b.kind !== 'frame' && b.kind !== 'label'), holders = new Map(), reports = new Map(), placed = new Set();
  for (const b of boxes) { holders.set(b.id, []); reports.set(b.id, []); }
  const byName = new Map(); for (const b of boxes) for (const n of ocNames(b)) if (!byName.has(n)) byName.set(n, b);
  for (const o of OC.officers) { const b = byName.get(ocKey(o.title)); if (b) { holders.get(b.id).push(o); placed.add(o.id); } }
  for (const o of OC.officers) {
    if (placed.has(o.id)) continue;
    const k = ocKey(o.reports_to); if (!k) continue;
    let b = byName.get(k);
    if (!b) { const h = OC.officers.find(x => placed.has(x.id) && x !== o && (ocKey(x.display) === k || ocKey(`${x.title} ${x.display}`) === k)); if (h) b = boxes.find(bx => holders.get(bx.id).includes(h)); }
    if (b) { reports.get(b.id).push(o); placed.add(o.id); }
  }
  return { holders, reports, unplaced: OC.officers.filter(o => !placed.has(o.id)) };
}

const ocChip = o => `<a class="ochip" data-officer="${esc(o.id)}" href="#/officer/${encodeURIComponent(o.id)}" draggable="false"><strong>${esc(o.title)}</strong> ${esc(o.display || '')}</a>`;

function ocBoxHtml(b, place) {
  const style = `left:${b.x}px;top:${b.y}px;width:${b.w}px;${b.kind === 'frame' ? `height:${b.h}px;` : ''}`;
  const edit = OC.editing ? `<button class="oc-ed no-print" data-edit="${esc(b.id)}" title="Change this box">✎</button><span class="oc-rs no-print" data-resize="${esc(b.id)}" title="Drag to resize"></span>` : '';
  if (b.kind === 'frame') return `<div class="obox frame" data-box="${esc(b.id)}" style="${style}"><div class="oc-ftitle">${b.link ? `<a href="${esc(ocWiki(b.link))}" draggable="false">${esc(b.label)}</a>` : esc(b.label)}</div>${edit}</div>`;
  if (b.kind === 'label') return `<div class="obox olabel" data-box="${esc(b.id)}" style="${style}">${esc(b.label)}${edit}</div>`;
  const hold = place.holders.get(b.id) || [], rep = place.reports.get(b.id) || [];
  const title = b.link ? `<a class="oc-title" href="${esc(ocWiki(b.link))}" draggable="false" title="Open its wiki note">${esc(b.label)}</a>` : `<span class="oc-title">${esc(b.label)}</span>`;
  const status = b.status || (b.kind === 'office' && !hold.length ? 'Not yet filled' : '');
  return `<div class="obox ${b.kind}" data-box="${esc(b.id)}" style="${style}">${title}
    ${b.sub ? b.sub.split('\n').map(l => `<div class="oc-sub">${esc(l)}</div>`).join('') : ''}
    ${hold.map(o => `<a class="oc-holder" data-officer="${esc(o.id)}" href="#/officer/${encodeURIComponent(o.id)}" draggable="false">${esc(o.display || '—')}</a>`).join('')}
    ${status ? `<div class="oc-status">${esc(status)}</div>` : ''}
    ${rep.length ? `<div class="oc-reports">${rep.map(ocChip).join('')}</div>` : ''}${edit}</div>`;
}

// Lines are drawn after the boxes are laid out, from their real sizes.
function ocDrawLines() {
  const cv = $('#ocanvas'); if (!cv) return;
  const r0 = cv.getBoundingClientRect(), R = id => { const el = cv.querySelector(`[data-box="${CSS.escape(id)}"]`); if (!el) return null; const r = el.getBoundingClientRect(); const x = r.left - r0.left, y = r.top - r0.top; return { l: x, t: y, r: x + r.width, b: y + r.height, cx: x + r.width / 2, cy: y + r.height / 2 }; };
  let W = 0, H = 0; cv.querySelectorAll('.obox').forEach(el => { const r = el.getBoundingClientRect(); W = Math.max(W, r.right - r0.left); H = Math.max(H, r.bottom - r0.top); });
  cv.style.width = Math.max(W + 40, 600) + 'px'; cv.style.height = Math.max(H + 40, 300) + 'px';
  const paths = OC.chart.lines.map(l => {
    const a = R(l.from), b = R(l.to); if (!a || !b) return '';
    let d, lx = 0, ly = 0;
    if (l.route === 'indent') { const x = a.l + 14; d = `M${x} ${a.b}V${b.cy}H${b.l}`; }
    else if (l.route === 'bracket') { const x = Math.min(a.l, b.l) - 28; d = `M${a.l} ${a.cy}H${x}V${b.cy}H${b.l}`; lx = x + 8; ly = b.cy - 10; }
    else if (a.t < b.b && b.t < a.b) { const y = (Math.max(a.t, b.t) + Math.min(a.b, b.b)) / 2; d = b.l >= a.r ? `M${a.r} ${y}H${b.l}` : `M${a.l} ${y}H${b.r}`; }
    else {
      const [p, c] = b.t >= a.b ? [a, b] : [b, a];
      const ol = Math.max(p.l, c.l), or = Math.min(p.r, c.r);
      if (or - ol > 40) { const x = (ol + or) / 2; d = `M${x} ${p.b}V${c.t}`; }
      else { const y = (p.b + c.t) / 2; d = `M${p.cx} ${p.b}V${y}H${c.cx}V${c.t}`; }
    }
    if (!lx) { lx = (a.cx + b.cx) / 2 + 6; ly = (Math.max(a.b, b.b) + Math.min(a.t, b.t)) / 2; }
    return `<path d="${d}" class="${l.style === 'dashed' ? 'dash' : ''} ${l.route === 'bracket' ? 'bracket' : ''}"/>${l.label ? `<text x="${lx}" y="${ly}">${esc(l.label)}</text>` : ''}`;
  }).join('');
  $('#oclines').setAttribute('width', cv.style.width); $('#oclines').setAttribute('height', cv.style.height);
  $('#oclines').innerHTML = paths;
}

views.orgchart = async () => {
  const [chart, officers] = await Promise.all([get('/api/orgchart?entity=' + encodeURIComponent(WS())), get('/api/officers')]);
  OC.chart = chart; OC.officers = officers.filter(o => o.current && o.entity === WS());
  ocRender();
};

function ocRender() {
  const place = ocPlace(), c = OC.chart, mayEdit = ME().role !== 'member';
  const frames = c.boxes.filter(b => b.kind === 'frame'), rest = c.boxes.filter(b => b.kind !== 'frame');
  main(`<h1>${esc(c.title || 'Organizational Chart')}<span class="grow"></span>
      ${mayEdit ? `<button class="no-print ${OC.editing ? 'primary' : ''}" onclick="ocToggle()">${OC.editing ? 'Done editing' : 'Edit'}</button>` : ''}
      <button onclick="window.print()">Print</button><a class="btn no-print" href="#/officers">Officers and Directors</a></h1>
    ${OC.editing ? `<div class="panel no-print oc-bar"><button onclick="ocAdd()">Add box</button>
      ${OC.history.length ? `<button onclick="ocUndo()">Undo</button>` : ''}<span class="muted">${esc(OC.last || 'Drag a box to move it, or an officer onto another box to change who they report to.')}</span></div>` : ''}
    ${c.boxes.length ? `<div class="oc-wrap"><div id="ocanvas" class="${OC.editing ? 'editing' : ''}">
      ${frames.map(b => ocBoxHtml(b, place)).join('')}<svg id="oclines"></svg>${rest.map(b => ocBoxHtml(b, place)).join('')}</div></div>`
      : `<div class="panel"><p>No chart has been drawn for ${esc(wsName() || 'this organization')} yet.</p>${mayEdit ? `<div class="actions"><button class="primary" onclick="ocStart()">Start from the officers</button><button onclick="OC.editing=true;ocAdd()">Add a box</button></div>` : ''}</div>`}
    ${OC.editing && place.unplaced.length ? `<div class="panel no-print"><h2 style="margin-top:0">Not on the chart</h2><p class="muted">Their office is not a box here and their Reports to names none. Drag one onto a box.</p><div class="oc-reports">${place.unplaced.map(ocChip).join('')}</div></div>` : ''}`);
  if (c.boxes.length) { ocDrawLines(); if (OC.editing) ocWire(); }
}

function ocToggle() { OC.editing = !OC.editing; OC.last = ''; ocRender(); }

async function ocUndo() {
  const h = OC.history.pop(); if (!h) return;
  if (h.kind === 'chart') { const s = JSON.parse(h.snap); OC.chart = await act(() => post('/api/orgchart', { entity: WS(), title: OC.chart.title, boxes: s.boxes, lines: s.lines })); OC.last = 'Undone.'; }
  else { await act(() => post(`/api/officers/${encodeURIComponent(h.id)}/reports-to`, { reports_to: h.before })); OC.officers.find(o => o.id === h.id).reports_to = h.before; OC.last = `Undone: ${h.name} reports to ${h.before || 'no one'} again.`; }
  ocRender();
}

// Dragging: boxes move on a 10-pixel grid; the corner handle resizes; an officer dropped on another box is asked about first.
function ocWire() {
  const cv = $('#ocanvas');
  cv.querySelectorAll('[data-edit]').forEach(el => el.onclick = e => { e.preventDefault(); e.stopPropagation(); ocEdit(el.dataset.edit); });
  cv.onpointerdown = e => {
    if (e.button !== 0 || e.target.closest('[data-edit]')) return;
    const rs = e.target.closest('[data-resize]'), chip = e.target.closest('.ochip'), boxEl = e.target.closest('[data-box]');
    if (chip) return ocDragOfficer(e, chip);
    if (!boxEl) return;
    const b = OC.chart.boxes.find(x => x.id === boxEl.dataset.box), sx = e.clientX, sy = e.clientY, ox = b.x, oy = b.y, ow = b.w, oh = b.h;
    let moved = false;
    const mv = ev => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy; if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return; moved = true;
      if (rs) { b.w = Math.max(80, ocGrid(ow + dx)); boxEl.style.width = b.w + 'px'; if (b.kind === 'frame') { b.h = Math.max(60, ocGrid(oh + dy)); boxEl.style.height = b.h + 'px'; } }
      else { b.x = Math.max(0, ocGrid(ox + dx)); b.y = Math.max(0, ocGrid(oy + dy)); boxEl.style.left = b.x + 'px'; boxEl.style.top = b.y + 'px'; }
      ocDrawLines();
    };
    const up = () => {
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up);
      if (!moved) return;
      cv.dataset.dragged = '1';
      const nx = b.x, ny = b.y, nw = b.w, nh = b.h; b.x = ox; b.y = oy; b.w = ow; b.h = oh;
      const snap = JSON.stringify({ boxes: OC.chart.boxes, lines: OC.chart.lines }); b.x = nx; b.y = ny; b.w = nw; b.h = nh;
      OC.history.push({ kind: 'chart', snap });
      act(() => post('/api/orgchart', { entity: WS(), title: OC.chart.title, boxes: OC.chart.boxes, lines: OC.chart.lines })).then(r => { OC.chart = r; OC.last = `${rs ? 'Resized' : 'Moved'} ${b.label || 'the box'}.`; ocRender(); });
    };
    e.preventDefault(); addEventListener('pointermove', mv); addEventListener('pointerup', up);
  };
  // A click that ends a drag does not open the link underneath.
  cv.onclick = e => { if (cv.dataset.dragged) { e.preventDefault(); delete cv.dataset.dragged; } };
}

function ocDragOfficer(e, chip) {
  const o = OC.officers.find(x => x.id === chip.dataset.officer); if (!o) return;
  const sx = e.clientX, sy = e.clientY; let ghost = null, over = null;
  const mv = ev => {
    if (!ghost && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 6) return;
    if (!ghost) { ghost = chip.cloneNode(true); ghost.classList.add('oc-ghost'); document.body.appendChild(ghost); }
    ghost.style.left = ev.clientX + 8 + 'px'; ghost.style.top = ev.clientY + 8 + 'px';
    ghost.style.display = 'none'; const el = document.elementFromPoint(ev.clientX, ev.clientY); ghost.style.display = '';
    const b = el && el.closest('#ocanvas [data-box]'); const t = b && !b.classList.contains('frame') && !b.classList.contains('olabel') ? b : null;
    if (over !== t) { over?.classList.remove('oc-drop'); over = t; over?.classList.add('oc-drop'); }
  };
  const up = () => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', up);
    if (!ghost) return;
    ghost.remove(); over?.classList.remove('oc-drop'); const cv = $('#ocanvas'); if (cv) cv.dataset.dragged = '1';
    document.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); }, { capture: true, once: true });
    if (!over) return;
    const b = OC.chart.boxes.find(x => x.id === over.dataset.box); if (!b) return;
    if (ocKey(o.title) && ocNames(b).includes(ocKey(o.title))) return toast(`${o.display} already holds ${b.label}.`);
    if (ocKey(o.reports_to) === ocKey(b.label)) return toast(`${o.display} already reports to ${b.label}.`);
    modal(`<h1>Move ${esc(o.display || o.title)}?</h1>
      <p><strong>${esc(o.title)}</strong> will report to <strong>${esc(b.label)}</strong>.</p>
      <p class="muted">Only the Reports to line of their officer page changes, from “${esc(o.reports_to || 'none')}” to “${esc(b.label)}”. Their office, commission and the rest of their page stay as they are. Undo puts it back.</p>
      <div class="actions"><button class="primary" id="ocmv">Move</button><button onclick="closeModal()">Cancel</button></div>`);
    $('#ocmv').onclick = async () => {
      const r = await act(() => post(`/api/officers/${encodeURIComponent(o.id)}/reports-to`, { reports_to: b.label }));
      closeModal(); OC.history.push({ kind: 'officer', id: o.id, before: r.before, name: o.display || o.title });
      o.reports_to = r.reports_to; OC.last = `${o.display || o.title} now reports to ${b.label}.`; ocRender();
    };
  };
  e.preventDefault(); addEventListener('pointermove', mv); addEventListener('pointerup', up);
}

const OC_KINDS = [['office', 'Office (shows who holds it)'], ['council', 'Council, tier or body'], ['entity', 'Entity, trust or company'], ['frame', 'Frame around a group'], ['label', 'Words only']];
const OC_ROUTES = [['auto', 'Straight or elbow'], ['indent', 'Indented list'], ['bracket', 'Bracket on the left']];

function ocAdd() {
  const wrap = $('.oc-wrap'), x = ocGrid((wrap?.scrollLeft || 0) + 40), y = ocGrid((wrap?.scrollTop || 0) + 40);
  let n = OC.chart.boxes.length + 1; while (OC.chart.boxes.some(b => b.id === `box-${n}`)) n++;
  ocEdit(null, { id: `box-${n}`, kind: 'office', label: '', sub: '', status: '', x, y, w: 240, h: 300, link: '', match: '' });
}

function ocEdit(id, fresh) {
  const c = OC.chart, b = fresh || c.boxes.find(x => x.id === id); if (!b) return;
  const others = c.boxes.filter(x => x.id !== b.id && x.kind !== 'label');
  const mine = c.lines.filter(l => l.from === b.id || l.to === b.id);
  const lbl = x => esc(x.label || x.id);
  const opt = (list, v) => list.map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${t}</option>`).join('');
  modal(`<h1>${fresh ? 'Add a box' : 'Change this box'}</h1><form id="ocf">
    <div class="row"><label>Name<input name="label" value="${esc(b.label)}" required></label><label>Kind<select name="kind">${opt(OC_KINDS, b.kind)}</select></label></div>
    <label>Lines beneath the name<textarea name="sub" rows="2">${esc(b.sub)}</textarea></label>
    <div class="row"><label>Status (left empty, a vacant office shows Not yet filled)<input name="status" value="${esc(b.status)}"></label></div>
    <div class="row"><label>Wiki note<input name="link" id="oclink" value="${esc(b.link)}" placeholder="Path of the note in the vault"></label><div class="fit"><button type="button" onclick="ocFind()">Find a note</button></div></div>
    <div id="ocfound"></div>
    <label>Other names officers use for it in Reports to, separated by commas<input name="match" value="${esc(b.match)}"></label>
    <div class="row"><label>Width<input name="w" type="number" step="10" value="${b.w}"></label><label>Height (frames)<input name="h" type="number" step="10" value="${b.h || 300}"></label></div>
    <h2>Lines</h2>
    ${mine.map(l => { const other = c.boxes.find(x => x.id === (l.from === b.id ? l.to : l.from)); return `<div class="row oc-lrow" data-line="${esc(l.id)}"><div>${l.from === b.id ? 'To' : 'From'} <strong>${lbl(other || { id: '?' })}</strong></div>
      <label>Look<select name="style">${opt([['solid', 'Solid'], ['dashed', 'Dashed']], l.style)}</select></label><label>Path<select name="route">${opt(OC_ROUTES, l.route)}</select></label>
      <label>Words on the line<input name="llabel" value="${esc(l.label)}"></label><div class="fit"><label class="check"><input type="checkbox" name="drop"> Remove</label></div></div>`; }).join('') || '<p class="muted">No lines yet.</p>'}
    <div class="row"><label>Add a line to<select name="newto"><option value="">—</option>${others.map(x => `<option value="${esc(x.id)}">${lbl(x)}</option>`).join('')}</select></label>
      <label>Look<select name="newstyle">${opt([['solid', 'Solid'], ['dashed', 'Dashed']], 'solid')}</select></label><label>Path<select name="newroute">${opt(OC_ROUTES, 'auto')}</select></label><label>Words on the line<input name="newlabel"></label></div>
    <div class="actions"><button class="primary">Save</button><button type="button" onclick="closeModal()">Cancel</button>${fresh ? '' : '<span class="grow"></span><button type="button" id="ocdel">Remove this box</button>'}</div></form>`);
  $('#ocf').onsubmit = async e => {
    e.preventDefault();
    const f = form($('#ocf'));
    const nb = { ...b, label: f.label.trim(), kind: f.kind, sub: f.sub, status: f.status.trim(), link: f.link.trim(), match: f.match.trim(), w: Number(f.w) || b.w, h: Number(f.h) || b.h };
    let lines = c.lines.slice();
    $('#ocf').querySelectorAll('.oc-lrow').forEach(row => {
      const i = lines.findIndex(l => l.id === row.dataset.line); if (i < 0) return;
      if (row.querySelector('[name=drop]').checked) { lines.splice(i, 1); return; }
      lines[i] = { ...lines[i], style: row.querySelector('[name=style]').value, route: row.querySelector('[name=route]').value, label: row.querySelector('[name=llabel]').value.trim() };
    });
    if (f.newto) { let n = lines.length + 1; while (lines.some(l => l.id === `line-${n}`)) n++; lines.push({ id: `line-${n}`, from: f.newto, to: b.id, style: f.newstyle, route: f.newroute, label: f.newlabel.trim() }); }
    const before = JSON.stringify({ boxes: c.boxes, lines: c.lines });
    c.boxes = fresh ? [...c.boxes, nb] : c.boxes.map(x => x.id === b.id ? nb : x); c.lines = lines;
    closeModal(); OC.history.push({ kind: 'chart', snap: before });
    OC.chart = await act(() => post('/api/orgchart', { entity: WS(), title: c.title, boxes: c.boxes, lines: c.lines }));
    OC.editing = true; OC.last = `${fresh ? 'Added' : 'Saved'} ${nb.label}.`; ocRender();
  };
  if (!fresh) $('#ocdel').onclick = async () => {
    if (!confirm(`Remove ${b.label || 'this box'} and its lines from the chart? Officers are not changed. Undo brings it back.`)) return;
    const before = JSON.stringify({ boxes: c.boxes, lines: c.lines });
    c.boxes = c.boxes.filter(x => x.id !== b.id); c.lines = c.lines.filter(l => l.from !== b.id && l.to !== b.id);
    closeModal(); OC.history.push({ kind: 'chart', snap: before });
    OC.chart = await act(() => post('/api/orgchart', { entity: WS(), title: c.title, boxes: c.boxes, lines: c.lines }));
    OC.last = `Removed ${b.label}.`; ocRender();
  };
}

async function ocFind() {
  const q = $('#oclink').value.trim() || $('#ocf [name=label]').value.trim(); if (!q) return;
  const r = await act(() => get('/api/vault/search?q=' + encodeURIComponent(q)));
  $('#ocfound').innerHTML = r.results.slice(0, 12).map(x => `<div><a href="#" data-p="${esc(x.path)}">${esc(x.name)}</a> <small class="muted">${esc(x.path)}</small></div>`).join('') || '<p class="muted">No note found.</p>';
  $('#ocfound').querySelectorAll('[data-p]').forEach(a => a.onclick = e => { e.preventDefault(); $('#oclink').value = a.dataset.p; $('#ocfound').innerHTML = ''; });
}

// A first chart from the officers' own Reports to lines: one row for each level.
async function ocStart() {
  const all = OC.officers, by = t => all.find(x => ocKey(x.title) === ocKey(t) || ocKey(x.display) === ocKey(t));
  const boxes = [], lines = [], idOf = new Map(), level = new Map();
  const depth = (o, seen = new Set()) => { if (level.has(o.id)) return level.get(o.id); const p = by(o.reports_to); const d = p && p !== o && !seen.has(p.id) ? depth(p, new Set([...seen, o.id])) + 1 : (o.reports_to ? 1 : 0); level.set(o.id, d); return d; };
  all.forEach(o => depth(o));
  const tops = [...new Set(all.filter(o => !by(o.reports_to) && o.reports_to).map(o => o.reports_to.trim()))];
  tops.forEach((t, i) => { const id = `box-${boxes.length + 1}`; boxes.push({ id, kind: 'council', label: t, sub: '', status: '', x: 40 + i * 280, y: 40, w: 240, h: 0, link: '', match: '' }); idOf.set(ocKey(t), id); });
  const rows = new Map(); for (const o of all) { const d = level.get(o.id); if (!rows.has(d)) rows.set(d, []); rows.get(d).push(o); }
  for (const [d, list] of [...rows].sort((a, b) => a[0] - b[0])) list.forEach((o, i) => { const id = `box-${boxes.length + 1}`; boxes.push({ id, kind: 'office', label: o.title, sub: '', status: '', x: 40 + i * 280, y: 40 + d * 160, w: 240, h: 0, link: '', match: '' }); idOf.set(o.id, id); });
  for (const o of all) { const p = by(o.reports_to); const from = p ? idOf.get(p.id) : idOf.get(ocKey(o.reports_to)); if (from && from !== idOf.get(o.id)) lines.push({ id: `line-${lines.length + 1}`, from, to: idOf.get(o.id), style: 'solid', route: 'auto', label: '' }); }
  OC.chart = await act(() => post('/api/orgchart', { entity: WS(), title: 'Organizational Chart', boxes, lines }));
  OC.editing = true; OC.last = 'Started from the officers. Drag the boxes where they belong.'; ocRender();
}

window.addEventListener('resize', () => { if ($('#ocanvas')) ocDrawLines(); });
