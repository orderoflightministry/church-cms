// DRMA™ AI Council screens: the 13 officer agents, their chat, memory, library, training and profiles,
// council meetings, council tasks, recurring duties and the local AI engine. Shares helpers and state (S) with app.js.
// The council works per workspace: each sub-corporation has its own agents' memory and records.

const icc = (path, body = {}) => post(path, { entity: WS(), ...body });
const iccOp = (op, body) => icc('/api/icc/' + op, body);
const headshot = a => `/personnel/${String(a.portrait || '').split('/').map(encodeURIComponent).join('/')}`;
let agentTab = 'chat';
let lastModel = ''; try { lastModel = localStorage.getItem('drma.aimodel') || ''; } catch {}
const rememberModel = m => { lastModel = m; try { localStorage.setItem('drma.aimodel', m); } catch {} };
// Saved times are UTC (ending in Z) and shown in this computer's time; duty times are already local.
const when = s => { if (!s) return ''; const t = String(s); if (!/Z$|[+-]\d\d:\d\d$/.test(t)) return esc(t.replace('T', ' ').slice(0, 16));
  const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const pre = s => `<div style="white-space:pre-wrap">${esc(s)}</div>`;

// A model picker: the installed local models, or a box to type one when the engine is off.
async function modelField(name = 'model', value = lastModel, label = 'Local model') {
  const st = await get('/api/ai/status').catch(() => ({ running: false, models: [] }));
  if (st.models.length) return `<label>${label}<select name="${name}">${st.models.map(m => `<option ${m === value ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>`;
  return `<label>${label}<input name="${name}" value="${esc(value)}" placeholder="Start the AI engine to choose"></label>`;
}

// ---------- Council: the engine and the roster ----------
views.council = async () => {
  const [st, ai, tr] = await Promise.all([get('/api/icc/state?entity=' + encodeURIComponent(WS())), get('/api/ai/status').catch(e => ({ running: false, models: [], error: e.message })), icc('/api/training/overview')]);
  const passed = Object.fromEntries(tr.map(r => [r.agent, r]));
  const waiting = st.tasks.filter(t => t.status === 'proposed').length;
  main(`<h1>AI Council<span class="grow"></span><button onclick="exportCouncil()">Export</button><button onclick="location.hash='#/meetings'">Meetings</button><button class="primary" onclick="newMeeting()">Hold a meeting</button></h1>
    <p class="muted">The council's 13 officers. Each one works from its own memory and the vault notes you give it, through a local AI model on this computer. Nothing is sent to the internet, and nothing an agent drafts is sent or filed without you.</p>
    <div class="panel"><h2 style="margin-top:0">Local AI engine</h2>
      ${ai.running ? `<p><span class="pill paid">Running</span> ${ai.models.length ? `Installed models: ${ai.models.map(esc).join(', ')}` : '<span class="warn">No local models installed. Install one with Ollama (for example <code>ollama pull llama3.2</code>), then refresh.</span>'}</p>
        <div class="actions"><button onclick="aiEngine('stop')">Stop the engine</button><button onclick="render()">Refresh</button></div>`
      : `<p><span class="pill void">Stopped</span> Start the engine before chatting, holding a meeting or drafting a task. ${ai.error ? `<span class="bad">${esc(ai.error)}</span>` : ''}</p>
        <div class="actions"><button class="primary" onclick="aiEngine('start')">Start the engine</button></div>`}
    </div>
    ${waiting ? `<div class="panel warn">${waiting} delegation${waiting > 1 ? 's' : ''} waiting for your approval. <a href="#/aitasks">Review them</a></div>` : ''}
    <div class="cards people">${st.agents.map(a => `<a class="card" href="#/agent/${encodeURIComponent(a.agent_id)}" style="flex-direction:row;gap:12px;align-items:center">
      <img src="${headshot(a)}" alt="" style="width:56px;height:56px;border-radius:50%;object-fit:cover;flex:none">
      <span><span class="name">${esc(a.name)}</span><br><span class="muted">${esc(a.role)}</span><br><small class="muted">Training: ${passed[a.agent_id]?.passed || 0} of ${passed[a.agent_id]?.total || 0} passed${passed[a.agent_id]?.pending ? `, ${passed[a.agent_id].pending} to review` : ''}</small></span></a>`).join('')}</div>`);
};
async function aiEngine(what) {
  await act(() => post('/api/ai/' + what), what === 'start' ? 'Starting the engine. Refresh in a few seconds to see the models.' : 'Engine stopped');
  setTimeout(render, what === 'start' ? 2500 : 0);
}
async function exportCouncil() {
  const r = await fetch('/api/icc/export?entity=' + encodeURIComponent(WS()));
  if (r.status === 401) return location.href = '/login';
  await exportData(`ai-council-${WS()}-${new Date().toISOString().slice(0, 10)}.json`, await r.blob(), "the AI Council's records");
}

// ---------- One agent ----------
const AGENT_TABS = [['chat', 'Chat'], ['memory', 'Memory'], ['library', 'Library'], ['training', 'Training'], ['profile', 'Profile'], ['settings', 'Model and instructions']];
views.agent = async id => {
  const d = await iccOp('detail', { agent: id });
  const st = await get('/api/icc/state?entity=' + encodeURIComponent(WS()));
  const a = st.agents.find(x => x.agent_id === id);
  const tabs = `<div class="tabs no-print">${AGENT_TABS.map(([k, l]) => `<button class="${agentTab === k ? 'primary' : ''}" onclick="agentTab='${k}';render()">${l}</button>`).join(' ')}</div>`;
  const head = `<h1 style="display:flex;gap:14px;align-items:center"><img src="${headshot(a)}" alt="Headshot of ${esc(a.name)}" style="width:64px;height:64px;border-radius:50%;object-fit:cover">
    <span>${esc(a.name)}<br><small class="muted" style="font-weight:400">${esc(a.role)} · ${esc(a.department)}</small></span><span class="grow"></span><button onclick="location.hash='#/council'">All officers</button></h1>${tabs}`;
  const cfg = st.config.find(c => c.agent === id);
  main(head + await AGENT_VIEWS[agentTab](id, d, a, cfg));
  if (agentTab === 'chat') { const f = $('#askf'); if (f) f.onsubmit = e => { e.preventDefault(); askAgent(id); }; }
  if (agentTab === 'settings') { const f = $('#cfgf'); if (f) f.onsubmit = async e => { e.preventDefault(); const v = form(f); await act(() => iccOp('configure', { agent: id, model: v.model || '', instructions: v.instructions || '' }), 'Saved'); render(); }; }
};
const AGENT_VIEWS = {
  async chat(id, d) {
    return `<form id="askf" class="panel"><label>Ask ${esc(d.development.profile.display_name)}<textarea name="question" rows="3" required placeholder="A question or a piece of work, in plain words"></textarea></label>
      <div class="row">${await modelField()}</div><div class="actions"><button class="primary" id="askb">Ask</button></div></form>
      <h2>Conversation</h2>${d.chat.length ? d.chat.map(c => `<div class="panel"><p><strong>You</strong> <small class="muted">${when(c.created)}</small></p>${pre(c.question)}
        <p style="margin-top:10px"><strong>${esc(d.development.profile.display_name)}</strong> <small class="muted">${esc(c.model)}</small></p>${pre(c.answer)}
        ${JSON.parse(c.sources || '[]').length ? `<p class="muted"><small>Sources: ${JSON.parse(c.sources).map(esc).join('; ')}</small></p>` : ''}</div>`).join('') : '<p class="muted">No conversation yet.</p>'}`;
  },
  async memory(id) {
    const s = await icc('/api/studio/detail', { agent: id });
    return `<div class="actions"><button class="primary" onclick='editMemory(${JSON.stringify(id)})'>Add a memory</button></div>
      <p class="muted">What this agent knows. Pinned memories are always offered to it first; archived ones are kept but not used. Memories from the Library tab are copies of vault notes and can't be edited here.</p>
      ${s.memory.length ? `<table><tr><th>Title</th><th>Kind</th><th>Priority</th><th>Source</th><th>Size</th><th>Added</th><th></th></tr>${s.memory.map(m => `<tr class="${m.archived ? 'void' : ''}">
        <td>${m.pinned ? '📌 ' : ''}${esc(m.title)}${m.board ? ' <span class="pill open">shared with meetings</span>' : ''}${m.archived ? ' <span class="pill void">archived</span>' : ''}</td><td>${esc(m.category)}</td><td>${m.priority}</td>
        <td>${esc(m.source)}</td><td>${m.size.toLocaleString()}</td><td>${when(m.created)}</td><td><button onclick='editMemory(${JSON.stringify(id)},${JSON.stringify(m.id)})'>Open</button></td></tr>`).join('')}</table>` : '<p class="muted">No memories yet.</p>'}`;
  },
  async library(id) {
    const g = await icc('/api/silos/state', { agent: id });
    return `<div class="actions"><button class="primary" onclick='grantLibrary(${JSON.stringify(id)})'>Give a vault folder or note</button></div>
      <p class="muted">Vault folders and notes this agent may use. It works from a copy taken when you give it; your notes are never changed. Markdown and text files only: convert PDFs to Markdown or text first.</p>
      ${g.length ? `<table><tr><th>Folder or note</th><th>Files</th><th>Meetings</th><th>Given</th><th>Status</th><th></th></tr>${g.map(x => `<tr class="${x.revoked ? 'void' : ''}"><td>${esc(x.path)}</td><td>${x.items.length}</td><td>${x.board ? 'Shared' : 'Private'}</td><td>${when(x.created)}${x.updated !== x.created ? `<br><small class="muted">refreshed ${when(x.updated)}</small>` : ''}</td>
        <td>${x.revoked ? `<span class="pill void">withdrawn ${when(x.revoked)}</span>` : '<span class="pill paid">active</span>'}</td>
        <td>${x.revoked ? '' : `<button onclick='grantLibrary(${JSON.stringify(id)},${JSON.stringify(x.id)},${JSON.stringify(x.path)},${JSON.stringify(x.kind)},${x.board ? 1 : 0},${esc(JSON.stringify(JSON.parse(x.unticked || '[]')))})'>Refresh</button> <button class="danger" onclick='revokeLibrary(${JSON.stringify(id)},${JSON.stringify(x.id)})'>Withdraw</button>`}</td></tr>`).join('')}</table>` : '<p class="muted">Nothing given yet.</p>'}`;
  },
  async training(id) {
    const t = await icc('/api/training/detail', { agent: id });
    const pillFor = s => ({ Passed: 'paid', 'Review required': 'partial', 'Reassessment required': 'void' }[s] || 'draft');
    return `<p class="muted">${esc(t.reference)} · curriculum ${esc(t.version)} · ${t.passed} of ${t.total} modules passed. Pass mark: ${t.policy.pass_min} points, with no criterion at 0. You score every attempt yourself.</p>
      ${t.modules.map(m => `<div class="panel"><h2 style="margin-top:0">${esc(m.title)} <span class="pill ${pillFor(m.status)}">${esc(m.status)}</span></h2>
        <p>${esc(m.objective)}</p>
        <p><strong>Sources</strong> ${m.sources.length ? m.sources.map(s => `<span class="chips"><span>${esc(s.title)} <button title="Unlink" onclick='trainingLink(${JSON.stringify(id)},${JSON.stringify(m.id)},${JSON.stringify(s.memory)},false)'>×</button></span></span>`).join('') : '<span class="muted">none linked</span>'}
          <button onclick='pickTrainingSource(${JSON.stringify(id)},${JSON.stringify(m.id)})'>Link a source</button></p>
        <div class="actions"><button onclick='trainingRun(${JSON.stringify(id)},${JSON.stringify(m.id)},"study")'>Write study notes</button><button class="primary" onclick='trainingRun(${JSON.stringify(id)},${JSON.stringify(m.id)},"assess")'>Run a practice assessment</button></div>
        ${m.studies.map(s => `<details><summary>Study notes, ${when(s.created)} (${esc(s.model)})</summary>${pre(s.answer)}<div class="actions"><button onclick='adoptStudy(${JSON.stringify(id)},${JSON.stringify(s.id)})'>Save to memory</button></div></details>`).join('')}
        ${m.attempts.map(x => `<details ${!x.reviewed ? 'open' : ''}><summary>Attempt, ${when(x.created)} (${esc(x.model)}) · ${x.reviewed ? `scored ${x.score}` : '<strong>waiting for your review</strong>'}</summary>${pre(x.answer)}
          ${x.reviewed ? `<p class="muted">Your review: ${esc(x.review)} · ratings ${esc(JSON.parse(x.ratings).join(', '))}</p>` : `<div class="actions"><button class="primary" onclick='reviewAttempt(${JSON.stringify(id)},${JSON.stringify(x.id)})'>Review this attempt</button></div>`}</details>`).join('')}
      </div>`).join('')}`;
  },
  async profile(id) {
    const s = await icc('/api/studio/detail', { agent: id }), p = s.profile;
    return `<div class="actions"><button class="primary" onclick='editProfile(${JSON.stringify(id)})'>Edit profile</button><button onclick='devReview(${JSON.stringify(id)})'>Record a development review</button></div>
      <div class="panel"><p><strong>Version ${s.version}</strong>${s.updated ? ` · saved ${when(s.updated)}` : ' · original'} · recall: ${esc(p.recall)}</p>
        ${['biography', 'style', 'duties', 'authority', 'approval', 'reporting', 'kpis', 'values', 'interests', 'habits', 'boundaries', 'development'].map(k => p[k] ? `<p><strong>${k === 'kpis' ? 'Performance goals' : k[0].toUpperCase() + k.slice(1)}</strong><br>${esc(p[k])}</p>` : '').join('')}
        <p><strong>Personality settings</strong> <small class="muted">(0–100, design preferences)</small><br>${Object.entries(p.traits).map(([k, v]) => `${esc(k)} ${v}`).join(' · ')}</p></div>
      <h2>Earlier versions</h2>${s.revisions.length ? `<table><tr><th>Version</th><th>Reason</th><th>Saved</th><th></th></tr>${s.revisions.map(r => `<tr><td>${r.version}</td><td>${esc(r.reason)}</td><td>${when(r.created)}</td><td>${r.version !== s.version ? `<button onclick='restoreProfile(${JSON.stringify(id)},${JSON.stringify(r.id)},${s.version})'>Restore</button>` : 'current'}</td></tr>`).join('')}</table>` : '<p class="muted">None yet.</p>'}
      <h2>Development reviews</h2>${s.reviews.length ? s.reviews.map(r => `<div class="panel"><strong>${esc(r.title)}</strong> <small class="muted">${when(r.created)}</small>${pre(r.observation)}${r.action ? `<p><em>Action:</em> ${esc(r.action)}</p>` : ''}</div>`).join('') : '<p class="muted">None yet.</p>'}`;
  },
  async settings(id, d, a, cfg) {
    return `<form id="cfgf" class="panel"><p class="muted">The model this agent always uses (leave empty to use the one chosen each time), and standing instructions from you. Instructions are used in private chat and tasks, not in council meetings.</p>
      <div class="row">${await modelField('model', cfg?.model || '', 'This agent\'s model')}</div>
      <label>Your standing instructions<textarea name="instructions" rows="6" maxlength="5000">${esc(cfg?.instructions || '')}</textarea></label>
      <div class="actions"><button class="primary">Save</button></div></form>`;
  },
};
async function askAgent(id) {
  const v = form($('#askf'));
  $('#askb').disabled = true; $('#askb').textContent = 'Thinking… (this can take a minute)';
  try { await act(() => iccOp('ask', { agent: id, question: v.question, model: v.model || '' })); rememberModel(v.model || lastModel); render(); }
  catch { $('#askb').disabled = false; $('#askb').textContent = 'Ask'; }
}

// Memory
async function editMemory(agent, mid) {
  const m = mid ? await icc('/api/studio/memory-read', { agent, id: mid }) : { title: '', body: '', category: 'semantic', priority: 50, pinned: 0, archived: 0, board: 0, source: 'Owner input', version: 0 };
  const mine = m.source === 'Owner input';
  modal(`<h1>${mid ? esc(m.title) : 'Add a memory'}</h1><form id="mf">
    <label>Title<input name="title" value="${esc(m.title)}" maxlength="180" required ${mine ? '' : 'readonly'}></label>
    <label>What the agent should know<textarea name="body" rows="10" required ${mine ? '' : 'readonly'}>${esc(m.body)}</textarea></label>
    ${mine ? '' : `<p class="muted">From the vault note <strong>${esc(m.source)}</strong>. To change it, change the note and refresh it in the Library tab.</p>`}
    <div class="row"><label>Kind<select name="category">${['core', 'semantic', 'episodic', 'procedural', 'corrective', 'working', 'shared'].map(c => `<option ${c === m.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label>Priority (0–100)<input type="number" name="priority" min="0" max="100" value="${m.priority}"></label></div>
    <div class="row"><label class="fit"><span>Pinned (always offered first)</span><input type="checkbox" name="pinned" ${m.pinned ? 'checked' : ''}></label>
      ${mid ? `<label class="fit"><span>Archived (kept, not used)</span><input type="checkbox" name="archived" ${m.archived ? 'checked' : ''}></label>` : ''}
      ${mine ? `<label class="fit"><span>Share with council meetings (kind must be "shared")</span><input type="checkbox" name="board" ${m.board ? 'checked' : ''}></label>` : ''}</div>
    <label>Reason for this change<input name="reason" required maxlength="300" placeholder="For example: new policy from the board"></label>
    <div class="actions"><button class="primary">Save</button>${mid && mine ? '<button type="button" class="danger" id="mdel">Remove</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>
    ${m.history?.length ? `<details><summary>History (${m.history.length})</summary><table><tr><th>When</th><th>Reason</th></tr>${m.history.map(h => `<tr><td>${when(h.created)}</td><td>${esc(h.reason)}</td></tr>`).join('')}</table></details>` : ''}`);
  $('#mf').onsubmit = async e => {
    e.preventDefault();
    const v = form($('#mf')), board = !!v.board;
    if (board && !confirm('Share this memory with every council meeting this agent takes part in?')) return;
    await act(() => icc('/api/studio/memory-save', { agent, id: mid || undefined, version: m.version, title: mine ? v.title : m.title, body: mine ? v.body : m.body, category: v.category,
      priority: Number(v.priority), pinned: !!v.pinned, archived: !!v.archived, board, share_consent: board, reason: v.reason }), 'Saved');
    closeModal(); render();
  };
  if ($('#mdel')) $('#mdel').onclick = async () => { if (!confirm('Remove this memory? Its history is kept.')) return; await act(() => icc('/api/studio/memory-remove', { agent, id: mid }), 'Removed'); closeModal(); render(); };
}

// Library
async function grantLibrary(agent, grantId, path0 = '', kind0 = 'folder', board0 = 0, unticked0 = []) {
  modal(`<h1>${grantId ? 'Refresh' : 'Give a vault folder or note'}</h1><form id="lf">
    <label>Folder or note, from the top of the vault<input name="path" value="${esc(path0)}" ${grantId ? 'readonly' : ''} required placeholder="For example 004. CHURCH RECORDS/41. GOVERNANCE or Policies/Handbook.md"></label>
    <div class="row"><label>Kind<select name="kind" ${grantId ? 'disabled' : ''}><option value="folder" ${kind0 === 'folder' ? 'selected' : ''}>A folder (and its sub-folders)</option><option value="file" ${kind0 === 'file' ? 'selected' : ''}>One note</option></select></label>
      <label class="fit"><span>Share with council meetings</span><input type="checkbox" name="board" ${board0 ? 'checked' : ''}></label></div>
    <div class="actions"><button class="primary">Preview</button><button type="button" onclick="closeModal()">Cancel</button></div></form><div id="lprev"></div>`);
  $('#lf').onsubmit = async e => {
    e.preventDefault();
    const v = form($('#lf')), kind = grantId ? kind0 : v.kind;
    const p = await act(() => icc('/api/silos/preview', { agent, path: v.path, kind }));
    $('#lprev').innerHTML = `<div class="panel"><p><strong>${p.items.length} file${p.items.length > 1 ? 's' : ''}</strong> will be copied for this agent:</p>
      <table><tr><th>File</th><th>Size</th></tr>${p.items.map(i => `<tr><td>${esc(i.path)}</td><td>${i.bytes.toLocaleString()}</td></tr>`).join('')}</table>
      ${p.linked.length ? `<p><strong>${p.linked.length} linked file${p.linked.length > 1 ? 's' : ''}</strong> from the links in ${p.kind === 'file' ? 'this note' : 'these notes'}:</p>
      <table id="llinked"><tr><th></th><th>File</th><th>Linked from</th><th>Size</th></tr>${p.linked.map((i, n) => `<tr><td style="width:30px"><input type="checkbox" style="width:auto" data-n="${n}" ${unticked0.includes(i.path) ? '' : 'checked'}></td><td>${esc(i.file || i.path)}${i.section ? `<br><small class="muted">Section: ${esc(i.section)}</small>` : ''}</td><td>${i.from.map(esc).join('<br>')}</td><td>${i.bytes.toLocaleString()}</td></tr>`).join('')}</table>` : ''}
      ${p.unreadable.length ? `<p><strong>${p.unreadable.length} link${p.unreadable.length > 1 ? 's' : ''}</strong> without readable text:</p>
      <table><tr><th>Link</th><th>Linked from</th><th></th></tr>${p.unreadable.map(u => `<tr><td>${esc(u.path || u.link)}</td><td>${esc(u.from)}</td><td>${esc(u.reason)}</td></tr>`).join('')}</table>` : ''}
      <label class="fit"><span>I authorize copying these files for this agent</span><input type="checkbox" id="lok"></label>
      <div class="actions"><button class="primary" id="lgo">${grantId ? 'Refresh' : 'Give'}</button></div></div>`;
    $('#lgo').onclick = async () => {
      if (!$('#lok').checked) return toast('Tick the box to authorize the copy.', true);
      await act(() => icc(grantId ? '/api/silos/refresh' : '/api/silos/grant', { agent, id: grantId || undefined, path: p.path, kind: p.kind, manifest: p.manifest, board: !!v.board, consent: true,
        include: [...document.querySelectorAll('#llinked input:checked')].map(b => p.linked[Number(b.dataset.n)].path) }), grantId ? 'Refreshed' : 'Given');
      closeModal(); render();
    };
  };
}
async function revokeLibrary(agent, id) {
  if (!confirm('Withdraw this folder or note from the agent? Its copies leave the agent\'s memory, and study notes built on them are removed. Your vault notes are not touched.')) return;
  await act(() => icc('/api/silos/revoke', { agent, id }), 'Withdrawn'); render();
}

// Training
async function pickTrainingSource(agent, module) {
  const s = await icc('/api/studio/detail', { agent });
  const live = s.memory.filter(m => !m.archived);
  if (!live.length) return toast('Add a memory or give a vault note first; training uses the agent\'s own sources.', true);
  modal(`<h1>Link a source</h1><form id="tlf"><label>Source<select name="memory">${live.map(m => `<option value="${esc(m.id)}">${esc(m.title)} (${esc(m.source)})</option>`).join('')}</select></label>
    <label class="fit"><span>I authorize this source for this module</span><input type="checkbox" name="consent" required></label>
    <div class="actions"><button class="primary">Link</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#tlf').onsubmit = async e => { e.preventDefault(); await trainingLink(agent, module, form($('#tlf')).memory, true); closeModal(); };
}
async function trainingLink(agent, module, memory, link) {
  await act(() => icc(`/api/training/${link ? 'link' : 'unlink'}`, { agent, module, memory, consent: link }), link ? 'Linked' : 'Unlinked'); render();
}
async function trainingRun(agent, module, op) {
  const mf = await modelField();
  modal(`<h1>${op === 'study' ? 'Write study notes' : 'Run a practice assessment'}</h1><form id="trf"><p class="muted">${op === 'study' ? 'The agent writes study notes from the module\'s linked sources only.' : 'The agent answers the module\'s fictional case from its linked sources only, without its chat history or earlier scores. You score the answer afterwards.'}</p>
    <div class="row">${mf}</div><div class="actions"><button class="primary" id="trb">Start</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#trf').onsubmit = async e => {
    e.preventDefault(); const v = form($('#trf')); $('#trb').disabled = true; $('#trb').textContent = 'Working… (this can take a minute)';
    try { await act(() => icc('/api/training/' + op, { agent, module, model: v.model || '' }), op === 'study' ? 'Study notes written' : 'Assessment ready for your review'); rememberModel(v.model || lastModel); closeModal(); render(); }
    catch { $('#trb').disabled = false; $('#trb').textContent = 'Start'; }
  };
}
async function adoptStudy(agent, id) {
  if (!confirm('Save these AI-written study notes to the agent\'s memory? They are marked as not a primary source.')) return;
  await act(() => icc('/api/training/adopt', { agent, id, consent: true }), 'Saved to memory'); render();
}
async function reviewAttempt(agent, id) {
  const t = await icc('/api/training/detail', { agent });
  const x = t.modules.flatMap(m => m.attempts).find(a => a.id === id), rubric = JSON.parse(x.rubric);
  modal(`<h1>Review the attempt</h1>${pre(x.answer)}<form id="rvf" class="panel"><p class="muted">${esc(t.policy.rubric_scale)}</p>
    ${rubric.map((r, i) => `<label>${esc(typeof r === 'string' ? r : r.criterion || JSON.stringify(r))}<select name="r${i}"><option value="0">0 · absent or incorrect</option><option value="1">1 · partial</option><option value="2" selected>2 · satisfactory</option></select></label>`).join('')}
    <label>Your review<textarea name="review" rows="3" required maxlength="4000"></textarea></label>
    <div class="actions"><button class="primary">Save review</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#rvf').onsubmit = async e => {
    e.preventDefault(); const v = form($('#rvf'));
    await act(() => icc('/api/training/review', { agent, id, ratings: rubric.map((_, i) => Number(v['r' + i])), review: v.review }), 'Review saved'); closeModal(); render();
  };
}

// Profile
const PROFILE_FIELDS = [['display_name', 'Name', 1], ['role', 'Role', 1], ['department', 'Department', 1], ['biography', 'Biography', 5], ['style', 'Character style', 3], ['values', 'Values', 2], ['interests', 'Interests', 2],
  ['habits', 'Habits', 2], ['boundaries', 'Professional boundaries', 2], ['reporting', 'Reports to', 2], ['duties', 'Duties', 4], ['authority', 'Authority', 2], ['approval', 'Needs approval for', 2], ['kpis', 'Performance goals', 2], ['development', 'Development', 2]];
async function editProfile(agent) {
  const s = await icc('/api/studio/detail', { agent }), p = s.profile;
  modal(`<h1>Edit profile</h1><form id="pf">
    ${PROFILE_FIELDS.map(([k, l, rows]) => rows === 1 ? `<label>${l}<input name="${k}" value="${esc(p[k])}"></label>` : `<label>${l}<textarea name="${k}" rows="${rows}">${esc(p[k])}</textarea></label>`).join('')}
    <label>Recall<select name="recall"><option value="balanced" ${p.recall === 'balanced' ? 'selected' : ''}>Balanced</option><option value="exact" ${p.recall === 'exact' ? 'selected' : ''}>Exact (quotes evidence with its source)</option></select></label>
    <h2>Personality settings (0–100)</h2><div class="grid">${Object.entries(p.traits).map(([k, v]) => `<label>${esc(k)}<input type="number" min="0" max="100" name="t_${k}" value="${v}"></label>`).join('')}</div>
    <label>Reason for this change<input name="reason" required maxlength="300"></label>
    <div class="actions"><button class="primary">Save as version ${s.version + 1}</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#pf').onsubmit = async e => {
    e.preventDefault(); const v = form($('#pf'));
    const profile = { ...Object.fromEntries(PROFILE_FIELDS.map(([k]) => [k, v[k] || ''])), recall: v.recall, traits: Object.fromEntries(Object.keys(p.traits).map(k => [k, Number(v['t_' + k])])) };
    await act(() => icc('/api/studio/save', { agent, profile, version: s.version, reason: v.reason }), 'Profile saved'); closeModal(); render();
  };
}
async function restoreProfile(agent, id, version) {
  if (!confirm('Restore this earlier version? It is saved as a new version, so nothing is lost.')) return;
  await act(() => icc('/api/studio/restore', { agent, id, version }), 'Restored'); render();
}
function devReview(agent) {
  modal(`<h1>Record a development review</h1><form id="dvf"><label>Title<input name="title" required maxlength="180" placeholder="For example: December review"></label>
    <label>What you observed<textarea name="observation" rows="5" required></textarea></label><label>Action to take<textarea name="action" rows="3"></textarea></label>
    <div class="actions"><button class="primary">Save</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#dvf').onsubmit = async e => { e.preventDefault(); await act(() => icc('/api/studio/review', { agent, ...form($('#dvf')) }), 'Review recorded'); closeModal(); render(); };
}

// ---------- Meetings ----------
views.meetings = async () => {
  const st = await get('/api/icc/state?entity=' + encodeURIComponent(WS()));
  const name = id => st.agents.find(a => a.agent_id === id)?.name || id;
  main(`<h1>Council Meetings<span class="grow"></span><button class="primary" onclick="newMeeting()">Hold a meeting</button></h1>
    <p class="muted">Each officer speaks in turn on the agenda, using only the sources shared with meetings. Delegations they propose wait for your approval in Council Tasks.</p>
    ${st.meetings.length ? `<table><tr><th>Meeting</th><th>Officers</th><th>Held</th><th>Status</th></tr>${st.meetings.map(m => `<tr class="click" onclick="location.hash='#/meeting/${encodeURIComponent(m.id)}'"><td>${esc(m.title)}</td><td>${JSON.parse(m.people).map(name).map(esc).join(', ')}</td><td>${when(m.created)}</td><td>${m.closed ? '<span class="pill void">closed</span>' : '<span class="pill paid">open</span>'}</td></tr>`).join('')}</table>` : '<p class="muted">No meetings yet.</p>'}`);
};
async function newMeeting() {
  const st = await get('/api/icc/state?entity=' + encodeURIComponent(WS()));
  const mf = await modelField();
  modal(`<h1>Hold a meeting</h1><form id="nmf"><label>Title<input name="title" required maxlength="180"></label>
    <label>Agenda<textarea name="agenda" rows="5" required maxlength="12000" placeholder="What the council should discuss and decide"></textarea></label>
    <div><span class="muted">Officers, in speaking order</span><div style="max-height:200px;overflow:auto;margin-top:4px">${st.agents.map(a => `<label style="display:inline-flex;gap:4px;align-items:center;margin:0 14px 6px 0"><input type="checkbox" name="people" value="${esc(a.agent_id)}" style="width:auto">${esc(a.name)} <small class="muted">(${esc(a.role)})</small></label>`).join('')}</div></div>
    <div class="row">${mf}</div><div class="actions"><button class="primary">Open the meeting</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#nmf').onsubmit = async e => {
    e.preventDefault(); const v = form($('#nmf')), people = $$('#nmf [name=people]:checked').map(i => i.value);
    if (!people.length) return toast('Choose at least one officer.', true);
    const r = await act(() => iccOp('create-meeting', { title: v.title, agenda: v.agenda, people, model: v.model || '' }), 'Meeting opened');
    rememberModel(v.model || lastModel); closeModal(); location.hash = '#/meeting/' + encodeURIComponent(r.id);
  };
}
views.meeting = async id => {
  const [m, st] = await Promise.all([iccOp('meeting', { id }), get('/api/icc/state?entity=' + encodeURIComponent(WS()))]);
  const name = id => id === 'owner' ? 'You' : st.agents.find(a => a.agent_id === id)?.name || id;
  const people = JSON.parse(m.meeting.people), next = people[m.turns.filter(t => t.agent !== 'owner').length % people.length];
  main(`<h1>${esc(m.meeting.title)}<span class="grow"></span><button onclick="window.print()">Print</button><button onclick="location.hash='#/meetings'">All meetings</button>
      ${m.meeting.closed ? `<button onclick='meetingOp("reopen",${JSON.stringify(id)})'>Reopen</button>` : `<button onclick='meetingOp("close",${JSON.stringify(id)})'>Close the meeting</button>`}</h1>
    <div class="panel"><strong>Agenda</strong>${pre(m.meeting.agenda)}<p class="muted">Officers: ${people.map(name).map(esc).join(', ')}</p></div>
    ${m.turns.map(t => `<div class="panel"><p><strong>${esc(name(t.agent))}</strong> <small class="muted">${when(t.created)}${t.agent !== 'owner' ? ' · ' + esc(t.model) : ''}</small></p>${pre(t.body)}</div>`).join('') || '<p class="muted">No one has spoken yet.</p>'}
    ${m.tasks.length ? `<h2>Delegations proposed</h2><table><tr><th>From</th><th>To</th><th>Task</th><th>Status</th></tr>${m.tasks.map(t => `<tr><td>${esc(name(t.sender))}</td><td>${esc(name(t.recipient))}</td><td>${esc(t.title)}</td><td>${esc(t.status)}</td></tr>`).join('')}</table><p><a href="#/aitasks">Approve or reject them in Council Tasks</a></p>` : ''}
    ${(m.dates || []).length ? `<h2>Dates proposed</h2><table><tr><th>From</th><th>Event</th><th>Purpose</th><th>Date and time</th><th class="n">Score</th><th>Status</th><th class="no-print"></th></tr>${m.dates.map(x => `<tr><td>${esc(name(x.sender))}</td><td>${esc(x.title)}</td><td>${esc(x.purpose)}</td><td>${esc(x.local.slice(0, 10) + ' ' + x.local.slice(11, 16))}</td><td class="n">${esc(x.score)}</td>
      <td>${x.status === 'approved' ? `<a href="#/event/${encodeURIComponent(x.event)}">on the Events Calendar</a>` : esc(x.status)}</td><td class="right no-print">${x.status === 'proposed' ? `<button class="small primary" onclick='proposedDate("approve",${JSON.stringify(x.id)})'>Approve</button> <button class="small" onclick='proposedDate("dismiss",${JSON.stringify(x.id)})'>Set aside</button>` : ''}</td></tr>`).join('')}</table>` : ''}
    ${m.meeting.closed ? '<p class="muted">This meeting is closed. Reopen it to continue.</p>' : `<div class="panel no-print"><div class="actions"><button class="primary" id="nextb" onclick='meetingOp("turn",${JSON.stringify(id)})'>Next: ${esc(name(next))} speaks</button></div>
      <form id="otf"><label>Your remarks<textarea name="body" rows="3" maxlength="12000"></textarea></label><div class="actions"><button>Add your remarks</button></div></form></div>`}`);
  const f = $('#otf'); if (f) f.onsubmit = async e => { e.preventDefault(); const v = form(f); if (!v.body.trim()) return; await act(() => iccOp('owner-turn', { id, body: v.body }), 'Added'); render(); };
};
// A date Irene proposed in the meeting: put on the Events Calendar, or set aside.
async function proposedDate(op, id) {
  if (op === 'approve' && !confirm('Put this date on the Events Calendar?')) return;
  const r = await act(() => post(`/api/astrology/proposal-${op}`, { id, entity: WS(), approved: true }), op === 'approve' ? 'Added to the Events Calendar' : 'Set aside');
  if (r) render();
}
async function meetingOp(op, id) {
  if (op === 'turn') { $('#nextb').disabled = true; $('#nextb').textContent = 'Speaking… (this can take a minute)'; }
  try { await act(() => iccOp(op, { id }), { close: 'Meeting closed', reopen: 'Meeting reopened' }[op]); } catch {}
  render();
}

// ---------- Council tasks ----------
const TASK_STATUS = { proposed: 'partial', approved: 'open', rejected: 'void', 'draft ready': 'paid', done: 'paid' };
views.aitasks = async () => {
  const st = await get('/api/icc/state?entity=' + encodeURIComponent(WS()));
  const name = id => id === 'owner' ? 'You' : st.agents.find(a => a.agent_id === id)?.name || id;
  main(`<h1>Council Tasks<span class="grow"></span><button class="primary" onclick="newAgentTask()">Give an agent a task</button></h1>
    <p class="muted">Work for the agents. Delegations from meetings wait here for your approval. When you approve a task you choose the officer and the due date; the agent writes its draft at once, and the task goes to Officer Tasks with the draft. It shows done here when that officer marks it done. Draft writes it again.</p>
    ${st.tasks.length ? `<table><tr><th>Task</th><th>From</th><th>For</th><th>Given</th><th>Status</th><th></th></tr>${st.tasks.map(t => `<tr><td>${esc(t.title)}</td><td>${esc(name(t.sender))}</td><td>${esc(name(t.recipient))}</td><td>${when(t.created)}</td>
      <td><span class="pill ${TASK_STATUS[t.status] || ''}">${esc(t.status)}</span>${t.officer_task ? `<br><a href="#/tasks" onclick='event.preventDefault();location.hash="#/tasks";setTimeout(()=>viewTask(${JSON.stringify(t.officer_task)}),300)'>Officer Task${t.officer_names && t.officer_names.length ? `: ${esc(t.officer_names.join(', '))}` : ''}</a>` : ''}${t.officer_task_error ? `<br><span class="bad">${esc(t.officer_task_error)}</span>` : ''}</td><td style="white-space:nowrap">
      ${t.status === 'proposed' ? `<button class="primary" onclick='approveTask(${JSON.stringify(t.id)})'>Approve</button> <button onclick='taskOp("task-reject",${JSON.stringify(t.id)})'>Reject</button>` : ''}
      ${['approved', 'draft ready'].includes(t.status) ? `<button class="${t.status === 'approved' ? 'primary' : ''}" onclick='draftTask(${JSON.stringify(t.id)})'>Draft</button>` : ''}
      ${['approved', 'draft ready'].includes(t.status) && !t.officer_task ? `<button onclick='approveTask(${JSON.stringify(t.id)},"task-handoff")'>Send to Officer Tasks</button>` : ''}
      <button onclick='viewAgentTask(${JSON.stringify(t.id)})'>Open</button></td></tr>`).join('')}</table>` : '<p class="muted">No tasks yet.</p>'}`);
};
async function newAgentTask() {
  const st = await get('/api/icc/state?entity=' + encodeURIComponent(WS()));
  modal(`<h1>Give an agent a task</h1><form id="atf"><label>For<select name="agent">${st.agents.map(a => `<option value="${esc(a.agent_id)}">${esc(a.name)} (${esc(a.role)})</option>`).join('')}</select></label>
    <label>Task<input name="title" required maxlength="180"></label><label>Details<textarea name="details" rows="5" required maxlength="5000"></textarea></label>
    ${await officerFields()}
    <div class="actions"><button class="primary">Give the task</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#atf').onsubmit = async e => { e.preventDefault(); const v = form($('#atf')); $('#atf button.primary').disabled = true; $('#atf button.primary').textContent = 'Drafting… (this can take a minute)';
    try { await act(() => iccOp('task-create', v), 'Task given and sent to Officer Tasks'); closeModal(); render(); } catch { $('#atf button.primary').disabled = false; $('#atf button.primary').textContent = 'Give the task'; } };
}
// The officer and the due date of the Officer Task an approved council task becomes.
async function officerFields() {
  const officers = (await get('/api/officers')).filter(o => o.current);
  return `<div class="row"><label>Officer<select name="officer"><option value="">The officer who holds the agent's name or office</option>${officers.map(o => `<option value="${esc(o.id)}">${esc(o.display)} (${esc(o.title)})</option>`).join('')}</select></label>
    <label>Due<input type="date" name="due"></label></div>`;
}
async function approveTask(id, op = 'task-approve') {
  modal(`<h1>${op === 'task-approve' ? 'Approve this task' : 'Send to Officer Tasks'}</h1><form id="apf">${await officerFields()}
    <div class="actions"><button class="primary" id="apb">${op === 'task-approve' ? 'Approve' : 'Send'}</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#apf').onsubmit = async e => {
    e.preventDefault(); const v = form($('#apf')); $('#apb').disabled = true; if (op === 'task-approve') $('#apb').textContent = 'Drafting… (this can take a minute)';
    try { await act(() => iccOp(op, { id, ...v }), op === 'task-approve' ? 'Approved and sent to Officer Tasks' : 'Sent to Officer Tasks'); closeModal(); render(); } catch { $('#apb').disabled = false; $('#apb').textContent = op === 'task-approve' ? 'Approve' : 'Send'; }
  };
}
async function taskOp(op, id) { await act(() => iccOp(op, { id }), { 'task-approve': 'Approved and sent to Officer Tasks', 'task-handoff': 'Sent to Officer Tasks' }[op] || 'Rejected'); render(); }
async function draftTask(id) {
  const mf = await modelField();
  modal(`<h1>Draft this task</h1><form id="dtf"><div class="row">${mf}</div><div class="actions"><button class="primary" id="dtb">Draft</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#dtf').onsubmit = async e => {
    e.preventDefault(); const v = form($('#dtf')); $('#dtb').disabled = true; $('#dtb').textContent = 'Drafting… (this can take a minute)';
    try { await act(() => iccOp('task-run', { id, model: v.model || '' }), 'Draft ready'); rememberModel(v.model || lastModel); closeModal(); render(); } catch { $('#dtb').disabled = false; $('#dtb').textContent = 'Draft'; }
  };
}
async function viewAgentTask(id) {
  const st = await get('/api/icc/state?entity=' + encodeURIComponent(WS()));
  const t = st.tasks.find(x => x.id === id); if (!t) return;
  modal(`<h1>${esc(t.title)}</h1><p><span class="pill ${TASK_STATUS[t.status] || ''}">${esc(t.status)}</span> · given ${when(t.created)}</p>${pre(t.details)}
    ${t.result ? `<h2>Draft</h2><div class="panel">${pre(t.result)}</div>` : ''}<div class="actions"><button onclick="window.print()">Print</button><button onclick="closeModal()">Close</button></div>`);
}

// ---------- Recurring duties ----------
views.duties = async () => {
  const [d, st] = await Promise.all([icc('/api/duties/state'), get('/api/icc/state?entity=' + encodeURIComponent(WS()))]);
  const name = id => st.agents.find(a => a.agent_id === id)?.name || id;
  main(`<h1>Recurring Duties<span class="grow"></span><button onclick="checkDuties()">Check now</button><button class="primary" onclick="editDuty()">Set up a duty</button></h1>
    <p class="muted">Work an agent drafts on a schedule. When a duty is due it becomes an approved task in Council Tasks. With automatic drafting on, and the AI engine running, the agent drafts it on its own, one at a time. Drafts are never sent or filed. DRMA™ checks every minute while it is open.</p>
    ${d.duties.length ? `<table><tr><th>Duty</th><th>Agent</th><th>Repeats</th><th>Next</th><th>Drafts itself</th><th>Status</th><th></th></tr>${d.duties.map(x => `<tr class="${x.active ? '' : 'void'}"><td>${esc(x.title)}</td><td>${esc(name(x.agent))}</td><td>${esc(x.frequency)}</td><td>${when(x.next_at)}</td><td>${x.auto ? 'Yes' : 'No'}</td>
      <td>${x.active ? '<span class="pill paid">active</span>' : '<span class="pill void">paused</span>'}</td><td style="white-space:nowrap"><button onclick='editDuty(${JSON.stringify(x.id)})'>Change</button> <button onclick='dutyOp(${JSON.stringify(x.active ? 'pause' : 'resume')},${JSON.stringify(x.id)})'>${x.active ? 'Pause' : 'Resume'}</button></td></tr>`).join('')}</table>` : '<p class="muted">No duties yet.</p>'}
    <h2>Occurrences</h2>${d.runs.length ? `<table><tr><th>Due</th><th>Duty</th><th>For</th><th>Status</th><th></th></tr>${d.runs.map(r => `<tr><td>${when(r.scheduled)}</td><td>${esc(r.title)}</td><td>${esc(name(r.recipient))}</td><td><span class="pill ${TASK_STATUS[r.status] || ''}">${esc(r.status)}</span>${r.error ? ` <span class="bad">${esc(r.error)}</span>` : ''}</td>
      <td><button onclick='viewAgentTask(${JSON.stringify(r.task)})'>Open</button>${r.status === 'approved' ? ` <button class="primary" onclick='draftTask(${JSON.stringify(r.task)})'>Draft</button>` : ''}</td></tr>`).join('')}</table>` : '<p class="muted">None yet.</p>'}`);
};
async function editDuty(id) {
  const [d, st] = await Promise.all([icc('/api/duties/state'), get('/api/icc/state?entity=' + encodeURIComponent(WS()))]);
  const x = id ? d.duties.find(y => y.id === id) : { agent: st.agents[0].agent_id, title: '', details: '', frequency: 'weekly', next_at: '', auto: 0, model: '' };
  const mf = await modelField('model', x.model || lastModel, 'Model for automatic drafts');
  modal(`<h1>${id ? 'Change duty' : 'Set up a duty'}</h1><form id="duf">
    <label>Agent<select name="agent" ${id ? 'disabled' : ''}>${st.agents.map(a => `<option value="${esc(a.agent_id)}" ${a.agent_id === x.agent ? 'selected' : ''}>${esc(a.name)} (${esc(a.role)})</option>`).join('')}</select></label>
    <label>Duty<input name="title" value="${esc(x.title)}" required maxlength="180"></label><label>What to draft each time<textarea name="details" rows="4" required maxlength="5000">${esc(x.details)}</textarea></label>
    <div class="row"><label>Repeats<select name="frequency">${['daily', 'weekly', 'monthly', 'quarterly', 'annual'].map(f => `<option ${f === x.frequency ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
      <label>First (or next) time<input type="datetime-local" name="next_at" value="${esc(x.next_at)}" required></label></div>
    <div class="row"><label class="fit"><span>Draft automatically</span><input type="checkbox" name="auto" ${x.auto ? 'checked' : ''}></label>${mf}</div>
    <label class="fit"><span>I authorize this recurring draft task</span><input type="checkbox" name="consent" required></label>
    <div class="actions"><button class="primary">Save</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#duf').onsubmit = async e => {
    e.preventDefault(); const v = form($('#duf'));
    await act(() => icc('/api/duties/' + (id ? 'edit' : 'create'), { id, agent: id ? x.agent : v.agent, title: v.title, details: v.details, frequency: v.frequency, next_at: v.next_at, auto: !!v.auto, model: v.model || '', consent: !!v.consent }), 'Saved');
    closeModal(); render();
  };
}
async function dutyOp(op, id) { await act(() => icc('/api/duties/' + op, { id }), op === 'pause' ? 'Paused' : 'Resumed'); render(); }
async function checkDuties() { await act(() => icc('/api/duties/tick'), 'Checked'); render(); }
