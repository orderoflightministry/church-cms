// The organizational chart: boxes, lines and frames placed by hand, kept as one note per corporation in the vault.
// Officers are not stored here: each box shows the officers whose office or Reports to names it, read from their own records.
// Moving an officer on the chart changes only the Reports to line of that officer's note; nothing else in the note is touched.
const fs = require('fs');
const { emit } = require('./yaml');
const { BookError } = require('./books');

const fail = m => { throw new BookError(m); };

const KINDS = ['office', 'council', 'entity', 'frame', 'label'];
const STYLES = ['solid', 'dashed'];
const ROUTES = ['auto', 'indent', 'bracket'];
const num = (v, d = 0) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? n : d; };
const str = v => String(v ?? '').trim();

function cleanBox(b, i) {
  const id = str(b.id) || `box-${i + 1}`;
  const kind = KINDS.includes(b.kind) ? b.kind : 'office';
  return { id, kind, label: str(b.label), sub: String(b.sub ?? '').replace(/\r/g, '').trim(), status: str(b.status),
    x: Math.max(0, num(b.x)), y: Math.max(0, num(b.y)), w: Math.max(80, num(b.w, kind === 'frame' ? 400 : 240)),
    h: kind === 'frame' ? Math.max(60, num(b.h, 300)) : 0, link: str(b.link), match: str(b.match) };
}
function cleanLine(l, i, ids) {
  const from = str(l.from), to = str(l.to);
  if (!ids.has(from) || !ids.has(to) || from === to) return null;
  return { id: str(l.id) || `line-${i + 1}`, from, to, style: STYLES.includes(l.style) ? l.style : 'solid',
    route: ROUTES.includes(l.route) ? l.route : 'auto', label: str(l.label) };
}

class OrgChart {
  constructor(store, org) { this.s = store; this.org = org; }

  chart(entity = 'main') {
    const r = this.s.get('Org Charts', String(entity || 'main'));
    return { entity: String(entity || 'main'), title: r?.title || 'Organizational Chart', boxes: r?.boxes || [], lines: r?.lines || [], saved: !!r };
  }

  saveChart(input) {
    const entity = str(input.entity) || 'main';
    const boxes = (Array.isArray(input.boxes) ? input.boxes : []).map(cleanBox);
    const ids = new Set();
    for (const b of boxes) { if (ids.has(b.id)) fail(`Two boxes share the id ${b.id}.`); ids.add(b.id); }
    const lines = (Array.isArray(input.lines) ? input.lines : []).map((l, i) => cleanLine(l, i, ids)).filter(Boolean);
    const rec = { id: entity, entity, title: str(input.title) || 'Organizational Chart', boxes, lines, tags: ['church-cms/orgchart'] };
    const existing = this.s.get('Org Charts', entity);
    this.s.save('Org Charts', rec, `Organizational Chart - ${entity}.md`, existing ? '' : '# Organizational Chart\n');
    return this.chart(entity);
  }

  // Changes one officer's Reports to, writing only that line of their note. Returns the value it had before, for Undo.
  setReportsTo(id, value) {
    const o = this.s.get('Officers', id);
    if (!o) fail('Officer not found.');
    const before = String(o.reports_to ?? '');
    const v = str(value);
    const text = fs.readFileSync(o._file, 'utf8');
    const m = text.match(/^(---\r?\n)([\s\S]*?)(\r?\n---(\r?\n|$))/);
    if (!m) fail('That officer\'s note has no properties to change.');
    const nl = m[1].endsWith('\r\n') ? '\r\n' : '\n';
    const line = emit({ reports_to: v });
    const lines = m[2].split(/\r?\n/);
    const at = lines.findIndex(l => /^reports_to\s*:/.test(l));
    if (at >= 0) {
      // A value written over several lines (a block or an indented list) goes with its key.
      let end = at + 1;
      while (end < lines.length && /^(\s+\S|\s*$)/.test(lines[end]) && lines[end].trim() !== '') end++;
      lines.splice(at, end - at, line);
    } else lines.push(line);
    const out = m[1] + lines.join(nl) + m[3] + text.slice(m[0].length);
    fs.writeFileSync(o._file, out);
    return { id: o.id, reports_to: v, before };
  }
}

module.exports = { OrgChart, KINDS, STYLES, ROUTES };
