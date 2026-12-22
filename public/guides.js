// Instruction guides: one guide per area, each made of numbered business activities.
// The guides are Markdown files in public/guides; each screen links to its own guide.
// Shares helpers and state (S) with app.js.

const GUIDES = [
  ['1', 'Governance'], ['2', 'Communications'], ['3', 'Officers'], ['4', 'Registers'], ['5', 'Marks'],
  ['6', 'Accounts and Records'], ['7', 'Publications'], ['8', 'Forms'], ['9', 'Lexicon'], ['10', 'AI Council'], ['11', 'Planning and Operations'], ['12', 'Tokens'],
];
// The guide each screen opens, and the activity it opens at.
const GUIDE_FOR = {
  dashboard: ['11', '11.18'], settings: ['1', '1.2'], entities: ['1', '1.10'], entity: ['1', '1.32'], enterprise: ['1', '1.16'], kit: ['1', '1.20'],
  compliance: ['1', '1.28'], marks: ['5', '5.1'], messages: ['2', '2.6'], events: ['2', '2.10'], astrology: ['2', '2.26'], event: ['2', '2.11'], calendar: ['2', '2.19'], officers: ['3', '3.1'], officer: ['3', '3.12'], tokens: ['12', '12.1'], shares: ['4', '4.37'], assets: ['4', '4.39'], membership: ['4', '4.40'], orgchart: ['3', '3.16'], correspondence: ['2', '2.24'], vault: ['6', '6.69'], useraccounts: ['6', '6.71'], me: ['6', '6.73'],
  tasks: ['3', '3.7'], people: ['4', '4.1'], person: ['4', '4.36'], contacts: ['4', '4.1'], data: ['6', '6.60'], inventory: ['4', '4.9'],
  item: ['4', '4.9'], waste: ['4', '4.16'], volunteers: ['4', '4.18'], care: ['4', '4.24'], matters: ['4', '4.29'], matter: ['4', '4.29'],
  audit: ['4', '4.35'], accounts: ['6', '6.1'], funds: ['6', '6.12'], journal: ['6', '6.7'], bills: ['6', '6.14'], bill: ['6', '6.14'],
  invoices: ['6', '6.19'], invoice: ['6', '6.19'], payroll: ['6', '6.24'], payrun: ['6', '6.26'], budgets: ['6', '6.29'], reconcile: ['6', '6.33'],
  giving: ['6', '6.41'], statements: ['6', '6.45'], receipts: ['6', '6.46'], programs: ['6', '6.48'], program: ['6', '6.49'], time: ['6', '6.51'],
  trust: ['6', '6.55'], reports: ['7', '7.1'], tax: ['8', '8.1'], refunds: ['8', '8.7'], citator: ['9', '9.2'], lexicon: ['9', '9.6'],
  projectboard: ['11', '11.1'], strategy: ['11', '11.6'], sops: ['11', '11.11'], purchasing: ['11', '11.14'],
  council: ['10', '10.1'], agent: ['10', '10.3'], meetings: ['10', '10.16'], meeting: ['10', '10.17'], aitasks: ['10', '10.18'], duties: ['10', '10.21'],
};
const guideTitle = n => { const g = GUIDES.find(x => x[0] === n); return g ? `${g[0]}. ${g[1]}` : ''; };
const activityId = num => 'activity-' + String(num).replace(/\./g, '-');

