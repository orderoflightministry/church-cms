// Case management: matters (causes and cases), docket entries, calendar,
// time and expense entries billed through the existing invoices, and a
// client trust ledger kept separately for each matter.
// Every record is a vault note; money moves through Books like giving does.
const { fileSafe } = require('./store');
const { BookError, cents, money, today } = require('./books');

const fail = msg => { throw new BookError(msg); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const isTime = s => /^\d{2}:\d{2}$/.test(String(s || ''));
const esc = s => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const str = v => String(v ?? '').trim();
const MATTER_STATUSES = ['open', 'pending', 'closed'];
const NOTES_HEAD = '\n## Notes\n';

class Legal {
  constructor(store, books) { this.s = store; this.b = books; }

  settings() { return this.s.readSettings(); }
  sym() { return this.settings().currency_symbol || '$'; }

  // Generated notes are rewritten on every save, but anything written under
  // "## Notes" in Obsidian is carried over unchanged.
  keepNotes(existing, body) {
    const old = existing?._body || '';
    const i = old.indexOf(NOTES_HEAD);
    return body + (i >= 0 ? old.slice(i) : `${NOTES_HEAD}\n`);
  }

  // ---------- matters ----------
  matters() {
    return this.s.list('Matters').map(m => ({
      ...m, status: m.status || 'open', entity: m.entity || 'main', client: m.client ? String(m.client) : '',
      rate: Number(m.rate || 0), parties: (m.parties || []).filter(p => p && typeof p === 'object'), docket: (m.docket || []).filter(d => d && typeof d === 'object'),
    })).sort((a, b) => String(b.opened || '').localeCompare(String(a.opened || '')) || b.id.localeCompare(a.id));
  }
  matter(id) { return this.matters().find(m => m.id === String(id)); }

  writeMatter(m, existing) {
    const client = m.client ? this.b.contact(m.client) : null;
    const who = p => { const c = p.contact ? this.b.contact(p.contact) : null; return c ? this.b.link(c, c.name) : esc(p.name); };
    const docket = m.docket.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const body = `# ${m.id}: ${esc(m.title)}\n\n` +
      `Status: **${m.status}** · Kind: ${esc(m.kind)} · Opened: ${m.opened || ''}${m.closed ? ` · Closed: ${m.closed}` : ''}\n` +
      `${m.court ? `Court or tribunal: ${esc(m.court)}\n` : ''}${m.case_number ? `Case number: ${esc(m.case_number)}\n` : ''}` +
      `${client ? `Client: ${this.b.link(client, client.name, false)}\n` : ''}${m.responsible ? `Responsible: ${esc(m.responsible)}\n` : ''}` +
      `${m.description ? `\n${m.description}\n` : ''}` +
      `\n## Parties\n\n| Role | Name |\n|---|---|\n${m.parties.map(p => `| ${esc(p.role)} | ${who(p)} |`).join('\n')}\n` +
      `\n## Docket\n\n| Date | Entry | Filed by | Document |\n|---|---|---|---|\n${docket.map(d => `| ${d.date || ''} | ${esc(d.entry)} | ${esc(d.filed_by)} | ${esc(d.document)} |`).join('\n')}\n`;
    const clean = { ...m, tags: ['church-cms/matter', `church-cms/matter-${m.status}`] };
    return this.s.save('Matters', clean, `${fileSafe(`${m.id} ${m.title}`)}.md`, this.keepNotes(existing, body));
  }

  saveMatter(input, originalId) {
    const existing = originalId ? this.matter(originalId) : null;
    if (originalId && !existing) fail('Matter not found.');
    const title = str(input.title);
    if (!title) fail('Enter a title for the matter.');
    if (input.client && !this.b.contact(input.client)) fail('Unknown client.');
    const entity = input.entity && this.b.entity(input.entity) ? input.entity : 'main';
    const status = MATTER_STATUSES.includes(input.status) ? input.status : 'open';
    const opened = isDate(input.opened) ? input.opened : existing?.opened || today();
    const closed = status === 'closed' ? (isDate(input.closed) ? input.closed : existing?.closed || today()) : '';
    const parties = (Array.isArray(input.parties) ? input.parties : []).map((p, i) => {
      if (p.contact && !this.b.contact(p.contact)) fail(`Party ${i + 1}: unknown person.`);
      const name = p.contact ? this.b.contact(p.contact).name : str(p.name);
      return name ? { role: str(p.role) || 'Other', contact: p.contact ? String(p.contact) : '', name } : null;
    }).filter(Boolean);
    const rate = input.rate === '' || input.rate === undefined ? 0 : Number(input.rate);
    if (!(rate >= 0)) fail('The hourly rate cannot be negative.');
    const m = {
      id: existing ? existing.id : this.s.nextNumber('matter'), title, kind: str(input.kind) || 'Other', status,
      court: str(input.court), case_number: str(input.case_number), client: input.client ? String(input.client) : '', entity,
      responsible: str(input.responsible), rate: money(cents(rate)), opened, closed, description: String(input.description || ''),
      parties, docket: existing ? existing.docket : [],
    };
    return this.writeMatter(m, existing);
  }

  addDocket(id, input) {
    const m = this.matter(id);
    if (!m) fail('Matter not found.');
    if (!isDate(input.date)) fail('Enter the date of the docket entry.');
    if (!str(input.entry)) fail('Describe the docket entry.');
    const next = m.docket.reduce((n, d) => Math.max(n, Number(String(d.id).replace(/\D/g, '')) || 0), 0) + 1;
    const d = { id: `D${next}`, date: input.date, entry: str(input.entry), filed_by: str(input.filed_by), document: str(input.document) };
    return this.writeMatter({ ...m, docket: [...m.docket, d] }, m);
  }

  deleteDocket(id, docketId) {
    const m = this.matter(id);
    if (!m) fail('Matter not found.');
    if (!m.docket.some(d => d.id === docketId)) fail('Docket entry not found.');
    return this.writeMatter({ ...m, docket: m.docket.filter(d => d.id !== docketId) }, m);
  }

  deleteMatter(id) {
    const m = this.matter(id);
    if (!m) fail('Matter not found.');
    if (this.timeEntries({ matter: id }).length) fail('This matter has time or expense entries. Close it instead.');
    if (this.trustTransactions({ matter: id }).length) fail('This matter has trust transactions. Close it instead.');
    if (this.events({ matter: id }).length) fail('This matter has calendar events. Delete them first or close the matter.');
    this.s.remove('Matters', id);
  }

  // One matter with everything attached to it, for the matter page.
  matterDetail(id) {
    const m = this.matter(id);
    if (!m) fail('Matter not found.');
    const time = this.timeEntries({ matter: id });
    const invoices = this.b.invoices().filter(i => i.reference === m.id || time.some(t => t.invoice === i.id));
    const unbilled = time.filter(t => t.billable && t.status === 'unbilled');
    return {
      matter: m, time, invoices, events: this.events({ matter: id }), trust: this.trustTransactions({ matter: id }),
      totals: {
        hours: Math.round(time.filter(t => t.kind === 'time').reduce((s, t) => s + t.hours, 0) * 100) / 100,
        unbilled: money(unbilled.reduce((s, t) => s + cents(t.amount), 0)),
        billed: money(invoices.filter(i => i.status !== 'void').reduce((s, i) => s + cents(i.total), 0)),
        outstanding: money(invoices.filter(i => i.status !== 'void' && i.status !== 'draft').reduce((s, i) => s + cents(i.balance), 0)),
        trust: money(this.trustBalance(id)),
      },
    };
  }

  // ---------- time and expenses ----------
  timeEntries({ matter, from, to, status } = {}) {
    const invoices = new Map(this.b.invoices().map(i => [i.id, i]));
    return this.s.list('Time').map(t => {
      const kind = t.kind === 'expense' ? 'expense' : 'time';
      const hours = Number(t.hours || 0), rate = Number(t.rate || 0);
      const amount = kind === 'time' ? money(Math.round(hours * cents(rate))) : Number(t.amount || 0);
      const inv = t.invoice ? invoices.get(String(t.invoice)) : null;
      // An entry counts as billed while its invoice exists and is not void, so voiding or deleting the invoice frees it again.
      const billed = !!inv && inv.status !== 'void';
      return { ...t, kind, matter: String(t.matter || ''), hours, rate, amount, billable: t.billable !== false, invoice: billed ? inv.id : '', status: billed ? 'billed' : 'unbilled' };
    }).filter(t => (!matter || t.matter === String(matter)) && (!from || t.date >= from) && (!to || t.date <= to) && (!status || t.status === status))
      .sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  }
  timeEntry(id) { return this.timeEntries().find(t => t.id === String(id)); }

  writeTime(t, existing) {
    const m = this.matter(t.matter);
    const sym = this.sym();
    const body = `# ${t.id}: ${esc(t.description)}\n\nMatter: ${m ? this.b.link(m, `${m.id} ${m.title}`, false) : t.matter} · Date: ${t.date}\n` +
      (t.kind === 'time' ? `Hours: ${t.hours} at ${sym}${Number(t.rate).toFixed(2)}` : `Expense: ${sym}${Number(t.amount).toFixed(2)}`) +
      `${t.timekeeper ? ` · By: ${esc(t.timekeeper)}` : ''} · ${t.billable ? 'Billable' : 'Not billable'}${t.invoice ? ` · Billed on ${t.invoice}` : ''}\n`;
    const clean = { ...t }; delete clean.status;
    return this.s.save('Time', { ...clean, tags: ['church-cms/time'] }, `${t.date.slice(0, 4)}/${fileSafe(t.id)}.md`, this.keepNotes(existing, body));
  }

  saveTime(input, originalId) {
    const existing = originalId ? this.timeEntry(originalId) : null;
    if (originalId && !existing) fail('Entry not found.');
    if (existing && existing.status === 'billed') fail('This entry has been billed. Void the invoice first to change it.');
    const m = this.matter(input.matter);
    if (!m) fail('Choose the matter.');
    if (!isDate(input.date)) fail('Enter the date.');
    const description = str(input.description);
    if (!description) fail('Describe the work or expense.');
    const kind = input.kind === 'expense' ? 'expense' : 'time';
    const t = { id: existing ? existing.id : this.s.nextNumber('time'), kind, matter: m.id, date: input.date, description,
      timekeeper: str(input.timekeeper), billable: input.billable !== false && input.billable !== 'false', invoice: existing?.invoice || '' };
    if (kind === 'time') {
      const hours = Number(input.hours);
      if (!(hours > 0)) fail('Enter the hours worked.');
      const rate = input.rate === '' || input.rate === undefined ? (m.rate || Number(this.settings().default_hourly_rate || 0)) : Number(input.rate);
      if (!(rate >= 0)) fail('The rate cannot be negative.');
      Object.assign(t, { hours: Math.round(hours * 100) / 100, rate: money(cents(rate)), amount: 0 });
    } else {
      if (cents(input.amount) <= 0) fail('Enter the expense amount.');
      Object.assign(t, { hours: 0, rate: 0, amount: money(cents(input.amount)) });
    }
    return this.writeTime(t, existing);
  }

  deleteTime(id) {
    const t = this.timeEntry(id);
    if (!t) fail('Entry not found.');
    if (t.status === 'billed') fail('This entry has been billed. Void the invoice first.');
    this.s.remove('Time', id);
  }

  // Turn a matter's unbilled, billable entries into a draft invoice to the client.
  billMatter(id, input = {}) {
    const m = this.matter(id);
    if (!m) fail('Matter not found.');
    if (!m.client) fail('Set the client on the matter before billing it.');
    const s = this.settings();
    const fee = this.b.account(s.fee_account), exp = this.b.account(s.expense_account);
    if (!fee || fee.type !== 'revenue') fail('Choose the revenue account for fees in Settings (Case management).');
    if (!exp || exp.type !== 'revenue') fail('Choose the revenue account for reimbursed expenses in Settings (Case management).');
    const pick = Array.isArray(input.entries) && input.entries.length ? new Set(input.entries.map(String)) : null;
    const entries = this.timeEntries({ matter: id }).filter(t => t.billable && t.status === 'unbilled' && (!pick || pick.has(t.id)))
      .sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id));
    if (!entries.length) fail('There are no unbilled, billable entries on this matter.');
    const lines = entries.map(t => t.kind === 'time'
      ? { description: `${t.date} ${t.timekeeper ? t.timekeeper + ': ' : ''}${t.description} (${t.id})`, qty: t.hours, rate: t.rate, account: fee.id }
      : { description: `${t.date} Expense: ${t.description} (${t.id})`, qty: 1, rate: t.amount, account: exp.id });
    const date = isDate(input.date) ? input.date : today();
    const inv = this.b.saveDoc('invoice', { contact: m.client, entity: m.entity, date, reference: m.id,
      notes: `${m.title}${m.case_number ? ` · Case no. ${m.case_number}` : ''}`, lines });
    for (const t of entries) this.writeTime({ ...t, invoice: inv.id }, t);
    return inv;
  }

  // ---------- client trust ledger ----------
  trustAccounts() {
    const s = this.settings();
    const bank = this.b.account(s.trust_bank_account) || this.b.accounts().find(a => a.role === 'trust' && a.active);
    const liab = this.b.account(s.trust_liability_account) || this.b.accounts().find(a => a.role === 'trust_liability' && a.active);
    if (!bank || bank.type !== 'asset') fail('Choose the trust bank account in Settings (Case management).');
    if (!liab || liab.type !== 'liability') fail('Choose the trust liability account in Settings (Case management).');
    return { bank, liab };
  }

  trustTransactions({ matter, to } = {}) {
    return this.s.list('Trust').map(x => ({ ...x, matter: String(x.matter || ''), amount: Number(x.amount || 0), status: x.status || 'posted' }))
      .filter(x => (!matter || x.matter === String(matter)) && (!to || x.date <= to))
      .sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id));
  }
  trustTransaction(id) { return this.trustTransactions().find(x => x.id === String(id)); }

  // Balance held for one matter, in cents: deposits less disbursements and transfers.
  trustBalance(matter, { to, except } = {}) {
    return this.trustTransactions({ matter, to }).filter(x => x.status !== 'void' && x.id !== except)
      .reduce((s, x) => s + (x.kind === 'deposit' ? cents(x.amount) : -cents(x.amount)), 0);
  }

  writeTrust(x) {
    const m = this.matter(x.matter);
    const sym = this.sym();
    const payee = x.payee ? this.b.contact(x.payee) : null;
    const je = x.journal ? this.b.entry(x.journal) : null;
    const label = { deposit: 'Deposit to trust', disbursement: 'Disbursement from trust', transfer: 'Transfer to operating for earned fees' }[x.kind];
    const body = `# ${x.id}: ${label}\n\n${x.status === 'void' ? '**VOID**\n\n' : ''}Matter: ${m ? this.b.link(m, `${m.id} ${m.title}`, false) : x.matter} · Date: ${x.date} · Amount: ${sym}${Number(x.amount).toFixed(2)}\n` +
      `${payee ? `Payee: ${this.b.link(payee, payee.name, false)}\n` : ''}${x.invoice ? `Applied to invoice ${x.invoice}\n` : ''}${x.memo ? `Memo: ${esc(x.memo)}\n` : ''}${je ? `Posted as ${this.b.link(je, je.id, false)}\n` : ''}`;
    return this.s.save('Trust', { ...x, tags: ['church-cms/trust'] }, `${x.date.slice(0, 4)}/${fileSafe(x.id)}.md`, body);
  }

  recordTrust(input) {
    const m = this.matter(input.matter);
    if (!m) fail('Choose the matter.');
    const kind = ['deposit', 'disbursement', 'transfer'].includes(input.kind) ? input.kind : fail('Choose deposit, disbursement or transfer.');
    if (!isDate(input.date)) fail('Enter the date.');
    const amt = cents(input.amount);
    if (amt <= 0) fail('Enter a positive amount.');
    // Money held for one matter can never pay out more than that matter holds.
    if (kind !== 'deposit' && amt > this.trustBalance(m.id)) fail(`The trust balance for ${m.id} is ${money(this.trustBalance(m.id)).toFixed(2)}. A ${kind} cannot exceed it.`);
    if (input.payee && !this.b.contact(input.payee)) fail('Unknown payee.');
    const { bank, liab } = this.trustAccounts();
    const fund = this.b.defaultFund()?.id || '';
    let invoice = null, operating = null;
    if (kind === 'transfer') {
      invoice = this.b.doc('invoice', input.invoice);
      if (!invoice) fail('Choose the invoice the earned fees pay.');
      if (invoice.contact !== m.client) fail('The invoice must be to this matter\'s client.');
      if (!['open', 'partial'].includes(invoice.status)) fail('The invoice must be posted and unpaid.');
      if (amt > cents(invoice.balance)) fail(`The invoice balance is ${invoice.balance.toFixed(2)}.`);
      operating = this.b.account(input.account) || this.b.accounts().find(a => a.role === 'bank' && a.active);
      if (!operating || operating.type !== 'asset' || operating.id === bank.id) fail('Choose the operating bank account that receives the fees.');
    }
    const id = this.s.nextNumber('trust');
    const memo = `${kind === 'deposit' ? 'Trust deposit' : kind === 'disbursement' ? 'Trust disbursement' : 'Trust transfer for fees'} ${m.id}${input.memo ? ' · ' + str(input.memo) : ''}`;
    const dr = kind === 'deposit' ? bank : liab, cr = kind === 'deposit' ? liab : bank;
    const je = this.b.saveEntry({ date: input.date, memo, reference: id, source: 'trust', source_id: id, lines: [
      { account: dr.id, fund, entity: m.entity, memo, debit: money(amt), credit: 0 },
      { account: cr.id, fund, entity: m.entity, memo, debit: 0, credit: money(amt) },
    ] }, null, { allowSystem: true });
    if (invoice) this.b.payDoc('invoice', invoice.id, { date: input.date, amount: money(amt), account: operating.id, method: 'Trust transfer', reference: id, source: 'trust' });
    return this.writeTrust({ id, matter: m.id, kind, date: input.date, amount: money(amt), payee: input.payee || '', invoice: invoice?.id || '',
      memo: str(input.memo), reference: str(input.reference), journal: je.id, status: 'posted' });
  }

  voidTrust(id) {
    const x = this.trustTransaction(id);
    if (!x) fail('Trust transaction not found.');
    if (x.status === 'void') return x;
    if (x.kind === 'deposit' && this.trustBalance(x.matter, { except: x.id }) < 0) fail('Voiding this deposit would leave the matter\'s trust balance below zero.');
    // Voiding a transfer reverses both sides: the money returns to trust and the invoice's payment is voided, so the balance is owed again.
    if (x.kind === 'transfer' && x.invoice) {
      const inv = this.b.doc('invoice', x.invoice);
      const pay = inv?.payments.find(p => p.reference === x.id && p.status !== 'void');
      if (pay && inv.status !== 'void') this.b.voidPayment('invoice', inv.id, pay.journal, { fromTrust: true });
    }
    if (x.journal) this.b.voidEntry(x.journal, { allowSystem: true });
    return this.writeTrust({ ...x, status: 'void' });
  }

  // Three-way reconciliation: the matter ledgers, the trust bank account in the
  // books, the trust liability account, and the bank statement must all agree.
  trustReport({ to, statement } = {}) {
    const asOf = isDate(to) ? to : today();
    const { bank, liab } = this.trustAccounts();
    const bal = this.b.balances({ to: asOf });
    const ledgers = this.matters().map(m => ({ id: m.id, title: m.title, client: m.client, status: m.status, balance: money(this.trustBalance(m.id, { to: asOf })) }))
      .filter(r => r.balance || this.trustTransactions({ matter: r.id, to: asOf }).length);
    const ledgerC = ledgers.reduce((s, r) => s + cents(r.balance), 0);
    const bankC = bal.get(bank.id) || 0, liabC = -(bal.get(liab.id) || 0);
    const stmt = statement === undefined || statement === '' || statement === null ? null : cents(statement);
    return { asOf, bank: { code: bank.code, name: bank.name, balance: money(bankC) }, liability: { code: liab.code, name: liab.name, balance: money(liabC) },
      ledgers, ledgerTotal: money(ledgerC), statement: stmt === null ? null : money(stmt),
      negative: ledgers.filter(r => r.balance < 0).map(r => r.id),
      reconciled: ledgerC === bankC && bankC === liabC && (stmt === null || stmt === bankC) };
  }

  // ---------- calendar ----------
  events({ matter, from, to } = {}) {
    return this.s.list('Calendar').map(e => ({ ...e, matter: e.matter ? String(e.matter) : '', done: e.done === true }))
      .filter(e => (!matter || e.matter === String(matter)) && (!from || e.date >= from) && (!to || e.date <= to))
      .sort((a, b) => (a.date + (a.time || '') + a.id).localeCompare(b.date + (b.time || '') + b.id));
  }
  event(id) { return this.events().find(e => e.id === String(id)); }

  saveEvent(input, originalId) {
    const existing = originalId ? this.event(originalId) : null;
    if (originalId && !existing) fail('Event not found.');
    if (!isDate(input.date)) fail('Enter the date.');
    const title = str(input.title);
    if (!title) fail('Enter a title.');
    if (input.time && !isTime(input.time)) fail('Enter the time as HH:MM.');
    if (input.end_time && !isTime(input.end_time)) fail('Enter the end time as HH:MM.');
    if (input.matter && !this.matter(input.matter)) fail('Unknown matter.');
    const e = { id: existing ? existing.id : this.s.nextNumber('event'), date: input.date, time: str(input.time), end_time: str(input.end_time), title,
      kind: str(input.kind) || 'Other', matter: input.matter ? String(input.matter) : '', location: str(input.location), notes: String(input.notes || ''),
      done: input.done === true || input.done === 'true' || input.done === 'on' };
    const m = e.matter ? this.matter(e.matter) : null;
    const body = `# ${esc(e.title)}\n\n${e.kind} · ${e.date}${e.time ? ' ' + e.time : ''}${e.end_time ? ' to ' + e.end_time : ''}${e.done ? ' · **Done**' : ''}\n` +
      `${m ? `Matter: ${this.b.link(m, `${m.id} ${m.title}`, false)}\n` : ''}${e.location ? `Location: ${esc(e.location)}\n` : ''}${e.notes ? `\n${e.notes}\n` : ''}`;
    return this.s.save('Calendar', { ...e, tags: ['church-cms/event'] }, `${e.date.slice(0, 4)}/${fileSafe(`${e.date} ${e.title} ${e.id}`)}.md`, this.keepNotes(existing, body));
  }

  deleteEvent(id) { if (!this.s.remove('Calendar', id)) fail('Event not found.'); }

  // iCalendar feed so hearings and deadlines can be added to any calendar program.
  ics() {
    const s = this.settings();
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const text = v => String(v || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    const fold = line => line.length <= 74 ? line : line.match(/.{1,74}/g).join('\r\n ');
    const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//DRMA//Case Management//EN`, `X-WR-CALNAME:${text(s.name)} calendar`];
    for (const e of this.events()) {
      const d = e.date.replace(/-/g, '');
      const m = e.matter ? this.matter(e.matter) : null;
      out.push('BEGIN:VEVENT', `UID:${e.id}@drma`, `DTSTAMP:${stamp}`);
      if (e.time) {
        out.push(`DTSTART:${d}T${e.time.replace(':', '')}00`);
        if (e.end_time) out.push(`DTEND:${d}T${e.end_time.replace(':', '')}00`);
      } else {
        const next = new Date(`${e.date}T00:00:00Z`); next.setUTCDate(next.getUTCDate() + 1);
        out.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replace(/-/g, '')}`);
      }
      out.push(fold(`SUMMARY:${text(`${e.kind}: ${e.title}${m ? ` (${m.id})` : ''}`)}`));
      if (e.location) out.push(fold(`LOCATION:${text(e.location)}`));
      if (e.notes || m) out.push(fold(`DESCRIPTION:${text([m ? `${m.id} ${m.title}` : '', e.notes].filter(Boolean).join('\n'))}`));
      out.push('END:VEVENT');
    }
    out.push('END:VCALENDAR');
    return out.join('\r\n') + '\r\n';
  }

  // A person who is a client, party or trust payee on a matter stays in the directory.
  contactUsed(id) {
    return this.matters().some(m => m.client === id || m.parties.some(p => p.contact === id)) || this.trustTransactions().some(x => x.payee === id);
  }

  // Upcoming events and open matters for the dashboard.
  upcoming(days = 14) {
    const from = today();
    const end = new Date(`${from}T00:00:00Z`); end.setUTCDate(end.getUTCDate() + days);
    return { events: this.events({ from, to: end.toISOString().slice(0, 10) }).filter(e => !e.done), openMatters: this.matters().filter(m => m.status !== 'closed').length };
  }
}

module.exports = { Legal, MATTER_STATUSES };
