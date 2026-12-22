// DRMA™ screens for records brought in from this computer, and views of what is already here:
// importing a calendar (.ics), Correspondence (email imported from .eml and .mbox files), the organizational chart
// built from each officer's "Reports to", and the vault browser (read only).
// Files are read in this browser window and sent only to DRMA™ on this computer. Nothing connects to a mail or calendar service.
// Shares helpers and state (S) with app.js and modules.js.

const readTextFile = f => f.text();

// ---------- Import a calendar ----------
function importIcsDialog() {
  modal(`<h1>Import a calendar</h1>
    <p class="muted">Save your calendar as an .ics file first, then choose it here. Google Calendar: Settings, Import and export, Export. Proton Calendar: Settings, Calendars, Export.
      Thunderbird: Events and Tasks, Export. Outlook: File, Save Calendar. Apple Calendar: File, Export.</p>
    <form id="icsf"><label>Calendar file (.ics)<input type="file" name="file" accept=".ics,text/calendar" required></label>
      <div class="row"><label>Kind (optional)<input name="category" placeholder="Worship service, Farm, Board meeting…"></label><label>Ministry or project (optional)<select name="program">${programOptions('')}</select></label></div>
      <p class="muted">Events already in the calendar (the same date and name) are skipped. A repeating event comes in once, on its first date.</p>
      <div class="actions"><button class="primary">Import</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#icsf').onsubmit = async e => {
    e.preventDefault();
    const f = $('#icsf [name=file]').files[0]; if (!f) return;
    const v = form($('#icsf'));
    const r = await act(async () => post('/api/events/import-ics', { text: await readTextFile(f), category: v.category, program: v.program, entity: WS() }));
    closeModal();
    modal(`<h1>Calendar imported</h1><p>${r.added} of ${r.found} event${r.found === 1 ? '' : 's'} added.${r.repeating ? ` ${r.repeating} repeating event${r.repeating === 1 ? ' was' : 's were'} added on the first date only; use Repeats on the event to add the rest.` : ''}</p>
      ${r.skipped.length ? `<h2>Skipped</h2><ul>${r.skipped.slice(0, 50).map(s => `<li>${esc(s)}</li>`).join('')}</ul>${r.skipped.length > 50 ? `<p class="muted">and ${r.skipped.length - 50} more</p>` : ''}` : ''}
      <div class="actions"><button class="primary" onclick="closeModal();render()">Done</button></div>`);
  };
}

// ---------- Correspondence ----------
views.correspondence = async id => {
  if (id) return correspondenceMessage(id);
  const list = await get('/api/correspondence?entity=' + encodeURIComponent(WS()));
  const q = (location.hash.split('?')[1] || '').match(/q=([^&]*)/), term = q ? decodeURIComponent(q[1]).toLowerCase() : '';
  const rows = term ? list.filter(m => [m.subject, m.from, m.to].join(' ').toLowerCase().includes(term)) : list;
  main(`<h1>Correspondence<span class="grow"></span><button onclick="window.print()">Print</button><button class="primary" onclick="importMailDialog()">Import email</button></h1>
    <p class="muted">Letters and email kept with the organization's records. Email comes in from .eml or .mbox files saved on this computer; DRMA™ never signs in to a mail account.</p>
    <div class="panel no-print"><form id="cqf" class="row"><label>Search subject, sender or recipient<input name="q" value="${esc(term)}"></label><div class="fit"><button>Search</button></div></form></div>
    ${rows.length ? `<table><tr><th>Date</th><th>Subject</th><th>From</th><th>To</th><th></th></tr>${rows.map(m => `<tr class="click" onclick='location.hash="#/correspondence/"+encodeURIComponent(${JSON.stringify(m.id)})'>
      <td>${esc(m.date)}</td><td>${esc(m.subject)}${m.attachments.length ? ` <small class="muted">(${m.attachments.length} attachment${m.attachments.length === 1 ? '' : 's'})</small>` : ''}</td><td>${esc(m.from)}</td><td>${esc(m.to)}</td><td>${m.direction ? pill(m.direction) : ''}</td></tr>`).join('')}</table>`
      : `<p class="muted">${term ? 'Nothing matches.' : 'No correspondence yet.'}</p>`}`);
  $('#cqf').onsubmit = e => { e.preventDefault(); const t = form($('#cqf')).q.trim(); location.hash = '#/correspondence' + (t ? '?q=' + encodeURIComponent(t) : ''); };
};
async function correspondenceMessage(id) {
  const m = await get('/api/correspondence/' + encodeURIComponent(id));
  main(`<h1><a href="#/correspondence">Correspondence</a> / ${esc(m.subject)}<span class="grow"></span><button onclick="window.print()">Print</button><button class="danger no-print" onclick='deleteMail(${JSON.stringify(m.id)})'>Delete</button></h1>
    <div class="panel"><table class="kv"><tr><th>From</th><td>${esc(m.from)}</td></tr><tr><th>To</th><td>${esc(m.to)}</td></tr>${m.cc ? `<tr><th>Cc</th><td>${esc(m.cc)}</td></tr>` : ''}
      <tr><th>Date</th><td>${esc(m.date)}</td></tr>${m.attachments.length ? `<tr><th>Attachments</th><td>${m.attachments.map(esc).join(', ')} <small class="muted">(not imported: save them from your mail program into the corporate kit)</small></td></tr>` : ''}
      <tr><th>Imported</th><td>${esc(m.imported)}</td></tr></table>
      <div style="white-space:pre-wrap;margin-top:14px;border-top:1px solid var(--line);padding-top:12px">${esc(m.body)}</div></div>`);
}
async function deleteMail(id) { if (!confirm('Delete this message from DRMA™? Your mail program keeps its own copy.')) return; await act(() => api('DELETE', '/api/correspondence/' + encodeURIComponent(id)), 'Deleted'); location.hash = '#/correspondence'; }
function importMailDialog() {
  modal(`<h1>Import email</h1>
    <p class="muted">Save the messages as files first. Thunderbird: select messages, right-click, Save As (.eml), or use the ImportExportTools NG add-on to export a folder as .mbox.
      Proton Mail: open a message, More, Export (.eml). Outlook: drag a message to a folder, or File, Save As. Gmail: Google Takeout gives an .mbox file.</p>
    <form id="mlf"><label>Email files (.eml or .mbox, several at once)<input type="file" name="files" accept=".eml,.mbox,message/rfc822" multiple required></label>
      <label>These messages were<select name="direction"><option value="">Not marked</option><option value="received">Received</option><option value="sent">Sent</option></select></label>
      <p class="muted">Each message becomes a note in the Correspondence folder of the vault. Attachments are listed by name but not imported. A message imported before (same Message-ID) is skipped.</p>
      <div class="actions"><button class="primary">Import</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#mlf').onsubmit = async e => {
    e.preventDefault();
    const fs = [...$('#mlf [name=files]').files]; if (!fs.length) return;
    const files = await Promise.all(fs.map(async f => ({ name: f.name, text: await readTextFile(f) })));
    const r = await act(() => post('/api/correspondence/import', { files, entity: WS(), direction: form($('#mlf')).direction }));
    closeModal(); toast(`${r.added} message${r.added === 1 ? '' : 's'} imported${r.skipped ? `, ${r.skipped} already here` : ''}${r.unreadable ? `, ${r.unreadable} not readable` : ''}`); render();
  };
}

