// Planning and operations, ported from OrdoDesk's ERP records and built on DRMA's own notes:
// - Projects: dependencies between ministries/projects and milestones inside each, for the board and the timeline.
// - Strategy: objectives with key results; a key result can read its current value live from the books (a KPI).
// - SOPs and workflows: a register of procedures, kept in the corporate kit.
// - Purchase orders: raised from low stock, received into inventory through the usual "purchased" movement.
const crypto = require('crypto');
const { BookError, today } = require('./books');
const { fileSafe } = require('./store');

const fail = m => { throw new BookError(m); };
const uid = () => crypto.randomBytes(6).toString('hex');
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(new Date(s + 'T00:00:00Z'));
const str = (v, max = 2000) => { const s = String(v ?? '').trim(); if (s.length > max) fail('A field is too long.'); return s; };
const num = (v, { positive = false } = {}) => { const n = Number(v); if (!Number.isFinite(n) || n < 0 || (positive && n <= 0) || Math.abs(n) > 1e9) fail('Enter a valid number.'); return n; };
const pick = (v, list, label) => { if (!list.includes(v)) fail(`Choose ${label}.`); return v; };
const optDate = (v, label) => { const s = str(v, 10); if (s && !isDate(s)) fail(`Enter a valid ${label}.`); return s; };

// Follows a chain of "depends on" links and refuses a loop (A depends on B depends on A).
function noCycle(start, target, next) {
  const seen = new Set([start]);
  for (let cur = target; cur; cur = next(cur)) { if (seen.has(cur)) fail('That would make a circle of dependencies.'); seen.add(cur); }
}

// ---------- Projects ----------
const MILESTONE_STATUS = ['planned', 'active', 'completed'];
class Projects {
  constructor(store, books) { this.s = store; this.b = books; }
  save(p) { const { _file, _body, ...rest } = p; return this.s.save('Programs', rest, `${fileSafe(p.name)}.md`); }
  dependsOk(id, depends) {
    if (!depends) return '';
    if (depends === id) fail('A project cannot depend on itself.');
    if (!this.b.program(depends)) fail('The project it depends on was not found.');
    noCycle(id, depends, x => this.b.program(x)?.depends || '');
    return depends;
  }
  saveMilestone(programId, input) {
    const p = this.b.program(programId); if (!p) fail('Project not found.');
    const list = [...(p.milestones || [])], existing = input.id ? list.find(m => m.id === input.id) : null;
    if (input.id && !existing) fail('Milestone not found.');
    const id = existing?.id || uid();
    const m = { id, title: str(input.title, 180) || fail('Name the milestone.'), due: optDate(input.due, 'due date'), owner: str(input.owner, 120),
      status: pick(input.status || 'planned', MILESTONE_STATUS, 'a status'), depends: str(input.depends, 40), note: str(input.note, 2000) };
    if (!m.due) fail('Enter the due date.');
    if (m.depends) {
      if (m.depends === id) fail('A milestone cannot depend on itself.');
      if (!list.some(x => x.id === m.depends)) fail('The milestone it depends on was not found.');
      noCycle(id, m.depends, x => (x === id ? m.depends : list.find(y => y.id === x)?.depends) || '');
      const before = list.find(x => x.id === m.depends);
      if (before.due && m.due < before.due) fail(`It cannot be due before "${before.title}", which it depends on.`);
    }
    const out = existing ? list.map(x => (x.id === id ? m : x)) : [...list, m];
    this.save({ ...p, milestones: out.sort((a, b) => a.due.localeCompare(b.due)) });
    return this.b.program(programId);
  }
  deleteMilestone(programId, id) {
    const p = this.b.program(programId); if (!p) fail('Project not found.');
    if ((p.milestones || []).some(m => m.depends === id)) fail('Another milestone depends on this one. Change that one first.');
    this.save({ ...p, milestones: (p.milestones || []).filter(m => m.id !== id) });
    return this.b.program(programId);
  }
  // Board columns and timeline rows, with overdue and blocked flags.
  overview(entity) {
    const t = today(), all = this.b.programs().filter(p => !entity || (p.entity || 'main') === entity);
    const byId = new Map(this.b.programs().map(p => [p.id, p]));
    return all.map(p => {
      const ms = (p.milestones || []).map(m => ({ ...m, overdue: m.status !== 'completed' && m.due < t, blocked: !!m.depends && (p.milestones || []).find(x => x.id === m.depends)?.status !== 'completed' }));
      const dep = p.depends ? byId.get(p.depends) : null;
      return { id: p.id, name: p.name, kind: p.kind, status: p.status, leader: p.leader, start: p.start || '', end: p.end || '', depends: p.depends || '', depends_name: dep?.name || '',
        blocked: !!dep && !['completed', 'closed'].includes(dep.status), overdue: !!p.end && p.end < t && !['completed', 'closed'].includes(p.status),
        milestones: ms, done: ms.filter(m => m.status === 'completed').length };
    });
  }
}

