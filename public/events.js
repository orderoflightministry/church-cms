// DRMA™ events calendar: month and list views, sign-ups, reminders, check-in (type or scan the Member ID
// from an ID card) and publishing to the church's WordPress site. Shares helpers and state (S) with app.js.

let calMonth = null; // 'YYYY-MM' shown on the calendar
let calView = 'month';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const eventWhen = e => {
  const days = e.end_date && e.end_date !== e.date ? `${e.date} to ${e.end_date}` : e.date;
  return e.all_day || !e.start ? days : `${days}, ${e.start}${e.end ? '–' + e.end : ''}`;
};
const placesLeft = e => e.capacity ? `${e.count} of ${e.capacity}` : String(e.count);

views.events = async () => {
  calMonth ||= S.today.slice(0, 7);
  const [y, m] = calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1), start = new Date(first); start.setDate(1 - first.getDay());
  const end = new Date(start); end.setDate(start.getDate() + 41);
  const d = calView === 'month' ? await get(`/api/events?from=${ymd(start)}&to=${ymd(end)}&entity=${encodeURIComponent(WS())}`) : await get(`/api/events?entity=${encodeURIComponent(WS())}`);
  const head = `<h1>Events Calendar<span class="grow"></span><a class="btn" href="/export/events.csv?entity=${encodeURIComponent(WS())}">Export</a><button onclick="importIcsDialog()">Import calendar (.ics)</button><button class="primary" onclick="editEvent()">Add event</button></h1>
    <div class="panel row no-print"><div class="fit"><button onclick="calMove(-1)">‹</button> <button onclick="calMove(0)">Today</button> <button onclick="calMove(1)">›</button></div>
      <strong class="fit" style="font-size:18px;align-self:center">${calView === 'month' ? `${MONTHS[m - 1]} ${y}` : 'All events'}</strong><span class="grow"></span>
      <div class="fit"><button class="${calView === 'month' ? 'primary' : ''}" onclick="calView='month';render()">Month</button> <button class="${calView === 'list' ? 'primary' : ''}" onclick="calView='list';render()">List</button></div></div>`;
  if (calView === 'list') {
    const up = d.events.filter(e => (e.end_date || e.date) >= S.today), past = d.events.filter(e => (e.end_date || e.date) < S.today).reverse();
    const table = list => list.length ? `<table><tr><th>When</th><th>Event</th><th>Where</th><th>Ministry</th><th class="n">Registered</th><th class="n">Came</th></tr>${list.map(e => `<tr class="click" onclick="location.hash='#/event/${encodeURIComponent(e.id)}'">
      <td>${esc(eventWhen(e))}</td><td>${esc(e.title)}${e.wp_id ? ' <span class="pill paid">on website</span>' : ''}</td><td>${esc(e.location)}</td><td>${esc(programName(e.program))}</td><td class="n">${e.registration || e.count ? placesLeft(e) : ''}</td><td class="n">${e.attended || ''}</td></tr>`).join('')}</table>` : '<p class="muted">None.</p>';
    return main(`${head}<h2>Coming up</h2>${table(up)}<h2>Past</h2>${table(past)}`);
  }
  const byDay = {};
  for (const e of d.events) for (let t = e.date; t <= (e.end_date || e.date); t = ymd(new Date(new Date(t + 'T12:00').getTime() + 864e5))) (byDay[t] ||= []).push(e);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const day = new Date(start); day.setDate(start.getDate() + i);
    const k = ymd(day);
    cells.push(`<div class="cal-day ${day.getMonth() !== m - 1 ? 'other' : ''} ${k === S.today ? 'today' : ''}" ondblclick="editEvent(null, '${k}')"><div class="cal-num">${day.getDate()}</div>
      ${(byDay[k] || []).map(e => `<a class="cal-ev" href="#/event/${encodeURIComponent(e.id)}" title="${esc(e.title)}">${e.start && !e.all_day && k === e.date ? `<b>${esc(e.start)}</b> ` : ''}${esc(e.title)}</a>`).join('')}</div>`);
  }
  main(`${head}<div class="cal">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(x => `<div class="cal-head">${x}</div>`).join('')}${cells.join('')}</div>
    <p class="muted no-print">Double-click a day to add an event on it. ${d.website ? 'Events marked for the website are put on your WordPress calendar when saved.' : WS() === 'main' ? 'To put events on your WordPress site, connect it in Messages, Set up.' : ''}</p>`);
};
function calMove(n) {
  if (!n) calMonth = S.today.slice(0, 7);
  else { const [y, m] = calMonth.split('-').map(Number); const t = new Date(y, m - 1 + n, 1); calMonth = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`; }
  render();
}

views.event = async id => {
  const [e, list] = await Promise.all([get(`/api/events/${encodeURIComponent(id)}`), get(`/api/events?from=0000-00-00&to=0000-00-00&entity=${encodeURIComponent(WS())}`)]);
  const people = S.contacts.filter(c => !['vendor', 'customer', 'organization'].includes(c.kind));
  main(`<h1><a href="#/events">Events</a> / ${esc(e.title)}<span class="grow"></span>
      ${list.website ? `<button onclick='publishEv(${JSON.stringify(e.id)})'>${e.wp_id ? 'Update on website' : 'Put on website'}</button>` : ''}
      <button onclick='location.hash="#/messages?event=" + encodeURIComponent(${JSON.stringify(e.id)})'>Message everyone registered</button><button onclick="window.print()">Print list</button><button onclick='editEvent(${JSON.stringify(e.id)})'>Edit</button></h1>
    <div class="grid"><div class="panel"><div><strong>${esc(eventWhen(e))}</strong></div>${e.location ? `<div>${esc(e.location)}</div>` : ''}
      ${e.program ? `<div class="muted">Ministry or project: <a href="#/program/${encodeURIComponent(e.program)}">${esc(programName(e.program))}</a></div>` : ''}${e.task ? `<div class="muted" id="ev-task">Officer task: <a href="#/tasks">${esc(e.task)}</a></div>` : ''}${e.category ? `<div class="muted">${esc(e.category)}</div>` : ''}
      ${e.description ? `<p style="white-space:pre-wrap">${esc(e.description)}</p>` : ''}
      <div class="muted">${e.registration ? `Sign-ups open${e.capacity ? `, ${e.capacity} places` : ''}.` : 'No sign-up needed.'} ${e.remind_days !== '' ? `Reminder ${e.remind_days ? `${e.remind_days} day${e.remind_days === 1 ? '' : 's'} before` : 'on the day'}${e.reminded ? ` (sent ${esc(e.reminded)})` : ''}.` : 'No reminder.'}${e.wp_id ? ' On the website.' : ''}</div></div>
    <div class="panel"><div class="stat"><div class="label">Registered</div><div class="value">${placesLeft(e)}</div></div><div class="stat"><div class="label">Came</div><div class="value">${e.attended}</div></div></div></div>
    <div class="panel no-print"><h2 style="margin-top:0">Check in</h2><form id="ci" class="row"><label>Scan an ID card or type a Member ID<input name="member_id" id="ci-id" autocomplete="off" placeholder="M-00001"></label><div class="fit"><button class="primary">Check in</button></div></form>
      <p class="muted">A QR or barcode scanner plugged into this computer types the Member ID from the card and presses Enter for you. People who didn't sign up are added as they arrive.</p></div>
    <h2>Registered</h2>${e.registrations.length ? `<table><tr><th>Name</th><th>Contact</th><th class="n">Guests</th><th>Signed up</th><th>Came</th><th class="no-print"></th></tr>${e.registrations.map((r, i) => {
      const c = r.contact ? S.contacts.find(x => x.id === r.contact) : null;
      return `<tr><td>${c ? `<a href="#/person/${encodeURIComponent(c.id)}">${esc(c.name)}</a>` : esc(r.name)}${r.source === 'check-in' ? ' <span class="muted">(walk-in)</span>' : ''}</td><td>${c ? `${mailLink(c.email)} ${telLink(c.mobile || c.phone)}` : `${mailLink(r.email)} ${telLink(r.phone)}`}</td>
        <td class="n">${r.guests || ''}</td><td class="muted">${esc(String(r.at || '').slice(0, 10))}</td><td><input type="checkbox" style="width:auto" ${r.checked_in ? 'checked' : ''} onchange='checkInEv(${JSON.stringify(e.id)}, ${i}, this.checked)'></td>
        <td class="right no-print"><button class="small danger" onclick='unregEv(${JSON.stringify(e.id)}, ${i})'>Remove</button></td></tr>`;
    }).join('')}</table>` : '<p class="muted">No one yet.</p>'}
    <div class="panel no-print"><h2 style="margin-top:0">Sign someone up</h2><form id="rg">
      <div class="row"><label>Person in People<select name="contact"><option value="">A guest (not in People)</option>${people.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></label><label class="fit">Guests they're bringing<input type="number" name="guests" min="0" value="0" style="width:90px"></label></div>
      <div class="row" id="rg-guest"><label>Guest's name<input name="name"></label><label>Email<input type="email" name="email"></label><label>Mobile<input name="phone"></label></div>
      <div class="actions"><button class="primary">Sign up</button></div></form></div>`);
  $('#rg [name=contact]').onchange = ev => $('#rg-guest').style.display = ev.target.value ? 'none' : '';
  $('#rg').onsubmit = async ev => { ev.preventDefault(); await act(() => post(`/api/events/${encodeURIComponent(e.id)}/register`, form($('#rg'))), 'Signed up'); render(); };
  $('#ci').onsubmit = async ev => {
    ev.preventDefault();
    const v = $('#ci-id').value.trim(); if (!v) return;
    const r = await act(() => post(`/api/events/${encodeURIComponent(e.id)}/checkin-member`, { member_id: v }));
    toast(r.already ? `${r.name} was already checked in` : `Welcome, ${r.name}`);
    await render(); $('#ci-id')?.focus();
  };
  $('#ci-id').focus();
};
async function checkInEv(id, i, on) { await act(() => post(`/api/events/${encodeURIComponent(id)}/checkin`, { index: i, on }), on ? 'Checked in' : 'Unchecked'); render(); }
async function unregEv(id, i) { if (!confirm('Remove this sign-up?')) return; await act(() => post(`/api/events/${encodeURIComponent(id)}/unregister`, { index: i }), 'Removed'); render(); }
async function publishEv(id) { const r = await act(() => post(`/api/events/${encodeURIComponent(id)}/publish`), 'On the website'); if (r.url) toast(`On the website: ${r.url}`); render(); }

async function editEvent(id, date) {
  const d = await get(`/api/events?from=0000-00-00&to=0000-00-00&entity=${encodeURIComponent(WS())}`);
  const e = id ? await get(`/api/events/${encodeURIComponent(id)}`) : { date: date || S.today, start: '10:00', end: '11:00', remind_days: 1, registration: false, publish: d.website };
  const taskList = (await get('/api/tasks').catch(() => ({ tasks: [] }))).tasks.filter(t => t.open || t.id === e.task);
  const cats = [...new Set([...(d.categories || []), 'Worship service', 'Bible study', 'Class', 'Meeting', 'Fellowship', 'Outreach', 'Retreat'])];
  modal(`<h1>${id ? 'Edit event' : 'Add event'}</h1><form id="evf">
    <label>Name<input name="title" value="${esc(e.title)}" required placeholder="Sunday worship, Bible study, community dinner…"></label>
    <div class="row"><label>Date<input type="date" name="date" value="${esc(e.date)}" required></label><label>Ends on (for several days)<input type="date" name="end_date" value="${esc(e.end_date)}"></label>
      <label class="fit"><span>All day</span><input type="checkbox" name="all_day" id="ev-allday" ${e.all_day ? 'checked' : ''}></label>
      <label class="ev-time">Starts<input type="time" name="start" value="${esc(e.start)}"></label><label class="ev-time">Ends<input type="time" name="end" value="${esc(e.end)}"></label></div>
    <div class="row"><label>Where<input name="location" value="${esc(e.location)}" placeholder="Sanctuary, fellowship hall, address…"></label><label>Ministry or project<select name="program">${programOptions(e.program)}</select></label><label>Officer task<select name="task"><option value="">—</option>${taskList.map(t => `<option value="${esc(t.id)}" ${t.id === e.task ? 'selected' : ''}>${esc(t.title)}${t.due ? ` (due ${esc(t.due)})` : ''}</option>`).join('')}</select></label>
      <label>Kind<input name="category" list="ev-cats" value="${esc(e.category)}"><datalist id="ev-cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label></div>
    <div class="row"><label class="fit"><span>Sign-up</span><input type="checkbox" name="registration" ${e.registration ? 'checked' : ''}></label><label>Places (blank for no limit)<input type="number" min="0" name="capacity" value="${e.capacity || ''}"></label>
      <label>Remind those signed up<select name="remind_days">${[['', 'No reminder'], ['0', 'On the day'], ['1', '1 day before'], ['2', '2 days before'], ['3', '3 days before'], ['7', 'A week before']].map(([v, l]) => `<option value="${v}" ${String(e.remind_days ?? '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${d.website ? `<label class="fit"><span>On the website</span><input type="checkbox" name="publish" ${e.publish ? 'checked' : ''}></label>` : ''}</div>
    ${id ? '' : `<div class="row"><label>Repeats<select name="repeat"><option value="">Does not repeat</option><option value="weekly">Every week</option><option value="monthly">Every month</option></select></label><label>How many more times<input type="number" min="0" max="52" name="repeat_count" value="0"></label></div>`}
    <label>Description<textarea name="description" rows="4">${esc(e.description)}</textarea></label>
    <div class="actions"><button class="primary">Save</button>${id ? `<button type="button" class="danger" onclick='deleteEvent(${JSON.stringify(id)})'>Delete</button>` : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  const times = () => $$('.ev-time').forEach(l => l.style.display = $('#ev-allday').checked ? 'none' : '');
  $('#ev-allday').onchange = times; times();
  $('#evf').onsubmit = async ev => {
    ev.preventDefault();
    const v = form($('#evf'));
    for (const k of ['all_day', 'registration', 'publish']) v[k] = !!v[k];
    const r = await act(() => post('/api/events', { ...v, originalId: id, entity: WS() }));
    toast(r.warning || (r.made.length > 1 ? `Saved ${r.made.length} events` : 'Saved'), !!r.warning);
    closeModal(); location.hash = `#/event/${encodeURIComponent(r.id)}`; render();
  };
}
async function deleteEvent(id) {
  if (!confirm('Delete this event and its sign-up list?')) return;
  const r = await act(() => api('DELETE', `/api/events/${encodeURIComponent(id)}`));
  toast(r.warning || 'Deleted', !!r.warning); closeModal(); location.hash = '#/events';
}
