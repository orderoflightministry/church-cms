// 2025 Form 990, Return of Organization Exempt From Income Tax:
// Part VII (compensation), Part VIII (revenue, all columns), Part IX (functional expenses, all columns), Part XII.
// Parts VIII and IX replace the column-(A)-only versions in lib/taxforms.js; ids are unchanged.
const { L, T, X, sum, YN } = require('./helpers');

const rows = n => Array.from({ length: n }, (_, i) => `(${i + 1})`);
const aRows = rows(25); // Section A: 14 rows on page 7, (15)-(25) on page 8
const bRows = rows(5); // Section B: five highest compensated independent contractors
const schO = part => X('SchO', `Check if Schedule O contains a response or note to any line in this Part ${part}`, ['Yes']);
const ABCD = ['end', 'B', 'C', 'D'];
const ONE = { cols: ['end'] };
const IN2 = { cols: ['i', 'ii'] };
const ALL = { cols: ABCD };
const AB = { cols: ['end', 'B'] };

const ix = (line, label, extra = ALL) => L(line, label, 'a', extra);

module.exports = {
  partVII: [
    { prefix: 'VII-A-', title: 'Part VII: Compensation of Officers, Directors, Trustees, Key Employees, Highest Compensated Employees, and Independent Contractors — Section A. Officers, Directors, Trustees, Key Employees, and Highest Compensated Employees',
      cols: [
        { key: 'name', label: '(A) Name and title', text: true },
        { key: 'hours', label: '(B) Average hours per week (list any hours for related organizations below dotted line)', text: true },
        { key: 'position', label: '(C) Position (do not check more than one box, unless person is both an officer and a director/trustee): Individual trustee or director / Institutional trustee / Officer / Key employee / Highest compensated employee / Former', text: true },
        { key: 'end', label: '(D) Reportable compensation from the organization (W-2/1099-MISC/1099-NEC)' },
        { key: 'E', label: '(E) Reportable compensation from related organizations (W-2/1099-MISC/1099-NEC)' },
        { key: 'F', label: '(F) Estimated amount of other compensation from the organization and related organizations' },
      ],
      lines: [
        schO('VII'),
        X('1a', "Complete this table for all persons required to be listed. Report compensation for the calendar year ending with or within the organization's tax year. • List all of the organization's current officers, directors, trustees (whether individuals or organizations), regardless of amount of compensation. Enter -0- in columns (D), (E), and (F) if no compensation was paid. • List all of the organization's current key employees, if any. See the instructions for definition of \"key employee.\" • List the organization's five current highest compensated employees (other than an officer, director, trustee, or key employee) who received reportable compensation (box 5 of Form W-2, box 6 of Form 1099-MISC, and/or box 1 of Form 1099-NEC) of more than $100,000 from the organization and any related organizations. • List all of the organization's former officers, key employees, and highest compensated employees who received more than $100,000 of reportable compensation from the organization and any related organizations. • List all of the organization's former directors or trustees that received, in the capacity as a former director or trustee of the organization, more than $10,000 of reportable compensation from the organization and any related organizations. See the instructions for the order in which to list the persons above. Check this box if neither the organization nor any related organization compensated any current officer, director, or trustee.", ['Yes']),
        ...aRows.map(r => L(r, `[Row ${r}]`)),
        T('1b', 'Subtotal', sum('VII-A-', aRows), { cols: ['end', 'E', 'F'] }),
        L('1c', 'Total from continuation sheets to Part VII, Section A', 'a', { cols: ['end', 'E', 'F'] }),
        T('1d', 'Total (add lines 1b and 1c)', { end: '{VII-A-1b@end}+{VII-A-1c@end}', E: '{VII-A-1b@E}+{VII-A-1c@E}', F: '{VII-A-1b@F}+{VII-A-1c@F}' }, { cols: ['end', 'E', 'F'] }),
        X('2', 'Total number of individuals (including but not limited to those listed above) who received more than $100,000 of reportable compensation from the organization'),
        X('3', 'Did the organization list any former officer, director, trustee, key employee, or highest compensated employee on line 1a? If "Yes," complete Schedule J for such individual', YN),
        X('4', 'For any individual listed on line 1a, is the sum of reportable compensation and other compensation from the organization and related organizations greater than $150,000? If "Yes," complete Schedule J for such individual', YN),
        X('5', 'Did any person listed on line 1a receive or accrue compensation from any unrelated organization or individual for services rendered to the organization? If "Yes," complete Schedule J for such person', YN),
      ] },
    { prefix: 'VII-B-', title: 'Part VII — Section B. Independent Contractors',
      cols: [
        { key: 'name', label: '(A) Name and business address', text: true },
        { key: 'desc', label: '(B) Description of services', text: true },
        { key: 'end', label: '(C) Compensation' },
      ],
      lines: [
        X('1', "Complete this table for your five highest compensated independent contractors that received more than $100,000 of compensation from the organization. Report compensation for the calendar year ending with or within the organization's tax year."),
        ...bRows.map(r => L(r, `[Row ${r}]`)),
        X('2', 'Total number of independent contractors (including but not limited to those listed above) who received more than $100,000 of compensation from the organization'),
      ] },
  ],

  partVIII: (() => {
    const cols = [
      { key: 'end', label: '(A) Total revenue' },
      { key: 'B', label: '(B) Related or exempt function revenue' },
      { key: 'C', label: '(C) Unrelated business revenue' },
      { key: 'D', label: '(D) Revenue excluded from tax under sections 512–514' },
      { key: 'i', label: '(i) Real (line 6) / (i) Securities (line 7)' },
      { key: 'ii', label: '(ii) Personal (line 6) / (ii) Other (line 7)' },
    ];
    const desc = { ...ALL, text: 'Description and business code' };
    return [
      { prefix: 'VIII-', title: 'Part VIII: Statement of Revenue — Contributions, Gifts, Grants, and Other Similar Amounts', cols, lines: [
        schO('VIII'),
        L('1a', 'Federated campaigns', 'a', ONE),
        L('1b', 'Membership dues', 'a', ONE),
        L('1c', 'Fundraising events', 'a', ONE),
        L('1d', 'Related organizations', 'a', ONE),
        L('1e', 'Government grants (contributions)', 'a', ONE),
        L('1f', 'All other contributions, gifts, grants, and similar amounts not included above', 'a', ONE),
        L('1g', 'Noncash contributions included in lines 1a–1f', 'a', { ...ONE, memo: true }),
        T('1h', 'Total. Add lines 1a–1f', sum('VIII-', ['1a', '1b', '1c', '1d', '1e', '1f']), ONE),
      ] },
      { prefix: 'VIII-', title: 'Part VIII: Statement of Revenue — Program Service Revenue', cols, lines: [
        L('2a', '[Describe]', 'a', desc),
        L('2b', '[Describe]', 'a', desc),
        L('2c', '[Describe]', 'a', desc),
        L('2d', '[Describe]', 'a', desc),
        L('2e', '[Describe]', 'a', desc),
        L('2f', 'All other program service revenue', 'a', ALL),
        T('2g', 'Total. Add lines 2a–2f', sum('VIII-', ['2a', '2b', '2c', '2d', '2e', '2f']), ALL),
      ] },
      { prefix: 'VIII-', title: 'Part VIII: Statement of Revenue — Other Revenue', cols, lines: [
        L('3', 'Investment income (including dividends, interest, and other similar amounts)', 'a', ALL),
        L('4', 'Income from investment of tax-exempt bond proceeds', 'a', ALL),
        L('5', 'Royalties', 'a', ALL),
        L('6a', 'Gross rents', 'a', IN2),
        L('6b', 'Less: rental expenses', 'a', IN2),
        T('6c', 'Rental income or (loss)', '{VIII-6a}-{VIII-6b}', IN2),
        T('6d', 'Net rental income or (loss)', { end: '{VIII-6c@i}+{VIII-6c@ii}' }, ALL),
        L('7a', 'Gross amount from sales of assets other than inventory', 'a', IN2),
        L('7b', 'Less: cost or other basis and sales expenses', 'a', IN2),
        T('7c', 'Gain or (loss)', '{VIII-7a}-{VIII-7b}', IN2),
        T('7d', 'Net gain or (loss)', { end: '{VIII-7c@i}+{VIII-7c@ii}' }, ALL),
        L('8a', 'Gross income from fundraising events (not including $ of contributions reported on line 1c). See Part IV, line 18', 'a', ONE),
        L('8b', 'Less: direct expenses', 'a', ONE),
        T('8c', 'Net income or (loss) from fundraising events', { end: '{VIII-8a@end}-{VIII-8b@end}' }, ALL),
        L('9a', 'Gross income from gaming activities. See Part IV, line 19', 'a', ONE),
        L('9b', 'Less: direct expenses', 'a', ONE),
        T('9c', 'Net income or (loss) from gaming activities', { end: '{VIII-9a@end}-{VIII-9b@end}' }, ALL),
        L('10a', 'Gross sales of inventory, less returns and allowances', 'a', ONE),
        L('10b', 'Less: cost of goods sold', 'a', ONE),
        T('10c', 'Net income or (loss) from sales of inventory', { end: '{VIII-10a@end}-{VIII-10b@end}' }, ALL),
      ] },
      { prefix: 'VIII-', title: 'Part VIII: Statement of Revenue — Miscellaneous Revenue', cols, lines: [
        L('11a', '[Describe]', 'a', desc),
        L('11b', '[Describe]', 'a', desc),
        L('11c', '[Describe]', 'a', desc),
        L('11d', 'All other revenue', 'a', ALL),
        T('11e', 'Total. Add lines 11a–11d', sum('VIII-', ['11a', '11b', '11c', '11d']), ALL),
        T('12', 'Total revenue. See instructions', sum('VIII-', ['1h', '2g', '3', '4', '5', '6d', '7d', '8c', '9c', '10c', '11e']), ALL),
      ] },
    ];
  })(),

  partIX: [{ prefix: 'IX-', title: 'Part IX: Statement of Functional Expenses',
    note: 'Section 501(c)(3) and 501(c)(4) organizations must complete all columns. All other organizations must complete column (A). Do not include amounts reported on lines 6b, 7b, 8b, 9b, and 10b of Part VIII.',
    cols: [
      { key: 'end', label: '(A) Total expenses' },
      { key: 'B', label: '(B) Program service expenses' },
      { key: 'C', label: '(C) Management and general expenses' },
      { key: 'D', label: '(D) Fundraising expenses' },
    ],
    lines: [
      schO('IX'),
      ix('1', 'Grants and other assistance to domestic organizations and domestic governments. See Part IV, line 21', AB),
      ix('2', 'Grants and other assistance to domestic individuals. See Part IV, line 22', AB),
      ix('3', 'Grants and other assistance to foreign organizations, foreign governments, and foreign individuals. See Part IV, lines 15 and 16', AB),
      ix('4', 'Benefits paid to or for members', AB),
      ix('5', 'Compensation of current officers, directors, trustees, and key employees'),
      ix('6', 'Compensation not included above to disqualified persons (as defined under section 4958(f)(1)) and persons described in section 4958(c)(3)(B)'),
      ix('7', 'Other salaries and wages'),
      ix('8', 'Pension plan accruals and contributions (include section 401(k) and 403(b) employer contributions)'),
      ix('9', 'Other employee benefits'),
      ix('10', 'Payroll taxes'),
      ix('11a', 'Fees for services (nonemployees): Management'),
      ix('11b', 'Fees for services (nonemployees): Legal'),
      ix('11c', 'Fees for services (nonemployees): Accounting'),
      ix('11d', 'Fees for services (nonemployees): Lobbying'),
      ix('11e', 'Fees for services (nonemployees): Professional fundraising services. See Part IV, line 17', { cols: ['end', 'D'] }),
      ix('11f', 'Fees for services (nonemployees): Investment management fees'),
      ix('11g', 'Fees for services (nonemployees): Other. (If line 11g amount exceeds 10% of line 25, column (A), amount, list line 11g expenses on Schedule O.)'),
      ix('12', 'Advertising and promotion'),
      ix('13', 'Office expenses'),
      ix('14', 'Information technology'),
      ix('15', 'Royalties'),
      ix('16', 'Occupancy'),
      ix('17', 'Travel'),
      ix('18', 'Payments of travel or entertainment expenses for any federal, state, or local public officials'),
      ix('19', 'Conferences, conventions, and meetings'),
      ix('20', 'Interest'),
      ix('21', 'Payments to affiliates'),
      ix('22', 'Depreciation, depletion, and amortization'),
      ix('23', 'Insurance'),
      ...['24a', '24b', '24c', '24d'].map(l => ix(l, 'Other expenses. Itemize expenses not covered above. (List miscellaneous expenses on line 24e. If line 24e amount exceeds 10% of line 25, column (A), amount, list line 24e expenses on Schedule O.): [Describe]', { ...ALL, text: 'Describe' })),
      ix('24e', 'All other expenses'),
      T('25', 'Total functional expenses. Add lines 1 through 24e', sum('IX-', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11a', '11b', '11c', '11d', '11e', '11f', '11g', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24a', '24b', '24c', '24d', '24e']), ALL),
      L('26', 'Joint costs. Complete this line only if the organization reported in column (B) joint costs from a combined educational campaign and fundraising solicitation. Check here if following SOP 98-2 (ASC 958-720)', 'a', { ...ALL, memo: true, options: ['Yes'] }),
    ] }],

  partXII: [{ prefix: 'XII-', title: 'Part XII: Financial Statements and Reporting', lines: [
    schO('XII'),
    X('1', 'Accounting method used to prepare the Form 990: If the organization changed its method of accounting from a prior year or checked "Other," explain on Schedule O.', ['Cash', 'Accrual', 'Other']),
    X('2a', 'Were the organization\'s financial statements compiled or reviewed by an independent accountant? If "Yes," check a box below to indicate whether the financial statements for the year were compiled or reviewed on a separate basis, consolidated basis, or both:', YN),
    X('2a-basis', '[2a: Separate basis / Consolidated basis / Both consolidated and separate basis]', ['Separate basis', 'Consolidated basis', 'Both consolidated and separate basis']),
    X('2b', 'Were the organization\'s financial statements audited by an independent accountant? If "Yes," check a box below to indicate whether the financial statements for the year were audited on a separate basis, consolidated basis, or both:', YN),
    X('2b-basis', '[2b: Separate basis / Consolidated basis / Both consolidated and separate basis]', ['Separate basis', 'Consolidated basis', 'Both consolidated and separate basis']),
    X('2c', 'If "Yes" to line 2a or 2b, does the organization have a committee that assumes responsibility for oversight of the audit, review, or compilation of its financial statements and selection of an independent accountant? If the organization changed either its oversight process or selection process during the tax year, explain on Schedule O.', YN),
    X('3a', 'As a result of a federal award, was the organization required to undergo an audit or audits as set forth in the Uniform Guidance, 2 C.F.R. Part 200, Subpart F?', YN),
    X('3b', 'If "Yes," did the organization undergo the required audit or audits? If the organization did not undergo the required audit or audits, explain why on Schedule O and describe any steps taken to undergo such audits', YN),
  ] }],
};
