// Instruction guides: one guide per area, each made of numbered business activities.
// The guides are Markdown files in public/guides; each screen links to its own guide.
// Shares helpers and state (S) with app.js.

const GUIDES = [
  ['1', 'Governance'], ['2', 'Communications'], ['3', 'Officers'], ['4', 'Registers'], ['5', 'Marks'],
  ['6', 'Accounts and Records'], ['7', 'Publications'], ['8', 'Forms'], ['9', 'Lexicon'],
];
// The guide each screen opens, and the activity it opens at.
const GUIDE_FOR = {
  dashboard: ['1', '1.1'], settings: ['1', '1.2'], entities: ['1', '1.6'], entity: ['1', '1.6'], enterprise: ['1', '1.12'], kit: ['1', '1.15'], compliance: ['1', '1.21'],
  messages: ['2', '2.4'], events: ['2', '2.6'], event: ['2', '2.7'], calendar: ['2', '2.10'],
  officers: ['3', '3.1'], tasks: ['3', '3.5'],
  people: ['4', '4.1'], person: ['4', '4.1'], contacts: ['4', '4.1'], data: ['4', '4.3'], inventory: ['4', '4.5'], item: ['4', '4.5'], waste: ['4', '4.10'], volunteers: ['4', '4.11'], care: ['4', '4.16'], matters: ['4', '4.19'], audit: ['4', '4.22'],
  accounts: ['6', '6.1'], funds: ['6', '6.6'], journal: ['6', '6.5'], bills: ['6', '6.7'], bill: ['6', '6.7'], invoices: ['6', '6.11'], invoice: ['6', '6.11'],
  payroll: ['6', '6.15'], payrun: ['6', '6.16'], budgets: ['6', '6.19'], reconcile: ['6', '6.23'], giving: ['6', '6.27'], receipts: ['6', '6.31'], programs: ['6', '6.32'], time: ['6', '6.34'], trust: ['6', '6.40'],
  matter: ['4', '4.19'], statements: ['6', '6.30'], program: ['6', '6.33'],
  reports: ['7', '7.1'], tax: ['8', '8.1'], refunds: ['8', '8.7'], citator: ['9', '9.2'],
};
const guideTitle = n => { const g = GUIDES.find(x => x[0] === n); return g ? `${g[0]}. ${g[1]}` : ''; };
const activityId = num => 'activity-' + String(num).replace(/\./g, '-');

// The guides' Markdown: headings, numbered and bulleted lists (one level of nesting), bold, tables and [[links]].
function guideHtml(md) {
  const inline = s => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[\[((\d)\. [^\]]*)\]\]/g, (m, t, n) => `<a href="#/guides/${n}">${t}</a>`)
    .replace(/\[\[([^\]]+)\]\]/g, '$1');
  const out = []; let list = null, sub = null, table = null, para = [];
  const flushPara = () => { if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`); para = []; };
  const closeSub = () => { if (sub) { list.items[list.items.length - 1] += `<ul>${sub.map(i => `<li>${i}</li>`).join('')}</ul>`; sub = null; } };
  const closeList = () => { closeSub(); if (list) out.push(`<${list.tag}>${list.items.map(i => `<li>${i}</li>`).join('')}</${list.tag}>`); list = null; };
  const closeTable = () => { if (table) out.push(`<table class="keep-table"><tr>${table[0].map(c => `<th>${inline(c)}</th>`).join('')}</tr>${table.slice(1).map(r => `<tr>${r.map(c => `<td>${/^\d+\.\d+$/.test(c) ? `<a href="#/guides/${c.split('.')[0]}?activity=${c}">${c}</a>` : inline(c)}</td>`).join('')}</tr>`).join('')}</table>`); table = null; };
  const closeAll = () => { flushPara(); closeList(); closeTable(); };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, '');
    let m;
    if (!line.trim()) { flushPara(); continue; }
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
  return out.join('');
}

const guideCache = {};
const guideText = async n => guideCache[n] ??= await fetch(`/guides/${n}.md`).then(r => { if (!r.ok) throw new Error('Guide not found.'); return r.text(); });

views.guides = async (n) => {
  const tabs = `<div class="tabs no-print">${[['', 'All guides'], ...GUIDES.map(g => [g[0], `${g[0]}. ${g[1]}`])].map(([k, l]) => `<a href="#/guides${k ? '/' + k : ''}" class="${(n || '') === k ? 'on' : ''}">${esc(l)}</a>`).join('')}</div>`;
  const md = await guideText(n || 'index');
  const body = md.replace(/^# .*\n/, '');
  main(`<h1>${esc(n ? guideTitle(n) : 'Guides')}<span class="grow"></span><button onclick="window.print()">Print</button></h1>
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
