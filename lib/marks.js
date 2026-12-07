// Marks: seals, endorsements and banker's acceptances (Liber V). Each seal is a note with its custodian, matrix
// and every use; each endorsement and each banker's acceptance is a note, and the ones that move money post to the books.
const { fileSafe } = require('./store');
const { BookError, today } = require('./books');

const SEALS = 'Marks/Seals';
const ENDORSEMENTS = 'Marks/Endorsements';
const ACCEPTANCES = "Marks/Banker's Acceptances";
const TRADEMARKS = 'Marks/Trademarks';
const ENDORSEMENT_KINDS = [
  ['deposit', 'For deposit only (closed endorsement)'],
  ['order', 'Pay to the order of a named person (closed endorsement)'],
  ['blank', 'Signature alone (open endorsement)'],
  ['without recourse', 'Without recourse'],
  ['authorization', 'Authorization of another officer to endorse'],
];
const fail = msg => { throw new BookError(msg); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const cents = v => Math.round(Number(v || 0) * 100);
const str = v => String(v ?? '').trim();

class Marks {
  constructor(store, books) { this.s = store; this.b = books; }

  unique(folder, base) { const ids = new Set(this.s.list(folder).map(r => r.id)); let id = base, i = 2; while (ids.has(id)) id = `${base} ${i++}`; return id; }
  entity(v) { const e = str(v) || 'main'; if (e !== 'main' && !this.b.entities().some(x => x.id === e)) fail('Unknown organization.'); return e; }
  account(id, what) { const a = this.b.account(str(id)); if (!a) fail(`Choose ${what}.`); return a; }
  post(date, memo, lines, entity, ref) {
    return this.b.saveEntry({ date, memo, reference: ref, source: 'marks', source_id: ref, lines: lines.map(l => ({ ...l, entity })) }, null, { allowSystem: true }).id;
  }

  // ---------- seals ----------
  seals() {
    return this.s.list(SEALS).map(x => ({ ...x, entity: x.entity || 'main', uses: (x.uses || []).filter(Boolean), status: x.status || 'active' }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  seal(id) { return this.seals().find(x => x.id === String(id)); }
  writeSeal(x) {
    const body = `# ${x.name}\n\nCustodian: ${x.custodian || ''} · Matrix commissioned: ${x.matrix_date || ''} · Status: ${x.status}${x.retired_date ? ` · Retired: ${x.retired_date}` : ''}${x.retired_reason ? ` (${x.retired_reason})` : ''}\n\n| Date | Instrument sealed | Affixed by | Authorized by |\n|---|---|---|---|\n${x.uses.map(u => `| ${u.date} | ${u.instrument} | ${u.affixed_by} | ${u.authorized_by || ''} |`).join('\n')}\n`;
    return this.s.save(SEALS, { ...x, tags: ['church-cms/marks', 'church-cms/marks/seal'] }, `${fileSafe(x.name)}.md`, body);
  }
  saveSeal(input, originalId) {
    const existing = originalId ? this.seal(originalId) : null;
    if (originalId && !existing) fail('Seal not found.');
    const name = str(input.name); if (!name) fail('Name the seal.');
    if (!str(input.custodian)) fail('Name the custodian of the seal.');
    if (input.matrix_date && !isDate(input.matrix_date)) fail('Enter the date the matrix was commissioned as a date.');
    return this.writeSeal({ id: existing ? existing.id : this.unique(SEALS, name), name, entity: this.entity(input.entity ?? existing?.entity), custodian: str(input.custodian),
      matrix_date: input.matrix_date || '', notes: str(input.notes), status: existing?.status || 'active', retired_date: existing?.retired_date || '', retired_reason: existing?.retired_reason || '',
      uses: existing?.uses || [], created: existing?.created || new Date().toISOString() });
  }
  useSeal(id, input) {
    const x = this.seal(id); if (!x) fail('Seal not found.');
    if (x.status === 'retired') fail('This seal is retired. Commission a new matrix before sealing.');
    if (!isDate(input.date)) fail('Enter the date.');
    const u = { date: input.date, instrument: str(input.instrument), affixed_by: str(input.affixed_by), authorized_by: str(input.authorized_by) };
    if (!u.instrument) fail('Name the instrument sealed.');
    if (!u.affixed_by) fail('Name who affixed the seal.');
    if (u.affixed_by !== x.custodian && !u.authorized_by) fail('The seal is affixed by its custodian, or by a person the custodian authorizes in writing. Enter the authorization.');
    return this.writeSeal({ ...x, uses: [...x.uses, u] });
  }
  retireSeal(id, input) {
    const x = this.seal(id); if (!x) fail('Seal not found.');
    if (x.status === 'retired') fail('This seal is already retired.');
    if (!isDate(input.date)) fail('Enter the date of retirement.');
    return this.writeSeal({ ...x, status: 'retired', retired_date: input.date, retired_reason: str(input.reason) });
  }
  deleteSeal(id) { const x = this.seal(id); if (!x) fail('Seal not found.'); if (x.uses.length) fail('A seal that has been used stays in the register. Retire it instead.'); this.s.remove(SEALS, x.id); }

  // ---------- endorsements ----------
  endorsements() {
    return this.s.list(ENDORSEMENTS).map(x => ({ ...x, entity: x.entity || 'main', amount: Number(x.amount || 0), status: x.status || 'recorded' }))
      .sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  }
  endorsement(id) { return this.endorsements().find(x => x.id === String(id)); }
  saveEndorsement(input) {
    const kind = ENDORSEMENT_KINDS.find(k => k[0] === input.kind)?.[0]; if (!kind) fail('Choose the kind of endorsement.');
    if (!isDate(input.date)) fail('Enter the date.');
    const entity = this.entity(input.entity);
    const x = { date: input.date, kind, entity, instrument: str(input.instrument), amount: cents(input.amount) / 100, endorsee: str(input.endorsee), account: str(input.account),
      endorsed_by: str(input.endorsed_by), authorization: str(input.authorization), notes: str(input.notes), journal: '', status: 'recorded' };
    if (!x.endorsed_by) fail(kind === 'authorization' ? 'Name the Treasurer who signed the authorization.' : 'Name who signed the endorsement.');
    if (kind === 'authorization') { if (!x.endorsee) fail('Name the officer authorized to endorse.'); }
    else {
      if (!x.instrument) fail('Describe the instrument (its kind and number).');
      if (!(x.amount > 0)) fail('Enter the amount of the instrument.');
      if (kind === 'deposit' && !x.account) fail('Enter the account it is deposited to.');
      if (kind === 'order' && !x.endorsee) fail('Name the person it is paid to the order of.');
      if (kind === 'without recourse' && !x.authorization) fail("Enter the OVERSEER's prior authorization.");
    }
    x.id = this.unique(ENDORSEMENTS, `${x.date} ${x.kind === 'authorization' ? `Authorization ${x.endorsee}` : x.instrument}`);
    // An instrument passed on by endorsement can be posted here: credit the account it was held in, debit the one it settles.
    if (['order', 'blank', 'without recourse'].includes(kind) && (input.held_account || input.settle_account)) {
      const held = this.account(input.held_account, 'the account the instrument was held in'), settle = this.account(input.settle_account, 'the account the instrument settles');
      x.journal = this.post(x.date, `Endorsement ${ENDORSEMENT_KINDS.find(k => k[0] === kind)[1].replace(/ \(.*\)$/, '').toLowerCase()}: ${x.instrument}${x.endorsee ? ` to ${x.endorsee}` : ''}`,
        [{ account: settle.id, debit: x.amount }, { account: held.id, credit: x.amount }], entity, x.id);
    }
    return this.writeEndorsement(x);
  }
  writeEndorsement(x) {
    const label = ENDORSEMENT_KINDS.find(k => k[0] === x.kind)[1];
    const body = `# ${x.id}\n\n${x.status === 'void' ? '**VOID**\n\n' : ''}${label}\n\nDate: ${x.date}${x.instrument ? `\nInstrument: ${x.instrument}` : ''}${x.amount ? `\nAmount: ${x.amount.toFixed(2)}` : ''}${x.endorsee ? `\n${x.kind === 'authorization' ? 'Officer authorized' : 'Endorsee'}: ${x.endorsee}` : ''}${x.account ? `\nDeposited to: ${x.account}` : ''}\n${x.kind === 'authorization' ? 'Signed by' : 'Endorsed by'}: ${x.endorsed_by}${x.authorization ? `\nAuthorization: ${x.authorization}` : ''}${x.journal ? `\nJournal entry: ${x.journal}` : ''}\n${x.notes ? `\n${x.notes}\n` : ''}`;
    return this.s.save(ENDORSEMENTS, { ...x, tags: ['church-cms/marks', 'church-cms/marks/endorsement'] }, `${x.date.slice(0, 4)}/${fileSafe(x.id)}.md`, body);
  }
  voidEndorsement(id) {
    const x = this.endorsement(id); if (!x) fail('Endorsement not found.');
    if (x.status === 'void') return x;
    if (x.journal) this.b.voidEntry(x.journal, { allowSystem: true });
    return this.writeEndorsement({ ...x, status: 'void' });
  }

  // ---------- trademarks ----------
  trademarks() { return this.s.list(TRADEMARKS).map(x => ({ ...x, entity: x.entity || 'main' })).sort((a, b) => a.mark.localeCompare(b.mark)); }
  saveTrademark(input, originalId) {
    const existing = originalId ? this.trademarks().find(x => x.id === String(originalId)) : null;
    if (originalId && !existing) fail('Trademark not found.');
    const mark = str(input.mark); if (!mark) fail('Enter the mark.');
    for (const k of ['filed', 'registered', 'renewal_due']) if (input[k] && !isDate(input[k])) fail('Enter dates as dates.');
    const x = { id: existing ? existing.id : this.unique(TRADEMARKS, mark), entity: this.entity(input.entity ?? existing?.entity), mark, classes: str(input.classes), goods: str(input.goods),
      serial_no: str(input.serial_no), filed: input.filed || '', registration_no: str(input.registration_no), registered: input.registered || '', renewal_due: input.renewal_due || '',
      status: ['in use', 'applied', 'registered', 'abandoned', 'cancelled'].includes(input.status) ? input.status : 'in use', notes: str(input.notes) };
    const body = `# ${mark}\n\nStatus: ${x.status}${x.classes ? `\nClasses: ${x.classes}` : ''}${x.goods ? `\nGoods and services: ${x.goods}` : ''}${x.serial_no ? `\nSerial no.: ${x.serial_no}` : ''}${x.filed ? `\nFiled: ${x.filed}` : ''}${x.registration_no ? `\nRegistration no.: ${x.registration_no}` : ''}${x.registered ? `\nRegistered: ${x.registered}` : ''}${x.renewal_due ? `\nRenewal due: ${x.renewal_due}` : ''}\n${x.notes ? `\n${x.notes}\n` : ''}`;
    return this.s.save(TRADEMARKS, { ...x, tags: ['church-cms/marks', 'church-cms/marks/trademark'] }, `${fileSafe(mark)}.md`, body);
  }
  deleteTrademark(id) { if (!this.s.remove(TRADEMARKS, id)) fail('Trademark not found.'); }

  // ---------- banker's acceptances ----------
  acceptances() {
    return this.s.list(ACCEPTANCES).map(x => ({ ...x, entity: x.entity || 'main', face: Number(x.face || 0), price: Number(x.price || 0), status: x.status || 'held' }))
      .sort((a, b) => (b.acquired + b.id).localeCompare(a.acquired + a.id));
  }
  acceptance(id) { return this.acceptances().find(x => x.id === String(id)); }
  acquireAcceptance(input) {
    if (!isDate(input.acquired)) fail('Enter the date acquired.');
    if (!isDate(input.maturity)) fail('Enter the maturity date.');
    const bank = str(input.bank); if (!bank) fail('Name the accepting bank.');
    const face = cents(input.face) / 100, price = cents(input.price) / 100;
    if (!(face > 0)) fail('Enter the face amount.');
    if (!(price > 0)) fail('Enter the price paid.');
    if (price > face) fail('The price paid is more than the face amount.');
    const asset = this.account(input.account, "the banker's acceptances account"), paid = this.account(input.paid_from, 'the bank account paid from');
    if (asset.type !== 'asset') fail("The banker's acceptances account must be an asset account.");
    const entity = this.entity(input.entity);
    const id = this.unique(ACCEPTANCES, `${bank} ${input.maturity}`);
    const journal = this.post(input.acquired, `Banker's acceptance acquired: ${bank}, face ${face.toFixed(2)}, matures ${input.maturity}`, [{ account: asset.id, debit: price }, { account: paid.id, credit: price }], entity, id);
    return this.writeAcceptance({ id, entity, bank, face, price, acquired: input.acquired, maturity: input.maturity, account: asset.id, paid_from: paid.id, notes: str(input.notes),
      status: 'held', journal_acquired: journal, paid_date: '', deposit_to: '', interest_account: '', journal_paid: '' });
  }
  payAcceptance(id, input) {
    const x = this.acceptance(id); if (!x) fail("Banker's acceptance not found.");
    if (x.status !== 'held') fail('This acceptance is not held.');
    if (!isDate(input.date)) fail('Enter the date paid.');
    const bank = this.account(input.deposit_to, 'the bank account deposited to');
    const diff = (cents(x.face) - cents(x.price)) / 100;
    const interest = diff ? this.account(input.interest_account, 'the interest income account') : null;
    const lines = [{ account: bank.id, debit: x.face }, { account: x.account, credit: x.price }];
    if (diff) lines.push({ account: interest.id, credit: diff });
    const journal = this.post(input.date, `Banker's acceptance paid at maturity: ${x.bank}`, lines, x.entity, x.id);
    return this.writeAcceptance({ ...x, status: 'paid', paid_date: input.date, deposit_to: bank.id, interest_account: interest ? interest.id : '', journal_paid: journal });
  }
  voidAcceptance(id) {
    const x = this.acceptance(id); if (!x) fail("Banker's acceptance not found.");
    if (x.status === 'void') return x;
    for (const j of [x.journal_paid, x.journal_acquired]) if (j) this.b.voidEntry(j, { allowSystem: true });
    return this.writeAcceptance({ ...x, status: 'void' });
  }
  writeAcceptance(x) {
    const a = id => { const r = this.b.account(id); return r ? `${r.code} ${r.name}` : id; };
    const body = `# ${x.id}\n\n${x.status === 'void' ? '**VOID**\n\n' : ''}Accepting bank: ${x.bank}\nFace amount: ${x.face.toFixed(2)}\nPrice paid: ${x.price.toFixed(2)}\nAcquired: ${x.acquired} from ${a(x.paid_from)} (journal entry ${x.journal_acquired})\nMaturity: ${x.maturity}\nAccount: ${a(x.account)}\n${x.paid_date ? `Paid: ${x.paid_date} to ${a(x.deposit_to)} (journal entry ${x.journal_paid})\n` : ''}${x.notes ? `\n${x.notes}\n` : ''}`;
    return this.s.save(ACCEPTANCES, { ...x, tags: ['church-cms/marks', 'church-cms/marks/bankers-acceptance'] }, `${fileSafe(x.id)}.md`, body);
  }
}

function registerMarksRoutes(route, marks) {
  route('GET', '/api/marks', () => ({ seals: marks.seals(), endorsements: marks.endorsements(), acceptances: marks.acceptances(), trademarks: marks.trademarks(), kinds: ENDORSEMENT_KINDS }));
  route('POST', '/api/marks/trademarks', b => marks.saveTrademark(b, b.originalId));
  route('DELETE', '/api/marks/trademarks/:id', (b, p) => { marks.deleteTrademark(decodeURIComponent(p.id)); return { ok: true }; });
  route('POST', '/api/marks/seals', b => marks.saveSeal(b, b.originalId));
  route('POST', '/api/marks/seals/:id/use', (b, p) => marks.useSeal(decodeURIComponent(p.id), b));
  route('POST', '/api/marks/seals/:id/retire', (b, p) => marks.retireSeal(decodeURIComponent(p.id), b));
  route('DELETE', '/api/marks/seals/:id', (b, p) => { marks.deleteSeal(decodeURIComponent(p.id)); return { ok: true }; });
  route('POST', '/api/marks/endorsements', b => marks.saveEndorsement(b));
  route('POST', '/api/marks/endorsements/:id/void', (b, p) => marks.voidEndorsement(decodeURIComponent(p.id)));
  route('POST', '/api/marks/acceptances', b => marks.acquireAcceptance(b));
  route('POST', '/api/marks/acceptances/:id/pay', (b, p) => marks.payAcceptance(decodeURIComponent(p.id), b));
  route('POST', '/api/marks/acceptances/:id/void', (b, p) => marks.voidAcceptance(decodeURIComponent(p.id)));
}

module.exports = { Marks, registerMarksRoutes, ENDORSEMENT_KINDS, SEALS, ENDORSEMENTS, ACCEPTANCES };
