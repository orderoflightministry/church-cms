// DRMA tokens, awarded by the Token Index (DRAFT 3, TOKEN INDEX in 006. OPERATIONS/69. REPORTING). The Audit Log is the
// source of every award: its time, user, area, action and record prove the activity. An award is made once for each
// record, and a record voided, deleted or reversed withdraws it.
const CODES = [
  ['ENT-1', 'Entity formed with its corporate kit', 50, 0],
  ['KIT-1', 'Governing instrument filed in the kit (articles, operating agreement, bylaws, charter, amendment, purchase or sale agreement, dissolution)', 25, 0],
  ['ORG-1', 'Organization profile completed (legal name, EIN, address, contact)', 25, 0],
  ['ENT-2', 'Entity profile completed (legal name, kind, EIN, state, date of formation, address)', 25, 0],
  ['BUD-1', 'Annual or startup budget adopted', 25, 0],
  ['BNK-1', 'Bank reconciliation finished at 0.00 for one account and one month', 25, 0],
  ['CLS-1', 'Fiscal year closed', 25, 0],
  ['KIT-2', 'Minutes, resolution, notice, waiver of notice, roster, conflict of interest statement or handbook made in the kit', 15, 0],
  ['PLN-1', 'Business plan filed in the kit', 15, 0],
  ['KCH-2', 'Standard operating procedure written, numbered and approved', 15, 0],
  ['SHR-1', 'Shares or membership units issued and entered in the share ledger', 15, 0],
  ['TAX-1', 'Tax return or information return completed and saved', 15, 0],
  ['CMP-1', 'Compliance item marked done before its due date', 15, 0],
  ['STK-4', 'Physical count completed for a location', 15, 15],
  ['OFF-1', 'Officer or director appointed with term and authority', 10, 0],
  ['GOV-1', 'Registration, number, license, coverage or account obtained for the first time and recorded with its number and date', 10, 50],
  ['PLN-2', 'Market research, competitive analysis, SWOT analysis or marketing plan filed', 10, 0],
  ['PLN-3', 'Emergency, continuity, cybersecurity or fraud prevention plan filed', 10, 0],
  ['BNK-2', 'Business bank account opened and entered in the chart with the role of bank', 10, 10],
  ['PAY-1', 'Employee or contractor entered with withholding certificate (W-4) or taxpayer identification (W-9), and for an employee the employment eligibility form (I-9), on file', 10, 30],
  ['MRK-1', 'Trademark, seal, endorsement or acceptance entered in its register', 10, 20],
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
  ['PAY-2', 'Pay run posted', 5, 10],
  ['FIN-1', 'Capital contribution or loan received and posted to an equity or liability account', 5, 10],
  ['SHR-2', 'Transfer of shares or units recorded', 5, 25],
  ['FXA-1', 'Equipment or other fixed asset recorded with cost, date placed in service and useful life', 5, 20],
  ['PUB-1', 'Event or notice published', 5, 10],
  ['STK-2', 'Harvest recorded at the farm', 5, 25],
  ['STK-3', 'Farm produce transferred to the kitchen and posted to both ledgers', 5, 25],
  ['JNL-1', 'Balanced journal entry posted by hand', 2, 20],
  ['INV-1', 'Invoice issued', 2, 20],
  ['BIL-1', 'Bill entered and posted', 2, 20],
  ['REC-1', 'Receipt attached to its entry', 2, 20],
  ['STK-1', 'Inventory item added with location, unit and unit cost', 2, 20],
  ['STK-5', 'Waste entry recorded', 2, 10],
].map(([code, activity, tokens, limit]) => ({ code, activity, tokens, limit }));
// Steps on the Compliance Item (DRAFT 3): [Step, Frequency, Code]. A Step whose code is CMP-1 alone earns CMP-1 each time;
// any other earns GOV-1 the first time its item is marked done, and CMP-1 after.
const STEPS = [
  ['Zoning clearance for the place of business', 'once', 'GOV-1'],
  ['Assumed name (DBA) registered', 'once', 'GOV-1'],
  ['Domain name registered', 'once, then annually', 'GOV-1, then CMP-1'],
  ['Registered agent appointed', 'once', 'GOV-1'],
  ['Initial report or tax board registration filed', 'once', 'GOV-1'],
  ['Foreign qualification (certificate of authority) obtained', 'once', 'GOV-1'],
  ['Certificate of good standing obtained', 'once', 'GOV-1'],
  ['Tax exemption recognized', 'once', 'GOV-1'],
  ['S corporation election (Form 2553) filed', 'once', 'GOV-1'],
  ['State tax number obtained', 'once', 'GOV-1'],
  ['Sales tax permit obtained', 'once', 'GOV-1'],
  ['Employer registration with the state workforce agency', 'once', 'GOV-1'],
  ['Business license or permit obtained', 'once, then at renewal', 'GOV-1, then CMP-1'],
  ["Insurance bound (workers' compensation, unemployment, disability, liability, property)", 'once, then at renewal', 'GOV-1, then CMP-1'],
  ['Merchant services or payment processor account opened', 'once', 'GOV-1'],
  ['Business credit established', 'once', 'GOV-1'],
  ['Trademark application filed', 'once', 'GOV-1'],
  ['New employee reported to the state directory', 'once for each hire', 'GOV-1'],
  ['Workplace posters displayed', 'once, then on revision', 'GOV-1, then CMP-1'],
  ['Federal contractor registration', 'once, then annually', 'GOV-1, then CMP-1'],
  ['Registrations, licenses and names cancelled on closing', 'once', 'GOV-1'],
  ['EIN deactivation requested on closing', 'once', 'GOV-1'],
  ['Annual report or biennial statement filed', 'annually or biennially', 'CMP-1'],
  ['Franchise tax paid', 'annually', 'CMP-1'],
  ['Estimated tax paid', 'quarterly', 'CMP-1'],
  ['Sales tax return filed', 'monthly or quarterly', 'CMP-1'],
  ['Payroll tax deposit made', 'monthly or semiweekly', 'CMP-1'],
  ['Annual meeting of directors and of shareholders or members held', 'annually', 'CMP-1'],
].map(([step, frequency, code]) => ({ step, frequency, code }));
const BY_CODE = Object.fromEntries(CODES.map(c => [c.code, c]));
const SMALL_DAILY_CAP = 200; // codes worth 5 tokens or fewer, per person per day

