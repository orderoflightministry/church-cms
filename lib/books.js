// Double-entry, accrual-basis bookkeeping with fund accounting.
// All arithmetic is done in integer cents to avoid rounding drift.
const layouts = require('./layout');
const { fileSafe } = require('./store');
const { accountBody } = require('./seed');

const TYPES = ['asset', 'liability', 'equity', 'revenue', 'expense'];
const DEBIT_NORMAL = new Set(['asset', 'expense']);
const cents = n => Math.round(Number(n || 0) * 100);
const money = c => Math.round(c) / 100;
// The date on the computer running DRMA, not UTC: in Rarotonga (UTC-10) a UTC date would turn over to tomorrow at 2 p.m.
const pad2 = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const nowLocal = () => { const d = new Date(); return `${today()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

class BookError extends Error {}
const fail = msg => { throw new BookError(msg); };

class Books {
  constructor(store) { this.s = store; }

  // ---------- links for Obsidian ----------
  // Links used inside Markdown tables escape the alias pipe so the table survives.
  link(rec, label, inTable = true) {
    if (!rec || !rec._file) return label || '';
    const target = this.s.vaultRel(rec._file).replace(/\.md$/, '');
    return `[[${target}${inTable ? '\\|' : '|'}${(label || '').replace(/[|\]]/g, '-')}]]`;
  }

  // ---------- accounts ----------
  accounts() {
    return this.s.list('Accounts').map(a => ({ ...a, code: String(a.code ?? a.id), active: a.active !== false }))
      .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  }
  account(id) { return this.accounts().find(a => a.id === String(id)); }

  saveAccount(input, originalId) {
    const code = String(input.code || '').trim();
    const name = String(input.name || '').trim();
    if (!code) fail('Account number is required.');
    if (!name) fail('Account name is required.');
    if (!TYPES.includes(input.type)) fail(`Account type must be one of: ${TYPES.join(', ')}.`);
    const existing = originalId ? this.account(originalId) : null;
    if (originalId && !existing) fail('Account not found.');
    if (code !== (existing?.id) && this.account(code)) fail(`Account ${code} already exists.`);
    if (existing && code !== existing.id && this.accountUsed(existing.id)) fail('This account has transactions, so its number cannot change. You can still rename it.');
    if (existing && existing.type !== input.type && this.accountUsed(existing.id)) fail('This account has transactions, so its type cannot change.');
    const a = {
      id: code, code, name, type: input.type, group: String(input.group || '').trim(),
      role: input.role || '', active: input.active !== false, description: String(input.description || ''),
      // Keep tax form line choices made on the Tax Filings screen.
      ...Object.fromEntries(Object.entries(existing || {}).filter(([k]) => k.startsWith('tax_line_'))),
      tags: ['church-cms/account'],
    };
    if (existing && existing.id !== code) this.s.remove('Accounts', existing.id);
    return this.s.save('Accounts', a, `${fileSafe(code + ' ' + name)}.md`, existing && existing.id === code ? '' : accountBody(this.s, a));
  }

  accountUsed(id) {
    return this.journal().some(j => j.lines.some(l => l.account === id)) ||
      this.invoices().some(i => i.lines.some(l => l.account === id)) ||
      this.bills().some(b => b.lines.some(l => l.account === id));
  }

  deleteAccount(id) {
    if (this.accountUsed(id)) fail('This account is used by transactions. Mark it inactive instead.');
    if (!this.s.remove('Accounts', id)) fail('Account not found.');
  }

  roleAccount(role) {
    const a = this.accounts().find(x => x.role === role && x.active);
    if (!a) fail(`No active account is marked as the ${role} account. Set one in Accounts.`);
    return a;
  }

  // Each organization's own bank account, offered first when it pays or receives money: the bank account most used
  // in its posted entries, or before it has any, the one named after it (such as "Saltwater Table Checking").
  homeBanks() {
    const banks = this.accounts().filter(a => a.role === 'bank' && a.active);
    const use = {};
    for (const j of this.journal()) if (j.status !== 'void') for (const l of j.lines) if (banks.some(b => b.id === l.account)) ((use[l.entity] ||= {})[l.account] = (use[l.entity][l.account] || 0) + 1);
    const out = {};
    for (const e of [{ id: 'main', name: this.s.readSettings().name || '' }, ...this.entities()]) {
      const named = banks.find(b => e.name && b.name.toLowerCase().includes(String(e.name).toLowerCase()));
      const used = Object.entries(use[e.id] || {}).sort((a, b) => b[1] - a[1])[0];
      const pick = named && e.id !== 'main' ? named.id : used ? used[0] : '';
      if (pick) out[e.id] = pick;
    }
    return out;
  }

  // ---------- funds ----------
  funds() { return this.s.list('Funds').map(f => ({ ...f, active: f.active !== false })).sort((a, b) => a.name.localeCompare(b.name)); }
  fund(id) { return this.funds().find(f => f.id === String(id)); }
  defaultFund() { return this.funds().find(f => f.restriction === 'unrestricted' && f.active) || this.funds()[0]; }

  saveFund(input, originalId) {
    const name = String(input.name || '').trim();
    if (!name) fail('Fund name is required.');
    const existing = originalId ? this.fund(originalId) : null;
    if (this.funds().some(f => f.id !== existing?.id && String(f.name).toLowerCase() === name.toLowerCase())) fail(`A fund named "${name}" already exists.`);
    const id = existing ? existing.id : slug(name, this.funds().map(f => f.id));
    const f = { id, name, restriction: input.restriction === 'restricted' ? 'restricted' : 'unrestricted',
      revenue_account: String(input.revenue_account || existing?.revenue_account || ''),
      description: String(input.description || ''), active: input.active !== false, tags: ['church-cms/fund'] };
    return this.s.save('Funds', f, `${fileSafe(name)}.md`, existing ? '' : `# ${name}\n\n${f.description}\n`);
  }

  deleteFund(id) {
    const used = this.journal().some(j => j.lines.some(l => l.fund === id)) || this.invoices().some(i => i.lines.some(l => l.fund === id)) || this.bills().some(b => b.lines.some(l => l.fund === id));
    if (used) fail('This fund is used by transactions. Mark it inactive instead.');
    if (!this.s.remove('Funds', id)) fail('Fund not found.');
  }

  // ---------- entities (sub-corporations) ----------
  // The main organization is the implicit entity "main"; its details live in Settings.
  entities() { return this.s.list('Entities').map(e => ({ ...e, active: e.active !== false })).sort((a, b) => a.name.localeCompare(b.name)); }
  entity(id) { return this.entities().find(e => e.id === String(id)); }
  // The entity that runs the kitchen: the one marked so in a numbered vault, otherwise the church.
  kitchenEntity() { return (this.entities().find(e => e.kitchen === true || e.kitchen === 'true') || { id: 'main' }).id; }
  entityProfile(id) {
    const s = this.s.readSettings();
    const main = { id: 'main', name: s.name, legal_name: s.legal_name, ein: s.ein, address: s.address, city_state_zip: s.city_state_zip, phone: s.phone, email: s.email, website: s.website, logo: s.logo };
    const e = id && id !== 'main' ? this.entity(id) : null;
    if (!e) return main;
    const pick = k => e[k] || '';
    return { id: e.id, name: e.name, kind: pick('kind'), state: pick('state'), fiscal_year_end: pick('fiscal_year_end') || '12-31', statement_text: pick('statement_text'), legal_name: pick('legal_name') || e.name, ein: pick('ein'), address: pick('address') || main.address, city_state_zip: pick('city_state_zip') || main.city_state_zip,
      phone: pick('phone') || main.phone, email: pick('email') || main.email, website: pick('website') || main.website, logo: pick('logo') || main.logo };
  }

  saveEntity(input, originalId) {
    const name = String(input.name || '').trim();
    if (!name) fail('Name is required.');
    if (name.toLowerCase() === 'main') fail('Choose another name.');
    const existing = originalId ? this.entity(originalId) : null;
    if (this.entities().some(e => e.id !== existing?.id && e.name.toLowerCase() === name.toLowerCase())) fail(`"${name}" already exists.`);
    const id = existing ? existing.id : slug(name, [...this.entities().map(e => e.id), 'main']);
    const keys = ['legal_name', 'kind', 'ein', 'state', 'incorporated', 'registered_agent', 'address', 'city_state_zip', 'contact_name', 'phone', 'email', 'website', 'logo', 'description',
      'invoice_footer', 'payment_instructions', 'futa_rate', 'suta_rate', 'suta_wage_base', 'fiscal_year_end', 'statement_text'];
    if (input.fiscal_year_end && !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(input.fiscal_year_end))) fail('Enter the fiscal year end as month-day, like 12-31 or 06-30.');
    const e = { id, name, parent: input.parent === 'none' ? 'none' : input.parent && this.entity(input.parent) ? input.parent : 'main', ...Object.fromEntries(keys.map(k => [k, String(input[k] ?? '')])), active: input.active !== false, tags: ['church-cms/entity'] };
    // Governing documents listed on the entity's page (kept when not sent).
    e.documents = Array.isArray(input.documents) ? input.documents : existing?.documents || [];
    let fileName = `${fileSafe(name)}.md`;
    if (this.s.layout) {
      // In a numbered vault each entity has a corporate kit folder in 003. ENTITIES, laid out for its type.
      // The entity's note sits beside its folder, like the vault's own entity notes.
      e.kit_type = layouts.KITS[input.kit_type] && input.kit_type !== 'church' ? input.kit_type : existing?.kit_type || 'llc';
      const folder = String(input.folder ?? existing?.folder ?? '').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      if (folder.split('/').some(p => p === '..' || p === '.')) fail('Choose a folder inside the vault.');
      e.folder = folder || existing?.folder || layouts.entityFolder(e.kit_type, name);
      e.kitchen = input.kitchen === true || input.kitchen === 'true' || input.kitchen === 'on';
      if (e.kitchen && this.entities().some(x => x.id !== id && (x.kitchen === true || x.kitchen === 'true'))) fail(`${this.entities().find(x => x.id !== id && (x.kitchen === true || x.kitchen === 'true')).name} already runs the kitchen.`);
      const top = this.s.layout.entitiesDir + '/';
      fileName = e.folder.startsWith(top) ? `${e.folder.slice(top.length)}.md` : `${fileSafe(name)}.md`;
    }
    const saved = this.s.save('Entities', e, fileName, existing ? '' : `# ${name}

${e.description}
`);
    return saved;
  }

  deleteEntity(id) {
    const used = this.journal().some(j => j.lines.some(l => l.entity === id)) || this.invoices().some(i => i.entity === id) || this.bills().some(b => b.entity === id);
    if (used) fail('This entity has transactions. Mark it inactive instead.');
    if (!this.s.remove('Entities', id)) fail('Not found.');
  }

  // ---------- programs (ministries, missions, projects, enterprises) ----------
  programs() {
    return this.s.list('Programs').map(p => ({ ...p, active: p.status !== 'closed' && p.active !== false, budget: Number(p.budget || 0), entity: p.entity || 'main' }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  program(id) { return this.programs().find(p => p.id === String(id)); }

  saveProgram(input, originalId) {
    const name = String(input.name || '').trim();
    if (!name) fail('Name is required.');
    const existing = originalId ? this.program(originalId) : null;
    if (this.programs().some(p => p.id !== existing?.id && p.name.toLowerCase() === name.toLowerCase())) fail(`"${name}" already exists.`);
    const id = existing ? existing.id : slug(name, this.programs().map(p => p.id));
    const p = { id, name, kind: input.kind || 'ministry', status: input.status || 'active', entity: input.entity || 'main', leader: input.leader || '',
      fund: input.fund || '', budget: money(cents(input.budget)), start: input.start || '', end: input.end || '', goal: String(input.goal || ''),
      description: String(input.description || ''), tags: ['church-cms/program', `church-cms/${input.kind || 'ministry'}`],
      // Planning: the project this one waits on, and its milestones (kept when the project is edited).
      depends: '', milestones: existing?.milestones || [] };
    if (input.depends !== undefined ? input.depends : existing?.depends) {
      const dep = String(input.depends !== undefined ? input.depends : existing.depends);
      if (dep === id) fail('A project cannot depend on itself.');
      if (!this.program(dep)) fail('The project it depends on was not found.');
      for (let cur = dep, seen = new Set([id]); cur; cur = this.program(cur)?.depends || '') { if (seen.has(cur)) fail('That would make a circle of dependencies.'); seen.add(cur); }
      p.depends = dep;
    }
    return this.s.save('Programs', p, `${fileSafe(name)}.md`, existing ? '' : `# ${name}\n\n${p.description}\n\n## Notes\n\n`);
  }

  deleteProgram(id) {
    const used = this.journal().some(j => j.lines.some(l => l.program === id));
    if (used) fail('This program has transactions. Set its status to closed instead.');
    if (!this.s.remove('Programs', id)) fail('Not found.');
  }

  // ---------- contacts ----------
  contacts() { return this.s.list('Contacts').sort((a, b) => String(a.name).localeCompare(String(b.name))); }
  contact(id) { return this.contacts().find(c => c.id === String(id)); }

  saveContact(input, originalId) {
    const name = String(input.name || '').trim();
    if (!name) fail('Contact name is required.');
    const existing = originalId ? this.contact(originalId) : null;
    if (this.contacts().some(c => c.id !== existing?.id && String(c.name).toLowerCase() === name.toLowerCase())) fail(`A contact named "${name}" already exists.`);
    const id = existing ? existing.id : slug(name, this.contacts().map(c => c.id));
    // People and organizations share one record: members, donors, customers and vendors.
    const str = k => String(input[k] ?? existing?.[k] ?? '');
    // Opt-outs: "no texts" and "no email" are honored by every message the app sends.
    const flag = k => { const v = input[k] ?? existing?.[k]; return v === true || v === 'true' || v === 'on' || v === 'yes'; };
    const list = v => (Array.isArray(v) ? v : String(v || '').split(',')).map(x => String(x).trim()).filter(Boolean);
    const kind = input.kind || existing?.kind || 'member';
    // Every person gets a Member ID (organizations, vendors and customers don't need one).
    let memberId = String(input.member_id ?? existing?.member_id ?? '').trim();
    if (!memberId && !['vendor', 'customer', 'organization'].includes(kind)) memberId = this.s.nextNumber('member', m => this.memberIdUsed(m));
    if (memberId && this.contacts().some(c => c.id !== existing?.id && String(c.member_id || '') === memberId)) fail(`Member ID ${memberId} is already used.`);
    const c = { id, name, kind, member_id: memberId, photo: str('photo'), email: str('email'), phone: str('phone'), mobile: str('mobile'), address: str('address'),
      household: str('household'), membership_status: str('membership_status'), member_since: str('member_since'), baptism_date: str('baptism_date'),
      birthday: str('birthday'), anniversary: str('anniversary'), envelope: str('envelope'), roles: str('roles'),
      no_texts: flag('no_texts'), no_email: flag('no_email'),
      programs: list(input.programs ?? existing?.programs), notes: str('notes'), tags: ['church-cms/contact', `church-cms/${kind}`] };
    // Properties added elsewhere (volunteer clearances, or by hand in Obsidian) are kept.
    const keep = existing ? Object.fromEntries(Object.entries(existing).filter(([k]) => !k.startsWith('_') && k !== 'drma' && !(k in c))) : {};
    return this.s.save('Contacts', { ...keep, ...c }, `${fileSafe(name)}.md`, existing ? '' : `# ${name}\n`);
  }

  memberIdUsed(m) { return this.contacts().some(c => c.member_id === m) || this.s.list('Officers').some(o => o.member_id === m); }

  deleteContact(id) {
    if (this.invoices().some(i => i.contact === id) || this.bills().some(b => b.contact === id)) fail('This contact has invoices or bills.');
    if (!this.s.remove('Contacts', id)) fail('Contact not found.');
  }

  // ---------- journal ----------
  journal() {
    return this.s.list('Journal').map(j => ({
      ...j, status: j.status || 'posted', source: j.source || 'manual',
      lines: (j.lines || []).map(l => ({ ...l, account: String(l.account), fund: l.fund ? String(l.fund) : '', entity: l.entity ? String(l.entity) : 'main', program: l.program ? String(l.program) : '', debit: Number(l.debit || 0), credit: Number(l.credit || 0) })),
    })).sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id));
  }
  entry(id) { return this.journal().find(j => j.id === String(id)); }

  validateLines(lines) {
    if (!Array.isArray(lines)) fail('An entry needs lines.');
    const settings = this.s.readSettings();
    const accounts = new Map(this.accounts().map(a => [a.id, a]));
    const funds = new Map(this.funds().map(f => [f.id, f]));
    const entities = new Set(['main', ...this.entities().map(e => e.id)]);
    const programs = new Set(this.programs().map(p => p.id));
    const clean = [];
    for (const [i, l] of lines.entries()) {
      const d = cents(l.debit), c = cents(l.credit);
      if (!l.account && !d && !c) continue;
      const n = i + 1;
      const acct = accounts.get(String(l.account));
      if (!acct) fail(`Line ${n}: choose an account.`);
      if (d < 0 || c < 0) fail(`Line ${n}: amounts cannot be negative.`);
      if (d && c) fail(`Line ${n}: enter a debit or a credit, not both.`);
      if (!d && !c) fail(`Line ${n}: enter an amount.`);
      const fund = l.fund ? String(l.fund) : this.defaultFund()?.id || '';
      if (fund && !funds.has(fund)) fail(`Line ${n}: unknown fund.`);
      const entity = l.entity ? String(l.entity) : 'main';
      if (!entities.has(entity)) fail(`Line ${n}: unknown entity.`);
      const program = l.program ? String(l.program) : '';
      if (program && !programs.has(program)) fail(`Line ${n}: unknown program.`);
      clean.push({ account: acct.id, fund, entity, program, category: l.category || '', memo: l.memo || '', debit: money(d), credit: money(c) });
    }
    if (clean.length < 2) fail('An entry needs at least two lines.');
    const dr = clean.reduce((t, l) => t + cents(l.debit), 0), cr = clean.reduce((t, l) => t + cents(l.credit), 0);
    if (dr !== cr) fail(`Debits (${money(dr).toFixed(2)}) must equal credits (${money(cr).toFixed(2)}).`);
    // Each sub-corporation keeps its own balanced books; cross-entity entries go through due to / due from accounts.
    const byEntity = {};
    for (const l of clean) byEntity[l.entity] = (byEntity[l.entity] || 0) + cents(l.debit) - cents(l.credit);
    for (const [en, v] of Object.entries(byEntity)) if (v && Object.keys(byEntity).length > 1) fail(`Entity "${en === 'main' ? settings.name : this.entity(en)?.name || en}" is out of balance by ${money(Math.abs(v)).toFixed(2)}. Use due to / due from accounts between entities.`);
    if (settings.require_fund_balance) {
      const byFund = {};
      for (const l of clean) byFund[l.fund] = (byFund[l.fund] || 0) + cents(l.debit) - cents(l.credit);
      for (const [f, v] of Object.entries(byFund)) if (v) fail(`Fund "${funds.get(f)?.name || f}" is out of balance by ${money(Math.abs(v)).toFixed(2)}.`);
    }
    return { lines: clean, total: money(dr) };
  }

  // A closed year (Settings: closed_through) cannot change: nothing dated in it is added, edited or voided.
  checkOpen(date) {
    const closed = this.s.readSettings().closed_through;
    if (closed && String(date) <= String(closed)) fail(`The books are closed through ${closed}. Choose a later date, or reopen the year under Budgets and Year-End.`);
  }

  writeEntry(e) {
    this.checkOpen(e.date);
    const accounts = new Map(this.accounts().map(a => [a.id, a]));
    const funds = new Map(this.funds().map(f => [f.id, f]));
    const sym = this.s.readSettings().currency_symbol || '$';
    const rows = e.lines.map(l => {
      const a = accounts.get(l.account);
      const f = funds.get(l.fund);
      const p = l.program ? this.program(l.program) : null;
      const en = l.entity && l.entity !== 'main' ? this.entity(l.entity) : null;
      return `| ${a ? this.link(a, `${a.code} ${a.name}`) : l.account} | ${f ? this.link(f, f.name) : l.fund} | ${p ? this.link(p, p.name) : ''} | ${en ? this.link(en, en.name) : ''} | ${esc(l.memo)} | ${l.debit ? sym + l.debit.toFixed(2) : ''} | ${l.credit ? sym + l.credit.toFixed(2) : ''} |`;
    });
    const body = `# ${e.id}${e.memo ? ': ' + esc(e.memo) : ''}\n\n${e.status === 'void' ? '**VOID**\n\n' : ''}Date: ${e.date}${e.reference ? ' · Ref: ' + esc(e.reference) : ''}\n\n| Account | Fund | Program | Entity | Memo | Debit | Credit |\n|---|---|---|---|---|---:|---:|\n${rows.join('\n')}\n| **Total** | | | | | **${sym}${e.total.toFixed(2)}** | **${sym}${e.total.toFixed(2)}** |\n`;
    return this.s.save('Journal', { ...e, tags: ['church-cms/journal'] }, `${e.date.slice(0, 4)}/${fileSafe(e.id)}.md`, body);
  }

  saveEntry(input, originalId, { allowSystem = false } = {}) {
    if (!isDate(input.date)) fail('Enter a valid date.');
    const existing = originalId ? this.entry(originalId) : null;
    if (originalId && !existing) fail('Entry not found.');
    if (existing && existing.source !== 'manual' && !allowSystem) fail(`This entry was created by ${existing.source} ${existing.source_id}. Change it there instead.`);
    if (existing && existing.status === 'void') fail('A voided entry cannot be edited.');
    if (existing) this.checkOpen(existing.date);
    const { lines, total } = this.validateLines(input.lines);
    const e = {
      id: existing ? existing.id : this.s.nextNumber('journal', id => !!this.entry(id)),
      date: input.date, memo: String(input.memo || ''), reference: String(input.reference || ''),
      source: input.source || existing?.source || 'manual', source_id: input.source_id || existing?.source_id || '',
      status: 'posted', total, lines, created: existing?.created || new Date().toISOString(),
    };
    return this.writeEntry(e);
  }

  voidEntry(id, { allowSystem = false } = {}) {
    const e = this.entry(id);
    if (!e) fail('Entry not found.');
    // Entries added from a bank statement are ordinary entries and can be voided here.
    if (e.source !== 'manual' && e.source !== 'bank reconciliation' && !allowSystem) fail(`This entry belongs to ${e.source} ${e.source_id}. Void it there.`);
    if (e.status === 'void') return e;
    return this.writeEntry({ ...e, status: 'void', voided: new Date().toISOString() });
  }

  // ---------- invoices and bills (shared logic) ----------
  docs(kind) {
    const folder = kind === 'invoice' ? 'Invoices' : 'Bills';
    return this.s.list(folder).map(d => this.computeDoc(d)).sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  }
  invoices() { return this.docs('invoice'); }
  bills() { return this.docs('bill'); }
  doc(kind, id) { return this.docs(kind).find(d => d.id === String(id)); }

  computeDoc(d) {
    const lines = (d.lines || []).map(l => {
      const qty = Number(l.qty ?? 1), rate = Number(l.rate || 0);
      return { ...l, account: String(l.account || ''), fund: l.fund ? String(l.fund) : '', program: l.program ? String(l.program) : '', qty, rate, amount: money(Math.round(qty * cents(rate))) };
    });
    const payments = (d.payments || []).filter(p => p && p.status !== 'void');
    const totalC = lines.reduce((t, l) => t + cents(l.amount), 0);
    const paidC = payments.reduce((t, p) => t + cents(p.amount), 0);
    let status = d.status || 'draft';
    if (status !== 'draft' && status !== 'void') status = paidC >= totalC && totalC > 0 ? 'paid' : paidC > 0 ? 'partial' : 'open';
    return { ...d, entity: d.entity || 'main', contact: d.contact ? String(d.contact) : '', lines, payments: d.payments || [], total: money(totalC), paid: money(paidC), balance: money(totalC - paidC), status };
  }

  saveDoc(kind, input, originalId) {
    const existing = originalId ? this.doc(kind, originalId) : null;
    if (originalId && !existing) fail('Not found.');
    if (existing && existing.status !== 'draft') fail('Only drafts can be edited. Void it and create a new one instead.');
    if (!isDate(input.date)) fail('Enter a valid date.');
    if (!this.contact(input.contact)) fail(kind === 'invoice' ? 'Choose who the invoice is for.' : 'Choose a vendor.');
    const accounts = new Map(this.accounts().map(a => [a.id, a]));
    const want = kind === 'invoice' ? ['revenue', 'liability', 'equity', 'asset'] : ['expense', 'asset', 'liability'];
    const lines = (input.lines || []).filter(l => l.description || Number(l.rate)).map((l, i) => {
      const a = accounts.get(String(l.account));
      if (!a) fail(`Line ${i + 1}: choose an account.`);
      if (!want.includes(a.type)) fail(`Line ${i + 1}: ${a.code} ${a.name} is a ${a.type} account.`);
      return { description: String(l.description || ''), qty: Number(l.qty ?? 1), rate: money(cents(l.rate)), account: a.id,
        fund: String(l.fund || this.defaultFund()?.id || ''), program: String(l.program || ''), category: l.category || '' };
    });
    if (!lines.length) fail('Add at least one line.');
    const id = existing ? existing.id : this.s.nextNumber(kind, x => !!this.doc(kind, x));
    const d = {
      id, kind, entity: input.entity && this.entity(input.entity) ? input.entity : 'main', contact: String(input.contact), date: input.date,
      due_date: isDate(input.due_date) ? input.due_date : addDays(input.date, Number(this.s.readSettings().default_terms_days || 30)),
      reference: String(input.reference || ''), notes: String(input.notes || ''), status: 'draft', lines, payments: [], journal: '',
      tags: [`church-cms/${kind}`],
    };
    return this.writeDoc(kind, d);
  }

  writeDoc(kind, d) {
    const c = this.computeDoc(d);
    const contact = this.contact(d.contact);
    const sym = this.s.readSettings().currency_symbol || '$';
    const rows = c.lines.map(l => `| ${esc(l.description)} | ${l.qty} | ${sym}${l.rate.toFixed(2)} | ${sym}${l.amount.toFixed(2)} |`).join('\n');
    const pays = c.payments.length ? `\n## Payments\n\n| Date | Amount | Method | Entry |\n|---|---:|---|---|\n${c.payments.map(p => `| ${p.date} | ${sym}${Number(p.amount).toFixed(2)} | ${esc(p.method)} | ${p.journal ? this.link(this.entry(p.journal), p.journal) : ''}${p.status === 'void' ? ' (void)' : ''} |`).join('\n')}\n` : '';
    const title = kind === 'invoice' ? 'Invoice' : 'Bill';
    const body = `# ${title} ${c.id}\n\n${kind === 'invoice' ? 'Bill to' : 'Vendor'}: ${contact ? this.link(contact, contact.name, false) : d.contact}\nDate: ${c.date} · Due: ${c.due_date} · Status: **${c.status}**\n${c.journal ? `Posted as ${this.link(this.entry(c.journal), c.journal, false)}\n` : ''}\n| Description | Qty | Rate | Amount |\n|---|---:|---:|---:|\n${rows}\n| | | **Total** | **${sym}${c.total.toFixed(2)}** |\n${pays}${c.notes ? `\n${c.notes}\n` : ''}`;
    const store = { ...d, status: c.status, total: c.total, balance: c.balance };
    for (const k of ['paid']) delete store[k];
    return this.s.save(kind === 'invoice' ? 'Invoices' : 'Bills', store, `${fileSafe(c.id)}.md`, body);
  }

  // Split an amount across funds in proportion to the document's fund totals.
  fundSplit(doc, amountC) {
    const byFund = {};
    for (const l of doc.lines) byFund[l.fund] = (byFund[l.fund] || 0) + cents(l.amount);
    const totalC = Object.values(byFund).reduce((a, b) => a + b, 0);
    const keys = Object.keys(byFund);
    let left = amountC;
    return keys.map((f, i) => {
      const part = i === keys.length - 1 ? left : Math.round(amountC * byFund[f] / totalC);
      left -= part;
      return [f, part];
    }).filter(([, v]) => v);
  }

  postDoc(kind, id) {
    const d = this.doc(kind, id);
    if (!d) fail('Not found.');
    if (d.status !== 'draft') fail('Already posted.');
    if (!d.total) fail('Total must be more than zero.');
    const control = this.roleAccount(kind === 'invoice' ? 'receivable' : 'payable');
    const contact = this.contact(d.contact);
    const lines = [];
    for (const l of d.lines) {
      const amt = cents(l.amount);
      if (!amt) continue;
      lines.push({ account: l.account, fund: l.fund, entity: d.entity, program: l.program, category: l.category, memo: l.description,
        debit: kind === 'bill' ? money(amt) : 0, credit: kind === 'invoice' ? money(amt) : 0 });
    }
    for (const [fund, v] of this.fundSplit(d, cents(d.total))) {
      lines.push({ account: control.id, fund, entity: d.entity, memo: `${contact?.name || ''} ${d.id}`.trim(),
        debit: kind === 'invoice' ? money(v) : 0, credit: kind === 'bill' ? money(v) : 0 });
    }
    const je = this.saveEntry({ date: d.date, memo: `${kind === 'invoice' ? 'Invoice' : 'Bill'} ${d.id} · ${contact?.name || ''}`, reference: d.id, source: kind, source_id: d.id, lines }, null, { allowSystem: true });
    return this.writeDoc(kind, { ...d, status: 'open', journal: je.id });
  }

  payDoc(kind, id, p) {
    const d = this.doc(kind, id);
    if (!d) fail('Not found.');
    if (d.status === 'draft') fail('Post it before recording a payment.');
    if (d.status === 'void') fail('This has been voided.');
    const amt = cents(p.amount);
    if (amt <= 0) fail('Enter a payment amount.');
    if (amt > cents(d.balance)) fail(`Payment is more than the balance due (${d.balance.toFixed(2)}).`);
    if (!isDate(p.date)) fail('Enter a valid payment date.');
    const bank = this.account(p.account);
    if (!bank || bank.type !== 'asset') fail('Choose the bank or cash account.');
    const control = this.roleAccount(kind === 'invoice' ? 'receivable' : 'payable');
    const contact = this.contact(d.contact);
    const lines = [];
    for (const [fund, v] of this.fundSplit(d, amt)) {
      if (kind === 'invoice') {
        lines.push({ account: bank.id, fund, entity: d.entity, memo: `Payment ${d.id}`, debit: money(v), credit: 0 });
        lines.push({ account: control.id, fund, entity: d.entity, memo: `Payment ${d.id}`, debit: 0, credit: money(v) });
      } else {
        lines.push({ account: control.id, fund, entity: d.entity, memo: `Payment ${d.id}`, debit: money(v), credit: 0 });
        lines.push({ account: bank.id, fund, entity: d.entity, memo: `Payment ${d.id}`, debit: 0, credit: money(v) });
      }
    }
    const je = this.saveEntry({ date: p.date, memo: `Payment ${kind === 'invoice' ? 'received' : 'made'} ${d.id} · ${contact?.name || ''}`, reference: p.reference || d.id, source: `${kind}-payment`, source_id: d.id, lines }, null, { allowSystem: true });
    const payments = [...d.payments, { date: p.date, amount: money(amt), account: bank.id, method: p.method || '', reference: p.reference || '', journal: je.id, ...(p.source ? { source: p.source } : {}) }];
    return this.writeDoc(kind, { ...d, payments });
  }

  // Void one payment: its journal entry is voided and the balance due returns.
  // A payment made from the client trust ledger is voided from the trust ledger, so both sides reverse together.
  voidPayment(kind, id, journalId, { fromTrust = false } = {}) {
    const d = this.doc(kind, id);
    if (!d) fail('Not found.');
    if (d.status === 'void') fail('This has been voided.');
    const p = d.payments.find(x => x.journal === String(journalId));
    if (!p) fail('Payment not found.');
    if (p.status === 'void') return d;
    if (p.source === 'trust' && !fromTrust) fail(`This payment came from the client trust ledger (${p.reference}). Void that trust transfer instead.`);
    this.voidEntry(p.journal, { allowSystem: true });
    const payments = d.payments.map(x => x.journal === p.journal ? { ...x, status: 'void', voided: new Date().toISOString() } : x);
    return this.writeDoc(kind, { ...d, payments });
  }

  voidDoc(kind, id) {
    const d = this.doc(kind, id);
    if (!d) fail('Not found.');
    if (d.status === 'void') return d;
    const trust = d.payments.find(p => p.source === 'trust' && p.status !== 'void');
    if (trust) fail(`A payment on this came from the client trust ledger (${trust.reference}). Void that trust transfer first, then void this.`);
    if (d.journal) this.voidEntry(d.journal, { allowSystem: true });
    const payments = d.payments.map(p => { if (p.journal && p.status !== 'void') this.voidEntry(p.journal, { allowSystem: true }); return { ...p, status: 'void' }; });
    return this.writeDoc(kind, { ...d, status: 'void', payments, voided: new Date().toISOString() });
  }

  deleteDoc(kind, id) {
    const d = this.doc(kind, id);
    if (!d) fail('Not found.');
    if (d.status !== 'draft') fail('Only drafts can be deleted. Void posted ones instead.');
    this.s.remove(kind === 'invoice' ? 'Invoices' : 'Bills', id);
  }

  // ---------- reports ----------
  // Filters shared by all reports: date range plus fund, entity and program.
  postedLines({ from, to, fund, entity, program } = {}) {
    const out = [];
    for (const j of this.journal()) {
      if (j.status === 'void') continue;
      if (from && j.date < from) continue;
      if (to && j.date > to) continue;
      for (const l of j.lines) {
        if (fund && l.fund !== fund) continue;
        if (entity && l.entity !== entity) continue;
        if (program && l.program !== program) continue;
        out.push({ ...l, date: j.date, entry: j.id, entryMemo: j.memo, source: j.source, source_id: j.source_id });
      }
    }
    return out;
  }

  balances(opts) {
    const map = new Map();
    for (const l of this.postedLines(opts)) map.set(l.account, (map.get(l.account) || 0) + cents(l.debit) - cents(l.credit));
    return map; // net debit in cents
  }

  signed(a, netDebitC) { return DEBIT_NORMAL.has(a.type) ? netDebitC : -netDebitC; }

  trialBalance(o) {
    const bal = this.balances({ ...o, from: undefined });
    const rows = this.accounts().filter(a => bal.get(a.id)).map(a => {
      const v = bal.get(a.id);
      return { code: a.code, name: a.name, type: a.type, debit: v > 0 ? money(v) : 0, credit: v < 0 ? money(-v) : 0 };
    });
    return { rows, totalDebit: money(rows.reduce((t, r) => t + cents(r.debit), 0)), totalCredit: money(rows.reduce((t, r) => t + cents(r.credit), 0)) };
  }

  grouped(types, bal) {
    const sections = {};
    for (const t of types) {
      const accts = this.accounts().filter(a => a.type === t && bal.get(a.id));
      const groups = {};
      for (const a of accts) (groups[a.group || 'Other'] ||= []).push({ code: a.code, name: a.name, amount: money(this.signed(a, bal.get(a.id))) });
      const total = accts.reduce((s, a) => s + this.signed(a, bal.get(a.id)), 0);
      sections[t] = { groups: Object.entries(groups).map(([name, rows]) => ({ name, rows, total: money(rows.reduce((s, r) => s + cents(r.amount), 0)) })), total: money(total) };
    }
    return sections;
  }

  balanceSheet(o) {
    const bal = this.balances({ ...o, from: undefined });
    const s = this.grouped(['asset', 'liability', 'equity', 'revenue', 'expense'], bal);
    const change = cents(s.revenue.total) - cents(s.expense.total);
    const netAssets = cents(s.equity.total) + change;
    return { asOf: o.to, assets: s.asset, liabilities: s.liability, equity: s.equity, changeInNetAssets: money(change),
      totalNetAssets: money(netAssets), totalLiabilitiesAndNetAssets: money(cents(s.liability.total) + netAssets),
      balanced: cents(s.asset.total) === cents(s.liability.total) + netAssets };
  }

  revExp(lines) {
    const types = new Map(this.accounts().map(a => [a.id, a.type]));
    let rev = 0, exp = 0;
    for (const l of lines) {
      const t = types.get(l.account), v = cents(l.debit) - cents(l.credit);
      if (t === 'revenue') rev -= v; else if (t === 'expense') exp += v;
    }
    return { revenue: money(rev), expense: money(exp), change: money(rev - exp) };
  }

  activities(o) {
    const bal = this.balances(o);
    const s = this.grouped(['revenue', 'expense'], bal);
    const lines = this.postedLines(o);
    const by = (key, list) => list.map(x => ({ id: x.id, name: x.name, ...this.revExp(lines.filter(l => (l[key] || '') === x.id)) })).filter(x => x.revenue || x.expense);
    const settings = this.s.readSettings();
    return { from: o.from, to: o.to, revenue: s.revenue, expense: s.expense, change: money(cents(s.revenue.total) - cents(s.expense.total)),
      byFund: by('fund', this.funds()),
      byProgram: by('program', [...this.programs(), { id: '', name: 'General (no program)' }]),
      byEntity: by('entity', [{ id: 'main', name: settings.name }, ...this.entities()]) };
  }

  fundBalances(o) {
    return this.funds().map(f => {
      const b = this.balances({ ...o, from: undefined, fund: f.id });
      let net = 0, cash = 0;
      for (const a of this.accounts()) {
        const v = b.get(a.id) || 0;
        if (['equity', 'revenue', 'expense'].includes(a.type)) net -= v;
        if (a.role === 'bank') cash += v;
      }
      return { id: f.id, name: f.name, restriction: f.restriction, active: f.active, balance: money(net), cash: money(cash) };
    });
  }

  // Budget versus actual for every ministry, mission, project and enterprise.
  programReport(o) {
    const lines = this.postedLines({ ...o, program: undefined });
    return this.programs().filter(p => !o.entity || p.entity === o.entity).map(p => {
      const r = this.revExp(lines.filter(l => l.program === p.id));
      return { id: p.id, name: p.name, kind: p.kind, status: p.status, budget: p.budget, ...r,
        used: p.budget ? Math.round(r.expense / p.budget * 100) : null, remaining: p.budget ? money(cents(p.budget) - cents(r.expense)) : null };
    });
  }

  ledger(o) {
    const a = this.account(o.account);
    if (!a) fail('Choose an account.');
    const { from } = o;
    const opening = this.balances({ ...o, from: undefined, to: from ? addDays(from, -1) : undefined }).get(a.id) || 0;
    let run = from ? opening : 0;
    const rows = this.postedLines(o).filter(l => l.account === a.id).map(l => {
      run += cents(l.debit) - cents(l.credit);
      return { date: l.date, entry: l.entry, memo: l.memo || l.entryMemo, fund: l.fund, program: l.program, debit: l.debit, credit: l.credit, balance: money(this.signed(a, run)) };
    });
    return { account: { code: a.code, name: a.name, type: a.type }, opening: money(this.signed(a, from ? opening : 0)), rows, closing: money(this.signed(a, run)) };
  }

  aging(kind, { to, entity }) {
    const asOf = to || today();
    const buckets = ['Current', '1-30', '31-60', '61-90', '90+'];
    // The balance due on the aging date: payments made after it have not happened yet, so an aging for a past
    // date matches Accounts Receivable or Payable on that day's Statement of Financial Position.
    const rows = this.docs(kind).filter(d => ['open', 'partial', 'paid'].includes(d.status) && d.date <= asOf && (!entity || d.entity === entity)).map(d => {
      const paidC = d.payments.filter(p => p && p.status !== 'void' && (!p.date || p.date <= asOf)).reduce((t, p) => t + cents(p.amount), 0);
      const balanceC = cents(d.total) - paidC;
      const late = Math.floor((Date.parse(asOf) - Date.parse(d.due_date)) / 864e5);
      const bucket = late <= 0 ? 0 : late <= 30 ? 1 : late <= 60 ? 2 : late <= 90 ? 3 : 4;
      return { id: d.id, contact: this.contact(d.contact)?.name || d.contact, date: d.date, due_date: d.due_date, balance: money(balanceC), days_late: Math.max(0, late), bucket: buckets[bucket] };
    }).filter(r => cents(r.balance) !== 0);
    const totals = Object.fromEntries(buckets.map(b => [b, money(rows.filter(r => r.bucket === b).reduce((t, r) => t + cents(r.balance), 0))]));
    return { asOf, buckets, rows, totals, total: money(rows.reduce((t, r) => t + cents(r.balance), 0)) };
  }
}

function slug(name, taken) {
  const base = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
  let s = base, n = 2;
  while (taken.includes(s)) s = `${base}-${n++}`;
  return s;
}
function addDays(date, n) { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function esc(s) { return String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' '); }

module.exports = { Books, BookError, TYPES, cents, money, addDays, today, nowLocal, slug };
