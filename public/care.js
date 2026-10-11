// DRMA™ care log: visits, calls, letters, counseling and prayer requests for each person, with follow-ups.
// Shares helpers and state (S) with app.js and modules.js.

const careRows = (list, withPerson = true) => list.length ? `<table><tr><th>Date</th>${withPerson ? '<th>Person</th>' : ''}<th>Kind</th><th>Summary</th><th>By</th><th>Follow up</th></tr>
  ${list.map(e => `<tr class="click" onclick='editCare(${JSON.stringify(e.id)})'><td>${esc(e.date)}</td>${withPerson ? `<td><a href="#/person/${encodeURIComponent(e.contact)}" onclick="event.stopPropagation()">${esc(contactName(e.contact))}</a></td>` : ''}
    <td>${esc(e.kind)}${e.private ? ' <span class="pill void">confidential</span>' : ''}</td><td>${esc(e.summary)}</td><td>${esc(e.by)}</td>
    <td>${e.follow_up ? `${esc(e.follow_up)} ${e.done ? '<span class="pill paid">done</span>' : `<button class="small" onclick='event.stopPropagation(); careDone(${JSON.stringify(e.id)})'>Mark done</button>`}` : ''}</td></tr>`).join('')}</table>` : '<p class="muted">Nothing recorded yet.</p>';

views.care = async () => {
  const d = await get('/api/care');
  main(`<h1>Care Log<span class="grow"></span><button onclick="window.print()">Print</button><button onclick="pullPrayers()" title="Prayer requests sent in the members app on your website">Get app prayer requests</button><button class="primary" onclick="editCare()">Add entry</button></h1>
    <p class="muted">Visits, calls, letters, counseling and prayer requests, each saved as a note linked to the person${S.config.layout === 'numbered' ? ' in 004 / 43 / 437. PASTORAL CARE' : ''}. Keep this folder confidential; mark sensitive entries confidential so they are flagged.</p>
    <h2>Follow-ups</h2>${d.followUps.length ? `<table><tr><th>Due</th><th>Person</th><th>About</th><th></th></tr>${d.followUps.map(e => `<tr><td class="${e.overdue ? 'bad' : e.soon ? 'warn' : ''}">${esc(e.follow_up)}${e.overdue ? ' (overdue)' : ''}</td>
      <td><a href="#/person/${encodeURIComponent(e.contact)}">${esc(contactName(e.contact))}</a></td><td>${esc(e.kind)}: ${esc(e.summary)}</td><td class="right"><button class="small" onclick='careDone(${JSON.stringify(e.id)})'>Mark done</button></td></tr>`).join('')}</table>` : '<p class="muted">No follow-ups due.</p>'}
    <h2>All entries</h2>${careRows(d.entries)}`);
};

async function drawPersonCare(id) {
  const el = $('#care-list'); if (!el) return;
  const d = await get(`/api/care?contact=${encodeURIComponent(id)}`);
  if ($('#care-list')) $('#care-list').innerHTML = careRows(d.entries, false);
}

async function editCare(id, contact) {
  const d = await get('/api/care');
  const e = id ? d.entries.find(x => x.id === id) : { date: S.today, contact: contact || '', kind: 'visit' };
  const people = S.contacts.filter(c => !['vendor', 'customer', 'organization'].includes(c.kind) || c.id === e.contact);
  modal(`<h1>${id ? 'Care entry' : 'Add to the care log'}</h1><form id="cg">
    <div class="row"><label>Person<select name="contact" required><option value="">Choose…</option>${people.map(c => `<option value="${esc(c.id)}" ${c.id === e.contact ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label>Date<input type="date" name="date" value="${esc(e.date)}" required></label><label>Kind${sel('kind', d.kinds.map(k => [k, k]), e.kind)}</label></div>
    <div class="row"><label>By<input name="by" value="${esc(e.by)}" placeholder="Pastor, deacon…"></label><label>Follow up on<input type="date" name="follow_up" value="${esc(e.follow_up)}"></label>
      <label class="fit"><span>Follow-up done</span><input type="checkbox" name="done" ${e.done ? 'checked' : ''}></label><label class="fit"><span>Confidential</span><input type="checkbox" name="private" ${e.private ? 'checked' : ''}></label></div>
    <label>Summary<input name="summary" value="${esc(e.summary)}" placeholder="One line: what happened or what to pray for" required></label>
    <label>Details<textarea name="details" rows="5">${esc(e.details)}</textarea></label>
    <div class="actions"><button class="primary">Save</button>${id ? `<button type="button" class="danger" onclick='deleteCare(${JSON.stringify(id)})'>Delete</button>` : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#cg').onsubmit = async ev => { ev.preventDefault(); await act(() => post('/api/care', { ...form($('#cg')), originalId: id }), 'Saved'); closeModal(); render(); };
}
async function careDone(id) { await act(() => post(`/api/care/${encodeURIComponent(id)}/done`, { done: true }), 'Done'); render(); }
async function deleteCare(id) { if (!confirm('Delete this care entry?')) return; await act(() => api('DELETE', `/api/care/${encodeURIComponent(id)}`), 'Deleted'); closeModal(); render(); }
async function pullPrayers() { const r = await act(() => post('/api/care/pull-prayers')); toast(r.added.length ? `Added ${r.added.length} prayer request${r.added.length === 1 ? '' : 's'}` : 'No new prayer requests'); await refresh(); render(); }
