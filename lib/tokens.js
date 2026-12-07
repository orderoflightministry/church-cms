// DRMA tokens, awarded by the Token Index (DRAFT 2, TOKEN INDEX in 006. OPERATIONS/69. REPORTING). The Audit Log is the
// source of every award: its time, user, area, action and record prove the activity. An award is made once for each
// record, and a record voided, deleted or reversed withdraws it.
const CODES = [
  ['ENT-1', 'Entity formed with its corporate kit', 50, 0],
  ['KIT-1', 'Governing instrument filed in the kit (articles, operating agreement, bylaws, charter, amendment)', 25, 0],
  ['ORG-1', 'Organization profile completed (legal name, EIN, address, contact)', 25, 0],
  ['BUD-1', 'Annual budget adopted', 25, 0],
  ['BNK-1', 'Bank reconciliation finished at 0.00 for one account and one month', 25, 0],
  ['KIT-2', 'Minutes, resolution or roster made in the kit', 15, 0],
  ['KCH-2', 'Standard operating procedure written, numbered and approved', 15, 0],
  ['CMP-1', 'Compliance item marked done before its due date', 15, 0],
  ['STK-4', 'Physical count completed for a location', 15, 15],
  ['OFF-1', 'Officer or director appointed with term and authority', 10, 0],
  ['ORG-2', 'Logo uploaded and chosen', 10, 10],
  ['KCH-1', 'Recipe written on the standardized recipe format, every section filled', 10, 0],
  ['KCH-3', 'Permit or food handler card recorded with number, dates and holder, and its expiry entered as a compliance reminder', 10, 0],
  ['RPT-1', 'Financial report saved to the vault', 10, 20],
  ['TSK-1', 'Officer task completed', 10, 50],
  ['EXP-1', 'Kit exported or full backup taken', 10, 10],
  ['ACC-1', 'Account added to the chart of accounts', 5, 25],
  ['FND-1', 'Fund added', 5, 10],
  ['INV-2', 'Invoice paid in full', 5, 50],
  ['BIL-2', 'Bill paid by its due date', 5, 50],
  ['STK-2', 'Harvest recorded at the farm', 5, 25],
  ['STK-3', 'Farm produce transferred to the kitchen and posted to both ledgers', 5, 25],
  ['JNL-1', 'Balanced journal entry posted by hand', 2, 20],
  ['INV-1', 'Invoice issued', 2, 20],
  ['BIL-1', 'Bill entered and posted', 2, 20],
  ['REC-1', 'Receipt attached to its entry', 2, 20],
  ['STK-1', 'Inventory item added with location, unit and unit cost', 2, 20],
  ['STK-5', 'Waste entry recorded', 2, 10],
].map(([code, activity, tokens, limit]) => ({ code, activity, tokens, limit }));
// The business steps (lib/steps.js) that have codes of their own, after the Token Index's codes.
const { STEPS } = require('./steps');
for (const st of STEPS) if (!CODES.some(c => c.code === st.code)) CODES.push({ code: st.code, activity: st.step, tokens: st.tokens, limit: 0 });
const BY_CODE = Object.fromEntries(CODES.map(c => [c.code, c]));
const SMALL_DAILY_CAP = 200; // codes worth 5 tokens or fewer, per person per day

const GOVERNING = /FORMATION|CHARTER|ARTICLES|OPERATING AGREEMENT|BYLAWS|DECLARATION|AMENDMENTS|CONSTITUTION|INCORPORAT/i;
const MINUTES = /MINUTES|RESOLUTION|OFFICERS AND BOARD|ROSTER/i;

class Tokens {
  constructor({ audit, books, org, ops, tasks, receipts, steps }) { Object.assign(this, { audit, books, org, ops, tasks, receipts, steps }); }

