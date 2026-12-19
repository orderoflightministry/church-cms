// 2025 Form 990-T, Exempt Organization Business Income Tax Return (and proxy tax under section 6033(e)),
// page-1 heading, and 2025 Schedule A (Form 990-T), Unrelated Business Taxable Income From an Unrelated
// Trade or Business: heading, Part I (all three columns) and Parts III through XI.
// Part I replaces the column-(C)-only version in lib/taxforms.js; its ids are unchanged.
// The form prints no line 4d in Schedule A, Part I (4c is followed by 5).
const { L, T, X, sum, YN } = require('./helpers');

const rows = n => Array.from({ length: n }, (_, i) => `(${i + 1})`);
const R4 = rows(4);
const ABCD = ['pA', 'pB', 'pC', 'pD'];
const byProp = { cols: ABCD };
const total = { cols: ['end'] };
const across = (id, p = ABCD) => p.map(c => `{${id}@${c}}`).join('+');
const down = (prefix, ids, c) => ids.map(i => `{${prefix}${i}@${c}}`).join('+');
const net = id => ({ C: `{${id}@end}` });
const netAB = id => ({ C: `{${id}@end}-{${id}@B}` });

// Property columns A through D, a total column, and text cells for each property's description.
const propCols = (what, dual) => [
  { key: 'pA', label: 'A' }, { key: 'pB', label: 'B' }, { key: 'pC', label: 'C' }, { key: 'pD', label: 'D' },
  { key: 'end', label: 'Total' },
  ...['A', 'B', 'C', 'D'].map(k => ({ key: `t${k}`, label: `${k}: ${what}`, text: true })),
  ...(dual ? ['A', 'B', 'C', 'D'].map(k => ({ key: `u${k}`, label: `${k}: Check if a dual-use`, text: true })) : []),
];
const TEXT = ['tA', 'tB', 'tC', 'tD'];
const DUAL = ['uA', 'uB', 'uC', 'uD'];

