// Form 1040 schedules A, B, D, SE and 8812 (2025 forms), transcribed line by line from the IRS PDFs.
// Text in [brackets] marks a row the form prints without a label.
const { L, T, X, R, sum, YN } = require('./helpers');

const NEG = { hint: 'The form shows this amount in parentheses; enter a loss as a negative number.' };

// Schedule B payer rows: one line per printed row, with a payer-name column and an amount column.
const rows = (n, count) => Array.from({ length: count }, (_, i) => L(`${n}(${i + 1})`, `[Row (${i + 1})]`));
const rowIds = (n, count) => Array.from({ length: count }, (_, i) => `${n}(${i + 1})`);
const SB_ROWS_1 = 14, SB_ROWS_5 = 15;
const sbCols = [{ key: 'name', label: 'List name of payer', text: true }, { key: 'end', label: 'Amount' }];

// Schedule D: (h) = (d) - (e) [+ (g)] per row.
const sdCols = g => [
  { key: 'd', label: '(d) Proceeds (sales price)' },
  { key: 'e', label: '(e) Cost (or other basis)' },
  { key: 'g', label: `(g) Adjustments to gain or loss from Form(s) 8949, Part ${g}, line 2, column (g)` },
  { key: 'end', label: '(h) Gain or (loss) Subtract column (e) from column (d) and combine the result with column (g)' },
];
const sdNoAdj = id => ({ cols: ['d', 'e', 'end'], f: { end: `{${id}@d}-{${id}@e}` } });
const sdAdj = id => ({ cols: ['d', 'e', 'g', 'end'], f: { end: `{${id}@d}-{${id}@e}+{${id}@g}` } });
const H = { cols: ['end'] };

