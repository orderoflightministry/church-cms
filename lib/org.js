// Church operations beyond the ledger: giving (contribution batches, pledges,
// statements), officers and directors, and kitchen / farm inventory.
// Each record is a vault note; giving posts to the ledger through Books.
const fs = require('fs');
const path = require('path');
const { fileSafe } = require('./store');
const { writeNote } = require('./yaml');
const { BookError, cents, money, today, slug } = require('./books');
const { isCalifornia, isNonprofit, settingsInCalifornia, PRESIDING, FINANCE_OR_SECRETARY } = require('./compliance-ca');
const LEGAL_OFFICES = ['', 'president', 'chair', 'secretary', 'treasurer', 'cfo', 'other'];
// The legal office when one is chosen, otherwise what the title says.
const presiding = o => o.legal_office ? ['president', 'chair'].includes(o.legal_office) : PRESIDING.test(o.title || '');
const financeOrSecretary = o => o.legal_office ? ['secretary', 'treasurer', 'cfo'].includes(o.legal_office) : FINANCE_OR_SECRETARY.test(o.title || '');
// The value of a quantity at a unit cost, in cents. The unit cost is not rounded to the cent first, so 3 lb at
// $0.333 is $1.00 and the books and the stock list agree to the cent.
const valueC = (qty, cost) => Math.round(Number((Number(qty || 0) * Number(cost || 0) * 100).toFixed(6)));
const round3 = n => Math.round(Number(n) * 1000) / 1000;

