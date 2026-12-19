// DRMA™ volunteers: shifts and sign-ups, hours served, and each volunteer's background check and safety
// training. Shares helpers and state (S) with app.js and modules.js.

let volTab = 'shifts';
const shiftLen = (a, b) => { if (!a || !b) return 0; const m = t => { const [h, mi] = t.split(':').map(Number); return h * 60 + mi; }; let d = m(b) - m(a); if (d < 0) d += 1440; return Math.round(d / 15) / 4; };
const clearPill = s => `<span class="pill ${s === 'current' ? 'paid' : s === 'expiring' ? 'draft' : 'void'}">${s === 'missing' ? 'none on file' : s}</span>`;

views.volunteers = async (id) => {
  const d = await get('/api/volunteers');
  if (id) return showShift(d.shifts.find(s => s.id === id), d);
  main(`<h1>Volunteers<span class="grow"></span><a class="btn" href="/export/volunteer_hours.csv">Hours CSV</a><button onclick="window.print()">Print</button><button class="primary" onclick="editShift()">Add shift</button></h1>
    ${tabs('vtabs', [['shifts', 'Upcoming shifts'], ['past', 'Past shifts'], ['people', 'Volunteers and clearances'], ['hours', 'Hours served']], volTab)}<div id="vout"></div>`);
  const shiftRows = list => list.length ? `<table><tr><th>Date</th><th>Time</th><th>Role</th><th>Ministry</th><th>Location</th><th>Signed up</th><th class="n">Hours served</th></tr>
    ${list.map(s => { const n = s.people.length, short = n < s.needed; return `<tr class="click" onclick="location.hash='#/volunteers/${encodeURIComponent(s.id)}'"><td>${esc(s.date)}</td><td>${esc(s.start)}${s.end ? '–' + esc(s.end) : ''}</td><td>${esc(s.role)}</td><td>${esc(programName(s.program))}</td><td>${esc(s.location)}</td>
      <td class="${short ? 'warn' : 'good'}">${n} of ${s.needed}${short ? ` · ${s.needed - n} needed` : ''}<div class="muted" style="font-size:12px">${s.people.map(p => esc(contactName(p.contact))).join(', ')}</div></td><td class="n">${s.people.reduce((t, p) => t + (p.served ? p.hours : 0), 0) || ''}</td></tr>`; }).join('')}</table>` : '<p class="muted">No shifts here.</p>';
  const draw = k => {
    volTab = k;
    const up = d.shifts.filter(s => s.date >= S.today), past = d.shifts.filter(s => s.date < S.today).reverse();
    if (k === 'shifts') $('#vout').innerHTML = up.length ? shiftRows(up) : '<p class="muted">No upcoming shifts. Add one, such as Sunday greeters at 9:30, and repeat it each week.</p>';
    else if (k === 'past') $('#vout').innerHTML = shiftRows(past) + (past.some(s => s.people.length && !s.people.some(p => p.served)) ? '<p class="muted">Open a past shift to record who served.</p>' : '');
    else if (k === 'people') $('#vout').innerHTML = d.volunteers.length ? `<table><tr><th>Name</th><th>Background check</th><th>Safety training</th><th class="n">Hours</th><th class="n">Upcoming</th><th></th></tr>
      ${d.volunteers.map(v => `<tr><td><a href="#/person/${encodeURIComponent(v.id)}">${esc(v.name)}</a><div class="muted" style="font-size:12px">${mailLink(v.email)} ${telLink(v.phone)}</div></td>
        <td>${clearPill(v.background)} <span class="muted">${esc(v.background_check)}${v.background_expires ? ' · expires ' + esc(v.background_expires) : ''}</span></td>
        <td>${clearPill(v.training)} <span class="muted">${esc(v.safety_training)}${v.safety_expires ? ' · expires ' + esc(v.safety_expires) : ''}</span></td>
        <td class="n">${v.hours}</td><td class="n">${v.upcoming}</td><td class="right"><button class="small" onclick='editClearance(${JSON.stringify(v.id)})'>Clearances</button></td></tr>`).join('')}</table>`
      : '<p class="muted">Volunteers appear here once they sign up for a shift or have a clearance on file. People with "volunteer" in their roles are listed too.</p>';
    else {
      $('#vout').innerHTML = `<div class="panel row no-print"><label class="fit">Year<select id="vy">${yearOptions(yearNow())}</select></label></div><div id="vh"></div>`;
      const go = async () => {
        const y = $('#vy').value, h = (await get(`/api/volunteers?from=${y}-01-01&to=${y}-12-31`)).hours;
        $('#vh').innerHTML = `<div class="grid"><div class="panel stat"><div class="label">Hours served in ${y}</div><div class="value">${h.total}</div></div><div class="panel stat"><div class="label">Shifts</div><div class="value">${h.shifts}</div></div><div class="panel stat"><div class="label">Volunteers</div><div class="value">${h.people.length}</div></div></div>
          <div class="grid"><div class="panel"><strong>By person</strong>${h.people.map(p => `<div class="row"><span>${esc(p.name)} <span class="muted">(${p.shifts} shifts)</span></span><span class="n">${p.hours}</span></div>`).join('') || '<p class="muted">None yet</p>'}</div>
          <div class="panel"><strong>By ministry</strong>${h.programs.map(p => `<div class="row"><span>${esc(p.name)}</span><span class="n">${p.hours}</span></div>`).join('') || '<p class="muted">None yet</p>'}</div></div>
          <p class="muted">Volunteer hours are tracked for thanks, grant reports and records. They are not booked as gifts in the accounts (GAAP records only specialized services, such as a volunteer electrician).</p>`;
      };
      $('#vy').onchange = go; go();
    }
  };
  $('#vtabs').querySelectorAll('a').forEach(a => a.onclick = () => { $('#vtabs').querySelectorAll('a').forEach(x => x.classList.toggle('on', x === a)); draw(a.dataset.k); });
  draw(volTab);
};

