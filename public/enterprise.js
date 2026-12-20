// Enterprise Administration: records on the Master Instrument's forms and registers, the six volumes in the
// Corporate Kit, and memorandum amounts kept off the ledger. Shares helpers and state (S) with app.js and modules.js.

let entTab = 'records', entForms = {};
const entityLabel = id => id === 'main' ? S.settings.name : S.entities.find(e => e.id === id)?.name || id;
const allEntityOptions = sel => `<option value="main" ${sel === 'main' ? 'selected' : ''}>${esc(S.settings.name)}</option>` + S.entities.map(e => `<option value="${esc(e.id)}" ${e.id === sel ? 'selected' : ''}>${esc(e.name)}</option>`).join('');

views.enterprise = async () => {
  entForms = await get('/api/enterprise/forms');
  main(`<h1>Enterprise Administration<span class="grow"></span><button class="primary" onclick="editEnterprise()">New record</button></h1>
    <div class="panel muted">Records here are memorandum records: they point to transactions posted the normal way and never post to the ledger themselves. Nothing here adopts, executes or amends a governing instrument.</div>
    ${tabs('etabs', [['records', 'Records'], ['forms', 'Forms and registers'], ['volumes', 'The six volumes'], ['memo', 'Memorandum amounts']], entTab)}<div id="ebody"></div>`);
  onTabs('etabs', k => { entTab = k; drawEnterprise(); });
  drawEnterprise();
};