// The guides' Markdown: headings, numbered and bulleted lists (one level of nesting), bold, tables and [[links]].
function guideHtml(md) {
  const inline = s => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]/g, (m, target, label) => wikiLink(target, label))
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    // Bare links written in angle brackets, as Markdown autolinks: <https://example.org>.
    .replace(/&lt;(https?:\/\/[^\s]+?)&gt;/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
    .replace(/\[\^(\w+)\]/g, (m, k) => footRef(k));
  const out = [], notes = []; let list = null, sub = null, table = null, para = [];
  const flushPara = () => { if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`); para = []; };
  const closeSub = () => { if (sub) { list.items[list.items.length - 1] += `<ul>${sub.map(i => `<li>${i}</li>`).join('')}</ul>`; sub = null; } };
  const closeList = () => { closeSub(); if (list) out.push(`<${list.tag}>${list.items.map(i => `<li>${i}</li>`).join('')}</${list.tag}>`); list = null; };
  const closeTable = () => { if (table) out.push(`<table class="keep-table"><tr>${table[0].map(c => `<th>${inline(c)}</th>`).join('')}</tr>${table.slice(1).map(r => `<tr>${r.map(c => `<td>${/^\d+\.\d+$/.test(c) ? `<a href="#/guides/${c.split('.')[0]}?activity=${c}">${c}</a>` : inline(c)}</td>`).join('')}</tr>`).join('')}</table>`); table = null; };
  const closeAll = () => { flushPara(); closeList(); closeTable(); };
  md = md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
  for (const raw of md.split(/\r?\n/)) {
    let line = raw.replace(/\s+$/, '');
    if (/^>\s?/.test(line)) { line = line.replace(/^>\s?/, '').replace(/^\[!(\w+)\][+-]?\s*/, ''); if (!line.trim()) { flushPara(); continue; } closeList(); closeTable(); out.push(`<blockquote>${inline(line)}</blockquote>`); continue; }
    let m;
    if (!line.trim()) { flushPara(); continue; }
    if ((m = line.match(/^\[\^(\w+)\]:\s+(.+)$/))) { closeAll(); notes.push(`<p class="footnote" id="fn-${esc(m[1])}"><sup>${esc(m[1])}</sup> ${inline(m[2])}</p>`); continue; }
    if ((m = line.match(/^(#{1,6}) (.+)$/))) {
      closeAll();
      const a = m[2].match(/^Activity (\d+\.\d+) /);
      const h = Math.min(m[1].length + 1, 6);
      out.push(`<h${h}${a ? ` id="${activityId(a[1])}"` : ''}>${inline(m[2])}</h${h}>`);
    } else if (line.startsWith('|')) {
      flushPara(); closeList();
      const cells = line.split('|').slice(1, -1).map(c => c.trim());
      if (cells.every(c => /^-+$/.test(c))) continue;
      (table ||= []).push(cells);
    } else if ((m = line.match(/^\s{2,}[-*] (.+)$/)) && list) {
      (sub ||= []).push(inline(m[1]));
    } else if ((m = line.match(/^(\d+)\. (.+)$/)) || (m = line.match(/^[-*] ()(.+)$/))) {
      flushPara(); closeTable(); closeSub();
      const tag = m[1] ? 'ol' : 'ul';
      if (list && list.tag !== tag) closeList();
      (list ||= { tag, items: [] }).items.push(inline(m[2]));
    } else { closeList(); closeTable(); para.push(line.trim()); }
  }
  closeAll();
  if (notes.length) out.push(`<div class="footnotes">${notes.join('')}</div>`);
  return out.join('');
}
// A footnote mark that scrolls to its note (the page's own # links are the app's routes).
const footRef = k => `<sup class="fnref"><a href="javascript:void(0)" onclick="document.getElementById('fn-${k}').scrollIntoView()">${k}</a></sup>`;

const guideCache = {};
// Line endings are made plain first: a guide saved on Windows (CRLF) would otherwise show its title twice.
const guideText = async n => guideCache[n] ??= await fetch(`/guides/${n}.md`).then(r => { if (!r.ok) throw new Error('Guide not found.'); return r.text(); }).then(t => t.replace(/\r\n?/g, '\n'));

views.guides = async (n) => {
  const tabs = `<div class="tabs no-print">${[['', 'All guides'], ...GUIDES.map(g => [g[0], `${g[0]}. ${g[1]}`])].map(([k, l]) => `<a href="#/guides${k ? '/' + k : ''}" class="${(n || '') === k ? 'on' : ''}">${esc(l)}</a>`).join('')}</div>`;
  const md = await guideText(n || 'index');
  try { await loadLexicon(); } catch {}
  const top = md.match(/^# .*?((?:\[\^\w+\])*)\r?\n/);
  const body = md.replace(/^# .*\n/, '');
  main(`<h1>${esc(n ? guideTitle(n) : 'Guides')}${top ? top[1].replace(/\[\^(\w+)\]/g, (m, k) => footRef(k)) : ''}<span class="grow"></span><button onclick="window.print()">Print</button></h1>
    ${tabs}<div class="panel guide">${guideHtml(body)}</div>`);
  const want = (location.hash.split('?')[1] || '').match(/activity=([\d.]+)/);
  if (want) { const el = document.getElementById(activityId(want[1])); if (el) el.scrollIntoView(); }
};

// Each screen with a guide gets a Guide button beside its title.
function addGuideButton(view) {
  const g = GUIDE_FOR[view];
  // Profile pages keep it with their action buttons; other screens put it at the end of the title.
  const h1 = document.querySelector('#main .pactions') || document.querySelector('#main h1');
  if (!g || !h1 || h1.querySelector('.guide-link')) return;
  h1.insertAdjacentHTML('beforeend', `<a class="btn guide-link no-print" href="#/guides/${g[0]}${g[1] ? '?activity=' + g[1] : ''}" title="${esc(guideTitle(g[0]))}">Guide</a>`);
}

// ---------- Lexicon ----------
// The definitions in the vault's 000. ARCHIVE/900. LEXICON, read as they are kept there.
let lexIndex = null;
async function loadLexicon(force) {
  if (lexIndex && !force) return lexIndex;
  const d = await get('/api/lexicon');
  const by = new Map();
  for (const e of d.entries) { by.set(e.name.toLowerCase(), e); if (!by.has(e.term.toLowerCase())) by.set(e.term.toLowerCase(), e); }
  lexIndex = { ...d, by };
  return lexIndex;
}
const lexHref = e => `#/lexicon?path=${encodeURIComponent(e.path)}`;
// [[Target|Label]]: a section guide, a Lexicon entry, or the label alone. Target and label arrive escaped.
function wikiLink(target, label) {
  const plain = target.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/#.*$/, '').trim();
  const shown = label || esc(plain);
  const g = target.match(/^(\d)\. /);
  if (g) return `<a href="#/guides/${g[1]}">${shown}</a>`;
  const raw = plain.toLowerCase();
  const e = lexIndex && (lexIndex.by.get(raw) || lexIndex.by.get('def, ' + raw));
  return e ? `<a href="${lexHref(e)}">${shown}</a>` : shown;
}

views.lexicon = async () => {
  const d = await loadLexicon(true);
  const want = new URLSearchParams(location.hash.split('?')[1] || '').get('path');
  if (want) {
    const e = await get(`/api/lexicon/entry?path=${encodeURIComponent(want)}`);
    const dir = want.includes('/') ? want.slice(0, want.lastIndexOf('/')) : '';
    main(`<h1><a href="#/lexicon">Lexicon</a> / ${dir ? `<a href="#/lexicon?folder=${encodeURIComponent(dir)}">${esc(lexFolderName(dir))}</a> / ` : ''}${esc(e.name.replace(/^DEF, /i, ''))}<span class="grow"></span><button onclick="window.print()">Print</button></h1>
      <div class="panel guide">${guideHtml(e.text)}</div>`);
    return;
  }
  const folder = new URLSearchParams(location.hash.split('?')[1] || '').get('folder') || '';
  // Terms live in the Lexicon's folders; the notes kept at the top of 900. LEXICON are not terms.
  const terms = d.entries.filter(e => e.group);
  const folders = [...new Set(terms.map(e => e.group))].sort((a, b) => lexFolderName(a).localeCompare(lexFolderName(b)));
  if (folder) {
    const here = terms.filter(e => e.group === folder);
    main(`<h1><a href="#/lexicon">Lexicon</a> / ${esc(lexFolderName(folder))}<span class="grow"></span><button onclick="window.print()">Print</button></h1>
      <div class="panel row no-print"><label>Search<input id="lq"></label></div><div id="lout"></div>`);
    const draw = () => { const q = $('#lq').value.toLowerCase(); $('#lout').innerHTML = lexCards(here.filter(e => !q || e.term.toLowerCase().includes(q)), false); };
    $('#lq').addEventListener('input', draw); draw();
    return;
  }
  main(`<h1>Lexicon<span class="grow"></span><button onclick="window.print()">Print</button></h1>
    <div class="panel row no-print"><label>Search<input id="lq"></label></div><div id="lout"></div>`);
  const draw = () => {
    const q = $('#lq').value.toLowerCase();
    $('#lout').innerHTML = q ? lexCards(terms.filter(e => e.term.toLowerCase().includes(q)), true)
      : `<div class="cards">${folders.map(f => { const n = terms.filter(e => e.group === f).length; return `<a class="card" href="#/lexicon?folder=${encodeURIComponent(f)}"><span class="name">${esc(lexFolderName(f))}</span><span class="muted">${n} term${n === 1 ? '' : 's'}</span></a>`; }).join('')}</div>`;
  };
  $('#lq').addEventListener('input', draw); draw();
};
// A folder's card name: EQUITY LEXICON is Equity Terms; 999. LEXICON INBOX/UNDEFINED TERMS is Undefined Terms.
function lexFolderName(f) {
  const last = f.split('/').pop().replace(/^\d+\.\s*/, '');
  const words = last.replace(/\s+LEXICON$/i, ' TERMS').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  return /^Lexicon Inbox$/i.test(words) ? 'Lexicon Inbox' : words;
}
function lexCards(list, showFolder) {
  return list.length ? `<div class="cards">${list.map(e => `<a class="card" href="${lexHref(e)}"><span class="name">${esc(e.term)}</span>${showFolder ? `<span class="muted">${esc(lexFolderName(e.group))}</span>` : ''}</a>`).join('')}</div>`
    : '<p class="muted">No terms match.</p>';
}