// ---------- Strategy ----------
const OBJ_STATUS = ['planned', 'active', 'on hold', 'completed'];
const KPIS = {
  revenue_ytd: ['Income this year', 'money'], expense_ytd: ['Spending this year', 'money'], change_ytd: ['Change in net assets this year', 'money'],
  giving_ytd: ['Giving this year', 'money'], gifts_ytd: ['Number of gifts this year', 'count'], cash: ['Cash and bank', 'money'],
  total_assets: ['Total assets', 'money'], net_assets: ['Total net assets', 'money'], budget_used: ['Budget used this year (%)', 'percent'],
  members: ['Members', 'count'], low_stock: ['Inventory items at or below reorder level', 'count'],
};
class Strategy {
  constructor(store, books, { org, budgets }) { this.s = store; this.b = books; this.org = org; this.budgets = budgets; }
  // Indicators read live from the books for a workspace.
  kpis(entity = 'main') {
    const y = today().slice(0, 4), from = `${y}-01-01`, to = today(), e = entity || 'main';
    const act = this.b.activities({ from, to, entity: e }), bs = this.b.balanceSheet({ to, entity: e });
    const cash = (bs.assets.groups.find(g => /cash/i.test(g.name))?.total) || 0;
    const giving = this.org.givingReport({ from, to, entity: e });
    // Spending so far this year as a share of the year's spending budget; empty when there is no budget.
    let used = null; try { const r = this.budgets.report({ year: y, entity: e }); const annual = Number(r.expense?.annual || 0); used = r.hasBudget && annual ? Math.round(1000 * Number(r.expense.actual) / annual) / 10 : null; } catch {}
    const members = this.b.contacts().filter(c => /member/i.test(c.membership_status || '') && !/former|inactive|deceased/i.test(c.membership_status || '')).length;
    const v = { revenue_ytd: Number(act.revenue.total), expense_ytd: Number(act.expense.total), change_ytd: Number(act.change), giving_ytd: Number(giving.total), gifts_ytd: giving.count,
      cash: Number(cash), total_assets: Number(bs.assets.total), net_assets: Number(bs.totalNetAssets), budget_used: used, members, low_stock: this.org.items().filter(i => i.low && (i.entity || 'main') === e).length };
    return Object.entries(KPIS).map(([key, [label, kind]]) => ({ key, label, kind, value: v[key] }));
  }
  list(entity) {
    const kp = Object.fromEntries(this.kpis(entity).map(k => [k.key, k.value]));
    return this.s.list('Strategy').filter(o => !entity || (o.entity || 'main') === entity).map(o => {
      const krs = (o.key_results || []).map(k => {
        const current = k.kpi ? (kp[k.kpi] ?? 0) : Number(k.current || 0), start = Number(k.start_value || 0), target = Number(k.target);
        const progress = target === start ? (current >= target ? 100 : 0) : Math.max(0, Math.min(100, Math.round(100 * (current - start) / (target - start))));
        return { ...k, current, progress };
      });
      return { ...o, key_results: krs, progress: krs.length ? Math.round(krs.reduce((s, k) => s + k.progress, 0) / krs.length) : 0 };
    }).sort((a, b) => String(a.due || '9999').localeCompare(String(b.due || '9999')));
  }
  get(id) { return this.s.list('Strategy').find(o => o.id === String(id)); }
  write(o) {
    const body = `# ${o.title}\n\n${o.description || ''}\n\n- Owner: ${o.owner || ''}\n- Status: ${o.status}\n- From ${o.start || '—'} to ${o.due || '—'}\n\n## Key results\n\n| Key result | Start | Target | Unit | Due | Read from the books |\n|---|---:|---:|---|---|---|\n${(o.key_results || []).map(k => `| ${k.title} | ${k.start_value} | ${k.target} | ${k.unit || ''} | ${k.due || ''} | ${k.kpi ? KPIS[k.kpi][0] : 'entered by hand'} |`).join('\n')}\n`;
    return this.s.save('Strategy', o, `${fileSafe(o.title)}.md`, body);
  }
  saveObjective(input) {
    const existing = input.id ? this.get(input.id) : null;
    if (input.id && !existing) fail('Objective not found.');
    const o = { ...(existing || {}), id: existing?.id || uid(), title: str(input.title, 180) || fail('Name the objective.'), owner: str(input.owner, 120), entity: str(input.entity || existing?.entity || 'main', 80),
      start: optDate(input.start, 'start date'), due: optDate(input.due, 'due date'), status: pick(input.status || 'planned', OBJ_STATUS, 'a status'), description: str(input.description, 5000),
      key_results: existing?.key_results || [], tags: ['church-cms/strategy'] };
    if (o.start && o.due && o.due < o.start) fail('The due date is before the start date.');
    const { _file, _body, ...clean } = o;
    return this.write(clean);
  }
  saveKeyResult(objectiveId, input) {
    const o = this.get(objectiveId); if (!o) fail('Objective not found.');
    const list = [...(o.key_results || [])], existing = input.id ? list.find(k => k.id === input.id) : null;
    if (input.id && !existing) fail('Key result not found.');
    const kpi = str(input.kpi, 40);
    if (kpi && !KPIS[kpi]) fail('Choose an indicator from the list.');
    const k = { id: existing?.id || uid(), title: str(input.title, 180) || fail('Name the key result.'), start_value: num(input.start_value ?? 0), target: num(input.target), unit: str(input.unit, 40),
      due: optDate(input.due, 'due date'), kpi, current: kpi ? 0 : num(input.current ?? 0) };
    if (k.target === k.start_value) fail('The target must differ from the starting value.');
    const { _file, _body, ...clean } = o;
    this.write({ ...clean, key_results: existing ? list.map(x => (x.id === k.id ? k : x)) : [...list, k] });
    return this.list().find(x => x.id === objectiveId);
  }
  deleteKeyResult(objectiveId, id) {
    const o = this.get(objectiveId); if (!o) fail('Objective not found.');
    const { _file, _body, ...clean } = o;
    this.write({ ...clean, key_results: (o.key_results || []).filter(k => k.id !== id) });
    return this.list().find(x => x.id === objectiveId);
  }
  deleteObjective(id) { if (!this.s.remove('Strategy', id)) fail('Objective not found.'); return { ok: true }; }
}