async function drawEnterprise() {
  const box = $('#ebody');
  if (entTab === 'records') {
    const all = await get('/api/enterprise/records');
    box.innerHTML = `<div class="panel row no-print"><label>Organization<select id="ef-ent"><option value="">All</option>${allEntityOptions('')}</select></label>
      <label>Form<select id="ef-form"><option value="">All</option>${Object.entries(entForms).map(([k, f]) => `<option value="${esc(k)}">${esc(k)} ${esc(f.title)}</option>`).join('')}</select></label>
      <label>Search<input id="ef-q" placeholder="Title, project, reference…"></label></div><div id="elist"></div>`;
    const draw = () => {
      const en = $('#ef-ent').value, fm = $('#ef-form').value, q = $('#ef-q').value.toLowerCase();
      const rows = all.filter(r => (!en || r.entity === en) && (!fm || r.form === fm) && (!q || [r.title, r.project, r.governing, ...(r.transactions || [])].join(' ').toLowerCase().includes(q)));
      $('#elist').innerHTML = rows.length ? `<table><tr><th>Date</th><th>Form</th><th>Title</th><th>Organization</th><th>Project</th><th>References</th><th class="n">Memorandum</th><th>Rev.</th></tr>
        ${rows.map(r => `<tr class="click" onclick="openEnterprise('${esc(r.record_id)}')"><td>${esc(r.date)}</td><td>${esc(r.form)}</td><td>${esc(r.title)}</td><td>${esc(entityLabel(r.entity))}</td>
          <td>${esc(programName(r.project))}</td><td>${esc((r.transactions || []).join(', '))}</td><td class="n">${(r.memorandum || []).length ? money(r.memorandum.reduce((t, m) => t + Number(m.amount), 0)) : ''}</td><td>${esc(r.revision)}</td></tr>`).join('')}</table>`
        : '<p class="muted">No records yet. Choose New record and pick a form from Volume III.</p>';
    };
    ['#ef-ent', '#ef-form'].forEach(s => $(s).onchange = draw); $('#ef-q').oninput = draw; draw();
  } else if (entTab === 'forms') {
    const rows = Object.entries(entForms);
    box.innerHTML = `<table><tr><th>Form</th><th>Title</th><th>Kind</th><th>Purpose</th><th>Form text</th><th></th></tr>
      ${rows.map(([k, f]) => `<tr><td>${esc(k)}</td><td>${esc(f.title)}</td><td>${f.register ? 'Register' : 'Form'}</td><td>${esc(f.purpose)}</td><td>${f.text ? 'In the archive' : '<span class="muted">Title only</span>'}</td>
        <td><button class="small" onclick="editEnterprise(null, '${esc(k)}')">Use</button></td></tr>`).join('')}</table>`;
  } else if (entTab === 'volumes') {
    const vols = await get('/api/enterprise/volumes');
    const root = vols[0]?.path.split('/').slice(0, -1).join('/') || '';
    box.innerHTML = `<div class="panel"><form id="vf" class="row"><label>Kept in the Corporate Kit of<select name="instruments_entity">${allEntityOptions(S.settings.instruments_entity || 'main')}</select></label>
      <label>Folder<input name="instruments_folder" value="${esc(S.settings.instruments_folder || 'Master Instrument')}"></label><button>Save</button>
      <button type="button" onclick="setupVolumes()">Set up the six volume folders</button></form>
      <p class="muted">Folder: ${esc(root)}. To bring in instrument notes, open Corporate Kit, choose this folder and use Import .zip. Filed instruments keep <code>adopted: false</code> until the organization adopts them.</p></div>
      ${vols.map(v => `<h2>${esc(v.folder)} <span class="muted" style="font-weight:400;font-size:13px">${esc(v.holds)}</span></h2>
        ${!v.exists ? '<p class="muted">Not set up yet.</p>' : v.documents.length ? `<table><tr><th>ID</th><th>Title</th><th>Version</th><th>Adopted</th></tr>
          ${v.documents.map(d => `<tr><td>${esc(d.document_id)}</td><td>${esc(d.title)}</td><td>${esc(d.version)}</td><td>${d.adopted ? 'Yes' : 'No'}</td></tr>`).join('')}</table>` : '<p class="muted">Empty.</p>'}`).join('')}`;
    $('#vf').onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); await act(() => post('/api/settings', f), 'Saved'); await refresh(); drawEnterprise(); };
  } else {
    const rows = await get('/api/enterprise/memorandum');
    box.innerHTML = `<p class="muted">Internal service valuations, projected liabilities, hypothetical credits and other analysis amounts from the records. They are not in the journal, the reports or the financial statements.</p>
      ${rows.length ? `<table><tr><th>Organization</th><th>Form</th><th>Item</th><th class="n">Records</th><th class="n">Amount</th></tr>${rows.map(r => `<tr><td>${esc(entityLabel(r.entity))}</td><td>${esc(r.form)}</td><td>${esc(r.label)}</td><td class="n">${r.records}</td><td class="n">${money(r.amount)}</td></tr>`).join('')}</table>` : '<p class="muted">No memorandum amounts yet.</p>'}`;
  }
}

async function setupVolumes() {
  const r = await act(() => post('/api/enterprise/volumes/setup'));
  toast(r.made.length ? `Made ${r.made.length} folders in ${r.root}` : 'The six folders were already there');
  await refresh(); drawEnterprise();
}

