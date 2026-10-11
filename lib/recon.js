// Bank reconciliation: match the books against the bank's statement each month.
// A reconciliation is a note for one bank account and statement date. It lists the journal lines that cleared
// the bank (by entry and line number) and, when a statement CSV is imported, the statement's own lines with the
// journal line each one matched. It is finished only when the cleared balance equals the statement's ending
// balance; finished reconciliations are what mark lines as cleared for the next one.
const { fileSafe } = require('./store');
const { BookError, cents, money, today } = require('./books');

const FOLDER = 'Bank Reconciliations';
const fail = msg => { throw new BookError(msg); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const esc = s => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const dayDiff = (a, b) => Math.abs((Date.parse(a) - Date.parse(b)) / 86400000);

// Dates as banks write them: 2026-10-05, 10/05/2026, 10/5/26, 2026/10/05.
function parseDate(s) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; }
  return '';
}
// Amounts as banks write them: 1,234.56  -45.00  (45.00)  $45.00
function parseAmount(s) {
  s = String(s ?? '').trim();
  if (!s) return null;
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s.replace(/[$\s]/g, '')) || /\bDR\b/i.test(s);
  const n = Number(s.replace(/[^0-9.]/g, ''));
  if (isNaN(n)) return null;
  return neg ? -n : n;
}

class Recon {
  constructor(store, books) { this.s = store; this.b = books; }

  list() {
    return this.s.list(FOLDER).map(r => ({ ...r, entity: r.entity || '', status: r.status || 'in progress', cleared: (r.cleared || []).map(String), statement: r.statement || [] }))
      .sort((a, b) => (b.statement_date + b.id).localeCompare(a.statement_date + a.id));
  }
  get(id) { return this.list().find(r => r.id === String(id)); }

  // Reconciliations of the same bank account (and entity, when one is chosen), oldest first.
  sameBank(r) { return this.list().filter(x => x.account === r.account && x.entity === r.entity).reverse(); }

  // The bank account's posted journal lines up to the statement date, each with a key "entry#line".
  bankLines(r) {
    const out = [];
    for (const j of this.b.journal()) {
      if (j.status === 'void' || j.date > r.statement_date) continue;
      j.lines.forEach((l, i) => {
        if (l.account !== r.account || (r.entity && l.entity !== r.entity)) return;
        out.push({ key: `${j.id}#${i}`, date: j.date, entry: j.id, memo: l.memo || j.memo, reference: j.reference || '', source: j.source, amount: money(cents(l.debit) - cents(l.credit)) });
      });
    }
    return out;
  }

  // Everything the reconciliation screen needs: lines still to clear, totals and the difference.
  detail(id) {
    const r = this.get(id);
    if (!r) fail('Reconciliation not found.');
    const before = new Set(this.sameBank(r).filter(x => x.id !== r.id && x.status === 'finished' && x.statement_date <= r.statement_date).flatMap(x => x.cleared));
    const mine = new Set(r.cleared);
    const lines = this.bankLines(r);
    const earlierC = lines.filter(l => before.has(l.key)).reduce((t, l) => t + cents(l.amount), 0);
    const open = lines.filter(l => !before.has(l.key)).map(l => ({ ...l, cleared: mine.has(l.key) }));
    const clearedC = earlierC + open.filter(l => l.cleared).reduce((t, l) => t + cents(l.amount), 0);
    const bookC = lines.reduce((t, l) => t + cents(l.amount), 0);
    const diffC = cents(r.statement_balance) - clearedC;
    // The previous finished statement's balance should still equal what was cleared then; if not, a cleared entry changed.
    const prev = this.sameBank(r).filter(x => x.id !== r.id && x.status === 'finished' && x.statement_date < r.statement_date).pop();
    const warning = prev && cents(prev.statement_balance) !== earlierC
      ? `Entries cleared on the ${prev.statement_date} statement were changed or voided since then: they now total ${money(earlierC).toFixed(2)}, not ${money(cents(prev.statement_balance)).toFixed(2)}. Check those entries in the journal.` : '';
    const account = this.b.account(r.account);
    return {
      ...r, account_name: account ? `${account.code} ${account.name}` : r.account,
      opening: money(earlierC), cleared_balance: money(clearedC), book_balance: money(bookC), difference: money(diffC),
      outstanding: money(bookC - clearedC), lines: open, warning,
      unmatched: r.statement.filter(x => !x.match).length,
    };
  }

