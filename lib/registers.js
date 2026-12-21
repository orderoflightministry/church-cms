// Share ledger (shares or membership units issued and transferred) and fixed asset register (equipment and other
// assets with cost, date placed in service and useful life). Each entry is a note in the owning entity's kit.
const { fileSafe } = require('./store');
const { BookError } = require('./books');

const SHARES = 'Share Ledger';
const ASSETS = 'Fixed Assets';
const fail = msg => { throw new BookError(msg); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const str = v => String(v ?? '').trim();
const round = n => Math.round(Number(n || 0) * 1e6) / 1e6;

class Registers {
  constructor(store, books) { this.s = store; this.b = books; }
  entity(v) { const e = str(v) || 'main'; if (e !== 'main' && !this.b.entities().some(x => x.id === e)) fail('Unknown organization.'); return e; }
  unique(folder, base) { const ids = new Set(this.s.list(folder).map(r => r.id)); let id = base, i = 2; while (ids.has(id)) id = `${base} ${i++}`; return id; }

  // ---------- share ledger ----------
  shareEntries() {
    return this.s.list(SHARES).map(x => ({ ...x, entity: x.entity || 'main', units: Number(x.units || 0), consideration: Number(x.consideration || 0) }))
      .sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id));
  }
  // What each holder owns now: every issue adds to the holder; every transfer adds to the new holder and takes the same
  // number from the old one. Names are matched without regard to capitals or extra spaces; holders left with none drop off.
  holdings(entity) {
    const h = new Map(), key = (who, cls) => `${str(who).toLowerCase().replace(/\s+/g, ' ')}|${str(cls).toLowerCase()}`;
    const add = (who, cls, units) => { const k = key(who, cls); const r = h.get(k) || { holder: str(who), class: str(cls) || 'Common', units: 0 }; r.units = round(r.units + units); h.set(k, r); };
    for (const x of this.shareEntries().filter(e => e.entity === entity)) {
      add(x.holder, x.class, x.units);
      if (x.kind === 'transfer') add(x.from, x.class, -x.units);
    }
    return [...h.values()].filter(r => r.units).sort((a, b) => b.units - a.units || a.holder.localeCompare(b.holder));
  }
  writeShare(x) {
    const body = `# ${x.id}\n\n${x.kind === 'issue' ? 'Issued' : 'Transferred'} ${x.units} ${x.class} to ${x.holder}${x.from ? ` from ${x.from}` : ''} on ${x.date}${x.certificate ? `\nCertificate no.: ${x.certificate}` : ''}${x.consideration ? `\nConsideration: ${x.consideration.toFixed(2)}` : ''}\n${x.notes ? `\n${x.notes}\n` : ''}`;
    return this.s.save(SHARES, { ...x, tags: ['church-cms/share-ledger'] }, `${x.date.slice(0, 4)}/${fileSafe(x.id)}.md`, body);
  }
  shareInput(input, kind) {
    if (!isDate(input.date)) fail('Enter the date.');
    const x = { kind, entity: this.entity(input.entity), date: input.date, holder: str(input.holder), class: str(input.class) || 'Common', units: round(input.units),
      certificate: str(input.certificate), consideration: Math.round(Number(input.consideration || 0) * 100) / 100, from: kind === 'transfer' ? str(input.from) : '', notes: str(input.notes) };
    if (!x.holder) fail(kind === 'issue' ? 'Name the holder.' : 'Name the person the shares or units go to.');
    if (!(x.units > 0)) fail('Enter the number of shares or units.');
    return x;
  }
  issue(input) {
    const x = this.shareInput(input, 'issue');
    x.id = this.unique(SHARES, `${x.date} Issue ${x.holder}`);
    return this.writeShare(x);
  }
  transfer(input) {
    const x = this.shareInput(input, 'transfer');
    if (!x.from) fail('Name the holder the shares or units come from.');
    const same = (a, b) => str(a).toLowerCase().replace(/\s+/g, ' ') === str(b).toLowerCase().replace(/\s+/g, ' ');
    const held = (this.holdings(x.entity).find(h => same(h.holder, x.from) && same(h.class, x.class)) || {}).units || 0;
    if (held < x.units) fail(`${x.from} holds ${held} ${x.class}.`);
    x.id = this.unique(SHARES, `${x.date} Transfer ${x.from} to ${x.holder}`);
    return this.writeShare(x);
  }
  removeShare(id) { if (!this.s.remove(SHARES, id)) fail('Entry not found.'); }

  // ---------- fixed asset register ----------
  assets() {
    return this.s.list(ASSETS).map(x => ({ ...x, entity: x.entity || 'main', cost: Number(x.cost || 0), salvage: Number(x.salvage || 0), life_years: Number(x.life_years || 0),
      yearly: x.life_years > 0 ? Math.round((Number(x.cost || 0) - Number(x.salvage || 0)) / Number(x.life_years) * 100) / 100 : 0 }))
      .sort((a, b) => (b.in_service + b.id).localeCompare(a.in_service + a.id));
  }
  saveAsset(input, originalId) {
    const existing = originalId ? this.assets().find(a => a.id === String(originalId)) : null;
    if (originalId && !existing) fail('Asset not found.');
    const name = str(input.name); if (!name) fail('Name the asset.');
    if (!isDate(input.in_service)) fail('Enter the date placed in service.');
    const cost = Math.round(Number(input.cost || 0) * 100) / 100; if (!(cost > 0)) fail('Enter the cost.');
    const life = Number(input.life_years || 0); if (!(life > 0)) fail('Enter the useful life in years.');
    if (input.account && !this.b.account(str(input.account))) fail('Unknown account.');
    // The purchase goes on the books: the asset account (Furniture and Equipment when none is chosen) is debited, and the
    // account it was paid from (the bank, or Accounts Payable if it is still owed) is credited, on the date placed in service.
    const accounts = this.b.accounts().filter(a => a.active !== false);
    const account = str(input.account) || existing?.account || (accounts.find(a => a.id === '1510') || {}).id || '';
    if (!account) fail('Choose the asset account.');
    const paidFrom = str(input.paid_from) || existing?.paid_from || (accounts.find(a => a.role === 'bank') || {}).id || '';
    const from = this.b.account(paidFrom);
    if (!from) fail('Choose the account it was paid from.');
    if (!['asset', 'liability'].includes(from.type)) fail('Pay for an asset from a bank account or from Accounts Payable.');
    const x = { id: existing ? existing.id : this.unique(ASSETS, name), entity: this.entity(input.entity), name, cost, salvage: Math.round(Number(input.salvage || 0) * 100) / 100,
      in_service: input.in_service, life_years: life, method: 'straight-line', account, paid_from: paidFrom, serial: str(input.serial), location: str(input.location), notes: str(input.notes) };
    const lines = [{ account, debit: cost, credit: 0, entity: x.entity, memo: name }, { account: paidFrom, debit: 0, credit: cost, entity: x.entity, memo: name }];
    const posted = existing?.journal ? this.b.entry(existing.journal) : null;
    const entry = posted && posted.status !== 'void'
      ? this.b.saveEntry({ date: x.in_service, memo: `Purchase of ${name}`, reference: x.id, source: 'fixed asset', source_id: x.id, lines }, posted.id, { allowSystem: true })
      : this.b.saveEntry({ date: x.in_service, memo: `Purchase of ${name}`, reference: x.id, source: 'fixed asset', source_id: x.id, lines });
    x.journal = entry.id;
    const body = `# ${name}\n\nCost: ${cost.toFixed(2)} · Placed in service: ${x.in_service} · Useful life: ${life} years · Salvage: ${x.salvage.toFixed(2)} · Straight-line\nJournal entry: ${entry.id}\n${x.serial ? `\nSerial no.: ${x.serial}` : ''}${x.location ? `\nLocation: ${x.location}` : ''}\n${x.notes ? `\n${x.notes}\n` : ''}`;
    try { return this.s.save(ASSETS, { ...x, tags: ['church-cms/fixed-asset'] }, `${fileSafe(name)}.md`, body); }
    catch (e) { if (!posted) this.b.voidEntry(entry.id, { allowSystem: true }); throw e; }
  }
  // Deleting an asset voids its purchase entry, so the books no longer show it.
  removeAsset(id) {
    const x = this.assets().find(a => a.id === String(id));
    if (!x || !this.s.remove(ASSETS, id)) fail('Asset not found.');
    if (x.journal && this.b.entry(x.journal)) this.b.voidEntry(x.journal, { allowSystem: true });
  }
}

function registerRegisterRoutes(route, r) {
  route('GET', '/api/shares', (b, p, q) => ({ entries: r.shareEntries(), holdings: r.holdings(q.get('entity') || 'main') }));
  route('POST', '/api/shares/issue', b => r.issue(b));
  route('POST', '/api/shares/transfer', b => r.transfer(b));
  route('DELETE', '/api/shares/:id', (b, p) => { r.removeShare(decodeURIComponent(p.id)); return { ok: true }; });
  route('GET', '/api/fixed-assets', () => r.assets());
  route('POST', '/api/fixed-assets', b => r.saveAsset(b, b.originalId));
  route('DELETE', '/api/fixed-assets/:id', (b, p) => { r.removeAsset(decodeURIComponent(p.id)); return { ok: true }; });
}

module.exports = { Registers, registerRegisterRoutes, SHARES, ASSETS };