module.exports = {
  schedA: [
    { prefix: 'SA-', title: 'Schedule A (Form 1040): Itemized Deductions — Medical and Dental Expenses', lines: [
      L('1', 'Medical and dental expenses (see instructions)'),
      T('2', 'Enter amount from Form 1040 or 1040-SR, line 11b', '{11b}', { memo: true }),
      T('3', 'Multiply line 2 by 7.5% (0.075)', 'round({SA-2}*0.075)', { memo: true }),
      T('4', 'Subtract line 3 from line 1. If line 3 is more than line 1, enter -0-', 'max0({SA-1}-{SA-3})'),
    ] },
    { prefix: 'SA-', title: 'Taxes You Paid', lines: [
      X('5', 'State and local taxes (SALT).'),
      L('5a', 'State and local income taxes or general sales taxes. You may include either income taxes or general sales taxes on line 5a, but not both. If you elect to include general sales taxes instead of income taxes, check this box', 'a', { options: ['Yes'] }),
      L('5b', 'State and local real estate taxes (see instructions)'),
      L('5c', 'State and local personal property taxes'),
      T('5d', 'Add lines 5a through 5c', sum('SA-', ['5a', '5b', '5c'])),
      L('5e', 'Enter the smaller of line 5d or $40,000 ($20,000 if married filing separately). If Form 1040 or 1040-SR, line 11b is more than $500,000 ($250,000 if married filing separately), or if you completed Form 2555, Form 4563, or excluded income from Puerto Rico, see instructions'),
      L('6', 'Other taxes. List type and amount:', 'a', { text: 'List type' }),
      T('7', 'Add lines 5e and 6', '{SA-5e}+{SA-6}'),
    ] },
    { prefix: 'SA-', title: 'Interest You Paid', lines: [
      X('8', 'Home mortgage interest and points. If you didn’t use all of your home mortgage loan(s) to buy, build, or improve your home, see instructions and check this box', ['Yes']),
      L('8a', 'Home mortgage interest and points reported to you on Form 1098. See instructions if limited'),
      L('8b', 'Home mortgage interest not reported to you on Form 1098. See instructions if limited. If paid to the person from whom you bought the home, see instructions and show that person’s name, identifying no., and address', 'a', { text: 'Name, identifying no., and address' }),
      L('8c', 'Points not reported to you on Form 1098. See instructions for special rules'),
      R('8d'),
      T('8e', 'Add lines 8a through 8c', sum('SA-', ['8a', '8b', '8c'])),
      L('9', 'Investment interest. Attach Form 4952 if required. See instructions'),
      T('10', 'Add lines 8e and 9', '{SA-8e}+{SA-9}'),
    ] },
    { prefix: 'SA-', title: 'Gifts to Charity', lines: [
      L('11', 'Gifts by cash or check. If you made any gift of $250 or more, see instructions'),
      L('12', 'Other than by cash or check. If you made any gift of $250 or more, see instructions. You must attach Form 8283 if over $500'),
      L('13', 'Carryover from prior year'),
      T('14', 'Add lines 11 through 13', sum('SA-', ['11', '12', '13'])),
    ] },
    { prefix: 'SA-', title: 'Casualty and Theft Losses', lines: [
      L('15', 'Casualty and theft loss(es) from a federally declared disaster (other than net qualified disaster losses). Attach Form 4684 and enter the amount from line 18 of that form. See instructions'),
    ] },
    { prefix: 'SA-', title: 'Other Itemized Deductions', lines: [
      L('16', 'Other—from list in instructions. List type and amount:', 'a', { text: 'List type' }),
    ] },
    { prefix: 'SA-', title: 'Total Itemized Deductions', lines: [
      T('17', 'Add the amounts in the far right column for lines 4 through 16. Also, enter this amount on Form 1040 or 1040-SR, line 12e', sum('SA-', ['4', '7', '10', '14', '15', '16'])),
      X('18', 'If you elect to itemize deductions even though they are less than your standard deduction, check this box', ['Yes']),
    ] },
  ],

  schedB: [
    { prefix: 'SB-', title: 'Schedule B (Form 1040) Part I: Interest', cols: sbCols, lines: [
      X('1', 'List name of payer. If any interest is from a seller-financed mortgage and the buyer used the property as a personal residence, see the instructions and list this interest first. Also, show that buyer’s social security number and address:'),
      ...rows('1', SB_ROWS_1),
      T('2', 'Add the amounts on line 1', sum('SB-', rowIds('1', SB_ROWS_1)), H),
      L('3', 'Excludable interest on series EE and I U.S. savings bonds issued after 1989. Attach Form 8815', 'a', H),
      T('4', 'Subtract line 3 from line 2. Enter the result here and on Form 1040 or 1040-SR, line 2b', '{SB-2}-{SB-3}', { ...H, hint: 'Note: If line 4 is over $1,500, you must complete Part III.' }),
    ] },
    { prefix: 'SB-', title: 'Part II: Ordinary Dividends', cols: sbCols, lines: [
      X('5', 'List name of payer:'),
      ...rows('5', SB_ROWS_5),
      T('6', 'Add the amounts on line 5. Enter the total here and on Form 1040 or 1040-SR, line 3b', sum('SB-', rowIds('5', SB_ROWS_5)), { ...H, hint: 'Note: If line 6 is over $1,500, you must complete Part III.' }),
    ] },
    { prefix: 'SB-', title: 'Part III: Foreign Accounts and Trusts', lines: [
      X('7a', 'At any time during 2025, did you have a financial interest in or signature authority over a financial account (such as a bank account, securities account, or brokerage account) located in a foreign country? See instructions', YN),
      X('7a(2)', 'If “Yes,” are you required to file FinCEN Form 114, Report of Foreign Bank and Financial Accounts (FBAR), to report that financial interest or signature authority? See FinCEN Form 114 and its instructions for filing requirements and exceptions to those requirements', YN),
      X('7b', 'If you are required to file FinCEN Form 114, list the name(s) of the foreign country(-ies) where the financial account(s) is (are) located:'),
      X('8', 'During 2025, did you receive a distribution from, or were you the grantor of, or transferor to, a foreign trust? If “Yes,” you may have to file Form 3520. See instructions', YN),
    ] },
  ],

  schedD: [
    { prefix: 'SD-', title: 'Schedule D (Form 1040): Capital Gains and Losses', lines: [
      X('QOF', 'Did you dispose of any investment(s) in a qualified opportunity fund during the tax year? If “Yes,” attach Form 8949 and see its instructions for additional requirements for reporting your gain or loss.', YN),
    ] },
    { prefix: 'SD-', title: 'Part I: Short-Term Capital Gains and Losses—Generally Assets Held One Year or Less (see instructions)', cols: sdCols('I'), lines: [
      L('1a', 'Totals for all short-term transactions reported on Form 1099-B or Form 1099-DA for which basis was reported to the IRS and for which you have no adjustments (see instructions). However, if you choose to report all these transactions on Form 8949, leave this line blank and go to line 1b', 'a', sdNoAdj('SD-1a')),
      L('1b', 'Totals for all transactions reported on Form(s) 8949 with Box A or Box G checked', 'a', sdAdj('SD-1b')),
      L('2', 'Totals for all transactions reported on Form(s) 8949 with Box B or Box H checked', 'a', sdAdj('SD-2')),
      L('3', 'Totals for all transactions reported on Form(s) 8949 with Box C or Box I checked', 'a', sdAdj('SD-3')),
      L('4', 'Short-term gain from Form 6252 and short-term gain or (loss) from Forms 4684, 6781, and 8824', 'a', H),
      L('5', 'Net short-term gain or (loss) from partnerships, S corporations, estates, and trusts from Schedule(s) K-1', 'a', H),
      L('6', 'Short-term capital loss carryover. Enter the amount, if any, from line 8 of your Capital Loss Carryover Worksheet in the instructions', 'a', { ...H, ...NEG }),
      T('7', 'Net short-term capital gain or (loss). Combine lines 1a through 6 in column (h). If you have any long-term capital gains or losses, go to Part II below. Otherwise, go to Part III on the back', sum('SD-', ['1a', '1b', '2', '3', '4', '5', '6']), H),
    ] },
    { prefix: 'SD-', title: 'Part II: Long-Term Capital Gains and Losses—Generally Assets Held More Than One Year (see instructions)', cols: sdCols('II'), lines: [
      L('8a', 'Totals for all long-term transactions reported on Form 1099-B or Form 1099-DA for which basis was reported to the IRS and for which you have no adjustments (see instructions). However, if you choose to report all these transactions on Form 8949, leave this line blank and go to line 8b', 'a', sdNoAdj('SD-8a')),
      L('8b', 'Totals for all transactions reported on Form(s) 8949 with Box D or Box J checked', 'a', sdAdj('SD-8b')),
      L('9', 'Totals for all transactions reported on Form(s) 8949 with Box E or Box K checked', 'a', sdAdj('SD-9')),
      L('10', 'Totals for all transactions reported on Form(s) 8949 with Box F or Box L checked', 'a', sdAdj('SD-10')),
      L('11', 'Gain from Form 4797, Part I; long-term gain from Forms 2439 and 6252; and long-term gain or (loss) from Forms 4684, 6781, and 8824', 'a', H),
      L('12', 'Net long-term gain or (loss) from partnerships, S corporations, estates, and trusts from Schedule(s) K-1', 'a', H),
      L('13', 'Capital gain distributions. See the instructions', 'a', H),
      L('14', 'Long-term capital loss carryover. Enter the amount, if any, from line 13 of your Capital Loss Carryover Worksheet in the instructions', 'a', { ...H, ...NEG }),
      T('15', 'Net long-term capital gain or (loss). Combine lines 8a through 14 in column (h). Then, go to Part III on the back', sum('SD-', ['8a', '8b', '9', '10', '11', '12', '13', '14']), H),
    ] },
    { prefix: 'SD-', title: 'Part III: Summary', lines: [
      T('16', 'Combine lines 7 and 15 and enter the result. • If line 16 is a gain, enter the amount from line 16 on Form 1040, 1040-SR, or 1040-NR, line 7a. Then, go to line 17 below. • If line 16 is a loss, skip lines 17 through 20 below. Then, go to line 21. Also be sure to complete line 22. • If line 16 is zero, skip lines 17 through 21 below and enter -0- on Form 1040, 1040-SR, or 1040-NR, line 7a. Then, go to line 22.', '{SD-7}+{SD-15}'),
      X('17', 'Are lines 15 and 16 both gains? Yes. Go to line 18. No. Skip lines 18 through 21, and go to line 22.', YN),
      L('18', 'If you are required to complete the 28% Rate Gain Worksheet (see instructions), enter the amount, if any, from line 7 of that worksheet'),
      L('19', 'If you are required to complete the Unrecaptured Section 1250 Gain Worksheet (see instructions), enter the amount, if any, from line 18 of that worksheet'),
      X('20', 'Are lines 18 and 19 both zero or blank and you are not filing Form 4952? Yes. Complete the Qualified Dividends and Capital Gain Tax Worksheet in the instructions for Form 1040, line 16. Don’t complete lines 21 and 22 below. No. Complete the Schedule D Tax Worksheet in the instructions. Don’t complete lines 21 and 22 below.', YN),
      L('21', 'If line 16 is a loss, enter here and on Form 1040, 1040-SR, or 1040-NR, line 7a, the smaller of: • The loss on line 16; or • ($3,000), or if married filing separately, ($1,500). Note: When figuring which amount is smaller, treat both amounts as positive numbers.', 'a', NEG),
      X('22', 'Do you have qualified dividends on Form 1040, 1040-SR, or 1040-NR, line 3a? Yes. Complete the Qualified Dividends and Capital Gain Tax Worksheet in the instructions for Form 1040, line 16. No. Complete the rest of Form 1040, 1040-SR, or 1040-NR.', YN),
    ] },
  ],

  schedSE: [
    { prefix: 'SSE-', title: 'Schedule SE (Form 1040) Part I: Self-Employment Tax', lines: [
      X('A', 'If you are a minister, member of a religious order, or Christian Science practitioner and you filed Form 4361, but you had $400 or more of other net earnings from self-employment, check here and continue with Part I', ['Yes'], { hint: 'Note: If your only income subject to self-employment tax is church employee income, see instructions for how to report your income and the definition of church employee income.' }),
      L('1a', 'Net farm profit or (loss) from Schedule F, line 34, and farm partnerships, Schedule K-1 (Form 1065), box 14, code A', 'a', { hint: 'Skip lines 1a and 1b if you use the farm optional method in Part II. See instructions.' }),
      L('1b', 'If you received social security retirement or disability benefits, enter the amount of Conservation Reserve Program payments included on Schedule F, line 4b, or listed on Schedule K-1 (Form 1065), box 20, code AQ', 'a', NEG),
      L('2', 'Net profit or (loss) from Schedule C, line 31; and Schedule K-1 (Form 1065), box 14, code A (other than farming). See instructions for other income to report or if you are a minister or member of a religious order'),
      T('3', 'Combine lines 1a, 1b, and 2', sum('SSE-', ['1a', '1b', '2'])),
      T('4a', 'If line 3 is more than zero, multiply line 3 by 92.35% (0.9235). Otherwise, enter amount from line 3', '{SSE-3}>0?round({SSE-3}*0.9235):{SSE-3}'),
      T('4b', 'If you elect one or both of the optional methods, enter the total of lines 15 and 17 here', '{SSE-15}+{SSE-17}'),
      T('4c', 'Combine lines 4a and 4b. If less than $400, stop; you don’t owe self-employment tax. Exception: If less than $400 and you had church employee income, enter -0- and continue', '{SSE-4a}+{SSE-4b}'),
      L('5a', 'Enter your church employee income from Form W-2. See instructions for definition of church employee income', 'a'),
      L('5b', 'Multiply line 5a by 92.35% (0.9235). If less than $100, enter -0-'),
      T('6', 'Add lines 4c and 5b', '{SSE-4c}+{SSE-5b}'),
      L('7', 'Maximum amount of combined wages and self-employment earnings subject to social security tax or the 6.2% portion of the 7.65% railroad retirement (tier 1) tax for 2025', 'a', { def: 176100 }),
      L('8a', 'Total social security wages and tips (total of boxes 3 and 7 on Form(s) W-2) and railroad retirement (tier 1) compensation. If $176,100 or more, skip lines 8b through 10, and go to line 11', 'a'),
      L('8b', 'Unreported tips subject to social security tax from Form 4137, line 10', 'a'),
      L('8c', 'Wages subject to social security tax from Form 8919, line 10', 'a'),
      T('8d', 'Add lines 8a, 8b, and 8c', sum('SSE-', ['8a', '8b', '8c'])),
      T('9', 'Subtract line 8d from line 7. If zero or less, enter -0- here and on line 10 and go to line 11', 'max0({SSE-7}-{SSE-8d})'),
      T('10', 'Multiply the smaller of line 6 or line 9 by 12.4% (0.124)', 'round(min({SSE-6},{SSE-9})*0.124)'),
      T('11', 'Multiply line 6 by 2.9% (0.029)', 'round({SSE-6}*0.029)'),
      T('12', 'Self-employment tax. Add lines 10 and 11. Enter here and on Schedule 2 (Form 1040), line 4, or Form 1040-SS, Part I, line 3', '{SSE-10}+{SSE-11}'),
      T('13', 'Deduction for one-half of self-employment tax. Multiply line 12 by 50% (0.50). Enter here and on Schedule 1 (Form 1040), line 15', 'round({SSE-12}*0.5)'),
    ] },
    { prefix: 'SSE-', title: 'Part II: Optional Methods To Figure Net Earnings (see instructions) — Farm Optional Method', lines: [
      L('14', 'Maximum income for optional methods', 'a', { def: 7240, hint: 'Farm Optional Method. You may use this method only if (a) your gross farm income wasn’t more than $10,860, or (b) your net farm profits were less than $7,840.' }),
      L('15', 'Enter the smaller of: two-thirds (2/3) of gross farm income (not less than zero) or $7,240. Also, include this amount on line 4b above'),
    ] },
    { prefix: 'SSE-', title: 'Nonfarm Optional Method', lines: [
      T('16', 'Subtract line 15 from line 14', '{SSE-14}-{SSE-15}', { hint: 'Nonfarm Optional Method. You may use this method only if (a) your net nonfarm profits were less than $7,840 and also less than 72.189% of your gross nonfarm income, and (b) you had net earnings from self-employment of at least $400 in 2 of the prior 3 years. Caution: You may use this method no more than five times.' }),
      L('17', 'Enter the smaller of: two-thirds (2/3) of gross nonfarm income (not less than zero) or the amount on line 16. Also, include this amount on line 4b above'),
    ] },
  ],

  sched8812: [
    { prefix: 'S8812-', title: 'Schedule 8812 (Form 1040) Part I: Child Tax Credit and Credit for Other Dependents', lines: [
      T('1', 'Enter the amount from line 11a of your Form 1040, 1040-SR, or 1040-NR', '{11a}'),
      L('2a', 'Enter income from Puerto Rico that you excluded'),
      L('2b', 'Enter the amounts from lines 45 and 50 of your Form 2555'),
      L('2c', 'Enter the amount from line 15 of your Form 4563'),
      T('2d', 'Add lines 2a through 2c', sum('S8812-', ['2a', '2b', '2c'])),
      T('3', 'Add lines 1 and 2d', '{S8812-1}+{S8812-2d}'),
      X('4', 'Number of qualifying children under age 17 with the required social security number'),
      L('5', 'Multiply line 4 by $2,200'),
      X('6', 'Number of other dependents, including any qualifying children who are not under age 17 or who do not have the required social security number', undefined, { hint: 'Caution: Do not include yourself, your spouse, or anyone who is not a U.S. citizen, U.S. national, or U.S. resident alien. Also, do not include anyone you included on line 4.' }),
      L('7', 'Multiply line 6 by $500'),
      T('8', 'Add lines 5 and 7', '{S8812-5}+{S8812-7}'),
      L('9', 'Enter the amount shown below for your filing status. • Married filing jointly—$400,000 • All other filing statuses—$200,000'),
      L('10', 'Subtract line 9 from line 3. • If zero or less, enter -0-. • If more than zero and not a multiple of $1,000, enter the next multiple of $1,000. For example, if the result is $425, enter $1,000; if the result is $1,025, enter $2,000, etc.'),
      T('11', 'Multiply line 10 by 5% (0.05)', 'round({S8812-10}*0.05)'),
      T('12', 'Is the amount on line 8 more than the amount on line 11? No. Stop here. You cannot take the child tax credit, credit for other dependents, or additional child tax credit. Yes. Subtract line 11 from line 8. Enter the result.', 'max0({S8812-8}-{S8812-11})'),
      L('13', 'Enter the amount from Credit Limit Worksheet A'),
      T('14', 'Enter the smaller of line 12 or line 13. This is your child tax credit and credit for other dependents. Enter this amount on Form 1040, 1040-SR, or 1040-NR, line 19.', 'min({S8812-12},{S8812-13})'),
    ] },
    { prefix: 'S8812-', title: 'Part II-A: Additional Child Tax Credit for All Filers', lines: [
      R('15'),
      T('16a', 'Subtract line 14 from line 12. If zero, stop here; you cannot take the additional child tax credit', '{S8812-12}-{S8812-14}', { hint: 'Caution: If you file Form 2555, you cannot claim the additional child tax credit.' }),
      L('16b', 'Number of qualifying children under age 17 with the required social security number: x $1,700. Enter the result. If zero, stop here; you cannot claim the additional child tax credit', 'a', { text: 'Number of qualifying children', hint: 'TIP: The number of children you use for this line is the same as the number of children you used for line 4.' }),
      T('17', 'Enter the smaller of line 16a or line 16b', 'min({S8812-16a},{S8812-16b})'),
      L('18a', 'Earned income (see instructions)'),
      L('18b', 'Nontaxable combat pay (see instructions)', 'a', { memo: true }),
      L('19', 'Is the amount on line 18a more than $2,500? No. Leave line 19 blank and enter -0- on line 20. Yes. Subtract $2,500 from the amount on line 18a. Enter the result'),
      T('20', 'Multiply the amount on line 19 by 15% (0.15) and enter the result', 'round({S8812-19}*0.15)', { hint: 'Next. On line 16b, is the amount $5,100 or more? No. If you are a bona fide resident of Puerto Rico, go to line 21. Otherwise, skip Part II-B and enter the smaller of line 17 or line 20 on line 27. Yes. If line 20 is equal to or more than line 17, skip Part II-B and enter the amount from line 17 on line 27. Otherwise, go to line 21.' }),
    ] },
    { prefix: 'S8812-', title: 'Part II-B: Certain Filers Who Have Three or More Qualifying Children and Bona Fide Residents of Puerto Rico', lines: [
      L('21', 'Withheld social security, Medicare, and Additional Medicare taxes from Form(s) W-2, boxes 4 and 6. If married filing jointly, include your spouse’s amounts with yours. If your employer withheld or you paid Additional Medicare Tax or tier 1 RRTA taxes, or if you are a bona fide resident of Puerto Rico, see instructions'),
      L('22', 'Enter the total of the amounts from Schedule 1 (Form 1040), line 15; Schedule 2 (Form 1040), line 5; Schedule 2 (Form 1040), line 6; and Schedule 2 (Form 1040), line 13'),
      T('23', 'Add lines 21 and 22', '{S8812-21}+{S8812-22}'),
      L('24', '1040 and 1040-SR filers: Enter the total of the amounts from Form 1040 or 1040-SR, line 27a, and Schedule 3 (Form 1040), line 11. 1040-NR filers: Enter the amount from Schedule 3 (Form 1040), line 11.'),
      T('25', 'Subtract line 24 from line 23. If zero or less, enter -0-', 'max0({S8812-23}-{S8812-24})'),
      T('26', 'Enter the larger of line 20 or line 25', '{S8812-20}+max0({S8812-25}-{S8812-20})', { hint: 'Next, enter the smaller of line 17 or line 26 on line 27.' }),
    ] },
    { prefix: 'S8812-', title: 'Part II-C: Additional Child Tax Credit', lines: [
      L('27', 'This is your additional child tax credit. Enter this amount on Form 1040, 1040-SR, or 1040-NR, line 28'),
    ] },
  ],
};
