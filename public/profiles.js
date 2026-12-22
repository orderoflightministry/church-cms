// DRMA™ profile pages in the approved Private Bank layout: officers, sub-corporations (entities) and people (contacts).
// A header with portrait or seal (click for full screen), name, title and key facts; a strip of IDs; then sections in two columns.
// Shares helpers and state (S) with app.js and modules.js.

// ---------- Shared page parts ----------
const pPortrait = (src, name, seal = false) => src
  ? `<img class="portrait${seal ? ' seal' : ''}" src="${vaultUrl(src)}" alt="${esc(name)}" title="Click to view full screen" onclick='openPortrait(${JSON.stringify(vaultUrl(src))},${JSON.stringify(name)})'>`
  : `<div class="portrait${seal ? ' seal' : ''}">${esc(initials(name))}</div>`;
function pOverlay(inner) {
  const o = document.createElement('div'); o.className = 'poverlay'; o.innerHTML = `<button class="x" aria-label="Close">×</button>${inner}`;
  const close = () => { o.remove(); document.removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape') close(); };
  o.onclick = e => { if (e.target === o || e.target.classList.contains('x')) close(); };
  document.addEventListener('keydown', key); document.body.append(o);
  return o;
}
function openPortrait(url, name) { pOverlay(`<img src="${esc(url)}" alt="${esc(name)}"><div class="cap">${esc(name)}</div>`); }
// The officer page keeps its biography here: a long text with apostrophes cannot sit inside a button's onclick.
let bioShown = null;
const openBioOf = () => bioShown && openBio(bioShown.name, bioShown.title, bioShown.text);
function openBio(name, title, text) { pOverlay(`<div class="bio"><div class="eyebrow">Full biography</div><h2>${esc(name)}</h2><p class="ptitle" style="margin-bottom:16px">${esc(title)}</p>${/^#{1,4} /m.test(text) && typeof guideHtml === 'function' ? `<div class="guide">${guideHtml(text)}</div>` : `<p class="lead" style="white-space:pre-wrap">${esc(text)}</p>`}</div>`); }
const pHead = ({ portrait, eyebrow, name, title, facts = [], actions = '' }) => `<div class="phead">${portrait}<div><div class="eyebrow">${eyebrow}</div><h1>${esc(name)}</h1>${title ? `<div class="ptitle">${esc(title)}</div>` : ''}
  ${facts.filter(([, v]) => v).length ? `<div class="facts">${facts.filter(([, v]) => v).map(([k, v]) => `<span><b>${k}</b> ${v}</span>`).join('')}</div>` : ''}</div><div class="pactions no-print">${actions}</div></div>`;
const pStrip = items => `<div class="strip">${items.map(([l, v]) => `<div><div class="l">${l}</div><div class="v">${v || '—'}</div></div>`).join('')}</div>`;
const pSec = (title, body, extra = '') => `<section class="psec"><h2><span>${title}</span>${extra}</h2>${body}</section>`;
const pDl = rows => rows.some(([, v]) => v) ? `<dl class="pdl">${rows.filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : '<p class="muted">Nothing recorded.</p>';
const fmtDate = d => d ? new Date(d + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const docTag = s => `<span class="tag${s === 'Recorded' || s === 'Signed' ? ' gold' : ''}">${esc(s)}</span>`;

// Documents on an officer's or entity's page, with upload into the corporate kit.
const pDocs = (kind, owner, docs) => pSec('Documents', docs.length ? `<table><tr><th>Document</th><th>Reference</th><th>Date</th><th class="n">Status</th></tr>${docs.map(d => `<tr class="click" onclick='editProfileDoc(${JSON.stringify(kind)},${JSON.stringify(owner)},${JSON.stringify(d.id)})'>
    <td><div class="docrow"><i></i><span>${d.path ? `<a href="${vaultUrl(d.path)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">${esc(d.title)}</a>` : esc(d.title)}<small>${esc(d.type)}${d.note ? ' · ' + esc(d.note) : ''}${d.path ? '' : ' · no file yet'}</small></span></div></td>
    <td>${esc(d.reference)}</td><td>${esc(fmtDate(d.date))}</td><td class="n">${docTag(d.status)}</td></tr>`).join('')}</table>`
  : `<p class="muted">No documents yet. Add the ${kind === 'officer' ? 'employment contract, letter of appointment and oath of office' : 'articles, bylaws or operating agreement and EIN letter'}.</p>`,
  ` <small class="no-print" onclick='editProfileDoc(${JSON.stringify(kind)},${JSON.stringify(owner)})'>Add or upload →</small>`);
async function editProfileDoc(kind, owner, id) {
  const [ch, list] = await Promise.all([get('/api/profiles/choices'), kind === 'officer' ? get('/api/officers') : Promise.resolve(S.entities)]);
  const rec = list.find(x => x.id === owner), d = (rec.documents || []).find(x => x.id === id) || { type: ch[kind][0], status: 'Draft' };
  modal(`<h1>${id ? esc(d.title) : 'Add a document'}</h1><form id="pdf">
    <div class="row"><label>Kind<select name="type">${ch[kind].map(t => `<option ${t === d.type ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label><label>Title<input name="title" value="${esc(d.title || '')}" required maxlength="180"></label></div>
    <div class="row"><label>Reference<input name="reference" value="${esc(d.reference || '')}" placeholder="APPT-013"></label><label>Date<input type="date" name="date" value="${esc(d.date || '')}"></label>
      <label>Status<select name="status">${ch.statuses.map(s => `<option ${s === d.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label></div>
    <label>Note<input name="note" value="${esc(d.note || '')}" maxlength="500" placeholder="Witnessed, sealed, individual agreement…"></label>
    <label>File${d.path ? ` (now: ${esc(d.path.split('/').pop())}; choose one to replace it)` : ''}<input type="file" id="pdfile"></label>
    <p class="muted">The file is saved in the corporate kit, in this ${kind === 'officer' ? "organization's officers" : "entity's governing documents"} folder.</p>
    <div class="actions"><button class="primary">Save</button>${id ? '<button type="button" class="danger" id="pddel">Remove from page</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  if (!id) $('#pdf [name=type]').onchange = e => { if (!$('#pdf [name=title]').value) $('#pdf [name=title]').value = e.target.value; };
  $('#pdf').onsubmit = async e => {
    e.preventDefault(); const v = form($('#pdf')), f = $('#pdfile').files[0];
    const file = f ? { filename: f.name, data: await fileB64(f) } : {};
    await act(() => post('/api/profiles/document', { ...v, kind, owner, id, ...file }), 'Saved'); closeModal(); await refresh(); render();
  };
  if (id) $('#pddel').onclick = async () => { if (!confirm('Take this document off the page? A file already in the corporate kit stays there.')) return; await act(() => post('/api/profiles/document/delete', { kind, owner, id }), 'Removed'); closeModal(); await refresh(); render(); };
}

// ---------- Officer ----------
views.officer = async id => {
  const [all, tasks] = await Promise.all([get('/api/officers'), get('/api/tasks').catch(() => ({ tasks: [] }))]);
  const o = all.find(x => x.id === id);
  if (!o) return main('<p class="bad">Officer not found.</p>');
  const org = entityName(o.entity), person = o.person ? S.contacts.find(c => c.id === o.person) : null;
  bioShown = o.bio ? { name: o.display, title: o.title, text: o.bio } : null;
  const duties = String(o.duties || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const others = o.person ? all.filter(x => x.person === o.person && x.id !== o.id) : [];
  const mine = (tasks.tasks || []).filter(t => (t.assigned || []).includes(o.id) && t.open);
  main(`<div class="crumb no-print"><a href="#/officers">${esc(navLabel('officers', 'Officers and Directors'))}</a> / <b>${esc(o.display)}</b></div>
    ${pHead({ portrait: pPortrait(o.photo_shown, o.display), eyebrow: esc([o.body, org].filter(Boolean).join(' · ')), name: o.display, title: o.title,
      facts: [['Term', esc(`${fmtDate(o.term_start) || '—'} to ${o.term_end ? fmtDate(o.term_end) : 'present'}`)], ['Reports to', esc(o.reports_to)], ['Department', esc(o.department)]],
      actions: `${o.email_shown ? `<a class="btn primary" href="mailto:${esc(o.email_shown)}">Send email</a>` : ''}${o.bio ? `<button onclick="openBioOf()">Full bio</button>` : ''}
        <button onclick='editTask(null, ${JSON.stringify(o.id)})'>Give a task</button><button onclick='editOfficer(${JSON.stringify(o.id)})'>Edit profile</button><button onclick="window.print()">Print</button>` })}
    ${pStrip([['Member ID', esc(o.member_id_shown)], ['Badge', esc(o.badge_no)], ['Appointed', esc(fmtDate(o.term_start))], ['Term ends', esc(o.term_end ? fmtDate(o.term_end) : 'Open')], ['Status', o.current ? 'Serving' : 'Past term']])}
    <div class="pgrid"><div>
      ${pSec('Profile', o.summary ? `<p class="lead">${esc(o.summary)}</p>` : `<p class="muted">No profile yet. Add one with Edit profile.</p>`, o.bio ? ` <small onclick="openBioOf()">Full bio →</small>` : '')}
      ${pSec('Role and duties', duties.length ? `<ul class="clean">${duties.map(d => `<li><span>${esc(d)}</span></li>`).join('')}</ul>` : '<p class="muted">No duties listed yet.</p>')}
      ${pDocs('officer', o.id, o.documents || [])}
      ${pSec('Open tasks', mine.length ? `<table><tr><th>Due</th><th>Task</th><th class="n">Status</th></tr>${mine.map(t => `<tr class="click" onclick='viewTask(${JSON.stringify(t.id)})'><td class="${t.overdue ? 'bad' : ''}">${esc(t.due || '—')}</td><td>${esc(t.title)}</td><td class="n"><span class="tag">${esc(t.status)}</span></td></tr>`).join('')}</table>` : '<p class="muted">No open tasks.</p>')}
    </div><div>
      ${pSec('Identification', `<div class="idcard"><div class="card">${esc(org)}<em>${esc((o.body || '').split(' ').map(w => w[0]).join('').slice(0, 4))}</em><b>${esc(o.display)}</b><span>${esc(o.badge_no || o.member_id_shown || '')}</span></div>
        ${pDl([['Member ID', esc(o.member_id_shown)], ['Badge', esc(o.badge_no)], ['Issued', esc(fmtDate(o.badge_issued))], ['Expires', esc(fmtDate(o.badge_expires))]])}</div>`)}
      ${pSec('Contact', pDl([['Email', mailLink(o.email_shown)], ['Phone', telLink(o.phone_shown)], ['In People', person ? `<a href="#/person/${encodeURIComponent(person.id)}">${esc(person.name)}</a>` : ''], ['Team chat ID', esc(o.chat_id)]]))}
      ${pSec('Appointment', pDl([['Office', esc(o.title)], ['Body', esc(o.body)], ['Organization', esc(org)], ['Elected by', esc(o.resolution)], ['Notes', esc(o.notes)]]))}
      ${others.length ? pSec('Other offices', `<ul class="clean">${others.map(x => `<li><a href="#/officer/${encodeURIComponent(x.id)}">${esc(x.title)}</a><span class="tag">${esc(entityName(x.entity))}${x.current ? '' : ' · past'}</span></li>`).join('')}</ul>`) : ''}
    </div></div>`);
};

// ---------- Entity (sub-corporation) ----------
views.entity = async id => {
  const e = S.entities.find(x => x.id === id);
  if (!e) return main('<p class="bad">Sub-corporation not found.</p>');
  const [officers, comp, kitd] = await Promise.all([get('/api/officers'), get('/api/compliance'), get('/api/kit').catch(() => ({ documents: [] }))]);
  const offs = officers.filter(o => o.entity === id && o.current);
  const due = comp.filter(c => c.active && (c.entity || 'main') === id).map(c => ({ ...c, when: c.next_due || '' })).sort((a, b) => String(a.when).localeCompare(String(b.when))).slice(0, 6);
  const root = entityKitFolder(e), files = (kitd.documents || []).filter(d => d.folder === root || String(d.folder).startsWith(root + '/')).sort((a, b) => String(b.modified).localeCompare(String(a.modified))).slice(0, 8);
  const parent = e.parent === 'none' ? 'Independent' : entityName(e.parent || 'main');
  main(`<div class="crumb no-print"><a href="#/entities">Sub-Corporations</a> / <b>${esc(e.name)}</b></div>
    ${pHead({ portrait: pPortrait(logoPath(e.logo), e.name, true), eyebrow: esc([e.kind, e.state].filter(Boolean).join(' · ')), name: e.name, title: e.legal_name && e.legal_name !== e.name ? e.legal_name : '',
      facts: [['Address', esc([e.address, e.city_state_zip].filter(Boolean).join(', '))], ['Website', e.website ? `<a href="${esc(/^https?:/.test(e.website) ? e.website : 'https://' + e.website)}" target="_blank" rel="noopener">${esc(e.website)}</a>` : '']],
      actions: `${e.email ? `<a class="btn primary" href="mailto:${esc(e.email)}">Send email</a>` : ''}<a class="btn" href="#/kit/${encodeURIComponent(root)}">Corporate kit</a><a class="btn" href="#/reports/balance-sheet">Balance sheet</a><button onclick="editEntity('${esc(e.id)}')">Edit details</button><button onclick="window.print()">Print</button>` })}
    ${pStrip([['EIN', esc(e.ein)], ['Type', esc(e.kind)], ['State', esc(e.state)], ['Incorporated', esc(fmtDate(e.incorporated))], ['Registered agent', esc(e.registered_agent)], ['Parent', esc(parent)]])}
    <div class="pgrid"><div>
      ${pSec('Purpose', e.description ? `<p class="lead">${esc(e.description)}</p>` : '<p class="muted">No purpose recorded yet. Add it with Edit details.</p>')}
      ${pDocs('entity', e.id, e.documents || [])}
      ${pSec('Officers and directors', offs.length ? `<div class="people-chips">${offs.map(o => `<a href="#/officer/${encodeURIComponent(o.id)}"><b>${esc(o.display)}</b><span>${esc(o.title)}</span></a>`).join('')}</div>` : '<p class="muted">No current officers recorded.</p>', ` <small class="no-print" onclick="location.hash='#/officers'">All officers →</small>`)}
      <section class="psec"><h2><span>Inventory</span></h2><div id="etool"></div></section>
    </div><div>
      ${pSec('Contact', pDl([['Contact person', esc(e.contact_name)], ['Email', mailLink(e.email)], ['Phone', telLink(e.phone)], ['Address', esc([e.address, e.city_state_zip].filter(Boolean).join('\n')).replace(/\n/g, '<br>')], ['Website', esc(e.website)]]))}
      ${pSec('Compliance', due.length ? `<ul class="clean">${due.map(c => `<li><span>${esc(c.title)}</span><span class="tag${c.overdue && c.overdue.length ? '' : ' gold'}" ${c.overdue && c.overdue.length ? 'style="border-color:var(--bad);color:var(--bad)"' : ''}>${esc(c.when || '')}</span></li>`).join('')}</ul>` : '<p class="muted">No reminders for this entity.</p>', ` <small class="no-print" onclick="location.hash='#/compliance'">Calendar →</small>`)}
      ${pSec('Corporate kit', files.length ? `<ul class="clean">${files.map(d => `<li><a href="${vaultUrl(d.path)}" target="_blank" rel="noopener">${esc(d.title)}</a><span class="muted" style="font-size:11.5px">${esc(String(d.folder).slice(root.length + 1) || '')}</span></li>`).join('')}</ul>` : '<p class="muted">No files in its kit yet.</p>', ` <small class="no-print" onclick="location.hash='#/kit/${encodeURIComponent(root)}'">Open →</small>`)}
    </div></div>`);
  mainTarget = $('#etool'); try { await views.inventory('entity:' + e.id); } finally { mainTarget = null; }
  const ih = $('#etool h1'); if (ih) { ih.style.fontSize = '15px'; ih.style.fontFamily = 'var(--sans)'; ih.firstChild.textContent = ''; }
};

// ---------- Person (contact) ----------
views.person = async id => {
  const c = S.contacts.find(x => x.id === id);
  if (!c) return main('<p class="bad">Person not found.</p>');
  const [gifts, pledges, officers, invoices, bills] = await Promise.all([get(`/api/gifts?donor=${encodeURIComponent(id)}`), get('/api/pledges'), get('/api/officers'), get('/api/invoices'), get('/api/bills')]);
  const yr = S.today.slice(0, 4), sum = l => l.reduce((t, g) => t + Number(g.amount || 0), 0);
  const years = [...new Set(gifts.map(g => g.date.slice(0, 4)))].sort().reverse();
  const docs = [...invoices.map(d => ({ ...d, kind: 'invoice' })), ...bills.map(d => ({ ...d, kind: 'bill' }))].filter(d => d.contact === id);
  const offices = officers.filter(o => o.person === id), myPledges = pledges.filter(p => p.donor === id);
  const kindLabel = { member: 'Member', attender: 'Attender', visitor: 'Visitor', donor: 'Donor', vendor: 'Vendor', customer: 'Customer', organization: 'Organization' }[c.kind] || c.kind || 'Contact';
  main(`<div class="crumb no-print"><a href="#/people">People</a> / <b>${esc(c.name)}</b></div>
    ${pHead({ portrait: pPortrait(c.photo, c.name), eyebrow: esc([kindLabel, c.membership_status].filter(Boolean).join(' · ')), name: c.name, title: c.roles || '',
      facts: [['Household', esc(c.household)], ['Member since', esc(fmtDate(c.member_since))], ['Envelope', esc(c.envelope)]],
      actions: `${c.email ? `<a class="btn primary" href="mailto:${esc(c.email)}">Send email</a>` : ''}${c.mobile || c.phone ? `<a class="btn" href="tel:${esc(String(c.mobile || c.phone).replace(/[^\d+]/g, ''))}">Call</a>` : ''}
        <button onclick="editCare(null, '${esc(id)}')">Add contact note</button><button onclick="editPerson('${esc(id)}')">Edit</button><button onclick="window.print()">Print</button>` })}
    ${pStrip([['Member ID', esc(c.member_id)], ['Membership', esc(c.membership_status)], ['Lifetime giving', money(sum(gifts))], [`Giving ${yr}`, money(sum(gifts.filter(g => g.date.startsWith(yr))))], ['Offices', String(offices.filter(o => o.current).length || '—')]])}
    <div class="pgrid"><div>
      ${offices.length ? pSec('Offices held', `<table><tr><th>Office</th><th>Body</th><th>Organization</th><th>Term</th></tr>${offices.map(o => `<tr class="click" onclick="location.hash='#/officer/${encodeURIComponent(o.id)}'"><td>${esc(o.title)}</td><td>${esc(o.body)}</td><td>${esc(entityName(o.entity))}</td><td>${esc(o.term_start)} – ${esc(o.term_end || (o.current ? 'present' : ''))}</td></tr>`).join('')}</table>`) : ''}
      ${pSec('Contact history', '<div id="care-list"><p class="muted">Loading…</p></div>', ` <small class="no-print" onclick="editCare(null, '${esc(id)}')">Add →</small>`)}
      ${pSec('Gifts', gifts.length ? `<table><tr><th>Date</th><th>Batch</th><th>Fund</th><th>Method</th><th class="n">Amount</th></tr>${gifts.slice().reverse().slice(0, 25).map(g => `<tr><td>${esc(g.date)}</td><td><a href="#/giving/${encodeURIComponent(g.batch)}">${esc(g.batch)}</a></td><td>${esc(fundName(g.fund))}</td><td>${esc(g.method)} ${esc(g.check_no)}</td><td class="n">${money(g.amount)}</td></tr>`).join('')}</table>${gifts.length > 25 ? `<p class="muted">Showing the latest 25 of ${gifts.length}.</p>` : ''}` : '<p class="muted">No gifts recorded.</p>')}
      ${myPledges.length ? pSec('Pledges', pledgeTable(myPledges)) : ''}
      ${docs.length ? pSec('Invoices and bills', `<table><tr><th>No.</th><th>Date</th><th>Status</th><th class="n">Total</th><th class="n">Balance</th></tr>${docs.map(d => `<tr class="click" onclick="location.hash='#/${d.kind}/${encodeURIComponent(d.id)}'"><td>${esc(d.id)}</td><td>${esc(d.date)}</td><td>${pill(d.status)}</td><td class="n">${money(d.total)}</td><td class="n">${money(d.balance)}</td></tr>`).join('')}</table>`) : ''}
    </div><div>
      ${pSec('Contact', pDl([['Email', mailLink(c.email)], ['Phone', telLink(c.phone)], ['Mobile', telLink(c.mobile)], ['Address', esc(c.address).replace(/\n/g, '<br>')], ['Messages', [c.no_texts && 'no texts', c.no_email && 'no emails'].filter(Boolean).join(', ')]]))}
      ${pSec('Dates', pDl([['Birthday', esc(fmtDate(c.birthday))], ['Baptized', esc(fmtDate(c.baptism_date))], ['Anniversary', esc(fmtDate(c.anniversary))], ['Member since', esc(fmtDate(c.member_since))]]))}
      ${(c.programs || []).length ? pSec('Serves in', `<div class="people-chips">${c.programs.map(p => `<a href="#/program/${encodeURIComponent(p)}"><b>${esc(programName(p))}</b></a>`).join('')}</div>`) : ''}
      ${years.length ? pSec('Giving statements', `<ul class="clean">${years.map(y => `<li><span>${y} · ${money(sum(gifts.filter(g => g.date.startsWith(y))))}</span><a class="btn small" href="#/statements/${y}/${encodeURIComponent(id)}">Statement</a></li>`).join('')}</ul>`) : ''}
      ${c.notes ? pSec('Notes', `<p class="lead" style="font-size:14px">${esc(c.notes)}</p>`) : ''}
    </div></div>`);
  drawPersonCare(id);
};
