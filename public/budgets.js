// DRMA™ budgets for the whole books, budget vs actual, and the year-end close.
// Shares helpers and state (S) with app.js and modules.js.

let budTab = 'report';
views.budgets = async () => {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const year = q.get('year') || S.today.slice(0, 4), entity = WS() === 'main' ? q.get('entity') || 'main' : WS();
  const d = await get(`/api/budgets?year=${year}&entity=${encodeURIComponent(entity)}`);
  const go = (y, e) => { location.hash = `#/budgets?year=${y}&entity=${encodeURIComponent(e)}`; };
  window.budGo = go;
  main(`<h1>Budgets and Year-End<span class="grow"></span><button onclick="window.print()">Print</button></h1>
    <div class="panel row no-print"><label class="fit">Fiscal year<select onchange="budGo(this.value, '${esc(entity)}')">${[0, 1, 2, 3].map(i => Number(S.today.slice(0, 4)) + 1 - i).map(y => `<option ${String(y) === year ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
      ${hasEntities() ? `<label>Entity<select onchange="budGo('${year}', this.value)">${viewEntityOptions(entity)}</select></label>` : ''}
      <div class="muted fit">${esc(d.fiscal.from)} to ${esc(d.fiscal.to)}${d.closed_through ? ` · Books closed through ${esc(d.closed_through)}` : ''}</div></div>
    ${tabs('btabs', [['report', 'Budget vs actual'], ['edit', 'Edit budget'], ['close', 'Year-end close']], budTab)}<div id="bout"></div>`);
  const draw = async k => {
    budTab = k;
    if (k === 'report') {
      const to = S.today < d.fiscal.to ? S.today : d.fiscal.to;
      const full = q.get('full') === '1';
      const r = await get(`/api/budgets/report?year=${year}&entity=${encodeURIComponent(entity)}${full ? '' : '&to=' + to}`);
      const row = x => `<tr><td class="indent">${esc(x.code)} ${esc(x.name)}</td><td class="n">${money(x.annual)}</td><td class="n">${money(x.budget)}</td><td class="n">${money(x.actual)}</td><td class="n ${x.variance < 0 ? 'bad' : 'good'}">${money(x.variance)}</td><td class="n">${x.used === null ? '' : x.used + '%'}</td></tr>`;
      const sect = (t, label) => `<tr class="sub"><td colspan="6">${label}</td></tr>${r.rows.filter(x => x.type === t).map(row).join('')}<tr class="total"><td>Total ${label.toLowerCase()}</td><td class="n">${money(r[t].annual)}</td><td class="n">${money(r[t].budget)}</td><td class="n">${money(r[t].actual)}</td><td></td><td></td></tr>`;
      $('#bout').innerHTML = `${r.hasBudget ? '' : '<p class="warn">No budget for this year yet. Open Edit budget to enter one, or start from last year\'s actuals.</p>'}
        <p class="muted">${esc(r.from)} to ${esc(r.to)}: ${r.share}% of the year, so each annual budget is counted at ${r.share}%. <a href="#/budgets?year=${year}&entity=${encodeURIComponent(entity)}${full ? '' : '&full=1'}">${full ? 'Show year to date' : 'Show the full year'}</a>. A positive variance is favorable: more revenue or less expense than planned.</p>
        <table><tr><th>Account</th><th class="n">Annual budget</th><th class="n">Budget for period</th><th class="n">Actual</th><th class="n">Variance</th><th class="n">Used</th></tr>
        ${sect('revenue', 'Revenue')}${sect('expense', 'Expenses')}
        <tr class="total"><td>Surplus (deficit)</td><td></td><td class="n">${money(r.net.budget)}</td><td class="n">${money(r.net.actual)}</td><td class="n">${money(r.net.actual - r.net.budget)}</td><td></td></tr></table>`;
    } else if (k === 'edit') {
      const have = new Map((d.budget?.lines || []).map(l => [l.account, l.amount]));
      const last = new Map(d.lastYear.map(l => [l.account, l.amount]));
      const accts = S.accounts.filter(a => ['revenue', 'expense'].includes(a.type) && (a.active || have.has(a.id)));
      $('#bout').innerHTML = `<form id="bf"><p class="muted">Enter the annual amount for each account; leave the rest blank. The budget is saved as a note${S.config.layout === 'numbered' && entity === 'main' ? ' in 467. BUDGETS AND FINANCIAL REPORTS' : ''}.</p>
        <div class="actions"><button type="button" onclick="budFill(1)">Fill from ${Number(year) - 1} actuals</button><button type="button" onclick="budFill(1.03)">${Number(year) - 1} actuals + 3%</button><button class="primary">Save budget</button></div>
        <table><tr><th>Account</th><th class="n">${Number(year) - 1} actual</th><th class="n">${year} budget</th></tr>
        ${['revenue', 'expense'].map(t => `<tr class="sub"><td colspan="3">${t === 'revenue' ? 'Revenue' : 'Expenses'}</td></tr>${accts.filter(a => a.type === t).map(a => `<tr><td class="indent">${esc(a.code)} ${esc(a.name)}</td><td class="n muted">${last.has(a.id) ? money(last.get(a.id)) : ''}</td>
          <td class="n"><input type="number" step="0.01" style="width:130px;text-align:right" name="a:${esc(a.id)}" data-last="${last.get(a.id) || ''}" value="${have.has(a.id) ? have.get(a.id) : ''}"></td></tr>`).join('')}`).join('')}
        <tr class="total"><td>Surplus (deficit)</td><td></td><td class="n" id="bnet"></td></tr></table></form>`;
      const f = $('#bf');
      const net = () => { let v = 0; for (const a of accts) v += (Number(f.elements['a:' + a.id].value) || 0) * (a.type === 'revenue' ? 1 : -1); $('#bnet').textContent = money(v); };
      f.addEventListener('input', net); net();
      window.budFill = k => { for (const a of accts) { const el = f.elements['a:' + a.id]; if (el.dataset.last) el.value = (Math.round(Number(el.dataset.last) * k * 100) / 100).toFixed(2); } net(); };
      f.onsubmit = async e => { e.preventDefault(); const lines = accts.map(a => ({ account: a.id, amount: f.elements['a:' + a.id].value })).filter(l => l.amount); await act(() => post('/api/budgets', { year, entity, lines }), 'Budget saved'); budTab = 'report'; render(); };
    } else {
      const prev = String(Number(S.today.slice(0, 4)) - 1);
      $('#bout').innerHTML = `<div class="panel"><p>${d.closed_through ? `The books are <strong>closed through ${esc(d.closed_through)}</strong>. Nothing dated on or before that day can be added, edited or voided.` : 'No year has been closed yet.'}</p>
        <p class="muted">Closing a year locks it once the year's work is done (giving statements sent, bank reconciled, 990 or other returns filed). Revenue and expenses roll into net assets on their own: the Statement of Financial Position adds every year's change. A closing note with the year's results by fund is saved with the reports.</p>
        <div class="actions"><button class="primary" onclick="closeYear()">Close a fiscal year…</button>${d.closed_through ? '<button class="danger" onclick="reopenYear()">Reopen the last closed year</button>' : ''}</div></div>`;
      window.closeYear = async () => { const y = prompt('Close which fiscal year? (the year it starts in)', prev); if (!y) return; if (!confirm(`Close ${y}? Entries dated in it will be locked.`)) return; await act(() => post('/api/close', { year: y }), `${y} closed`); render(); };
      window.reopenYear = async () => { if (!confirm('Reopen the last closed year? Its entries can be changed again; the change is recorded in the audit log.')) return; await act(() => post('/api/close/reopen'), 'Reopened'); render(); };
    }
  };
  $('#btabs').querySelectorAll('a').forEach(a => a.onclick = () => { $('#btabs').querySelectorAll('a').forEach(x => x.classList.toggle('on', x === a)); draw(a.dataset.k); });
  draw(budTab);
};
