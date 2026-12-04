// DRMA™ instruction guides: one guide per area, each made of numbered business activities.
// The guides are Markdown files in public/guides; each screen links to its own guide.
// Shares helpers and state (S) with app.js.

const GUIDES = [
  ['01', 'Setting Up Your Organization', ['dashboard', 'settings']],
  ['02', 'Sub-Corporations and Working In', ['entities', 'entity']],
  ['03', 'Chart of Accounts and Journal', ['accounts', 'journal', 'funds']],
  ['04', 'People', ['people', 'person', 'contacts', 'data']],
  ['05', 'Bills', ['bills', 'bill']],
  ['06', 'Invoices', ['invoices', 'invoice']],
  ['07', 'Inventory, Farm and Kitchen', ['inventory', 'item', 'waste']],
  ['08', 'Payroll', ['payroll', 'payrun']],
  ['09', 'Budgets and Year-End', ['budgets']],
  ['10', 'Bank Reconciliation', ['reconcile']],
  ['11', 'Reports', ['reports']],
  ['12', 'Tax Filings', ['tax']],
  ['13', 'Officers and Directors', ['officers', 'tasks']],
];
const guideFor = view => GUIDES.find(g => g[2].includes(view));
const guideTitle = n => { const g = GUIDES.find(x => x[0] === n); return g ? `DRMA™ Guide ${g[0]}, ${g[1]}` : ''; };
const activityId = num => 'activity-' + String(num).replace(/\./g, '-');

// The guides' Markdown: headings, numbered and bulleted lists (one level of nesting), bold, tables and [[links]].
function guideHtml(md) {
  const inline = s => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[\[(DRMA™ Guide (\d+),[^\]]*)\]\]/g, (m, t, n) => `<a href="#/guides/${n}">${t}</a>`)
    .replace(/\[\[([^\]]+)\]\]/g, '$1');
  const out = []; let list = null, sub = null, table = null, para = [];
  const flushPara = () => { if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`); para = []; };
  const closeSub = () => { if (sub) { list.items[list.items.length - 1] += `<ul>${sub.map(i => `<li>${i}</li>`).join('')}</ul>`; sub = null; } };
  const closeList = () => { closeSub(); if (list) out.push(`<${list.tag}>${list.items.map(i => `<li>${i}</li>`).join('')}</${list.tag}>`); list = null; };
  const closeTable = () => { if (table) out.push(`<table class="keep-table"><tr>${table[0].map(c => `<th>${inline(c)}</th>`).join('')}</tr>${table.slice(1).map(r => `<tr>${r.map(c => `<td>${/^\d+\.\d+$/.test(c) ? `<a href="#/guides/${c.split('.')[0].padStart(2, '0')}?activity=${c}">${c}</a>` : inline(c)}</td>`).join('')}</tr>`).join('')}</table>`); table = null; };
  const closeAll = () => { flushPara(); closeList(); closeTable(); };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, '');
    let m;
    if (!line.trim()) { flushPara(); continue; }
    if ((m = line.match(/^(#{1,3}) (.+)$/))) {
      closeAll();
      const a = m[2].match(/^Activity (\d+\.\d+) /);
      out.push(`<h${m[1].length + 1}${a ? ` id="${activityId(a[1])}"` : ''}>${inline(m[2])}</h${m[1].length + 1}>`);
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
  const tabs = `<div class="tabs no-print">${[['', 'All guides'], ...GUIDES.map(g => [g[0], `${g[0]} ${g[1]}`])].map(([k, l]) => `<a href="#/guides${k ? '/' + k : ''}" class="${(n || '') === k ? 'on' : ''}">${esc(l)}</a>`).join('')}</div>`;
  const md = await guideText(n || 'index');
  const body = md.replace(/^# .*\n/, '');
  main(`<h1>${esc(n ? guideTitle(n) : 'Guides')}<span class="grow"></span><button onclick="window.print()">Print</button></h1>
    ${tabs}<div class="panel guide">${guideHtml(body)}</div>`);
  const want = (location.hash.split('?')[1] || '').match(/activity=([\d.]+)/);
  if (want) { const el = document.getElementById(activityId(want[1])); if (el) el.scrollIntoView(); }
};

// Each screen with a guide gets a Guide button beside its title.
function addGuideButton(view) {
  const g = guideFor(view);
  const h1 = document.querySelector('#main h1');
  if (!g || !h1 || h1.querySelector('.guide-link')) return;
  h1.insertAdjacentHTML('beforeend', `<a class="btn guide-link no-print" href="#/guides/${g[0]}" title="${esc(guideTitle(g[0]))}">Guide</a>`);
}
