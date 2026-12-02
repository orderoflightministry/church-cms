// Form 990-EZ (2025): page-1 heading and Parts III through VI.
// Transcribed from https://www.irs.gov/pub/irs-pdf/f990ez.pdf (2025 revision).
// Unnumbered check lines use line 'O' (Schedule O check) and 'P' (primary exempt purpose);
// heading items that hold several fields use C1..C4 and 40a-4911/4912/4955.
const { L, T, X, sum, YN } = require('./helpers');

const MEMO = { memo: true };
const rows = (pre, n) => Array.from({ length: n }, (_, i) => L(`${pre}(${i + 1})`, `[Row (${i + 1})]`));
const SCHO = part => X('O', `Check if the organization used Schedule O to respond to any question in this ${part}`, ['Yes']);
const program = n => [
  L(n, '(Grants $ ) If this amount includes foreign grants, check here', 'a', { memo: true, options: ['Yes'] }),
  L(`${n}a`, '[Describe program service accomplishments] Expenses', 'a', { memo: true, text: 'Describe' }),
];

module.exports = {
  heading: [
    { prefix: 'H-', title: 'Heading', lines: [
      X('A', 'For the 2025 calendar year, or tax year beginning , 2025, and ending , 20'),
      X('B', 'Check if applicable:', ['Address change', 'Name change', 'Initial return', 'Final return/terminated', 'Amended return', 'Application pending']),
      X('C1', 'Name of organization'),
      X('C2', 'Number and street (or P.O. box if mail is not delivered to street address)'),
      X('C3', 'Room/suite'),
      X('C4', 'City or town, state or province, country, and ZIP or foreign postal code'),
      X('D', 'Employer identification number'),
      X('E', 'Telephone number'),
      X('F', 'Group Exemption Number'),
      X('G', 'Accounting Method:', ['Cash', 'Accrual', 'Other (specify)']),
      X('H', 'Check if the organization is not required to attach Schedule B (Form 990).', ['Yes']),
      X('I', 'Website:'),
      X('J', 'Tax-exempt status (check only one)', ['501(c)(3)', '501(c)( ) (insert no.)', '4947(a)(1)', '527']),
      X('K', 'Form of organization:', ['Corporation', 'Trust', 'Association', 'Other']),
      T('L', 'Add lines 5b, 6c, and 7b to line 9 to determine gross receipts. If gross receipts are $200,000 or more, or if total assets (Part II, column (B)) are $500,000 or more, file Form 990 instead of Form 990-EZ',
        '{I-5b}+{I-6c}+{I-7b}+{I-9}'),
    ] },
  ],

  partIII: [
    { prefix: 'III-', title: 'Part III: Statement of Program Service Accomplishments', lines: [
      SCHO('Part III'),
      X('P', "What is the organization's primary exempt purpose?"),
      ...program('28'),
      ...program('29'),
      ...program('30'),
      L('31', 'Other program services (describe in Schedule O) (Grants $ ) If this amount includes foreign grants, check here', 'a', { memo: true, options: ['Yes'] }),
      L('31a', 'Other program services (describe in Schedule O) [Expenses]', 'a', MEMO),
      T('32', 'Total program service expenses (add lines 28a through 31a)', sum('III-', ['28a', '29a', '30a', '31a'])),
    ] },
  ],

  partIV: [
    { prefix: 'IV-', title: 'Part IV: List of Officers, Directors, Trustees, and Key Employees (list each one even if not compensated—see the instructions for Part IV)',
      cols: [
        { key: 'name', label: '(a) Name and title', text: true },
        { key: 'hours', label: '(b) Average hours per week devoted to position', text: true },
        { key: 'end', label: '(c) Reportable compensation (Forms W-2/1099-MISC/1099-NEC) (if not paid, enter -0-)' },
        { key: 'd', label: '(d) Health benefits, contributions to employee benefit plans, and deferred compensation' },
        { key: 'e', label: '(e) Estimated amount of other compensation' },
      ],
      lines: [
        SCHO('Part IV'),
        ...rows('', 8),
      ] },
  ],

  partV: [
    { prefix: 'V-', title: 'Part V: Other Information (Note the Schedule A and personal benefit contract statement requirements in the instructions for Part V.)', lines: [
      SCHO('Part V'),
      X('33', 'Did the organization engage in any significant activity not previously reported to the IRS? If "Yes," provide a detailed description of each activity in Schedule O', YN),
      X('34', 'Were any significant changes made to the organizing or governing documents? If "Yes," attach a conformed copy of the amended documents if they reflect a change to the organization\'s name. Otherwise, explain the change on Schedule O. See instructions', YN),
      X('35a', 'Did the organization have unrelated business gross income of $1,000 or more during the year from business activities (such as those reported on lines 2, 6a, and 7a, among others)?', YN),
      X('35b', 'If "Yes" to line 35a, has the organization filed a Form 990-T for the year? If "No," provide an explanation in Schedule O', YN),
      X('35c', 'Was the organization a section 501(c)(4), 501(c)(5), or 501(c)(6) organization subject to section 6033(e) notice, reporting, and proxy tax requirements during the year? If "Yes," complete Schedule C, Part III', YN),
      X('36', 'Did the organization undergo a liquidation, dissolution, termination, or significant disposition of net assets during the year? If "Yes," complete applicable parts of Schedule N', YN),
      L('37a', 'Enter amount of political expenditures, direct or indirect, as described in the instructions', 'a', MEMO),
      X('37b', 'Did the organization file Form 1120-POL for this year?', YN),
      X('38a', 'Did the organization borrow from, or make any loans to, any officer, director, trustee, or key employee; or were any such loans made in a prior year and still outstanding at the end of the tax year covered by this return?', YN),
      L('38b', 'If "Yes," complete Schedule L, Part II, and enter the total amount involved', 'a', MEMO),
    ] },
    { prefix: 'V-', title: 'Part V, line 39: Section 501(c)(7) organizations. Enter:', lines: [
      L('39a', 'Initiation fees and capital contributions included on line 9', 'a', MEMO),
      L('39b', 'Gross receipts, included on line 9, for public use of club facilities', 'a', MEMO),
    ] },
    { prefix: 'V-', title: 'Part V: Other Information (continued)', lines: [
      L('40a-4911', 'Section 501(c)(3) organizations. Enter amount of tax imposed on the organization during the year under: section 4911', 'a', MEMO),
      L('40a-4912', 'Section 501(c)(3) organizations. Enter amount of tax imposed on the organization during the year under: section 4912', 'a', MEMO),
      L('40a-4955', 'Section 501(c)(3) organizations. Enter amount of tax imposed on the organization during the year under: section 4955', 'a', MEMO),
      X('40b', 'Section 501(c)(3), 501(c)(4), and 501(c)(29) organizations. Did the organization engage in any section 4958 excess benefit transaction during the year, or did it engage in an excess benefit transaction in a prior year that has not been reported on any of its prior Forms 990 or 990-EZ? If "Yes," complete Schedule L, Part I', YN),
      L('40c', 'Section 501(c)(3), 501(c)(4), and 501(c)(29) organizations. Enter amount of tax imposed on organization managers or disqualified persons during the year under sections 4912, 4955, and 4958', 'a', MEMO),
      L('40d', 'Section 501(c)(3), 501(c)(4), and 501(c)(29) organizations. Enter amount of tax on line 40c reimbursed by the organization', 'a', MEMO),
      X('40e', 'All organizations. At any time during the tax year, was the organization a party to a prohibited tax shelter transaction? If "Yes," complete Form 8886-T', YN),
      X('41', 'List the states with which a copy of this return is filed'),
      X('42a', "The organization's books are in care of; Telephone no.; Located at; ZIP + 4"),
      X('42b', 'At any time during the calendar year, did the organization have an interest in or a signature or other authority over a financial account in a foreign country (such as a bank account, securities account, or other financial account)? If "Yes," enter the name of the foreign country: See the instructions for exceptions and filing requirements for FinCEN Form 114, Report of Foreign Bank and Financial Accounts (FBAR).', YN),
      X('42c', 'At any time during the calendar year, did the organization maintain an office outside the United States? If "Yes," enter the name of the foreign country:', YN),
      L('43', 'Section 4947(a)(1) nonexempt charitable trusts filing Form 990-EZ in lieu of Form 1041—Check here and enter the amount of tax-exempt interest received or accrued during the tax year', 'a', { memo: true, options: ['Yes'] }),
      X('44a', 'Did the organization maintain any donor advised funds during the year? If "Yes," Form 990 must be completed instead of Form 990-EZ', YN),
      X('44b', 'Did the organization operate one or more hospital facilities during the year? If "Yes," Form 990 must be completed instead of Form 990-EZ', YN),
      X('44c', 'Did the organization receive any payments for indoor tanning services during the year?', YN),
      X('44d', 'If "Yes" to line 44c, has the organization filed a Form 720 to report these payments? If "No," provide an explanation in Schedule O', YN),
      X('45a', 'Did the organization have a controlled entity within the meaning of section 512(b)(13)?', YN),
      X('45b', 'Did the organization receive any payment from or engage in any transaction with a controlled entity within the meaning of section 512(b)(13)? If "Yes," Form 990 and Schedule R may need to be completed instead of Form 990-EZ. See instructions', YN),
      X('46', 'Did the organization engage, directly or indirectly, in political campaign activities on behalf of or in opposition to candidates for public office? If "Yes," complete Schedule C, Part I', YN),
    ] },
  ],

  partVI: [
    { prefix: 'VI-', title: 'Part VI: Section 501(c)(3) Organizations Only (All section 501(c)(3) organizations must answer questions 47–49b and 52, and complete the tables for lines 50 and 51.)', lines: [
      SCHO('Part VI'),
      X('47', 'Did the organization engage in lobbying activities or have a section 501(h) election in effect during the tax year? If "Yes," complete Schedule C, Part II', YN),
      X('48', 'Is the organization a school as described in section 170(b)(1)(A)(ii)? If "Yes," complete Schedule E', YN),
      X('49a', 'Did the organization make any transfers to an exempt non-charitable related organization?', YN),
      X('49b', 'If "Yes," was the related organization a section 527 organization?', YN),
    ] },
    { prefix: 'VI-', title: 'Part VI, line 50: Complete this table for the organization\'s five highest compensated employees (other than officers, directors, trustees, and key employees) who each received more than $100,000 of compensation from the organization. If there is none, enter "None."',
      cols: [
        { key: 'name', label: '(a) Name and title of each employee', text: true },
        { key: 'hours', label: '(b) Average hours per week devoted to position', text: true },
        { key: 'end', label: '(c) Reportable compensation (Forms W-2/1099-MISC/1099-NEC)' },
        { key: 'd', label: '(d) Health benefits, contributions to employee benefit plans, and deferred compensation' },
        { key: 'e', label: '(e) Estimated amount of other compensation' },
      ],
      lines: [
        ...rows('50', 5),
        X('50f', 'Total number of other employees paid over $100,000'),
      ] },
    { prefix: 'VI-', title: 'Part VI, line 51: Complete this table for the organization\'s five highest compensated independent contractors who each received more than $100,000 of compensation from the organization. If there is none, enter "None."',
      cols: [
        { key: 'name', label: '(a) Name and business address of each independent contractor', text: true },
        { key: 'type', label: '(b) Type of service', text: true },
        { key: 'end', label: '(c) Compensation' },
      ],
      lines: [
        ...rows('51', 5),
        X('51d', 'Total number of other independent contractors each receiving over $100,000'),
      ] },
    { prefix: 'VI-', title: 'Part VI: Section 501(c)(3) Organizations Only (continued)', lines: [
      X('52', 'Did the organization complete Schedule A? Note: All section 501(c)(3) organizations must attach a completed Schedule A', YN),
    ] },
  ],
};
