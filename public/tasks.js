// DRMA™ officer tasks: give tasks to officers and directors, follow their progress, and let them know by email
// and in the officers' team chat (Slack, Teams, Discord or Google Chat). Shares helpers and state (S) with app.js.

let taskShow = 'open', taskWho = '';
const TASK_PILL = { Open: '', 'In progress': 'paid', Waiting: 'void', Done: 'paid', Cancelled: 'void' };
const sentNote = sent => !sent || !sent.length ? '' : `Sent to ${sent.filter(r => r.ok).length} of ${sent.length}${sent.some(r => !r.ok) ? ` (not sent: ${sent.filter(r => !r.ok).map(r => `${r.name}, ${r.error}`).join('; ')})` : ''}`;

views.tasks = async () => {
  const d = await get('/api/tasks');
  const list = d.tasks.filter(x => (taskShow === 'all' || (taskShow === 'open' ? x.open : !x.open)) && (!taskWho || x.assigned.includes(taskWho)));
  const notReady = !d.ready.email && !d.ready.chat ? `<div class="panel warn">Tasks are saved, but officers won't be told until email or the officers' chat is set up. <a href="#/messages" onclick="msgTab='setup'">Set it up in Messages</a></div>` : '';
  main(`<h1>Officer Tasks<span class="grow"></span><button onclick="window.print()">Print</button><button onclick="exportTo('/export/officer_tasks.csv', 'the officer tasks (CSV)')">Export</button><button class="primary" onclick="editTask()">Give a task</button></h1>
    <p class="muted">Tasks for your officers and directors. Each one is emailed to the officers it's for and posted in the officers' chat${d.ready.chat ? '' : ' (once it is set up)'}, with a reminder the day before it's due and another if it becomes overdue. Replies come back to the church's email or the chat; add them here as updates.</p>
    ${notReady}
    <div class="row no-print"><label class="fit">Show<select onchange="taskShow=this.value;render()">${[['open', 'Open'], ['closed', 'Done or cancelled'], ['all', 'All']].map(([v, l]) => `<option value="${v}" ${taskShow === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="fit">For<select onchange="taskWho=this.value;render()"><option value="">Every officer</option>${d.officers.map(o => `<option value="${esc(o.id)}" ${taskWho === o.id ? 'selected' : ''}>${esc(o.display)} (${esc(o.title)})</option>`).join('')}</select></label></div>
    ${list.length ? `<table><tr><th>Due</th><th>Task</th><th>For</th><th>Priority</th><th>Status</th><th>Last update</th></tr>${list.map(x => { const u = x.updates[x.updates.length - 1];
      return `<tr class="click ${x.open ? '' : 'void'}" onclick='viewTask(${JSON.stringify(x.id)})'><td class="${x.overdue ? 'bad' : x.due_soon ? 'warn' : ''}">${esc(x.due || '—')}${x.overdue ? ' (overdue)' : ''}</td><td>${esc(x.title)}</td><td>${esc(x.names.join(', '))}</td>
        <td class="${x.priority === 'Urgent' ? 'bad' : x.priority === 'High' ? 'warn' : ''}">${esc(x.priority)}</td><td><span class="pill ${TASK_PILL[x.status]}">${esc(x.status)}</span></td><td class="muted">${u ? `${esc(u.at.slice(0, 10))}: ${esc(u.text)}` : ''}</td></tr>`; }).join('')}</table>`
      : `<p class="muted">${d.tasks.length ? 'No tasks to show.' : d.officers.length ? 'No tasks yet. Click Give a task.' : 'Add your officers and directors first (People and work, Officers and Directors), with their email addresses.'}</p>`}`);
};

async function editTask(id, forOfficer) {
  const d = await get('/api/tasks');
  if (!d.officers.length) return toast('Add your officers and directors first, in Officers and Directors.', true);
  const x = id ? d.tasks.find(t => t.id === id) : { assigned: forOfficer ? [forOfficer] : [], priority: 'Normal', status: 'Open', notify_email: true, notify_chat: true, assigned_by: '' };
  modal(`<h1>${id ? 'Change task' : 'Give a task'}</h1><form id="tf">
    <label>Task<input name="title" value="${esc(x.title)}" required placeholder="What needs to be done"></label>
    <label>Details<textarea name="details" rows="4" placeholder="Anything they need to know: documents, who to call, how to report back">${esc(x.details)}</textarea></label>
    <div><span class="muted">For</span><div class="chips" style="max-height:160px;overflow:auto;margin-top:4px">${d.officers.map(o => `<label style="display:inline-flex;gap:4px;align-items:center;margin:0 14px 6px 0"><input type="checkbox" name="assigned" value="${esc(o.id)}" style="width:auto" ${x.assigned.includes(o.id) ? 'checked' : ''}>${esc(o.display)} <small class="muted">(${esc(o.title)})${o.email ? "" : ", no email"}</small></label>`).join('')}</div></div>
    <div class="row"><label>Due<input type="date" name="due" value="${esc(x.due)}"></label><label>Priority<select name="priority">${d.priorities.map(p => `<option ${p === x.priority ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
      ${id ? `<label>Status<select name="status">${d.statuses.map(s => `<option ${s === x.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>` : ''}<label>From<input name="assigned_by" value="${esc(x.assigned_by)}" placeholder="Your name and office"></label></div>
    <div class="row"><label class="fit"><span>Email them</span><input type="checkbox" name="notify_email" ${x.notify_email ? 'checked' : ''} ${d.ready.email ? '' : 'disabled title="Set up email in Messages, Set up"'}></label>
      <label class="fit"><span>Post in the officers' chat</span><input type="checkbox" name="notify_chat" ${x.notify_chat ? 'checked' : ''} ${d.ready.chat ? '' : 'disabled title="Set up the chat in Messages, Set up"'}></label>
      ${id ? '<label class="fit"><span>Let them know about this change now</span><input type="checkbox" name="notify"></label>' : ''}</div>
    <div class="actions"><button class="primary">${id ? 'Save' : 'Give the task'}</button>${id ? `<button type="button" class="danger" id="tdel">Delete</button>` : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#tf').onsubmit = async e => {
    e.preventDefault();
    const v = form($('#tf'));
    const body = { ...v, assigned: $$('#tf [name=assigned]:checked').map(i => i.value), notify_email: $('#tf [name=notify_email]').disabled ? undefined : !!v.notify_email, notify_chat: $('#tf [name=notify_chat]').disabled ? undefined : !!v.notify_chat, notify: !!v.notify, originalId: id };
    const r = await act(() => post('/api/tasks', body));
    toast(id ? `Saved${r.sent.length ? '. ' + sentNote(r.sent) : ''}` : `Task given${r.sent.length ? '. ' + sentNote(r.sent) : ''}`, r.sent.some(s => !s.ok));
    closeModal(); render();
  };
  if (id) $('#tdel').onclick = async () => { if (!confirm('Delete this task and its updates?')) return; await act(() => api('DELETE', `/api/tasks/${encodeURIComponent(id)}`), 'Deleted'); closeModal(); render(); };
}

async function viewTask(id) {
  const d = await get('/api/tasks');
  const x = d.tasks.find(t => t.id === id); if (!x) return;
  modal(`<h1>${esc(x.title)}</h1>
    <p><strong>For:</strong> ${esc(x.names.join(', '))}<br><strong>Due:</strong> <span class="${x.overdue ? 'bad' : ''}">${esc(x.due || 'no date')}${x.overdue ? ' (overdue)' : ''}</span> · <strong>Priority:</strong> ${esc(x.priority)} · <strong>Status:</strong> ${esc(x.status)}${x.assigned_by ? ` · <strong>From:</strong> ${esc(x.assigned_by)}` : ''}</p>
    ${x.details ? `<p style="white-space:pre-wrap">${esc(x.details)}</p>` : ''}
    <h2>Updates</h2>${x.updates.length ? `<table><tr><th>When</th><th>By</th><th>Update</th></tr>${x.updates.map(u => `<tr><td>${esc(u.at)}</td><td>${esc(u.by)}</td><td>${esc(u.text)}</td></tr>`).join('')}</table>` : '<p class="muted">None yet.</p>'}
    <form id="tu" class="panel"><label>Add an update<textarea name="text" rows="3" placeholder="What was done, a question, or an officer's reply"></textarea></label>
      <div class="row"><label>By<input name="by" placeholder="Name"></label><label>Status<select name="status">${d.statuses.map(s => `<option ${s === x.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label class="fit"><span>Let them know</span><input type="checkbox" name="notify"></label></div>
      <div class="actions"><button class="primary">Add update</button><button type="button" onclick='closeModal();editTask(${JSON.stringify(id)})'>Change task</button><button type="button" onclick='remindTask(${JSON.stringify(id)})'>Send a reminder now</button><button type="button" onclick="closeModal()">Close</button></div></form>`);
  $('#tu').onsubmit = async e => {
    e.preventDefault();
    const v = form($('#tu')), btn = $('#tu button.primary');
    btn.disabled = true; btn.textContent = 'Adding…';
    let r; try { r = await act(() => post(`/api/tasks/${encodeURIComponent(id)}/update`, { ...v, notify: !!v.notify })); } catch { btn.disabled = false; btn.textContent = 'Add update'; return; }
    toast(`Update added${r.sent.length ? '. ' + sentNote(r.sent) : ''}`, r.sent.some(s => !s.ok));
    // Show the new update in the open task at once, then redraw the list behind it without closing the task.
    await viewTask(id); if (location.hash.startsWith('#/tasks')) views.tasks();
  };
}

async function remindTask(id) {
  const r = await act(() => post(`/api/tasks/${encodeURIComponent(id)}/notify`, { why: 'reminder' }));
  toast(r.sent.length ? sentNote(r.sent) : 'Nothing was sent: set up email or the officers\' chat in Messages, Set up.', !r.sent.length || r.sent.some(s => !s.ok));
}

// Dashboard: open officer tasks that are overdue or due in the next week.
async function drawDashTasks() {
  const el = $('#dash-tasks'); if (!el) return;
  const d = await get('/api/tasks');
  const week = new Date(Date.parse(S.today) + 7 * 864e5).toISOString().slice(0, 10);
  const soon = d.tasks.filter(x => x.open && x.due && x.due <= week);
  if (!$('#dash-tasks') || !soon.length) return;
  $('#dash-tasks').innerHTML = `<div class="panel"><h2 style="margin-top:0">Officer tasks due <a href="#/tasks" style="font-size:13px;font-weight:400">All tasks</a></h2><table>${soon.map(x => `<tr class="click" onclick="location.hash='#/tasks'"><td class="${x.overdue ? 'bad' : 'warn'}">${esc(x.due)}${x.overdue ? ' (overdue)' : ''}</td><td>${esc(x.title)}</td><td>${esc(x.names.join(', '))}</td><td>${esc(x.status)}</td></tr>`).join('')}</table></div>`;
}