const fail = msg => { throw new BookError(msg); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const esc = s => String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

class Org {
  constructor(store, books) { this.s = store; this.b = books; }

  // ---------- giving ----------
  batches() {
    return this.s.list('Giving').map(g => {
      const gifts = (g.gifts || []).map(x => ({ ...x, donor: x.donor ? String(x.donor) : '', fund: x.fund ? String(x.fund) : '', program: x.program ? String(x.program) : '', amount: Number(x.amount || 0), deductible: x.deductible !== false }));
      return { ...g, entity: g.entity || 'main', status: g.status || 'draft', gifts, total: money(gifts.reduce((t, x) => t + cents(x.amount), 0)) };
    }).sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  }
  batch(id) { return this.batches().find(b => b.id === String(id)); }

  revenueAccountFor(gift) {
    if (gift.account && this.b.account(gift.account)?.type === 'revenue') return gift.account;
    const f = this.b.fund(gift.fund);
    if (f?.revenue_account && this.b.account(f.revenue_account)) return f.revenue_account;
    const contrib = this.b.accounts().find(a => a.type === 'revenue' && a.active && /contribution/i.test(a.group || ''));
    if (!contrib) fail('Set a revenue account on the fund (Funds page) so gifts know where to post.');
    return contrib.id;
  }

  writeBatch(g) {
    const sym = this.s.readSettings().currency_symbol || '$';
    const rows = g.gifts.map(x => {
      const d = x.donor ? this.b.contact(x.donor) : null;
      const f = this.b.fund(x.fund);
      return `| ${d ? this.b.link(d, d.name) : 'Anonymous / loose'} | ${f ? this.b.link(f, f.name) : x.fund} | ${esc(x.method)} ${esc(x.check_no)} | ${sym}${Number(x.amount).toFixed(2)} |`;
    }).join('\n');
    const body = `# Giving batch ${g.id}\n\nDate: ${g.date} · Status: **${g.status}**${g.journal ? ` · Posted as ${this.b.link(this.b.entry(g.journal), g.journal, false)}` : ''}\n\n| Donor | Fund | Method | Amount |\n|---|---|---|---:|\n${rows}\n| | | **Total** | **${sym}${Number(g.total).toFixed(2)}** |\n`;
    const clean = { ...g }; delete clean.total;
    return this.s.save('Giving', { ...clean, total: g.total, tags: ['church-cms/giving'] }, `${g.date.slice(0, 4)}/${fileSafe(g.id)}.md`, body);
  }

  saveBatch(input, originalId) {
    const existing = originalId ? this.batch(originalId) : null;
    if (originalId && !existing) fail('Batch not found.');
    if (existing && existing.status !== 'draft') fail('Posted batches cannot be edited. Void it and enter a new batch.');
    if (!isDate(input.date)) fail('Enter the deposit date.');
    const bank = this.b.account(input.deposit_account);
    if (!bank || bank.type !== 'asset') fail('Choose the bank account the deposit went into.');
    const gifts = (input.gifts || []).filter(x => Number(x.amount)).map((x, i) => {
      if (cents(x.amount) <= 0) fail(`Gift ${i + 1}: amount must be positive.`);
      if (x.donor && !this.b.contact(x.donor)) fail(`Gift ${i + 1}: unknown donor.`);
      const fund = x.fund || this.b.defaultFund()?.id;
      if (!this.b.fund(fund)) fail(`Gift ${i + 1}: choose a fund.`);
      if (x.program && !this.b.program(x.program)) fail(`Gift ${i + 1}: unknown program.`);
      return { donor: x.donor || '', fund, program: x.program || '', account: x.account || '', amount: money(cents(x.amount)),
        method: x.method || 'Check', check_no: String(x.check_no || ''), memo: String(x.memo || ''), deductible: x.deductible !== false && x.deductible !== 'false',
        // Goods or services the donor received in return (a dinner, a gift): their value is not deductible (IRS quid pro quo rules).
        goods: String(x.goods || '').trim().slice(0, 200), goods_value: x.goods_value === '' || x.goods_value === undefined ? 0 : money(cents(x.goods_value)) };
    }).map((x, i) => {
      if (x.goods_value < 0 || x.goods_value > x.amount) fail(`Gift ${i + 1}: the value received must be between 0 and the gift amount.`);
      if (x.goods_value > 0 && !x.goods) fail(`Gift ${i + 1}: describe what the donor received.`);
      return x;
    });
    if (!gifts.length) fail('Add at least one gift.');
    const g = { id: existing ? existing.id : this.s.nextNumber('batch', x => this.s.list('Giving').some(g => g.id === x)), date: input.date, deposit_account: bank.id,
      entity: input.entity && this.b.entity(input.entity) ? input.entity : 'main', memo: String(input.memo || ''), status: 'draft', journal: '', gifts };
    g.total = money(gifts.reduce((t, x) => t + cents(x.amount), 0));
    return this.writeBatch(g);
  }

  postBatch(id) {
    const g = this.batch(id);
    if (!g) fail('Batch not found.');
    if (g.status !== 'draft') fail('Already posted.');
    const credits = new Map(), debits = new Map();
    for (const x of g.gifts) {
      const acct = this.revenueAccountFor(x);
      const k = `${acct}|${x.fund}|${x.program}`;
      credits.set(k, (credits.get(k) || 0) + cents(x.amount));
      debits.set(x.fund, (debits.get(x.fund) || 0) + cents(x.amount));
    }
    const lines = [
      ...[...debits].map(([fund, v]) => ({ account: g.deposit_account, fund, entity: g.entity, memo: `Deposit ${g.id}`, debit: money(v), credit: 0 })),
      ...[...credits].map(([k, v]) => { const [account, fund, program] = k.split('|'); return { account, fund, program, entity: g.entity, memo: `Contributions ${g.id}`, debit: 0, credit: money(v) }; }),
    ];
    const je = this.b.saveEntry({ date: g.date, memo: `Giving batch ${g.id}${g.memo ? ' · ' + g.memo : ''}`, reference: g.id, source: 'giving', source_id: g.id, lines }, null, { allowSystem: true });
    return this.writeBatch({ ...g, status: 'posted', journal: je.id });
  }

  voidBatch(id) {
    const g = this.batch(id);
    if (!g) fail('Batch not found.');
    if (g.status === 'void') return g;
    if (g.journal) this.b.voidEntry(g.journal, { allowSystem: true });
    return this.writeBatch({ ...g, status: 'void' });
  }

  deleteBatch(id) {
    const g = this.batch(id);
    if (!g) fail('Batch not found.');
    if (g.status !== 'draft') fail('Only draft batches can be deleted.');
    this.s.remove('Giving', id);
  }

  // Every posted gift, flattened, for statements and giving reports.
  gifts({ from, to, donor } = {}) {
    return this.batches().filter(g => g.status === 'posted').flatMap(g => g.gifts.map(x => ({ ...x, date: g.date, batch: g.id, entity: g.entity })))
      .filter(x => (!from || x.date >= from) && (!to || x.date <= to) && (!donor || x.donor === donor))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  givingReport({ from, to, entity }) {
    const gifts = this.gifts({ from, to }).filter(x => !entity || (x.entity || 'main') === entity);
    const sum = (key, name) => {
      const m = new Map();
      for (const x of gifts) { const k = x[key] || ''; const r = m.get(k) || { id: k, name: name(k), count: 0, total: 0 }; r.count++; r.total += cents(x.amount); m.set(k, r); }
      return [...m.values()].map(r => ({ ...r, total: money(r.total) })).sort((a, b) => b.total - a.total);
    };
    const month = k => k;
    return {
      from, to, total: money(gifts.reduce((t, x) => t + cents(x.amount), 0)), count: gifts.length,
      donors: sum('donor', k => k ? this.b.contact(k)?.name || k : 'Anonymous / loose offering'),
      funds: sum('fund', k => this.b.fund(k)?.name || k),
      programs: sum('program', k => k ? this.b.program(k)?.name || k : 'General'),
      months: (() => { const m = new Map(); for (const x of gifts) { const k = x.date.slice(0, 7); m.set(k, (m.get(k) || 0) + cents(x.amount)); } return [...m].sort().map(([k, v]) => ({ id: k, name: month(k), total: money(v) })); })(),
    };
  }

  // A donor's statement for one organization: its own gifts, letterhead and wording.
  statement(donor, year, entity = 'main') {
    const c = this.b.contact(donor);
    if (!c) fail('Donor not found.');
    const gifts = this.gifts({ from: `${year}-01-01`, to: `${year}-12-31`, donor }).filter(x => (x.entity || 'main') === entity);
    const byFund = {};
    for (const x of gifts) byFund[x.fund] = (byFund[x.fund] || 0) + cents(x.amount);
    return { year, donor: { id: c.id, name: c.name, address: c.address, email: c.email, household: c.household, envelope: c.envelope },
      gifts: gifts.map(x => ({ date: x.date, fund: this.b.fund(x.fund)?.name || x.fund, method: x.method, check_no: x.check_no, amount: x.amount, deductible: x.deductible, goods: x.goods || '', goods_value: Number(x.goods_value || 0) })),
      byFund: Object.entries(byFund).map(([f, v]) => ({ fund: this.b.fund(f)?.name || f, total: money(v) })),
      total: money(gifts.reduce((t, x) => t + cents(x.amount), 0)),
      deductible: money(gifts.filter(x => x.deductible).reduce((t, x) => t + cents(x.amount) - cents(x.goods_value || 0), 0)) };
  }

  donorsForYear(year, entity = 'main') {
    const ids = new Set(this.gifts({ from: `${year}-01-01`, to: `${year}-12-31` }).filter(x => (x.entity || 'main') === entity).map(x => x.donor).filter(Boolean));
    return this.b.contacts().filter(c => ids.has(c.id)).map(c => c.id);
  }

  // ---------- pledges ----------
  pledges() {
    const gifts = this.gifts();
    return this.s.list('Pledges').map(p => {
      const paid = gifts.filter(x => x.donor === p.donor && (!p.fund || x.fund === p.fund) && (!p.program || x.program === p.program)
        && (!p.start || x.date >= p.start) && (!p.end || x.date <= p.end)).reduce((t, x) => t + cents(x.amount), 0);
      const amount = Number(p.amount || 0);
      return { ...p, amount, paid: money(paid), remaining: money(Math.max(0, cents(amount) - paid)), percent: amount ? Math.round(paid / cents(amount) * 100) : 0 };
    }).sort((a, b) => String(a.start).localeCompare(String(b.start)));
  }

  savePledge(input, originalId) {
    if (!this.b.contact(input.donor)) fail('Choose who made the pledge.');
    if (cents(input.amount) <= 0) fail('Enter the pledge amount.');
    if (input.fund && !this.b.fund(input.fund)) fail('Unknown fund.');
    const existing = originalId ? this.s.get('Pledges', originalId) : null;
    const donor = this.b.contact(input.donor);
    const id = existing ? existing.id : slug(`${donor.name} ${input.campaign || input.start || today()}`, this.s.list('Pledges').map(p => p.id));
    const p = { id, donor: donor.id, campaign: String(input.campaign || ''), fund: input.fund || '', program: input.program || '', amount: money(cents(input.amount)),
      frequency: input.frequency || 'one-time', start: input.start || today(), end: input.end || '', notes: String(input.notes || ''), tags: ['church-cms/pledge'] };
    return this.s.save('Pledges', p, `${fileSafe(`${donor.name} - ${p.campaign || p.start}`)}.md`, existing ? '' : `# Pledge: ${donor.name}\n\n${p.campaign}\n`);
  }
  deletePledge(id) { if (!this.s.remove('Pledges', id)) fail('Pledge not found.'); }

  // ---------- officers and directors ----------
  officers() {
    const t = today();
    return this.s.list('Officers').map(o => ({ ...o, entity: o.entity || 'main', current: (!o.term_start || o.term_start <= t) && (!o.term_end || o.term_end >= t),
      display: o.person ? this.b.contact(o.person)?.name || o.name || o.person : o.name || '',
      ...this.officerContact(o) }))
      .sort((a, b) => (a.entity + (a.order ?? 99) + a.title).localeCompare(b.entity + (b.order ?? 99) + b.title));
  }

  // Headshot, Member ID, email and phone: the officer's own entries win, then the linked person's.
  officerContact(o) {
    const p = o.person ? this.b.contact(o.person) : null;
    const pick = k => String(o[k] || p?.[k] || '');
    return { photo_shown: pick('photo'), member_id_shown: pick('member_id'), email_shown: pick('email'), phone_shown: pick('phone') || String(p?.mobile || '') };
  }

  saveOfficer(input, originalId) {
    if (!input.person && !String(input.name || '').trim()) fail('Choose a person or type a name.');
    if (!String(input.title || '').trim()) fail('Enter the office or position.');
    if (input.person && !this.b.contact(input.person)) fail('Unknown person.');
    const existing = originalId ? this.s.get('Officers', originalId) : null;
    const name = input.person ? this.b.contact(input.person).name : String(input.name).trim();
    const id = existing ? existing.id : slug(`${input.title} ${name}`, this.s.list('Officers').map(o => o.id));
    const o = { id, person: input.person || '', name, title: String(input.title).trim(), body: input.body || 'Board of Directors', entity: input.entity || 'main',
      term_start: input.term_start || '', term_end: input.term_end || '', resolution: String(input.resolution || ''), notes: String(input.notes || ''),
      member_id: String(input.member_id ?? existing?.member_id ?? '').trim(), photo: String(input.photo ?? existing?.photo ?? ''),
      email: String(input.email ?? existing?.email ?? ''), phone: String(input.phone ?? existing?.phone ?? ''), chat_id: String(input.chat_id ?? existing?.chat_id ?? '').trim(), tags: ['church-cms/officer'] };
    // The officer's page: badge, profile, full bio, duties, reporting line and documents. Kept when not sent.
    for (const k of ['badge_no', 'badge_issued', 'badge_expires', 'department', 'reports_to', 'summary', 'bio', 'duties']) o[k] = String(input[k] ?? existing?.[k] ?? '');
    // The office the law requires that this title fills, when the title itself does not say (a Presiding Elder who is the president).
    const lo = String(input.legal_office ?? existing?.legal_office ?? '');
    o.legal_office = LEGAL_OFFICES.includes(lo) ? lo : '';
    o.documents = Array.isArray(input.documents) ? input.documents : existing?.documents || [];
    // Officers who aren't in People still get their own Member ID.
    if (!o.person && !o.member_id) o.member_id = this.s.nextNumber('member', m => this.b.memberIdUsed(m));
    // California nonprofit public benefit corporations: whoever is secretary, treasurer or chief financial officer
    // may not also be president or chair of the board (Corporations Code 5213).
    // The church itself, as a California religious corporation, has the same rule (Corporations Code 9213).
    const ent = o.entity !== 'main' ? this.b.entity(o.entity) : null, st = this.s.readSettings();
    const churchCA = o.entity === 'main' && ['church', 'nonprofit'].includes(st.org_type || 'church') && settingsInCalifornia(st);
    const section = churchCA && (st.org_type || 'church') === 'church' ? '9213' : '5213';
    if ((ent && isCalifornia(ent) && isNonprofit(ent)) || churchCA) {
      // The same person: the same entry in People, or the same name (one linked to People, the other typed in).
      const nm = x => String(x.name || '').trim().toLowerCase();
      const same = (a, b) => (a.person && b.person ? a.person === b.person : false) || (!!nm(a) && nm(a) === nm(b));
      const overlaps = x => (!x.term_end || !o.term_start || x.term_end >= o.term_start) && (!o.term_end || !x.term_start || o.term_end >= x.term_start);
      const clash = this.s.list('Officers').find(x => x.id !== id && (x.entity || 'main') === o.entity && same(x, o) && overlaps(x)
        && ((presiding(o) && financeOrSecretary(x)) || (financeOrSecretary(o) && presiding(x))));
      if (clash) fail(`${name} is already ${clash.title} of ${ent ? ent.name : st.name || 'the church'}. In a California ${section === '9213' ? 'religious' : 'nonprofit'} corporation the secretary, treasurer or chief financial officer cannot also be the president or chair (Corporations Code ${section}).`);
    }
    const person = o.person ? this.b.contact(o.person) : null;
    return this.s.save('Officers', o, `${fileSafe(`${o.title} - ${name}`)}.md`, existing ? '' : `# ${o.title}: ${person ? this.b.link(person, name, false) : name}\n`);
  }
  deleteOfficer(id) { if (!this.s.remove('Officers', id)) fail('Not found.'); }

  // Write the current roster for an entity into the corporate kit as a note.
  rosterToKit(entityId) {
    const prof = this.b.entityProfile(entityId || 'main');
    const rows = this.officers().filter(o => o.current && o.entity === (entityId || 'main'));
    const r = this.s.layout && this.s.entityRoots().find(x => x.id === (entityId || 'main'));
    const dir = r ? this.s.roleDir(r, 'governance') : this.s.p('Corporate Kit', 'Officers and Directors');
    fs.mkdirSync(dir, { recursive: true });
    const title = `Officers and Directors - ${prof.name} ${today()}`;
    const body = `# Officers and Directors\n\n**${prof.legal_name || prof.name}**${prof.ein ? ` · EIN ${prof.ein}` : ''}\n\nAs of ${today()}\n\n| Body | Office | Name | Term start | Term end | Elected by |\n|---|---|---|---|---|---|\n${rows.map(o => `| ${esc(o.body)} | ${esc(o.title)} | ${esc(o.display)} | ${o.term_start || ''} | ${o.term_end || ''} | ${esc(o.resolution)} |`).join('\n')}\n\n---\n\nCertified by the Secretary: ______________________  Date: ________\n`;
    const file = path.join(dir, `${fileSafe(title)}.md`);
    fs.writeFileSync(file, writeNote({ title, category: 'Governance', date: today(), entity: entityId || 'main', tags: ['church-cms/kit', 'roster'] }, body));
    return this.s.rel(file);
  }

  // ---------- inventory (kitchen, farm, supplies) ----------
  // Each item belongs to an entity: the church ('main') or a sub-corporation such as the farm.
  // Items saved before this was tracked count a "Farm" location as the farm sub-corporation's when there is exactly one.
  items() {
    const farms = this.s.list('Entities').filter(e => /farm/i.test(`${e.name} ${e.legal_name || ''} ${e.kind || ''}`));
    const kitchen = this.b.kitchenEntity();
    const owner = i => i.entity || (/^farm$/i.test(i.location || '') && farms.length === 1 ? farms[0].id : /^kitchen$/i.test(i.location || '') ? kitchen : 'main');
    return this.s.list('Inventory').map(i => {
      const movements = (i.movements || []).map(m => ({ ...m, qty: Number(m.qty || 0) }));
      const quantity = Math.round(movements.reduce((t, m) => t + m.qty, 0) * 1000) / 1000;
      const unit_cost = Number(i.unit_cost || 0);
      const reorder = Number(i.reorder_level || 0);
      return { ...i, entity: owner(i), movements, quantity, unit_cost, reorder_level: reorder, value: money(valueC(quantity, unit_cost)), low: reorder > 0 && quantity <= reorder };
    }).sort((a, b) => (String(a.location) + a.name).localeCompare(String(b.location) + b.name));
  }
  item(id) { return this.items().find(i => i.id === String(id)); }

  writeItem(i) {
    const body = `# ${i.name}\n\nLocation: ${i.location || ''} · On hand: **${i.quantity} ${i.unit || ''}**${i.low ? ' · **Low stock**' : ''}\n\n| Date | Change | Reason | Note |\n|---|---:|---|---|\n${i.movements.map(m => `| ${m.date} | ${m.qty > 0 ? '+' : ''}${m.qty} | ${esc(m.reason)} | ${esc(m.note)} |`).join('\n')}\n`;
    const clean = { ...i }; for (const k of ['value', 'low']) delete clean[k];
    return this.s.save('Inventory', { ...clean, tags: ['church-cms/inventory'] }, `${fileSafe(i.location || 'General')}/${fileSafe(i.name)}.md`, body);
  }

  saveItem(input, originalId) {
    const name = String(input.name || '').trim();
    if (!name) fail('Item name is required.');
    const existing = originalId ? this.item(originalId) : null;
    if (this.items().some(i => i.id !== existing?.id && i.name.toLowerCase() === name.toLowerCase() && String(i.location) === String(input.location || ''))) fail('That item already exists in this location.');
    const id = existing ? existing.id : slug(`${input.location || ''} ${name}`, this.items().map(i => i.id));
    const movements = existing ? existing.movements : (Number(input.quantity) ? [{ date: today(), qty: Number(input.quantity), reason: 'starting count', note: '' }] : []);
    const i = { id, name, location: String(input.location || ''), entity: String(input.entity || existing?.entity || 'main'), program: input.program || '', category: String(input.category || ''), unit: String(input.unit || 'each'),
      unit_cost: Number(input.unit_cost || 0), reorder_level: Number(input.reorder_level || 0), sku: String(input.sku || ''), notes: String(input.notes || ''), movements: [] };
    Object.assign(i, this.itemAccounts({ ...existing, ...i, asset_account: input.asset_account || existing?.asset_account, cost_account: input.cost_account || existing?.cost_account }));
    for (const a of [i.asset_account, i.cost_account]) if (!this.b.account(a)) fail(`Account ${a} is not in the chart of accounts.`);
    if (existing) {
      i.movements = movements; i.opening_journal = existing.opening_journal || ''; i.quantity = round3(movements.reduce((t, m) => t + Number(m.qty), 0));
      // Stock already on the books is revalued when its unit cost or inventory account changes, so the books keep matching the stock list.
      const onBooks = existing.opening_journal || existing.movements.some(m => m.journal);
      const oldC = valueC(existing.quantity, existing.unit_cost), newC = valueC(i.quantity, i.unit_cost);
      if (onBooks && (oldC !== newC || existing.asset_account !== i.asset_account)) {
        const lines = existing.asset_account === i.asset_account
          ? [newC > oldC ? { debit: i.asset_account, credit: i.cost_account, amount: money(newC - oldC) } : { debit: i.cost_account, credit: i.asset_account, amount: money(oldC - newC) }]
          : [{ debit: i.asset_account, credit: existing.asset_account, amount: money(Math.min(oldC, newC)) },
            newC > oldC ? { debit: i.asset_account, credit: i.cost_account, amount: money(newC - oldC) } : { debit: i.cost_account, credit: existing.asset_account, amount: money(oldC - newC) }];
        const journal = this.inventoryEntry({ ...existing, ...i }, today(), lines, `Inventory revalued: ${i.quantity} ${i.unit} ${i.name} (${i.location}) at ${i.unit_cost}`, `${i.id} ${movements.length + 1}`);
        if (journal) i.movements = [...movements, { date: today(), qty: 0, reason: 'revalued', note: '', journal }];
      }
      return this.writeItem(i);
    }
    // A new item's starting count goes on the books as inventory.
    i.quantity = 0;
    this.writeItem(i);
    return Number(input.quantity) ? this.moveItem(id, { date: today(), qty: Number(input.quantity), reason: 'starting count', note: '' }) : this.item(id);
  }

  // ---------- inventory on the books ----------
  // Each item has an inventory (asset) account and a cost account. A starting count is stock already on hand,
  // so like postOpeningInventory it is credited to Opening Balance Equity (3900). Stock coming in is debited to the
  // asset and credited to the cost account (the purchase was expensed there) or, for donated food, to
  // In-Kind Contributions; stock used, served, sold or donated out goes back to the cost account;
  // spoilage goes to Food Waste and Spoilage. A transfer moves value between asset accounts, and between
  // two entities it runs through Due From / Due To Related Entities. Value is quantity x unit cost.
  itemAccounts(i) {
    const kitchen = /^kitchen$/i.test(i.location || '') || i.program === 'kitchen', farm = /^farm$/i.test(i.location || '');
    const has = id => !!this.b.account(id);
    return {
      asset_account: String(i.asset_account || (kitchen && has('1410') ? '1410' : farm && has('1420') ? '1420' : '1400')),
      cost_account: String(i.cost_account || (kitchen ? '5500' : farm ? '5510' : '5300')),
    };
  }

  inventoryEntry(i, date, lines, memo, sourceId) {
    const ls = lines.filter(l => cents(l.amount) > 0);
    if (!ls.length) return '';
    const funds = this.b.funds(), fund = (funds.find(f => f.restriction === 'unrestricted' && f.active) || funds[0] || {}).id || '';
    const rows = ls.flatMap(l => [
      { account: l.debit, debit: money(cents(l.amount)), credit: 0, fund, entity: l.entity || i.entity || 'main', program: l.program ?? (i.program || ''), memo },
      { account: l.credit, debit: 0, credit: money(cents(l.amount)), fund, entity: l.entity || i.entity || 'main', program: l.program ?? (i.program || ''), memo },
    ]);
    return this.b.saveEntry({ date, memo, reference: i.id, source: 'inventory', source_id: sourceId || i.id, lines: rows }, null, { allowSystem: true }).id;
  }

  // Put stock already on hand on the books once (items counted before inventory posted to the accounts).
  postOpeningInventory() {
    const posted = [];
    for (const i of this.items()) {
      if (i.opening_journal || i.movements.some(m => m.journal) || i.quantity <= 0 || !i.unit_cost) continue;
      const acc = this.itemAccounts(i);
      if (!this.b.account(acc.asset_account) || !this.b.account('3900')) continue;
      const amount = money(valueC(i.quantity, i.unit_cost));
      const je = this.inventoryEntry({ ...i, ...acc }, today(), [{ debit: acc.asset_account, credit: '3900', amount }], `Inventory on hand: ${i.quantity} ${i.unit} ${i.name} (${i.location})`, `${i.id} opening`);
      if (je) { this.writeItem({ ...i, ...acc, opening_journal: je }); posted.push(je); }
    }
    return posted;
  }

  moveItem(id, m, { post = true } = {}) {
    const i = this.item(id);
    if (!i) fail('Item not found.');
    let qty = Number(m.qty);
    if (!qty && m.reason !== 'count') fail('Enter a quantity.');
    const outReasons = ['used', 'sold', 'donated', 'spoiled', 'served'];
    if (outReasons.includes(m.reason) && qty > 0) qty = -qty;
    if (m.reason === 'count') qty = Number(m.qty) - i.quantity; // physical count sets the on-hand number
    qty = Math.round(qty * 1000) / 1000;
    const date = isDate(m.date) ? m.date : today(), reason = m.reason || 'adjust';
    const acc = this.itemAccounts(i);
    let journal = '';
    if (post && qty) {
      // The amount is the change in the item's value, so many small movements never drift from the stock value.
      const amount = money(Math.abs(valueC(round3(i.quantity + qty), i.unit_cost) - valueC(i.quantity, i.unit_cost)));
      const other = qty > 0 ? (reason === 'donated in' && this.b.account('4050') ? '4050' : reason === 'starting count' && this.b.account('3900') ? '3900' : acc.cost_account) : (reason === 'spoiled' && this.b.account('5530') ? '5530' : acc.cost_account);
      const memo = `Inventory ${reason}: ${Math.abs(qty)} ${i.unit} ${i.name} (${i.location})`;
      journal = this.inventoryEntry({ ...i, ...acc }, date, [qty > 0 ? { debit: acc.asset_account, credit: other, amount } : { debit: other, credit: acc.asset_account, amount }], memo, `${i.id} ${i.movements.length + 1}`);
    }
    const movements = [...i.movements, { date, qty, reason, note: String(m.note || ''), journal }];
    return this.writeItem({ ...i, ...acc, movements, quantity: movements.reduce((t, x) => t + Number(x.qty), 0) });
  }
  // Move stock between locations, e.g. the farm brings 10 lb of collards to the kitchen:
  // the farm's count goes down 10 and the kitchen's goes up 10. The kitchen item is created if it isn't there yet.
  transferItem(id, m) {
    const from = this.item(id);
    if (!from) fail('Item not found.');
    const qty = Math.round(Number(m.qty) * 1000) / 1000;
    if (!(qty > 0)) fail('Enter a quantity to transfer.');
    if (qty > from.quantity) fail(`${from.location || 'This location'} has only ${from.quantity} ${from.unit} of ${from.name}.`);
    const to = String(m.to_location || '').trim();
    if (!to) fail('Choose where it is going.');
    if (to.toLowerCase() === String(from.location).toLowerCase()) fail('Choose a different location.');
    const date = isDate(m.date) ? m.date : today(), note = String(m.note || '');
    let dest = this.items().find(i => i.name.toLowerCase() === from.name.toLowerCase() && String(i.location).toLowerCase() === to.toLowerCase());
    if (dest && dest.unit !== from.unit) fail(`${to} counts ${dest.name} in ${dest.unit}, not ${from.unit}. Change one item's unit first.`);
    if (!dest) {
      const program = /^kitchen$/i.test(to) && this.s.list('Programs').some(p => p.id === 'kitchen') ? 'kitchen' : '';
      const there = this.items().find(i => String(i.location).toLowerCase() === to.toLowerCase());
      dest = { id: slug(`${to} ${from.name}`, this.items().map(i => i.id)), name: from.name, location: to, entity: /^kitchen$/i.test(to) ? this.b.kitchenEntity() : there?.entity || 'main', program, category: from.category || '', unit: from.unit, unit_cost: from.unit_cost, reorder_level: 0, sku: from.sku || '', notes: '', movements: [] };
    }
    const fa = this.itemAccounts(from), da = this.itemAccounts(dest);
    // The value leaving is the change in the source item's value; it arrives at that value.
    const amountC = valueC(from.quantity, from.unit_cost) - valueC(round3(from.quantity - qty), from.unit_cost);
    const amount = money(amountC);
    const memo = `Transfer: ${qty} ${from.unit} ${from.name} from ${from.location} to ${to}`;
    const fe = from.entity || 'main', de = dest.entity || 'main';
    // Stock already at the destination at another unit cost: the destination's unit cost becomes the weighted average,
    // and any cent left over from rounding goes to the destination's cost account so its books match its stock.
    const destQty = Number(dest.quantity || 0), newQty = round3(destQty + qty);
    const targetC = valueC(destQty, dest.unit_cost) + amountC;
    const newCost = destQty > 0 && Number(dest.unit_cost) !== Number(from.unit_cost) ? Math.round(targetC / newQty / 100 * 1e6) / 1e6 : destQty > 0 ? Number(dest.unit_cost) : Number(from.unit_cost);
    const restC = valueC(newQty, newCost) - targetC;
    const rest = restC ? [restC > 0 ? { debit: da.asset_account, credit: da.cost_account, amount: money(restC), entity: de, program: dest.program || '' } : { debit: da.cost_account, credit: da.asset_account, amount: money(-restC), entity: de, program: dest.program || '' }] : [];
    // Same entity: from one inventory account to the other. Different entities: each side's books stay balanced through Due From / Due To.
    const journal = fe === de
      ? this.inventoryEntry({ ...from, ...fa }, date, [{ debit: da.asset_account, credit: fa.asset_account, amount, program: dest.program || '' }, ...rest], memo, `${from.id} transfer`)
      : this.inventoryEntry({ ...from, ...fa }, date, [{ debit: '1300', credit: fa.asset_account, amount, entity: fe }, { debit: da.asset_account, credit: '2400', amount, entity: de, program: dest.program || '' }, ...rest], memo, `${from.id} transfer`);
    dest.unit_cost = newCost;
    const fromMoves = [...from.movements, { date, qty: -qty, reason: `transferred to ${to}`, note, journal }];
    const destMoves = [...dest.movements, { date, qty, reason: `transferred from ${from.location || 'another location'}`, note, journal }];
    Object.assign(from, fa); Object.assign(dest, da);
    this.writeItem({ ...from, movements: fromMoves, quantity: fromMoves.reduce((t, x) => t + Number(x.qty), 0) });
    this.writeItem({ ...dest, movements: destMoves, quantity: destMoves.reduce((t, x) => t + Number(x.qty), 0) });
    return { from: this.item(from.id), to: this.item(dest.id) };
  }
  deleteItem(id) {
    const i = this.item(id);
    if (i && i.quantity && i.unit_cost && (i.opening_journal || i.movements.some(m => m.journal))) fail(`${i.name} still has ${i.quantity} ${i.unit} on the books. Count it to zero first so the books match.`);
    if (!this.s.remove('Inventory', id)) fail('Not found.');
  }

  contactUsed(id) {
    return this.batches().some(g => g.gifts.some(x => x.donor === id)) || this.s.list('Pledges').some(p => p.donor === id) || this.s.list('Officers').some(o => o.person === id);
  }
}

module.exports = { Org, valueC };