const GOVERNING = /FORMATION|CHARTER|ARTICLES|OPERATING AGREEMENT|BYLAWS|DECLARATION|AMENDMENT|CONSTITUTION|INCORPORAT|PURCHASE AGREEMENT|FRANCHISE AGREEMENT|SALE AGREEMENT|DISSOLUTION/i;
const MINUTES = /MINUTES|RESOLUTION|OFFICERS AND BOARD|ROSTER|NOTICE|WAIVER|HANDBOOK|CONFLICT/i;
const PLANS = [['PLN-1', /BUSINESS PLAN/i], ['PLN-2', /MARKET|RESEARCH|COMPETITIVE|SWOT/i], ['PLN-3', /EMERGENCY|CONTINUITY|CYBERSECURITY|FRAUD/i]];

class Tokens {
  constructor({ audit, books, org, ops, tasks, receipts, budgets }) { Object.assign(this, { audit, books, org, ops, tasks, receipts, budgets }); }

  // The awards an audit line earns, each as [code, record]. Empty when the line earns nothing.
  classify(r, look) {
    const { area, action, record } = r;
    const base = record.split('/').pop();
    const kitFile = () => {
      if (/101\. RECIPES/i.test(record)) return 'KCH-1';
      if (/102\. STANDARD OPERATING PROCEDURES/i.test(record)) return 'KCH-2';
      if (/PERMITS|FOOD HANDLER|FOOD WORKER/i.test(record)) return 'KCH-3';
      if (action === 'upload') { const p = PLANS.find(([, re]) => re.test(base)); if (p) return p[0]; }
      if (action === 'upload' && GOVERNING.test(record)) return 'KIT-1';
      if (action === 'template' || MINUTES.test(record)) return 'KIT-2';
      return null;
    };
    const one = (code, rec) => code ? [[code, rec]] : [];
    switch (area) {
      case 'entities': { const id = action === 'saved' && look.entity(record); return id ? [['ENT-1', id], ...(look.entityComplete(id) ? [['ENT-2', id]] : [])] : []; }
      case 'kit': {
        if (action === 'exported') return one('EXP-1', `${r.when.slice(0, 10)} ${record}`);
        if (action === 'upload' || action === 'template') return one(kitFile(), record);
        return [];
      }
      case 'backup': return action === 'downloaded' ? one('EXP-1', record) : [];
      // Since 2.6.0 a backup or kit .zip is saved to the exports folder instead of downloaded, and logged as an export.
      // The member ID-card .zip is not a kit export or backup.
      case 'export': return action === 'saved' && /\.zip\b/i.test(record) && !/id-cards-/i.test(record) ? one('EXP-1', record) : [];
      case 'settings': return action === 'saved' && look.profileComplete() ? one('ORG-1', 'organization profile') : [];
      case 'logos': return action === 'saved' ? one('ORG-2', record) : [];
      case 'budgets': return action === 'saved' ? one('BUD-1', record) : [];
      case 'close': return action === 'saved' && /^\d{4}$/.test(record) ? one('CLS-1', record) : [];
      case 'recon': return action === 'finish' ? one('BNK-1', record) : [];
      case 'compliance': return action === 'done' ? look.compliance(record, r.when) : [];
      case 'officers': return action === 'roster' ? one('KIT-2', record) : action === 'saved' && look.officer(record) ? one('OFF-1', look.officer(record)) : [];
      case 'reports': return action === 'save' ? one('RPT-1', record) : [];
      case 'tasks': return action === 'update' && look.taskDone(record) ? one('TSK-1', record) : [];
      case 'accounts': { const id = action === 'saved' && look.account(record); return id ? [['ACC-1', id], ...(look.isBank(id) ? [['BNK-2', id]] : [])] : []; }
      case 'funds': return action === 'saved' && look.fund(record) ? one('FND-1', look.fund(record)) : [];
      case 'invoices': return action === 'post' ? one('INV-1', record) : action === 'pay' && look.paid('invoice', record) ? one('INV-2', record) : [];
      case 'bills': return action === 'post' ? one('BIL-1', record) : action === 'pay' && look.paid('bill', record, true) ? one('BIL-2', record) : [];
      case 'journal': return action === 'saved' && look.manualEntry(record) ? one(look.funding(record) ? 'FIN-1' : 'JNL-1', record) : [];
      case 'receipts': return action === 'saved' && look.receiptLinked(record) ? one('REC-1', record) : [];
      case 'waste': return action === 'saved' ? one('STK-5', record) : [];
      case 'payroll runs': return action === 'post' ? one('PAY-2', record) : [];
      case 'payroll employees': return action === 'saved' && look.payPerson(record) ? one('PAY-1', record) : [];
      case 'tax filings': return action === 'saved' ? one('TAX-1', record) : [];
      case 'gaap filings': return action === 'saved' ? one('TAX-1', look.gaapKey(record)) : [];
      case 'events': return action === 'publish' ? one('PUB-1', record) : [];
      case 'messages': return action === 'news' ? one('PUB-1', `${r.when} ${record}`) : [];
      case 'marks seals': case 'marks endorsements': case 'marks acceptances': case 'marks trademarks':
        return ['saved', 'use'].includes(action) && record ? one('MRK-1', `${area} ${record}${action === 'use' ? ` ${r.when}` : ''}`) : [];
      case 'shares issue': return action === 'saved' ? one('SHR-1', record) : [];
      case 'shares transfer': return action === 'saved' ? one('SHR-2', record) : [];
      case 'fixed assets': return action === 'saved' && look.asset(record) ? one('FXA-1', record) : [];
      case 'inventory': {
        if (action === 'transfer') return one('STK-3', `${record} ${r.when}`);
        if (action === 'move') return one(look.movement(record, r.when.slice(0, 10)), `${record} ${r.when}`);
        if (action === 'saved' && look.itemPriced(record)) return one('STK-1', look.itemPriced(record));
        return [];
      }
      default: return [];
    }
  }

