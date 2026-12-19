// IRS form line definitions for the Tax Filings worksheets. Every line of each
// covered part is listed in the form's own order, with the line numbers and
// wording transcribed from the IRS PDFs (2025 forms; 2026 estimated tax worksheets).
// Text in [brackets] marks a line the form prints without a label.
//
// Line kinds:
//   a  amount: filled from the ledger accounts mapped to it, or typed in
//   t  total: worked out the way the form says (Add, Subtract, Multiply); can be overridden
//   x  entry that is not a dollar amount (checkbox, choice, text); typed in
//   r  line the IRS marks "Reserved for future use"
//   h  numbered heading line with no entry of its own (its lettered lines follow)
// Formulas use {id} for another line (same column) and {id@col} for a given column, e.g. {X-32@begin}.
// Sections with bs: true have beginning-of-year and end-of-year columns.

const L = (line, label, kind = 'a', extra = {}) => ({ line, label, kind, ...(typeof extra === 'string' ? { f: extra } : extra) });
const T = (line, label, f, extra = {}) => L(line, label, 't', { f, ...extra });
const X = (line, label, options) => L(line, label, 'x', options ? { options } : {});
const sum = (p, ids) => ids.map(i => `{${p}${i}}`).join('+');
const g = a => String(a.group || '');
const n = (a, re) => re.test(a.name);