function showShift(s, d) {
  if (!s) return main('<p class="bad">Shift not found.</p>');
  const full = shiftLen(s.start, s.end);
  const people = S.contacts.filter(c => !['vendor', 'customer', 'organization'].includes(c.kind) && !s.people.some(p => p.contact === c.id));
  const clear = new Map(d.volunteers.map(v => [v.id, v]));
  main(`<h1><a href="#/volunteers">Volunteers</a> / ${esc(s.role)}, ${esc(s.date)}<span class="grow"></span><button onclick="window.print()">Print sign-up sheet</button><button onclick='editShift(${JSON.stringify(s.id)})'>Edit</button><button class="danger" onclick='deleteShift(${JSON.stringify(s.id)})'>Delete</button></h1>
    <div class="panel"><p style="font-size:16px">${esc(s.start)}${s.end ? ' to ' + esc(s.end) : ''}${full ? ` (${full} hours)` : ''}${s.location ? ' · ' + esc(s.location) : ''}${s.program ? ' · ' + esc(programName(s.program)) : ''}</p>
      <p>${s.people.length} of ${s.needed} signed up.${s.notes ? `<br><span class="muted">${esc(s.notes)}</span>` : ''}</p></div>
    <form id="vrec"><table><tr><th>Volunteer</th><th>Clearances</th><th>Served</th><th class="n">Hours</th><th></th></tr>
      ${s.people.map(p => { const v = clear.get(p.contact) || {}; return `<tr><td>${esc(contactName(p.contact))}</td><td>${v.background ? `${clearPill(v.background)} ${clearPill(v.training)}` : ''}</td>
        <td><input type="checkbox" name="served:${esc(p.contact)}" ${p.served ? 'checked' : ''}></td><td class="n"><input type="number" step="0.25" min="0" max="24" style="width:80px" name="hours:${esc(p.contact)}" value="${p.served ? p.hours : ''}" placeholder="${full || ''}"></td>
        <td class="right no-print"><button type="button" class="small" onclick='dropVolunteer(${JSON.stringify(s.id)}, ${JSON.stringify(p.contact)})'>Remove</button></td></tr>`; }).join('')}
      ${Array.from({ length: Math.max(0, s.needed - s.people.length) }, () => '<tr><td>____________________</td><td></td><td></td><td></td><td></td></tr>').join('')}</table>
      ${s.people.length ? `<div class="actions no-print"><button class="primary">Save who served</button><span class="muted">Blank hours means the full shift.</span></div>` : ''}</form>
    <div class="panel row no-print"><label>Sign someone up<select id="vadd"><option value="">Choose…</option>${people.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></label><div class="fit"><button onclick='signUpVolunteer(${JSON.stringify(s.id)})'>Sign up</button></div></div>`);
  $('#vrec').onsubmit = async e => {
    e.preventDefault();
    const f = form($('#vrec'));
    const rows = s.people.map(p => ({ contact: p.contact, served: f['served:' + p.contact] === 'on', hours: f['hours:' + p.contact] ?? '' }));
    await act(() => post(`/api/volunteers/shifts/${encodeURIComponent(s.id)}/record`, { rows }), 'Saved');
    render();
  };
}

