// 2026 Schedule K-1 (Form 1065), Partner's Share of Income, Deductions, Credits, etc.
// Items without a printed number carry blank: true so no number is shown for them.
const { L, T, X, YN } = require('./helpers');

const U = (line, label, kind = 'a', extra = {}) => L(line, label, kind, { blank: true, ...extra });
const BE = [{ key: 'begin', label: 'Beginning' }, { key: 'end', label: 'Ending' }];
const PCT = [{ key: 'begin', label: 'Beginning', text: true }, { key: 'end', label: 'Ending', text: true }];
const CODE = [{ key: 'code', label: 'Code', text: true }, { key: 'end', label: 'Amount' }];

module.exports = {
  sections: [
    { prefix: 'H-', title: "Schedule K-1 (Form 1065) 2026: Partner's Share of Income, Deductions, Credits, etc.", lines: [
      U('Final', 'Final K-1', 'x', { options: ['Yes'] }),
      U('Amended', 'Amended K-1', 'x', { options: ['Yes'] }),
      U('Begin', 'For calendar year 2026, or tax year beginning', 'x'),
      U('End', 'ending', 'x'),
    ] },
    { prefix: 'I-', title: 'Part I: Information About the Partnership', lines: [
      X('A', "Partnership's employer identification number"),
      X('B', "Partnership's name, address, city, state, and ZIP code"),
      X('C', 'IRS center where partnership filed return:'),
      X('D', 'Check if this is a publicly traded partnership (PTP)', ['Yes']),
    ] },
    { prefix: 'II-', title: 'Part II: Information About the Partner', lines: [
      X('E', "Partner's SSN or TIN (Do not use TIN of a disregarded entity. See instructions.)"),
      X('F', 'Name, address, city, state, and ZIP code for partner entered in E. See instructions.'),
      X('G', '', ['General partner or LLC member-manager', 'Limited partner or other LLC member']),
      X('H1', '', ['Domestic partner', 'Foreign partner']),
      X('H2', "If the partner is a disregarded entity (DE), enter the partner's: TIN"),
      U('H2-Name', 'Name', 'x'),
      X('I1', 'What type of entity is the partner?'),
      X('I2', 'If the partner is a retirement plan (IRA/SEP/Keogh/etc.), check here', ['Yes']),
    ] },
    { prefix: 'J-', title: "J Partner's share of profit, loss, and capital (see instructions):", cols: PCT, lines: [
      U('Profit', 'Profit'), U('Loss', 'Loss'), U('Capital', 'Capital'),
      U('Decrease', 'Check if decrease is due to:', 'x', { options: ['Sale', 'Exchange of partnership interest. See instructions.'] }),
    ] },
    { prefix: 'K-', title: "K1 Partner's share of liabilities:", cols: BE, lines: [
      U('Nonrecourse', 'Nonrecourse'), U('QNF', 'Qualified nonrecourse financing'), U('Recourse', 'Recourse'),
      X('K2', 'Check this box if item K1 includes liability amounts from lower-tier partnerships', ['Yes']),
      X('K3', 'Check if any of the above liability is subject to guarantees or other payment obligations by the partner. See instructions', ['Yes']),
    ] },
    { prefix: 'L-', title: "L Partner's Capital Account Analysis", lines: [
      U('1', 'Beginning capital account'),
      U('2', 'Capital contributed during the year'),
      U('3', 'Current-year net income (loss)'),
      U('4', 'Other increase (decrease) (attach explanation)'),
      U('5', 'Withdrawals and distributions'),
      T('6', 'Ending capital account', '{L-1}+{L-2}+{L-3}+{L-4}-{L-5}', { blank: true }),
      X('M', 'Did the partner contribute property with a built-in gain (loss)? If "Yes," attach statement. See instructions.', YN),
    ] },
    { prefix: 'N-', title: "N Partner's Share of Net Unrecognized Section 704(c) Gain or (Loss)", lines: [
      U('Beginning', 'Beginning'), U('Ending', 'Ending'),
    ] },
    { prefix: '', title: "Part III: Partner's Share of Current-Year Income, Deductions, Credits, and Other Items", cols: CODE, lines: [
      L('1', 'Ordinary business income (loss)', 'a', { cols: ['end'] }),
      L('2', 'Net rental real estate income (loss)', 'a', { cols: ['end'] }),
      L('3', 'Other net rental income (loss)', 'a', { cols: ['end'] }),
      L('4a', 'Guaranteed payments for services', 'a', { cols: ['end'] }),
      L('4b', 'Guaranteed payments for capital', 'a', { cols: ['end'] }),
      T('4c', 'Total guaranteed payments', '{4a}+{4b}', { cols: ['end'] }),
      L('5', 'Interest income', 'a', { cols: ['end'] }),
      L('6a', 'Ordinary dividends', 'a', { cols: ['end'] }),
      L('6b', 'Qualified dividends', 'a', { cols: ['end'] }),
      L('6c', 'Dividend equivalents', 'a', { cols: ['end'] }),
      L('7', 'Royalties', 'a', { cols: ['end'] }),
      L('8', 'Net short-term capital gain (loss)', 'a', { cols: ['end'] }),
      L('9a', 'Net long-term capital gain (loss)', 'a', { cols: ['end'] }),
      L('9b', 'Collectibles (28%) gain (loss)', 'a', { cols: ['end'] }),
      L('9c', 'Unrecaptured section 1250 gain', 'a', { cols: ['end'] }),
      L('10', 'Net section 1231 gain (loss)', 'a', { cols: ['end'] }),
      L('11', 'Other income (loss)'),
      L('12', 'Section 179 deduction', 'a', { cols: ['end'] }),
      L('13', 'Other deductions'),
      L('14', 'Self-employment earnings (loss)'),
      L('15', 'Credits'),
      X('16', 'Schedule K-3 is attached if checked', ['Yes']),
      L('17', 'Alternative minimum tax (AMT) items'),
      L('18', 'Tax-exempt income and nondeductible expenses'),
      L('19', 'Distributions'),
      L('20', 'Other information'),
      L('21', 'Foreign taxes paid or accrued', 'a', { cols: ['end'] }),
      X('22', 'More than one activity for at-risk purposes*', ['Yes']),
      X('23', 'More than one activity for passive activity purposes*', ['Yes']),
      U('Stmt', '*See attached statement for additional information.', 'h'),
    ] },
  ],
};