  start(input) {
    const account = this.b.account(input.account);
    if (!account || account.role !== 'bank') fail('Choose a bank account.');
    if (!isDate(input.statement_date)) fail('Enter the statement ending date.');
    if (input.statement_balance === '' || input.statement_balance === undefined || isNaN(Number(input.statement_balance))) fail("Enter the statement's ending balance.");
    const entity = input.entity ? String(input.entity) : '';
    if (entity && entity !== 'main' && !this.b.entity(entity)) fail('Unknown entity.');
    const r = { account: account.id, entity, statement_date: input.statement_date, statement_balance: money(cents(input.statement_balance)) };
    if (this.sameBank(r).some(x => x.status !== 'finished')) fail('Finish or delete the reconciliation already in progress for this account first.');
    const last = this.sameBank(r).pop();
    if (last && last.statement_date >= r.statement_date) fail(`This account is reconciled through ${last.statement_date}. Choose a later statement date.`);
    const id = `${account.code} ${entity ? (entity === 'main' ? 'church' : entity) + ' ' : ''}${r.statement_date}`;
    return this.write({ id, ...r, status: 'in progress', cleared: [], statement: [], created: new Date().toISOString() });
  }

  // Change the statement date or balance, or which lines are cleared.
  update(id, input) {
    const r = this.get(id);
    if (!r) fail('Reconciliation not found.');
    if (r.status === 'finished') fail('This reconciliation is finished. Reopen it to make changes.');
    if (input.statement_date !== undefined) { if (!isDate(input.statement_date)) fail('Enter the statement ending date.'); r.statement_date = input.statement_date; }
    if (input.statement_balance !== undefined) { if (isNaN(Number(input.statement_balance))) fail('Enter the ending balance.'); r.statement_balance = money(cents(input.statement_balance)); }
    if (Array.isArray(input.cleared)) {
      const keys = new Set(this.bankLines(r).map(l => l.key));
      r.cleared = [...new Set(input.cleared.map(String))].filter(k => keys.has(k));
    }
    this.write(r);
    return this.detail(r.id);
  }

  // Read the bank's statement CSV, keep its lines and match each to an uncleared journal line with the same
  // amount, dated within ten days (the closest date wins). Matched lines are marked cleared.
  importStatement(id, rows) {
    const r = this.get(id);
    if (!r) fail('Reconciliation not found.');
    if (r.status === 'finished') fail('This reconciliation is finished. Reopen it to import.');
    if (!rows.length) fail('That file has no rows. Download the statement from your bank as CSV.');
    const cols = Object.keys(rows[0]);
    const find = re => cols.find(c => re.test(c));
    const dateCol = find(/date/) || find(/posted/);
    const descCol = find(/desc|memo|payee|name|details|narrative|transaction/) || '';
    const amountCol = find(/^amount$/) || find(/amount/);
    const outCol = find(/debit|withdraw|payment|^out|paid_out|money_out/);
    const inCol = find(/credit|deposit|^in$|paid_in|money_in/);
    const refCol = find(/check|cheque|ref|number/) || '';
    if (!dateCol || (!amountCol && !outCol && !inCol)) fail(`Could not find the date and amount columns. The file's columns are: ${cols.join(', ')}.`);
    const lines = [];
    for (const row of rows) {
      const date = parseDate(row[dateCol]);
      if (!date) continue;
      let amount;
      if (outCol || inCol) amount = (parseAmount(inCol ? row[inCol] : '') || 0) - Math.abs(parseAmount(outCol ? row[outCol] : '') || 0);
      if ((!outCol && !inCol) || (amount === 0 && amountCol)) amount = parseAmount(row[amountCol]) || 0;
      if (!amount) continue;
      lines.push({ date, description: String(row[descCol] || '').slice(0, 200), reference: String(row[refCol] || ''), amount: money(cents(amount)), match: '' });
    }
    if (!lines.length) fail('No dated amounts were found in that file.');
    // Lines already imported (same date, amount and description) are not added twice.
    const have = new Set(r.statement.map(x => `${x.date}|${x.amount}|${x.description}`));
    const fresh = lines.filter(x => !have.has(`${x.date}|${x.amount}|${x.description}`));
    r.statement = [...r.statement, ...fresh].sort((a, b) => a.date.localeCompare(b.date));
    const last = r.statement.reduce((m, x) => (x.date > m ? x.date : m), r.statement_date);
    if (last > r.statement_date) r.statement_date = last;
    this.autoMatch(r);
    this.write(r);
    return { ...this.detail(r.id), imported: fresh.length, skipped: lines.length - fresh.length };
  }