// ---------- Organizational chart ----------
views.orgchart = async () => {
  const all = (await get('/api/officers')).filter(o => o.current && o.entity === WS());
  const key = s => String(s || '').trim().toLowerCase();
  // "Reports to" names an office (Treasurer), a person (Casey Placeholder) or a body (Board of Directors).
  const boss = o => { const k = key(o.reports_to); if (!k) return null; return all.find(x => x !== o && (key(x.title) === k || key(x.display) === k || key(`${x.title} ${x.display}`) === k)) || null; };
  const kids = new Map(all.map(o => [o.id, []])), tops = [];
  for (const o of all) { const b = boss(o); b ? kids.get(b.id).push(o) : tops.push(o); }
  const box = o => `<li><a class="ocard" href="#/officer/${encodeURIComponent(o.id)}"><strong>${esc(o.title)}</strong><span>${esc(o.display || '—')}</span>${o.department ? `<small>${esc(o.department)}</small>` : ''}</a>
    ${kids.get(o.id).length ? `<ul>${kids.get(o.id).map(box).join('')}</ul>` : ''}</li>`;
  const groups = new Map();
  for (const o of tops) { const g = o.reports_to ? String(o.reports_to).trim() : o.body || 'Officers'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(o); }
  main(`<h1>Organizational Chart<span class="grow"></span><button onclick="window.print()">Print</button><a class="btn no-print" href="#/officers">Officers and Directors</a></h1>
    <p class="muted">Drawn from each current officer's <strong>Reports to</strong> on their profile page. Name an office, a person or a body there (for example Treasurer, or Board of Directors).</p>
    ${all.length ? `<div class="orgchart">${[...groups].map(([g, list]) => `<ul><li><span class="ocard body"><strong>${esc(g)}</strong></span><ul>${list.map(box).join('')}</ul></li></ul>`).join('')}</div>`
      : '<p class="muted">No current officers in this workspace yet.</p>'}`);
};

// A chart wider than the page is printed smaller so it fits across the paper.
window.addEventListener('beforeprint', () => { const c = document.querySelector('.orgchart'); if (!c) return; const w = c.scrollWidth, fit = 1000; c.style.zoom = w > fit ? (fit / w).toFixed(3) : ''; });
window.addEventListener('afterprint', () => { const c = document.querySelector('.orgchart'); if (c) c.style.zoom = ''; });

