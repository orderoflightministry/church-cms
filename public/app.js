// DRMA™ front end: a small hash-routed single-page app with no build step.
let S = null; // app state from /api/state
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sym = () => S?.settings.currency_symbol || '$';
const num = n => Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = n => { const v = Math.round(Number(n || 0) * 100) / 100; return (v < 0 ? '-' : '') + sym() + num(Math.abs(v)); };
const pill = s => `<span class="pill ${esc(s)}">${esc(s)}</span>`;
const TYPE_LABEL = { asset: 'Assets', liability: 'Liabilities', equity: 'Net Assets / Equity', revenue: 'Revenue', expense: 'Expenses' };
const ROLE_LABEL = { '': 'None', bank: 'Bank or cash', receivable: 'Accounts receivable (invoices)', payable: 'Accounts payable (bills)', trust: 'Client trust bank account', trust_liability: 'Client trust funds held (liability)' };

async function api(method, url, body) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (r.status === 401) { location.href = '/login'; throw Object.assign(new Error('Sign in to DRMA.'), { shown: true }); }
  const data = await r.json().catch(() => ({ error: `Request failed (${r.status})` }));
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}
const get = url => api('GET', url);
// ---------- Exports ----------
// Nothing is handed to the browser's downloads (Windows may put it in a cloud-synced folder). Every export asks first,
// then DRMA saves it into its exports folder on this computer and says exactly where.
async function confirmExport(label) {
  const info = await get('/api/exports/info');
  return new Promise(resolve => {
    window._exportAnswer = ok => { closeModal(); resolve(ok); };
    modal(`<h1>Save ${esc(label)}?</h1>
      <p>This file may contain the congregation's personal information. It will be saved on this computer, in:</p>
      <p><code>${esc(info.folder)}</code></p>
      ${info.synced ? `<div class="panel bad">That folder is inside <strong>${esc(info.synced)}</strong>, so the file would be uploaded to ${esc(info.synced)}. Set a local exports folder first (Guide 6, Activity 6.67).</div>` : '<p class="muted">That folder is not synced to any cloud service.</p>'}
      <div class="actions"><button class="primary" onclick="_exportAnswer(true)" ${info.synced ? 'disabled' : ''}>Save it</button><button onclick="_exportAnswer(false)">Cancel</button></div>`);
  });
}
const exportDone = r => toast(`Saved: ${r.path}${r.synced ? `\nWarning: this folder is synced to ${r.synced}.` : ''}`);
// Exports open the browser's Save As window, so you choose where each file goes. Where the browser has no Save As window,
// the file is downloaded the ordinary way.
async function saveBlob(filename, blob) {
  if (window.showSaveFilePicker) {
    const ext = (filename.match(/\.[^.]+$/) || [''])[0];
    let handle = null;
    // A slow export can outlast the click that asked for it; the browser then refuses the window and the file is downloaded instead.
    try { handle = await window.showSaveFilePicker({ suggestedName: filename, ...(ext ? { types: [{ description: ext.slice(1).toUpperCase() + ' file', accept: { [blob.type || 'application/octet-stream']: [ext] } }] } : {}) }); }
    catch (e) { if (e && e.name === 'AbortError') return false; }
    if (handle) { const w = await handle.createWritable(); await w.write(blob); await w.close(); toast(`Saved: ${handle.name}`); return true; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast(`Downloaded: ${filename}`); return true;
}
async function exportTo(url, label) {
  const r = await act(() => post('/api/exports/save', { url, label, deliver: true }));
  const bytes = Uint8Array.from(atob(r.data), c => c.charCodeAt(0));
  await saveBlob(r.name, new Blob([bytes], { type: r.type }));
}
async function exportData(filename, content, label) {
  const blob = content instanceof Blob ? content : new Blob([content]);
  await saveBlob(filename, blob);
}
// Export links and kit "Download" buttons go through the same step.
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
  const h = a.getAttribute('href');
  if (/^\/export\//.test(h) || (/^\/vault\//.test(h) && /[?&]download\b/.test(h))) {
    // The button's own words, without a leading Save, Download or Export, name the file: "Save backup" asks "Save backup?".
    const words = (a.dataset.label || a.textContent || a.title || 'this export').trim().replace(/\s+/g, ' ').replace(/^(save|download|export)\s+/i, '');
    e.preventDefault(); exportTo(h, words || 'this export');
  }
});
async function signOut() { await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {}); location.href = '/login'; }
const post = (url, body = {}) => api('POST', url, body);

function toast(msg, err = false) {
  const t = $('#toast'); t.textContent = msg; t.className = err ? 'err' : '';
  clearTimeout(toast.t); toast.t = setTimeout(() => t.className = 'hidden', err ? 6000 : 2500);
}
async function act(fn, ok) {
  try { const r = await fn(); if (ok) toast(ok); return r; } catch (e) { toast(e.message, true); e.shown = true; throw e; }
}
// Errors already shown in a toast stop the action that raised them without further noise.
window.addEventListener('unhandledrejection', e => { if (e.reason?.shown) e.preventDefault(); });
function modal(html) { $('#modal-body').innerHTML = html; $('#modal').classList.remove('hidden'); document.body.classList.add('modal-open'); }
function closeModal() { $('#modal').classList.add('hidden'); document.body.classList.remove('modal-open'); $('#modal-body').innerHTML = ''; }
$('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

const fileB64 = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(f); });
const fileText = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsText(f); });
const form = el => Object.fromEntries(new FormData(el).entries());
const vaultUrl = rel => '/vault/' + rel.split('/').map(encodeURIComponent).join('/');