  // The code an audit line earns, and the record it is for. `null` when the line earns nothing.
  classify(r, look) {
    const { area, action, record } = r;
    const kitFile = () => {
      if (/101\. RECIPES/i.test(record)) return 'KCH-1';
      if (/102\. STANDARD OPERATING PROCEDURES/i.test(record)) return 'KCH-2';
      if (/PERMITS|FOOD HANDLER|FOOD WORKER/i.test(record)) return 'KCH-3';
      if (action === 'upload' && GOVERNING.test(record)) return 'KIT-1';
      if (action === 'template' || MINUTES.test(record)) return 'KIT-2';
      return null;
    };
    switch (area) {
      case 'entities': return action === 'saved' && look.entity(record) ? ['ENT-1', look.entity(record)] : null;
      case 'kit': {
        if (action === 'exported') return ['EXP-1', `${r.when.slice(0, 10)} ${record}`];
        if (action === 'upload' || action === 'template') { const c = kitFile(); return c ? [c, record] : null; }
        return null;
      }
      case 'backup': return action === 'downloaded' ? ['EXP-1', record] : null;
      case 'settings': return action === 'saved' && look.profileComplete() ? ['ORG-1', 'organization profile'] : null;
      case 'logos': return action === 'saved' ? ['ORG-2', record] : null;
      case 'budgets': return action === 'saved' ? ['BUD-1', record] : null;
      case 'recon': return action === 'finish' ? ['BNK-1', record] : null;
      case 'compliance': return action === 'done' ? ['CMP-1', `${record} ${r.when.slice(0, 10)}`] : null;
      case 'officers': return action === 'roster' ? ['KIT-2', record] : action === 'saved' && look.officer(record) ? ['OFF-1', look.officer(record)] : null;
      case 'reports': return action === 'save' ? ['RPT-1', record] : null;
      case 'tasks': return action === 'update' && look.taskDone(record) ? ['TSK-1', record] : null;
      case 'accounts': return action === 'saved' && look.account(record) ? ['ACC-1', look.account(record)] : null;
      case 'funds': return action === 'saved' && look.fund(record) ? ['FND-1', look.fund(record)] : null;
      case 'invoices': return action === 'post' ? ['INV-1', record] : action === 'pay' && look.paid('invoice', record) ? ['INV-2', record] : null;
      case 'bills': return action === 'post' ? ['BIL-1', record] : action === 'pay' && look.paid('bill', record, true) ? ['BIL-2', record] : null;
      case 'journal': return action === 'saved' && look.manualEntry(record) ? ['JNL-1', record] : null;
      case 'receipts': return action === 'saved' && look.receiptLinked(record) ? ['REC-1', record] : null;
      case 'waste': return action === 'saved' ? ['STK-5', record] : null;
      case 'steps': { const code = record.split(' ')[0]; return action === 'saved' && BY_CODE[code] ? [code, record] : null; }
      case 'payroll runs': return action === 'post' ? ['MNG-4', record] : null;
      case 'inventory': {
        if (action === 'transfer') return ['STK-3', `${record} ${r.when}`];
        if (action === 'move') { const m = look.movement(record, r.when.slice(0, 10)); return m ? [m, `${record} ${r.when}`] : null; }
        if (action === 'saved' && look.itemPriced(record)) return ['STK-1', look.itemPriced(record)];
        return null;
      }
      default: return null;
    }
  }

