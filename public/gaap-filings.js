// Tax filing tab copied from redressright.me/GAAP.html (Universal Accrual Ledger App).
// The forms, fields, dropdowns and calculations below are hers, unchanged. The only changes:
//  - showAlert, showConfirm and saveAs use DRMA™'s own dialog and download (her page used its
//    modal and the FileSaver library from a CDN; DRMA™ works offline).
//  - Saved filings are kept in the vault (Tax Filings/Saved Filings) instead of the browser.
//  - "Fill from the books" (DRMA™ only) copies ledger figures into her fields.

    // Her page pops the result dialog from Calculate; totals that refresh while typing update quietly.
    let gaapQuiet = false;
    function showAlert(message, title = 'Notice') {
      if (gaapQuiet || (window.event && window.event.type === 'input')) return;
      modal(`<h1>${esc(title)}</h1><p class="gaap-alert">${esc(message)}</p><div class="actions"><button class="primary" onclick="closeModal()">OK</button></div>`);
    }
    function showConfirm(message, onConfirm, title = 'Confirm') {
      window._confirmCallback = onConfirm;
      modal(`<h1>${esc(title)}</h1><p>${esc(message)}</p><div class="actions"><button type="button" onclick="closeModal()">Cancel</button><button class="danger" onclick="closeModal(); window._confirmCallback();">Confirm</button></div>`);
    }
    function saveAs(blob, name) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    const appData = { filings: { '1120': [], '990': [], '1041': [], '1041-ES': [], '1040': [], '1040-ES': [], 'SchC': [] } };

    // Filing Type Selection
    function selectFilingType(type) {
      document.querySelectorAll('.filing-card').forEach(card => card.classList.remove('selected'));
      document.querySelector(`[data-filing="${type}"]`).classList.add('selected');
      
      document.querySelectorAll('.filing-form').forEach(form => form.classList.add('hidden'));
      
      // Map form type to form element ID
      const formIdMap = {
        '1041-ES': 'form1041ES',
        '1040-ES': 'form1040ES',
        'SchC': 'formSchC'
      };
      const formId = formIdMap[type] || `form${type}`;
      document.getElementById(formId).classList.remove('hidden');
    }

    // Add Subsidiary (Form 1120)
    function addSubsidiary() {
      const list = document.getElementById('subsidiaryList');
      const entry = document.createElement('div');
      entry.className = 'subsidiary-entry grid grid-cols-1 md:grid-cols-4 gap-3 p-3 bg-gray-700/50 rounded-lg';
      entry.innerHTML = `
        <input type="text" placeholder="Subsidiary Name" class="border border-gray-600 p-2 rounded-lg bg-gray-700 text-white" />
        <input type="text" placeholder="EIN" class="border border-gray-600 p-2 rounded-lg bg-gray-700 text-white" />
        <input type="number" step="0.01" placeholder="Taxable Income" class="border border-gray-600 p-2 rounded-lg bg-gray-700 text-white" />
        <div class="flex gap-2">
          <input type="number" step="0.01" placeholder="Ownership %" class="flex-1 border border-gray-600 p-2 rounded-lg bg-gray-700 text-white" />
          <button type="button" onclick="this.closest('.subsidiary-entry').remove()" class="text-red-400 hover:text-red-300 px-2">✕</button>
        </div>
      `;
      list.appendChild(entry);
    }

    // Add Beneficiary (Form 1041)
    function addBeneficiary() {
      const list = document.getElementById('beneficiaryList');
      const entry = document.createElement('div');
      entry.className = 'beneficiary-entry grid grid-cols-1 md:grid-cols-4 gap-3 p-3 bg-gray-700/50 rounded-lg';
      entry.innerHTML = `
        <input type="text" placeholder="Beneficiary Name" class="border border-gray-600 p-2 rounded-lg bg-gray-700 text-white" />
        <input type="text" placeholder="SSN/EIN" class="border border-gray-600 p-2 rounded-lg bg-gray-700 text-white" />
        <input type="number" step="0.01" placeholder="Distribution Amount" class="border border-gray-600 p-2 rounded-lg bg-gray-700 text-white" />
        <div class="flex gap-2">
          <input type="number" step="0.01" placeholder="Ownership %" class="flex-1 border border-gray-600 p-2 rounded-lg bg-gray-700 text-white" />
          <button type="button" onclick="this.closest('.beneficiary-entry').remove()" class="text-red-400 hover:text-red-300 px-2">✕</button>
        </div>
      `;
      list.appendChild(entry);
    }

    // Calculate Form 1120
    function calculate1120() {
      const form = document.getElementById('form1120Form');
      const getValue = (name) => parseFloat(form.querySelector(`[name="${name}"]`)?.value) || 0;
      
      const grossReceipts = getValue('grossReceipts');
      const returns = getValue('returns');
      const cogs = getValue('cogs');
      const dividends = getValue('dividends');
      const interest = getValue('interest');
      const rents = getValue('rents');
      const capitalGain = getValue('capitalGain');
      const otherIncome = getValue('otherIncome');
      
      const totalIncome = grossReceipts - returns - cogs + dividends + interest + rents + capitalGain + otherIncome;
      
      const officerComp = getValue('officerComp');
      const salaries = getValue('salaries');
      const repairs = getValue('repairs');
      const rentPaid = getValue('rentPaid');
      const taxes = getValue('taxes');
      const interestPaid = getValue('interestPaid');
      const charitable = getValue('charitable');
      const depreciation = getValue('depreciation');
      const otherDeductions = getValue('otherDeductions');
      
      const totalDeductions = officerComp + salaries + repairs + rentPaid + taxes + interestPaid + charitable + depreciation + otherDeductions;
      
      const taxableIncome = Math.max(0, totalIncome - totalDeductions);
      
      // Corporate tax rate (21% flat rate)
      const tax = taxableIncome * 0.21;
      
      document.getElementById('totalTax1120').value = tax.toFixed(2);
      showAlert(`Calculated Tax: $${tax.toFixed(2)}\nTaxable Income: $${taxableIncome.toFixed(2)}`, 'Form 1120 Calculation');
    }

    // Calculate Form 990
    function calculate990() {
      const form = document.getElementById('form990Form');
      const getValue = (name) => parseFloat(form.querySelector(`[name="${name}"]`)?.value) || 0;
      
      const contributions = getValue('contributions');
      const programRevenue = getValue('programRevenue');
      const membershipDues = getValue('membershipDues');
      const investmentIncome = getValue('investmentIncome');
      const fundraising = getValue('fundraising');
      const gaming = getValue('gaming');
      const salesInventory = getValue('salesInventory');
      const otherRevenue = getValue('otherRevenue');
      
      const totalRevenue = contributions + programRevenue + membershipDues + investmentIncome + fundraising + gaming + salesInventory + otherRevenue;
      
      const grantsPaid = getValue('grantsPaid');
      const benefits = getValue('benefits');
      const salaries990 = getValue('salaries990');
      const professionalFees = getValue('professionalFees');
      const officeExpenses = getValue('officeExpenses');
      const occupancy = getValue('occupancy');
      const travel = getValue('travel');
      const conferences = getValue('conferences');
      const otherExpenses990 = getValue('otherExpenses990');
      
      const totalExpenses = grantsPaid + benefits + salaries990 + professionalFees + officeExpenses + occupancy + travel + conferences + otherExpenses990;
      
      const netAssetsBegin = getValue('netAssetsBegin');
      const netAssetsEnd = netAssetsBegin + totalRevenue - totalExpenses;
      
      document.getElementById('totalRevenue990').textContent = `$${totalRevenue.toFixed(2)}`;
      document.getElementById('totalExpenses990').textContent = `$${totalExpenses.toFixed(2)}`;
      document.getElementById('netAssetsEnd990').value = netAssetsEnd.toFixed(2);
      
      showAlert(`Total Revenue: $${totalRevenue.toFixed(2)}\nTotal Expenses: $${totalExpenses.toFixed(2)}\nNet Assets (End): $${netAssetsEnd.toFixed(2)}`, 'Form 990 Calculation');
    }

    // Calculate Form 1041
    function calculate1041() {
      const form = document.getElementById('form1041Form');
      const getValue = (name) => parseFloat(form.querySelector(`[name="${name}"]`)?.value) || 0;
      
      const interestIncome = getValue('interestIncome1041');
      const ordinaryDividends = getValue('ordinaryDividends');
      const businessIncome = getValue('businessIncome');
      const capitalGain = getValue('capitalGain1041');
      const rentsRoyalties = getValue('rentsRoyalties');
      const farmIncome = getValue('farmIncome');
      const otherIncome = getValue('otherIncome1041');
      
      const totalIncome = interestIncome + ordinaryDividends + businessIncome + capitalGain + rentsRoyalties + farmIncome + otherIncome;
      
      const interestExpense = getValue('interestExpense');
      const taxes = getValue('taxes1041');
      const fiduciaryFees = getValue('fiduciaryFees');
      const charitable = getValue('charitable1041');
      const attorneyFees = getValue('attorneyFees');
      const otherDeductions = getValue('otherDeductions1041');
      
      const totalDeductions = interestExpense + taxes + fiduciaryFees + charitable + attorneyFees + otherDeductions;
      
      // Calculate distribution deduction from beneficiary entries
      let distributionDeduction = 0;
      document.querySelectorAll('.beneficiary-entry').forEach(entry => {
        const amount = parseFloat(entry.querySelectorAll('input')[2]?.value) || 0;
        distributionDeduction += amount;
      });
      
      // Get entity type for exemption
      const entityType = form.querySelector('[name="entityType"]').value;
      let exemption = 300; // Simple trust (IRS: trust required to distribute all income currently)
      if (entityType === 'complex' || entityType === 'qsst' || entityType === 'esbt') exemption = 100;
      if (entityType === 'estate') exemption = 600;
      
      const taxableIncome = Math.max(0, totalIncome - totalDeductions - distributionDeduction - exemption);
      
      // Trust/Estate tax brackets (2024)
      let tax = 0;
      if (taxableIncome <= 3100) {
        tax = taxableIncome * 0.10;
      } else if (taxableIncome <= 11150) {
        tax = 310 + (taxableIncome - 3100) * 0.24;
      } else if (taxableIncome <= 15200) {
        tax = 2242 + (taxableIncome - 11150) * 0.35;
      } else {
        tax = 3659.50 + (taxableIncome - 15200) * 0.37;
      }
      
      const estimatedPayments = getValue('estimatedPayments1041');
      const taxDue = tax - estimatedPayments;
      
      document.getElementById('totalIncome1041').textContent = `$${totalIncome.toFixed(2)}`;
      document.getElementById('distributionDeduction').textContent = `$${distributionDeduction.toFixed(2)}`;
      document.getElementById('taxableIncome1041').value = taxableIncome.toFixed(2);
      document.getElementById('totalTax1041').value = tax.toFixed(2);
      document.getElementById('taxDue1041').value = taxDue.toFixed(2);
      
      showAlert(`Total Income: $${totalIncome.toFixed(2)}\nTaxable Income: $${taxableIncome.toFixed(2)}\nTotal Tax: $${tax.toFixed(2)}\nTax Due/Refund: $${taxDue.toFixed(2)}`, 'Form 1041 Calculation');
    }

    // Calculate Form 1041-ES
    function calculate1041ES() {
      const expectedAGI = parseFloat(document.getElementById('expectedAGI').value) || 0;
      const expectedDeductions = parseFloat(document.getElementById('expectedDeductions').value) || 0;
      const incomeDistDeduction = parseFloat(document.getElementById('incomeDistDeduction').value) || 0;
      const exemption = parseFloat(document.getElementById('exemptionAmount').value) || 100;
      
      const taxableIncome = Math.max(0, expectedAGI - expectedDeductions - incomeDistDeduction - exemption);
      
      // Trust/Estate tax brackets (2024)
      let tax = 0;
      if (taxableIncome <= 3100) {
        tax = taxableIncome * 0.10;
      } else if (taxableIncome <= 11150) {
        tax = 310 + (taxableIncome - 3100) * 0.24;
      } else if (taxableIncome <= 15200) {
        tax = 2242 + (taxableIncome - 11150) * 0.35;
      } else {
        tax = 3659.50 + (taxableIncome - 15200) * 0.37;
      }
      
      const quarterlyPayment = tax / 4;
      
      document.getElementById('estTaxableIncome').value = taxableIncome.toFixed(2);
      document.getElementById('estimatedTax').value = tax.toFixed(2);
      document.getElementById('q1Payment').textContent = `$${quarterlyPayment.toFixed(2)}`;
      document.getElementById('q2Payment').textContent = `$${quarterlyPayment.toFixed(2)}`;
      document.getElementById('q3Payment').textContent = `$${quarterlyPayment.toFixed(2)}`;
      document.getElementById('q4Payment').textContent = `$${quarterlyPayment.toFixed(2)}`;
      document.getElementById('totalEstimatedTax').textContent = `$${tax.toFixed(2)}`;
      
      showAlert(`Estimated Taxable Income: $${taxableIncome.toFixed(2)}\nEstimated Annual Tax: $${tax.toFixed(2)}\nQuarterly Payment: $${quarterlyPayment.toFixed(2)}`, 'Form 1041-ES Calculation');
    }

    // Toggle Itemized Deduction Fields (Form 1040)
    function toggleItemizedFields() {
      const deductionType = document.getElementById('deductionType1040').value;
      const itemizedFields = document.getElementById('itemizedFields');
      if (deductionType === 'itemized') {
        itemizedFields.classList.remove('hidden');
      } else {
        itemizedFields.classList.add('hidden');
      }
    }

    // Calculate Form 1040 - Individual Income Tax Return
    function calculate1040() {
      const form = document.getElementById('form1040Form');
      const getValue = (name) => parseFloat(form.querySelector(`[name="${name}"]`)?.value) || 0;

      // Income
      const wages = getValue('wages1040');
      const householdWages = getValue('householdWages');
      const tipIncome = getValue('tipIncome');
      const taxableInterest = getValue('taxableInterest');
      const ordDividends = getValue('ordDividends1040');
      const taxableIRA = getValue('taxableIRA');
      const taxablePension = getValue('taxablePension');
      const taxableSS = getValue('taxableSS');
      const capitalGain = getValue('capitalGain1040');
      const sch1Income = getValue('sch1Income');

      const totalIncome = wages + householdWages + tipIncome + taxableInterest + ordDividends + 
                          taxableIRA + taxablePension + taxableSS + capitalGain + sch1Income;

      // Adjustments to Income
      const educatorExp = getValue('educatorExp');
      const hsaDeduction = getValue('hsaDeduction');
      const seTaxDeduction = getValue('seTaxDeduction');
      const seHealthIns = getValue('seHealthIns');
      const iraDeduction = getValue('iraDeduction');
      const studentLoanInt = getValue('studentLoanInt');

      const totalAdjustments = educatorExp + hsaDeduction + seTaxDeduction + seHealthIns + iraDeduction + studentLoanInt;
      const agi = totalIncome - totalAdjustments;

      // Deduction
      const deductionType = form.querySelector('[name="deductionType"]').value;
      let deduction = 0;
      if (deductionType === 'standard') {
        deduction = parseFloat(form.querySelector('[name="standardDeduction"]').value) || 14600;
      } else {
        // Itemized deductions
        const medicalExp = getValue('medicalExp');
        const saltDeduction = Math.min(getValue('saltDeduction'), 10000); // SALT cap
        const mortgageInt = getValue('mortgageInt');
        const charitableContrib = getValue('charitableContrib');
        deduction = medicalExp + saltDeduction + mortgageInt + charitableContrib;
      }

      const taxableIncome = Math.max(0, agi - deduction);

      // Tax calculation (2024 brackets for Single - simplified)
      const filingStatus = form.querySelector('[name="filingStatus"]').value;
      let tax = 0;
      
      if (filingStatus === 'mfj' || filingStatus === 'qss') {
        // Married Filing Jointly / QSS brackets (2024)
        if (taxableIncome <= 23200) tax = taxableIncome * 0.10;
        else if (taxableIncome <= 94300) tax = 2320 + (taxableIncome - 23200) * 0.12;
        else if (taxableIncome <= 201050) tax = 10852 + (taxableIncome - 94300) * 0.22;
        else if (taxableIncome <= 383900) tax = 34337 + (taxableIncome - 201050) * 0.24;
        else if (taxableIncome <= 487450) tax = 78221 + (taxableIncome - 383900) * 0.32;
        else if (taxableIncome <= 731200) tax = 111357 + (taxableIncome - 487450) * 0.35;
        else tax = 196669.50 + (taxableIncome - 731200) * 0.37;
      } else if (filingStatus === 'hoh') {
        // Head of Household brackets (2024)
        if (taxableIncome <= 16550) tax = taxableIncome * 0.10;
        else if (taxableIncome <= 63100) tax = 1655 + (taxableIncome - 16550) * 0.12;
        else if (taxableIncome <= 100500) tax = 7241 + (taxableIncome - 63100) * 0.22;
        else if (taxableIncome <= 191950) tax = 15469 + (taxableIncome - 100500) * 0.24;
        else if (taxableIncome <= 243700) tax = 37417 + (taxableIncome - 191950) * 0.32;
        else if (taxableIncome <= 609350) tax = 53977 + (taxableIncome - 243700) * 0.35;
        else tax = 181954.50 + (taxableIncome - 609350) * 0.37;
      } else {
        // Single / MFS brackets (2024)
        if (taxableIncome <= 11600) tax = taxableIncome * 0.10;
        else if (taxableIncome <= 47150) tax = 1160 + (taxableIncome - 11600) * 0.12;
        else if (taxableIncome <= 100525) tax = 5426 + (taxableIncome - 47150) * 0.22;
        else if (taxableIncome <= 191950) tax = 17168.50 + (taxableIncome - 100525) * 0.24;
        else if (taxableIncome <= 243725) tax = 39110.50 + (taxableIncome - 191950) * 0.32;
        else if (taxableIncome <= 609350) tax = 55678.50 + (taxableIncome - 243725) * 0.35;
        else tax = 183647.25 + (taxableIncome - 609350) * 0.37;
      }

      // Credits
      const childTaxCredit = getValue('childTaxCredit');
      const otherCredits = getValue('otherCredits1040');

      // Self-employment tax
      const seTax = getValue('seTax');

      // Total tax
      const totalTax = Math.max(0, tax - childTaxCredit - otherCredits) + seTax;

      // Payments
      const fedWithheld = getValue('fedWithheld');
      const estPayments = getValue('estPayments1040');
      const eic = getValue('eic');
      const totalPayments = fedWithheld + estPayments + eic;

      // Refund or Amount Owed
      const refundOwed = totalPayments - totalTax;

      // Update display
      document.getElementById('totalIncome1040').textContent = `$${totalIncome.toFixed(2)}`;
      document.getElementById('agi1040').textContent = `$${agi.toFixed(2)}`;
      document.getElementById('taxableIncome1040').value = taxableIncome.toFixed(2);
      document.getElementById('tax1040').value = tax.toFixed(2);
      document.getElementById('totalTax1040').value = totalTax.toFixed(2);
      document.getElementById('refundOwed1040').value = refundOwed.toFixed(2);

      const resultMsg = refundOwed >= 0 
        ? `Refund: $${refundOwed.toFixed(2)}`
        : `Amount Owed: $${Math.abs(refundOwed).toFixed(2)}`;

      showAlert(`AGI: $${agi.toFixed(2)}\nTaxable Income: $${taxableIncome.toFixed(2)}\nTotal Tax: $${totalTax.toFixed(2)}\n${resultMsg}`, 'Form 1040 Calculation');
    }

    // Calculate Form 1040-ES - Estimated Tax for Individuals
    function calculate1040ES() {
      const expectedAGI = parseFloat(document.getElementById('expectedAGI1040ES').value) || 0;
      const expectedDeduction = parseFloat(document.getElementById('expectedDeduction1040ES').value) || 14600;
      const seTax = parseFloat(document.getElementById('seTax1040ES').value) || 0;
      const expectedWithholding = parseFloat(document.getElementById('expectedWithholding1040ES').value) || 0;

      const taxableIncome = Math.max(0, expectedAGI - expectedDeduction);

      // Get filing status for tax calculation
      const filingStatus = document.getElementById('filingStatus1040ES').value;
      let tax = 0;

      if (filingStatus === 'mfj') {
        // MFJ brackets (2024)
        if (taxableIncome <= 23200) tax = taxableIncome * 0.10;
        else if (taxableIncome <= 94300) tax = 2320 + (taxableIncome - 23200) * 0.12;
        else if (taxableIncome <= 201050) tax = 10852 + (taxableIncome - 94300) * 0.22;
        else if (taxableIncome <= 383900) tax = 34337 + (taxableIncome - 201050) * 0.24;
        else if (taxableIncome <= 487450) tax = 78221 + (taxableIncome - 383900) * 0.32;
        else if (taxableIncome <= 731200) tax = 111357 + (taxableIncome - 487450) * 0.35;
        else tax = 196669.50 + (taxableIncome - 731200) * 0.37;
      } else if (filingStatus === 'hoh') {
        // HOH brackets (2024)
        if (taxableIncome <= 16550) tax = taxableIncome * 0.10;
        else if (taxableIncome <= 63100) tax = 1655 + (taxableIncome - 16550) * 0.12;
        else if (taxableIncome <= 100500) tax = 7241 + (taxableIncome - 63100) * 0.22;
        else if (taxableIncome <= 191950) tax = 15469 + (taxableIncome - 100500) * 0.24;
        else if (taxableIncome <= 243700) tax = 37417 + (taxableIncome - 191950) * 0.32;
        else if (taxableIncome <= 609350) tax = 53977 + (taxableIncome - 243700) * 0.35;
        else tax = 181954.50 + (taxableIncome - 609350) * 0.37;
      } else {
        // Single/MFS brackets (2024)
        if (taxableIncome <= 11600) tax = taxableIncome * 0.10;
        else if (taxableIncome <= 47150) tax = 1160 + (taxableIncome - 11600) * 0.12;
        else if (taxableIncome <= 100525) tax = 5426 + (taxableIncome - 47150) * 0.22;
        else if (taxableIncome <= 191950) tax = 17168.50 + (taxableIncome - 100525) * 0.24;
        else if (taxableIncome <= 243725) tax = 39110.50 + (taxableIncome - 191950) * 0.32;
        else if (taxableIncome <= 609350) tax = 55678.50 + (taxableIncome - 243725) * 0.35;
        else tax = 183647.25 + (taxableIncome - 609350) * 0.37;
      }

      const totalExpectedTax = tax + seTax;
      const requiredPayment = Math.max(0, totalExpectedTax - expectedWithholding);
      const quarterlyPayment = requiredPayment / 4;

      // Update display
      document.getElementById('expectedTaxableIncome1040ES').value = taxableIncome.toFixed(2);
      document.getElementById('expectedTax1040ES').value = tax.toFixed(2);
      document.getElementById('totalExpectedTax1040ES').value = totalExpectedTax.toFixed(2);
      document.getElementById('requiredPayment1040ES').value = requiredPayment.toFixed(2);

      document.getElementById('q1Payment1040ES').textContent = `$${quarterlyPayment.toFixed(2)}`;
      document.getElementById('q2Payment1040ES').textContent = `$${quarterlyPayment.toFixed(2)}`;
      document.getElementById('q3Payment1040ES').textContent = `$${quarterlyPayment.toFixed(2)}`;
      document.getElementById('q4Payment1040ES').textContent = `$${quarterlyPayment.toFixed(2)}`;
      document.getElementById('totalEstimatedTax1040ES').textContent = `$${requiredPayment.toFixed(2)}`;

      showAlert(`Expected Taxable Income: $${taxableIncome.toFixed(2)}\nExpected Tax: $${tax.toFixed(2)}\nSE Tax: $${seTax.toFixed(2)}\nTotal Tax: $${totalExpectedTax.toFixed(2)}\nRequired Payment: $${requiredPayment.toFixed(2)}\nQuarterly: $${quarterlyPayment.toFixed(2)}`, 'Form 1040-ES Calculation');
    }

    // Toggle Home Office Fields (Schedule C)
    function toggleHomeOfficeFields() {
      const method = document.getElementById('homeOfficeMethod').value;
      document.getElementById('homeOfficeSqFtField').classList.toggle('hidden', method !== 'simplified');
      document.getElementById('homeOfficeRegularField').classList.toggle('hidden', method !== 'regular');
    }

    // Calculate Schedule C - Profit or Loss From Business
    function calculateSchC() {
      const form = document.getElementById('formSchCForm');
      const getValue = (name) => parseFloat(form.querySelector(`[name="${name}"]`)?.value) || 0;

      // Part I: Income
      const grossReceipts = getValue('grossReceiptsSchC');
      const returns = getValue('returnsSchC');
      const cogs = getValue('cogsSchC');
      const otherIncome = getValue('otherIncomeSchC');

      const grossIncome = grossReceipts - returns - cogs + otherIncome;

      // Part II: Expenses
      const advertising = getValue('advertisingSchC');
      const carExpense = getValue('carExpenseSchC');
      const commissions = getValue('commissionsSchC');
      const contractLabor = getValue('contractLaborSchC');
      const depreciation = getValue('depreciationSchC');
      const benefits = getValue('benefitsSchC');
      const insurance = getValue('insuranceSchC');
      const mortgageInt = getValue('mortgageIntSchC');
      const otherInt = getValue('otherIntSchC');
      const legal = getValue('legalSchC');
      const officeExp = getValue('officeExpSchC');
      const pension = getValue('pensionSchC');
      const rentVehicle = getValue('rentVehicleSchC');
      const rentProperty = getValue('rentPropertySchC');
      const repairs = getValue('repairsSchC');
      const supplies = getValue('suppliesSchC');
      const taxes = getValue('taxesSchC');
      const travel = getValue('travelSchC');
      const meals = getValue('mealsSchC') * 0.5; // 50% deductible
      const utilities = getValue('utilitiesSchC');
      const wages = getValue('wagesSchC');
      const otherExp = getValue('otherExpSchC');

      const totalExpenses = advertising + carExpense + commissions + contractLabor + depreciation +
                           benefits + insurance + mortgageInt + otherInt + legal + officeExp +
                           pension + rentVehicle + rentProperty + repairs + supplies + taxes +
                           travel + meals + utilities + wages + otherExp;

      // Home Office Deduction
      const homeOfficeMethod = document.getElementById('homeOfficeMethod').value;
      let homeOfficeDeduction = 0;

      if (homeOfficeMethod === 'simplified') {
        const sqFt = Math.min(parseFloat(document.getElementById('homeOfficeSqFt').value) || 0, 300);
        homeOfficeDeduction = sqFt * 5; // $5 per sq ft, max 300 sq ft
      } else if (homeOfficeMethod === 'regular') {
        homeOfficeDeduction = parseFloat(document.getElementById('homeOfficeAmount').value) || 0;
      }

      // Net Profit or Loss
      const netProfit = grossIncome - totalExpenses - homeOfficeDeduction;

      // Update display
      document.getElementById('grossIncomeSchC').textContent = `$${grossIncome.toFixed(2)}`;
      document.getElementById('totalExpensesSchC').textContent = `$${totalExpenses.toFixed(2)}`;
      document.getElementById('homeOfficeDeductionSchC').value = homeOfficeDeduction.toFixed(2);
      document.getElementById('netProfitSchC').value = netProfit.toFixed(2);

      // Self-Employment Tax calculation (for display purposes)
      const seTaxableIncome = netProfit * 0.9235; // 92.35% of net earnings
      const seTax = seTaxableIncome > 0 ? seTaxableIncome * 0.153 : 0; // 15.3% SE tax rate

      const profitLossText = netProfit >= 0 ? 'Net Profit' : 'Net Loss';
      showAlert(`Gross Income: $${grossIncome.toFixed(2)}\nTotal Expenses: $${totalExpenses.toFixed(2)}\nHome Office: $${homeOfficeDeduction.toFixed(2)}\n${profitLossText}: $${Math.abs(netProfit).toFixed(2)}\n\nEstimated SE Tax: $${seTax.toFixed(2)}`, 'Schedule C Calculation');
    }
    // Save Filing — kept in the vault under Tax Filings/Saved Filings
    async function saveFiling(formType) {
      const formIdMap = {
        '1041-ES': 'form1041ESForm',
        '1040-ES': 'form1040ESForm',
        'SchC': 'formSchCForm'
      };
      const formId = formIdMap[formType] || `form${formType}Form`;
      const form = document.getElementById(formId);
      const formData = new FormData(form);
      const fields = [...formData.entries()].map(([field, value]) => ({ field, label: fieldLabels[field] || field, value: String(value) }));
      const rows = [];
      if (formType === '1120') form.querySelectorAll('.subsidiary-entry').forEach(e => { const v = [...e.querySelectorAll('input')].map(i => i.value); if (v.some(Boolean)) rows.push({ list: 'subsidiary', name: v[0], tin: v[1], amount: v[2], percent: v[3] }); });
      if (formType === '1041') form.querySelectorAll('.beneficiary-entry').forEach(e => { const v = [...e.querySelectorAll('input')].map(i => i.value); if (v.some(Boolean)) rows.push({ list: 'beneficiary', name: v[0], tin: v[1], amount: v[2], percent: v[3] }); });
      try {
        await post('/api/gaap-filings', { filing_type: formType, id: Date.now(), saved_at: new Date().toISOString(), entity: (typeof taxState !== 'undefined' && taxState.entity) || 'main', fields, rows });
      } catch (e) { toast(e.message, true); return; }
      await updateFilingsList();
      showAlert(`Form ${formType} saved successfully!`, 'Filing Saved');
    }

    // Saved filings from the vault, as her page keeps them: { formType: [ { field: value, ..., id, savedAt } ] }
    async function loadSavedFilings() {
      const list = await get('/api/gaap-filings');
      Object.keys(appData.filings).forEach(k => { appData.filings[k] = []; });
      for (const r of list) {
        const filing = Object.fromEntries((r.fields || []).map(f => [f.field, f.value]));
        filing.id = Number(r.id) || r.id; filing.savedAt = r.saved_at; filing.filingType = r.filing_type; filing.rows = r.rows || [];
        (appData.filings[r.filing_type] ||= []).push(filing);
      }
    }

    // Field label mappings for human-readable exports
    const fieldLabels = {
      // Form 1040 fields
      firstName1040: 'First Name', lastName1040: 'Last Name', ssn1040: 'Social Security Number',
      filingStatus: 'Filing Status', address1040: 'Address', city1040: 'City', 
      state1040: 'State', zip1040: 'ZIP Code', taxYear1040: 'Tax Year',
      wages1040: 'W-2 Wages', householdWages: 'Household Employee Wages', tipIncome: 'Tip Income',
      taxExemptInterest: 'Tax-Exempt Interest', taxableInterest: 'Taxable Interest',
      qualDividends1040: 'Qualified Dividends', ordDividends1040: 'Ordinary Dividends',
      iraDistributions: 'IRA Distributions', taxableIRA: 'Taxable IRA Amount',
      pensions: 'Pensions/Annuities', taxablePension: 'Taxable Pension Amount',
      ssBenefits: 'Social Security Benefits', taxableSS: 'Taxable SS Amount',
      capitalGain1040: 'Capital Gain/Loss', sch1Income: 'Schedule 1 Additional Income',
      educatorExp: 'Educator Expenses', hsaDeduction: 'HSA Deduction',
      seTaxDeduction: 'Self-Employment Tax Deduction', seHealthIns: 'Self-Employed Health Insurance',
      iraDeduction: 'IRA Deduction', studentLoanInt: 'Student Loan Interest',
      deductionType: 'Deduction Type', standardDeduction: 'Standard Deduction Amount',
      medicalExp: 'Medical Expenses', saltDeduction: 'SALT Deduction',
      mortgageInt: 'Mortgage Interest', charitableContrib: 'Charitable Contributions',
      taxableIncome1040: 'Taxable Income', tax1040: 'Tax (Line 16)',
      childTaxCredit: 'Child Tax Credit', otherCredits1040: 'Other Credits',
      seTax: 'Self-Employment Tax', totalTax1040: 'Total Tax',
      fedWithheld: 'Federal Tax Withheld', estPayments1040: 'Estimated Tax Payments',
      eic: 'Earned Income Credit', refundOwed1040: 'Refund/Amount Owed',
      // Form 1120 fields
      corpName: 'Corporation Name', ein: 'EIN', address: 'Address', city: 'City',
      state: 'State', zip: 'ZIP Code', taxYearBegin: 'Tax Year Beginning', taxYearEnd: 'Tax Year Ending',
      grossReceipts: 'Gross Receipts/Sales', returns: 'Returns & Allowances', cogs: 'Cost of Goods Sold',
      dividends: 'Dividends', interest: 'Interest', rents: 'Gross Rents',
      capitalGain: 'Capital Gain', otherIncome: 'Other Income',
      officerComp: 'Officer Compensation', salaries: 'Salaries & Wages', repairs: 'Repairs & Maintenance',
      rentPaid: 'Rent Expense', taxes: 'Taxes & Licenses', interestPaid: 'Interest Paid',
      charitable: 'Charitable Contributions', depreciation: 'Depreciation', otherDeductions: 'Other Deductions',
      totalTax: 'Total Tax', estimatedPayments: 'Estimated Tax Payments',
      // Form 990 fields
      orgName: 'Organization Name', exemptStatus: 'Tax-Exempt Status', formType: 'Form Type',
      taxYear: 'Tax Year', website: 'Website',
      contributions: 'Contributions & Grants', programRevenue: 'Program Service Revenue',
      membershipDues: 'Membership Dues', investmentIncome: 'Investment Income',
      fundraising: 'Fundraising Events', gaming: 'Gaming Revenue', salesInventory: 'Sales of Inventory',
      otherRevenue: 'Other Revenue', grantsPaid: 'Grants Paid', benefits: 'Benefits to Members',
      salaries990: 'Salaries & Compensation', professionalFees: 'Professional Fees',
      officeExpenses: 'Office Expenses', occupancy: 'Occupancy', travel: 'Travel',
      conferences: 'Conferences & Meetings', otherExpenses990: 'Other Expenses',
      netAssetsBegin: 'Beginning Net Assets', netAssetsEnd: 'Ending Net Assets',
      // Form 1041 fields
      trustName: 'Trust/Estate Name', fiduciaryName: 'Fiduciary Name', fiduciaryTitle: 'Fiduciary Title',
      entityType: 'Entity Type', dateCreated: 'Date Entity Created', numBeneficiaries: 'Number of Beneficiaries',
      interestIncome1041: 'Interest Income', ordinaryDividends: 'Ordinary Dividends',
      qualifiedDividends: 'Qualified Dividends', businessIncome: 'Business Income/Loss',
      capitalGain1041: 'Capital Gain/Loss', rentsRoyalties: 'Rents, Royalties',
      farmIncome: 'Farm Income/Loss', otherIncome1041: 'Other Income',
      interestExpense: 'Interest Expense', taxes1041: 'Taxes', fiduciaryFees: 'Fiduciary Fees',
      charitable1041: 'Charitable Deduction', attorneyFees: 'Attorney/Accountant Fees',
      otherDeductions1041: 'Other Deductions', taxableIncome1041: 'Taxable Income',
      totalTax1041: 'Total Tax', estimatedPayments1041: 'Estimated Tax Payments', taxDue1041: 'Tax Due/Refund',
      // Form 1041-ES fields
      trustNameES: 'Trust/Estate Name', einES: 'EIN', fiduciaryNameES: 'Fiduciary Name',
      taxYearES: 'Tax Year', addressES: 'Address', expectedAGI: 'Expected AGI',
      expectedDeductions: 'Expected Deductions', incomeDistDeduction: 'Income Distribution Deduction',
      exemptionAmount: 'Exemption Amount', estTaxableIncome: 'Estimated Taxable Income',
      estimatedTax: 'Estimated Tax', q1Paid: 'Q1 Paid', q2Paid: 'Q2 Paid', q3Paid: 'Q3 Paid', q4Paid: 'Q4 Paid',
      // Form 1040-ES fields
      name1040ES: 'Taxpayer Name', ssn1040ES: 'SSN', filingStatus1040ES: 'Filing Status',
      taxYear1040ES: 'Tax Year', address1040ES: 'Address', expectedAGI1040ES: 'Expected AGI',
      expectedDeduction1040ES: 'Expected Deduction', expectedTaxableIncome: 'Expected Taxable Income',
      expectedTax1040ES: 'Expected Tax', seTax1040ES: 'Self-Employment Tax',
      totalExpectedTax1040ES: 'Total Expected Tax', expectedWithholding1040ES: 'Expected Withholding',
      requiredPayment1040ES: 'Required Annual Payment',
      q1Paid1040ES: 'Q1 Paid', q2Paid1040ES: 'Q2 Paid', q3Paid1040ES: 'Q3 Paid', q4Paid1040ES: 'Q4 Paid',
      // Schedule C fields
      proprietorName: 'Proprietor Name', ssnSchC: 'SSN', businessName: 'Business Name',
      businessAddress: 'Business Address', businessCode: 'Business Code',
      accountingMethod: 'Accounting Method', taxYearSchC: 'Tax Year',
      grossReceiptsSchC: 'Gross Receipts', returnsSchC: 'Returns & Allowances', cogsSchC: 'Cost of Goods Sold',
      otherIncomeSchC: 'Other Income', advertisingSchC: 'Advertising', carExpenseSchC: 'Car/Truck Expense',
      commissionsSchC: 'Commissions', contractLaborSchC: 'Contract Labor', depreciationSchC: 'Depreciation',
      benefitsSchC: 'Employee Benefits', insuranceSchC: 'Insurance', mortgageIntSchC: 'Mortgage Interest',
      otherIntSchC: 'Other Interest', legalSchC: 'Legal & Professional', officeExpSchC: 'Office Expense',
      pensionSchC: 'Pension Plans', rentVehicleSchC: 'Rent (Vehicle)', rentPropertySchC: 'Rent (Property)',
      repairsSchC: 'Repairs', suppliesSchC: 'Supplies', taxesSchC: 'Taxes & Licenses',
      travelSchC: 'Travel', mealsSchC: 'Meals', utilitiesSchC: 'Utilities', wagesSchC: 'Wages',
      otherExpSchC: 'Other Expenses', homeOfficeMethod: 'Home Office Method',
      homeOfficeSqFt: 'Home Office Sq Ft', homeOfficeAmount: 'Home Office Amount',
      homeOfficeDeductionSchC: 'Home Office Deduction', netProfitSchC: 'Net Profit/Loss'
    };

    // Export Filing — generates a TXT report with all fields
    function exportFiling(formType) {
      const formIdMap = {
        '1041-ES': 'form1041ESForm',
        '1040-ES': 'form1040ESForm',
        'SchC': 'formSchCForm'
      };
      const formId = formIdMap[formType] || `form${formType}Form`;
      const form = document.getElementById(formId);
      const formData = new FormData(form);
      const data = Object.fromEntries(formData.entries());

      // Single export — TXT report with all field labels
      exportFilingTXT(formType, data);
    }

    // Export as human-readable TXT
    function exportFilingTXT(formType, data) {
      let content = `Form ${formType} - Tax Filing Report\n`;
      content += `Generated: ${new Date().toLocaleString()}\n`;
      content += '='.repeat(60) + '\n\n';
      
      // Export ALL fields with human-readable labels
      for (const [key, value] of Object.entries(data)) {
        const label = fieldLabels[key] || key;
        const displayValue = value === '' ? '(not entered)' : value;
        content += `${label}: ${displayValue}\n`;
      }
      
      content += '\n' + '='.repeat(60) + '\n';
      content += 'THIS DOCUMENT IS A LEGAL RECORD UNDER UNIVERSAL LAW\n';
      
      const blob = new Blob([content], { type: 'text/plain' });
      saveAs(blob, `Form_${formType}_${Date.now()}.txt`);
    }

    // Export as CSV (Excel-compatible)
    function exportFilingCSV(formType, data) {
      // CSV header row
      let csv = 'Field,Label,Value\n';
      
      // Add BOM for Excel UTF-8 compatibility
      const BOM = '\uFEFF';
      
      // Export ALL fields 
      for (const [key, value] of Object.entries(data)) {
        const label = fieldLabels[key] || key;
        const escapedValue = String(value).replace(/"/g, '""');
        csv += `"${key}","${label}","${escapedValue}"\n`;
      }
      
      const blob = new Blob([BOM + csv], { type: 'text/csv;charset=utf-8' });
      saveAs(blob, `Form_${formType}_${Date.now()}.csv`);
    }


    // Update Filings List
    async function updateFilingsList() {
      const container = document.getElementById('filingsListContainer');
      if (!container) return;
      try { await loadSavedFilings(); } catch (e) { toast(e.message, true); }
      let html = '';
      let totalFilings = 0;
      
      for (const [formType, filings] of Object.entries(appData.filings)) {
        filings.forEach(filing => {
          totalFilings++;
          const colorClass = {
            '1120': 'blue',
            '990': 'purple',
            '1041': 'amber',
            '1041-ES': 'cyan',
            '1040': 'green',
            '1040-ES': 'teal',
            'SchC': 'orange'
          }[formType] || 'gray';
          
          // Get display name from various form fields
          const displayName = filing.corpName || filing.orgName || filing.trustName || filing.trustNameES || 
                             (filing.firstName1040 && filing.lastName1040 ? `${filing.firstName1040} ${filing.lastName1040}` : '') ||
                             filing.name1040ES || filing.proprietorName || 'Unnamed';
          
          html += `
            <div class="flex items-center justify-between p-4 bg-gray-700/50 rounded-lg">
              <div class="flex items-center gap-4">
                <span class="status-badge bg-${colorClass}-500/20 text-${colorClass}-400">Form ${formType}</span>
                <div>
                  <div class="font-semibold">${esc(displayName)}</div>
                  <div class="text-sm text-gray-400">${new Date(filing.savedAt).toLocaleDateString()}</div>
                </div>
              </div>
              <div class="flex gap-2">
                <button onclick="loadFiling('${formType}', ${filing.id})" class="text-blue-400 hover:text-blue-300 p-2">📝</button>
                <button onclick="deleteFiling('${formType}', ${filing.id})" class="text-red-400 hover:text-red-300 p-2">🗑️</button>
              </div>
            </div>
          `;
        });
      }
      
      if (totalFilings === 0) {
        html = '<p class="text-gray-400 text-center py-4">No saved filings yet</p>';
      }
      
      container.innerHTML = html;
    }

    // Load Filing
    function loadFiling(formType, id) {
      const filing = appData.filings[formType].find(f => f.id === id);
      if (!filing) return;
      
      selectFilingType(formType);
      
      const formIdMap = {
        '1041-ES': 'form1041ESForm',
        '1040-ES': 'form1040ESForm',
        'SchC': 'formSchCForm'
      };
      const formId = formIdMap[formType] || `form${formType}Form`;
      const form = document.getElementById(formId);
      
      for (const [key, value] of Object.entries(filing)) {
        const input = form.querySelector(`[name="${key}"]`);
        if (input) {
          input.value = value;
        }
      }
      // Subsidiaries (1120) and beneficiaries (1041) saved with the filing.
      const lists = { '1120': ['subsidiaryList', '.subsidiary-entry', addSubsidiary, 'subsidiary'], '1041': ['beneficiaryList', '.beneficiary-entry', addBeneficiary, 'beneficiary'] }[formType];
      if (lists) {
        const [listId, sel, add, kind] = lists;
        const rows = (filing.rows || []).filter(r => r.list === kind);
        const entries = () => [...document.getElementById(listId).querySelectorAll(sel)];
        entries().slice(1).forEach(e => e.remove());
        while (entries().length < rows.length) add();
        entries().forEach((e, i) => { const r = rows[i] || {}; const ins = e.querySelectorAll('input'); [r.name, r.tin, r.amount, r.percent].forEach((v, j) => { if (ins[j]) ins[j].value = v || ''; }); });
      }
      if (formType === '1040') toggleItemizedFields();
      if (formType === 'SchC') toggleHomeOfficeFields();
      
      showAlert(`Form ${formType} loaded successfully!`, 'Filing Loaded');
    }

    // Delete Filing
    function deleteFiling(formType, id) {
      showConfirm(`Are you sure you want to delete this Form ${formType} filing?`, async () => {
        try { await api('DELETE', `/api/gaap-filings/${encodeURIComponent(id)}`); } catch (e) { toast(e.message, true); return; }
        await updateFilingsList();
      });
    }

    // ---------- DRMA™: Fill from the books ----------
    // Copies the ledger's figures for the tax year and entity chosen above into the matching fields.
    // Each field takes the IRS worksheet line(s) it corresponds to, so the form's totals match the
    // worksheet. Forms for a person (1040, 1040-ES, 1041-ES) have no ledger figures to fill.
    const GAAP_BOOKS = {
      '1120': { worksheet: '1120', name: 'corpName', ein: 'ein', address: 'address', city: 'city', state: 'state', zip: 'zip',
        lines: { grossReceipts: ['1a'], returns: ['1b'], cogs: ['2'], dividends: ['4'], interest: ['5'], rents: ['6'], capitalGain: ['8'], otherIncome: ['7', '9', '10'],
          officerComp: ['12'], salaries: ['13'], repairs: ['14'], rentPaid: ['16'], taxes: ['17'], interestPaid: ['18'], charitable: ['19'], depreciation: ['20'] },
        rest: { otherDeductions: '27' } },
      '990': { worksheet: '990', name: 'orgName', ein: 'ein', address: 'address', city: 'city', state: 'state', zip: 'zip', website: 'website', year: 'taxYear',
        lines: { contributions: ['I-8'], programRevenue: ['I-9'], investmentIncome: ['I-10'], otherRevenue: ['I-11'],
          grantsPaid: ['I-13'], benefits: ['I-14'], salaries990: ['I-15'], professionalFees: ['I-16a'], otherExpenses990: ['I-17'] },
        begin: { netAssetsBegin: 'I-22' } },
      '1041': { worksheet: '1041', name: 'trustName', ein: 'ein', address: 'address', city: 'city', state: 'state', zip: 'zip', year: 'taxYear',
        lines: { interestIncome1041: ['1'], ordinaryDividends: ['2a'], businessIncome: ['3'], capitalGain1041: ['4'], rentsRoyalties: ['5'], farmIncome: ['6'], otherIncome1041: ['7', '8'],
          interestExpense: ['10'], taxes1041: ['11'], fiduciaryFees: ['12'], charitable1041: ['13'], attorneyFees: ['14'], otherDeductions1041: ['15a', '15b'] } },
      'SchC': { worksheet: 'Schedule C', name: 'businessNameSchC', ein: 'einSchC', year: 'taxYearSchC',
        lines: { grossReceiptsSchC: ['1'], returnsSchC: ['2'], cogsSchC: ['4'], otherIncomeSchC: ['6'], advertisingSchC: ['8'], carExpenseSchC: ['9'], commissionsSchC: ['10'], contractLaborSchC: ['11'],
          depreciationSchC: ['13'], benefitsSchC: ['14'], insuranceSchC: ['15'], mortgageIntSchC: ['16a'], otherIntSchC: ['16b'], legalSchC: ['17'], officeExpSchC: ['18'], pensionSchC: ['19'],
          rentVehicleSchC: ['20a'], rentPropertySchC: ['20b'], repairsSchC: ['21'], suppliesSchC: ['22'], taxesSchC: ['23'], travelSchC: ['24a'], mealsSchC: ['24b'], utilitiesSchC: ['25'],
          wagesSchC: ['26'], otherExpSchC: ['12', '27a', '27b'] } },
    };
    function gaapSelected() { const c = document.querySelector('#filingsSection .filing-card.selected'); return c ? c.dataset.filing : ''; }
    async function gaapFillFromBooks() {
      const type = gaapSelected();
      if (!type) { toast('Choose a form first.', true); return; }
      const map = GAAP_BOOKS[type];
      if (!map) { toast(`Form ${type} is for a person, so the books have no figures for it.`, true); return; }
      const year = taxState.year, entity = taxState.entity || 'main';
      let b;
      try { b = await get(`/api/gaap-filings/books?form=${encodeURIComponent(map.worksheet)}&year=${encodeURIComponent(year)}&entity=${encodeURIComponent(entity)}`); } catch (e) { toast(e.message, true); return; }
      const form = document.getElementById({ '1041-ES': 'form1041ESForm', '1040-ES': 'form1040ESForm', 'SchC': 'formSchCForm' }[type] || `form${type}Form`);
      const set = (name, v) => { const i = name && form.querySelector(`[name="${name}"]`); if (i) i.value = v; };
      const amt = v => (Math.round(v * 100) / 100 === 0 ? '' : (Math.round(v * 100) / 100).toFixed(2));
      ['name', 'ein', 'address', 'city', 'state', 'zip', 'website'].forEach(k => { const v = k === 'name' ? b.name : b[k]; if (map[k] && v && !form.querySelector(`[name="${map[k]}"]`).value) set(map[k], v); });
      if (map.year) set(map.year, b.year);
      if (type === '1120') { set('taxYearBegin', `${b.year}-01-01`); set('taxYearEnd', `${b.year}-12-31`); }
      let used = 0;
      for (const [name, ids] of Object.entries(map.lines)) { const v = ids.reduce((s, id) => s + (b.lines[id] || 0), 0); used += v; set(name, amt(v)); }
      for (const [name, id] of Object.entries(map.rest || {})) {
        const fromLines = Object.entries(map.lines).filter(([n]) => !/^(grossReceipts|returns|cogs|dividends|interest|rents|capitalGain|otherIncome)$/.test(n)).reduce((s, [, ids]) => s + ids.reduce((t, i) => t + (b.lines[i] || 0), 0), 0);
        set(name, amt((b.lines[id] || 0) - fromLines));
      }
      for (const [name, id] of Object.entries(map.begin || {})) set(name, amt(b.begin[id] || 0));
      gaapQuiet = true;
      try { ({ '1120': calculate1120, '990': calculate990, '1041': calculate1041, 'SchC': calculateSchC })[type](); } finally { gaapQuiet = false; }
      toast(`Filled Form ${type} from the books for ${year}. Check each figure, then Calculate.`);
    }