// ---------- SOPs and workflows ----------
const SOP_FOLDER = 'Corporate Kit/SOPs and Workflows';
const SOP_STATUS = ['draft', 'approved', 'retired'];
class Sops {
  constructor(store) { this.s = store; }
  list(entity) { return this.s.list(SOP_FOLDER).filter(x => !entity || (x.entity || 'main') === entity).map(x => ({ ...x, overdue: !!x.review_by && x.review_by < today() && x.status === 'approved' })).sort((a, b) => String(a.number || a.title).localeCompare(String(b.number || b.title))); }
  get(id) { return this.s.list(SOP_FOLDER).find(x => x.id === String(id)); }
  save(input) {
    const existing = input.id ? this.get(input.id) : null;
    if (input.id && !existing) fail('Procedure not found.');
    const steps = (Array.isArray(input.steps) ? input.steps : String(input.steps || '').split(/\r?\n/)).map(s => str(s, 1000).replace(/^\d+[.)]\s*/, '')).filter(Boolean);
    if (!steps.length) fail('Write at least one step.');
    const status = pick(input.status || 'draft', SOP_STATUS, 'a status');
    const changed = !existing || existing.title !== input.title || JSON.stringify(existing.steps) !== JSON.stringify(steps) || existing.purpose !== String(input.purpose || '').trim();
    const x = { id: existing?.id || uid(), kind: pick(input.kind || 'sop', ['sop', 'workflow'], 'SOP or workflow'), number: str(input.number, 40), title: str(input.title, 180) || fail('Name the procedure.'),
      owner: str(input.owner, 120), entity: str(input.entity || existing?.entity || 'main', 80), status, purpose: str(input.purpose, 3000), steps,
      review_by: optDate(input.review_by, 'review date'), version: existing ? (changed ? Number(existing.version || 1) + 1 : Number(existing.version || 1)) : 1,
      approved: status === 'approved' ? (existing?.status === 'approved' && !changed ? existing.approved : today()) : '', updated: today(), tags: ['church-cms/sop'] };
    const label = x.kind === 'sop' ? 'Standard Operating Procedure' : 'Workflow';
    const body = `# ${label}: ${x.title}\n\n${x.number ? `- Number: ${x.number}\n` : ''}- Owner: ${x.owner || '—'}\n- Status: ${x.status}${x.approved ? ` (approved ${x.approved})` : ''}\n- Version: ${x.version}\n- Review by: ${x.review_by || '—'}\n\n## Purpose\n\n${x.purpose || ''}\n\n## ${x.kind === 'sop' ? 'Steps' : 'Stages'}\n\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n`;
    return this.s.save(SOP_FOLDER, x, `${fileSafe(x.number ? `${x.number} ${x.title}` : x.title)}.md`, body);
  }
  remove(id) { const x = this.get(id); if (!x) fail('Procedure not found.'); if (x.status === 'approved') fail('Retire an approved procedure instead of deleting it.'); this.s.remove(SOP_FOLDER, id); return { ok: true }; }
}