async function openEnterprise(id) {
  const h = await act(() => get(`/api/enterprise/records/${encodeURIComponent(id)}`));
  const r = h.at(-1);
  modal(`<h1>${esc(r.form)} ${esc(r.title)}</h1>
    <p>${esc(entForms[r.form]?.title || r.form_title)} · ${esc(entityLabel(r.entity))} · ${esc(r.date)} · revision ${r.revision}</p>
    ${r.project ? `<p>Project: ${esc(programName(r.project))}</p>` : ''}
    ${(r.transactions || []).length ? `<p>On the books: ${r.transactions.map(t => /^(JE|GB)/.test(t) ? `<a href="javascript:viewEntry('${esc(t)}')">${esc(t)}</a>` : `<a href="#/${/^BILL/.test(t) ? 'bill' : 'invoice'}/${encodeURIComponent(t)}" onclick="closeModal()">${esc(t)}</a>`).join(', ')}</p>` : ''}
    ${(r.memorandum || []).length ? `<h2>Memorandum amounts</h2><p class="muted">Not posted to the ledger.</p><table>${r.memorandum.map(m => `<tr><td>${esc(m.label)}</td><td class="n">${money(m.amount)}</td><td>${esc(m.basis)}</td></tr>`).join('')}</table>` : ''}
    ${r.governing ? `<p>Governing articles and schedules: ${esc(r.governing)}</p>` : ''}
    ${r.notes ? `<h2>Notes</h2><p style="white-space:pre-wrap">${esc(r.notes)}</p>` : ''}
    <div class="row"><button class="primary" onclick="enterpriseDocument('${esc(id)}')">Prepare document</button><button onclick="editEnterprise('${esc(id)}')">Revise</button></div>
    <h2>Revisions</h2><table>${h.map(x => `<tr><td>${x.revision}</td><td>${esc(x.created_at)}</td><td><code style="font-size:11px">${esc(x.content_digest)}</code></td></tr>`).join('')}</table>`);
}

// The document is filled in from the records, then shown for editing; it is filed only when saved.
async function enterpriseDocument(id) {
  const d = await act(() => get(`/api/enterprise/records/${encodeURIComponent(id)}/document`));
  modal(`<h1>Prepare document</h1><p class="muted">Filled in from the records. Edit anything before saving; it is saved to the Corporate Kit as a new note and is not adopted or signed by saving.</p>
    <form id="edoc"><div class="row"><label>Title<input name="title" value="${esc(d.title)}"></label>
      <label>Folder<select name="folder">${S.kitFolders.map(f => `<option ${f === d.folder ? 'selected' : ''}>${esc(f)}</option>`).join('')}${S.kitFolders.includes(d.folder) ? '' : `<option selected>${esc(d.folder)}</option>`}</select></label></div>
    <label>Document<textarea name="body" rows="22" style="font-family:ui-monospace,monospace;font-size:12px">${esc(d.body)}</textarea></label>
    <div class="row"><button class="primary">Save to Corporate Kit</button><button type="button" onclick="openEnterprise('${esc(id)}')">Back</button></div></form>`);
  $('#edoc').onsubmit = async e => {
    e.preventDefault();
    const r = await act(() => post(`/api/enterprise/records/${encodeURIComponent(id)}/document`, Object.fromEntries(new FormData(e.target))), 'Saved to the Corporate Kit');
    closeModal(); toast(`Saved: ${r.path}`); await refresh();
  };
}

