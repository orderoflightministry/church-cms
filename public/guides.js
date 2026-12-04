// Instruction guides: one guide per area, each made of numbered business activities.
// The guides are Markdown files in public/guides; each screen links to its own guide.
// Shares helpers and state (S) with app.js.

const GUIDES = [
  ['1', 'Governance'], ['2', 'Communications'], ['3', 'Officers'], ['4', 'Registers'], ['5', 'Marks'],
  ['6', 'Accounts and Records'], ['7', 'Publications'], ['8', 'Forms'], ['9', 'Lexicon'],
];
// The guide each screen opens, and the activity it opens at.
const GUIDE_FOR = {
  dashboard: ['1', '1.1'], settings: ['1', '1.2'], entities: ['1', '1.10'], entity: ['1', '1.10'], enterprise: ['1', '1.16'], kit: ['1', '1.20'],
  compliance: ['1', '1.27'], messages: ['2', '2.6'], events: ['2', '2.10'], event: ['2', '2.11'], calendar: ['2', '2.19'], officers: ['3', '3.1'],
  tasks: ['3', '3.7'], people: ['4', '4.1'], person: ['4', '4.1'], contacts: ['4', '4.1'], data: ['6', '6.59'], inventory: ['4', '4.9'],
  item: ['4', '4.9'], waste: ['4', '4.15'], volunteers: ['4', '4.17'], care: ['4', '4.23'], matters: ['4', '4.28'], matter: ['4', '4.28'],
  audit: ['4', '4.34'], accounts: ['6', '6.1'], funds: ['6', '6.11'], journal: ['6', '6.6'], bills: ['6', '6.13'], bill: ['6', '6.13'],
  invoices: ['6', '6.18'], invoice: ['6', '6.18'], payroll: ['6', '6.23'], payrun: ['6', '6.25'], budgets: ['6', '6.28'], reconcile: ['6', '6.32'],
  giving: ['6', '6.40'], statements: ['6', '6.44'], receipts: ['6', '6.45'], programs: ['6', '6.47'], program: ['6', '6.48'], time: ['6', '6.50'],
  trust: ['6', '6.54'], reports: ['7', '7.1'], tax: ['8', '8.1'], refunds: ['8', '8.7'], citator: ['9', '9.2'], lexicon: ['9', '9.4'],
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
const guideText = async n => guideCache[n] ??= await fetch(`/guides/${n}.md`).then(r => { if (!r.ok) throw new Error('Guide not found.'); return r.text(); });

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
  const h1 = document.querySelector('#main h1');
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
    main(`<h1><a href="#/lexicon">Lexicon</a> / ${esc(e.name.replace(/^DEF, /i, ''))}<span class="grow"></span><button onclick="window.print()">Print</button></h1>
      <div class="panel guide">${guideHtml(e.text)}</div>`);
    return;
  }
  const groups = [...new Set(d.entries.map(e => e.group))];
  main(`<h1>Lexicon<span class="grow"></span><button onclick="window.print()">Print</button></h1>
    <div class="panel row no-print"><label>Search<input id="lq"></label><label>Folder<select id="lg"><option value="">All</option>${groups.map(g => `<option value="${esc(g)}">${esc(g || d.folder)}</option>`).join('')}</select></label></div>
    <div id="lout"></div>`);
  const draw = () => {
    const q = $('#lq').value.toLowerCase(), g = $('#lg').value;
    const rows = d.entries.filter(e => (!g || e.group === g) && (!q || e.term.toLowerCase().includes(q)));
    $('#lout').innerHTML = rows.length ? `<div class="panel guide"><ul class="lexlist">${rows.map(e => `<li><a href="${lexHref(e)}">${esc(e.term)}</a>${e.group ? ` <span class="muted">${esc(e.group)}</span>` : ''}</li>`).join('')}</ul></div>`
      : `<p class="muted">${d.entries.length ? 'No entries match.' : `No entries in ${esc(d.folder)}.`}</p>`;
  };
  $('#lq').addEventListener('input', draw); $('#lg').addEventListener('change', draw); draw();
};
