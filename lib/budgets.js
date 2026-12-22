// Budgets for the whole books and the year-end close.
// A budget is one note per fiscal year (and entity) with an annual amount for each revenue and expense account.
// Budget vs actual spreads each annual amount evenly over the months of the period asked for.
// Closing a year locks it: nothing dated in it can be added, edited or voided, and a closing note records
// the year's results by fund. Net assets roll forward on their own, because revenue and expenses are
// summed from the start of the books on the Statement of Financial Position.
const { fileSafe } = require('./store');
const { BookError, cents, money, addDays, today } = require('./books');

const FOLDER = 'Budgets';
const fail = msg => { throw new BookError(msg); };

class Budgets {
  constructor(store, books) { this.s = store; this.b = books; }

  // The fiscal year that starts in `year`: its first and last day.
  fiscal(year) {
    const start = this.s.readSettings().fiscal_year_start || '01-01';
    const from = `${year}-${start}`;
    return { from, to: addDays(`${Number(year) + 1}-${start}`, -1) };
  }

  list() { return this.s.list(FOLDER).map(x => ({ ...x, entity: x.entity || 'main', lines: (x.lines || []).map(l => ({ account: String(l.account), amount: Number(l.amount || 0) })) })); }
  get(year, entity = 'main') { return this.list().find(x => String(x.year) === String(year) && x.entity === (entity || 'main')); }

  save(input) {
    const year = String(input.year || '');
    if (!/^\d{4}$/.test(year)) fail('Choose the year.');
    const entity = input.entity || 'main';
    if (entity !== 'main' && !this.b.entity(entity)) fail('Unknown entity.');
    const lines = [];
    for (const l of input.lines || []) {
      const a = this.b.account(l.account);
      if (!a || !['revenue', 'expense'].includes(a.type)) continue;
      const amount = money(cents(l.amount));
      if (amount) lines.push({ account: a.id, amount });
    }
    const id = `${year} ${entity === 'main' ? 'church' : entity}`;
    const accounts = new Map(this.b.accounts().map(a => [a.id, a]));
    const sym = this.s.readSettings().currency_symbol || '$';
    const sum = t => lines.filter(l => accounts.get(l.account)?.type === t).reduce((s, l) => s + cents(l.amount), 0);
    const body = `# Budget ${year}${entity === 'main' ? '' : ': ' + (this.b.entity(entity)?.name || entity)}\n\n| Account | Annual budget |\n|---|---:|\n`
      + lines.map(l => { const a = accounts.get(l.account); return `| ${a.code} ${a.name} | ${sym}${l.amount.toFixed(2)} |`; }).join('\n')
      + `\n| **Revenue** | **${sym}${money(sum('revenue')).toFixed(2)}** |\n| **Expenses** | **${sym}${money(sum('expense')).toFixed(2)}** |\n| **Surplus (deficit)** | **${sym}${money(sum('revenue') - sum('expense')).toFixed(2)}** |\n`;
    return this.s.save(FOLDER, { id, year, entity, lines, tags: ['church-cms/budget'] }, `${fileSafe(id)}.md`, body);
  }

  // Each revenue and expense account's actual for a year, to start a budget from.
  actuals(year, entity) {
    const { from, to } = this.fiscal(year);
    const bal = this.b.balances({ from, to, entity: entity && entity !== 'main' ? entity : entity === 'main' ? 'main' : undefined });
    return this.b.accounts().filter(a => ['revenue', 'expense'].includes(a.type) && bal.get(a.id)).map(a => ({ account: a.id, amount: money(this.b.signed(a, bal.get(a.id))) }));
  }