module.exports = {
  heading: [
    { prefix: 'H-', title: 'Form 990-T Heading', lines: [
      X('Year', 'For calendar year 2025 or other tax year beginning , 2025, and ending , 20'),
      X('Name', 'Name of organization'),
      X('Name changed', 'Check box if name changed and see instructions.', ['Yes']),
      X('Street', 'Number and street. If a P.O. box, see instructions.'),
      X('Room', 'Room or suite no.'),
      X('City', 'City or town, state or province, country, and ZIP or foreign postal code'),
      X('A', 'Check box if address changed.', ['Yes']),
      X('B', 'Exempt under section', ['501( )( )', '408(e)', '220(e)', '408A', '530(a)', '529(a)', '529A']),
      X('B 501', '501( )( ) [enter the section numbers]'),
      L('C', 'Book value of all assets at end of year', 'a', { memo: true }),
      X('D', 'Employer identification number'),
      X('E', 'Group exemption number (see instructions)'),
      X('F', 'Check box if an amended return.', ['Yes']),
      X('G', 'Check organization type', ['501(c) corporation', '501(c) trust', '401(a) trust', 'Other trust', 'State college/university', '6417(d)(1)(A) Applicable entity']),
      X('H', 'Check if filing only to claim:', ['Credit from Form 8941', 'Refund shown on Form 2439', 'Elective payment amount from Form 3800']),
      X('I', 'Check if a 501(c)(3) organization filing a consolidated return with a 501(c)(2) titleholding corporation', ['Yes']),
      X('J', 'Enter the number of attached Schedules A (Form 990-T)'),
      X('K', 'During the tax year, was the corporation a subsidiary in an affiliated group or a parent-subsidiary controlled group?', YN),
      X('K parent', 'If "Yes," enter the name and identifying number of the parent corporation'),
      X('L', 'The books are in care of'),
      X('L phone', 'Telephone number'),
    ] },
    { prefix: 'A-H-', title: 'Schedule A (Form 990-T) Heading', lines: [
      X('A', 'Name of the organization'),
      X('B', 'Employer identification number'),
      X('C', 'Unrelated business activity code (see instructions)'),
      X('D', 'Sequence: of'),
      X('E', 'Describe the unrelated trade or business'),
    ] },
  ],

  schedAPartI: [
    { prefix: 'A-I-', title: 'Schedule A, Part I: Unrelated Trade or Business Income',
      cols: [{ key: 'end', label: '(A) Income' }, { key: 'B', label: '(B) Expenses' }, { key: 'C', label: '(C) Net' }],
      lines: [
        L('1a', 'Gross receipts or sales', 'a', { cols: ['end'] }),
        L('1b', 'Less returns and allowances', 'a', { cols: ['end'] }),
        T('1c', 'Balance', '{A-I-1a}-{A-I-1b}', { cols: ['end'] }),
        L('2', 'Cost of goods sold (Part III, line 8)', 'a', { cols: ['end'] }),
        T('3', 'Gross profit. Subtract line 2 from line 1c', { end: '{A-I-1c@end}-{A-I-2@end}', C: '{A-I-3@end}' }, { cols: ['end', 'C'] }),
        L('4a', 'Capital gain net income (attach Schedule D (Form 1041 or Form 1120)). See instructions', 'a', { cols: ['end', 'C'], f: net('A-I-4a') }),
        L('4b', 'Net gain (loss) (Form 4797) (attach Form 4797). See instructions', 'a', { cols: ['end', 'C'], f: net('A-I-4b') }),
        L('4c', 'Capital loss deduction for trusts', 'a', { cols: ['end', 'C'], f: net('A-I-4c') }),
        L('5', 'Income (loss) from a partnership or an S corporation (attach statement)', 'a', { cols: ['end', 'C'], f: net('A-I-5') }),
        L('6', 'Rent income (Part IV)', 'a', { f: netAB('A-I-6') }),
        L('7', 'Unrelated debt-financed income (Part V)', 'a', { f: netAB('A-I-7') }),
        L('8', 'Interest, annuities, royalties, and rents from a controlled organization (Part VI)', 'a', { f: netAB('A-I-8') }),
        L('9', 'Investment income of section 501(c)(7), (9), or (17) organizations (Part VII)', 'a', { f: netAB('A-I-9') }),
        L('10', 'Exploited exempt activity income (Part VIII)', 'a', { f: netAB('A-I-10') }),
        L('11', 'Advertising income (Part IX)', 'a', { f: netAB('A-I-11') }),
        L('12', 'Other income (see instructions; attach statement)', 'a', { cols: ['end', 'C'], f: net('A-I-12') }),
        T('13', 'Total. Combine lines 3 through 12', {
          end: down('A-I-', ['3', '4a', '4b', '4c', '5', '6', '7', '8', '9', '10', '11', '12'], 'end'),
          B: down('A-I-', ['6', '7', '8', '9', '10', '11'], 'B'),
          C: down('A-I-', ['3', '4a', '4b', '4c', '5', '6', '7', '8', '9', '10', '11', '12'], 'C'),
        }),
      ] },
  ],

  schedAPartsIIItoX: [
    { prefix: 'A-III-', title: 'Schedule A, Part III: Cost of Goods Sold', lines: [
      X('Method', 'Enter method of inventory valuation'),
      L('1', 'Inventory at beginning of year'),
      L('2', 'Purchases'),
      L('3', 'Cost of labor'),
      L('4', 'Additional section 263A costs (attach statement)'),
      L('5', 'Other costs (attach statement)'),
      T('6', 'Total. Add lines 1 through 5', sum('A-III-', ['1', '2', '3', '4', '5'])),
      L('7', 'Inventory at end of year'),
      T('8', 'Cost of goods sold. Subtract line 7 from line 6. Enter here and in Part I, line 2', '{A-III-6}-{A-III-7}'),
      X('9', 'Do the rules of section 263A (with respect to property produced or acquired for resale) apply to the organization?', YN),
    ] },

    { prefix: 'A-IV-', title: 'Schedule A, Part IV: Rent Income (From Real Property and Personal Property Leased With Real Property)',
      cols: propCols('Description of property', true),
      lines: [
        L('1', 'Description of property (property street address, city, state, ZIP code). Check if a dual-use. See instructions.', 'a', { cols: [...TEXT, ...DUAL] }),
        X('2', 'Rent received or accrued'),
        L('2a', 'From personal property (if the percentage of rent for personal property is more than 10% but not more than 50%)', 'a', byProp),
        L('2b', 'From real and personal property (if the percentage of rent for personal property exceeds 50% or if the rent is based on profit or income)', 'a', byProp),
        T('2c', 'Total rents received or accrued by property. Add lines 2a and 2b, columns A through D', '{A-IV-2a}+{A-IV-2b}', byProp),
        T('3', 'Total rents received or accrued. Add line 2c, columns A through D. Enter here and on Part I, line 6, column (A)', across('A-IV-2c'), total),
        L('4', 'Deductions directly connected with the income in lines 2a and 2b (attach statement)', 'a', byProp),
        T('5', 'Total deductions. Add line 4, columns A through D. Enter here and on Part I, line 6, column (B)', across('A-IV-4'), total),
      ] },

    { prefix: 'A-V-', title: 'Schedule A, Part V: Unrelated Debt-Financed Income (see instructions)',
      cols: propCols('Description of debt-financed property / line 6 percentage', true),
      lines: [
        L('1', 'Description of debt-financed property (street address, city, state, ZIP code). Check if a dual-use. See instructions.', 'a', { cols: [...TEXT, ...DUAL] }),
        L('2', 'Gross income from or allocable to debt-financed property', 'a', byProp),
        X('3', 'Deductions directly connected with or allocable to debt-financed property'),
        L('3a', 'Straight line depreciation (attach statement)', 'a', byProp),
        L('3b', 'Other deductions (attach statement)', 'a', byProp),
        T('3c', 'Total deductions (add lines 3a and 3b, columns A through D)', '{A-V-3a}+{A-V-3b}', byProp),
        L('4', 'Amount of average acquisition debt on or allocable to debt-financed property (attach statement)', 'a', byProp),
        L('5', 'Average adjusted basis of or allocable to debt-financed property (attach statement)', 'a', byProp),
        L('6', 'Divide line 4 by line 5 (%)', 'a', { cols: TEXT }),
        T('7', 'Gross income reportable. Multiply line 2 by line 6', '({A-V-5} ? {A-V-2}*{A-V-4}/{A-V-5} : 0)', byProp),
        T('8', 'Total gross income (add line 7, columns A through D). Enter here and on Part I, line 7, column (A)', across('A-V-7'), total),
        T('9', 'Allocable deductions. Multiply line 3c by line 6', '({A-V-5} ? {A-V-3c}*{A-V-4}/{A-V-5} : 0)', byProp),
        T('10', 'Total allocable deductions. Add line 9, columns A through D. Enter here and on Part I, line 7, column (B)', across('A-V-9'), total),
        L('11', 'Total dividends-received deductions included in line 10', 'a', { cols: ['end'], memo: true }),
      ] },

    { prefix: 'A-VI-', title: 'Schedule A, Part VI: Interest, Annuities, Royalties, and Rents From Controlled Organizations (see instructions) — Exempt Controlled Organizations',
      cols: [
        { key: 'name', label: '1. Name of controlled organization', text: true },
        { key: 'ein', label: '2. Employer identification number', text: true },
        { key: 'c3', label: '3. Net unrelated income (loss) (see instructions)' },
        { key: 'c4', label: '4. Total of specified payments made' },
        { key: 'end', label: "5. Part of column 4 that is included in the controlling organization's gross income" },
        { key: 'c6', label: '6. Deductions directly connected with income in column 5' },
      ],
      lines: R4.map(r => L(r, `[Row ${r}]`)) },
    { prefix: 'A-VI-N-', title: 'Schedule A, Part VI: Interest, Annuities, Royalties, and Rents From Controlled Organizations (see instructions) — Nonexempt Controlled Organizations',
      cols: [
        { key: 'c7', label: '7. Taxable income' },
        { key: 'c8', label: '8. Net unrelated income (loss) (see instructions)' },
        { key: 'c9', label: '9. Total of specified payments made' },
        { key: 'end', label: "10. Part of column 9 that is included in the controlling organization's gross income" },
        { key: 'c11', label: '11. Deductions directly connected with income in column 10' },
      ],
      lines: [
        ...R4.map(r => L(r, `[Row ${r}]`)),
        T('Totals', 'Totals. Add columns 5 and 10. Enter here and on Part I, line 8, column (A). Add columns 6 and 11. Enter here and on Part I, line 8, column (B)', {
          end: [down('A-VI-', R4, 'end'), down('A-VI-N-', R4, 'end')].join('+'),
          c11: [down('A-VI-', R4, 'c6'), down('A-VI-N-', R4, 'c11')].join('+'),
        }, { cols: ['end', 'c11'] }),
      ] },

    { prefix: 'A-VII-', title: 'Schedule A, Part VII: Investment Income of a Section 501(c)(7), (9), or (17) Organization (see instructions)',
      cols: [
        { key: 'desc', label: '1. Description of income', text: true },
        { key: 'end', label: '2. Amount of income' },
        { key: 'c3', label: '3. Deductions directly connected (attach statement)' },
        { key: 'c4', label: '4. Set-asides (attach statement)' },
        { key: 'c5', label: '5. Total deductions and set-asides (add columns 3 and 4)' },
      ],
      lines: [
        ...R4.map(r => L(r, `[Row ${r}]`, 'a', { f: { c5: `{A-VII-${r}@c3}+{A-VII-${r}@c4}` } })),
        T('Totals', 'Totals. Add amounts in column 2. Enter here and on Part I, line 9, column (A). Add amounts in column 5. Enter here and on Part I, line 9, column (B)', {
          end: down('A-VII-', R4, 'end'), c5: down('A-VII-', R4, 'c5'),
        }, { cols: ['end', 'c5'] }),
      ] },

    { prefix: 'A-VIII-', title: 'Schedule A, Part VIII: Exploited Exempt Activity Income, Other Than Advertising Income (see instructions)', lines: [
      X('1', 'Description of exploited activity:'),
      L('2', 'Gross unrelated business income from trade or business. Enter here and on Part I, line 10, column (A)'),
      L('3', 'Expenses directly connected with production of unrelated business income. Enter here and on Part I, line 10, column (B)'),
      T('4', 'Net income (loss) from unrelated trade or business. Subtract line 3 from line 2. If a gain, complete lines 5 through 7', '{A-VIII-2}-{A-VIII-3}'),
      L('5', 'Gross income from activity that is not unrelated business income'),
      L('6', 'Expenses attributable to income entered on line 5'),
      T('7', 'Excess exempt expenses. Subtract line 5 from line 6, but do not enter more than the amount on line 4. Enter here and on Part II, line 12', 'max0(min({A-VIII-6}-{A-VIII-5},{A-VIII-4}))'),
    ] },

    { prefix: 'A-IX-', title: 'Schedule A, Part IX: Advertising Income',
      cols: propCols('Name of periodical', false),
      lines: [
        L('1', 'Name(s) of periodical(s). Check box if reporting two or more periodicals on a consolidated basis. Enter amounts for each periodical listed above in the corresponding column.', 'a', { cols: TEXT, options: ['Yes'] }),
        L('2', 'Gross advertising income', 'a', byProp),
        T('2a', 'Add columns A through D. Enter here and on Part I, line 11, column (A)', across('A-IX-2'), total),
        L('3', 'Direct advertising costs by periodical', 'a', byProp),
        T('3a', 'Add columns A through D. Enter here and on Part I, line 11, column (B)', across('A-IX-3'), total),
        T('4', 'Advertising gain (loss). Subtract line 3 from line 2. For any column in line 4 showing a gain, complete lines 5 through 8. For any column in line 4 showing a loss or zero, do not complete lines 5 through 7, and enter -0- on line 8', '{A-IX-2}-{A-IX-3}', byProp),
        L('5', 'Readership costs', 'a', byProp),
        L('6', 'Circulation income', 'a', byProp),
        T('7', 'Excess readership costs. If line 6 is less than line 5, subtract line 6 from line 5. If line 5 is less than line 6, enter -0-', 'max0({A-IX-5}-{A-IX-6})', byProp),
        T('8', 'Excess readership costs allowed as a deduction. For each column showing a gain on line 4, enter the lesser of line 4 or line 7', 'min(max0({A-IX-4}),{A-IX-7})', byProp),
        T('8a', 'Add line 8, columns A through D. Enter the greater of the line 8a columns total or -0- here and on Part II, line 13', `max0(${across('A-IX-8')})`, total),
      ] },

    { prefix: 'A-X-', title: 'Schedule A, Part X: Compensation of Officers, Directors, and Trustees (see instructions)',
      cols: [
        { key: 'name', label: '1. Name', text: true },
        { key: 'title', label: '2. Title', text: true },
        { key: 'pct', label: '3. Percentage of time devoted to business (%)', text: true },
        { key: 'end', label: '4. Compensation attributable to unrelated business' },
      ],
      lines: [
        ...R4.map(r => L(r, `[Row ${r}]`)),
        T('Total', 'Total. Enter here and on Part II, line 1', down('A-X-', R4, 'end'), { cols: ['end'] }),
      ] },

    { prefix: 'A-XI-', title: 'Schedule A, Part XI: Supplemental Information (see instructions)', lines: [
      X('1', '[Supplemental information]'),
    ] },
  ],
};