// ---------- option helpers ----------
function accountOptions(selected, filterTypes) {
  return S.types.filter(t => !filterTypes || filterTypes.includes(t)).map(t => {
    const accts = S.accounts.filter(a => a.type === t && (a.active || a.id === String(selected)));
    return accts.length ? `<optgroup label="${TYPE_LABEL[t]}">${accts.map(a => `<option value="${esc(a.id)}" ${a.id === String(selected) ? 'selected' : ''}>${esc(a.code)} ${esc(a.name)}</option>`).join('')}</optgroup>` : '';
  }).join('');
}
// Bank and cash accounts, with the organization's own bank account first.
const banksFor = ent => { const b = S.accounts.filter(a => a.role === 'bank' && a.active), h = (S.homeBanks || {})[ent || WS()]; return h ? [...b.filter(a => a.id === h), ...b.filter(a => a.id !== h)] : b; };
const fundOptions = sel => S.funds.filter(f => f.active || f.id === sel).map(f => `<option value="${esc(f.id)}" ${f.id === sel ? 'selected' : ''}>${esc(f.name)}</option>`).join('');
const catOptions = (sel, list = S.settings.categories || []) => `<option value="">—</option>` + list.map(c => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('');
const contactOptions = (sel, kinds) => `<option value="">Choose…</option>` + S.contacts.filter(c => !kinds || kinds.includes(c.kind) || c.id === sel).map(c => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
const defaultFund = () => (S.funds.find(f => f.restriction === 'unrestricted' && f.active) || S.funds[0] || {}).id || '';
const acctName = id => { const a = S.accounts.find(x => x.id === String(id)); return a ? `${a.code} ${a.name}` : id; };
const fundName = id => S.funds.find(f => f.id === id)?.name || id || '';
const programName = id => S.programs.find(p => p.id === id)?.name || id || '';
const entityName = id => id === 'none' ? 'Independent (no parent)' : !id || id === 'main' ? S.settings.name : S.entities.find(e => e.id === id)?.name || id;
const hasEntities = () => S.entities.length > 0;
const programOptions = (sel, blank = '—') => `<option value="">${blank}</option>` + ['ministry', 'mission', 'project', 'enterprise', 'department'].map(k => {
  const ps = S.programs.filter(p => p.kind === k && (p.active || p.id === sel));
  return ps.length ? `<optgroup label="${PROGRAM_KINDS[k]}">${ps.map(p => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</optgroup>` : '';
}).join('');
// Choices for which organization's books to look at. Working in a sub-corporation, only its own books can be opened;
// the church (the parent) can open each one's or all of them together.
const viewEntityOptions = (sel, all) => WS() === 'main' ? entityOptions(sel, all) : `<option value="${esc(WS())}" selected>${esc(wsName())}</option>`;
const entityOptions = (sel, all) => { if (!sel && !all) sel = WS(); return (all ? `<option value="">All entities (consolidated)</option>` : '') + `<option value="main" ${sel === 'main' ? 'selected' : ''}>${esc(S.settings.name)}</option>` +
  S.entities.filter(e => e.active || e.id === sel).map(e => `<option value="${esc(e.id)}" ${e.id === sel ? 'selected' : ''}>${esc(e.name)}</option>`).join(''); };
const PROGRAM_KINDS = { ministry: 'Ministries', mission: 'Missions', project: 'Projects', enterprise: 'Enterprises (kitchen, farm…)', department: 'Departments' };
// Header details for whichever organization issues a document: the main church or a sub-corporation.
function entityProfile(id) {
  const s = S.settings, e = id && id !== 'main' ? S.entities.find(x => x.id === id) : null;
  const main = { name: s.name, legal_name: s.legal_name, ein: s.ein, address: s.address, city_state_zip: s.city_state_zip, phone: s.phone, email: s.email, website: s.website, logo: s.logo };
  if (!e) return main;
  return { name: e.name, legal_name: e.legal_name || e.name, ein: e.ein, address: e.address || main.address, city_state_zip: e.city_state_zip || main.city_state_zip,
    phone: e.phone || main.phone, email: e.email || main.email, website: e.website || main.website, logo: e.logo || main.logo };
}
const logoImg = file => file ? `<img src="${vaultUrl('Assets/Logos/' + file)}" alt="">` : '';
const contactName = id => S.contacts.find(c => c.id === id)?.name || id || '';

// Clickable contact details: email opens the computer's default mail app (Thunderbird, Outlook,
// or Gmail when the browser is set to handle email links); phone numbers dial through the default calling app.
const mailLink = (email, subject = '') => email ? `<a href="mailto:${esc(email)}${subject ? '?subject=' + encodeURIComponent(subject) : ''}" onclick="event.stopPropagation()">${esc(email)}</a>` : '';
const telLink = phone => phone ? `<a href="tel:${esc(String(phone).replace(/[^\d+]/g, ''))}" onclick="event.stopPropagation()">${esc(phone)}</a>` : '';
const initials = name => String(name || '?').replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
// Headshot (vault path) or corporate logo; falls back to initials.
const avatar = (src, name, size = 36) => `<span class="avatar" style="width:${size}px;height:${size}px;font-size:${Math.round(size / 2.6)}px">${src ? `<img src="${vaultUrl(src)}" alt="">` : esc(initials(name))}</span>`;
const logoPath = file => file ? 'Assets/Logos/' + file : '';
// Image picker for a form: `name` is the hidden field; kind 'photo' saves a headshot, 'logo' a corporate logo.
const imageField = (name, value, label, kind = 'photo') => `<div class="image-field" data-kind="${kind}"><span class="image-preview">${avatar(kind === 'logo' ? logoPath(value) : value, label === 'Corporate logo' ? '🏛' : '👤', 72)}</span>
  <div><label>${label}<input type="file" accept="image/*" class="image-input"></label><input type="hidden" name="${name}" value="${esc(value)}">
  ${value ? '<button type="button" class="small image-clear">Remove</button>' : ''}</div></div>`;
function bindImageFields(root, nameFor) {
  $$('.image-field', root).forEach(box => {
    const hidden = $('input[type=hidden]', box), kind = box.dataset.kind;
    const show = v => $('.image-preview', box).innerHTML = avatar(kind === 'logo' ? logoPath(v) : v, '', 72);
    $('.image-input', box).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      const data = await fileB64(f);
      if (kind === 'logo') { S = await act(() => post('/api/logos', { filename: f.name, data, forEntity: true }), 'Logo uploaded'); hidden.value = f.name.replace(/[\\/:*?"<>|#^\[\]]/g, '-').trim(); }
      else hidden.value = (await act(() => post('/api/photos', { filename: f.name, data, name: nameFor() }), 'Photo uploaded')).path;
      show(hidden.value);
    };
    const clr = $('.image-clear', box); if (clr) clr.onclick = () => { hidden.value = ''; show(''); clr.remove(); };
  });
}

// ---------- layout ----------
// The workspace: the one organization being worked on (the church or one sub-corporation). The menu, the
// dashboard and the lists show that organization only, and new records default to it.
// The corporation open now. Officers and members stay in the one they chose at sign-in; the owner, trustees and elders
// may move among the ones they may open (S.me.may).
const ME = () => S.me || { role: 'owner', ws: 'main', can_switch: true, may: [] };
const WS = () => {
  const me = ME(); if (!me.can_switch) return me.ws;
  let w = me.ws || 'main'; try { w = localStorage.getItem('drma.workspace') || w; } catch {}
  const may = me.may.length ? me.may.map(m => m.id) : ['main', ...(S.entities || []).map(e => e.id)];
  return may.includes(w) ? w : may[0] || 'main';
};
const wsName = () => WS() === 'main' ? S.settings.name : (S.entities.find(e => e.id === WS()) || {}).name;
const wsLogo = () => WS() === 'main' ? S.settings.logo : (S.entities.find(e => e.id === WS()) || {}).logo;
async function setWorkspace(id) { try { await api('POST', '/api/auth/workspace', { ws: id }); if (S.me) S.me.ws = id; } catch (e) { return toast(e.message, true); } try { localStorage.setItem('drma.workspace', id); } catch {} location.hash = '#/dashboard'; render(); }
// Screens for the church's own work, left out of a sub-corporation's menu. Messages stays in a business's own menu,
// because the officers' email and chat accounts that Officer Tasks sends through are set up there.
const CHURCH_ONLY = new Set(['giving', 'events', 'astrology', 'messages', 'volunteers', 'care', 'entities']);
// The menu, in the twelve sections of the OrdoApp plan. Settings stays at the bottom.
const NAV = [
  ['sep', 'Executive'], ['dashboard', 'Dashboard'], ['strategy', 'Strategy'], ['enterprise', 'Enterprise Administration'],
  ['sep', 'Finance'], ['giving', 'Giving'], ['invoices', 'Invoices'], ['bills', 'Bills'], ['journal', 'Journal'], ['reconcile', 'Bank Reconciliation'], ['receipts', 'Receipts'], ['payroll', 'Payroll'], ['tax', 'Tax Filings'], ['budgets', 'Budgets and Year-End'], ['shares', 'Share Ledger'], ['assets', 'Fixed Assets'], ['accounts', 'Chart of Accounts'], ['funds', 'Funds'], ['reports', 'Reports'],
  ['sep', 'Projects'], ['programs', 'Ministries and Projects'], ['projectboard', 'Project Board'],
  ['sep', 'Operations'], ['sops', 'SOPs and Workflows'], ['volunteers', 'Volunteers'], ['care', 'Care Log'],
  ['sep', 'Personnel'], ['people', 'People'], ['membership', 'Membership and Consents'], ['officers', 'Officers and Directors'], ['orgchart', 'Organizational Chart'], ['tasks', 'Officer Tasks'],
  ['sep', 'Governance'], ['entities', 'Sub-Corporations'], ['kit', 'Corporate Kit'], ['marks', 'Marks'], ['matters', 'Matters'], ['calendar', 'Case Calendar'], ['time', 'Time and Billing'], ['trust', 'Client Trust Ledger'], ['citator', 'Citator'],
  ['sep', 'Records'], ['vault', 'Vault Browser'], ['forms', 'Forms'], ['audit', 'Audit Log'], ['data', 'Import and Export'], ['lexicon', 'Lexicon'], ['guides', 'Guides'],
  ['sep', 'Inventory'], ['inventory', 'Inventory'], ['purchasing', 'Purchase Orders'],
  ['sep', 'Communications'], ['messages', 'Messages'], ['correspondence', 'Correspondence'],
  ['sep', 'Calendar'], ['events', 'Events Calendar'], ['astrology', 'Astrological Calendar'], ['compliance', 'Compliance Calendar'],
  ['sep', 'Intelligence'], ['council', 'Council'], ['meetings', 'Meetings'], ['aitasks', 'Council Tasks'], ['duties', 'Recurring Duties'],
  ['sep', 'Rewards'], ['tokens', 'Tokens'],
  ['sep', ''], ['useraccounts', 'Sign-in Accounts'], ['settings', 'Settings'],
];
// Cases (the curia's matters, court calendar, time, client trust and citator) belong to the church, whose ICC is the curia,
// and to an estate. Other kinds of organization do not show them.
const CASES = new Set(['matters', 'calendar', 'time', 'trust', 'citator']);
// The kinds of organization a workspace can be. Each kind has its own sidebar: the screens below plus the shared ones.
const ENTITY_TYPES = [['ministry', 'Ministry'], ['estate', 'Estate'], ['trust', 'Trust'], ['ccorp', 'C-Corporation'], ['scorp', 'S-Corporation'], ['nonprofit', 'Non-Profit'],
  ['llc', 'LLC'], ['sole', 'Sole Proprietor'], ['pma', 'Private Membership Association'], ['pha', 'Private Health Association'], ['pmina', 'Private Ministerial Association']];
const SHARED_NAV = ['useraccounts', 'dashboard', 'invoices', 'bills', 'journal', 'reconcile', 'receipts', 'reports', 'kit', 'vault', 'correspondence', 'orgchart', 'events', 'astrology', 'compliance', 'accounts', 'projectboard', 'strategy', 'sops', 'purchasing', 'council', 'meetings', 'aitasks', 'duties', 'guides', 'lexicon', 'data', 'audit', 'tokens', 'settings'];
const ASSOCIATION_NAV = ['people', 'membership', 'officers', 'inventory'];
const SIDEBARS = {
  estate: ['tax', 'assets', 'officers', 'matters', 'calendar', 'time', 'trust', 'citator'],
  trust: ['tax', 'assets', 'officers'],
  ccorp: ['tax', 'shares', 'officers', 'payroll'],
  scorp: ['tax', 'shares', 'officers', 'payroll'],
  nonprofit: ['tax', 'giving', 'funds', 'budgets', 'events', 'astrology', 'volunteers', 'officers', 'payroll'],
  llc: ['tax', 'shares', 'officers', 'payroll', 'inventory'],
  sole: ['tax', 'payroll', 'inventory'],
  pma: ASSOCIATION_NAV,
  pha: [...ASSOCIATION_NAV, 'care'],
  pmina: [...ASSOCIATION_NAV, 'giving', 'funds', 'events', 'astrology', 'care'],
};
const NAV_LABELS = {
  estate: { officers: 'Executor or Personal Representative' }, trust: { officers: 'Trustees' }, llc: { officers: 'Members and Managers' },
  pma: { people: 'Members', officers: 'Officers' }, pha: { people: 'Members', officers: 'Officers' }, pmina: { people: 'Members', officers: 'Officers' },
};
// The IRS forms on each kind's Tax Filings worksheet.
const TAX_FORMS = { estate: ['1041'], trust: ['1041'], ccorp: ['1120'], scorp: [], nonprofit: ['990', '990-EZ', '990-T'],
  llc: ['1065', 'Schedule K-1 (1065)', 'Schedule C'], sole: ['1040', 'Schedule C', '1040-ES'], pma: [], pha: [], pmina: [] };
// A workspace's kind. Order of Light (the main workspace) follows Settings' kind of organization; a business there keeps the menu it had.
// A sub-corporation follows its Type, or what its type and kit say when the Type is older free text.
function wsType(ws = WS()) {
  if (ws === 'main') return { church: 'ministry', nonprofit: 'nonprofit' }[S.settings.org_type || 'church'] || '';
  const e = (S.entities || []).find(x => x.id === ws); if (!e) return '';
  const kind = String(e.kind || '').trim(), exact = ENTITY_TYPES.find(([, l]) => l.toLowerCase() === kind.toLowerCase());
  if (exact) return exact[0];
  const rules = [[/estate/i, 'estate'], [/trust/i, 'trust'], [/health\s+assoc/i, 'pha'], [/minister/i, 'pmina'], [/membership\s+assoc/i, 'pma'], [/\bs[- ]?corp/i, 'scorp'],
    [/\bLLC\b|L\.L\.C|limited liability/i, 'llc'], [/sole/i, 'sole'], [/non-?profit/i, 'nonprofit'], [/\bcorp|\binc\b/i, 'ccorp']];
  const hit = rules.find(([re]) => re.test(kind));
  if (hit) return hit[1];
  return { llc: 'llc', corporation: 'ccorp', sole: 'sole', trust: 'trust', nonprofit: 'nonprofit', pha: 'pha', pma: 'pma' }[e.kit_type] || '';
}
const navLabel = (k, l) => (NAV_LABELS[wsType()] || {})[k] || l;
const NAV_ALIAS = { officer: 'officers', agent: 'council', meeting: 'meetings', waste: 'kit', entity: 'entities', item: 'inventory', invoice: 'invoices', bill: 'bills', program: 'programs', person: 'people', contacts: 'people', statements: 'giving', payrun: 'payroll', event: 'events', matter: 'matters', refunds: 'tax' };
function chrome() {
  // The organization's own accent color (Settings), or the house gold. The old default blue counts as no choice.
  const accent = S.settings.accent_color && S.settings.accent_color.toLowerCase() !== '#3b5bdb' ? S.settings.accent_color : '';
  if (accent) document.documentElement.style.setProperty('--accent', accent); else document.documentElement.style.removeProperty('--accent');
  const logo = logoImg(wsLogo());
  $('#brand').innerHTML = `<div><div class="app-name"><img class="wordmark" src="/assets/drma-wordmark.svg" alt="DRMA" onerror="this.replaceWith('DRMA')"><sup>™</sup></div><div class="org-name">${esc(wsName() || '')}</div></div>${logo ? `<span class="org-logo">${logo}</span>` : ''}`;
  const cur = location.hash.slice(2).split(/[/?]/)[0] || 'dashboard';
  // The menu: a workspace picker, then each section as a dropdown that opens on a click and stays as you left it.
  const ws = WS(), church = ws === 'main' && S.settings.org_type !== 'business';
  let open = {}; try { open = JSON.parse(localStorage.getItem('drma.navopen') || '{}'); } catch {}
  const groups = []; let g = { label: '', items: [] }; groups.push(g);
  const type = wsType(ws), role = ME().role;
  let only = type && type !== 'ministry' ? new Set([...SHARED_NAV, ...SIDEBARS[type]]) : null;
  // Members: their own page and the shared reading. Everyone but the owner: no Settings, imports or exports.
  if (role === 'member') only = new Set(['me', 'lexicon', 'guides']);
  const hidden = role === 'owner' ? new Set() : new Set(['settings', 'useraccounts', 'data', ...(role === 'officer' ? ['audit'] : [])]);
  if (role === 'member' && !NAV.some(([k]) => k === 'me')) NAV.unshift(['me', 'My Page']);
  for (const [k, l] of NAV) { if (k === 'sep') { g = { label: l, items: [] }; groups.push(g); } else if (hidden.has(k)) continue; else if (only ? only.has(k) : k !== 'membership' && !(CASES.has(k) && !church) && (church || !CHURCH_ONLY.has(k) || (k === 'messages' && ws === 'main') || (ws !== 'main' && (k === 'events' || k === 'astrology')))) g.items.push([k, k === 'programs' && !church ? 'Projects' : navLabel(k, l)]); }
  const link = ([k, l]) => `<a href="#/${k}" class="${cur === k || NAV_ALIAS[cur] === k ? 'on' : ''}">${l}</a>`;
  const mayIds = ME().may.length ? ME().may.map(m => m.id) : null;
  const picker = !ME().can_switch ? `<div class="ws">Signed in as ${esc(ME().role_label || 'Owner')}<br><strong>${esc(wsName() || '')}</strong></div>`
    : (S.entities || []).length ? `<label class="ws">Working in<select id="wsel">${[['main', S.settings.name, { business: 'Business', nonprofit: 'Nonprofit' }[S.settings.org_type] || 'Church'], ...S.entities.filter(e => e.active || e.id === ws).map(e => [e.id, e.name, e.kind || ''])].filter(([id]) => !mayIds || mayIds.includes(id)).map(([id, n, t]) => `<option value="${esc(id)}" ${id === ws ? 'selected' : ''}>${esc(n)}${t ? ` (${esc(t)})` : ''}</option>`).join('')}</select></label>` : '';
  $('#nav').innerHTML = picker + groups.filter(x => x.items.length).map(x => !x.label ? x.items.map(link).join('') : (() => { const here = x.items.some(([k]) => cur === k || NAV_ALIAS[cur] === k); return `<details class="navgrp" data-g="${esc(x.label)}" ${here || open[x.label] ? 'open' : ''}><summary>${esc(x.label)}</summary>${x.items.map(link).join('')}</details>`; })()).join('');
  $('#nav').querySelectorAll('details.navgrp').forEach(d => d.addEventListener('toggle', () => { open[d.dataset.g] = d.open; try { localStorage.setItem('drma.navopen', JSON.stringify(open)); } catch {} }));
  if ($('#wsel')) $('#wsel').onchange = e => setWorkspace(e.target.value);
  $('#vault-hint').textContent = !S.config.vault ? '' : S.config.layout === 'numbered' ? `Vault: ${S.config.vault} (numbered sections)` : `Vault: ${S.config.vault}/${S.config.appFolder}`;
  document.title = `${S.settings.demonstration ? 'DEMONSTRATION · ' : ''}DRMA™ · ${S.settings.name || ''}`;
  // A demonstration vault holds fictional records only; say so on every screen.
  let bar = $('#demo-bar');
  if (S.settings.demonstration && !bar) { bar = document.createElement('div'); bar.id = 'demo-bar'; document.body.append(bar); }
  if (bar) bar.textContent = S.settings.demonstration ? 'Demonstration vault: every name, number and transaction here is fictional. Nothing here reaches your live books.' : '';
  if (bar) bar.hidden = !S.settings.demonstration;

}
async function refresh() { S = await get('/api/state'); chrome(); }

const views = {};
async function render() {
  closeModal();
  let [name, ...args] = (location.hash.slice(2).split('?')[0] || (ME().role === 'member' ? 'me' : 'dashboard')).split('/').map(decodeURIComponent);
  // A member opens only their own page and the shared reading.
  if (ME().role === 'member' && !['me', 'lexicon', 'guides'].includes(name)) { name = 'me'; args = []; }
  chrome();
  const view = views[name] || views.dashboard, startedOn = location.hash;
  try { await view(...args); } catch (e) { if (location.hash === startedOn) $('#main').innerHTML = `<div class="panel bad">${esc(e.message)}</div>`; }
  // A slow screen that finishes after the user has moved on must not cover the newer one: draw the current screen again.
  if (location.hash !== startedOn) return render();
  addGuideButton(views[name] ? name : 'dashboard'); syncBar();
}
window.addEventListener('hashchange', render);
// At the top of every screen while a DRMA folder sits inside OneDrive, Dropbox or another syncing service.
function syncBar() {
  const w = S && S.sync_warnings || [];
  if (!w.length || $('#main #sync-bar')) return;
  $('#main').insertAdjacentHTML('afterbegin', `<div id="sync-bar" class="no-print"><strong>Cloud sync:</strong> ${w.map(x => `${esc(x.what)} is inside ${esc(x.service)} (<code>${esc(x.path)}</code>)`).join('; ')}. Files there are uploaded to that company. <a href="#/guides/6?activity=6.68">How to move it</a></div>`);
}
// A screen can be drawn inside another one (the kitchen tools inside the Corporate Kit) by pointing mainTarget at a container.
let mainTarget = null;
const main = html => { (mainTarget || $('#main')).innerHTML = html; };

// Every list of records shows as cards. A table becomes cards unless it is a printable document or report
// (.doc), an IRS form or worksheet (kept line for line), a table people type into, or one marked keep-table.
// Each cell keeps its column name as a small label, and a clickable row stays clickable.
// Financial statements, reports and the IRS forms stay as tables on their own screens.
const KEEP_TABLE_VIEWS = new Set(['tax', 'refunds', 'reports', 'statements', 'budgets', 'recon']);
function cardify(root) {
  if (KEEP_TABLE_VIEWS.has(location.hash.slice(2).split(/[/?]/)[0])) return;
  for (const t of root.querySelectorAll('table:not(.cardlist):not(.keep-table)')) {
    if (t.closest('.doc, #printable, #taxws, .modal-box, .keep-table, .lines, .psec') || t.querySelector('input, select, textarea')) continue;
    const rows = [...t.rows];
    const head = rows[0] && rows[0].querySelector('th') && !rows[0].querySelector('td') ? rows[0] : null;
    if (!head || rows.length < 2) continue;
    const labels = [...head.cells].map(c => c.textContent.trim());
    for (const r of rows.slice(1)) [...r.cells].forEach((c, i) => { if (labels[i] && c.textContent.trim()) c.dataset.label = labels[i]; });
    head.classList.add('cardhead');
    t.classList.add('cardlist');
  }
}
new MutationObserver(() => { const m = document.getElementById('main'); if (m) cardify(m); }).observe(document.getElementById('main') || document.body, { childList: true, subtree: true });

// ---------- dashboard ----------
// A new vault: name the organization and say what kind it is before anything else.
function welcome() {
  main(`<h1>Welcome to DRMA™</h1>
  <form id="wf" class="panel" style="max-width:560px">
    <label>Name of the organization<input name="name" required></label>
    <label>Legal name (on invoices and reports)<input name="legal_name"></label>
    <label>What kind of organization is it?<select name="org_type">
      <option value="church">Church or ministry</option><option value="nonprofit">Nonprofit</option><option value="business">Business (LLC, corporation or sole proprietor)</option></select></label>
    <div class="actions"><button class="primary">Start</button></div>
  </form>`);
  $('#wf').onsubmit = async e => { e.preventDefault(); S = await post('/api/setup', Object.fromEntries(new FormData(e.target))); chrome(); location.hash = '#/dashboard'; views.dashboard(); };
}
// The approved Executive summary: greeting, four figures, six months of income and expenses, recent activity,
// the project portfolio, officer task completion and the organizations. The rest of the dashboard follows below it.
function executiveSummary(d) {
  const x = d.executive; if (!x) return '';
  const now = new Date(), h = now.getHours();
  const hello = h < 12 ? 'Good morning.' : h < 18 ? 'Good afternoon.' : 'Good evening.';
  const day = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const income = Number(d.activities.revenue.total || 0), net = Number(d.activities.change || 0);
  const kept = income ? Math.round(net / income * 1000) / 10 : 0;
  const top = Math.max(1, ...x.months.flatMap(m => [m.income, m.expenses]));
  const pct = v => Math.max(0, Math.round(v / top * 100));
  const mon = m => new Date(m + '-01T00:00:00').toLocaleString(undefined, { month: 'short' });
  const what = r => `<b>${esc(r.area)}</b> ${esc(r.action)}${r.record ? ` · ${esc(String(r.record).split('→')[0].slice(0, 70))}` : ''}`;
  const t = x.tasks, done = t.counted ? Math.round(t.done / t.counted * 100) : 0;
  const ents = [{ id: 'main', name: S.settings.name, kind: '' }, ...x.entities];
  return `<div class="exec-head"><div><div class="eyebrow">Executive summary</div><h1>${hello}</h1><div class="when">${esc(day)}</div></div>
    <div class="actions"><a class="btn" href="#/entities">Entities</a><a class="btn" href="#/officers">Officers</a><a class="btn" href="#/reports">Reports</a></div></div>
  <div class="kpis">
    <div class="kpi"><div class="l">Ledger income</div><div class="v">${money(income)}</div><div class="d">Posted since ${esc(d.from)}</div></div>
    <div class="kpi"><div class="l">Net income</div><div class="v">${money(net)}</div><div class="d">${income ? `<span class="${net < 0 ? 'neg' : 'pos'}">${kept}%</span> retained` : 'No income yet'}</div></div>
    <div class="kpi"><div class="l">Entities</div><div class="v"><a href="#/entities">${ents.length}</a></div><div class="d">Separate books</div></div>
    <div class="kpi"><div class="l">Officers</div><div class="v"><a href="#/officers">${x.officers}</a></div><div class="d">Serving now</div></div>
  </div>
  <div class="exec-grid"><div>
    <section><h2>Financial performance <a href="#/reports">Reports</a></h2>
      <div class="bars">${x.months.map(m => `<div class="bar" title="${esc(mon(m.month))}: income ${money(m.income)}, expenses ${money(m.expenses)}"><span class="inc" style="height:${pct(m.income)}%"></span><span class="exp" style="height:${pct(m.expenses)}%"></span></div>`).join('')}</div>
      <div class="axis">${x.months.map(m => `<div>${esc(mon(m.month))}</div>`).join('')}</div>
      <div class="legend"><span><i class="inc"></i>Income</span><span><i class="exp"></i>Expenses</span></div></section>
    <section><h2>Activity <a href="#/audit">Audit Log</a></h2>${x.activity.length ? `<ul class="clean timeline">${x.activity.map(r => `<li><span class="muted">${esc(String(r.when).slice(5, 16))}</span><span>${what(r)}</span></li>`).join('')}</ul>` : '<p class="muted">Nothing recorded yet.</p>'}</section>
  </div><div>
    <section><h2>Project portfolio <a href="#/projectboard">Project Board</a></h2><ul class="clean">
      <li><span>Active projects</span><span class="tag">${x.portfolio.active}</span></li>
      <li><span>Milestones due in the next 30 days</span><span class="tag">${x.portfolio.upcoming}</span></li>
      <li><span>At risk (overdue or waiting)</span><span class="tag ${x.portfolio.at_risk ? 'bad' : ''}">${x.portfolio.at_risk}</span></li>
      <li><span>Completed</span><span class="tag">${x.portfolio.completed}</span></li></ul></section>
    <section><h2>Task completion <a href="#/tasks">Officer Tasks</a></h2><ul class="clean">
      <li><span>Done</span><span class="tag">${t.done} of ${t.counted}${t.counted ? ` · ${done}%` : ''}</span></li>
      <li><span>Open</span><span class="tag">${t.open}</span></li>
      <li><span>Overdue</span><span class="tag ${t.overdue ? 'bad' : ''}">${t.overdue}</span></li></ul></section>
    <section><h2>Entities</h2><ul class="clean">${ents.map(e => `<li><a href="${e.id === 'main' ? '#/settings' : '#/entity/' + encodeURIComponent(e.id)}">${esc(e.name)}</a>${e.kind ? `<span class="tag">${esc(e.kind)}</span>` : ''}</li>`).join('')}</ul></section>
  </div></div>`;
}
views.dashboard = async () => {
  const d = await get(`/api/reports/dashboard?entity=${encodeURIComponent(WS())}`);
  const cash = d.cash.reduce((t, a) => t + a.balance, 0);
  if (WS() === 'main' && S.settings.name === 'Your Organization' && !S.settings.org_type) return welcome();
  main(`${executiveSummary(d)}<h1>${esc(wsName())}<span class="grow"></span>
    ${WS() === 'main' && S.settings.org_type !== 'business' ? '<button onclick="editBatch()">Enter giving</button>' : ''}<button onclick="editEntry()">New journal entry</button><button onclick="editDoc('invoice')">New invoice</button><button onclick="editDoc('bill')">New bill</button></h1>
  <div class="grid">
    <div class="panel stat"><div class="label">Cash and bank</div><div class="value">${money(cash)}</div></div>
    <div class="panel stat"><div class="label">Owed to us (receivables)</div><div class="value">${money(d.ar.total)}</div></div>
    <div class="panel stat"><div class="label">We owe (payables)</div><div class="value">${money(d.ap.total)}</div></div>
    <div class="panel stat"><div class="label">${terms(WS()).change} since ${esc(d.from)}</div><div class="value ${d.activities.change < 0 ? 'bad' : 'good'}">${money(d.activities.change)}</div></div>
    ${WS() === 'main' && S.settings.org_type !== 'business' ? `<div class="panel stat"><div class="label">Giving since ${esc(d.from)}</div><div class="value">${money(d.giving.total)}</div></div>
    <div class="panel stat"><div class="label">Members</div><div class="value">${d.members}</div></div>` : ''}
  </div>
  ${d.compliance.length ? `<div class="panel"><h2 style="margin-top:0">Compliance due soon <a href="#/compliance" style="font-size:13px;font-weight:400">Open the calendar</a></h2><table>${d.compliance.map(c => `<tr><td>${esc(c.title)}</td><td>${esc(c.next_due)}</td><td class="${c.days < 0 ? 'bad' : c.days <= 7 ? 'warn' : 'muted'}">${c.days < 0 ? `${-c.days} days overdue` : c.days === 0 ? 'Today' : `in ${c.days} days`}</td></tr>`).join('')}</table></div>` : ''}
  <div id="dash-tasks"></div>
  <div id="dash-people"></div>
  ${d.waste.count ? `<div class="panel">Kitchen waste since ${esc(d.from)}: <strong>${money(d.waste.total)}</strong> across ${d.waste.count} ${d.waste.count === 1 ? 'entry' : 'entries'}. <a href="${kitchenLink('waste')}">Waste log</a></div>` : ''}
  ${d.lowStock.length ? `<div class="panel warn">Running low: ${d.lowStock.map(i => `${esc(i.name)} (${esc(i.location)}: ${i.quantity} ${esc(i.unit)})`).join(', ')}. <a href="#/inventory">Inventory</a> · <a href="${kitchenLink('inventory')}">Kitchen inventory</a></div>` : ''}
  ${d.legal && d.legal.events.length ? `<div class="panel"><strong>Coming up in the next two weeks</strong> (${d.legal.openMatters} open matter${d.legal.openMatters === 1 ? '' : 's'}) <a href="#/calendar">Calendar</a>
    <table style="margin-top:8px">${d.legal.events.map(e => `<tr class="click" onclick="location.hash='#/calendar'"><td style="width:110px">${esc(e.date)}</td><td style="width:70px">${esc(e.time)}</td><td>${esc(e.kind)}: ${esc(e.title)}</td><td class="muted">${esc(e.matter)}</td></tr>`).join('')}</table></div>` : ''}
  ${d.lowStock.length ? `<div class="panel warn">Running low: ${d.lowStock.map(i => `${esc(i.name)} (${esc(i.location)}: ${i.quantity} ${esc(i.unit)})`).join(', ')}. <a href="#/inventory">Inventory</a></div>` : ''}
  ${d.programs.length ? `<h2>${WS() === 'main' && !isBusiness('main') ? 'Ministries and projects' : 'Projects'} this year</h2>${RENDER.programs(d.programs)}` : ''}
  <div class="grid">
    <div><h2>Funds</h2><table><tr><th>Fund</th><th>Restriction</th><th class="n">Balance</th></tr>
      ${d.funds.filter(f => (WS() === 'main' && f.active !== false) || f.balance).map(f => `<tr><td>${esc(f.name)}</td><td class="muted">${esc(f.restriction)}</td><td class="n">${money(f.balance)}</td></tr>`).join('')}</table></div>
    <div><h2>Bank and cash accounts</h2><table><tr><th>Account</th><th class="n">Balance</th></tr>
      ${d.cash.map(a => `<tr><td>${esc(a.code)} ${esc(a.name)}</td><td class="n">${money(a.balance)}</td></tr>`).join('')}</table></div>
  </div>
  <h2>Recent journal entries</h2>
  ${journalTable(d.recent)}
  ${d.recent.length ? '' : `<p class="muted">No entries yet. Start with an opening balance entry, ${isBusiness(WS()) ? 'a sale' : 'an offering deposit'}, or an invoice.</p>`}`);
  drawDashPeople().catch(() => {});
  drawDashTasks().catch(() => {});
};

// ---------- journal ----------
function journalTable(rows) {
  return `<table><tr><th>Date</th><th>No.</th><th>Memo</th><th>Source</th><th>Status</th><th class="n">Amount</th></tr>
    ${rows.map(j => `<tr class="click ${j.status === 'void' ? 'void' : ''}" onclick="viewEntry('${esc(j.id)}')"><td>${esc(j.date)}</td><td>${esc(j.id)}</td><td>${esc(j.memo)}</td>
      <td class="muted">${j.source === 'manual' ? 'Manual' : esc(j.source + ' ' + (j.source_id || ''))}</td><td>${pill(j.status)}</td><td class="n">${money(j.total)}</td></tr>`).join('')}</table>`;
}
views.journal = async () => {
  const all = (await get('/api/journal')).reverse().filter(j => j.lines.some(l => (l.entity || 'main') === WS()));
  main(`<h1>Journal<span class="grow"></span><button class="primary" onclick="editEntry()">New entry</button></h1>
    <div class="panel row no-print"><label>From<input type="date" id="jf"></label><label>To<input type="date" id="jt"></label><label>Search<input id="jq" placeholder="Memo, number, account…"></label></div>
    <div id="jlist"></div>`);
  const draw = () => {
    const f = $('#jf').value, t = $('#jt').value, q = $('#jq').value.toLowerCase();
    const rows = all.filter(j => (!f || j.date >= f) && (!t || j.date <= t) && (!q || JSON.stringify([j.id, j.memo, j.reference, j.lines.map(l => [acctName(l.account), l.memo])]).toLowerCase().includes(q)));
    $('#jlist').innerHTML = rows.length ? journalTable(rows) : '<p class="muted">No entries match.</p>';
  };
  ['#jf', '#jt', '#jq'].forEach(s => $(s).addEventListener('input', draw)); draw();
};

async function viewEntry(id) {
  const j = (await get('/api/journal')).find(x => x.id === id);
  if (!j) return toast('Entry not found', true);
  const srcPath = { giving: 'giving', waste: 'waste', payroll: 'payrun' }[j.source] || (j.source.startsWith('bill') ? 'bill' : 'invoice');
  const src = j.source === 'manual' ? '' : j.source === 'trust' ? `<p class="muted">Created by trust transaction ${esc(j.source_id)}. <a href="#/trust" onclick="closeModal()">Client Trust Ledger</a>.</p>` : j.source === 'inventory' ? `<p class="muted">Created by inventory: <a href="#/item/${encodeURIComponent(j.reference)}" onclick="closeModal()">see the item</a>. Correct it there with a count or a movement.</p>` : `<p class="muted">Created by ${esc(j.source)} <a href="#/${srcPath}/${encodeURIComponent(j.source_id)}" onclick="closeModal()">${esc(j.source_id)}</a>. Change or void it there.</p>`;
  modal(`<h1>${esc(j.id)} ${pill(j.status)}</h1><p>${esc(j.date)} · ${esc(j.memo)} ${j.reference ? '· Ref ' + esc(j.reference) : ''}</p>${src}
    <table><tr><th>Account</th><th>Fund</th><th>Program</th><th>Entity</th><th>Memo</th><th class="n">Debit</th><th class="n">Credit</th></tr>
    ${j.lines.map(l => `<tr><td>${esc(acctName(l.account))}</td><td>${esc(fundName(l.fund))}</td><td>${esc(programName(l.program))}</td><td>${esc(entityName(l.entity))}</td><td>${esc(l.memo)}${l.category ? ` <span class="muted">(${esc(l.category)})</span>` : ''}</td><td class="n">${l.debit ? money(l.debit) : ''}</td><td class="n">${l.credit ? money(l.credit) : ''}</td></tr>`).join('')}
    <tr class="total"><td colspan="5">Total</td><td class="n">${money(j.total)}</td><td class="n">${money(j.total)}</td></tr></table>
    <div class="actions">${j.source === 'manual' && j.status !== 'void' ? `<button onclick="editEntry('${esc(j.id)}')">Edit</button><button class="danger" onclick="voidEntry('${esc(j.id)}')">Void</button>` : ''}
    <button onclick="editEntry(null, '${esc(j.id)}')">Duplicate</button><button onclick="editReceipt(null, '${esc(j.id)}')">Attach receipt</button><span class="grow"></span><button onclick="closeModal()">Close</button></div>
    <div id="receipts-for"></div>`);
  drawReceiptsFor(j.id);
}
async function voidEntry(id) {
  if (!confirm(`Void ${id}? It stays in the journal marked void and stops counting in reports.`)) return;
  await act(() => post(`/api/journal/${encodeURIComponent(id)}/void`), 'Entry voided'); render();
}

function lineRow(l = {}) {
  return `<tr><td style="min-width:200px"><select name="account"><option value="">Account…</option>${accountOptions(l.account)}</select></td>
    <td><select name="fund">${fundOptions(l.fund || defaultFund())}</select></td>
    <td><select name="program">${programOptions(l.program)}</select></td>
    ${hasEntities() ? `<td><select name="entity">${entityOptions(l.entity || WS())}</select></td>` : ''}
    <td><select name="category">${catOptions(l.category)}</select></td>
    <td><input name="memo" value="${esc(l.memo)}"></td>
    <td style="width:110px"><input name="debit" type="number" step="0.01" min="0" value="${l.debit || ''}"></td>
    <td style="width:110px"><input name="credit" type="number" step="0.01" min="0" value="${l.credit || ''}"></td>
    <td><button class="small" type="button" onclick="this.closest('tr').remove(); jeTotals()">✕</button></td></tr>`;
}
async function editEntry(id, copyFrom) {
  const all = id || copyFrom ? await get('/api/journal') : [];
  const j = all.find(x => x.id === (id || copyFrom)) || { date: S.today, lines: [{}, {}] };
  modal(`<h1>${id ? 'Edit ' + esc(id) : 'New journal entry'}</h1>
  <form id="je"><div class="row"><label class="fit">Date<input type="date" name="date" value="${esc(id ? j.date : S.today)}" required></label>
    <label>Memo<input name="entry_memo" value="${esc(j.memo)}" placeholder="e.g. Sunday offering deposit"></label><label class="fit">Reference<input name="reference" value="${esc(id ? j.reference : '')}"></label></div>
  <table class="lines"><thead><tr><th>Account</th><th>Fund</th><th>Program</th>${hasEntities() ? '<th>Entity</th>' : ''}<th>Category</th><th>Memo</th><th class="n">Debit</th><th class="n">Credit</th><th></th></tr></thead>
    <tbody id="jelines">${j.lines.map(lineRow).join('')}</tbody>
    <tfoot><tr class="total"><td colspan="${hasEntities() ? 6 : 5}"><button class="small" type="button" onclick="addJeLine()">Add line</button> <span id="jediff"></span></td><td class="n" id="jedr"></td><td class="n" id="jecr"></td><td></td></tr></tfoot></table>
  <div class="actions"><button class="primary" id="jesave">Save entry</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#jelines').addEventListener('input', jeTotals); jeTotals();
  $('#je').onsubmit = async e => {
    e.preventDefault();
    const f = { date: $('#je [name=date]').value, memo: $('#je [name=entry_memo]').value, reference: $('#je [name=reference]').value };
    const lines = $$('#jelines tr').map(tr => Object.fromEntries($$('select,input', tr).map(i => [i.name, i.value])));
    await act(() => post('/api/journal', { ...f, lines, originalId: id || undefined }), 'Entry saved');
    closeModal(); render();
  };
}
function addJeLine() { $('#jelines').insertAdjacentHTML('beforeend', lineRow()); }
function jeTotals() {
  let dr = 0, cr = 0;
  $$('#jelines tr').forEach(tr => { dr += Math.round(Number($('[name=debit]', tr).value || 0) * 100); cr += Math.round(Number($('[name=credit]', tr).value || 0) * 100); });
  $('#jedr').textContent = money(dr / 100); $('#jecr').textContent = money(cr / 100);
  $('#jediff').innerHTML = dr === cr ? (dr ? '<span class="good">Balanced</span>' : '') : `<span class="bad">Out of balance by ${money(Math.abs(dr - cr) / 100)}</span>`;
}

// ---------- invoices & bills ----------
const DOC = {
  invoice: { title: 'Invoice', plural: 'Invoices', path: 'invoices', who: 'Bill to', kinds: ['customer', 'member', 'attender', 'donor', 'organization', 'other'], types: ['revenue', 'liability', 'equity', 'asset'] },
  bill: { title: 'Bill', plural: 'Bills', path: 'bills', who: 'Vendor', kinds: ['vendor', 'organization', 'other'], types: ['expense', 'asset', 'liability'] },
};
async function listDocs(kind) {
  const D = DOC[kind];
  const all = (await get(`/api/${D.path}`)).filter(d => (d.entity || 'main') === WS());
  main(`<h1>${D.plural}<span class="grow"></span><button class="primary" onclick="editDoc('${kind}')">New ${D.title.toLowerCase()}</button></h1>
    <div class="tabs no-print" id="dtabs">${['all', 'draft', 'open', 'partial', 'paid', 'void'].map(s => `<a href="javascript:void 0" data-s="${s}" class="${s === 'all' ? 'on' : ''}">${s[0].toUpperCase() + s.slice(1)}</a>`).join('')}</div>
    <div id="dlist"></div>`);
  const draw = s => {
    const rows = all.filter(d => s === 'all' || d.status === s);
    $('#dlist').innerHTML = rows.length ? `<table><tr><th>No.</th><th>${D.who}</th><th>Date</th><th>Due</th><th>Status</th><th class="n">Total</th><th class="n">Balance</th></tr>
      ${rows.map(d => `<tr class="click" onclick="location.hash='#/${kind}/${encodeURIComponent(d.id)}'"><td>${esc(d.id)}</td><td>${esc(contactName(d.contact))}</td><td>${esc(d.date)}</td><td>${esc(d.due_date)}</td><td>${pill(d.status)}</td><td class="n">${money(d.total)}</td><td class="n">${money(d.balance)}</td></tr>`).join('')}</table>` : '<p class="muted">Nothing here yet.</p>';
  };
  $('#dtabs').onclick = e => { const s = e.target.dataset.s; if (!s) return; $$('#dtabs a').forEach(a => a.classList.toggle('on', a === e.target)); draw(s); };
  draw('all');
}
views.invoices = () => listDocs('invoice');
views.bills = () => listDocs('bill');

function docLine(kind, l = {}) {
  return `<tr><td><input name="description" value="${esc(l.description)}"></td>
    <td style="width:70px"><input name="qty" type="number" step="any" value="${l.qty ?? 1}"></td>
    <td style="width:110px"><input name="rate" type="number" step="0.01" value="${l.rate ?? ''}"></td>
    <td style="min-width:180px"><select name="account"><option value="">Account…</option>${accountOptions(l.account, DOC[kind].types)}</select></td>
    <td><select name="fund">${fundOptions(l.fund || defaultFund())}</select></td>
    <td><select name="program">${programOptions(l.program)}</select></td>
    <td><select name="category">${catOptions(l.category)}</select></td>
    <td class="n amt"></td><td><button class="small" type="button" onclick="this.closest('tr').remove(); docTotals()">✕</button></td></tr>`;
}
async function editDoc(kind, id) {
  const D = DOC[kind];
  const d = id ? (await get(`/api/${D.path}`)).find(x => x.id === id) : { date: S.today, lines: [{}] };
  modal(`<h1>${id ? 'Edit ' + esc(id) : 'New ' + D.title.toLowerCase()}</h1>
  <form id="doc">${hasEntities() ? `<label>Issued by<select name="entity">${entityOptions(d.entity || WS())}</select></label>` : ''}<div class="row">
    <label>${D.who}<select name="contact" id="dcontact" required>${contactOptions(d.contact, D.kinds)}</select></label>
    <div class="fit"><button type="button" onclick="quickContact('${kind}')">New contact</button></div>
    <label class="fit">Date<input type="date" name="date" value="${esc(d.date)}" required></label>
    <label class="fit">Due date<input type="date" name="due_date" value="${esc(d.due_date || '')}" placeholder="Uses default terms"></label>
    <label class="fit">Reference<input name="reference" value="${esc(d.reference)}"></label></div>
  <table class="lines"><thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Account</th><th>Fund</th><th>Program</th><th>Category</th><th class="n">Amount</th><th></th></tr></thead>
    <tbody id="dlines">${d.lines.map(l => docLine(kind, l)).join('')}</tbody>
    <tfoot><tr class="total"><td colspan="7"><button class="small" type="button" onclick="$('#dlines').insertAdjacentHTML('beforeend', docLine('${kind}'))">Add line</button></td><td class="n" id="dtotal"></td><td></td></tr></tfoot></table>
  <label>Notes (shown on the ${D.title.toLowerCase()})<textarea name="notes">${esc(d.notes)}</textarea></label>
  <div class="actions"><button class="primary">Save draft</button><button type="button" id="dsavepost">Save and post</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#dlines').addEventListener('input', docTotals); docTotals();
  const save = async () => {
    const f = form($('#doc'));
    const lines = $$('#dlines tr').map(tr => Object.fromEntries($$('select,input', tr).map(i => [i.name, i.value])));
    return act(() => post(`/api/${D.path}`, { ...f, lines, originalId: id || undefined }));
  };
  $('#doc').onsubmit = async e => { e.preventDefault(); const r = await save(); toast('Draft saved'); closeModal(); location.hash = `#/${kind}/${encodeURIComponent(r.id)}`; render(); };
  $('#dsavepost').onclick = async () => { const r = await save(); await act(() => post(`/api/${D.path}/${encodeURIComponent(r.id)}/post`), 'Posted to the ledger'); closeModal(); location.hash = `#/${kind}/${encodeURIComponent(r.id)}`; render(); };
}
function docTotals() {
  let t = 0;
  $$('#dlines tr').forEach(tr => { const a = Math.round(Number($('[name=qty]', tr).value || 0) * Number($('[name=rate]', tr).value || 0) * 100); t += a; $('.amt', tr).textContent = money(a / 100); });
  $('#dtotal').textContent = money(t / 100);
}
async function quickContact(kind) {
  const name = prompt('Name of the new contact');
  if (!name) return;
  const before = new Set(S.contacts.map(c => c.id));
  S = await act(() => post('/api/contacts', { name, kind: kind === 'bill' ? 'vendor' : 'customer' }));
  const added = S.contacts.find(c => !before.has(c.id));
  $('#dcontact').innerHTML = contactOptions(added?.id, DOC[kind].kinds);
}

function docView(kind, d) {
  const D = DOC[kind], c = S.contacts.find(x => x.id === d.contact) || {};
  // A sub-corporation's invoices carry its own payment instructions and footer, never the church's.
  const ent = d.entity && d.entity !== 'main' ? S.entities.find(x => x.id === d.entity) : null;
  const s = { ...S.settings, ...entityProfile(d.entity), ...(ent ? { invoice_footer: ent.invoice_footer || '', payment_instructions: ent.payment_instructions || '' } : {}) };
  const logo = logoImg(s.logo);
  return `<div class="doc" id="printable">
    <div class="doc-head"><div>${logo}<div style="margin-top:8px"><strong>${esc(s.legal_name || s.name)}</strong><br>${esc(s.address)}<br>${esc(s.city_state_zip)}
      ${s.phone ? '<br>' + esc(s.phone) : ''}${s.email ? '<br>' + esc(s.email) : ''}${s.website ? '<br>' + esc(s.website) : ''}${s.ein ? '<br>EIN ' + esc(s.ein) : ''}</div></div>
      <div class="right"><div class="doc-title">${D.title.toUpperCase()}</div><table class="meta" style="width:auto;margin-left:auto">
        <tr><td>Number</td><td><strong>${esc(d.id)}</strong></td></tr><tr><td>Date</td><td>${esc(d.date)}</td></tr><tr><td>Due</td><td>${esc(d.due_date)}</td></tr>
        ${d.reference ? `<tr><td>Reference</td><td>${esc(d.reference)}</td></tr>` : ''}<tr class="no-print"><td>Status</td><td>${pill(d.status)}</td></tr></table></div></div>
    <p><span style="color:#777">${D.who}</span><br><strong>${esc(c.name || d.contact)}</strong>${c.address ? '<br>' + esc(c.address).replace(/\n/g, '<br>') : ''}${c.email ? '<br>' + esc(c.email) : ''}</p>
    <table><tr><th>Description</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Amount</th></tr>
      ${d.lines.map(l => `<tr><td>${esc(l.description)}<div class="no-print" style="font-size:11px;color:#888">${esc(acctName(l.account))} · ${esc(fundName(l.fund))}${l.program ? ' · ' + esc(programName(l.program)) : ''}${l.category ? ' · ' + esc(l.category) : ''}</div></td><td class="n">${l.qty}</td><td class="n">${money(l.rate)}</td><td class="n">${money(l.amount)}</td></tr>`).join('')}
      <tr class="total"><td colspan="3">Total</td><td class="n">${money(d.total)}</td></tr>
      ${d.paid ? `<tr><td colspan="3">Paid</td><td class="n">${money(-d.paid)}</td></tr><tr class="sub"><td colspan="3">Balance due</td><td class="n">${money(d.balance)}</td></tr>` : ''}</table>
    ${d.notes ? `<p style="white-space:pre-wrap">${esc(d.notes)}</p>` : ''}
    ${kind === 'invoice' && s.payment_instructions ? `<p style="white-space:pre-wrap"><strong>How to pay</strong><br>${esc(s.payment_instructions)}</p>` : ''}
    ${kind === 'invoice' && s.invoice_footer ? `<p style="color:#777;margin-top:30px;text-align:center">${esc(s.invoice_footer)}</p>` : ''}
  </div>`;
}
async function showDoc(kind, id) {
  const D = DOC[kind];
  const d = (await get(`/api/${D.path}`)).find(x => x.id === id);
  if (!d) return main(`<p class="bad">${D.title} ${esc(id)} not found.</p>`);
  const live = d.status !== 'void' && d.status !== 'draft';
  main(`<h1 class="no-print"><a href="#/${D.path}">${D.plural}</a> / ${esc(d.id)} ${pill(d.status)}<span class="grow"></span>
    ${d.status === 'draft' ? `<button onclick="editDoc('${kind}','${esc(d.id)}')">Edit</button><button class="primary" onclick="docAction('${kind}','${esc(d.id)}','post')">Post to ledger</button><button class="danger" onclick="docDelete('${kind}','${esc(d.id)}')">Delete</button>` : ''}
    ${live && d.balance > 0 ? `<button class="primary" onclick="payDoc('${kind}','${esc(d.id)}',${d.balance})">Record payment</button>` : ''}
    ${d.status !== 'void' && d.status !== 'draft' ? `<button class="danger" onclick="docAction('${kind}','${esc(d.id)}','void')">Void</button>` : ''}
    <button onclick="window.print()">Print or save PDF</button></h1>
    ${docView(kind, d)}
    <div class="no-print">${d.journal ? `<h2>Ledger</h2><p>Posted as <a href="javascript:viewEntry('${esc(d.journal)}')">${esc(d.journal)}</a>.</p>` : '<p class="muted">Drafts are not in the ledger until you post them.</p>'}
    ${d.payments.length ? `<h2>Payments</h2><table><tr><th>Date</th><th>Account</th><th>Method</th><th>Reference</th><th>Entry</th><th class="n">Amount</th><th></th></tr>
      ${d.payments.map(p => `<tr class="${p.status === 'void' ? 'void' : ''}"><td>${esc(p.date)}</td><td>${esc(acctName(p.account))}</td><td>${esc(p.method)}</td><td>${esc(p.reference)}</td><td><a href="javascript:viewEntry('${esc(p.journal)}')">${esc(p.journal)}</a></td><td class="n">${money(p.amount)}</td>
        <td>${p.status === 'void' || d.status === 'void' ? '' : p.source === 'trust' ? '<a href="#/trust" class="muted" style="font-size:12px">Void from the trust ledger</a>' : `<button class="small danger" onclick="voidPayment('${kind}','${esc(d.id)}','${esc(p.journal)}')">Void</button>`}</td></tr>`).join('')}</table>` : ''}
    ${kind === 'bill' ? `<h2>Receipts<span class="grow"></span><button class="small" onclick="editReceipt(null, '${esc(d.id)}')">Attach receipt</button></h2><div id="receipts-for"></div>` : ''}</div>`);
  if (kind === 'bill') drawReceiptsFor(d.id);
}
views.invoice = id => showDoc('invoice', id);
views.bill = id => showDoc('bill', id);
async function docAction(kind, id, what) {
  if (what === 'void' && !confirm(`Void ${id}? Its ledger entries and payments are voided too.`)) return;
  await act(() => post(`/api/${DOC[kind].path}/${encodeURIComponent(id)}/${what}`), what === 'post' ? 'Posted to the ledger' : 'Voided'); render();
}
async function voidPayment(kind, id, journal) {
  if (!confirm(`Void this payment? Its ledger entry is voided and the balance is owed again.`)) return;
  await act(() => post(`/api/${DOC[kind].path}/${encodeURIComponent(id)}/payments/${encodeURIComponent(journal)}/void`), 'Payment voided'); render();
}
async function docDelete(kind, id) {
  if (!confirm(`Delete draft ${id}?`)) return;
  await act(() => api('DELETE', `/api/${DOC[kind].path}/${encodeURIComponent(id)}`), 'Deleted'); location.hash = `#/${DOC[kind].path}`;
}
function payDoc(kind, id, balance) {
  const banks = banksFor(WS());
  modal(`<h1>Record payment for ${esc(id)}</h1><form id="pay"><div class="row">
    <label>Date<input type="date" name="date" value="${S.today}" required></label><label>Amount<input type="number" step="0.01" name="amount" value="${balance}" required></label>
    <label>${kind === 'invoice' ? 'Deposit to' : 'Paid from'}<select name="account">${banks.map(a => `<option value="${esc(a.id)}">${esc(a.code)} ${esc(a.name)}</option>`).join('')}<option disabled>──────</option>${S.accounts.filter(a => a.type === 'asset' && a.active && a.role !== 'bank').map(a => `<option value="${esc(a.id)}">${esc(a.code)} ${esc(a.name)}</option>`).join('')}</select></label></div>
    <div class="row"><label>Method<select name="method"><option>Check</option><option>Cash</option><option>ACH / bank transfer</option><option>Card</option><option>Online</option><option>Other</option></select></label>
    <label>Reference / check no.<input name="reference"></label></div>
    <div class="actions"><button class="primary">Record payment</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#pay').onsubmit = async e => { e.preventDefault(); await act(() => post(`/api/${DOC[kind].path}/${encodeURIComponent(id)}/pay`, form($('#pay'))), 'Payment recorded'); closeModal(); render(); };
}

// ---------- contacts ----------
const KINDS = ['customer', 'vendor', 'member', 'donor', 'other'];
views.contactsOld = async () => {
  main(`<h1>Contacts<span class="grow"></span><button class="primary" onclick="editContact()">New contact</button></h1>
    <table><tr><th>Name</th><th>Type</th><th>Email</th><th>Phone</th></tr>
    ${S.contacts.map(c => `<tr class="click" onclick="editContact('${esc(c.id)}')"><td>${esc(c.name)}</td><td>${esc(c.kind)}</td><td>${esc(c.email)}</td><td>${esc(c.phone)}</td></tr>`).join('')}</table>
    ${S.contacts.length ? '' : '<p class="muted">No contacts yet.</p>'}`);
};
function editContact(id) {
  const c = S.contacts.find(x => x.id === id) || { kind: 'customer' };
  modal(`<h1>${id ? esc(c.name) : 'New contact'}</h1><form id="cf"><div class="row"><label>Name<input name="name" value="${esc(c.name)}" required></label>
    <label>Type<select name="kind">${KINDS.map(k => `<option ${k === c.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></label></div>
    <div class="row"><label>Email<input name="email" value="${esc(c.email)}"></label><label>Phone<input name="phone" value="${esc(c.phone)}"></label></div>
    <label>Address<textarea name="address">${esc(c.address)}</textarea></label><label>Notes<textarea name="notes">${esc(c.notes)}</textarea></label>
    <div class="actions"><button class="primary">Save</button>${id ? `<button type="button" class="danger" id="cdel">Delete</button>` : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#cf').onsubmit = async e => { e.preventDefault(); S = await act(() => post('/api/contacts', { ...form($('#cf')), originalId: id }), 'Saved'); render(); };
  if (id) $('#cdel').onclick = async () => { if (confirm('Delete this contact?')) { S = await act(() => api('DELETE', `/api/contacts/${encodeURIComponent(id)}`), 'Deleted'); render(); } };
}

// ---------- accounts ----------
views.accounts = async () => {
  const tb = await get('/api/reports/trial-balance');
  const bal = Object.fromEntries(tb.rows.map(r => [r.code, ['asset', 'expense'].includes(r.type) ? r.debit - r.credit : r.credit - r.debit]));
  main(`<h1>Chart of Accounts<span class="grow"></span><button class="primary" onclick="editAccount()">New account</button></h1>
    <p class="muted">Add, rename or regroup accounts any time. Groups control how accounts are subtotaled on reports. Accounts with history can be made inactive instead of deleted.</p>
    ${S.types.map(t => `<h2>${TYPE_LABEL[t]}</h2><table><tr><th style="width:80px">No.</th><th>Name</th><th>Group</th><th>Role</th><th class="n">Balance</th></tr>
      ${S.accounts.filter(a => a.type === t).map(a => `<tr class="click ${a.active ? '' : 'void'}" onclick="editAccount('${esc(a.id)}')"><td>${esc(a.code)}</td><td>${esc(a.name)}</td><td class="muted">${esc(a.group)}</td><td class="muted">${a.role ? esc(ROLE_LABEL[a.role]) : ''}</td><td class="n">${money(bal[a.code] || 0)}</td></tr>`).join('')}</table>`).join('')}`);
};
function editAccount(id) {
  const a = S.accounts.find(x => x.id === id) || { type: 'expense', active: true };
  const groups = [...new Set(S.accounts.map(x => x.group).filter(Boolean))];
  modal(`<h1>${id ? esc(a.code + ' ' + a.name) : 'New account'}</h1><form id="af"><div class="row">
    <label class="fit">Number<input name="code" value="${esc(a.code)}" required style="width:110px"></label><label>Name<input name="name" value="${esc(a.name)}" required></label></div>
    <div class="row"><label>Type<select name="type">${S.types.map(t => `<option value="${t}" ${t === a.type ? 'selected' : ''}>${TYPE_LABEL[t]}</option>`).join('')}</select></label>
    <label>Report group<input name="group" list="groups" value="${esc(a.group)}" placeholder="e.g. Ministry"><datalist id="groups">${groups.map(g => `<option>${esc(g)}</option>`).join('')}</datalist></label>
    <label>Special role<select name="role">${Object.entries(ROLE_LABEL).map(([k, v]) => `<option value="${k}" ${k === (a.role || '') ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
    <label>Description<textarea name="description">${esc(a.description)}</textarea></label>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="active" ${a.active ? 'checked' : ''} style="width:auto"> Active</label>
    <div class="actions"><button class="primary">Save</button>${id ? `<button type="button" class="danger" id="adel">Delete</button>` : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#af').onsubmit = async e => { e.preventDefault(); const f = form($('#af')); S = await act(() => post('/api/accounts', { ...f, active: !!f.active, originalId: id }), 'Saved'); render(); };
  if (id) $('#adel').onclick = async () => { if (confirm('Delete this account?')) { S = await act(() => api('DELETE', `/api/accounts/${encodeURIComponent(id)}`), 'Deleted'); render(); } };
}

// ---------- funds ----------
views.funds = async () => {
  const fb = await get('/api/reports/funds');
  main(`<h1>Funds<span class="grow"></span><button class="primary" onclick="editFund()">New fund</button></h1>
    <p class="muted">Every journal line is tagged with a fund, so you can track restricted gifts (building, missions) separately from general operations.</p>
    <table><tr><th>Fund</th><th>Restriction</th><th>Description</th><th class="n">Cash</th><th class="n">Balance</th></tr>
    ${S.funds.map(f => { const b = fb.find(x => x.id === f.id) || {}; return `<tr class="click ${f.active ? '' : 'void'}" onclick="editFund('${esc(f.id)}')"><td>${esc(f.name)}</td><td>${esc(f.restriction)}</td><td class="muted">${esc(f.description)}</td><td class="n">${money(b.cash)}</td><td class="n">${money(b.balance)}</td></tr>`; }).join('')}</table>`);
};
function editFund(id) {
  const f = S.funds.find(x => x.id === id) || { restriction: 'unrestricted', active: true };
  modal(`<h1>${id ? esc(f.name) : 'New fund'}</h1><form id="ff"><div class="row"><label>Name<input name="name" value="${esc(f.name)}" required></label>
    <label>Restriction<select name="restriction"><option value="unrestricted">Without donor restrictions</option><option value="restricted" ${f.restriction === 'restricted' ? 'selected' : ''}>With donor restrictions</option></select></label></div>
    <label>Gifts to this fund post to<select name="revenue_account"><option value="">Choose…</option>${accountOptions(f.revenue_account, ['revenue'])}</select></label>
    <label>Description<textarea name="description">${esc(f.description)}</textarea></label>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="active" ${f.active ? 'checked' : ''} style="width:auto"> Active</label>
    <div class="actions"><button class="primary">Save</button>${id ? `<button type="button" class="danger" id="fdel">Delete</button>` : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#ff').onsubmit = async e => { e.preventDefault(); const v = form($('#ff')); S = await act(() => post('/api/funds', { ...v, active: !!v.active, originalId: id }), 'Saved'); render(); };
  if (id) $('#fdel').onclick = async () => { if (confirm('Delete this fund?')) { S = await act(() => api('DELETE', `/api/funds/${encodeURIComponent(id)}`), 'Deleted'); render(); } };
}

// ---------- reports ----------
// The words an organization's statements use. A business (an LLC, corporation, sole proprietorship or publishing
// company) keeps a Balance Sheet and an Income Statement with equity and net income; a church or other nonprofit a
// Statement of Financial Position and a Statement of Activities with net assets. All entities together use the church's.
const BUSINESS_KITS = new Set(['llc', 'corporation', 'sole', 'publishing']);
function isBusiness(ent) {
  if (!ent || ent === 'main') return S.settings.org_type === 'business';
  const e = S.entities.find(x => x.id === ent);
  if (!e) return false;
  return e.kit_type ? BUSINESS_KITS.has(e.kit_type) : /\b(LLC|L\.L\.C\.|Inc|Corp|Corporation|Company)\b/i.test(`${e.kind || ''} ${e.legal_name || ''}`);
}
function terms(ent) {
  if (!isBusiness(ent)) return { bs: 'Statement of Financial Position', act: 'Statement of Activities', revenue: 'Revenue and support', equity: 'Net assets',
    current: 'Change in net assets (current activity)', change: 'Change in net assets', total: 'Total net assets', both: 'Total liabilities and net assets' };
  const e = S.entities.find(x => x.id === ent) || {};
  const eq = e.kit_type === 'corporation' || /\b(Inc|Corp|Corporation)\b/i.test(`${e.kind || ''} ${e.legal_name || ''}`) ? "Shareholders' equity" : e.kit_type === 'sole' ? "Owner's equity" : "Members' equity";
  return { bs: 'Balance Sheet', act: 'Income Statement', revenue: 'Revenue', equity: eq, current: 'Net income (current period)', change: 'Net income',
    total: `Total ${eq.toLowerCase()}`, both: `Total liabilities and ${eq.toLowerCase()}` };
}
let reportEnt = '';
const REPORTS = {
  'balance-sheet': ['Statement of Financial Position', ['to', 'fund', 'entity']],
  activities: ['Statement of Activities', ['from', 'to', 'fund', 'entity', 'program']],
  'trial-balance': ['Trial Balance', ['to', 'fund', 'entity']],
  funds: ['Fund Balances', ['to']],
  ledger: ['General Ledger', ['account', 'from', 'to', 'fund', 'entity', 'program']],
  programs: ['Ministries and Projects: Budget vs Actual', ['from', 'to', 'entity']],
  giving: ['Giving Summary', ['from', 'to']],
  'ar-aging': ['Receivables Aging', ['to', 'entity']],
  'ap-aging': ['Payables Aging', ['to', 'entity']],
};
views.reports = async (type = 'balance-sheet') => {
  const fields = (REPORTS[type] || REPORTS['balance-sheet'])[1];
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const yr = S.today.slice(0, 4);
  const v = { from: q.get('from') || `${yr}-01-01`, to: q.get('to') || S.today, fund: q.get('fund') || '', entity: q.has('entity') ? q.get('entity') : WS(), program: q.get('program') || '', account: q.get('account') || (S.accounts.find(a => a.role === 'bank') || {}).id || '' };
  reportEnt = v.entity;
  const W = terms(v.entity), biz = isBusiness(v.entity), name = (k, t) => k === 'balance-sheet' ? W.bs : k === 'activities' ? W.act : biz && k === 'programs' ? 'Projects: Budget vs Actual' : t;
  const title = name(type, (REPORTS[type] || REPORTS['balance-sheet'])[0]);
  main(`<h1 class="no-print">Reports</h1>
    <div class="tabs no-print">${Object.entries(REPORTS).filter(([k]) => !(biz && k === 'giving') || k === type).map(([k, [t]]) => `<a href="#/reports/${k}" class="${k === type ? 'on' : ''}">${name(k, t)}</a>`).join('')}</div>
    <form class="panel row no-print" id="rf">
      ${fields.includes('account') ? `<label>Account<select name="account">${accountOptions(v.account)}</select></label>` : ''}
      ${fields.includes('from') ? `<label class="fit">From<input type="date" name="from" value="${v.from}"></label>` : ''}
      ${fields.includes('to') ? `<label class="fit">${fields.includes('from') ? 'To' : 'As of'}<input type="date" name="to" value="${v.to}"></label>` : ''}
      ${fields.includes('fund') ? `<label>Fund<select name="fund"><option value="">All funds</option>${fundOptions(v.fund)}</select></label>` : ''}
      ${fields.includes('entity') && hasEntities() ? `<label>Entity<select name="entity">${viewEntityOptions(v.entity, true)}</select></label>` : ''}
      ${fields.includes('program') ? `<label>Program<select name="program">${programOptions(v.program, 'All programs')}</select></label>` : ''}
      <div class="fit"><button class="primary">Run</button></div>
      <div class="fit"><button type="button" onclick="window.print()">Print or PDF</button> <button type="button" onclick="reportCSV()">CSV</button> <button type="button" onclick="reportSave()">Save to Obsidian</button></div>
    </form><div class="doc" id="printable"><div id="rout"></div></div>`);
  $('#rf').onsubmit = e => { e.preventDefault(); const p = new URLSearchParams(Object.entries(form($('#rf'))).filter(([, x]) => x)); location.hash = `#/reports/${type}?${p}`; };
  const params = new URLSearchParams(Object.entries(v).filter(([k, x]) => x && fields.includes(k)));
  const r = await get(`/api/reports/${type}?${params}`);
  const sub = [fields.includes('from') ? `${v.from} to ${v.to}` : `As of ${v.to}`, v.fund && fields.includes('fund') ? fundName(v.fund) : fields.includes('fund') ? 'All funds' : '',
    v.program && fields.includes('program') ? programName(v.program) : '', hasEntities() && fields.includes('entity') ? (v.entity ? entityName(v.entity) : 'Consolidated') : ''].filter(Boolean).join(' · ');
  const prof = entityProfile(v.entity || 'main');
  const head = `<div class="doc-head"><div><div class="doc-title" id="rtitle">${title}</div><div>${esc(prof.legal_name || prof.name)}</div><div class="muted" id="rsub">${esc(sub)}</div></div>${logoImg(prof.logo)}</div>`;
  $('#rout').innerHTML = head + (RENDER[type] || (() => ''))(r);
};
const grpName = n => isBusiness(reportEnt) && n === 'Net Assets' ? 'Equity' : n;
const sectionRows = sec => sec.groups.map(g => `<tr class="sub"><td colspan="2">${esc(grpName(g.name))}</td></tr>${g.rows.map(r => `<tr><td class="indent">${esc(r.code)} ${esc(r.name)}</td><td class="n">${money(r.amount)}</td></tr>`).join('')}<tr><td class="indent muted">Total ${esc(grpName(g.name))}</td><td class="n">${money(g.total)}</td></tr>`).join('');
const RENDER = {
  'balance-sheet': r => `<table><tr><th>Assets</th><th class="n">Amount</th></tr>${sectionRows(r.assets)}<tr class="total"><td>Total assets</td><td class="n">${money(r.assets.total)}</td></tr>
    <tr><th>Liabilities</th><th></th></tr>${sectionRows(r.liabilities)}<tr class="total"><td>Total liabilities</td><td class="n">${money(r.liabilities.total)}</td></tr>
    <tr><th>${terms(reportEnt).equity}</th><th></th></tr>${sectionRows(r.equity)}<tr><td class="indent">${terms(reportEnt).current}</td><td class="n">${money(r.changeInNetAssets)}</td></tr>
    <tr class="total"><td>${terms(reportEnt).total}</td><td class="n">${money(r.totalNetAssets)}</td></tr>
    <tr class="total"><td>${terms(reportEnt).both}</td><td class="n">${money(r.totalLiabilitiesAndNetAssets)}</td></tr></table>
    ${r.balanced ? '' : `<p class="bad">Assets do not equal liabilities plus ${terms(reportEnt).equity.toLowerCase()}. Check the trial balance.</p>`}`,
  activities: r => `<table><tr><th>${terms(reportEnt).revenue}</th><th class="n">Amount</th></tr>${sectionRows(r.revenue)}<tr class="total"><td>Total revenue</td><td class="n">${money(r.revenue.total)}</td></tr>
    <tr><th>Expenses</th><th></th></tr>${sectionRows(r.expense)}<tr class="total"><td>Total expenses</td><td class="n">${money(r.expense.total)}</td></tr>
    <tr class="total"><td>${terms(reportEnt).change}</td><td class="n">${money(r.change)}</td></tr></table>
    ${byTable('By program', r.byProgram)}${hasEntities() ? byTable('By entity', r.byEntity) : ''}
    ${r.byFund.length ? `<h2>By fund</h2><table><tr><th>Fund</th><th class="n">Revenue</th><th class="n">Expenses</th><th class="n">${isBusiness(reportEnt) ? 'Net income' : 'Change'}</th></tr>${r.byFund.map(f => `<tr><td>${esc(f.name)}</td><td class="n">${money(f.revenue)}</td><td class="n">${money(f.expense)}</td><td class="n">${money(f.change)}</td></tr>`).join('')}</table>` : ''}`,
  'trial-balance': r => `<table><tr><th>Account</th><th class="n">Debit</th><th class="n">Credit</th></tr>${r.rows.map(x => `<tr><td>${esc(x.code)} ${esc(x.name)}</td><td class="n">${x.debit ? money(x.debit) : ''}</td><td class="n">${x.credit ? money(x.credit) : ''}</td></tr>`).join('')}
    <tr class="total"><td>Total</td><td class="n">${money(r.totalDebit)}</td><td class="n">${money(r.totalCredit)}</td></tr></table>`,
  funds: r => `<table><tr><th>Fund</th><th>Restriction</th><th class="n">Cash</th><th class="n">Fund balance</th></tr>${r.map(f => `<tr><td>${esc(f.name)}</td><td>${esc(f.restriction)}</td><td class="n">${money(f.cash)}</td><td class="n">${money(f.balance)}</td></tr>`).join('')}
    <tr class="total"><td colspan="2">Total</td><td class="n">${money(r.reduce((t, f) => t + f.cash, 0))}</td><td class="n">${money(r.reduce((t, f) => t + f.balance, 0))}</td></tr></table>`,
  ledger: r => `<h2>${esc(r.account.code)} ${esc(r.account.name)}</h2><table><tr><th>Date</th><th>Entry</th><th>Memo</th><th>Fund</th><th class="n">Debit</th><th class="n">Credit</th><th class="n">Balance</th></tr>
    <tr><td colspan="6">Opening balance</td><td class="n">${money(r.opening)}</td></tr>
    ${r.rows.map(x => `<tr><td>${esc(x.date)}</td><td><a href="javascript:viewEntry('${esc(x.entry)}')">${esc(x.entry)}</a></td><td>${esc(x.memo)}</td><td>${esc(fundName(x.fund))}</td><td class="n">${x.debit ? money(x.debit) : ''}</td><td class="n">${x.credit ? money(x.credit) : ''}</td><td class="n">${money(x.balance)}</td></tr>`).join('')}
    <tr class="total"><td colspan="6">Closing balance</td><td class="n">${money(r.closing)}</td></tr></table>`,
  'ar-aging': r => agingTable(r), 'ap-aging': r => agingTable(r),
};
const byTable = (title, rows) => rows && rows.length ? `<h2>${title}</h2><table><tr><th>Name</th><th class="n">Revenue</th><th class="n">Expenses</th><th class="n">${isBusiness(reportEnt) ? 'Net income' : 'Change'}</th></tr>${rows.map(f => `<tr><td>${esc(f.name)}</td><td class="n">${money(f.revenue)}</td><td class="n">${money(f.expense)}</td><td class="n">${money(f.change)}</td></tr>`).join('')}</table>` : '';
RENDER.programs = r => `<table><tr><th>Name</th><th>Type</th><th class="n">Revenue</th><th class="n">Expenses</th><th class="n">Net</th><th class="n">Budget</th><th class="n">Used</th><th class="n">Remaining</th></tr>
  ${r.map(p => `<tr><td><a href="#/program/${encodeURIComponent(p.id)}">${esc(p.name)}</a></td><td class="muted">${esc(p.kind)}</td><td class="n">${money(p.revenue)}</td><td class="n">${money(p.expense)}</td><td class="n">${money(p.change)}</td>
    <td class="n">${p.budget ? money(p.budget) : ''}</td><td class="n ${p.used > 100 ? 'bad' : ''}">${p.used === null ? '' : p.used + '%'}</td><td class="n">${p.remaining === null ? '' : money(p.remaining)}</td></tr>`).join('')}
  <tr class="total"><td>Total</td><td></td><td class="n">${money(r.reduce((t, p) => t + p.revenue, 0))}</td><td class="n">${money(r.reduce((t, p) => t + p.expense, 0))}</td><td class="n">${money(r.reduce((t, p) => t + p.change, 0))}</td><td class="n">${money(r.reduce((t, p) => t + p.budget, 0))}</td><td></td><td></td></tr></table>`;
RENDER.giving = r => `<p>${r.count} gifts totaling <strong>${money(r.total)}</strong>.</p>
  ${[['By donor', r.donors, true], ['By fund', r.funds, true], ['By program', r.programs, true], ['By month', r.months, false]].map(([t, rows, c]) => `<h2>${t}</h2><table><tr><th>Name</th>${c ? '<th class="n">Gifts</th>' : ''}<th class="n">Total</th></tr>${rows.map(x => `<tr><td>${esc(x.name)}</td>${c ? `<td class="n">${x.count}</td>` : ''}<td class="n">${money(x.total)}</td></tr>`).join('')}</table>`).join('')}`;
const agingTable = r => `<table><tr><th>No.</th><th>Contact</th><th>Due</th><th class="n">Days late</th>${r.buckets.map(b => `<th class="n">${b}</th>`).join('')}</tr>
  ${r.rows.map(x => `<tr><td>${esc(x.id)}</td><td>${esc(x.contact)}</td><td>${esc(x.due_date)}</td><td class="n">${x.days_late}</td>${r.buckets.map(b => `<td class="n">${x.bucket === b ? money(x.balance) : ''}</td>`).join('')}</tr>`).join('')}
  <tr class="total"><td colspan="4">Total ${money(r.total)}</td>${r.buckets.map(b => `<td class="n">${money(r.totals[b])}</td>`).join('')}</tr></table>`;

// Convert whatever report is on screen to CSV or Markdown, so every report exports the same way.
function tableData() {
  return $$('#rout table').map(t => $$('tr', t).map(tr => $$('th,td', tr).flatMap(c => [c.innerText.trim(), ...Array(Math.max(0, (c.colSpan || 1) - 1)).fill('')])));
}
function reportCSV() {
  const cell = s => /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  const csv = tableData().map(t => t.map(r => r.map(cell).join(',')).join('\n')).join('\n\n');
  exportData(`${$('#rtitle').innerText} ${S.today}.csv`, '﻿' + csv, `${$('#rtitle').innerText} (CSV)`);
}
async function reportSave() {
  const title = $('#rtitle').innerText;
  // The report's own organization: its name heads the note, and the note goes in that organization's books folder.
  const ent = ($('#rout')?.closest('main, #view, body') || document).querySelector('select[name=entity]')?.value || (WS() === 'main' ? '' : WS());
  const prof = entityProfile(ent || 'main');
  const md = `# ${title}\n\n${prof.legal_name || prof.name}\n${$('#rsub').innerText}\n\n` + tableData().map(t => {
    const w = Math.max(...t.map(r => r.length));
    const rows = t.map(r => '| ' + [...r, ...Array(w - r.length).fill('')].map(c => c.replace(/\|/g, '\\|')).join(' | ') + ' |');
    return [rows[0], '|' + Array(w).fill('---').join('|') + '|', ...rows.slice(1)].join('\n');
  }).join('\n\n');
  const r = await act(() => post('/api/reports/save', { title, markdown: md, entity: ent }));
  toast(`Saved to your vault: ${r.path}`);
}

// ---------- corporate kit ----------
// One kit at a time: choose the church or a sub-corporation, then a folder of that kit's own structure.
let kitFolder = '';
const kitRootOf = f => String(f || '').split('/')[0];
views.kit = async (folder) => {
  if (folder !== undefined) kitFolder = folder;
  const k = await get('/api/kit');
  // Only the kit of the organization being worked on. Without numbered kits (the DRMA folder layout) there is one kit.
  const allRoots = (k.roots || []).filter(r => r.label);
  const roots = allRoots.filter(r => r.id === WS()).length ? allRoots.filter(r => r.id === WS()) : allRoots.slice(0, 1);
  if (roots.length && !roots.some(r => r.label === kitRootOf(kitFolder))) kitFolder = roots[0].label;
  const root = roots.find(r => r.label === kitRootOf(kitFolder)) || null;
  const inKit = f => !root || f === root.label || f.startsWith(root.label + '/');
  const folders = k.folders.filter(f => inKit(f) && (!root || f !== root.label));
  const kitDocs = k.documents.filter(d => inKit(d.folder || ''));
  const under = (d, f) => d.folder === f || (d.folder || '').startsWith(f + '/');
  const here = root && kitFolder === root.label ? '' : kitFolder;
  const docs = here ? kitDocs.filter(d => under(d, here)) : kitDocs;
  const short = f => root ? f.slice(root.label.length + 1) : f;
  const depth = f => short(f).split('/').length - 1;
  const base = here || (root ? root.label : '');
  const children = k.folders.filter(f => inKit(f) && (base ? f.startsWith(base + '/') && !f.slice(base.length + 1).includes('/') : !f.includes('/')));
  const crumbs = here ? short(here).split('/').map((p, i, arr) => { const f = [root?.label, ...arr.slice(0, i + 1)].filter(Boolean).join('/'); return i === arr.length - 1 ? `<strong>${esc(p)}</strong>` : `<a href="#/kit/${encodeURIComponent(f)}">${esc(p)}</a>`; }).join(' / ') : '';
  const kitHref = root ? `#/kit/${encodeURIComponent(root.label)}` : '#/kit/';
  main(`<h1>Corporate Kit</h1>
    <div class="panel kitbar">
      ${roots.length ? `<label>Kit<select id="kroot">${roots.map(r => `<option value="${esc(r.label)}" ${r === root ? 'selected' : ''}>${esc(r.label)}${r.type ? ` (${esc(r.type)})` : ''}</option>`).join('')}</select></label>` : ''}
      <label>Folder<select id="kfold"><option value="${esc(root ? root.label : '')}">Whole kit</option>${folders.map(f => `<option value="${esc(f)}" ${f === here ? 'selected' : ''}>${'&nbsp;&nbsp;&nbsp;'.repeat(depth(f))}${esc(f.split('/').pop())}</option>`).join('')}</select></label>
      <details class="menu fit"><summary class="btn primary">Add document &#9662;</summary><div class="menu-list">
        <label class="item">Upload files<input type="file" multiple id="kup" class="hidden"></label>
        <a class="item" href="javascript:kitTemplate()">New from template</a>
        <label class="item">Import .zip<input type="file" accept=".zip" id="kzip" class="hidden"></label></div></details>
      <details class="menu fit"><summary class="btn">Folder &#9662;</summary><div class="menu-list">
        <a class="item" href="javascript:kitAddFolder()">Add folder${here ? ' inside this one' : ''}</a>
        ${here ? '<a class="item" href="javascript:kitRenameFolder()">Rename this folder</a><a class="item danger" href="javascript:kitDeleteFolder()">Delete this folder</a>' : ''}
        <a class="item" href="/export/kit.zip?folder=${encodeURIComponent(kitFolder)}">Export ${here ? 'folder' : 'kit'} as .zip</a></div></details>
    </div>
    <ol class="steps"><li class="done">Choose the kit</li><li class="${here ? 'done' : 'on'}">Choose a folder</li><li class="${here ? 'on' : ''}">Add or open documents</li></ol>
    ${root ? `<div class="kitpath"><a href="${kitHref}">${esc(root.label)}</a>${root.type ? ` <span class="pill">${esc(root.type)}</span>` : ''}${crumbs ? ' / ' + crumbs : ''}</div>` : ''}
    ${children.length ? `<div class="cards">${children.map(f => { const n = kitDocs.filter(d => under(d, f)).length; return `<a class="card" href="#/kit/${encodeURIComponent(f)}"><span class="name">${esc(f.split('/').pop())}</span><span class="muted">${n} document${n === 1 ? '' : 's'}</span></a>`; }).join('')}</div>` : ''}
    <div id="ktool"></div>
    <div class="panel row" id="kdrop"><label>Search ${here ? 'this folder' : 'this kit'}<input id="kq" placeholder="Title, category, tag…"></label>
      <label>Category for uploads<select id="kcat">${catOptions('', S.settings.document_categories || [])}</select></label>
      <div class="fit muted">Drop files here to upload into ${esc(here ? short(here) : (root ? root.label : 'the kit'))}.</div></div>
    <div id="klist"></div>`);
  const go = f => { location.hash = '#/kit/' + encodeURIComponent(f); };
  if ($('#kroot')) $('#kroot').onchange = e => go(e.target.value);
  $('#kfold').onchange = e => go(e.target.value);
  // Close an open menu when another is opened or the page is clicked elsewhere.
  document.querySelectorAll('.kitbar details.menu').forEach(m => m.addEventListener('toggle', () => { if (m.open) document.querySelectorAll('.kitbar details.menu').forEach(o => { if (o !== m) o.open = false; }); }));
  $('#main').addEventListener('click', e => { if (!e.target.closest('details.menu')) document.querySelectorAll('.kitbar details.menu').forEach(o => { o.open = false; }); });
  const draw = () => {
    const q = $('#kq').value.toLowerCase();
    const rows = docs.filter(d => !q || JSON.stringify([d.title, d.name, d.category, d.tags, d.description]).toLowerCase().includes(q));
    // Documents show as cards, like the folders: title, file, where it is, and its actions.
    $('#klist').innerHTML = rows.length ? `<div class="cards docs">${rows.map(d => `<div class="card doc-card">
        <a class="name" href="${d.abs ? 'obsidian://open?path=' + encodeURIComponent(d.abs) : vaultUrl(d.path)}"${d.abs ? '' : ' target="_blank"'}>${esc(d.title)}</a>
        <span class="muted small">${esc(d.name)}</span>
        ${here && d.folder === here ? '' : `<span class="muted small">${esc(root ? short(d.folder) || root.label : d.folder)}</span>`}
        <span class="meta">${[d.category, d.date, d.tags.join(', ')].filter(Boolean).map(esc).join(' · ')}${d.category || d.date || d.tags.length ? ' · ' : ''}${(d.size / 1024).toFixed(0)} KB</span>
        <span class="acts"><a class="btn small" href="${vaultUrl(d.path)}?download">Save a copy</a> <button class="small" onclick='kitEdit(${JSON.stringify(d).replace(/'/g, '&#39;')})'>Edit</button> <button class="small danger" onclick='kitDelete(${JSON.stringify(d.path).replace(/'/g, '&#39;')})'>Delete</button></span>
      </div>`).join('')}</div>`
      : `<div class="panel muted">No documents ${here ? 'in this folder' : 'in this kit'} yet. Use Add document to upload files, import a .zip, or create one from a template.</div>`;
  };
  $('#kq').addEventListener('input', draw); draw();
  // The kitchen's working screens live in its kit folders and keep posting to the books.
  const tool = kitchenTool(kitFolder);
  if (tool) { mainTarget = $('#ktool'); try { await tool(); } finally { mainTarget = null; } }
  const upload = async files => {
    for (const f of files) await act(async () => post('/api/kit/upload', { folder: kitFolder, filename: f.name, data: await fileB64(f), meta: { category: $('#kcat').value, date: S.today } }));
    toast(`Uploaded ${files.length} file${files.length === 1 ? '' : 's'}`); render();
  };
  $('#kup').onchange = e => upload([...e.target.files]);
  $('#kzip').onchange = async e => { const f = e.target.files[0]; if (!f) return; const r = await act(async () => post('/api/kit/import', { folder: kitFolder, data: await fileB64(f) })); toast(`Imported ${r.imported} files`); render(); };
  const drop = $('#main');
  drop.ondragover = e => { e.preventDefault(); }; drop.ondrop = e => { e.preventDefault(); if (e.dataTransfer.files.length) upload([...e.dataTransfer.files]); };
};
// Folders offered in the edit and template forms: the open kit's own folders only.
const kitChoices = () => { const r = kitRootOf(kitFolder); return (S.kitFolders || []).filter(f => !r || f === r || f.startsWith(r + '/')); };
async function kitAddFolder() { const name = prompt(`New folder name${kitFolder ? ` (inside ${kitFolder})` : ''}`); if (!name) return; await act(() => post('/api/kit/folders', { name, parent: kitFolder }), 'Folder added'); await refresh(); render(); }
async function kitRenameFolder() { const name = prompt('Rename folder to', kitFolder.split('/').pop()); if (!name) return; await act(() => post('/api/kit/folders/rename', { folder: kitFolder, name }), 'Renamed'); kitFolder = [...kitFolder.split('/').slice(0, -1), name].join('/'); await refresh(); location.hash = '#/kit/' + encodeURIComponent(kitFolder); render(); }
async function kitDeleteFolder() { if (!confirm(`Delete the empty folder "${kitFolder}"?`)) return; await act(() => post('/api/kit/folders/delete', { folder: kitFolder }), 'Folder deleted'); kitFolder = kitFolder.split('/').slice(0, -1).join('/'); await refresh(); location.hash = '#/kit/' + encodeURIComponent(kitFolder); }
async function kitDelete(path) { if (!confirm('Delete this document from the vault?')) return; await act(() => post('/api/kit/delete', { path }), 'Deleted'); render(); }
function kitEdit(d) {
  modal(`<h1>${esc(d.name)}</h1><form id="kf">${d.isNote ? '<p class="muted">This is a Markdown note. Edit its contents in Obsidian; here you can move it to another folder.</p>' : `
    <div class="row"><label>Title<input name="title" value="${esc(d.title)}"></label><label class="fit">Date<input type="date" name="date" value="${esc(d.date)}"></label></div>
    <div class="row"><label>Category<select name="category">${catOptions(d.category, S.settings.document_categories || [])}</select></label><label>Tags (comma separated)<input name="tags" value="${esc(d.tags.join(', '))}"></label></div>
    <label>Description<textarea name="description">${esc(d.description)}</textarea></label>`}
    <label>Folder<select name="folder">${kitChoices().map(f => `<option ${f === d.folder ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></label>
    <div class="actions"><button class="primary">Save</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#kf').onsubmit = async e => { e.preventDefault(); await act(() => post('/api/kit/meta', { path: d.path, ...form($('#kf')) }), 'Saved'); closeModal(); render(); };
}
function kitTemplate() {
  modal(`<h1>New document from template</h1><form id="tf"><div class="row">
    <label>Template<select name="template">${Object.entries(S.templates).map(([k, t]) => `<option value="${k}">${esc(t.title)}</option>`).join('')}</select></label>
    <label>Folder<select name="folder"><option value="">Template's usual folder</option>${kitChoices().map(f => `<option ${f === kitFolder ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></label>
    <label class="fit">Date<input type="date" name="date" value="${S.today}"></label></div>
    <label>Title (optional)<input name="title"></label>
    <p class="muted">The document is created as a Markdown note in your vault. Open it in Obsidian to fill it in.</p>
    <div class="actions"><button class="primary">Create</button><button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#tf').onsubmit = async e => { e.preventDefault(); const f = form($('#tf')); const r = await act(() => post('/api/kit/template', { folder: f.folder, template: f.template, fields: { date: f.date, title: f.title, subject: f.title } })); toast(`Created ${r.path}`); closeModal(); render(); };
}

// ---------- import & export ----------
const SAMPLES = {
  accounts: 'code,name,type,group,role,description,active\n5250,Hospitality,expense,Ministry,,Coffee and fellowship meals,true\n',
  funds: 'name,restriction,description,active\nYouth Camp Fund,restricted,Gifts for summer camp,true\n',
  contacts: 'name,kind,membership_status,household,email,phone,address,member_since,baptism_date,birthday,envelope,roles,programs,notes\nMary Johnson,member,Member,Johnson,mary@example.com,555-0100,1 Elm St,2015-05-01,2015-06-14,1970-03-02,101,Usher,Kitchen; Children\'s Ministry,\nCity Water Co,vendor,,,billing@citywater.example,,,,,,,,,\n',
  gifts: 'batch,date,deposit_account,donor,envelope,fund,program,amount,method,check_no,deductible,memo\nB1,2026-01-04,1000,Mary Johnson,101,General Fund,,100.00,Check,1234,true,\nB1,2026-01-04,1000,,,General Fund,,42.50,Cash,,true,Loose offering\n',
  officers: 'title,name,email,slack_member_id,body,entity,term_start,term_end,phone\nSecretary,Mary Johnson,records@example.org,U0123ABCD,Board of Directors,,2026-01-01,,\n',
  programs: 'name,kind,status,budget,start,end,description\nVacation Bible School,ministry,active,2500,2026-06-01,2026-08-31,Summer program\n',
  journal: 'entry,date,memo,reference,account,fund,category,line_memo,debit,credit\n1,2026-01-04,Sunday offering,,1000,General Fund,Worship,,1250.00,\n1,2026-01-04,Sunday offering,,4000,General Fund,Worship,,,1250.00\n',
};
views.data = async () => {
  main(`<h1>Import & Export</h1>
  <div class="grid">
    <div class="panel"><h2 style="margin-top:0">Export to spreadsheet (CSV)</h2>
      ${[['contacts', 'People'], ['gifts', 'Gifts'], ['programs', 'Ministries and projects'], ['officers', 'Officers'], ['inventory', 'Inventory'], ['entities', 'Sub-corporations'], ['accounts', 'Accounts'], ['funds', 'Funds'], ['journal', 'Journal'], ['reconcile', 'Bank Reconciliation'], ['receipts', 'Receipts'], ['invoices', 'Invoices'], ['bills', 'Bills'], ['events', 'Events'], ['event_registrations', 'Event sign-ups'], ['officer_tasks', 'Officer tasks']].map(([k, l]) => `<a class="btn" style="margin:0 6px 6px 0" href="/export/${k}.csv">${l}</a>`).join('')}
      <p class="muted">Reports have their own CSV, print and Save to Obsidian buttons.</p></div>
    <div class="panel"><h2 style="margin-top:0">Import from CSV</h2>
      <form id="imp"><div class="row"><label>What<select name="kind" id="ikind"><option value="accounts">Chart of accounts</option><option value="funds">Funds</option><option value="contacts">People (members, donors, vendors)</option><option value="officers">Officers and directors (or Slack's member list)</option><option value="gifts">Gifts (from another church system)</option><option value="programs">Ministries and projects</option><option value="journal">Journal entries</option></select></label>
      <label>File<input type="file" accept=".csv,text/csv" name="file" required></label></div>
      <div class="actions"><button class="primary">Import</button><button type="button" onclick="sampleCSV()">Save sample file</button></div></form>
      <div id="impout"></div></div>
    <div class="panel"><h2 style="margin-top:0">Full backup</h2>
      <p class="muted">Everything in the app folder of your vault (books, kit, logos, settings) as one .zip.</p>
      <a class="btn primary" href="/export/backup.zip">Save backup</a>
      <h2>Restore</h2><p class="muted">Files in the backup replace files with the same name. A safety copy of the current data is saved to the Backups folder first.</p>
      <label class="btn">Restore from backup .zip<input type="file" accept=".zip" id="restore" class="hidden"></label></div>
  </div>`);
  $('#imp').onsubmit = async e => {
    e.preventDefault();
    const kind = $('#ikind').value, file = $('#imp [name=file]').files[0];
    const r = await act(async () => post(`/api/import/${kind}`, { text: await fileText(file) }));
    $('#impout').innerHTML = `<p class="${r.errors.length ? 'warn' : 'good'}">Imported ${r.imported}. ${r.errors.length ? r.errors.length + ' problem(s):' : ''}</p>${r.errors.length ? `<ul>${r.errors.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`;
    await refresh();
  };
  $('#restore').onchange = async e => {
    const f = e.target.files[0]; if (!f || !confirm('Restore this backup over your current data?')) return;
    const r = await act(async () => post('/api/restore', { data: await fileB64(f) }));
    toast(`Restored ${r.restored} files`); await refresh(); render();
  };
};
function sampleCSV() {
  const k = $('#ikind').value;
  exportData(`sample-${k}.csv`, SAMPLES[k], `the sample ${k} file`);
}

// ---------- settings ----------
views.settings = async () => {
  await refresh(); // numbering counters change as records are added, so never show stale ones
  const s = S.settings;
  const f = (k, label, type = 'text') => `<label>${label}<input type="${type}" name="${k}" value="${esc(s[k])}" ${type === 'number' ? 'step="any"' : ''}></label>`;
  main(`<h1>Settings</h1>
  <form id="sf">
  <div class="panel"><h2 style="margin-top:0">Organization</h2>
    <div class="row">${f('name', 'Display name')}${f('legal_name', 'Legal name (on invoices and reports)')}${f('ein', 'EIN')}
      <label>Kind of organization<select name="org_type">${[['church', 'Church or ministry'], ['nonprofit', 'Nonprofit'], ['business', 'Business (LLC, corporation or sole proprietor)']].map(([v, l]) => `<option value="${v}" ${(s.org_type || 'church') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <div class="row">${f('address', 'Street address')}${f('city_state_zip', 'City, state, ZIP')}<label>Date incorporated<input type="date" name="incorporated" value="${esc(s.incorporated || '')}"></label></div>
    <div class="row">${f('phone', 'Phone')}${f('email', 'Email')}${f('website', 'Website')}</div></div>
  <div class="panel"><h2 style="margin-top:0">Logos and color</h2>
    <div class="logos">${S.logos.map(l => `<div class="logo ${l === s.logo ? 'on' : ''}"><img src="${vaultUrl('Assets/Logos/' + l)}" alt=""><div style="font-size:11px;word-break:break-all">${esc(l)}</div>
      <div class="actions" style="justify-content:center">${l === s.logo ? '<span class="pill paid">Primary</span>' : `<button type="button" class="small" onclick='setLogo(${JSON.stringify(l)})'>Use</button>`}<button type="button" class="small danger" onclick='delLogo(${JSON.stringify(l)})'>✕</button></div></div>`).join('')}
      <label class="logo btn" style="display:flex;align-items:center;justify-content:center;min-height:110px">Upload logo<input type="file" accept="image/*" id="logoup" class="hidden"></label></div>
    <div class="row" style="margin-top:12px"><label class="fit">Accent color<input type="color" name="accent_color" value="${esc(s.accent_color && s.accent_color.toLowerCase() !== '#3b5bdb' ? s.accent_color : '#a8854a')}" style="width:80px;height:36px"></label></div></div>
  <div class="panel"><h2 style="margin-top:0">Invoices, bills and numbering</h2>
    <div class="row">${f('invoice_prefix', 'Invoice prefix')}${f('next_invoice_number', 'Next invoice number', 'number')}${f('bill_prefix', 'Bill prefix')}${f('next_bill_number', 'Next bill number', 'number')}</div>
    <div class="row">${f('journal_prefix', 'Journal prefix')}${f('next_journal_number', 'Next journal number', 'number')}${f('default_terms_days', 'Payment terms (days)', 'number')}${f('currency_symbol', 'Currency symbol')}</div>
    <div class="row"><label>Fiscal year starts (MM-DD)<input name="fiscal_year_start" value="${esc(s.fiscal_year_start || '01-01')}" pattern="\\d{2}-\\d{2}"></label>
      <label style="display:flex;gap:8px;align-items:center;margin-top:18px"><input type="checkbox" name="require_fund_balance" ${s.require_fund_balance ? 'checked' : ''} style="width:auto"> Require every fund to balance within each journal entry</label></div>
    <div class="row">${f('batch_prefix', 'Giving batch prefix')}${f('next_batch_number', 'Next giving batch number', 'number')}</div>
    <label>Giving statement wording<textarea name="statement_text">${esc(s.statement_text)}</textarea></label>
    <label>Payment instructions (on invoices)<textarea name="payment_instructions">${esc(s.payment_instructions)}</textarea></label>
    <label>Invoice footer<input name="invoice_footer" value="${esc(s.invoice_footer)}"></label></div>
  <div class="panel"><h2 style="margin-top:0">Members, kitchen and compliance</h2>
    <div class="row">${f('member_prefix', 'Member ID prefix')}${f('next_member_number', 'Next Member ID number', 'number')}${f('compliance_email', 'Send compliance reminders to (email)', 'email')}</div>
    <div class="row"><label>Waste log: expense account<select name="waste_expense_account">${accountOptions(s.waste_expense_account || '5530', ['expense'])}</select></label>
      <label>Waste log: account credited<select name="waste_credit_account">${accountOptions(s.waste_credit_account || '5500', ['expense', 'asset'])}</select></label></div>
    <p class="muted">Each waste entry moves its value out of the credited account (kitchen food costs, or Inventory if you carry food on the balance sheet) into the waste expense account.</p></div>
  <div class="panel"><h2 style="margin-top:0">Payroll rates</h2>
    <div class="row">${f('payroll_ss_rate', 'Social Security rate %', 'number')}${f('payroll_ss_wage_base', 'Social Security wage base', 'number')}${f('payroll_medicare_rate', 'Medicare rate %', 'number')}${f('payroll_addl_medicare_threshold', 'Additional Medicare threshold', 'number')}</div>
    <div class="row">${f('payroll_futa_rate', 'FUTA rate % (churches are usually exempt: 0)', 'number')}${f('payroll_suta_rate', 'State unemployment rate %', 'number')}${f('form1099_threshold', '1099-NEC threshold for years after 2027 (2025 and before $600, 2026 $2,000, 2027 $2,100 are built in)', 'number')}</div>
    <div class="row">${(s.payroll_futa_wage_base = s.payroll_futa_wage_base || 7000, f('payroll_futa_wage_base', 'FUTA wage base', 'number'))}${f('payroll_suta_wage_base', 'State unemployment wage base (0 = none)', 'number')}</div>
    <p class="muted">Check these each January against the IRS and your state. Federal and state income tax withholding is entered per employee from their W-4.</p></div>
  <div class="panel"><h2 style="margin-top:0">Case management</h2>
    <div class="row">${f('matter_prefix', 'Matter prefix')}${f('next_matter_number', 'Next matter number', 'number')}${f('time_prefix', 'Time entry prefix')}${f('next_time_number', 'Next time entry number', 'number')}</div>
    <div class="row">${f('trust_prefix', 'Trust transaction prefix')}${f('next_trust_number', 'Next trust number', 'number')}${f('event_prefix', 'Calendar prefix')}${f('next_event_number', 'Next calendar number', 'number')}</div>
    <div class="row"><label>Default hourly rate<input type="number" step="0.01" min="0" name="default_hourly_rate" value="${esc(s.default_hourly_rate)}"></label><label>Fees post to<select name="fee_account"><option value="">Choose…</option>${accountOptions(s.fee_account, ['revenue'])}</select></label>
      <label>Reimbursed expenses post to<select name="expense_account"><option value="">Choose…</option>${accountOptions(s.expense_account, ['revenue'])}</select></label></div>
    <div class="row"><label>Trust bank account<select name="trust_bank_account"><option value="">Choose…</option>${accountOptions(s.trust_bank_account, ['asset'])}</select></label>
      <label>Trust liability account<select name="trust_liability_account"><option value="">Choose…</option>${accountOptions(s.trust_liability_account, ['liability'])}</select></label></div>
    <div class="row"><label>Citator records folder (path from the vault folder; blank uses the app folder)<input name="citator_folder" value="${esc(s.citator_folder)}" placeholder="e.g. 007. LIBRARY/71. BOOKS/7130. LAW LIBRARY/7139. SECONDARY AUTHORITIES/7139.8 CITATOR RECORDS"></label>
      ${f('citator_fetch_limit', 'Citing opinions read per check (1 to 50)', 'number')}</div>
    <div class="row" style="margin-top:6px">${[['matter_kinds', 'Matter kinds'], ['party_roles', 'Party roles'], ['event_kinds', 'Calendar kinds'], ['positive_law_titles', 'Positive law titles of the U.S. Code']].map(([k, l]) => `<div><strong>${l}</strong><div class="chips" id="chips-${k}"></div><div class="row"><input id="new-${k}" placeholder="Add"><button type="button" class="fit" onclick="addChip('${k}','new-${k}')">Add</button></div></div>`).join('')}</div></div>
  <div class="panel"><h2 style="margin-top:0">Categories</h2>
    <p class="muted">Transaction categories tag journal, invoice and bill lines (for ministries or departments). Document categories tag corporate kit files.</p>
    <div class="row"><div><strong>Transaction categories</strong><div class="chips" id="cats"></div><div class="row"><input id="newcat" placeholder="Add a category"><button type="button" class="fit" onclick="addChip('categories','newcat')">Add</button></div></div>
    <div><strong>Document categories</strong><div class="chips" id="dcats"></div><div class="row"><input id="newdcat" placeholder="Add a category"><button type="button" class="fit" onclick="addChip('document_categories','newdcat')">Add</button></div></div></div>
    <div class="row" style="margin-top:14px">${[['membership_statuses', 'Membership statuses'], ['officer_bodies', 'Boards and bodies'], ['inventory_locations', 'Inventory locations']].map(([k, l]) => `<div><strong>${l}</strong><div class="chips" id="chips-${k}"></div><div class="row"><input id="new-${k}" placeholder="Add"><button type="button" class="fit" onclick="addChip('${k}','new-${k}')">Add</button></div></div>`).join('')}</div></div>
  <div class="actions"><button class="primary">Save settings</button></div></form>
  <form id="clf" class="panel" style="margin-top:16px"><h2 style="margin-top:0">CourtListener token (for the citator)</h2>
    <p class="muted">${S.courtlistener ? '<span class="good">A token is saved.</span> ' : ''}Create a free account at courtlistener.com and copy the API token from your profile. It is kept in config.json next to the app, outside the vault, and is never shown again here.</p>
    <div class="row"><label>API token<input name="token" type="password" autocomplete="off" placeholder="${S.courtlistener ? 'Saved; enter a new one to replace it' : 'Paste the token'}"></label><div class="fit"><button class="primary">Save token</button></div>${S.courtlistener ? '<div class="fit"><button type="button" class="danger" id="cldel">Remove</button></div>' : ''}</div></form>
  <form id="vf" class="panel" style="margin-top:16px"><h2 style="margin-top:0">Obsidian vault</h2>
    <p class="muted">Point the app at your vault. <strong>DRMA folder</strong> keeps everything in one folder inside the vault. <strong>Numbered sections</strong> saves into a vault already organized as 003. ENTITIES, 004. CHURCH RECORDS, 005. PEOPLE and 006. OPERATIONS: each entity's books go in its own corporate kit, people in 005, invoices and projects in 006. Your own notes and folders are never moved or written over. A vault with those sections uses them automatically.</p>
    <div class="row"><label>Vault folder (full path)<input name="vault" value="${esc(S.config.vault)}"></label><div class="fit"><button type="button" id="vbrowse">Browse…</button></div><label>Layout<select name="layout"><option value="">Automatic</option><option value="drma" ${S.config.layout === 'drma' ? 'selected' : ''}>DRMA folder</option><option value="numbered" ${S.config.layout === 'numbered' ? 'selected' : ''}>Numbered sections</option></select></label><label>App folder inside the vault (DRMA folder layout)<input name="appFolder" value="${esc(S.config.layout === 'numbered' ? 'DRMA' : S.config.appFolder)}"></label><div class="fit"><button class="primary" id="vuse">Use this vault</button></div></div>
    <div id="vprev"></div>
    ${S.config.layout === 'numbered' ? `<p class="muted">Settings, the compliance calendar, logos and backups are in ${esc(S.config.appFolder)}.</p>` : ''}</form>
  <div id="placesp" class="panel" style="margin-top:16px"></div>`);
  drawPlaces();
  drawChips();
  $('#sf').onsubmit = async e => {
    e.preventDefault();
    const v = form($('#sf'));
    S = await act(() => post('/api/settings', { ...v, require_fund_balance: !!v.require_fund_balance, ...Object.fromEntries(CHIP_KEYS.map(k => [k, S.settings[k] || []])) }), 'Settings saved'); if (S.notice) toast(S.notice);
    render();
  };
  $('#logoup').onchange = async e => { const file = e.target.files[0]; if (!file) return; S = await act(async () => post('/api/logos', { filename: file.name, data: await fileB64(file) }), 'Logo uploaded'); keepForm(render); };
  // The vault is switched only after its contents are shown: a second click on the button confirms.
  let checked = '';
  const vkey = () => JSON.stringify(form($('#vf')));
  const preview = async () => {
    const v = form($('#vf'));
    const r = await act(() => get('/api/config/preview?' + new URLSearchParams({ path: v.vault, appFolder: v.appFolder || '', layout: v.layout || '' })));
    const when = r.latest ? new Date(r.latest).toLocaleString() : '';
    $('#vprev').innerHTML = !r.exists ? `<div class="panel warn">${esc(r.path)} does not exist.</div>`
      : `<div class="panel ${r.has_books ? '' : 'warn'}"><strong>${esc(r.path)}</strong>${r.current ? ' (the vault in use now)' : ''}<br>
        ${r.obsidian ? 'Obsidian vault' : 'Not opened as a vault in Obsidian yet'} · ${r.layout === 'numbered' ? 'Numbered sections' : 'DRMA folder'}<br>
        ${r.has_books ? `DRMA records in ${esc(r.records_folder)}${r.name ? ': ' + esc(r.name) : ''} · ${r.files} files · last changed ${esc(when)}`
          : `No DRMA records in ${esc(r.records_folder)}. <label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" name="start_new" style="width:auto"> Start new books in this folder</label>`}</div>`;
    checked = r.exists ? vkey() : '';
    $('#vuse').textContent = checked && !r.current ? 'Switch to this vault' : 'Use this vault';
  };
  $('#vbrowse').onclick = () => vaultBrowse(form($('#vf')).vault, async p => { $('#vf').vault.value = p; await preview(); });
  $('#vf').vault.addEventListener('change', () => { checked = ''; $('#vprev').innerHTML = ''; $('#vuse').textContent = 'Use this vault'; });
  $('#vf').onsubmit = async e => {
    e.preventDefault();
    const v = form($('#vf'));
    if (checked !== JSON.stringify({ ...v, start_new: undefined }) && checked !== vkey()) return preview();
    S = await act(() => post('/api/config', { ...v, start_new: !!v.start_new }), 'Vault connected'); render();
  };
  $('#clf').onsubmit = async e => { e.preventDefault(); const t = form($('#clf')).token.trim(); if (!t) return toast('Paste the token first.', true); S = await act(() => post('/api/config/courtlistener', { token: t }), 'Token saved'); keepForm(render); };
  if ($('#cldel')) $('#cldel').onclick = async () => { if (confirm('Remove the CourtListener token?')) { S = await act(() => post('/api/config/courtlistener', { token: '' }), 'Token removed'); keepForm(render); } };
};
// Where DRMA keeps things, each with a folder chooser.
async function drawPlaces() {
  const r = await get('/api/config/places');
  const row = (label, p, btn, extra = '') => `<tr><td><strong>${label}</strong></td><td style="word-break:break-all">${esc(p)}${extra}</td><td class="n">${btn}</td></tr>`;
  $('#placesp').innerHTML = `<h2 style="margin-top:0">Where DRMA keeps things</h2><table>
    ${row('The app', r.program, '', '<br><small class="muted">To move it: close DRMA, move this folder, and start DRMA from the new place.</small>')}
    ${row('Vault', r.vault, '<button type="button" onclick="document.querySelector(\'#vbrowse\').click()">Browse…</button>')}
    ${row('Daily backups', r.backups, '<button type="button" id="pbk">Browse…</button>', ` <small class="muted">(${r.backups_count} backup${r.backups_count === 1 ? '' : 's'})</small>`)}
    ${row('Sign-in and saved passwords', r.secrets, r.secrets_fixed ? '' : '<button type="button" id="psec">Browse…</button>')}</table>`;
  $('#pbk').onclick = () => vaultBrowse(r.backups, async p => {
    const x = await act(() => post('/api/config/backups', { folder: p }));
    toast(`Backups now go to ${x.backups}${x.copied ? `. ${x.copied} existing backup${x.copied === 1 ? ' was' : 's were'} copied there` : ''}.`); drawPlaces();
  }, 'Choose the backups folder');
  if ($('#psec')) $('#psec').onclick = () => vaultBrowse(r.secrets, async p => {
    const c = await act(() => get('/api/config/place-check?path=' + encodeURIComponent(p)));
    const risk = c.in_vault ? 'inside your vault' : c.synced ? `in ${c.synced}, which uploads its files` : c.in_program ? 'inside the app folder' : '';
    if (risk && !confirm(`This folder is ${risk}. Your passwords would be kept there. Use it anyway?`)) return;
    await act(() => post('/api/config/secrets', { folder: p, accept_risk: !!risk }), 'Sign-in folder changed'); drawPlaces();
  }, 'Choose the sign-in folder');
}
// A folder browser for this computer's drives, used to choose the vault and the other folders.
async function vaultBrowse(start, pick, title = 'Choose the vault folder') {
  const show = async at => {
    const r = await act(() => get('/api/config/browse?path=' + encodeURIComponent(at || '')));
    modal(`<h2 style="margin-top:0">${esc(title)}</h2>
      <p><strong>${esc(r.path || 'This computer')}</strong>${r.obsidian ? ' · Obsidian vault' : ''}</p>
      <div class="actions">${r.parent !== null ? `<button type="button" id="vbup">↑ Up</button>` : ''}${r.path ? '<button type="button" class="primary" id="vbpick">Choose this folder</button>' : ''}<button type="button" onclick="closeModal()">Cancel</button></div>
      <table>${r.folders.map((f, i) => `<tr class="click" data-i="${i}"><td>📁 ${esc(f.name)}</td></tr>`).join('') || '<tr><td class="muted">No folders inside.</td></tr>'}</table>`);
    document.querySelectorAll('#modal-body tr[data-i]').forEach(tr => { tr.onclick = () => show(r.folders[tr.dataset.i].path); });
    if ($('#vbup')) $('#vbup').onclick = () => show(r.parent);
    if ($('#vbpick')) $('#vbpick').onclick = () => { closeModal(); pick(r.path); };
  };
  try { await show(start); } catch { await show(''); }
}
const CHIP_KEYS = ['categories', 'document_categories', 'membership_statuses', 'officer_bodies', 'inventory_locations', 'matter_kinds', 'party_roles', 'event_kinds', 'positive_law_titles'];
function drawChips() {
  for (const [key, el] of [['categories', '#cats'], ['document_categories', '#dcats'], ...CHIP_KEYS.slice(2).map(k => [k, '#chips-' + k])])
    $(el).innerHTML = (S.settings[key] || []).map((c, i) => `<span>${esc(c)}<button type="button" onclick="S.settings['${key}'].splice(${i},1); drawChips()">✕</button></span>`).join('');
}
function addChip(key, input) {
  const v = $('#' + input).value.trim(); if (!v) return;
  S.settings[key] = [...(S.settings[key] || []).filter(x => x !== v), v]; $('#' + input).value = ''; drawChips();
}
async function setLogo(name) { S = await act(() => post('/api/settings', { logo: name }), 'Logo updated'); keepForm(render); }
async function delLogo(name) { if (!confirm(`Delete ${name}?`)) return; S = await act(() => api('DELETE', `/api/logos/${encodeURIComponent(name)}`), 'Logo deleted'); keepForm(render); }
// Re-render the settings page without losing fields the user has typed but not saved yet.
async function keepForm(redraw) {
  const vals = $$('#sf input[name], #sf textarea[name], #sf select[name]').map(i => [i.name, i.type === 'checkbox' ? i.checked : i.value]);
  await redraw();
  for (const [n, v] of vals) { const i = $(`#sf [name="${n}"]`); if (i) i.type === 'checkbox' ? i.checked = v : i.value = v; }
}



// ---------- a member's own page ----------
// Their name and their giving statement for the year, from the account the owner linked to their record in People.
views.me = async () => {
  const year = Number(new URLSearchParams(location.hash.split('?')[1] || '').get('year')) || new Date().getFullYear();
  const d = await get('/api/me?year=' + year), st = d.statement;
  const gifts = st && (st.gifts || st.lines || []);
  main(`<h1>My Page</h1>
    <div class="panel"><strong>${esc(d.person ? d.person.name : d.name || d.email)}</strong> · ${esc(d.role_label)} · ${esc((d.may.find(m => m.id === d.ws) || {}).name || '')}<br>
      <small class="muted">${esc(d.email)}</small></div>
    <h2>My giving in ${year} <small><a href="#/me?year=${year - 1}">${year - 1}</a>${year < new Date().getFullYear() ? ` · <a href="#/me?year=${year + 1}">${year + 1}</a>` : ''}</small></h2>
    ${!d.person ? '<p class="muted">Your account is not linked to your record in People yet. Ask the owner to link it.</p>'
      : gifts && gifts.length ? `<table><tr><th>Date</th><th>Fund</th><th class="num">Amount</th></tr>${gifts.map(g => `<tr><td>${esc(g.date || '')}</td><td>${esc(g.fund_name || g.fund || '')}</td><td class="num">${money(g.amount)}</td></tr>`).join('')}
        <tr><th colspan="2">Total</th><th class="num">${money(st.total != null ? st.total : gifts.reduce((t, g) => t + Number(g.amount || 0), 0))}</th></tr></table>`
      : '<p class="muted">No gifts recorded for this year.</p>'}
    <h2>Reading</h2><p><a href="#/lexicon">Lexicon</a> · <a href="#/guides">Guides</a></p>
    <h2>Password</h2><form id="mypw" class="panel"><div class="row"><label>Current password<input type="password" name="current" required></label>
      <label>New password<input type="password" name="password" required minlength="10"></label></div><button>Change password</button></form>`);
  $('#mypw').addEventListener('submit', async e => { e.preventDefault(); try { await api('POST', '/api/auth/password', form(e.target)); toast('Password changed.'); e.target.reset(); } catch (err) { toast(err.message, true); } });
};

// ---------- sign-in accounts (owner only) ----------
// Trustees and elders see every record of the corporations ticked for them; officers, the one they open; members, their own page,
// the Lexicon and the Guides. Passwords are kept hashed in the secrets file, never in the vault.
const ROLE_HELP = { trustee: 'Every record of the corporations ticked', elder: 'Every record of the corporations ticked', officer: 'The records of the one corporation they open', member: 'Their own page, the Lexicon and the Guides' };
views.useraccounts = async (id) => {
  const d = await get('/api/users'), people = (S.contacts || []).filter(c => c.kind !== 'vendor');
  const name = x => (d.corporations.find(c => c.id === x) || {}).name || x;
  const a = id === 'new' ? { role: 'member', entities: ['main'], active: true } : d.accounts.find(x => x.id === id);
  if (a) {
    main(`<h1>${id === 'new' ? 'New account' : esc(a.email)}</h1><p><a href="#/useraccounts">← Sign-in Accounts</a></p>
      <form id="accf" class="panel">
        <div class="row"><label>Email<input name="email" type="email" required value="${esc(a.email || '')}"></label><label>Name<input name="name" value="${esc(a.name || '')}"></label></div>
        <div class="row"><label>Role<select name="role">${d.roles.map(r => `<option value="${r}" ${a.role === r ? 'selected' : ''}>${r[0].toUpperCase() + r.slice(1)}: ${esc(ROLE_HELP[r])}</option>`).join('')}</select></label>
          <label>Person in People (for a member's giving)<select name="person"><option value="">None</option>${people.map(p => `<option value="${esc(p.id)}" ${a.person === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label></div>
        <fieldset><legend>Corporations this account may open</legend>${d.corporations.map(c => `<label class="inline"><input type="checkbox" name="entities" value="${esc(c.id)}" ${(a.entities || []).includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('<br>')}</fieldset>
        <div class="row"><label>${id === 'new' ? 'Starting password' : 'New password (leave empty to keep)'}<input name="password" type="password" minlength="10" ${id === 'new' ? 'required' : ''}></label>
          <label class="inline"><input type="checkbox" name="active" ${a.active !== false ? 'checked' : ''}> Can sign in</label></div>
        <button>Save</button> ${id !== 'new' ? '<button type="button" class="danger" id="accdel">Remove account</button>' : ''}
      </form><p class="muted">Tell the person their starting password yourself; DRMA sends no email. Saving changes signs that person out.</p>`);
    $('#accf').addEventListener('submit', async e => {
      e.preventDefault(); const f = e.target, v = form(f);
      v.entities = [...f.querySelectorAll('[name=entities]:checked')].map(x => x.value); v.active = f.active.checked; if (id !== 'new') v.id = id;
      try { await api('POST', '/api/users', v); toast('Account saved.'); location.hash = '#/useraccounts'; } catch (err) { toast(err.message, true); }
    });
    $('#accdel')?.addEventListener('click', async () => { if (!confirm(`Remove the account ${a.email}? They will no longer be able to sign in.`)) return; try { await api('POST', `/api/users/${encodeURIComponent(id)}/delete`, {}); location.hash = '#/useraccounts'; } catch (err) { toast(err.message, true); } });
    return;
  }
  main(`<h1>Sign-in Accounts<span class="grow"></span><a class="button" href="#/useraccounts/new">Add account</a></h1>
    <p class="muted">You, the owner, are the only one who sees everything. Each other account signs in with its email and password and opens only the corporations given to it.</p>
    <form id="ownf" class="panel"><label>Your sign-in email (owner)<input name="email" type="email" required value="${esc(d.owner_email)}"></label><button>Save</button></form>
    <table><tr><th>Email</th><th>Name</th><th>Role</th><th>Corporations</th><th>Can sign in</th></tr>
    ${d.accounts.map(x => `<tr class="click" onclick="location.hash='#/useraccounts/${esc(x.id)}'"><td>${esc(x.email)}</td><td>${esc(x.name)}</td><td>${esc(x.role[0].toUpperCase() + x.role.slice(1))}</td><td>${x.entities.map(e => esc(name(e))).join(', ')}</td><td>${x.active !== false ? 'Yes' : 'No'}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No accounts yet.</td></tr>'}</table>`);
  $('#ownf').addEventListener('submit', async e => { e.preventDefault(); try { await api('POST', '/api/users/owner-email', form(e.target)); toast('Saved. Sign in with this email from now on.'); } catch (err) { toast(err.message, true); } });
};