async function editEnterprise(id, formId) {
  const r = id ? (await get(`/api/enterprise/records/${encodeURIComponent(id)}`)).at(-1) : { form: formId || Object.keys(entForms)[0], entity: 'main', date: S.today, memorandum: [], transactions: [], officers: [], fields: {} };
  const officers = await get('/api/officers');
  const form = () => entForms[$('#ent-form [name=form]').value] || { fields: [] };
  const fieldInputs = f => (f.fields || []).map(k => `<label>${esc(k)}<input data-field="${esc(k)}" value="${esc(r.fields?.[k] || '')}"></label>`).join('');
  const memoRow = (m = {}) => `<tr><td><input name="mlabel" value="${esc(m.label)}" placeholder="e.g. Internal service valuation"></td><td><input name="mamount" type="number" step="0.01" value="${esc(m.amount)}"></td><td><input name="mbasis" value="${esc(m.basis)}" placeholder="How it was worked out"></td><td><button class="small" type="button" onclick="this.closest('tr').remove()">✕</button></td></tr>`;
  modal(`<h1>${id ? 'Revise ' + esc(r.form) : 'New record'}</h1><form id="ent-form">
    <div class="row"><label>Form<select name="form" ${id ? 'disabled' : ''}>${Object.entries(entForms).map(([k, f]) => `<option value="${esc(k)}" ${r.form === k ? 'selected' : ''}>${esc(k)} ${esc(f.title)}</option>`).join('')}</select></label>
      <label class="fit">Date<input type="date" name="date" value="${esc(r.date)}"></label></div>
    <div class="row"><label>Title<input name="title" required maxlength="200" value="${esc(r.title)}"></label>
      <label>Organization<select name="entity">${allEntityOptions(r.entity)}</select></label></div>
    <div id="ent-own"></div>
    <div id="ent-generic">
    <div class="row"><label>Project<select name="project"><option value="">None</option>${S.programs.map(p => `<option value="${esc(p.id)}" ${p.id === r.project ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <label>Counterparty<select name="contact">${personOptions(r.contact, 'None')}</select></label></div>
    <label>Officers and authorized representatives<select name="officers" multiple size="4">${officers.map(o => `<option value="${esc(o.id)}" ${(r.officers || []).includes(o.id) ? 'selected' : ''}>${esc(o.display || o.name)}, ${esc(o.title)} (${esc(entityLabel(o.entity))})</option>`).join('')}</select></label>
    <label>Transactions on the books (journal entry, invoice or bill numbers, separated by commas)<input name="transactions" value="${esc((r.transactions || []).join(', '))}" placeholder="JE-0004, BILL-0002"></label>
    <label>Governing articles and schedules<input name="governing" value="${esc(r.governing)}" placeholder="e.g. Article 12; Schedule F"></label>
    <div id="ent-fields" class="row">${fieldInputs(entForms[r.form] || {})}</div>
    <h2>Memorandum amounts <span class="muted" style="font-weight:400;font-size:13px">not posted to the ledger</span></h2>
    <table id="ent-memo"><tr><th>Item</th><th>Amount</th><th>Basis</th><th></th></tr>${(r.memorandum || []).map(memoRow).join('')}</table>
    <button class="small" type="button" id="ent-memo-add">Add amount</button>
    <label>Supporting evidence (vault paths or descriptions, one per line)<textarea name="evidence" rows="2">${esc((r.evidence || []).join('\n'))}</textarea></label>
    <label>Notes<textarea name="notes" rows="6" maxlength="100000">${esc(r.notes)}</textarea></label>
    </div>
    <button class="primary" type="submit">${id ? 'Save new revision' : 'Save'}</button></form>`);
  $('#ent-memo-add').onclick = () => $('#ent-memo').insertAdjacentHTML('beforeend', memoRow());
  // A form whose own text is written in the vault opens with its own parts and lines; the others with the general fields.
  const had = Object.fromEntries((r.entries || []).map(x => [x.key, x.value]));
  const showForm = async formId => {
    const own = $('#ent-own'), gen = $('#ent-generic');
    if (!entForms[formId]?.written) { own.innerHTML = ''; gen.style.display = ''; return; }
    const sc = await get(`/api/enterprise/forms/${encodeURIComponent(formId)}/schema`);
    gen.style.display = 'none';
    own.innerHTML = entFormHtml(sc, had);
    own.querySelectorAll('[data-addrow]').forEach(b => b.onclick = () => { const t = own.querySelector(`table[data-key="${CSS.escape(b.dataset.addrow)}"]`); t.insertAdjacentHTML('beforeend', `<tr>${[...t.rows[0].cells].map(() => '<td><input></td>').join('')}</tr>`); });
  };
  showForm(r.form);
  if (!id) $('#ent-form [name=form]').onchange = () => { $('#ent-fields').innerHTML = fieldInputs(form()); showForm($('#ent-form [name=form]').value); };
  $('#ent-form').onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    const b = {
      form: id ? r.form : f.form.value, entity: f.entity.value, title: f.title.value, date: f.date.value, project: f.project.value, contact: f.contact.value,
      officers: [...f.officers.selectedOptions].map(o => o.value),
      transactions: f.transactions.value.split(',').map(x => x.trim()).filter(Boolean), governing: f.governing.value,
      evidence: f.evidence.value.split('\n').map(x => x.trim()).filter(Boolean), notes: f.notes.value,
      fields: Object.fromEntries($$('#ent-fields [data-field]').filter(i => i.value).map(i => [i.dataset.field, i.value])),
      entries: entFormValues($('#ent-own')),
      memorandum: $$('#ent-memo tr').slice(1).map(tr => ({ label: tr.querySelector('[name=mlabel]').value, amount: tr.querySelector('[name=mamount]').value, basis: tr.querySelector('[name=mbasis]').value })).filter(m => m.label || m.amount),
    };
    if (id) b.expected_revision = r.revision;
    const saved = await act(() => post('/api/enterprise/records' + (id ? '/' + encodeURIComponent(id) : ''), b), id ? 'New revision saved' : 'Saved');
    closeModal(); if (location.hash === '#/enterprise') drawEnterprise(); openEnterprise(saved.record_id);
  };
}

// A form's own parts, sections, lines, tick-lists and tables, as written in its Volume III note.
function entFormHtml(sc, had = {}) {
  const val = k => had[k] || '';
  const arr = k => { try { const v = JSON.parse(had[k] || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const item = it => {
    if (it.type === 'heading') return `<h3 class="ent-sec">${esc(it.text)}</h3>`;
    if (it.type === 'text') return `<p class="muted">${esc(it.text)}</p>`;
    if (it.type === 'field') return `<label>${esc(it.label)}<input data-entry="${esc(it.key)}" value="${esc(val(it.key))}"></label>`;
    if (it.type === 'checks') { const on = new Set(arr(it.key)); return `<div class="ent-checks" data-checks="${esc(it.key)}">${it.options.map(o => `<label class="ent-check"><input type="checkbox" value="${esc(o)}" ${on.has(o) ? 'checked' : ''}> ${esc(o)}</label>`).join('')}</div>`; }
    if (it.type === 'table') { const rows = arr(it.key); const n = Math.max(it.rows, rows.length); return `<table class="keep-table" data-key="${esc(it.key)}"><tr>${it.columns.map(c => `<th>${esc(c)}</th>`).join('')}</tr>${Array.from({ length: n }, (_, ri) => `<tr>${it.columns.map((_, ci) => `<td><input value="${esc((rows[ri] || [])[ci] || '')}"></td>`).join('')}</tr>`).join('')}</table><button type="button" class="small" data-addrow="${esc(it.key)}">Add row</button>`; }
    return '';
  };
  return `<div class="panel"><strong>${esc(sc.title)}</strong> <span class="muted">${esc(sc.reference)}${sc.version ? ' · Version ' + esc(sc.version) : ''}</span>
      ${sc.governing ? `<div class="muted">Governing Provisions: ${esc(sc.governing)}</div>` : ''}${sc.schedules ? `<div class="muted">Associated Schedules: ${esc(sc.schedules)}</div>` : ''}</div>
    ${sc.parts.map((p, i) => `<details class="ent-part" ${i === 0 ? 'open' : ''}><summary>${esc(p.heading)}</summary>${p.items.map(item).join('')}</details>`).join('')}`;
}
function entFormValues(root) {
  if (!root || !root.children.length) return {};
  const out = {};
  root.querySelectorAll('[data-entry]').forEach(i => { if (i.value.trim()) out[i.dataset.entry] = i.value; });
  root.querySelectorAll('[data-checks]').forEach(d => { const v = [...d.querySelectorAll('input:checked')].map(i => i.value); if (v.length) out[d.dataset.checks] = v; });
  root.querySelectorAll('table[data-key]').forEach(t => { const rows = [...t.rows].slice(1).map(tr => [...tr.querySelectorAll('input')].map(i => i.value)).filter(rw => rw.some(x => x.trim())); if (rows.length) out[t.dataset.key] = rows; });
  return out;
}
