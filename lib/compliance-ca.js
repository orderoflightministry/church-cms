// Filing reminders for a California nonprofit public benefit corporation, created on the compliance calendar
// when such a sub-corporation is added. Each reminder names its source. Checked 2026-12-17 against the pages listed
// (the statutes read in full on leginfo.legislature.ca.gov);
// dates fall from the corporation's date of incorporation and its fiscal year end, and every one can be changed.
const SOURCE = 'ca-nonprofit';
// The Token Index step each kind of reminder belongs to (lib/tokens.js STEPS), so marking it done earns its tokens.
function stepFor(title) {
  if (/^Statement of Information/.test(title)) return 'Annual report or biennial statement filed';
  if (/exemption application|Franchise Tax Board exemption/.test(title)) return 'Tax exemption recognized';
  if (/annual tax \$800|corporation return \(Form 100\)|S corporation return \(Form 100S\)/.test(title)) return 'Franchise tax paid';
  if (/estimated fee/.test(title)) return 'Estimated tax paid';
  return '';
}

const pad = n => String(n).padStart(2, '0');
// A date some months and days after a year end (month-day). A year ending on a month's last day counts months
// to the last day of the later month (December 31 plus 4 months is April 30). Counted in years without February 29.
function afterYearEnd(fye, months, days = 0) {
  const [m, d] = String(fye || '12-31').split('-').map(Number);
  const last = (y, mo) => new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  const endOfMonth = d >= last(2026, m - 1);
  const tm = m - 1 + months, y = 2026 + Math.floor(tm / 12), mo = ((tm % 12) + 12) % 12;
  const t = new Date(Date.UTC(y, mo, endOfMonth ? last(y, mo) : Math.min(d, last(y, mo))));
  t.setUTCDate(t.getUTCDate() + days);
  return `${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
// The 15th day of the 5th month after the year ends (IRC 6072(e)); the FTB and the Attorney General use the same day.
const fifteenthOfFifth = fye => { const m = Number(String(fye || '12-31').split('-')[0]); return `${pad(((m - 1 + 5) % 12) + 1)}-15`; };
const addDays = (date, n) => { const t = new Date(date + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const lastDayOfMonth = date => { const [y, m] = date.split('-').map(Number); return `${pad(m)}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}`; };
const isCalifornia = e => /^(ca|calif\.?|california)$/i.test(String(e.state || '').trim());
const isNonprofit = e => /non-?profit/i.test(String(e.kind || ''));

// The reminders for one entity. incorporated is YYYY-MM-DD; fiscal_year_end is MM-DD (December 31 when blank).
function californiaNonprofitReminders(e) {
  const name = e.name, fye = /^\d{2}-\d{2}$/.test(String(e.fiscal_year_end || '')) ? e.fiscal_year_end : '12-31';
  const inc = /^\d{4}-\d{2}-\d{2}$/.test(String(e.incorporated || '')) ? e.incorporated : '';
  const due5 = fifteenthOfFifth(fye);
  // Yearly returns start after the first fiscal year ends; other yearly items from incorporation.
  const firstYearEnd = inc ? `${Number(inc.slice(0, 4)) + (inc.slice(5) > fye ? 1 : 0)}-${fye}` : '';
  const afterFirstYear = firstYearEnd ? { start: addDays(firstYearEnd, 1) } : {}, fromIncorporation = inc ? { start: inc } : {};
  // The first quarterly payroll report is for the quarter in which the corporation was formed.
  const firstQuarter = inc ? (() => { const y = Number(inc.slice(0, 4)), q = Math.ceil(Number(inc.slice(5, 7)) / 3); return { start: addDays(new Date(Date.UTC(y, q * 3, 0)).toISOString().slice(0, 10), 1) }; })() : {};
  const out = [];
  const add = (title, frequency, due, area, notes, extra = {}) => out.push({ title: `${title}: ${name}`, frequency, due, area, entity: e.id, notes, source: SOURCE, step: stepFor(title), ...extra });
  if (inc) {
    if (addDays(inc, 90) >= new Date().toISOString().slice(0, 10)) add('Statement of Information (SI-100), first', 'once', addDays(inc, 90), 'State',
      'File with the Secretary of State within 90 days after the articles were filed: the names and addresses of the chief executive officer, secretary and chief financial officer, the addresses of the corporation, and the agent for service of process. Fee $20. Corporations Code 6210. https://www.sos.ca.gov/business-programs/business-entities/statements');
    add('Statement of Information (SI-100), every two years', 'biennially', lastDayOfMonth(inc), 'State',
      'File every two years. The filing period is the month the articles were filed and the five months before it; this date is the end of that period. Fee $20. Corporations Code 6210. https://www.sos.ca.gov/business-programs/business-entities/statements',
      { anchor_year: Number(inc.slice(0, 4)) + 2 });
    add('Attorney General charity registration (CT-1)', 'once', addDays(inc, 30), 'State',
      'Register with the Attorney General\'s Registry of Charitable Trusts within 30 days after the corporation first receives property. Change this date to 30 days after the first gift, grant or other property arrives. Fee $50. Government Code 12585. https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=GOV&sectionNum=12585. and https://oag.ca.gov/charities/initial-reg');
    const [y, m] = inc.split('-').map(Number), t = new Date(Date.UTC(y, m - 1 + 27 + 1, 0));
    add('IRS exemption application (Form 1023 or 1023-EZ), 27-month deadline', 'once', t.toISOString().slice(0, 10), 'Federal',
      'Filed within 27 months after the end of the month of incorporation and approved, the exemption runs from incorporation; filed later, from the filing date. Form 1023-EZ ($275) only if gross receipts did not and are not expected to exceed $50,000 in any of the past or next 3 years and assets are $250,000 or less (see its eligibility worksheet); otherwise Form 1023 ($600). Fees: Rev. Proc. 2026-5. https://www.irs.gov/instructions/i1023ez and https://www.irs.gov/irb/2026-01_IRB');
    add('Franchise Tax Board exemption (Form 3500A or 3500)', 'once', addDays(inc, 90), 'State',
      'Form 3500A, mailed with an original signature and a copy of the IRS determination letter, once the letter arrives (exemption then runs from the federal effective date); Form 3500 otherwise. No filing deadline was confirmed: this date is a reminder only, change it as needed. https://www.ftb.ca.gov/forms/misc/3500A-instructions.html');
  }
  add('Attorney General annual renewal (RRF-1)', 'annually', afterYearEnd(fye, 4, 15), 'State',
    'Due 4 months and 15 days after the fiscal year ends (November 15 with an IRS extension). Fee from $25, by revenue. At $2 million or more in gross revenue (not counting government grants and contracts that require their own accounting), the financial statements must be audited by an independent CPA and open to the public within 9 months after year end (Government Code 12586(e)). https://oag.ca.gov/charities/renewals and https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=GOV&sectionNum=12586.', afterFirstYear);
  add('Franchise Tax Board return (Form 199 or 199N)', 'annually', due5, 'State',
    'Form 199N if normal gross receipts are $50,000 or less; Form 199 otherwise. Due the 15th day of the 5th month after the fiscal year ends. Form 109 too if unrelated business income is over $1,000, due the same day. https://www.ftb.ca.gov/forms/2025/2025-199-booklet.html and https://www.ftb.ca.gov/forms/2025/2025-109-booklet.html', afterFirstYear);
  add('IRS annual return (Form 990-N, 990-EZ or 990)', 'annually', due5, 'Federal',
    '990-N if gross receipts are normally $50,000 or less; 990-EZ if under $200,000 in receipts and under $500,000 in assets; Form 990 otherwise. Due the 15th day of the 5th month after the fiscal year ends (IRC 6072(e)). Form 990-T as well at $1,000 or more of unrelated business income. https://www.irs.gov/charities-non-profits/form-990-series-which-forms-do-exempt-organizations-file-filing-phase-in', afterFirstYear);
  add('Annual report to members and directors', 'annually', afterYearEnd(fye, 0, 120), 'Governance',
    'Within 120 days after the fiscal year ends: assets and liabilities, their principal changes, revenue and expenses (restricted and unrestricted), with the accountants\' report or an officer\'s certificate that it was prepared from the books without audit. Not required for members if gross revenue was under $25,000, but every director must still receive it, and any member who asks in writing (Corporations Code 6321). https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CORP&sectionNum=6321', afterFirstYear);
  add('Property tax welfare exemption claim', 'annually', '02-15', 'Local',
    'Only if the corporation owns or leases property it uses for its purpose. First claim an Organizational Clearance Certificate from the Board of Equalization (Revenue and Taxation Code 254.6), then file the claim with the county assessor by 5 p.m. on February 15 (RTC 255). A late claim recovers 90% of the tax if filed by the next lien date, 85% after (RTC 270). https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=RTC&sectionNum=254.6.', fromIncorporation);
  add('EDD payroll report (DE 9 and DE 9C)', 'quarterly', '01-31,04-30,07-31,10-31', 'Payroll',
    'Only with employees. The quarterly report is due the day after the quarter ends and late after the last day of the following month. A nonprofit may elect to pay the cost of benefits instead of unemployment insurance contributions (Unemployment Insurance Code 803). https://edd.ca.gov/en/payroll_taxes/due_dates_calendar/', { active: false, ...firstQuarter });
  return out;
}

// The church itself (Settings) when it is a California religious corporation. Most of a church's filings are on the
// calendar from the start; what California adds is the Statement of Information every two years (Corporations Code 9660
// applies 6210). Churches do not register with the Attorney General (Government Code 12583), do not file FTB Form 199
// (2025 Form 199 booklet, Exceptions), and do not file IRS Form 990 (IRC 6033(a)(3)(A)(i)) or apply for exemption (IRC 508(c)(1)(A)).
const settingsInCalifornia = s => /,\s*CA\b|\bCalifornia\b/i.test(String(s.city_state_zip || ''));
function californiaChurchReminders(s) {
  const inc = /^\d{4}-\d{2}-\d{2}$/.test(String(s.incorporated || '')) ? s.incorporated : '';
  if (s.org_type !== 'church' || !settingsInCalifornia(s) || !inc) return [];
  const y = Number(inc.slice(0, 4)), now = new Date().getUTCFullYear(), anchor = y + 2 * Math.max(1, Math.ceil((now - y) / 2));
  return [{ title: `Statement of Information (SI-100), every two years: ${s.name || 'Church'}`, step: 'Annual report or biennial statement filed', frequency: 'biennially', due: lastDayOfMonth(inc), anchor_year: anchor, area: 'State', entity: 'main', source: 'ca-church',
    notes: 'A California religious corporation files the Statement of Information every two years (Corporations Code 9660, which applies 6210). The filing period is the month the articles were filed and the five months before it; this date is its end. Fee $20. https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CORP&sectionNum=9660. and https://www.sos.ca.gov/business-programs/business-entities/statements' }];
}
function ensureChurchReminders(ops, s) {
  const have = new Set(ops.compliance().filter(c => c.source === 'ca-church').map(c => c.title.split(':')[0]));
  let n = 0;
  for (const r of californiaChurchReminders(s)) if (!have.has(r.title.split(':')[0])) { ops.saveCompliance(r); n++; }
  return n;
}

// Other kinds of organization: federal returns wherever the organization is, California filings when it is in California.
// Read 2026-12-17: IRC 6072, 6012, 644; Corporations Code 1502 and 17702.09; FTB 2025 booklets for Forms 100, 100S and 568;
// Probate Code 8800, 9100, 16061.7, 16062; Business and Professions Code 17910 and 17920; Corporations Code 18200.
const LEG = (code, sec) => `https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=${code}&sectionNum=${sec}.`;
const fifteenthOf = (fye, n) => { const m = Number(String(fye || '12-31').split('-')[0]); return `${pad(((m - 1 + n) % 12) + 1)}-15`; };
const addMonths = (date, n) => { const [y, m, d] = date.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(Math.min(d, last))}`; };
function entityReminders(e) {
  const kind = String(e.kind || ''), ca = isCalifornia(e), name = e.name;
  const fye = /^\d{2}-\d{2}$/.test(String(e.fiscal_year_end || '')) ? e.fiscal_year_end : '12-31';
  const inc = /^\d{4}-\d{2}-\d{2}$/.test(String(e.incorporated || '')) ? e.incorporated : '';
  const firstYearEnd = inc ? `${Number(inc.slice(0, 4)) + (inc.slice(5) > fye ? 1 : 0)}-${fye}` : '';
  const afterFirstYear = firstYearEnd ? { start: addDays(firstYearEnd, 1) } : {};
  const out = [], add = (title, frequency, due, area, notes, extra = {}) => out.push({ title: `${title}: ${name}`, frequency, due, area, entity: e.id, notes, source: 'entity-rules', step: stepFor(title), ...extra });
  const federalSixOh72 = 'https://www.law.cornell.edu/uscode/text/26/6072';
  const statementOfInfo = (every, section, link) => {
    if (!inc) return;
    if (addDays(inc, 90) >= new Date().toISOString().slice(0, 10)) add('Statement of Information, first', 'once', addDays(inc, 90), 'State', `File with the Secretary of State within 90 days after the original articles were filed (Corporations Code ${section}). ${link}`);
    add(`Statement of Information, ${every === 'annually' ? 'every year' : 'every two years'}`, every, lastDayOfMonth(inc), 'State',
      `The filing period is the month the original articles were filed and the five months before it; this date is its end (Corporations Code ${section}). ${link}`, every === 'biennially' ? { anchor_year: Number(inc.slice(0, 4)) + 2 } : { start: addDays(inc, 91) });
  };
  if (/^(c-?)?corporation$/i.test(kind)) {   // "Corporation" alone, as older records say, is a C corporation
    add('Federal corporation return (Form 1120)', 'annually', fifteenthOf(fye, 4), 'Federal', `Due the 15th day of the 4th month after the tax year ends (IRC 6072(a)). ${federalSixOh72}`, afterFirstYear);
    if (ca) {
      statementOfInfo('annually', '1502', LEG('CORP', '1502'));
      add('California corporation return (Form 100)', 'annually', fifteenthOf(fye, 4), 'State', 'Due the 15th day of the 4th month after the tax year ends. The $800 minimum franchise tax applies from the second taxable year; a corporation incorporated on or after January 1, 2020 does not pay it in its first. https://www.ftb.ca.gov/forms/2025/2025-100-booklet.html and https://www.ftb.ca.gov/file/business/types/corporations/index.html', afterFirstYear);
    }
  } else if (/^s-?corporation$/i.test(kind)) {
    add('Federal S corporation return (Form 1120-S)', 'annually', fifteenthOf(fye, 3), 'Federal', `Due the 15th day of the 3rd month after the tax year ends (IRC 6072(b)). ${federalSixOh72}`, afterFirstYear);
    if (ca) {
      statementOfInfo('annually', '1502', LEG('CORP', '1502'));
      add('California S corporation return (Form 100S)', 'annually', fifteenthOf(fye, 3), 'State', 'Due the 15th day of the 3rd month after the tax year ends. Tax is the greater of 1.5% of income or the $800 minimum franchise tax. https://www.ftb.ca.gov/forms/2025/2025-100s-booklet.html', afterFirstYear);
    }
  } else if (/^llc$/i.test(kind)) {
    add('Federal partnership return (Form 1065), for an LLC taxed as a partnership', 'annually', fifteenthOf(fye, 3), 'Federal', `Due the 15th day of the 3rd month after the tax year ends (IRC 6072(b)). A single-member LLC reports on its owner's return instead; turn this off if so. ${federalSixOh72}`, afterFirstYear);
    if (ca) {
      statementOfInfo('biennially', '17702.09', LEG('CORP', '17702.09'));
      add('California LLC annual tax $800 (FTB 3522)', 'annually', fifteenthOf(fye, 4), 'State', 'Due the 15th day of the 4th month after the taxable year begins (April 15 for a calendar year). https://www.ftb.ca.gov/forms/2025/2025-568-booklet.html', inc ? { start: inc } : {});
      add('California LLC estimated fee (FTB 3536)', 'annually', fifteenthOf(fye, 6), 'State', 'The estimated LLC fee is due by the 15th day of the 6th month of the taxable year. https://www.ftb.ca.gov/forms/2025/2025-568-booklet.html', inc ? { start: inc } : {});
      add('California LLC return (Form 568)', 'annually', fifteenthOf(fye, 3), 'State', "Due the 15th day of the 3rd month after the taxable year ends for an LLC taxed as a partnership; a single-member LLC owned by a person files by the 15th day of the 4th month after the owner's year ends. https://www.ftb.ca.gov/forms/2025/2025-568-booklet.html", afterFirstYear);
    }
  } else if (/^sole/i.test(kind)) {
    add('Owner\'s income tax return with Schedule C (Form 1040)', 'annually', '04-15', 'Federal', `Due April 15 for a calendar year (IRC 6072(a)). ${federalSixOh72}`, afterFirstYear);
    if (ca && inc) add('Fictitious business name statement renewal', 'once', addMonths(inc, 60), 'Local',
      `Only when doing business under a name other than the owner's: file with the county clerk within 40 days of starting (B&P 17910); the statement expires five years after it was filed, or 40 days after a change in its facts (B&P 17920). Change this date to five years after the filing date. ${LEG('BPC', '17920')}`);
  } else if (/^trust$/i.test(kind)) {
    add('Trust income tax return (Form 1041)', 'annually', '04-15', 'Federal', `Required with any taxable income or $600 or more of gross income (IRC 6012(a)(4)). A trust's tax year is the calendar year (IRC 644), so it is due April 15 (IRC 6072(a)). https://www.law.cornell.edu/uscode/text/26/6012`);
    if (ca) add('Trustee\'s account to beneficiaries', 'annually', '03-31', 'Governance',
      `The trustee must account at least once a year, at termination and on a change of trustee, to each beneficiary to whom income or principal must or may currently be distributed (Probate Code 16062). This date was chosen by DRMA; change it as you like. A change of trustee, or the trust becoming irrevocable at a settlor's death, also requires notice to the beneficiaries and heirs within 60 days (Probate Code 16061.7). ${LEG('PROB', '16062')}`);
  } else if (/^estate$/i.test(kind)) {
    add('Estate income tax return (Form 1041)', 'annually', fifteenthOf(fye, 4), 'Federal', `Required when the estate has $600 or more of gross income (IRC 6012(a)(3)). Due the 15th day of the 4th month after its tax year ends (IRC 6072(a)). https://www.law.cornell.edu/uscode/text/26/6012`, afterFirstYear);
    if (ca && inc) {
      add('Inventory and appraisal to the court', 'once', addMonths(inc, 4), 'Court', `Within four months after letters are first issued to the personal representative (Probate Code 8800). For an estate, Date incorporated is the date the letters were issued. ${LEG('PROB', '8800')}`);
      add('Creditor claims period ends', 'once', addMonths(inc, 4), 'Court', `Creditors file claims by the later of four months after letters are first issued or 60 days after notice of administration was given to them (Probate Code 9100). ${LEG('PROB', '9100')}`);
    }
  }
  return out;
}
function ensureEntityReminders(ops, e) {
  if (!e) return 0;
  const list = isCalifornia(e) && isNonprofit(e) ? californiaNonprofitReminders(e) : entityReminders(e);
  const have = new Set(ops.compliance().filter(c => c.entity === e.id && (c.source === SOURCE || c.source === 'entity-rules')).map(c => c.title));
  let n = 0;
  for (const r of list) if (!have.has(r.title)) { ops.saveCompliance(r); n++; }
  return n;
}

// Adds the reminders an entity does not have yet. Returns how many were added.
function ensureCaliforniaReminders(ops, e) {
  if (!e || !isCalifornia(e) || !isNonprofit(e)) return 0;
  const have = new Set(ops.compliance().filter(c => c.entity === e.id && c.source === SOURCE).map(c => c.title));
  let n = 0;
  for (const r of californiaNonprofitReminders(e)) if (!have.has(r.title)) { ops.saveCompliance(r); n++; }
  return n;
}

// Corporations Code 5213: whoever is secretary, treasurer or chief financial officer may not also be president or chair.
const PRESIDING = /^(?!.*\b(vice|assistant|deputy)\b).*\b(president|chair|chairman|chairwoman|chairperson)\b/i;
const FINANCE_OR_SECRETARY = /^(?!.*\b(assistant|deputy)\b).*\b(secretary|treasurer|chief financial officer|cfo)\b/i;

module.exports = { californiaNonprofitReminders, ensureCaliforniaReminders, entityReminders, ensureEntityReminders, californiaChurchReminders, ensureChurchReminders, settingsInCalifornia, isCalifornia, isNonprofit, afterYearEnd, fifteenthOfFifth, PRESIDING, FINANCE_OR_SECRETARY, SOURCE };