  autoMatch(r) {
    const before = new Set(this.sameBank(r).filter(x => x.id !== r.id && x.status === 'finished').flatMap(x => x.cleared));
    const used = new Set(r.statement.map(x => x.match).filter(Boolean));
    const free = this.bankLines(r).filter(l => !before.has(l.key) && !used.has(l.key));
    for (const x of r.statement) {
      if (x.match) continue;
      const best = free.filter(l => !used.has(l.key) && cents(l.amount) === cents(x.amount) && dayDiff(l.date, x.date) <= 10)
        .sort((a, b) => dayDiff(a.date, x.date) - dayDiff(b.date, x.date))[0];
      if (best) { x.match = best.key; used.add(best.key); }
    }
    r.cleared = [...new Set([...r.cleared, ...r.statement.map(x => x.match).filter(Boolean)])];
  }

  // Match one statement line by hand, or clear its match.
  match(id, index, key) {
    const r = this.get(id);
    if (!r) fail('Reconciliation not found.');
    if (r.status === 'finished') fail('This reconciliation is finished. Reopen it to make changes.');
    const x = r.statement[Number(index)];
    if (!x) fail('Statement line not found.');
    if (key) {
      const line = this.bankLines(r).find(l => l.key === key);
      if (!line) fail('That journal line is not on this bank account.');
      if (cents(line.amount) !== cents(x.amount)) fail(`The amounts differ: the statement shows ${x.amount.toFixed(2)}, the journal ${line.amount.toFixed(2)}.`);
      for (const o of r.statement) if (o.match === key) o.match = '';
      x.match = key;
      r.cleared = [...new Set([...r.cleared, key])];
    } else {
      r.cleared = r.cleared.filter(k => k !== x.match);
      x.match = '';
    }
    this.write(r);
    return this.detail(r.id);
  }

  // Book a statement line that is missing from the journal (a bank fee, interest, an automatic payment):
  // the bank account against the account chosen, then match and clear it.
  addEntry(id, index, input) {
    const r = this.get(id);
    if (!r) fail('Reconciliation not found.');
    if (r.status === 'finished') fail('This reconciliation is finished. Reopen it to make changes.');
    const x = r.statement[Number(index)];
    if (!x) fail('Statement line not found.');
    if (x.match) fail('That statement line is already matched.');
    const other = this.b.account(input.account);
    if (!other) fail('Choose the account for this line, such as Bank Fees or Interest Income.');
    if (other.id === r.account) fail('Choose an account other than the bank account.');
    const amountC = Math.abs(cents(x.amount));
    const entity = r.entity || 'main';
    const base = { fund: input.fund || '', entity, program: input.program || '', memo: x.description };
    const lines = x.amount > 0
      ? [{ ...base, account: r.account, debit: money(amountC), credit: 0 }, { ...base, account: other.id, debit: 0, credit: money(amountC) }]
      : [{ ...base, account: other.id, debit: money(amountC), credit: 0 }, { ...base, account: r.account, debit: 0, credit: money(amountC) }];
    const e = this.b.saveEntry({ date: x.date, memo: input.memo || x.description || 'Bank statement item', reference: x.reference || '', lines, source: 'bank reconciliation', source_id: r.id }, null, { allowSystem: true });
    const key = `${e.id}#${x.amount > 0 ? 0 : 1}`;
    x.match = key;
    r.cleared = [...new Set([...r.cleared, key])];
    this.write(r);
    return this.detail(r.id);
  }