  lookups() {
    const safe = f => { try { return f(); } catch { return []; } };
    const ents = safe(() => this.books.entities()), accts = safe(() => this.books.accounts()), funds = safe(() => this.books.funds());
    const officers = safe(() => this.org.officers()), items = safe(() => this.org.items()), journal = safe(() => this.books.journal());
    const comp = safe(() => this.ops.compliance()), gaap = safe(() => this.ops.gaapFilings()), people = safe(() => this.ops.employees());
    const assets = safe(() => this.books.s.list('Fixed Assets'));
    const shares = safe(() => this.books.s.list('Share Ledger'));
    const find = (list, rec, keys) => { const x = list.find(o => keys.some(k => String(o[k] ?? '') === String(rec))); return x ? String(x.id) : null; };
    const s = safe(() => this.books.s.readSettings());
    const govGiven = new Set();
    const typeOf = id => (accts.find(a => a.id === String(id)) || {}).type;
    return {
      entity: rec => find(ents, rec, ['id', 'name']),
      entityComplete: id => { const e = ents.find(x => x.id === id); return !!e && ['legal_name', 'kind', 'ein', 'state', 'incorporated', 'address'].every(k => String(e[k] || '').trim()); },
      account: rec => find(accts, rec, ['id', 'code', 'name']),
      isBank: id => (accts.find(a => a.id === id) || {}).role === 'bank',
      fund: rec => find(funds, rec, ['id', 'name']),
      officer: rec => find(officers, rec, ['id', 'name']),
      asset: rec => { const a = assets.find(x => String(x.id) === rec); return !!a && Number(a.cost) > 0 && !!a.in_service && Number(a.life_years) > 0; },
      payPerson: rec => { const p = people.find(x => String(x.id) === rec); if (!p) return false;
        const contractor = /contractor|1099/i.test(String(p.worker_type || ''));
        return contractor ? !!(p.w9_on_file || p.w4_on_file) : !!(p.w4_on_file && p.i9_on_file); },
      gaapKey: rec => { const g = gaap.find(x => String(x.id) === rec); return g ? `${g.filing_type} ${String(g.fields?.tax_year || g.fields?.year || g.saved_at || '').slice(0, 4)} ${g.entity}` : rec; },
      compliance: (rec, when) => {
        const c = comp.find(x => String(x.id) === rec); if (!c) return [];
        const st = c.step && STEPS.find(x => x.step === c.step);
        if (st && st.code !== 'CMP-1' && !govGiven.has(c.id)) {
          govGiven.add(c.id);
          return [['GOV-1', st.step === 'New employee reported to the state directory' ? `${st.step}|${c.id}` : `${st.step}|${c.entity || 'main'}`]];
        }
        return [['CMP-1', `${rec} ${when.slice(0, 10)}`]];
      },
      itemPriced: rec => { const i = items.find(o => [o.id, o.name].includes(rec)); return i && i.location && i.unit && Number(i.unit_cost) > 0 ? i.id : null; },
      movement: (rec, date) => { const i = items.find(o => o.id === rec); const ms = (i?.movements || []).filter(m => m.date === date);
        return ms.some(m => m.reason === 'harvested') ? 'STK-2' : ms.some(m => m.reason === 'count') ? 'STK-4' : null; },
      profileComplete: () => !!(s.legal_name && s.ein && s.address && (s.phone || s.email)),
      taskDone: rec => { try { return this.tasks.task(rec)?.status === 'Done'; } catch { return false; } },
      // The person an award is about, when the record names one: the officer on a task, the person on an invoice, the holder of
      // shares issued or transferred. Otherwise the award goes to whoever made the record.
      about: (code, rec) => {
        try {
          if (code === 'TSK-1') { const t = this.tasks.task(rec); const o = t && t.assigned.map(id => this.tasks.officer(id)).find(Boolean); return o ? o.display : ''; }
          if (code === 'INV-1' || code === 'INV-2') { const d = this.books.doc('invoice', rec); const c = d && this.books.contact(d.contact); return c ? c.name : ''; }
          if (code === 'SHR-1' || code === 'SHR-2') { const x = shares.find(o => String(o.id) === String(rec)); return x ? String(x.holder || '').trim() : ''; }
        } catch {}
        return '';
      },
      paid: (kind, rec, onTime) => { const d = safe(() => this.books.doc(kind, rec)); if (!d || d.status !== 'paid') return false;
        if (!onTime) return true; const last = (d.payments || []).filter(p => p && p.status !== 'void').map(p => p.date).sort().pop(); return !d.due_date || !last || last <= d.due_date; },
      manualEntry: rec => { const e = journal.find(j => j.id === rec); return !!e && e.source === 'manual'; },
      funding: rec => { const e = journal.find(j => j.id === rec); return !!e && e.lines.some(l => Number(l.credit) > 0 && ['equity', 'liability'].includes(typeOf(l.account))); },
      receiptLinked: rec => { const x = safe(() => this.receipts.list({})).find(o => o.id === rec); return !!x && !!(x.link || x.journal || x.entry); },
      withdrawn: (code, rec) => {
        if (code === 'JNL-1' || code === 'FIN-1') return (journal.find(j => j.id === rec) || { status: 'void' }).status === 'void';
        if (code === 'INV-1' || code === 'INV-2') { const d = safe(() => this.books.doc('invoice', rec)); return !d || d.status === 'void'; }
        if (code === 'BIL-1' || code === 'BIL-2') { const d = safe(() => this.books.doc('bill', rec)); return !d || d.status === 'void'; }
        if (code === 'ENT-1' || code === 'ENT-2') return !ents.some(e => e.id === rec);
        if (code === 'ACC-1' || code === 'BNK-2') return !accts.some(a => a.id === rec);
        if (code === 'FND-1') return !funds.some(f => f.id === rec);
        if (code === 'OFF-1') return !officers.some(o => String(o.id) === rec);
        if (code === 'STK-1') return !items.some(i => i.id === rec);
        if (code === 'FXA-1') return !assets.some(a => String(a.id) === rec);
        if (code === 'GOV-1') return !this.lookupsCompDone(comp, rec);
        if (code === 'CLS-1') { const closed = safe(() => this.budgets.closed()) || ''; const to = safe(() => this.budgets.fiscal(rec).to); return !closed || !to || closed < to; }
        if (code === 'PAY-2') { const run = safe(() => this.ops.runs()).find(x => String(x.id) === rec); return !run || run.status === 'void'; }
        return false;
      },
    };
  }
  lookupsCompDone(comp, key) { const [step, who] = key.split('|'); return comp.some(c => c.step === step && (String(c.id) === who || (c.entity || 'main') === who) && (c.completed || []).length); }