// ---------- Purchase orders ----------
const PO_STATUS = ['draft', 'ordered', 'received', 'cancelled'];
class Purchasing {
  constructor(store, books, org) { this.s = store; this.b = books; this.org = org; }
  list(entity) { return this.s.list('Purchase Orders').filter(p => !entity || (p.entity || 'main') === entity).map(p => ({ ...p, total: Math.round((p.lines || []).reduce((t, l) => t + l.qty * l.unit_cost, 0) * 100) / 100 })).sort((a, b) => String(b.number).localeCompare(String(a.number))); }
  get(id) { return this.list().find(p => p.id === String(id)); }
  // Low-stock items, with a suggested quantity that brings each back to twice its reorder level.
  suggestions(entity) {
    return this.org.items().filter(i => i.low && (!entity || (i.entity || 'main') === entity))
      .map(i => ({ item: i.id, name: i.name, location: i.location, unit: i.unit, on_hand: i.quantity, reorder_level: i.reorder_level, qty: Math.max(1, Math.round((i.reorder_level * 2 - i.quantity) * 1000) / 1000), unit_cost: i.unit_cost }));
  }
  nextNumber() { const n = this.list().map(p => Number(String(p.number).replace(/\D/g, '')) || 0); return `PO-${String((n.length ? Math.max(...n) : 0) + 1).padStart(4, '0')}`; }
  write(p) {
    const { total, _file, _body, ...clean } = p;
    const body = `# Purchase order ${p.number}\n\n- Supplier: ${p.supplier}\n- Date: ${p.date}\n- Needed by: ${p.due || '—'}\n- Status: ${p.status}${p.received ? ` (received ${p.received})` : ''}\n\n| Item | Quantity | Unit price | Amount |\n|---|---:|---:|---:|\n${p.lines.map(l => `| ${l.name} | ${l.qty} ${l.unit || ''} | ${l.unit_cost.toFixed(2)} | ${(l.qty * l.unit_cost).toFixed(2)} |`).join('\n')}\n\n${p.note || ''}\n`;
    return this.s.save('Purchase Orders', { ...clean, tags: ['church-cms/purchase-order'] }, `${fileSafe(p.number)} ${fileSafe(p.supplier)}.md`, body);
  }
  save(input) {
    const existing = input.id ? this.get(input.id) : null;
    if (input.id && !existing) fail('Purchase order not found.');
    if (existing && existing.status !== 'draft') fail('Only a draft can be changed. Cancel it and raise a new one.');
    const lines = (input.lines || []).filter(l => l && l.item).map(l => {
      const i = this.org.item(l.item); if (!i) fail('An item on the order was not found in inventory.');
      return { item: i.id, name: i.name, unit: i.unit, qty: num(l.qty, { positive: true }), unit_cost: num(l.unit_cost ?? i.unit_cost) };
    });
    if (!lines.length) fail('Add at least one item.');
    const p = { id: existing?.id || uid(), number: existing?.number || this.nextNumber(), supplier: str(input.supplier, 180) || fail('Enter the supplier.'), entity: str(input.entity || existing?.entity || 'main', 80),
      date: optDate(input.date, 'date') || today(), due: optDate(input.due, 'needed-by date'), status: 'draft', lines, note: str(input.note, 3000), received: '' };
    return this.write(p);
  }
  setStatus(id, status) {
    const p = this.get(id); if (!p) fail('Purchase order not found.');
    if (status === 'ordered' && p.status !== 'draft') fail('Only a draft can be marked as ordered.');
    if (status === 'cancelled' && !['draft', 'ordered'].includes(p.status)) fail('A received order cannot be cancelled.');
    return this.write({ ...p, status: pick(status, ['ordered', 'cancelled'], 'a status') });
  }
  // Receiving adds each line to stock as "purchased", which posts it to the item's inventory account at the item's unit cost.
  // The price paid stays on the order; the item's unit cost is changed only on the item itself, so stock already on hand is not revalued.
  receive(id, date) {
    const p = this.get(id); if (!p) fail('Purchase order not found.');
    if (p.status !== 'ordered') fail('Mark the order as ordered before receiving it.');
    const d = optDate(date, 'date') || today();
    for (const l of p.lines) {
      const i = this.org.item(l.item); if (!i) fail(`${l.name} is no longer in inventory.`);
      this.org.moveItem(l.item, { date: d, qty: l.qty, reason: 'purchased', note: `${p.number} from ${p.supplier}` });
    }
    return this.write({ ...p, status: 'received', received: d });
  }
}