  // Budget vs actual for a period inside one fiscal year.
  report({ year, from, to, entity }) {
    // Without a year, the fiscal year that contains the end date (or today).
    if (!year) { const d = to || today(); year = d.slice(0, 4); if (d < this.fiscal(year).from) year = String(Number(year) - 1); }
    year = String(year);
    const fy = this.fiscal(year);
    from = from && from >= fy.from ? from : fy.from;
    to = to && to <= fy.to ? to : fy.to;
    // A year that has not started yet is shown in full, as its plan.
    if (to < from) to = fy.to;
    // One entity's budget, or with no entity chosen every entity's budget added together, to match the books it is set against.
    const budget = entity ? this.get(year, entity) : (() => {
      const all = this.list().filter(x => String(x.year) === year);
      if (!all.length) return null;
      const sum = new Map();
      for (const b of all) for (const l of b.lines) sum.set(l.account, (sum.get(l.account) || 0) + cents(l.amount));
      return { lines: [...sum].map(([account, c]) => ({ account, amount: money(c) })) };
    })();
    // Months covered, counting part of a month by its days: January to June is exactly 6.
    let months = 0;
    for (let d = from.slice(0, 7); d <= to.slice(0, 7);) {
      const [y, mo] = d.split('-').map(Number);
      const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
      const first = d === from.slice(0, 7) ? Number(from.slice(8)) : 1;
      const last = d === to.slice(0, 7) ? Number(to.slice(8)) : days;
      months += (last - first + 1) / days;
      d = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
    }
    const share = Math.min(1, Math.max(0, months / 12));
    const bal = this.b.balances({ from, to, entity: entity || undefined });
    const planned = new Map((budget?.lines || []).map(l => [l.account, l.amount]));
    const rows = this.b.accounts().filter(a => ['revenue', 'expense'].includes(a.type) && (planned.has(a.id) || bal.get(a.id))).map(a => {
      const annual = planned.get(a.id) || 0;
      const budgetC = Math.round(cents(annual) * share);
      const actualC = this.b.signed(a, bal.get(a.id) || 0);
      // Favorable: more revenue or less expense than budgeted.
      const varC = a.type === 'revenue' ? actualC - budgetC : budgetC - actualC;
      return { account: a.id, code: a.code, name: a.name, type: a.type, group: a.group || '', annual, budget: money(budgetC), actual: money(actualC), variance: money(varC), used: budgetC ? Math.round(actualC / budgetC * 100) : null };
    });
    const tot = t => { const r = rows.filter(x => x.type === t); return { budget: money(r.reduce((s, x) => s + cents(x.budget), 0)), actual: money(r.reduce((s, x) => s + cents(x.actual), 0)), annual: money(r.reduce((s, x) => s + cents(x.annual), 0)) }; };
    const rev = tot('revenue'), exp = tot('expense');
    return { year, from, to, entity: entity || '', hasBudget: !!budget, share: Math.round(share * 100), rows, revenue: rev, expense: exp,
      net: { budget: money(cents(rev.budget) - cents(exp.budget)), actual: money(cents(rev.actual) - cents(exp.actual)) } };
  }

  // ---------- year-end close ----------
  closed() { return this.s.readSettings().closed_through || ''; }

  close(year) {
    year = String(year || '');
    if (!/^\d{4}$/.test(year)) fail('Choose the year to close.');
    const { from, to } = this.fiscal(year);
    if (to >= today()) fail(`The ${year} fiscal year has not ended yet (it ends ${to}).`);
    const was = this.closed();
    if (was && was >= to) fail(`The books are already closed through ${was}.`);
    if (was && addDays(was, 1) < from) fail(`Close the earlier years first: the books are closed through ${was}.`);
    const tb = this.b.trialBalance({ to });
    if (cents(tb.totalDebit) !== cents(tb.totalCredit)) fail('The trial balance is out of balance. Fix it before closing.');
    const act = this.b.activities({ from, to });
    const funds = this.b.fundBalances({ to });
    const s = this.s.readSettings();
    const sym = s.currency_symbol || '$';
    const m = v => `${v < 0 ? '-' : ''}${sym}${Math.abs(v).toFixed(2)}`;
    const body = `# Year-end close ${year}\n\nFiscal year ${from} to ${to}, closed ${today()}. Nothing dated on or before ${to} can be added, edited or voided unless the year is reopened.\n\n`
      + `| | Amount |\n|---|---:|\n| Revenue | ${m(act.revenue.total)} |\n| Expenses | ${m(act.expense.total)} |\n| **Change in net assets** | **${m(act.change)}** |\n\n`
      + `## By fund\n\n| Fund | Change this year | Balance at year end |\n|---|---:|---:|\n${funds.map(f => { const y = act.byFund.find(x => x.id === f.id); return `| ${f.name} | ${m(y ? y.change : 0)} | ${m(f.balance)} |`; }).join('\n')}\n\n`
      + (act.byEntity.length > 1 ? `## By entity\n\n| Entity | Change this year |\n|---|---:|\n${act.byEntity.map(e => `| ${e.name} | ${m(e.change)} |`).join('\n')}\n` : '');
    this.s.save('Reports', { id: `year-end-close-${year}`, kind: 'year-end-close', year, closed: today(), tags: ['church-cms/report'] }, `Year-End Close ${year}.md`, body);
    this.s.writeSettings({ ...s, closed_through: to });
    return { closed_through: to };
  }

  // Reopen the latest closed year.
  reopen() {
    const was = this.closed();
    if (!was) fail('No year is closed.');
    const s = this.s.readSettings();
    const start = s.fiscal_year_start || '01-01';
    const lastStart = `${was.slice(0, 4)}-${start}` <= was ? `${was.slice(0, 4)}-${start}` : `${Number(was.slice(0, 4)) - 1}-${start}`;
    const prev = addDays(lastStart, -1);
    const earlier = this.s.list('Reports').some(r => r.kind === 'year-end-close' && this.fiscal(r.year).to === prev);
    this.s.writeSettings({ ...s, closed_through: earlier ? prev : '' });
    return { closed_through: earlier ? prev : '' };
  }
}

module.exports = { Budgets, FOLDER };