  // Every award, oldest first, after the once-per-record rule, withdrawals, the daily limits and the 200-token daily cap.
  awards() {
    const look = this.lookups();
    const rows = this.audit.months().slice().reverse().flatMap(m => this.audit.rows(m).slice().reverse());
    const seen = new Map(); // code|record -> award
    for (const r of rows) {
      if (['deleted', 'void', 'delete', 'reopen', 'unregister'].includes(r.action)) { for (const [k, a] of seen) if ((a.area === r.area || a.area.startsWith(r.area + ' ')) && a.auditRecord === r.record) seen.delete(k); continue; }
      for (const [code, record] of this.classify(r, look)) {
        const key = `${code}|${record}`;
        const who = look.about(code, record) || r.who;
        if (!seen.has(key)) seen.set(key, { when: r.when, date: r.when.slice(0, 10), who, code, record, area: r.area, auditRecord: r.record });
      }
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

  // names: the names a signed-in person goes by (account name, email, linked person, officer records). Without names, everyone.
  summary(names = null) {
    const mine = names && new Set(names.map(n => String(n || '').trim().toLowerCase()).filter(Boolean));
    const awards = this.awards().filter(a => !mine || mine.has(String(a.who).trim().toLowerCase()));
    const people = {}, codes = {};
    for (const a of awards) {
      const p = people[a.who] ||= { who: a.who, total: 0, count: 0 };
      p.total += a.tokens; p.count++;
      const c = codes[a.code] ||= { ...BY_CODE[a.code], count: 0, total: 0 };
      c.count++; c.total += a.tokens;
    }
    // The Token Index (codes, tokens, limits, steps) is for the owner, who alone signs in to DRMA; members and officers never see it.
    return { codes: CODES, steps: STEPS, people: Object.values(people).sort((a, b) => b.total - a.total), byCode: CODES.map(c => codes[c.code] || { ...c, count: 0, total: 0 }),
      awards: awards.slice().reverse(), total: awards.reduce((t, a) => t + a.tokens, 0), cap: SMALL_DAILY_CAP };
  }
}

module.exports = { Tokens, CODES, STEPS };