const FORMS = {
  990: {
    title: 'Form 990: Return of Organization Exempt From Income Tax', year: '2025',
    note: 'Churches and their integrated auxiliaries are not required to file Form 990; separately organized nonprofits usually are. Parts II through VII, XII and the schedules are questions and narrative and are not on this worksheet. Parts VIII and IX show column (A) only.',
    sections: [
      { prefix: 'H-', title: 'Heading', lines: [
        X('I', 'Tax-exempt status', ['501(c)(3)', '501(c)( ) (insert no.)', '4947(a)(1)', '527']),
        X('K', 'Form of organization', ['Corporation', 'Trust', 'Association', 'Other']),
      ] },
      { prefix: 'I-', title: 'Part I: Summary', lines: [
        X('1', "Briefly describe the organization's mission or most significant activities"),
        X('2', 'Check this box if the organization discontinued its operations or disposed of more than 25% of its net assets', ['Yes']),
        X('3', 'Number of voting members of the governing body (Part VI, line 1a)'),
        X('4', 'Number of independent voting members of the governing body (Part VI, line 1b)'),
        X('5', 'Total number of individuals employed in calendar year 2025 (Part V, line 2a)'),
        X('6', 'Total number of volunteers (estimate if necessary)'),
        L('7a', 'Total unrelated business revenue from Part VIII, column (C), line 12'),
        L('7b', 'Net unrelated business taxable income from Form 990-T, Part I, line 11'),
        T('8', 'Contributions and grants (Part VIII, line 1h)', '{VIII-1h}'),
        T('9', 'Program service revenue (Part VIII, line 2g)', '{VIII-2g}'),
        T('10', 'Investment income (Part VIII, column (A), lines 3, 4, and 7d)', '{VIII-3}+{VIII-4}+{VIII-7d}'),
        T('11', 'Other revenue (Part VIII, column (A), lines 5, 6d, 8c, 9c, 10c, and 11e)', '{VIII-5}+{VIII-6d}+{VIII-8c}+{VIII-9c}+{VIII-10c}+{VIII-11e}'),
        T('12', 'Total revenue—add lines 8 through 11 (must equal Part VIII, column (A), line 12)', '{I-8}+{I-9}+{I-10}+{I-11}'),
        T('13', 'Grants and similar amounts paid (Part IX, column (A), lines 1–3)', '{IX-1}+{IX-2}+{IX-3}'),
        T('14', 'Benefits paid to or for members (Part IX, column (A), line 4)', '{IX-4}'),
        T('15', 'Salaries, other compensation, employee benefits (Part IX, column (A), lines 5–10)', sum('IX-', ['5', '6', '7', '8', '9', '10'])),
        T('16a', 'Professional fundraising fees (Part IX, column (A), line 11e)', '{IX-11e}'),
        L('16b', 'Total fundraising expenses (Part IX, column (D), line 25)'),
        T('17', 'Other expenses (Part IX, column (A), lines 11a–11d, 11f–24e)', sum('IX-', ['11a', '11b', '11c', '11d', '11f', '11g', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24a', '24b', '24c', '24d', '24e'])),
        T('18', 'Total expenses. Add lines 13–17 (must equal Part IX, column (A), line 25)', '{I-13}+{I-14}+{I-15}+{I-16a}+{I-17}'),
        T('19', 'Revenue less expenses. Subtract line 18 from line 12', '{I-12}-{I-18}'),
      ] },
      { prefix: 'I-', title: 'Part I: Net Assets or Fund Balances', bs: true, lines: [
        T('20', 'Total assets (Part X, line 16)', '{X-16}'),
        T('21', 'Total liabilities (Part X, line 26)', '{X-26}'),
        T('22', 'Net assets or fund balances. Subtract line 21 from line 20', '{I-20}-{I-21}'),
      ] },
      { prefix: 'VIII-', title: 'Part VIII: Statement of Revenue', lines: [
        L('1a', 'Federated campaigns'), L('1b', 'Membership dues'), L('1c', 'Fundraising events'), L('1d', 'Related organizations'),
        L('1e', 'Government grants (contributions)'), L('1f', 'All other contributions, gifts, grants, and similar amounts not included above'),
        L('1g', 'Noncash contributions included in lines 1a–1f', 'a', { memo: true }),
        T('1h', 'Total. Add lines 1a–1f', sum('VIII-', ['1a', '1b', '1c', '1d', '1e', '1f'])),
        L('2a', '[Program service revenue: describe, with business code]'), L('2b', '[Program service revenue: describe, with business code]'),
        L('2c', '[Program service revenue: describe, with business code]'), L('2d', '[Program service revenue: describe, with business code]'),
        L('2e', '[Program service revenue: describe, with business code]'), L('2f', 'All other program service revenue'),
        T('2g', 'Total. Add lines 2a–2f', sum('VIII-', ['2a', '2b', '2c', '2d', '2e', '2f'])),
        L('3', 'Investment income (including dividends, interest, and other similar amounts)'),
        L('4', 'Income from investment of tax-exempt bond proceeds'), L('5', 'Royalties'),
        L('6a', 'Gross rents'), L('6b', 'Less: rental expenses'), T('6c', 'Rental income or (loss)', '{VIII-6a}-{VIII-6b}'), T('6d', 'Net rental income or (loss)', '{VIII-6c}'),
        L('7a', 'Gross amount from sales of assets other than inventory'), L('7b', 'Less: cost or other basis and sales expenses'),
        T('7c', 'Gain or (loss)', '{VIII-7a}-{VIII-7b}'), T('7d', 'Net gain or (loss)', '{VIII-7c}'),
        L('8a', 'Gross income from fundraising events (not including $ of contributions reported on line 1c). See Part IV, line 18'),
        L('8b', 'Less: direct expenses'), T('8c', 'Net income or (loss) from fundraising events', '{VIII-8a}-{VIII-8b}'),
        L('9a', 'Gross income from gaming activities. See Part IV, line 19'), L('9b', 'Less: direct expenses'),
        T('9c', 'Net income or (loss) from gaming activities', '{VIII-9a}-{VIII-9b}'),
        L('10a', 'Gross sales of inventory, less returns and allowances'), L('10b', 'Less: cost of goods sold'),
        T('10c', 'Net income or (loss) from sales of inventory', '{VIII-10a}-{VIII-10b}'),
        L('11a', '[Miscellaneous revenue: describe, with business code]'), L('11b', '[Miscellaneous revenue: describe, with business code]'),
        L('11c', '[Miscellaneous revenue: describe, with business code]'), L('11d', 'All other revenue'),
        T('11e', 'Total. Add lines 11a–11d', sum('VIII-', ['11a', '11b', '11c', '11d'])),
        T('12', 'Total revenue. See instructions', sum('VIII-', ['1h', '2g', '3', '4', '5', '6d', '7d', '8c', '9c', '10c', '11e'])),
      ] },
      { prefix: 'IX-', title: 'Part IX: Statement of Functional Expenses (column A)', lines: [
        L('1', 'Grants and other assistance to domestic organizations and domestic governments. See Part IV, line 21'),
        L('2', 'Grants and other assistance to domestic individuals. See Part IV, line 22'),
        L('3', 'Grants and other assistance to foreign organizations, foreign governments, and foreign individuals. See Part IV, lines 15 and 16'),
        L('4', 'Benefits paid to or for members'), L('5', 'Compensation of current officers, directors, trustees, and key employees'),
        L('6', 'Compensation not included above to disqualified persons (as defined under section 4958(f)(1)) and persons described in section 4958(c)(3)(B)'),
        L('7', 'Other salaries and wages'), L('8', 'Pension plan accruals and contributions (include section 401(k) and 403(b) employer contributions)'),
        L('9', 'Other employee benefits'), L('10', 'Payroll taxes'),
        L('11a', 'Fees for services (nonemployees): Management'), L('11b', 'Fees for services (nonemployees): Legal'), L('11c', 'Fees for services (nonemployees): Accounting'),
        L('11d', 'Fees for services (nonemployees): Lobbying'), L('11e', 'Professional fundraising services. See Part IV, line 17'), L('11f', 'Investment management fees'),
        L('11g', 'Other. (If line 11g amount exceeds 10% of line 25, column (A), amount, list line 11g expenses on Schedule O.)'),
        L('12', 'Advertising and promotion'), L('13', 'Office expenses'), L('14', 'Information technology'), L('15', 'Royalties'), L('16', 'Occupancy'), L('17', 'Travel'),
        L('18', 'Payments of travel or entertainment expenses for any federal, state, or local public officials'),
        L('19', 'Conferences, conventions, and meetings'), L('20', 'Interest'), L('21', 'Payments to affiliates'),
        L('22', 'Depreciation, depletion, and amortization'), L('23', 'Insurance'),
        L('24a', 'Other expenses: [itemize]'), L('24b', 'Other expenses: [itemize]'), L('24c', 'Other expenses: [itemize]'), L('24d', 'Other expenses: [itemize]'),
        L('24e', 'All other expenses'),
        T('25', 'Total functional expenses. Add lines 1 through 24e', sum('IX-', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11a', '11b', '11c', '11d', '11e', '11f', '11g', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24a', '24b', '24c', '24d', '24e'])),
        L('26', 'Joint costs. Complete this line only if the organization reported in column (B) joint costs from a combined educational campaign and fundraising solicitation', 'a', { memo: true }),
      ] },
      { prefix: 'X-', title: 'Part X: Balance Sheet', bs: true, lines: [
        L('1', 'Cash—non-interest-bearing'), L('2', 'Savings and temporary cash investments'), L('3', 'Pledges and grants receivable, net'), L('4', 'Accounts receivable, net'),
        L('5', 'Loans and other receivables from any current or former officer, director, trustee, key employee, creator or founder, substantial contributor, or 35% controlled entity or family member of any of these persons'),
        L('6', 'Loans and other receivables from other disqualified persons (as defined under section 4958(f)(1)), and persons described in section 4958(c)(3)(B)'),
        L('7', 'Notes and loans receivable, net'), L('8', 'Inventories for sale or use'), L('9', 'Prepaid expenses and deferred charges'),
        L('10a', 'Land, buildings, and equipment: cost or other basis. Complete Part VI of Schedule D'), L('10b', 'Less: accumulated depreciation', 'a', { neg: true }),
        T('10c', '[Land, buildings, and equipment, net: line 10a less line 10b]', '{X-10a}-{X-10b}'),
        L('11', 'Investments—publicly traded securities'), L('12', 'Investments—other securities. See Part IV, line 11'), L('13', 'Investments—program-related. See Part IV, line 11'),
        L('14', 'Intangible assets'), L('15', 'Other assets. See Part IV, line 11'),
        T('16', 'Total assets. Add lines 1 through 15 (must equal line 33)', sum('X-', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10c', '11', '12', '13', '14', '15'])),
        L('17', 'Accounts payable and accrued expenses'), L('18', 'Grants payable'), L('19', 'Deferred revenue'), L('20', 'Tax-exempt bond liabilities'),
        L('21', 'Escrow or custodial account liability. Complete Part IV of Schedule D'),
        L('22', 'Loans and other payables to any current or former officer, director, trustee, key employee, creator or founder, substantial contributor, or 35% controlled entity or family member of any of these persons'),
        L('23', 'Secured mortgages and notes payable to unrelated third parties'), L('24', 'Unsecured notes and loans payable to unrelated third parties'),
        L('25', 'Other liabilities (including federal income tax, payables to related third parties, and other liabilities not included on lines 17–24). Complete Part X of Schedule D'),
        T('26', 'Total liabilities. Add lines 17 through 25', sum('X-', ['17', '18', '19', '20', '21', '22', '23', '24', '25'])),
        L('27', 'Net assets without donor restrictions', 'a', { closing: 'unrestricted' }), L('28', 'Net assets with donor restrictions', 'a', { closing: 'restricted' }),
        L('29', 'Capital stock or trust principal, or current funds'), L('30', 'Paid-in or capital surplus, or land, building, or equipment fund'),
        L('31', 'Retained earnings, endowment, accumulated income, or other funds'),
        T('32', 'Total net assets or fund balances', sum('X-', ['27', '28', '29', '30', '31'])),
        T('33', 'Total liabilities and net assets/fund balances', '{X-26}+{X-32}'),
      ] },
      { prefix: 'XI-', title: 'Part XI: Reconciliation of Net Assets', lines: [
        T('1', 'Total revenue (must equal Part VIII, column (A), line 12)', '{VIII-12}'),
        T('2', 'Total expenses (must equal Part IX, column (A), line 25)', '{IX-25}'),
        T('3', 'Revenue less expenses. Subtract line 2 from line 1', '{XI-1}-{XI-2}'),
        T('4', 'Net assets or fund balances at beginning of year (must equal Part X, line 32, column (A))', '{X-32@begin}'),
        L('5', 'Net unrealized gains (losses) on investments'), L('6', 'Donated services and use of facilities'), L('7', 'Investment expenses'),
        L('8', 'Prior period adjustments'), L('9', 'Other changes in net assets or fund balances (explain on Schedule O)'),
        T('10', 'Net assets or fund balances at end of year. Combine lines 3 through 9 (must equal Part X, line 32, column (B))', sum('XI-', ['3', '4', '5', '6', '7', '8', '9'])),
      ] },
    ],
    map: a => a.type === 'revenue' ? (g(a) === 'Contributions' ? 'VIII-1f' : n(a, /interest/i) ? 'VIII-3' : n(a, /rent/i) ? 'VIII-6a' : g(a) === 'Enterprise Income' || n(a, /program|event/i) ? 'VIII-2f' : 'VIII-11d')
      : a.type === 'expense' ? (n(a, /benevolence/i) ? 'IX-2' : n(a, /salar|wage/i) ? 'IX-7' : n(a, /housing|benefit/i) ? 'IX-9' : n(a, /payroll tax/i) ? 'IX-10' : n(a, /professional|contract/i) ? 'IX-11g'
        : n(a, /software/i) ? 'IX-14' : n(a, /office/i) ? 'IX-13' : n(a, /utilit|rent|mortgage|repair/i) ? 'IX-16' : n(a, /depreciation/i) ? 'IX-22' : n(a, /insurance/i) ? 'IX-23' : 'IX-24e')
      : a.type === 'asset' ? (n(a, /savings/i) ? 'X-2' : g(a) === 'Cash' ? 'X-1' : g(a) === 'Receivables' ? 'X-4' : n(a, /inventor/i) ? 'X-8' : n(a, /prepaid/i) ? 'X-9' : n(a, /accumulated depreciation/i) ? 'X-10b' : g(a) === 'Fixed Assets' ? 'X-10a' : 'X-15')
      : a.type === 'liability' ? (n(a, /deferred/i) ? 'X-19' : n(a, /mortgage/i) ? 'X-23' : n(a, /due to/i) ? 'X-25' : g(a) === 'Current Liabilities' ? 'X-17' : 'X-25')
      : a.type === 'equity' ? (n(a, /with donor/i) && !n(a, /without/i) ? 'X-28' : 'X-27') : '',
  },

  '990-EZ': {
    title: 'Form 990-EZ: Short Form Return of Organization Exempt From Income Tax', year: '2025',
    note: 'For organizations with gross receipts under $200,000 and total assets under $500,000. Parts III through VI are questions and narrative and are not on this worksheet.',
    sections: [
      { prefix: 'I-', title: 'Part I: Revenue', lines: [
        L('1', 'Contributions, gifts, grants, and similar amounts received'), L('2', 'Program service revenue including government fees and contracts'),
        L('3', 'Membership dues and assessments'), L('4', 'Investment income'),
        L('5a', 'Gross amount from sale of assets other than inventory'), L('5b', 'Less: cost or other basis and sales expenses'),
        T('5c', 'Gain or (loss) from sale of assets other than inventory (subtract line 5b from line 5a)', '{I-5a}-{I-5b}'),
        L('6a', 'Gross income from gaming (attach Schedule G if greater than $15,000)'),
        L('6b', 'Gross income from fundraising events (not including $ of contributions from fundraising events reported on line 1) (attach Schedule G if the sum of such gross income and contributions exceeds $15,000)'),
        L('6c', 'Less: direct expenses from gaming and fundraising events'),
        T('6d', 'Net income or (loss) from gaming and fundraising events (add lines 6a and 6b and subtract line 6c)', '{I-6a}+{I-6b}-{I-6c}'),
        L('7a', 'Gross sales of inventory, less returns and allowances'), L('7b', 'Less: cost of goods sold'),
        T('7c', 'Gross profit or (loss) from sales of inventory (subtract line 7b from line 7a)', '{I-7a}-{I-7b}'),
        L('8', 'Other revenue (describe in Schedule O)'),
        T('9', 'Total revenue. Add lines 1, 2, 3, 4, 5c, 6d, 7c, and 8', sum('I-', ['1', '2', '3', '4', '5c', '6d', '7c', '8'])),
      ] },
      { prefix: 'I-', title: 'Part I: Expenses', lines: [
        L('10', 'Grants and similar amounts paid (list in Schedule O)'), L('11', 'Benefits paid to or for members'),
        L('12', 'Salaries, other compensation, and employee benefits'), L('13', 'Professional fees and other payments to independent contractors'),
        L('14', 'Occupancy, rent, utilities, and maintenance'), L('15', 'Printing, publications, postage, and shipping'), L('16', 'Other expenses (describe in Schedule O)'),
        T('17', 'Total expenses. Add lines 10 through 16', sum('I-', ['10', '11', '12', '13', '14', '15', '16'])),
      ] },
      { prefix: 'I-', title: 'Part I: Net Assets', lines: [
        T('18', 'Excess or (deficit) for the year (subtract line 17 from line 9)', '{I-9}-{I-17}'),
        T('19', "Net assets or fund balances at beginning of year (from line 27, column (A)) (must agree with end-of-year figure reported on prior year's return)", '{II-27@begin}'),
        L('20', 'Other changes in net assets or fund balances (explain in Schedule O)'),
        T('21', 'Net assets or fund balances at end of year. Combine lines 18 through 20', '{I-18}+{I-19}+{I-20}'),
      ] },
      { prefix: 'II-', title: 'Part II: Balance Sheets', bs: true, lines: [
        L('22', 'Cash, savings, and investments'), L('23', 'Land and buildings'), L('24', 'Other assets (describe in Schedule O)'),
        T('25', 'Total assets', '{II-22}+{II-23}+{II-24}'), L('26', 'Total liabilities (describe in Schedule O)'),
        T('27', 'Net assets or fund balances (line 27 of column (B) must agree with line 21)', '{II-25}-{II-26}'),
      ] },
    ],
    map: a => a.type === 'revenue' ? (g(a) === 'Contributions' ? 'I-1' : n(a, /interest/i) ? 'I-4' : g(a) === 'Enterprise Income' || n(a, /program|event/i) ? 'I-2' : 'I-8')
      : a.type === 'expense' ? (n(a, /benevolence|missions|outreach/i) ? 'I-10' : n(a, /pastor|salar|wage|housing|benefit|payroll/i) ? 'I-12' : n(a, /professional|contract/i) ? 'I-13'
        : n(a, /utilit|rent|mortgage|repair/i) ? 'I-14' : 'I-16')
      : a.type === 'asset' ? (g(a) === 'Cash' ? 'II-22' : n(a, /land|building/i) ? 'II-23' : 'II-24') : a.type === 'liability' ? 'II-26' : '',
  },

  '990-T': {
    title: 'Form 990-T: Exempt Organization Business Income Tax Return (with Schedule A)', year: '2025',
    note: 'Only income from a regularly carried on trade or business unrelated to the exempt purpose is taxable. Volunteer-run activities and sales of donated goods are excluded. Review every account mapped here. Schedule A Parts III through X are supporting detail and are not on this worksheet; Schedule A Part I shows column (C).',
    sections: [
      { prefix: 'A-I-', title: 'Schedule A, Part I: Unrelated Trade or Business Income', lines: [
        L('1a', 'Gross receipts or sales'), L('1b', 'Less returns and allowances'), T('1c', 'Balance', '{A-I-1a}-{A-I-1b}'),
        L('2', 'Cost of goods sold (Part III, line 8)'), T('3', 'Gross profit. Subtract line 2 from line 1c', '{A-I-1c}-{A-I-2}'),
        L('4a', 'Capital gain net income (attach Schedule D (Form 1041 or Form 1120)). See instructions'),
        L('4b', 'Net gain (loss) (Form 4797) (attach Form 4797). See instructions'), L('4c', 'Capital loss deduction for trusts'),
        L('5', 'Income (loss) from a partnership or an S corporation (attach statement)'), L('6', 'Rent income (Part IV)'),
        L('7', 'Unrelated debt-financed income (Part V)'), L('8', 'Interest, annuities, royalties, and rents from a controlled organization (Part VI)'),
        L('9', 'Investment income of section 501(c)(7), (9), or (17) organizations (Part VII)'), L('10', 'Exploited exempt activity income (Part VIII)'),
        L('11', 'Advertising income (Part IX)'), L('12', 'Other income (see instructions; attach statement)'),
        T('13', 'Total. Combine lines 3 through 12', sum('A-I-', ['3', '4a', '4b', '4c', '5', '6', '7', '8', '9', '10', '11', '12'])),
      ] },
      { prefix: 'A-II-', title: 'Schedule A, Part II: Deductions Not Taken Elsewhere', lines: [
        L('1', 'Compensation of officers, directors, and trustees (Part X)'), L('2', 'Salaries and wages'), L('3', 'Repairs and maintenance'), L('4', 'Bad debts'),
        L('5', 'Interest (attach statement). See instructions'), L('6', 'Taxes and licenses'), L('7', 'Depreciation (attach Form 4562). See instructions'),
        L('8a', 'Less depreciation claimed in Part III and elsewhere on return'), T('8b', '[Depreciation: line 7 less line 8a]', '{A-II-7}-{A-II-8a}'),
        L('9', 'Depletion'), L('10', 'Contributions to deferred compensation plans'), L('11', 'Employee benefit programs'),
        L('12', 'Excess exempt expenses (Part VIII)'), L('13', 'Excess readership costs (Part IX)'), L('14', 'Other deductions (attach statement)'),
        T('15', 'Total deductions. Add lines 1 through 14', sum('A-II-', ['1', '2', '3', '4', '5', '6', '8b', '9', '10', '11', '12', '13', '14'])),
        T('16', 'Unrelated business income before net operating loss deduction. Subtract line 15 from Part I, line 13, column (C)', '{A-I-13}-{A-II-15}'),
        L('17', 'Deduction for net operating loss. See instructions'),
        T('18', 'Unrelated business taxable income. Subtract line 17 from line 16', '{A-II-16}-{A-II-17}'),
      ] },
      { prefix: 'I-', title: 'Part I: Total Unrelated Business Taxable Income', lines: [
        T('1', 'Total of unrelated business taxable income computed from all unrelated trades or businesses (see instructions)', '{A-II-18}', { hint: 'From this worksheet\'s Schedule A. Add any other Schedule A you file.' }),
        L('2', 'Reserved for future use', 'r'),
        T('3', 'Add lines 1 and 2', '{I-1}'),
        L('4', 'Charitable contributions (see instructions for limitation rules)'),
        T('5', 'Total unrelated business taxable income before net operating losses. Subtract line 4 from line 3', '{I-3}-{I-4}'),
        L('6', 'Deduction for net operating loss. See instructions'),
        T('7', 'Total of unrelated business taxable income before specific deduction and section 199A deduction. Subtract line 6 from line 5', '{I-5}-{I-6}'),
        L('8', 'Specific deduction (generally $1,000, but see instructions for exceptions)', 'a', { def: 1000 }),
        L('9', 'Trusts. Section 199A deduction. See instructions'),
        T('10', 'Total deductions. Add lines 8 and 9', '{I-8}+{I-9}'),
        T('11', 'Unrelated business taxable income. Subtract line 10 from line 7. If line 10 is greater than line 7, enter zero', 'max0({I-7}-{I-10})'),
      ] },
      { prefix: 'II-', title: 'Part II: Tax Computation', lines: [
        T('1', 'Organizations taxable as corporations. Multiply Part I, line 11, by 21% (0.21)', 'round({I-11}*0.21)'),
        L('2', 'Trusts taxable at trust rates. See instructions for tax computation. Income tax on the amount on Part I, line 11, from: Tax rate schedule or Schedule D (Form 1041)'),
        L('3', 'Proxy tax. See instructions'), L('4a', 'Amount from Form 4255, Part I, line 3, column (q)'), L('4b', 'Other tax amounts. See instructions'),
        L('5', 'Alternative minimum tax'), L('6', 'Tax on noncompliant facility income. See instructions'),
        T('7', 'Total. Add lines 3 through 6 to line 1 or 2, whichever applies', sum('II-', ['1', '2', '3', '4a', '4b', '5', '6'])),
      ] },
      { prefix: 'III-', title: 'Part III: Tax and Payments', lines: [
        L('1a', 'Foreign tax credit (corporations attach Form 1118; trusts attach Form 1116)'), L('1b', 'Other credits (see instructions)'),
        L('1c', 'General business credit. Attach Form 3800 (see instructions)'), L('1d', 'Credit for prior-year minimum tax (attach Form 8801 or 8827)'),
        T('1e', 'Total credits. Add lines 1a through 1d', sum('III-', ['1a', '1b', '1c', '1d'])),
        T('2', 'Subtract line 1e from Part II, line 7', '{II-7}-{III-1e}'),
        L('3a', 'Amount from Form 4255, Part I, line 3, column (r) (see instructions)'), L('3b', 'Amount due from Form 8611'), L('3c', 'Amount due from Form 8697'),
        L('3d', 'Amount due from Form 8866'), L('3e', 'Other amounts due (see instructions)'),
        T('3f', 'Total amounts due. Add lines 3a through 3e', sum('III-', ['3a', '3b', '3c', '3d', '3e'])),
        T('4', 'Total tax. Add lines 2 and 3f (see instructions). Check if includes tax previously deferred under section 1294', '{III-2}+{III-3f}'),
        L('5a', 'Current net 965 tax liability paid from Form 965-A, Part II, column (k)'),
        L('5b', 'First installment of section 1062 applicable net tax liability. Enter amount from Form 1062, line 15'),
        L('6a', "Payments: Preceding year's overpayment credited to the current year"), L('6b', "Current year's estimated tax payments. Check if section 643(g) election applies"),
        L('6c', 'Tax deposited with Form 8868'), L('6d', 'Foreign organizations: Tax paid or withheld at source (see instructions)'), L('6e', 'Backup withholding (see instructions)'),
        L('6f', 'Credit for small employer health insurance premiums (attach Form 8941)'), L('6g', 'Elective payment election amount from Form 3800'),
        L('6h', 'Payment from Form 2439'), L('6i', 'Credit from Form 4136'), L('6j', 'Other (see instructions)'),
        L('6k', 'Section 1062 applicable net tax liability. Enter amount from Form 1062, line 14'),
        T('7', 'Total payments and section 1062 applicable net tax liability. Add lines 6a through 6k', sum('III-', ['6a', '6b', '6c', '6d', '6e', '6f', '6g', '6h', '6i', '6j', '6k'])),
        L('8', 'Estimated tax penalty (see instructions). Check if Form 2220 is attached'),
        T('9', 'Tax due. If line 7 is smaller than the total of lines 4, 5a, 5b, and 8, enter amount owed', 'max0({III-4}+{III-5a}+{III-5b}+{III-8}-{III-7})'),
        T('10', 'Overpayment. If line 7 is larger than the total of lines 4, 5a, 5b, and 8, enter amount overpaid', 'max0({III-7}-{III-4}-{III-5a}-{III-5b}-{III-8})'),
        X('11', 'Enter the amount of line 10 you want: Credited to 2026 estimated tax; Refunded (for a refund, also attach Form 8050)'),
      ] },
      { prefix: 'IV-', title: 'Part IV: Statements Regarding Certain Activities and Other Information', lines: [
        X('1', 'At any time during the 2025 calendar year, did the organization have an interest in or a signature or other authority over a financial account (bank, securities, or other) in a foreign country? If "Yes," enter the name of the foreign country', ['No', 'Yes']),
        X('2', 'During the tax year, did the organization receive a distribution from or was it the grantor of or transferor to a foreign trust?', ['No', 'Yes']),
        L('3', 'Enter the amount of tax-exempt interest received or accrued during the tax year', 'a', { memo: true }),
        L('4', 'Enter available pre-2018 NOL carryovers here', 'a', { memo: true }),
        X('5', 'Post-2017 NOL carryovers. Enter the Business Activity Code and available post-2017 NOL carryovers'),
        L('6a', 'Reserved for future use', 'r'), L('6b', 'Reserved for future use', 'r'),
      ] },
      { prefix: 'V-', title: 'Part V: Supplemental Information', lines: [X('1', 'Provide any additional information. See instructions')] },
    ],
    map: a => a.type === 'revenue' && g(a) === 'Enterprise Income' ? 'A-I-1a'
      : a.type === 'expense' && g(a) === 'Enterprises' ? (n(a, /waste|spoil/i) ? 'A-II-14' : n(a, /supplies|seed|feed|food/i) ? 'A-I-2' : 'A-II-14') : '',
  },

  1120: {
    title: 'Form 1120: U.S. Corporation Income Tax Return (page 1)', year: '2025',
    note: 'For a sub-corporation taxed as a C corporation. Run it for that entity only. Schedules C, J, K, L, M-1 and M-2 are not on this worksheet.',
    sections: [
      { prefix: '', title: 'Income', lines: [
        L('1a', 'Gross receipts or sales'), L('1b', 'Returns and allowances'), T('1c', 'Balance. Subtract line 1b from line 1a', '{1a}-{1b}'),
        L('2', 'Cost of goods sold (attach Form 1125-A)'), T('3', 'Gross profit. Subtract line 2 from line 1c', '{1c}-{2}'),
        L('4', 'Dividends and inclusions (Schedule C, line 23)'), L('5', 'Interest'), L('6', 'Gross rents'), L('7', 'Gross royalties'),
        L('8', 'Capital gain net income (attach Schedule D (Form 1120))'), L('9', 'Net gain or (loss) from Form 4797, Part II, line 17 (attach Form 4797)'),
        L('10', 'Other income (see instructions—attach statement)'), T('11', 'Total income. Add lines 3 through 10', sum('', ['3', '4', '5', '6', '7', '8', '9', '10'])),
      ] },
      { prefix: '', title: 'Deductions', lines: [
        L('12', 'Compensation of officers (see instructions—attach Form 1125-E)'), L('13', 'Salaries and wages (less employment credits)'), L('14', 'Repairs and maintenance'),
        L('15', 'Bad debts'), L('16', 'Rents'), L('17', 'Taxes and licenses'), L('18', 'Interest (see instructions)'), L('19', 'Charitable contributions'),
        L('20', 'Depreciation from Form 4562 not claimed on Form 1125-A or elsewhere on return (attach Form 4562)'), L('21', 'Depletion'), L('22', 'Advertising'),
        L('23', 'Pension, profit-sharing, etc., plans'), L('24', 'Employee benefit programs'), L('25', 'Energy efficient commercial buildings deduction (attach Form 7205)'),
        L('26', 'Other deductions (attach statement)'),
        T('27', 'Total deductions. Add lines 12 through 26', sum('', ['12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24', '25', '26'])),
        T('28', 'Taxable income before net operating loss deduction and special deductions. Subtract line 27 from line 11', '{11}-{27}'),
        L('29a', 'Net operating loss deduction (see instructions)'), L('29b', 'Special deductions (Schedule C, line 24)'), T('29c', 'Add lines 29a and 29b', '{29a}+{29b}'),
      ] },
      { prefix: '', title: 'Tax, Refundable Credits, and Payments', lines: [
        T('30', 'Taxable income. Subtract line 29c from line 28. See instructions', '{28}-{29c}'),
        L('31', 'Total tax (Schedule J, line 12)'),
        L('32', 'First installment of section 1062 applicable net tax liability. Enter amount from Form 1062, line 15'),
        L('33', 'Total payments, credits, and section 1062 applicable net tax liability (Schedule J, line 23)'),
        L('34', 'Estimated tax penalty. See instructions. Check if Form 2220 is attached'),
        T('35', 'Amount owed. If line 33 is smaller than the total of lines 31, 32, and 34, enter amount owed', 'max0({31}+{32}+{34}-{33})'),
        T('36', 'Overpayment. If line 33 is larger than the total of lines 31, 32, and 34, enter amount overpaid', 'max0({33}-{31}-{32}-{34})'),
        L('37a', 'Enter amount from line 36 you want: Credited to 2026 estimated tax'), L('37b', 'Enter amount from line 36 you want: Refunded'),
        X('37c', 'Routing number'), X('37d', 'Type', ['Checking', 'Savings']), X('37e', 'Account number'),
      ] },
    ],
    map: a => a.type === 'revenue' ? (n(a, /interest/i) ? '5' : n(a, /rent/i) ? '6' : g(a) === 'Contributions' ? '10' : '1a')
      : a.type === 'expense' ? (n(a, /cost of (goods|sales)|cogs/i) || (g(a) === 'Enterprises' && n(a, /supplies|seed|feed|food/i)) ? '2' : n(a, /salar|wage|pastor/i) ? '13' : n(a, /repair/i) ? '14' : n(a, /mortgage interest/i) ? '18' : n(a, /rent/i) ? '16'
        : n(a, /payroll tax/i) ? '17' : n(a, /benevolence/i) ? '19' : n(a, /depreciation/i) ? '20' : n(a, /benefit|housing/i) ? '24' : '26') : '',
  },

  1041: {
    title: 'Form 1041: U.S. Income Tax Return for Estates and Trusts (page 1)', year: '2025',
    note: 'For a trust or estate kept as its own entity in DRMA™. Schedules A, B, G, I and J are not on this worksheet.',
    sections: [
      { prefix: '', title: 'Heading', lines: [X('A', 'Type of entity', ['Decedent\'s estate', 'Simple trust', 'Complex trust', 'Qualified disability trust', 'ESBT (S portion only)', 'Grantor type trust', 'Bankruptcy estate–Ch. 7', 'Bankruptcy estate–Ch. 11', 'Pooled income fund'])] },
      { prefix: '', title: 'Income', lines: [
        L('1', 'Interest income'), L('2a', 'Total ordinary dividends'),
        L('2b(1)', 'Qualified dividends allocable to: (1) Beneficiaries', 'a', { memo: true }), L('2b(2)', 'Qualified dividends allocable to: (2) Estate or trust', 'a', { memo: true }),
        L('3', 'Business income or (loss). Attach Schedule C (Form 1040)'), L('4', 'Capital gain or (loss). Attach Schedule D (Form 1041)'),
        L('5', 'Rents, royalties, partnerships, other estates and trusts, etc. Attach Schedule E (Form 1040)'), L('6', 'Farm income or (loss). Attach Schedule F (Form 1040)'),
        L('7', 'Ordinary gain or (loss). Attach Form 4797'), L('8', 'Other income. List type and amount'),
        T('9', 'Total income. Combine lines 1, 2a, and 3 through 8', sum('', ['1', '2a', '3', '4', '5', '6', '7', '8'])),
      ] },
      { prefix: '', title: 'Deductions', lines: [
        L('10', 'Interest. Check if Form 4952 is attached'), L('11', 'Taxes'), L('12', 'Fiduciary fees. If only a portion is deductible under section 67(e), see instructions'),
        L('13', 'Charitable deduction (from Schedule A, line 7)'), L('14', 'Attorney, accountant, and return preparer fees. If only a portion is deductible under section 67(e), see instructions'),
        L('15a', 'Other deductions (attach schedule). See instructions for deductions allowable under section 67(e)'), L('15b', 'Net operating loss deduction. See instructions'),
        T('16', 'Add lines 10 through 15b', sum('', ['10', '11', '12', '13', '14', '15a', '15b'])),
        T('17', 'Adjusted total income or (loss). Subtract line 16 from line 9', '{9}-{16}'),
        L('18', 'Income distribution deduction (from Schedule B, line 15). Attach Schedules K-1 (Form 1041)'),
        L('19', 'Estate tax deduction including certain generation-skipping taxes (attach computation)'),
        L('20', 'Qualified business income deduction. Attach Form 8995 or 8995-A'), L('21', 'Exemption'),
        T('22', 'Add lines 18 through 21', sum('', ['18', '19', '20', '21'])),
      ] },
      { prefix: '', title: 'Tax and Payments', lines: [
        T('23', 'Taxable income. Subtract line 22 from line 17. If a loss, see instructions', '{17}-{22}'),
        L('24', 'Total tax (from Schedule G, Part I, line 9)'),
        L('25a', 'Current year net 965 tax liability paid from Form 965-A, Part II, column (k) (see instructions)'),
        L('25b', 'First installment of section 1062 applicable net tax liability. Enter amount from Form 1062, line 15'),
        L('26', 'Total payments (from Schedule G, Part II, line 19)'), L('27', 'Estimated tax penalty. See instructions'),
        T('28', 'Tax due. If line 26 is smaller than the total of lines 24, 25a, 25b, and 27, enter amount owed', 'max0({24}+{25a}+{25b}+{27}-{26})'),
        T('29', 'Overpayment. If line 26 is larger than the total of lines 24, 25a, 25b, and 27, enter amount overpaid', 'max0({26}-{24}-{25a}-{25b}-{27})'),
        L('30a', 'Amount of line 29 to be: Credited to 2026 estimated tax'), L('30b', 'Amount of line 29 to be: Refunded'),
      ] },
    ],
    map: a => a.type === 'revenue' ? (n(a, /interest/i) ? '1' : n(a, /rent/i) ? '5' : g(a) === 'Enterprise Income' ? (n(a, /farm/i) ? '6' : '3') : '8')
      : a.type === 'expense' ? (n(a, /interest/i) ? '10' : n(a, /tax/i) ? '11' : n(a, /professional/i) ? '14' : n(a, /benevolence|missions/i) ? '13' : '15a') : '',
  },

  '1041-ES': {
    title: 'Form 1041-ES: Estimated Income Tax for Estates and Trusts (2026 worksheet)', year: '2026',
    note: 'Payments are due April 15, 2026, June 15, 2026, September 15, 2026 and January 15, 2027 for calendar-year estates and trusts. The exemption is $600 for an estate, $300 for a trust that must distribute all income and $100 for other trusts.',
    sections: [
      { prefix: '', title: '2026 Estimated Tax Worksheet', lines: [
        L('1', 'Enter adjusted total income expected in 2026'), L('2', 'Enter any expected income distribution deduction'), L('3', 'Enter any estate tax deduction'),
        L('4', 'Enter exemption. See instructions'), T('5', 'Add lines 2 through 4', '{2}+{3}+{4}'),
        T('6', 'Taxable income of estate or trust. Subtract line 5 from line 1', '{1}-{5}'),
        L('7', 'Tax. Figure your tax on line 6 by using the 2026 Tax Rate Schedule'), L('8', 'Alternative minimum tax'),
        T('9', 'Add lines 7 and 8. Include any tax on lump-sum distributions from Form 4972', '{7}+{8}'), L('10', 'Credits (see instructions)'),
        T('11', 'Subtract line 10 from line 9. If zero or less, enter -0-', 'max0({9}-{10})'), L('12', 'Other taxes (see instructions)'),
        T('13', '2026 estimated tax. Add lines 11 and 12. Reduce this total by any credit you expect to claim on Form 4136', '{11}+{12}'),
        T('14a', 'Enter 90% of line 13 (66⅔% for farmers and fishermen (fishers))', 'round({13}*0.9)'),
        L('14b', 'Enter the tax shown on the 2025 Form 1041 (110% of that amount if the AGI on that return exceeds $150,000 and less than ⅔ of gross income for 2025 or 2026 is from farming or fishing)'),
        T('14c', 'Required annual payment. Enter the smaller of line 14a or 14b', 'min({14a},{14b})'),
        L('15', 'Income tax withheld and estimated to be withheld during 2026 and other refundable credits'),
        T('16', 'Subtract line 15 from line 14c', '{14c}-{15}'),
        T('17', 'Installment amount. If the first required payment is due April 15, 2026, enter ¼ of line 16 (minus any 2025 overpayment applied to this installment)', 'round({16}/4)'),
      ] },
    ],
    map: () => '',
  },

  1040: {
    title: 'Form 1040: U.S. Individual Income Tax Return', year: '2025',
    note: 'A personal return, for example a minister\'s own return. Figures are typed in; nothing is mapped from the church ledger unless you choose an account. Schedules 1, 2, 3, A, B, D, SE and 8812 are not on this worksheet.',
    sections: [
      { prefix: '', title: 'Filing Status', lines: [X('FS', 'Filing status', ['Single', 'Married filing jointly', 'Married filing separately (MFS)', 'Head of household (HOH)', 'Qualifying surviving spouse (QSS)'])] },
      { prefix: '', title: 'Income', lines: [
        L('1a', 'Total amount from Form(s) W-2, box 1 (see instructions)'), L('1b', 'Household employee wages not reported on Form(s) W-2'),
        L('1c', 'Tip income not reported on line 1a (see instructions)'), L('1d', 'Medicaid waiver payments not reported on Form(s) W-2 (see instructions)'),
        L('1e', 'Taxable dependent care benefits from Form 2441, line 26'), L('1f', 'Employer-provided adoption benefits from Form 8839, line 31'),
        L('1g', 'Wages from Form 8919, line 6'), L('1h', 'Other earned income (see instructions). Enter type and amount'),
        L('1i', 'Nontaxable combat pay election (see instructions)', 'a', { memo: true }),
        T('1z', 'Add lines 1a through 1h', sum('', ['1a', '1b', '1c', '1d', '1e', '1f', '1g', '1h'])),
        L('2a', 'Tax-exempt interest', 'a', { memo: true }), L('2b', 'Taxable interest'),
        L('3a', 'Qualified dividends', 'a', { memo: true }), L('3b', 'Ordinary dividends'),
        X('3c', "Check if your child's dividends are included in", ['Line 3a', 'Line 3b']),
        L('4a', 'IRA distributions', 'a', { memo: true }), L('4b', 'Taxable amount'), X('4c', 'Check if (see instructions)', ['Rollover', 'QCD', 'Other']),
        L('5a', 'Pensions and annuities', 'a', { memo: true }), L('5b', 'Taxable amount'), X('5c', 'Check if (see instructions)', ['Rollover', 'PSO', 'Other']),
        L('6a', 'Social security benefits', 'a', { memo: true }), L('6b', 'Taxable amount'),
        X('6c', 'If you elect to use the lump-sum election method, check here (see instructions)', ['Yes']),
        X('6d', 'If you are married filing separately and lived apart from your spouse the entire year (see inst.), check here', ['Yes']),
        L('7a', 'Capital gain or (loss). Attach Schedule D if required'), X('7b', 'Check if', ['Schedule D not required', "Includes child's capital gain or (loss)"]),
        L('8', 'Additional income from Schedule 1, line 10'),
        T('9', 'Add lines 1z, 2b, 3b, 4b, 5b, 6b, 7a, and 8. This is your total income', sum('', ['1z', '2b', '3b', '4b', '5b', '6b', '7a', '8'])),
        L('10', 'Adjustments to income from Schedule 1, line 26'),
        T('11a', 'Subtract line 10 from line 9. This is your adjusted gross income', '{9}-{10}'),
      ] },
      { prefix: '', title: 'Tax and Credits', lines: [
        T('11b', 'Amount from line 11a (adjusted gross income)', '{11a}'),
        X('12a', 'Someone can claim', ['You as a dependent', 'Your spouse as a dependent']), X('12b', 'Spouse itemizes on a separate return', ['Yes']),
        X('12c', 'You were a dual-status alien', ['Yes']),
        X('12d', 'You: Were born before January 2, 1961 / Are blind; Spouse: Was born before January 2, 1961 / Is blind'),
        L('12e', 'Standard deduction or itemized deductions (from Schedule A)'),
        L('13a', 'Qualified business income deduction from Form 8995 or Form 8995-A'), L('13b', 'Additional deductions from Schedule 1-A, line 38'),
        T('14', 'Add lines 12e, 13a, and 13b', '{12e}+{13a}+{13b}'),
        T('15', 'Subtract line 14 from line 11b. If zero or less, enter -0-. This is your taxable income', 'max0({11b}-{14})'),
        L('16', 'Tax (see instructions). Check if any from Form(s): 1 8814 2 4972 3'), L('17', 'Amount from Schedule 2, line 3'),
        T('18', 'Add lines 16 and 17', '{16}+{17}'),
        L('19', 'Child tax credit or credit for other dependents from Schedule 8812'), L('20', 'Amount from Schedule 3, line 8'),
        T('21', 'Add lines 19 and 20', '{19}+{20}'), T('22', 'Subtract line 21 from line 18. If zero or less, enter -0-', 'max0({18}-{21})'),
        L('23', 'Other taxes, including self-employment tax, from Schedule 2, line 21'),
        T('24', 'Add lines 22 and 23. This is your total tax', '{22}+{23}'),
      ] },
      { prefix: '', title: 'Payments and Refundable Credits', lines: [
        L('25a', 'Federal income tax withheld from: Form(s) W-2'), L('25b', 'Federal income tax withheld from: Form(s) 1099'), L('25c', 'Federal income tax withheld from: Other forms (see instructions)'),
        T('25d', 'Add lines 25a through 25c', '{25a}+{25b}+{25c}'),
        L('26', '2025 estimated tax payments and amount applied from 2024 return'),
        L('27a', 'Earned income credit (EIC)'), X('27b', 'Clergy filing Schedule SE (see instructions)', ['Yes']), X('27c', 'If you do not want to claim the EIC, check here', ['Yes']),
        L('28', 'Additional child tax credit (ACTC) from Schedule 8812. If you do not want to claim the ACTC, check here'),
        L('29', 'American opportunity credit from Form 8863, line 8'), L('30', 'Refundable adoption credit from Form 8839, line 13'), L('31', 'Amount from Schedule 3, line 15'),
        T('32', 'Add lines 27a, 28, 29, 30, and 31. These are your total other payments and refundable credits', sum('', ['27a', '28', '29', '30', '31'])),
        T('33', 'Add lines 25d, 26, and 32. These are your total payments', '{25d}+{26}+{32}'),
      ] },
      { prefix: '', title: 'Refund', lines: [
        T('34', 'If line 33 is more than line 24, subtract line 24 from line 33. This is the amount you overpaid', 'max0({33}-{24})'),
        L('35a', 'Amount of line 34 you want refunded to you. If Form 8888 is attached, check here'),
        X('35b', 'Routing number'), X('35c', 'Type', ['Checking', 'Savings']), X('35d', 'Account number'),
        L('36', 'Amount of line 34 you want applied to your 2026 estimated tax'),
      ] },
      { prefix: '', title: 'Amount You Owe', lines: [
        T('37', 'Subtract line 33 from line 24. This is the amount you owe', 'max0({24}-{33})'),
        L('38', 'Estimated tax penalty (see instructions)'),
      ] },
    ],
    map: () => '',
  },

  '1040-ES': {
    title: 'Form 1040-ES: Estimated Tax for Individuals (2026 worksheet)', year: '2026',
    note: 'Payments are due April 15, 2026, June 15, 2026, September 15, 2026 and January 15, 2027.',
    sections: [
      { prefix: '', title: '2026 Estimated Tax Worksheet', lines: [
        L('1', 'Adjusted gross income you expect in 2026 (see instructions)'), L('2a', 'Deductions'),
        L('2b', 'If you can take the qualified business income deduction, enter the estimated amount of the deduction'),
        L('2c', 'If you can take an additional deduction on Schedule 1-A (Form 1040), enter the estimated amount you can take'),
        T('2d', 'Add lines 2a, 2b, and 2c', '{2a}+{2b}+{2c}'), T('3', 'Subtract line 2d from line 1', '{1}-{2d}'),
        L('4', 'Tax. Figure your tax on the amount on line 3 by using the 2026 Tax Rate Schedules'), L('5', 'Alternative minimum tax from Form 6251'),
        T('6', 'Add lines 4 and 5. Add to this amount any other taxes you expect to include in the total on Form 1040', '{4}+{5}'),
        L('7', 'Credits (see instructions). Do not include any income tax withholding on this line'),
        T('8', 'Subtract line 7 from line 6. If zero or less, enter -0-', 'max0({6}-{7})'),
        L('9', 'Self-employment tax (see instructions)'), L('10', 'Other taxes (see instructions)'),
        T('11a', 'Add lines 8 through 10', '{8}+{9}+{10}'),
        L('11b', 'Earned income credit, additional child tax credit, fuel tax credit, net premium tax credit, refundable American opportunity credit, and other refundable credits'),
        T('11c', 'Total 2026 estimated tax. Subtract line 11b from line 11a. If zero or less, enter -0-', 'max0({11a}-{11b})'),
        T('12a', 'Multiply line 11c by 90% (66⅔% for farming and fishing)', 'round({11c}*0.9)'),
        L('12b', "Required annual payment based on prior year's tax (see instructions)"),
        T('12c', 'Required annual payment to avoid a penalty. Enter the smaller of line 12a or 12b', 'min({12a},{12b})'),
        L('13', 'Income tax withheld and estimated to be withheld during 2026 (including income tax withholding on pensions, annuities, certain deferred income, etc.)'),
        T('14a', 'Subtract line 13 from line 12c', '{12c}-{13}'), T('14b', 'Subtract line 13 from line 11c', '{11c}-{13}'),
        T('15', 'If the first payment you are required to make is due April 15, 2026, enter ¼ of line 14a (minus any 2025 overpayment that you are applying to this installment)', 'round({14a}/4)'),
      ] },
    ],
    map: () => '',
  },

  'Schedule C': {
    title: 'Schedule C (Form 1040): Profit or Loss From Business, Parts I and II', year: '2025',
    note: 'For a sole proprietorship kept as its own entity in DRMA™. Parts III (cost of goods sold), IV and V are not on this worksheet.',
    sections: [
      { prefix: '', title: 'Part I: Income', lines: [
        L('1', 'Gross receipts or sales. See instructions for line 1 and check the box if this income was reported to you on Form W-2 and the "Statutory employee" box on that form was checked'),
        L('2', 'Returns and allowances'), T('3', 'Subtract line 2 from line 1', '{1}-{2}'), L('4', 'Cost of goods sold (from line 42)'),
        T('5', 'Gross profit. Subtract line 4 from line 3', '{3}-{4}'),
        L('6', 'Other income, including federal and state gasoline or fuel tax credit or refund (see instructions)'),
        T('7', 'Gross income. Add lines 5 and 6', '{5}+{6}'),
      ] },
      { prefix: '', title: 'Part II: Expenses', lines: [
        L('8', 'Advertising'), L('9', 'Car and truck expenses (see instructions)'), L('10', 'Commissions and fees'), L('11', 'Contract labor (see instructions)'), L('12', 'Depletion'),
        L('13', 'Depreciation and section 179 expense deduction (not included in Part III) (see instructions)'), L('14', 'Employee benefit programs (other than on line 19)'),
        L('15', 'Insurance (other than health)'), L('16a', 'Interest: Mortgage (paid to banks, etc.)'), L('16b', 'Interest: Other'), L('17', 'Legal and professional services'),
        L('18', 'Office expense (see instructions)'), L('19', 'Pension and profit-sharing plans'), L('20a', 'Rent or lease: Vehicles, machinery, and equipment'),
        L('20b', 'Rent or lease: Other business property'), L('21', 'Repairs and maintenance'), L('22', 'Supplies (not included in Part III)'), L('23', 'Taxes and licenses'),
        L('24a', 'Travel and meals: Travel'), L('24b', 'Travel and meals: Deductible meals (see instructions)'), L('25', 'Utilities'), L('26', 'Wages (less employment credits)'),
        L('27a', 'Energy efficient commercial bldgs deduction (attach Form 7205)'), L('27b', 'Other expenses (from line 48)'),
        T('28', 'Total expenses before expenses for business use of home. Add lines 8 through 27b', sum('', ['8', '9', '10', '11', '12', '13', '14', '15', '16a', '16b', '17', '18', '19', '20a', '20b', '21', '22', '23', '24a', '24b', '25', '26', '27a', '27b'])),
        T('29', 'Tentative profit or (loss). Subtract line 28 from line 7', '{7}-{28}'),
        L('30', 'Expenses for business use of your home. Do not report these expenses elsewhere. Attach Form 8829 unless using the simplified method. See instructions'),
        T('31', 'Net profit or (loss). Subtract line 30 from line 29', '{29}-{30}'),
        X('32', 'If you have a loss, check the box that describes your investment in this activity. See instructions', ['32a All investment is at risk', '32b Some investment is not at risk']),
      ] },
    ],
    map: a => a.type === 'revenue' ? (n(a, /interest/i) || g(a) === 'Contributions' ? '6' : '1')
      : a.type === 'expense' ? (n(a, /cost of (goods|sales)|cogs/i) || (g(a) === 'Enterprises' && n(a, /supplies|seed|feed|food/i)) ? '36' : n(a, /contract/i) ? '11' : n(a, /depreciation/i) ? '13' : n(a, /benefit|housing/i) ? '14' : n(a, /insurance/i) ? '15' : n(a, /mortgage/i) ? '16a'
        : n(a, /professional/i) ? '17' : n(a, /office|software/i) ? '18' : n(a, /rent/i) ? '20b' : n(a, /repair/i) ? '21' : n(a, /supplies|seed|feed|food/i) ? '22'
        : n(a, /payroll tax/i) ? '23' : n(a, /utilit/i) ? '25' : n(a, /salar|wage/i) ? '26' : '27b') : '',
  },
};

// ---- Assemble every part, schedule and column of each form, in the form's own order. ----
// The parts beyond the money pages are transcribed in lib/taxforms/*.js.
const P = name => require(`./taxforms/${name}`);
const f990a = P('f990a'), f990b = P('f990b'), fez = P('f990ez'), f990t = P('f990t'), f1120 = P('f1120'), f1041 = P('f1041'), f1040a = P('f1040a'), f1040b = P('f1040b'), fsc = P('f1040sc');
const H = (line, label) => L(line, label, 'h'); // a numbered heading line with no entry of its own
const byTitle = (form, title) => { const s = FORMS[form].sections.find(x => x.title === title); if (!s) throw new Error(`${form}: no section ${title}`); return s; };
const lineOf = (sec, line) => { const l = sec.lines.find(x => x.line === line); if (!l) throw new Error(`no line ${line} in ${sec.title}`); return l; };
const before = (sec, line, ...add) => { const i = sec.lines.findIndex(x => x.line === line); if (i < 0) throw new Error(`no line ${line} in ${sec.title}`); sec.lines.splice(i, 0, ...add); };
// A page-1 line the form fills "from" a schedule becomes that total (it can still be typed over).
const from = (sec, line, f) => Object.assign(lineOf(sec, line), { kind: 't', f });

{ // Form 990
  const F = FORMS[990], old = t => byTitle(990, t);
  F.title = 'Form 990: Return of Organization Exempt From Income Tax';
  F.note = 'Churches and their integrated auxiliaries are not required to file Form 990; separately organized nonprofits usually are. Schedules A through R are separate forms and are not on this worksheet.';
  F.sections = [...f990a.heading, old('Part I: Summary'), old('Part I: Net Assets or Fund Balances'), ...f990a.partII, ...f990a.partIII, ...f990a.partIV, ...f990a.partV, ...f990a.partVI,
    ...f990b.partVII, ...f990b.partVIII, ...f990b.partIX, old('Part X: Balance Sheet'), old('Part XI: Reconciliation of Net Assets'), ...f990b.partXII];
}
{ // Form 990-EZ
  const F = FORMS['990-EZ'], old = t => byTitle('990-EZ', t);
  F.note = 'For organizations with gross receipts under $200,000 and total assets under $500,000.';
  before(old('Part I: Revenue'), '6a', H('6', 'Gaming and fundraising events:'));
  F.sections = [...fez.heading, old('Part I: Revenue'), old('Part I: Expenses'), old('Part I: Net Assets'), old('Part II: Balance Sheets'), ...fez.partIII, ...fez.partIV, ...fez.partV, ...fez.partVI];
}
{ // Form 990-T with Schedule A
  const F = FORMS['990-T'], old = t => byTitle('990-T', t);
  F.note = 'Only income from a regularly carried on trade or business unrelated to the exempt purpose is taxable. Volunteer-run activities and sales of donated goods are excluded. Review every account mapped here.';
  const partII = old('Schedule A, Part II: Deductions Not Taken Elsewhere');
  lineOf(partII, '16').f = '{A-I-13@C}-{A-II-15}';
  F.sections = [f990t.heading[0], ...['Part I: Total Unrelated Business Taxable Income', 'Part II: Tax Computation', 'Part III: Tax and Payments', 'Part IV: Statements Regarding Certain Activities and Other Information', 'Part V: Supplemental Information'].map(old),
    ...f990t.heading.slice(1), ...f990t.schedAPartI, partII, ...f990t.schedAPartsIIItoX];
}
{ // Form 1120
  const F = FORMS[1120], old = t => byTitle(1120, t);
  F.title = 'Form 1120: U.S. Corporation Income Tax Return';
  F.note = 'For a sub-corporation taxed as a C corporation. Run it for that entity only. Form 1125-A (cost of goods sold) and other attachments are separate forms and are not on this worksheet.';
  from(old('Income'), '4', '{C-23}');
  from(old('Deductions'), '29b', '{C-24@c}');
  from(old('Tax, Refundable Credits, and Payments'), '31', '{J-12}');
  from(old('Tax, Refundable Credits, and Payments'), '33', '{J-23}');
  for (const s of f1120.schedL) for (const l of s.lines) if (['2b', '10b', '11b', '13b'].includes(l.line)) l.neg = true; // contra accounts carry credit balances
  F.sections = [...f1120.heading, old('Income'), old('Deductions'), old('Tax, Refundable Credits, and Payments'), ...f1120.schedC, ...f1120.schedJ, ...f1120.schedK, ...f1120.schedL, ...f1120.schedM1, ...f1120.schedM2];
  const income = F.map;
  F.map = a => a.type === 'revenue' || a.type === 'expense' ? income(a)
    : a.type === 'asset' ? (g(a) === 'Cash' ? 'L-1' : g(a) === 'Receivables' ? 'L-2a' : n(a, /inventor/i) ? 'L-3' : n(a, /accumulated depreciation/i) ? 'L-10b' : n(a, /land/i) ? 'L-12' : g(a) === 'Fixed Assets' ? 'L-10a' : 'L-6')
    : a.type === 'liability' ? (n(a, /mortgage|note/i) ? 'L-20' : g(a) === 'Current Liabilities' ? 'L-16' : 'L-21')
    : a.type === 'equity' ? (n(a, /stock/i) ? 'L-22b' : n(a, /paid-in|surplus/i) ? 'L-23' : 'L-25') : '';
}
{ // Form 1041
  const F = FORMS[1041], old = t => byTitle(1041, t);
  F.title = 'Form 1041: U.S. Income Tax Return for Estates and Trusts';
  F.note = 'For a trust or estate kept as its own entity in DRMA™. Schedule K-1 and other attachments are separate forms and are not on this worksheet.';
  from(old('Deductions'), '13', '{A-7}');
  from(old('Deductions'), '18', '{B-15}');
  from(old('Tax and Payments'), '24', '{G-9}');
  from(old('Tax and Payments'), '26', '{G-19}');
  F.sections = [...f1041.heading, old('Income'), old('Deductions'), old('Tax and Payments'), ...f1041.schedA, ...f1041.schedB, ...f1041.schedG, ...f1041.other, ...f1041.schedI, ...f1041.schedJ];
}
{ // Form 1040 with Schedules 1, 2, 3, A, B, D, SE and 8812
  const F = FORMS[1040], old = t => byTitle(1040, t);
  F.note = 'A personal return, for example a minister\'s own return. Figures are typed in; nothing is mapped from the church ledger unless you choose an account. Other forms and schedules (C, E, 8829, 2441 and the rest) are separate; Schedule C has its own worksheet.';
  const [s1, s2, s3] = [f1040a.sched1, f1040a.sched2, f1040a.sched3];
  before(s1[0], '8a', H('8', 'Other income:')); before(s1[1], '24a', H('24', 'Other adjustments:'));
  before(s2[0], '1a', H('1', 'Additions to tax:')); before(s2[1], '17a', H('17', 'Other additional taxes:'));
  before(s3[0], '6a', H('6', 'Other nonrefundable credits:')); before(s3[1], '13a', H('13', 'Other payments or refundable credits:'));
  from(old('Income'), '2b', '{SB-4}'); from(old('Income'), '3b', '{SB-6}'); from(old('Income'), '8', '{S1-10}'); from(old('Income'), '10', '{S1-26}');
  const sec = id => F.sections.find(s => s.lines.some(l => l.line === id));
  from(sec('12e'), '12e', '{SA-17}'); from(sec('17'), '17', '{S2-3}'); from(sec('19'), '19', '{S8812-14}'); from(sec('20'), '20', '{S3-8}');
  from(sec('23'), '23', '{S2-21}'); from(sec('28'), '28', '{S8812-27}'); from(sec('31'), '31', '{S3-15}');
  const head = f1040a.heading, signing = ['Third Party Designee', 'Sign Here', 'Paid Preparer Use Only'];
  F.sections = [head[0], old('Filing Status'), ...head.filter(s => !signing.includes(s.title)).slice(1), ...F.sections.slice(1), ...head.filter(s => signing.includes(s.title)),
    ...s1, ...s2, ...s3, ...f1040b.schedA, ...f1040b.schedB, ...f1040b.schedD, ...f1040b.schedSE, ...f1040b.sched8812];
}
{ // Schedule C
  const F = FORMS['Schedule C'], old = t => byTitle('Schedule C', t);
  F.title = 'Schedule C (Form 1040): Profit or Loss From Business';
  F.note = 'For a sole proprietorship kept as its own entity in DRMA™.';
  const i = old('Part I: Income'), ii = old('Part II: Expenses');
  Object.assign(lineOf(i, '1'), { options: ['Statutory employee'] });
  from(i, '4', '{42}');
  for (const l of ii.lines) l.label = l.label.replace(/^Interest: /, 'Interest (see instructions): ').replace(/^Rent or lease: /, 'Rent or lease (see instructions): ');
  from(ii, '27b', '{48}');
  Object.assign(lineOf(ii, '30'), { label: 'Expenses for business use of your home. Do not report these expenses elsewhere. Attach Form 8829 unless using the simplified method. See instructions.', text: 'Simplified method filers only: Total square footage of (a) your home and (b) the part of your home used for business. Use the Simplified Method Worksheet in the instructions to figure the amount to enter on line 30' });
  lineOf(ii, '31').hint = 'If a profit, enter on both Schedule 1 (Form 1040), line 3, and on Schedule SE, line 2. (If you checked the box on line 1, see instructions.) Estates and trusts, enter on Form 1041, line 3. If a loss, you must go to line 32.';
  Object.assign(lineOf(ii, '32'), { options: ['32a All investment is at risk.', '32b Some investment is not at risk.'], hint: 'If you checked 32a, enter the loss on both Schedule 1 (Form 1040), line 3, and on Schedule SE, line 2. (If you checked the box on line 1, see the line 31 instructions.) Estates and trusts, enter on Form 1041, line 3. If you checked 32b, you must attach Form 6198. Your loss may be limited.' });
  F.sections = [...fsc.heading, i, ii, ...fsc.partIII, ...fsc.partIV, ...fsc.partV];
  const base = F.map;
  F.map = a => { const id = base(a); return id === '27b' ? 'V-(1)' : id; }; // other expenses are listed in Part V
}

{ // Form 1065
  const f = P('f1065');
  FORMS[1065] = {
    title: 'Form 1065: U.S. Return of Partnership Income', year: '2025',
    sections: [...f.heading, ...f.page1, ...f.schedB, ...f.schedK, ...f.analysis, ...f.schedL, ...f.schedM1, ...f.schedM2],
    map: a => a.type === 'revenue' ? (n(a, /interest/i) ? 'K-5' : n(a, /dividend/i) ? 'K-6a' : n(a, /royalt/i) ? 'K-7' : n(a, /rent/i) ? 'K-3a' : g(a) === 'Contributions' ? '7' : '1a')
      : a.type === 'expense' ? (n(a, /cost of (goods|sales)|cogs/i) || (g(a) === 'Enterprises' && n(a, /supplies|seed|feed|food/i)) ? '2'
        : n(a, /guaranteed/i) ? '10' : n(a, /salar|wage/i) ? '9' : n(a, /repair/i) ? '11' : n(a, /bad debt/i) ? '12' : n(a, /rent/i) ? '13'
        : n(a, /tax|licens/i) ? '14' : n(a, /interest/i) ? '15' : n(a, /depreciation/i) ? '16a' : n(a, /retirement|pension|401/i) ? '18'
        : n(a, /benefit/i) ? '19' : n(a, /charit|donation|benevolence/i) ? 'K-13a' : '21')
      : a.type === 'asset' ? (g(a) === 'Cash' ? 'L-1' : g(a) === 'Receivables' ? 'L-2a' : n(a, /inventor/i) ? 'L-3' : n(a, /accumulated depreciation/i) ? 'L-9b' : n(a, /land/i) ? 'L-11' : g(a) === 'Fixed Assets' ? 'L-9a' : 'L-6')
      : a.type === 'liability' ? (n(a, /mortgage|note/i) ? 'L-19b' : g(a) === 'Current Liabilities' ? 'L-15' : 'L-20')
      : a.type === 'equity' ? 'L-21' : '',
  };
  for (const s of f.schedL) for (const l of s.lines) if (['2b', '9b', '10b', '12b'].includes(l.line)) l.neg = true; // contra accounts carry credit balances
}
FORMS['Schedule K-1 (1065)'] = {
  title: "Schedule K-1 (Form 1065): Partner's Share of Income, Deductions, Credits, etc.", year: '2026',
  sections: P('f1065k1').sections,
  map: () => '',
  copies: true,
  share: { form: '1065', lines: { 1: 'K-1', 2: 'K-2', 3: 'K-3c', 5: 'K-5', '6a': 'K-6a', '6b': 'K-6b', '6c': 'K-6c', 7: 'K-7', 8: 'K-8', '9a': 'K-9a', '9b': 'K-9b', '9c': 'K-9c', 10: 'K-10', 12: 'K-12', 21: 'K-21', 'L-1': 'L-21@begin', 'L-3': 'A-1' } },
};

{ // Form 1120-S
  const f = P('f1120s');
  FORMS['1120-S'] = {
    title: 'Form 1120-S: U.S. Income Tax Return for an S Corporation', year: '2026',
    sections: [...f.heading, ...f.page1, ...f.schedB, ...f.schedK, ...f.schedL, ...f.schedM1, ...f.schedM2],
    map: a => a.type === 'revenue' ? (n(a, /interest/i) ? 'K-4' : n(a, /dividend/i) ? 'K-5a' : n(a, /royalt/i) ? 'K-6' : n(a, /rent/i) ? 'K-3a' : g(a) === 'Contributions' ? '5' : '1a')
      : a.type === 'expense' ? (n(a, /cost of (goods|sales)|cogs/i) || (g(a) === 'Enterprises' && n(a, /supplies|seed|feed|food/i)) ? '2'
        : n(a, /officer/i) ? '7' : n(a, /salar|wage/i) ? '8' : n(a, /repair/i) ? '9' : n(a, /bad debt/i) ? '10' : n(a, /rent/i) ? '11'
        : n(a, /tax|licens/i) ? '12' : n(a, /interest/i) ? '13' : n(a, /depreciation/i) ? '14' : n(a, /advertis/i) ? '16' : n(a, /retirement|pension|401/i) ? '17'
        : n(a, /benefit/i) ? '18' : n(a, /charit|donation|benevolence/i) ? 'K-12a' : '20')
      : a.type === 'asset' ? (g(a) === 'Cash' ? 'L-1' : g(a) === 'Receivables' ? 'L-2a' : n(a, /inventor/i) ? 'L-3' : n(a, /accumulated depreciation/i) ? 'L-10b' : n(a, /land/i) ? 'L-12' : g(a) === 'Fixed Assets' ? 'L-10a' : 'L-6')
      : a.type === 'liability' ? (n(a, /mortgage|note/i) ? 'L-20' : g(a) === 'Current Liabilities' ? 'L-16' : 'L-21')
      : a.type === 'equity' ? (n(a, /paid-in/i) ? 'L-23' : n(a, /stock/i) ? 'L-22' : 'L-24') : '',
  };
  for (const s of f.schedL) for (const l of s.lines) if (['2b', '10b', '11b', '13b'].includes(l.line)) l.neg = true; // contra accounts carry credit balances
}
FORMS['Schedule K-1 (1120-S)'] = {
  title: "Schedule K-1 (Form 1120-S): Shareholder's Share of Income, Deductions, Credits, etc.", year: '2026',
  sections: P('f1120sk1').sections,
  map: () => '',
  copies: { label: 'Shareholder', nameLine: 'II-F1' },
  share: { form: '1120-S', pct: 'II-G|', lines: { 1: 'K-1', 2: 'K-2', 3: 'K-3c', 4: 'K-4', '5a': 'K-5a', '5b': 'K-5b', 6: 'K-6', 7: 'K-7', '8a': 'K-8a', '8b': 'K-8b', '8c': 'K-8c', 9: 'K-9', 11: 'K-11' } },
};

FORMS[706] = {
  title: 'Form 706: United States Estate (and Generation-Skipping Transfer) Tax Return', year: 'Rev. August 2025',
  sections: P('f706').sections,
  map: () => '',
};

// Flatten each form's sections into lines with full ids and their columns.
// A section's cols list its amount (and text) columns; 'end' is the main column the ledger fills,
// 'begin' the beginning-of-year column. Lines list only the columns the form does not shade.
const REF = /\{([^}@]+)(?:@([A-Za-z0-9_]+))?\}/g;
const formulas = f => (f && typeof f === 'object' ? Object.values(f) : [f || '']).map(String);
for (const [key, f] of Object.entries(FORMS)) {
  f.key = key.toLowerCase().replace(/[^a-z0-9]/g, '');
  f.sectionList = f.sections.map(s => ({ title: s.title, cols: s.cols || (s.bs ? [{ key: 'begin', label: 'Beginning of year' }, { key: 'end', label: 'End of year' }] : [{ key: 'end', label: 'Amount' }]) }));
  f.lines = f.sections.flatMap((s, i) => s.lines.map(l => {
    const scols = f.sectionList[i].cols;
    const cols = ['x', 'r', 'h'].includes(l.kind) ? [] : l.cols || scols.map(c => c.key);
    for (const c of cols) if (!scols.some(x => x.key === c)) throw new Error(`${key} line ${s.prefix + l.line} has a column ${c} its section does not`);
    const amountCols = cols.filter(c => !scols.find(x => x.key === c).text);
    return { ...l, id: s.prefix + l.line, section: s.title, sec: i, bs: !!s.bs, cols, amountCols, single: !s.cols && !s.bs };
  }));
  const byId = new Map();
  for (const l of f.lines) { if (byId.has(l.id)) throw new Error(`${key} has two lines with id ${l.id}`); byId.set(l.id, l); }
  for (const l of f.lines) for (const src of formulas(l.f)) for (const m of src.matchAll(REF)) {
    const t = byId.get(m[1]);
    if (!t) throw new Error(`${key} line ${l.id} refers to unknown line ${m[1]}`);
    if (m[2] && !t.single && !t.cols.includes(m[2])) throw new Error(`${key} line ${l.id} refers to column ${m[2]} that line ${m[1]} does not have`);
  }
  for (const a of ['map']) if (typeof f[a] !== 'function') throw new Error(`${key} has no ${a}`);
}

module.exports = { FORMS, REF };