// ---------- Vault browser (read only) ----------
views.vault = async () => {
  const qs = new URLSearchParams(location.hash.split('?')[1] || ''), at = qs.get('path') || '', file = qs.get('file'), q = qs.get('q');
  const crumbs = p => { const parts = p ? p.split('/') : []; return `<a href="#/vault">Vault</a>${parts.map((x, i) => ` / <a href="#/vault?path=${encodeURIComponent(parts.slice(0, i + 1).join('/'))}">${esc(x)}</a>`).join('')}`; };
  const searchBox = `<div class="panel no-print"><form id="vqf" class="row"><label>Search the vault (names and words in notes)<input name="q" value="${esc(q || '')}"></label><div class="fit"><button>Search</button></div></form></div>`;
  let body;
  if (q) {
    const r = await get('/api/vault/search?q=' + encodeURIComponent(q));
    body = `${searchBox}<p class="no-print"><a href="#/vault">← Back to the vault's folders</a></p><h2>${r.results.length} result${r.results.length === 1 ? '' : 's'} for “${esc(q)}”${r.more ? ' (search stopped early: add a word to narrow it)' : ''}</h2>
      ${r.results.map(x => `<div class="panel"><a href="#/vault?file=${encodeURIComponent(x.path)}"><strong>${esc(x.name)}</strong></a><br><small class="muted">${esc(x.path)}</small>${x.snippet ? `<p>${esc(x.snippet)}</p>` : ''}</div>`).join('') || `<p class="muted">Nothing found in ${r.searched} notes. Try other words, fewer words, or part of a word, in the box above.</p>`}`;
  } else if (file) {
    const f = await get('/api/vault/file?path=' + encodeURIComponent(file));
    const dir = f.path.split('/').slice(0, -1).join('/');
    const text = f.ext === '.md' ? f.text.replace(/^---\n[\s\S]*?\n---\n/, '') : f.text;
    body = `${searchBox}<p>${crumbs(dir)} / ${esc(f.name)}</p><p class="muted">${(f.size / 1024).toFixed(1)} KB · changed ${esc(f.modified)}</p>
      <div class="actions no-print"><a class="btn" href="obsidian://open?vault=${encodeURIComponent(String(S.config?.vault || '').split(/[\\/]/).filter(Boolean).pop() || '')}&file=${encodeURIComponent(f.path.replace(/\.md$/i, ''))}" title="Opens in Obsidian when it is installed">Open in Obsidian</a>${f.text !== null ? `<button onclick='saveVaultCopy(${JSON.stringify(f.path)})'>Save a copy</button>` : ''}</div>
      ${f.text === null ? `<p class="muted">${f.too_large ? 'This file is too large to show here.' : 'Only notes (.md) and text files (.txt) are shown here. Open the file from its folder.'}</p>`
        : `<div class="panel ${f.ext === '.md' ? 'guide' : ''}">${f.ext === '.md' ? guideHtml(text) : `<pre style="white-space:pre-wrap">${esc(text)}</pre>`}</div>`}`;
  } else {
    const d = await get('/api/vault/list?path=' + encodeURIComponent(at));
    body = `${searchBox}<p>${crumbs(d.path)}</p>${d.items.length ? `<table><tr><th>Name</th><th>Changed</th><th class="n">Size</th></tr>${d.items.map(x => `<tr class="click" onclick='location.hash=${JSON.stringify(x.folder ? '#/vault?path=' + encodeURIComponent(x.path) : '#/vault?file=' + encodeURIComponent(x.path))}'>
      <td>${x.folder ? '📁 ' : ''}${esc(x.name)}</td><td>${esc(x.modified)}</td><td class="n">${x.folder ? '' : (x.size / 1024).toFixed(1) + ' KB'}</td></tr>`).join('')}</table>` : '<p class="muted">This folder is empty.</p>'}`;
  }
  main(`<h1>Vault Browser</h1><p class="muted">Every folder and note in <strong>${esc(String(S.config?.vault || 'the vault').split(/[\\/]/).filter(Boolean).pop())}</strong>, read only. Nothing can be changed or deleted from here.${S.settings.demonstration ? ' This is the demonstration vault; run DRMA on your own vault to browse it.' : ''}</p>${body}`);
  // Searching the same words again (same address) runs the search again instead of doing nothing.
  $('#vqf')?.addEventListener('submit', e => { e.preventDefault(); const t = form($('#vqf')).q.trim(), h = '#/vault' + (t ? '?q=' + encodeURIComponent(t) : ''); if (location.hash === h) render(); else location.hash = h; });
};
async function saveVaultCopy(p) { const f = await get('/api/vault/file?path=' + encodeURIComponent(p)); await exportData(f.name, f.text, f.name); }