  lookups() {
    const safe = f => { try { return f(); } catch { return []; } };
    const ents = safe(() => this.books.entities()), accts = safe(() => this.books.accounts()), funds = safe(() => this.books.funds());
    const officers = safe(() => this.org.officers()), items = safe(() => this.org.items()), journal = safe(() => this.books.journal());
    const find = (list, rec, keys) => { const x = list.find(o => keys.some(k => String(o[k] ?? '') === String(rec))); return x ? String(x.id) : null; };
    const s = safe(() => this.books.s.readSettings());
    const doneSteps = safe(() => this.steps.list());
    return {
      entity: rec => find(ents, rec, ['id', 'name']),
      account: rec => find(accts, rec, ['id', 'code', 'name']),
      fund: rec => find(funds, rec, ['id', 'name']),
      officer: rec => find(officers, rec, ['id', 'name']),
      itemPriced: rec => { const i = items.find(o => [o.id, o.name].includes(rec)); return i && i.location && i.unit && Number(i.unit_cost) > 0 ? i.id : null; },
      movement: (rec, date) => { const i = items.find(o => o.id === rec); const ms = (i?.movements || []).filter(m => m.date === date);
        return ms.some(m => m.reason === 'harvested') ? 'STK-2' : ms.some(m => m.reason === 'count') ? 'STK-4' : null; },
      profileComplete: () => !!(s.legal_name && s.ein && s.address && (s.phone || s.email)),
      taskDone: rec => { try { return this.tasks.task(rec)?.status === 'Done'; } catch { return false; } },
      paid: (kind, rec, onTime) => { const d = safe(() => this.books.doc(kind, rec)); if (!d || d.status !== 'paid') return false;
        if (!onTime) return true; const last = (d.payments || []).filter(p => p && p.status !== 'void').map(p => p.date).sort().pop(); return !d.due_date || !last || last <= d.due_date; },
      manualEntry: rec => { const e = journal.find(j => j.id === rec); return !!e && e.source === 'manual'; },
      receiptLinked: rec => { const x = safe(() => this.receipts.list({})).find(o => o.id === rec); return !!x && !!(x.link || x.journal || x.entry); },
      withdrawn: (code, rec) => {
        if (code === 'JNL-1') return (journal.find(j => j.id === rec) || {}).status === 'void';
        if (code === 'INV-1' || code === 'INV-2') { const d = safe(() => this.books.doc('invoice', rec)); return !d || d.status === 'void'; }
        if (code === 'BIL-1' || code === 'BIL-2') { const d = safe(() => this.books.doc('bill', rec)); return !d || d.status === 'void'; }
        if (code === 'ENT-1') return !ents.some(e => e.id === rec);
        if (code === 'ACC-1') return !accts.some(a => a.id === rec);
        if (code === 'FND-1') return !funds.some(f => f.id === rec);
        if (code === 'OFF-1') return !officers.some(o => String(o.id) === rec);
        if (code === 'STK-1') return !items.some(i => i.id === rec);
        if (/^(STR|MNG)-/.test(code) && code !== 'MNG-4') return !doneSteps.some(x => x.id === rec);
        return false;
      },
    };
  }

  // Every award, oldest first, after the once-per-record rule, withdrawals, the daily limits and the 200-token daily cap.
  awards() {
    const look = this.lookups();
    const rows = this.audit.months().slice().reverse().flatMap(m => this.audit.rows(m).slice().reverse());
    const seen = new Map(); // code|record -> award
    for (const r of rows) {
      if (['deleted', 'void', 'delete', 'reopen', 'unregister'].includes(r.action)) { for (const [k, a] of seen) if (a.area === r.area && a.auditRecord === r.record) seen.delete(k); continue; }
      const hit = this.classify(r, look);
      if (!hit) continue;
      const [code, record] = hit, key = `${code}|${record}`;
      if (seen.has(key)) continue;
      seen.set(key, { when: r.when, date: r.when.slice(0, 10), who: r.who, code, record, area: r.area, auditRecord: r.record });
    }
    const out = [], perCode = new Map(), small = new Map();
    for (const a of seen.values()) {
      if (look.withdrawn(a.code, a.record)) continue;
      const c = BY_CODE[a.code], dayKey = `${a.who}|${a.date}`;
      const used = perCode.get(`${dayKey}|${a.code}`) || 0;
      if (c.limit && used + c.tokens > c.limit) continue;
      if (c.tokens <= 5 && (small.get(dayKey) || 0) + c.tokens > SMALL_DAILY_CAP) continue;
      perCode.set(`${dayKey}|${a.code}`, used + c.tokens);
      if (c.tokens <= 5) small.set(dayKey, (small.get(dayKey) || 0) + c.tokens);
      out.push({ when: a.when, who: a.who, code: a.code, activity: c.activity, tokens: c.tokens, record: a.record });
    }
    return out;
  }

  summary() {
    const awards = this.awards();
    const people = {}, codes = {};
    for (const a of awards) {
      const p = people[a.who] ||= { who: a.who, total: 0, count: 0 };
      p.total += a.tokens; p.count++;
      const c = codes[a.code] ||= { ...BY_CODE[a.code], count: 0, total: 0 };
      c.count++; c.total += a.tokens;
    }
    return { codes: CODES, people: Object.values(people).sort((a, b) => b.total - a.total), byCode: CODES.map(c => codes[c.code] || { ...c, count: 0, total: 0 }),
      awards: awards.slice().reverse(), total: awards.reduce((t, a) => t + a.tokens, 0), cap: SMALL_DAILY_CAP };
  }
}

module.exports = { Tokens, CODES };