function editShift(id) {
  get('/api/volunteers').then(d => {
    const s = id ? d.shifts.find(x => x.id === id) : { date: S.today, needed: 1 };
    modal(`<h1>${id ? 'Edit shift' : 'Add a volunteer shift'}</h1><form id="sf">
      <div class="row"><label>Role<input name="role" value="${esc(s.role)}" placeholder="e.g. Greeter, Nursery, Kitchen prep" required></label><label>Volunteers needed<input type="number" min="1" name="needed" value="${s.needed}"></label></div>
      <div class="row"><label>Date<input type="date" name="date" value="${esc(s.date)}" required></label><label>Start<input type="time" name="start" value="${esc(s.start)}"></label><label>End<input type="time" name="end" value="${esc(s.end)}"></label></div>
      <div class="row"><label>Ministry<select name="program">${programOptions(s.program)}</select></label><label>Location<input name="location" value="${esc(s.location)}"></label>
        ${id ? '' : '<label>Repeat weekly for<input type="number" min="0" max="52" name="repeat_weeks" value="0" title="Number of following weeks"></label>'}</div>
      <label>Notes<textarea name="notes">${esc(s.notes)}</textarea></label>
      <div class="actions"><button class="primary">Save</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
    $('#sf').onsubmit = async e => { e.preventDefault(); const r = await act(() => post('/api/volunteers/shifts', { ...form($('#sf')), originalId: id }), 'Saved'); closeModal(); location.hash = `#/volunteers/${encodeURIComponent(r.id)}`; render(); };
  });
}
async function deleteShift(id) { if (!confirm('Delete this shift?')) return; await act(() => api('DELETE', `/api/volunteers/shifts/${encodeURIComponent(id)}`), 'Deleted'); location.hash = '#/volunteers'; }
async function signUpVolunteer(id) { const c = $('#vadd').value; if (!c) return toast('Choose a person.', true); await act(() => post(`/api/volunteers/shifts/${encodeURIComponent(id)}/signup`, { contact: c }), 'Signed up'); render(); }
async function dropVolunteer(id, contact) { await act(() => post(`/api/volunteers/shifts/${encodeURIComponent(id)}/drop`, { contact }), 'Removed'); render(); }

async function editClearance(id) {
  const v = (await get('/api/volunteers')).volunteers.find(x => x.id === id) || {};
  modal(`<h1>Clearances: ${esc(v.name || contactName(id))}</h1><form id="cf">
    <div class="row"><label>Background check date<input type="date" name="background_check" value="${esc(v.background_check)}"></label><label>Expires<input type="date" name="background_expires" value="${esc(v.background_expires)}"></label></div>
    <div class="row"><label>Safety training date<input type="date" name="safety_training" value="${esc(v.safety_training)}"></label><label>Expires<input type="date" name="safety_expires" value="${esc(v.safety_expires)}"></label></div>
    <label>Notes<textarea name="volunteer_notes" placeholder="Which check, which training (for example child safety)">${esc(v.volunteer_notes)}</textarea></label>
    <p class="muted">Saved on the person's note. Keep the reports themselves in ${S.config.layout === 'numbered' ? '004 / 43 / 435. VOLUNTEERS' : 'the Corporate Kit'}, and keep them confidential.</p>
    <div class="actions"><button class="primary">Save</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#cf').onsubmit = async e => { e.preventDefault(); await act(() => post(`/api/volunteers/clearance/${encodeURIComponent(id)}`, form($('#cf'))), 'Saved'); closeModal(); render(); };
}