function registerPlanningRoutes(route, { projects, strategy, sops, purchasing }) {
  const ent = (b, q) => String(b?.entity || q?.get?.('entity') || 'main');
  route('GET', '/api/projects/overview', (b, p, q) => projects.overview(ent(b, q)));
  route('POST', '/api/projects/milestone', b => projects.saveMilestone(b.program, b));
  route('POST', '/api/projects/milestone/delete', b => projects.deleteMilestone(b.program, b.id));
  route('GET', '/api/strategy', (b, p, q) => ({ objectives: strategy.list(ent(b, q)), kpis: strategy.kpis(ent(b, q)) }));
  route('POST', '/api/strategy/objective', b => strategy.saveObjective(b));
  route('POST', '/api/strategy/objective/delete', b => strategy.deleteObjective(b.id));
  route('POST', '/api/strategy/key-result', b => strategy.saveKeyResult(b.objective, b));
  route('POST', '/api/strategy/key-result/delete', b => strategy.deleteKeyResult(b.objective, b.id));
  route('GET', '/api/sops', (b, p, q) => sops.list(ent(b, q)));
  route('POST', '/api/sops', b => sops.save(b));
  route('POST', '/api/sops/delete', b => sops.remove(b.id));
  route('GET', '/api/purchasing', (b, p, q) => ({ orders: purchasing.list(ent(b, q)), suggestions: purchasing.suggestions(ent(b, q)) }));
  route('POST', '/api/purchasing', b => purchasing.save(b));
  route('POST', '/api/purchasing/status', b => purchasing.setStatus(b.id, b.status));
  route('POST', '/api/purchasing/receive', b => purchasing.receive(b.id, b.date));
}

module.exports = { Projects, Strategy, Sops, Purchasing, registerPlanningRoutes, KPIS, MILESTONE_STATUS, OBJ_STATUS, SOP_STATUS, PO_STATUS };
