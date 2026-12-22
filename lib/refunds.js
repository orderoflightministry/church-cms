// Refund Claims (Tax Filings): Forms 4466, 1120-X and 1139, laid out line for line from the IRS forms
// (Rev. December 2025), filled from the books of one organization for one tax year. Figures the books do not
// hold (estimated tax deposits, tax shown on a filed return) are typed in and saved with the worksheet.
// The worksheet is a working paper for the preparer; it files nothing.
const FOLDER = 'Tax Filings/Refund Claims';
const RATE = 0.21; // IRC §11(b): "21 percent of taxable income"

class Refunds {
  constructor(store, books) { this.s = store; this.b = books; }

  // Revenue, deductions and taxable income per books for each year of one entity, from one read of the journal.
  yearsFigures(years, entity) {
    const start = (this.s.readSettings().fiscal_year_start || '01-01');
    const accts = new Map(this.b.accounts().map(x => [x.id, x]));
    const lines = this.b.postedLines({ entity });
    return years.map(year => {
      const from = `${year}-${start}`, to = new Date(Date.parse(`${Number(year) + 1}-${start}T00:00:00Z`) - 864e5).toISOString().slice(0, 10);
      let income = 0, deductions = 0, bad = 0, est = 0;
      for (const l of lines) {
        if (l.date < from || l.date > to) continue;
        const a = accts.get(l.account) || {}, net = (Number(l.debit) || 0) - (Number(l.credit) || 0);
        if (a.type === 'revenue') income -= net;
        if (a.type === 'expense') deductions += net;
        if (/bad debt/i.test(a.name || '')) bad += net;
        if (/estimated (income )?tax/i.test(a.name || '')) est += net;
      }
      const r = v => Math.round(v * 100) / 100;
      return { year, from, to, income: r(income), deductions: r(deductions), taxable: r(income - deductions), bad_debts: r(bad), estimated_tax: r(est) };
    });
  }

  get(year, entity) {
    const id = `${year} ${entity}`;
    const saved = this.s.get(FOLDER, id) || {};
    const [books, ...prior] = this.yearsFigures([0, 1, 2, 3].map(n => String(Number(year) - n)), entity);
    return { id, year, entity, rate: RATE, books, prior, entries: saved.entries || {}, checks: saved.checks || {}, saved_at: saved.saved_at || '' };
  }

  save(input) {
    const year = String(input.year || ''), entity = String(input.entity || 'main');
    if (!/^\d{4}$/.test(year)) throw new Error('Choose the tax year.');
    const id = `${year} ${entity}`;
    const rec = { id, year, entity, entries: input.entries || {}, checks: input.checks || {}, saved_at: new Date().toISOString(), tags: ['church-cms/refund-claims'] };
    const name = entity === 'main' ? (this.s.readSettings().name || 'church') : ((this.b.entity(entity) || {}).name || entity);
    const body = `# Refund claims worksheet ${year}: ${name}\n\nWorking paper for Forms 4466, 1120-X and 1139. Open it in DRMA, Tax Filings, Refund Claims.\n`;
    return this.s.save(FOLDER, rec, `Refund claims ${year}.md`, body);
  }
}

module.exports = { Refunds, RATE };
