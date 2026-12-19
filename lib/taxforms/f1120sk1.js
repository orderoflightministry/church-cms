// 2026 Schedule K-1 (Form 1120-S), Shareholder's Share of Income, Deductions, Credits, etc.
// Transcribed from https://www.irs.gov/pub/irs-pdf/f1120ssk.pdf (Created 4/23/26).
// Items without a printed number carry blank: true so no number is shown for them.
const { L, X } = require('./helpers');

const U = (line, label, kind = 'a', extra = {}) => L(line, label, kind, { blank: true, ...extra });
const BE = [{ key: 'begin', label: 'Beginning of tax year', text: true }, { key: 'end', label: 'End of tax year', text: true }];
const BEA = [{ key: 'begin', label: 'Beginning of tax year' }, { key: 'end', label: 'End of tax year' }];
const CODE = [{ key: 'code', label: 'Code', text: true }, { key: 'end', label: 'Amount' }];

module.exports = {
  sections: [
    { prefix: 'H-', title: "Schedule K-1 (Form 1120-S) 2026: Shareholder's Share of Income, Deductions, Credits, etc.", lines: [
      U('Final', 'Final K-1', 'x', { options: ['Yes'] }),
      U('Amended', 'Amended K-1', 'x', { options: ['Yes'] }),
      U('Begin', 'For calendar year 2026, or tax year beginning', 'x'),
      U('End', 'ending', 'x'),
    ] },
    { prefix: 'I-', title: 'Part I: Information About the Corporation', lines: [
      X('A', 'Corporation’s employer identification number'),
      X('B', 'Corporation’s name, address, city, state, and ZIP code'),
      X('C', 'IRS Center where corporation filed return'),
    ] },
    { prefix: 'D-', title: 'D Corporation’s total number of shares', cols: BE, lines: [
      U('Shares', 'Corporation’s total number of shares'),
    ] },
    { prefix: 'II-', title: 'Part II: Information About the Shareholder', lines: [
      X('E', 'Shareholder’s identifying number'),
      X('F1', 'Shareholder’s name, address, city, state, and ZIP code'),
      X('F2', 'If the shareholder is a disregarded entity, a trust, an estate, or a nominee or similar person, enter the individual or entity responsible for reporting: TIN'),
      U('F2-Name', 'Name', 'x'),
      X('F3', 'What type of entity is this shareholder?'),
      X('G', 'Current year allocation percentage (%)'),
    ] },
    { prefix: 'H-', title: 'H Shareholder’s number of shares', cols: BE, lines: [
      U('Shares', 'Shareholder’s number of shares'),
    ] },
    { prefix: 'I-', title: 'I Loans from shareholder', cols: BEA, lines: [
      U('Loans', 'Loans from shareholder ($)'),
    ] },
    { prefix: '', title: 'Part III: Shareholder’s Share of Current Year Income, Deductions, Credits, and Other Items', cols: CODE, lines: [
      L('1', 'Ordinary business income (loss)', 'a', { cols: ['end'] }),
      L('2', 'Net rental real estate income (loss)', 'a', { cols: ['end'] }),
      L('3', 'Other net rental income (loss)', 'a', { cols: ['end'] }),
      L('4', 'Interest income', 'a', { cols: ['end'] }),
      L('5a', 'Ordinary dividends', 'a', { cols: ['end'] }),
      L('5b', 'Qualified dividends', 'a', { cols: ['end'] }),
      L('6', 'Royalties', 'a', { cols: ['end'] }),
      L('7', 'Net short-term capital gain (loss)', 'a', { cols: ['end'] }),
      L('8a', 'Net long-term capital gain (loss)', 'a', { cols: ['end'] }),
      L('8b', 'Collectibles (28%) gain (loss)', 'a', { cols: ['end'] }),
      L('8c', 'Unrecaptured section 1250 gain', 'a', { cols: ['end'] }),
      L('9', 'Net section 1231 gain (loss)', 'a', { cols: ['end'] }),
      L('10', 'Other income (loss)'),
      L('11', 'Section 179 deduction', 'a', { cols: ['end'] }),
      L('12', 'Other deductions'),
      L('13', 'Credits'),
      X('14', 'Schedule K-3 is attached if checked', ['Yes']),
      L('15', 'Alternative minimum tax (AMT) items'),
      L('16', 'Items affecting shareholder basis'),
      L('17', 'Other information'),
      X('18', 'More than one activity for at-risk purposes*', ['Yes']),
      X('19', 'More than one activity for passive activity purposes*', ['Yes']),
      U('Stmt', '* See attached statement for additional information.', 'h'),
    ] },
  ],
};