  finish(id) {
    const d = this.detail(id);
    if (d.status === 'finished') return d;
    if (cents(d.difference) !== 0) fail(`The difference is ${d.difference.toFixed(2)}. Clear or add items until it is 0.00.`);
    const r = this.get(id);
    this.write({ ...r, status: 'finished', finished: today() });
    return this.detail(id);
  }

  // Only the latest reconciliation of an account can be reopened, so earlier ones stay as the bank saw them.
  reopen(id) {
    const r = this.get(id);
    if (!r) fail('Reconciliation not found.');
    const later = this.sameBank(r).filter(x => x.statement_date > r.statement_date);
    if (later.length) fail(`Reopen the ${later[later.length - 1].statement_date} reconciliation first; only the latest one can be reopened.`);
    this.write({ ...r, status: 'in progress', finished: '' });
    return this.detail(id);
  }

  remove(id) {
    const r = this.get(id);
    if (!r) fail('Reconciliation not found.');
    if (r.status === 'finished') fail('Reopen this reconciliation before deleting it.');
    this.s.remove(FOLDER, r.id);
  }

  // The note: a reconciliation report anyone can read in Obsidian.
  write(r) {
    const saved = this.s.save(FOLDER, { ...r, tags: ['church-cms/reconciliation'] }, `${fileSafe(r.id)}.md`, '');
    const d = this.detail(r.id);
    const sym = this.s.readSettings().currency_symbol || '$';
    const m = v => `${v < 0 ? '-' : ''}${sym}${Math.abs(v).toFixed(2)}`;
    const out = d.lines.filter(l => !l.cleared);
    const body = `# Bank reconciliation: ${d.account_name}, ${d.statement_date}\n\n${d.status === 'finished' ? `**Finished** ${d.finished || ''}` : '**In progress**'}${d.entity ? ` · Entity: ${d.entity === 'main' ? 'church' : esc(this.b.entity(d.entity)?.name || d.entity)}` : ''}\n\n`
      + `| | Amount |\n|---|---:|\n| Cleared at the last reconciliation | ${m(d.opening)} |\n| Cleared on this statement | ${m(d.cleared_balance - d.opening)} |\n| **Cleared balance** | **${m(d.cleared_balance)}** |\n| Statement ending balance | ${m(d.statement_balance)} |\n| **Difference** | **${m(d.difference)}** |\n| Not yet cleared (outstanding) | ${m(d.outstanding)} |\n| Book balance on ${d.statement_date} | ${m(d.book_balance)} |\n\n`
      + (d.warning ? `> [!warning]\n> ${esc(d.warning)}\n\n` : '')
      + `## Outstanding items\n\n${out.length ? `| Date | Entry | Memo | Amount |\n|---|---|---|---:|\n${out.map(l => `| ${l.date} | [[${l.entry}]] | ${esc(l.memo)} | ${m(l.amount)} |`).join('\n')}` : 'None.'}\n\n`
      + `## Cleared on this statement\n\n${d.lines.filter(l => l.cleared).map(l => `- ${l.date} [[${l.entry}]] ${esc(l.memo)}: ${m(l.amount)}`).join('\n') || 'None.'}\n`
      + (d.statement.length ? `\n## Bank statement lines\n\n| Date | Description | Amount | Matched |\n|---|---|---:|---|\n${d.statement.map(x => `| ${x.date} | ${esc(x.description)} | ${m(x.amount)} | ${x.match ? `[[${x.match.split('#')[0]}]]` : 'not in the books'} |`).join('\n')}\n` : '');
    return this.s.save(FOLDER, { ...saved, tags: ['church-cms/reconciliation'] }, `${fileSafe(r.id)}.md`, body);
  }
}

module.exports = { Recon, FOLDER, parseDate, parseAmount };
