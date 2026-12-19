// 2025 Schedule C (Form 1040), Profit or Loss From Business (Sole Proprietorship):
// heading items A-J and page 2 Parts III, IV and V. Page-1 lines 1-32 live in lib/taxforms.js.
const { L, T, X, sum, YN } = require('./helpers');

const vRows = ['(1)', '(2)', '(3)', '(4)', '(5)', '(6)', '(7)', '(8)', '(9)'];

module.exports = {
  heading: [{ prefix: 'H-', title: 'Schedule C (Form 1040) 2025: Profit or Loss From Business (Sole Proprietorship)', lines: [
    X('Name', 'Name of proprietor'),
    X('SSN', 'Social security number (SSN)'),
    X('A', 'Principal business or profession, including product or service (see instructions)'),
    X('B', 'Enter code from instructions'),
    X('C', 'Business name. If no separate business name, leave blank.'),
    X('D', 'Employer ID number (EIN) (see instr.)'),
    X('E', 'Business address (including suite or room no.)'),
    X('E-city', 'City, town or post office, state, and ZIP code'),
    X('F', 'Accounting method:', ['(1) Cash', '(2) Accrual', '(3) Other (specify)']),
    X('G', 'Did you "materially participate" in the operation of this business during 2025? If "No," see instructions for limit on losses', YN),
    X('H', 'If you started or acquired this business during 2025, check here', ['Yes']),
    X('I', 'Did you make any payments in 2025 that would require you to file Form(s) 1099? See instructions', YN),
    X('J', 'If "Yes," did you or will you file required Form(s) 1099?', YN),
  ] }],

  partIII: [{ prefix: '', title: 'Part III: Cost of Goods Sold (see instructions)', lines: [
    X('33', 'Method(s) used to value closing inventory:', ['a Cost', 'b Lower of cost or market', 'c Other (attach explanation)']),
    X('34', 'Was there any change in determining quantities, costs, or valuations between opening and closing inventory? If "Yes," attach explanation', YN),
    L('35', "Inventory at beginning of year. If different from last year's closing inventory, attach explanation"),
    L('36', 'Purchases less cost of items withdrawn for personal use'),
    L('37', 'Cost of labor. Do not include any amounts paid to yourself'),
    L('38', 'Materials and supplies'),
    L('39', 'Other costs'),
    T('40', 'Add lines 35 through 39', sum('', ['35', '36', '37', '38', '39'])),
    L('41', 'Inventory at end of year'),
    T('42', 'Cost of goods sold. Subtract line 41 from line 40. Enter the result here and on line 4', '{40}-{41}'),
  ] }],

  partIV: [{ prefix: '', title: 'Part IV: Information on Your Vehicle. Complete this part only if you are claiming car or truck expenses on line 9 and are not required to file Form 4562 for this business. See the instructions for line 13 to find out if you must file Form 4562.', lines: [
    X('43', 'When did you place your vehicle in service for business purposes? (month/day/year)'),
    X('44a', 'Of the total number of miles you drove your vehicle during 2025, enter the number of miles you used your vehicle for: a Business'),
    X('44b', 'Of the total number of miles you drove your vehicle during 2025, enter the number of miles you used your vehicle for: b Commuting (see instructions)'),
    X('44c', 'Of the total number of miles you drove your vehicle during 2025, enter the number of miles you used your vehicle for: c Other'),
    X('45', 'Was your vehicle available for personal use during off-duty hours?', YN),
    X('46', 'Do you (or your spouse) have another vehicle available for personal use?', YN),
    X('47a', 'Do you have evidence to support your deduction?', YN),
    X('47b', 'If "Yes," is the evidence written?', YN),
  ] }],

  partV: [
    { prefix: 'V-', title: 'Part V: Other Expenses. List below business expenses not included on lines 8-27a, or line 30.', lines:
      vRows.map(r => L(r, `[Row ${r}]`, 'a', { text: 'Describe' })) },
    { prefix: '', title: 'Part V: Other Expenses (total)', lines: [
      T('48', 'Total other expenses. Enter here and on line 27b', sum('V-', vRows)),
    ] },
  ],
};
