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
  holdings(entity) {
    const h = {};
    for (const x of this.shareEntries().filter(e => e.entity === entity)) {
      const k = `${x.holder}|${x.class}`; h[k] = round((h[k] || 0) + x.units);
      if (x.kind === 'transfer') { const f = `${x.from}|${x.class}`; h[f] = round((h[f] || 0) - x.units); }
    }
    return Object.entries(h).filter(([, u]) => u).map(([k, units]) => { const [holder, cls] = k.split('|'); return { holder, class: cls, units }; });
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
    const held = (this.holdings(x.entity).find(h => h.holder === x.from && h.class === x.class) || {}).units || 0;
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
    const x = { id: existing ? existing.id : this.unique(ASSETS, name), entity: this.entity(input.entity), name, cost, salvage: Math.round(Number(input.salvage || 0) * 100) / 100,
      in_service: input.in_service, life_years: life, method: 'straight-line', account: str(input.account), serial: str(input.serial), location: str(input.location), notes: str(input.notes) };
    const body = `# ${name}\n\nCost: ${cost.toFixed(2)} · Placed in service: ${x.in_service} · Useful life: ${life} years · Salvage: ${x.salvage.toFixed(2)} · Straight-line\n${x.serial ? `\nSerial no.: ${x.serial}` : ''}${x.location ? `\nLocation: ${x.location}` : ''}\n${x.notes ? `\n${x.notes}\n` : ''}`;
    return this.s.save(ASSETS, { ...x, tags: ['church-cms/fixed-asset'] }, `${fileSafe(name)}.md`, body);
  }
  removeAsset(id) { if (!this.s.remove(ASSETS, id)) fail('Asset not found.'); }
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
