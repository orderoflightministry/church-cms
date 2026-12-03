// Tax refund calculator copied from redressright.me/TRCF.html (Complete Tax Refund Calculator & Form Guide).
// The text, fields, calculations and form guidance are hers, unchanged. The only changes:
//  - Her page ends this script with "selectRoute(1); selectFIRoute(1); });". The stray "});" stops the whole
//    script from loading in a browser (a syntax error), so on her page only the smaller second script runs and the
//    Interest, 1099/1065 and Financial Instruments calculators do nothing. Here the two calls run in trcfInit()
//    each time the page is shown, and the "});" is left out, so every calculator works.
//  - Drawn in DRMA's look (trcf.css) instead of her site's colours and fonts; her layout is kept.
//  - Her tab switching looks for .tab and .tab-content inside her page only (#trcf), not the whole DRMA window.
//  - Her site's navigation header and the E2ZERO script are not included; they are her website's, not the calculator's.
//  - "Fill from the books" (DRMA only) copies ledger figures into her fields.

        let selectedRoute = 1;
        let selectedFIRoute = 1;

        function switchTab(tabName) {
            console.log('Switching to tab:', tabName);
            
            // Hide all tab contents
            const tabContents = document.querySelectorAll('#trcf .tab-content');
            tabContents.forEach(content => content.classList.remove('active'));
            
            // Remove active class from all tabs
            const tabs = document.querySelectorAll('#trcf .tab');
            tabs.forEach(tab => tab.classList.remove('active'));
            
            // Show selected tab content
            const targetTab = document.getElementById(tabName);
            if (targetTab) {
                targetTab.classList.add('active');
                console.log('Tab content shown:', tabName);
            } else {
                console.error('Tab not found:', tabName);
            }
            
            // Find and activate the corresponding tab button
            tabs.forEach(tab => {
                const tabText = tab.textContent.toLowerCase();
                if ((tabName === 'calculator' && tabText.includes('bad debt')) ||
                    (tabName === 'financial' && tabText.includes('financial')) ||
                    (tabName === 'interest-refunds' && tabText.includes('interest')) ||
                    (tabName === 'forms' && tabText.includes('form')) ||
                    (tabName === 'rates' && tabText.includes('rates')) ||
                    (tabName === 'documentation' && tabText.includes('legal'))) {
                    tab.classList.add('active');
                    console.log('Tab button activated:', tab.textContent);
                }
            });
        }

        function selectRoute(routeNumber) {
            selectedRoute = routeNumber;
            
            // Update visual selection
            document.getElementById('route1').classList.toggle('selected', routeNumber === 1);
            document.getElementById('route2').classList.toggle('selected', routeNumber === 2);
            
            // Show/hide Route 2 specific fields
            document.getElementById('route2Fields').style.display = routeNumber === 2 ? 'block' : 'none';
            
            updateCalculations();
        }

        function selectFIRoute(routeNumber) {
            selectedFIRoute = routeNumber;
            
            // Update visual selection
            document.getElementById('fi-route1').classList.toggle('selected', routeNumber === 1);
            document.getElementById('fi-route2').classList.toggle('selected', routeNumber === 2);
            document.getElementById('fi-route3').classList.toggle('selected', routeNumber === 3);
            document.getElementById('fi-route4').classList.toggle('selected', routeNumber === 4);
            
            // Show/hide method-specific fields
            document.getElementById('method1Fields').style.display = routeNumber === 1 ? 'block' : 'none';
            document.getElementById('method2Fields').style.display = routeNumber === 2 ? 'block' : 'none';
            document.getElementById('method3Fields').style.display = routeNumber === 3 ? 'block' : 'none';
            document.getElementById('method4Fields').style.display = routeNumber === 4 ? 'block' : 'none';
            
            updateFICalculations();
        }

        function updateCalculations() {
            if (document.getElementById('badDebtAmount').value) {
                calculateRefund();
            }
        }

        function updateFICalculations() {
            if (document.getElementById('fiOriginalBasis').value) {
                calculateFIRefund();
            }
        }

        function calculateRefund() {
            // Get input values
            const badDebtAmount = parseFloat(document.getElementById('badDebtAmount').value) || 0;
            const taxRate = parseFloat(document.getElementById('corporateTaxRate').value) / 100;
            const estimatedTaxPaid = parseFloat(document.getElementById('estimatedTaxPaid').value) || 0;
            const currentYearIncome = parseFloat(document.getElementById('currentYearIncome').value) || 0;

            if (badDebtAmount === 0) {
                alert('Please enter a bad debt amount to calculate refund.');
                return;
            }

            // Show results section
            document.getElementById('results').style.display = 'block';

            // Basic calculations
            const taxReduction = badDebtAmount * taxRate;
            
            // Update basic results
            document.getElementById('resultBadDebt').textContent = formatCurrency(badDebtAmount);
            document.getElementById('resultTaxRate').textContent = (taxRate * 100).toFixed(1) + '%';
            document.getElementById('resultRefund').textContent = formatCurrency(taxReduction);

            if (selectedRoute === 1) {
                calculateRoute1(badDebtAmount, taxRate, estimatedTaxPaid, currentYearIncome, taxReduction);
            } else {
                calculateRoute2(badDebtAmount, taxRate, currentYearIncome);
            }

            generateActionPlan();
        }

        function calculateFIRefund() {
            const originalBasis = parseFloat(document.getElementById('fiOriginalBasis').value) || 0;
            const currentFMV = parseFloat(document.getElementById('fiCurrentFMV').value) || 0;
            const taxRate = parseFloat(document.getElementById('fiCorporateTaxRate').value) / 100;
            const instrumentType = document.getElementById('fiInstrumentType').value;

            if (originalBasis === 0) {
                alert('Please enter original basis to calculate financial instrument refund.');
                return;
            }

            // Show results section
            document.getElementById('fiResults').style.display = 'block';

            let lossAmount = 0;
            let lossCharacter = '';
            let taxBenefit = 0;
            let methodTitle = '';
            let methodResults = '';
            let formGuidance = '';

            const instrumentTypeNames = {
                'corporate-bonds': 'Corporate Bonds/Debentures',
                'promissory-notes': 'Promissory Notes',
                'commercial-paper': 'Commercial Paper',
                'equity-securities': 'Equity Securities',
                'derivatives': 'Derivatives',
                'foreign-currency': 'Foreign Currency Instruments',
                'structured-products': 'Structured Products',
                'insurance-products': 'Insurance-Linked Securities',
                'government-securities': 'Government Securities',
                'municipal-bonds': 'Municipal Bonds',
                'mortgage-securities': 'Mortgage-Backed Securities',
                'asset-backed': 'Asset-Backed Securities'
            };

            document.getElementById('fiResultType').textContent = instrumentTypeNames[instrumentType];

            switch (selectedFIRoute) {
                case 1: // Realized Loss Recognition
                    const salePrice = parseFloat(document.getElementById('fiSalePrice').value) || 0;
                    const saleExpenses = parseFloat(document.getElementById('fiSaleExpenses').value) || 0;
                    lossAmount = Math.max(0, originalBasis - salePrice + saleExpenses);
                    
                    // Determine character based on instrument type and holding period
                    if (['corporate-bonds', 'promissory-notes', 'commercial-paper'].includes(instrumentType)) {
                        lossCharacter = 'Ordinary (Business Bad Debt)';
                        taxBenefit = lossAmount * taxRate;
                    } else {
                        lossCharacter = 'Capital Loss';
                        taxBenefit = lossAmount * taxRate * 0.5; // Assume 50% utilization rate for capital losses
                    }
                    
                    methodTitle = 'Method 1: Realized Loss Recognition Analysis';
                    methodResults = `
                        <div class="calc-item">
                            <h4>Original Basis</h4>
                            <div class="amount">${formatCurrency(originalBasis)}</div>
                        </div>
                        <div class="calc-item">
                            <h4>Sale Price</h4>
                            <div class="amount">${formatCurrency(salePrice)}</div>
                        </div>
                        <div class="calc-item">
                            <h4>Sale Expenses</h4>
                            <div class="amount">${formatCurrency(saleExpenses)}</div>
                        </div>
                        <div class="calc-item">
                            <h4>Net Realized Loss</h4>
                            <div class="amount">${formatCurrency(lossAmount)}</div>
                        </div>
                    `;
                    
                    formGuidance = `
                        <ul>
                            <li><strong>Form 8949:</strong> Report sale on appropriate part (short-term vs. long-term)</li>
                            <li><strong>Schedule D:</strong> Summarize capital gains and losses</li>
                            <li><strong>Form 4797:</strong> Use if ordinary loss treatment applies</li>
                            <li><strong>Supporting Documents:</strong> Brokerage statements, sale confirmations, basis records</li>
                        </ul>
                    `;
                    break;

                case 2: // Worthlessness Determination
                    const recoveryPercent = parseFloat(document.getElementById('fiRecoveryPercent').value) || 0;
                    lossAmount = originalBasis * (1 - recoveryPercent / 100);
                    lossCharacter = 'Ordinary (Business Bad Debt)';
                    taxBenefit = lossAmount * taxRate;
                    
                    methodTitle = 'Method 2: Worthlessness Determination Analysis';
                    methodResults = `
                        <div class="calc-item">
                            <h4>Original Basis</h4>
                            <div class="amount">${formatCurrency(originalBasis)}</div>
                        </div>
                        <div class="calc-item">
                            <h4>Recovery Rate</h4>
                            <div class="amount">${recoveryPercent.toFixed(1)}%</div>
                        </div>
                        <div class="calc-item">
                            <h4>Worthless Amount</h4>
                            <div class="amount">${formatCurrency(lossAmount)}</div>
                        </div>
                        <div class="calc-item">
                            <h4>Ordinary Deduction</h4>
                            <div class="amount">${formatCurrency(lossAmount)}</div>
                        </div>
                    `;
                    
                    formGuidance = `
                        <ul>
                            <li><strong>Form 4797:</strong> Report worthless business debt on Part II</li>
                            <li><strong>IRC §166:</strong> Claim business bad debt deduction</li>
                            <li><strong>Documentation Required:</strong> Worthlessness determination analysis, creditor financial condition, collection efforts</li>
                            <li><strong>Timing:</strong> Deduction allowed in year worthlessness determined</li>
                        </ul>
                    `;
                    break;

                case 3: // Mark-to-Market Election
                    const traderElection = document.getElementById('fiTraderElection').value;
                    const unrealizedLoss = parseFloat(document.getElementById('fiUnrealizedLoss').value) || 0;
                    
                    if (traderElection === 'elected' || traderElection === 'dealer') {
                        lossAmount = unrealizedLoss || Math.max(0, originalBasis - currentFMV);
                        lossCharacter = 'Ordinary (Mark-to-Market)';
                        taxBenefit = lossAmount * taxRate;
                    } else {
                        lossAmount = Math.max(0, originalBasis - currentFMV);
                        lossCharacter = 'Unrealized (No Current Deduction)';
                        taxBenefit = 0;
                    }
                    
                    methodTitle = 'Method 3: Mark-to-Market Election Analysis';
                    methodResults = `
                        <div class="calc-item">
                            <h4>Election Status</h4>
                            <div class="amount">${traderElection}</div>
                        </div>
                        <div class="calc-item">
                            <h4>Unrealized Loss</h4>
                            <div class="amount">${formatCurrency(lossAmount)}</div>
                        </div>
                        <div class="calc-item">
                            <h4>Current Deduction</h4>
                            <div class="amount">${formatCurrency(traderElection !== 'not-elected' ? lossAmount : 0)}</div>
                        </div>
                        <div class="calc-item">
                            <h4>Tax Benefit</h4>
                            <div class="amount">${formatCurrency(taxBenefit)}</div>
                        </div>
                    `;
                    
                    formGuidance = `
                        <ul>
                            <li><strong>Form 4797:</strong> Report mark-to-market adjustments</li>
                            <li><strong>IRC §475 Election:</strong> Must be timely filed and cannot be revoked without consent</li>
                            <li><strong>Trader Status:</strong> Must meet regular, continuous, substantial trading requirements</li>
                            <li><strong>Dealer Status:</strong> Must hold securities as inventory in ordinary course of business</li>
                        </ul>
                    `;
                    break;

                case 4: // Hedging Transactions
                    const hedgeEffectiveness = parseFloat(document.getElementById('fiHedgeEffectiveness').value) || 0;
                    const hedgedItem = document.getElementById('fiHedgedItem').value;
                    lossAmount = Math.max(0, originalBasis - currentFMV);
                    
                    if (hedgeEffectiveness >= 80 && hedgeEffectiveness <= 125) {
                        lossCharacter = 'Ordinary (Qualified Hedge)';
                        taxBenefit = lossAmount * taxRate;
                    } else {
                        lossCharacter = 'Capital (Non-Qualifying Hedge)';
                        taxBenefit = lossAmount * taxRate * 0.5;
                    }
                    
                    methodTitle = 'Method 4: Hedging Transaction Analysis';
                    methodResults = `
                        <div class="calc-item">
                            <h4>Hedged Risk</h4>
                            <div class="amount">${hedgedItem.replace('-', ' ').toUpperCase()}</div>
                        </div>
                        <div class="calc-item">
                            <h4>Hedge Effectiveness</h4>
                            <div class="amount">${hedgeEffectiveness.toFixed(1)}%</div>
                        </div>
                        <div class="calc-item">
                            <h4>Qualifying Status</h4>
                            <div class="amount">${hedgeEffectiveness >= 80 && hedgeEffectiveness <= 125 ? 'QUALIFIED' : 'NON-QUALIFIED'}</div>
                        </div>
                        <div class="calc-item">
                            <h4>Loss Recognition</h4>
                            <div class="amount">${formatCurrency(lossAmount)}</div>
                        </div>
                    `;
                    
                    formGuidance = `
                        <ul>
                            <li><strong>IRC §1221(a)(7):</strong> Hedging transactions receive ordinary treatment</li>
                            <li><strong>Hedge Documentation:</strong> Must be properly identified and documented at inception</li>
                            <li><strong>Effectiveness Testing:</strong> Must demonstrate 80-125% correlation with hedged item</li>
                            <li><strong>Form 4797:</strong> Report hedging gains and losses as ordinary</li>
                            <li><strong>Integration Rules:</strong> May need to integrate hedge with hedged item</li>
                        </ul>
                    `;
                    break;
            }

            // Update results display
            document.getElementById('fiResultLoss').textContent = formatCurrency(lossAmount);
            document.getElementById('fiResultCharacter').textContent = lossCharacter;
            document.getElementById('fiResultBenefit').textContent = formatCurrency(taxBenefit);
            document.getElementById('fiMethodTitle').textContent = methodTitle;
            document.getElementById('fiMethodGrid').innerHTML = methodResults;
            document.getElementById('fiFormGuidance').innerHTML = formGuidance;
        }

        function calculateRoute1(badDebtAmount, taxRate, estimatedTaxPaid, currentYearIncome, taxReduction) {
            document.getElementById('resultForm').textContent = estimatedTaxPaid > 0 ? 'Form 4466 or 1120X' : 'Form 1120X';
            
            // Calculate Route 1 specifics
            const originalTaxLiability = currentYearIncome * taxRate;
            const revisedTaxableIncome = currentYearIncome - badDebtAmount;
            const revisedTaxLiability = Math.max(0, revisedTaxableIncome * taxRate);
            const overpayment = Math.max(0, estimatedTaxPaid - revisedTaxLiability);

            // Update Route 1 results
            document.getElementById('taxReduction').textContent = formatCurrency(taxReduction);
            document.getElementById('totalPayments').textContent = formatCurrency(estimatedTaxPaid);
            document.getElementById('revisedLiability').textContent = formatCurrency(revisedTaxLiability);
            document.getElementById('overpayment').textContent = formatCurrency(overpayment);

            // Show Route 1 results, hide Route 2
            document.getElementById('route1Results').style.display = 'block';
            document.getElementById('route2Results').style.display = 'none';
        }

        function calculateRoute2(badDebtAmount, taxRate, currentYearIncome) {
            document.getElementById('resultForm').textContent = 'Form 1139';
            
            // Get Route 2 specific inputs
            const totalDeductions = parseFloat(document.getElementById('totalDeductions').value) || 0;
            const priorYear1Income = parseFloat(document.getElementById('priorYear1Income').value) || 0;
            const priorYear2Income = parseFloat(document.getElementById('priorYear2Income').value) || 0;
            const priorYear1TaxPaid = parseFloat(document.getElementById('priorYear1TaxPaid').value) || 0;
            const priorYear2TaxPaid = parseFloat(document.getElementById('priorYear2TaxPaid').value) || 0;

            // Calculate NOL
            const totalCurrentDeductions = totalDeductions + badDebtAmount;
            const currentYearNOL = Math.max(0, totalCurrentDeductions - currentYearIncome);

            // Calculate carryback refunds
            let remainingNOL = currentYearNOL;
            let priorYear1Offset = 0;
            let priorYear2Offset = 0;
            let priorYear1Refund = 0;
            let priorYear2Refund = 0;

            // Apply to prior year 1 first
            if (remainingNOL > 0 && priorYear1Income > 0) {
                priorYear1Offset = Math.min(remainingNOL, priorYear1Income);
                priorYear1Refund = priorYear1Offset * taxRate;
                remainingNOL -= priorYear1Offset;
            }

            // Apply remaining to prior year 2
            if (remainingNOL > 0 && priorYear2Income > 0) {
                priorYear2Offset = Math.min(remainingNOL, priorYear2Income);
                priorYear2Refund = priorYear2Offset * taxRate;
            }

            const totalCarrybackRefund = priorYear1Refund + priorYear2Refund;

            // Update Route 2 results
            document.getElementById('currentNOL').textContent = formatCurrency(currentYearNOL);
            document.getElementById('priorYear1Offset').textContent = formatCurrency(priorYear1Refund);
            document.getElementById('priorYear2Offset').textContent = formatCurrency(priorYear2Refund);
            document.getElementById('carrybackRefund').textContent = formatCurrency(totalCarrybackRefund);

            // Show Route 2 results, hide Route 1
            document.getElementById('route1Results').style.display = 'none';
            document.getElementById('route2Results').style.display = 'block';
        }

        function generateActionPlan() {
            const actionSteps = document.getElementById('actionSteps');
            let steps = '';

            if (selectedRoute === 1) {
                steps = `
                    <ol style="margin-left: 20px;">
                        <li><strong>Prepare Documentation:</strong> Gather all required supporting documents including arbitration award, collection efforts, and payment confirmations.</li>
                        <li><strong>Complete Bad Debt Entry:</strong> Record the bad debt write-off in your accounting system with proper journal entries.</li>
                        <li><strong>Choose Filing Method:</strong> Use Form 4466 if filing before Form 1120 deadline, or Form 1120X if after filing.</li>
                        <li><strong>Calculate Overpayment:</strong> Determine exact overpayment amount based on revised tax liability.</li>
                        <li><strong>File Refund Claim:</strong> Submit form with all supporting documentation to appropriate IRS office.</li>
                        <li><strong>Monitor Processing:</strong> Track refund status and respond to any IRS inquiries promptly.</li>
                    </ol>
                `;
            } else {
                steps = `
                    <ol style="margin-left: 20px;">
                        <li><strong>Verify NOL Creation:</strong> Confirm that bad debt deduction creates a Net Operating Loss for the current year.</li>
                        <li><strong>Identify Carryback Years:</strong> Determine which prior years had taxable income that can be offset.</li>
                        <li><strong>Calculate Carryback Benefit:</strong> Compute potential refund from each carryback year.</li>
                        <li><strong>Prepare Form 1139:</strong> Complete tentative refund application with detailed NOL calculations.</li>
                        <li><strong>File Within Deadline:</strong> Submit within 12 months of NOL year-end for fast processing.</li>
                        <li><strong>Prepare for Audit:</strong> Maintain comprehensive documentation to support NOL claim.</li>
                    </ol>
                `;
            }

            actionSteps.innerHTML = steps;
        }

        function validateDocumentation() {
            const checkboxes = [
                'arbitrationAward',
                'collectionEfforts', 
                'managementApproval',
                'badDebtWorkpapers',
                'paymentProof',
                'generalLedger',
                'accountingPolicy'
            ];

            const checked = checkboxes.filter(id => document.getElementById(id).checked);
            const missing = checkboxes.filter(id => !document.getElementById(id).checked);

            let message = `Documentation Status:\n\n`;
            message += `✓ Complete: ${checked.length}/${checkboxes.length} items\n\n`;

            if (missing.length > 0) {
                message += `Missing Documentation:\n`;
                missing.forEach(id => {
                    const label = document.querySelector(`label[for="${id}"]`).textContent.trim();
                    message += `• ${label}\n`;
                });
                message += `\nWarning: Missing documentation may result in refund denial or delays.`;
            } else {
                message += `All required documentation is complete. You may proceed with filing.`;
            }

            alert(message);
        }

        function validateFIDocumentation() {
            const checkboxes = [
                'fiOriginalDocs',
                'fiBoardResolution',
                'fiValuation',
                'fiBusinessJustification',
                'fiAccountingEntries',
                'fiLegalAnalysis',
                'fiTaxElections',
                'fiRegulatoryCompliance'
            ];

            const checked = checkboxes.filter(id => document.getElementById(id).checked);
            const missing = checkboxes.filter(id => !document.getElementById(id).checked);

            let message = `Financial Instrument Documentation Status:\n\n`;
            message += `✓ Complete: ${checked.length}/${checkboxes.length} items\n\n`;

            if (missing.length > 0) {
                message += `Missing Documentation:\n`;
                missing.forEach(id => {
                    const label = document.querySelector(`label[for="${id}"]`).textContent.trim();
                    message += `• ${label}\n`;
                });
                message += `\nWarning: Missing documentation may result in IRS challenge under economic substance doctrine.`;
            } else {
                message += `All required documentation is complete. Transaction appears to satisfy economic substance requirements.`;
            }

            alert(message);
        }

        function clearForm() {
            const inputs = document.querySelectorAll('#trcf input[type="number"], #trcf input[type="checkbox"], #trcf input[type="date"]');
            inputs.forEach(input => {
                if (input.type === 'checkbox') {
                    input.checked = false;
                } else {
                    input.value = '';
                }
            });

            document.getElementById('corporateTaxRate').value = '31';
            document.getElementById('filingStatus').value = 'ccorp';
            document.getElementById('results').style.display = 'none';
            
            // Reset to Route 1
            selectRoute(1);
        }

        function clearFIForm() {
            const inputs = document.querySelectorAll('#financial-instruments input[type="number"], #financial-instruments input[type="checkbox"], #financial-instruments input[type="date"], #financial-instruments textarea');
            inputs.forEach(input => {
                if (input.type === 'checkbox') {
                    input.checked = false;
                } else {
                    input.value = '';
                }
            });

            document.getElementById('fiInstrumentType').value = 'corporate-bonds';
            document.getElementById('fiCorporateTaxRate').value = '31';
            document.getElementById('fiTraderElection').value = 'not-elected';
            document.getElementById('fiHedgedItem').value = 'inventory';
            document.getElementById('fiResults').style.display = 'none';
            
            // Reset to Method 1
            selectFIRoute(1);
        }

        function printResults() {
            window.print();
        }

        function printFIResults() {
            window.print();
        }

        function formatCurrency(amount) {
            return new Intl.NumberFormat('en-US', {
                style: 'currency',
                currency: 'USD',
                minimumFractionDigits: 0,
                maximumFractionDigits: 0
            }).format(amount);
        }

        // Interest Refunds Functions
        function updateInterestFields() {
            const interestTypeElement = document.getElementById('interestRefundType');
            if (!interestTypeElement) return;
            
            const interestType = interestTypeElement.value;
            
            // Hide all interest-specific fields
            const fieldSets = [
                'section163jFields',
                'oidFields',
                'marketdiscountFields',
                'bondpremiumFields',
                'capitalizedinterestFields',
                'imputedinterestFields',
                'ahydoFields'
            ];
            
            fieldSets.forEach(fieldSet => {
                const element = document.getElementById(fieldSet);
                if (element) {
                    element.style.display = 'none';
                }
            });
            
            // Show relevant fields based on interest type
            switch(interestType) {
                case 'section163j':
                    const section163jEl = document.getElementById('section163jFields');
                    if (section163jEl) section163jEl.style.display = 'block';
                    break;
                case 'oid':
                    const oidEl = document.getElementById('oidFields');
                    if (oidEl) oidEl.style.display = 'block';
                    break;
                case 'marketdiscount':
                    const marketDiscountEl = document.getElementById('marketdiscountFields');
                    if (marketDiscountEl) marketDiscountEl.style.display = 'block';
                    break;
                case 'bondpremium':
                    const bondPremiumEl = document.getElementById('bondpremiumFields');
                    if (bondPremiumEl) bondPremiumEl.style.display = 'block';
                    break;
                case 'capitalizedinterest':
                    const capitalizedEl = document.getElementById('capitalizedinterestFields');
                    if (capitalizedEl) capitalizedEl.style.display = 'block';
                    break;
                case 'imputedinterest':
                    const imputedEl = document.getElementById('imputedinterestFields');
                    if (imputedEl) imputedEl.style.display = 'block';
                    break;
                case 'ahydo':
                    const ahydoEl = document.getElementById('ahydoFields');
                    if (ahydoEl) ahydoEl.style.display = 'block';
                    break;
            }
        }

        function calculateInterestRefund() {
            const interestAmountEl = document.getElementById('interestAmount');
            const taxRateEl = document.getElementById('interestTaxRate');
            const interestTypeEl = document.getElementById('interestRefundType');

            if (!interestAmountEl || !taxRateEl || !interestTypeEl) {
                console.error('Missing required interest form elements');
                return;
            }

            const interestAmount = parseFloat(interestAmountEl.value) || 0;
            const taxRate = parseFloat(taxRateEl.value) / 100;
            const interestType = interestTypeEl.value;

            if (interestAmount === 0 || !interestType) {
                showAlert('Please enter interest amount and select interest refund type.');
                return;
            }

            // Show results section
            const resultsEl = document.getElementById('interestResults');
            if (resultsEl) {
                resultsEl.style.display = 'block';
            }

            let deductibleAmount = 0;
            let carryforwardAmount = 0;
            let interestTreatment = '';
            let primaryForm = '';
            let taxBenefit = 0;

            switch(interestType) {
                case 'section163j':
                    const section163jResult = calculateSection163j();
                    deductibleAmount = section163jResult.deductible;
                    carryforwardAmount = section163jResult.carryforward;
                    interestTreatment = 'Ordinary Business Deduction';
                    primaryForm = 'Form 1120, Line 20';
                    break;
                    
                case 'oid':
                    const oidResult = calculateOID();
                    deductibleAmount = oidResult.deductible;
                    interestTreatment = 'OID Loss Deduction';
                    primaryForm = 'Form 8949/Schedule D';
                    break;
                    
                case 'marketdiscount':
                    const marketResult = calculateMarketDiscount();
                    deductibleAmount = marketResult.deductible;
                    interestTreatment = 'Ordinary Income/Loss';
                    primaryForm = 'Form 1120, Line 19';
                    break;
                    
                case 'bondpremium':
                    deductibleAmount = calculateBondPremium();
                    interestTreatment = 'Bond Premium Amortization';
                    primaryForm = 'Form 1120, Line 20';
                    break;
                    
                case 'capitalizedinterest':
                    deductibleAmount = calculateCapitalizedInterest();
                    interestTreatment = 'Depreciation/Amortization';
                    primaryForm = 'Form 4562';
                    break;
                    
                case 'imputedinterest':
                    const imputedResult = calculateImputedInterest();
                    deductibleAmount = imputedResult.adjustment;
                    interestTreatment = 'Purchase Price Adjustment';
                    primaryForm = 'Form 1120X (if adjustment needed)';
                    break;
                    
                case 'ahydo':
                    deductibleAmount = calculateAHYDO();
                    interestTreatment = 'AHYDO Loss Recognition';
                    primaryForm = 'Form 1120, Line 26';
                    break;
                    
                case 'overpaymentinterest':
                    deductibleAmount = interestAmount;
                    interestTreatment = 'Interest on Overpayment';
                    primaryForm = 'Form 1120, Line 19';
                    break;
                    
                default:
                    deductibleAmount = interestAmount;
                    interestTreatment = 'Interest Deduction';
                    primaryForm = 'Form 1120';
            }

            taxBenefit = deductibleAmount * taxRate;

            // Update results display with null checks
            const updateElement = (id, value) => {
                const el = document.getElementById(id);
                if (el) el.textContent = value;
            };

            updateElement('resultInterestCategory', getInterestCategoryDisplay(interestType));
            updateElement('resultDeductibleInterest', formatCurrency(deductibleAmount));
            updateElement('resultInterestTaxBenefit', formatCurrency(taxBenefit));
            updateElement('resultInterestForm', primaryForm);
            
            // Detailed calculations
            updateElement('detailTotalInterest', formatCurrency(interestAmount));
            updateElement('detailCurrentDeductible', formatCurrency(deductibleAmount));
            updateElement('detailCarryforward', formatCurrency(carryforwardAmount));
            updateElement('detailInterestTreatment', interestTreatment);

            generateInterestActionPlan(interestType, deductibleAmount);
            generateInterestRequiredForms(interestType);
        }

        function calculateSection163j() {
            const disallowedInterestEl = document.getElementById('disallowedInterest');
            const currentATIEl = document.getElementById('currentATI');
            const interestExpenseEl = document.getElementById('interestExpense');
            const interestIncomeEl = document.getElementById('interestIncome');
            
            const disallowedInterest = disallowedInterestEl ? parseFloat(disallowedInterestEl.value) || 0 : 0;
            const currentATI = currentATIEl ? parseFloat(currentATIEl.value) || 0 : 0;
            const interestExpense = interestExpenseEl ? parseFloat(interestExpenseEl.value) || 0 : 0;
            const interestIncome = interestIncomeEl ? parseFloat(interestIncomeEl.value) || 0 : 0;
            
            // Calculate 30% ATI limitation
            const limitationAmount = currentATI * 0.30;
            const netInterestExpense = Math.max(0, interestExpense - interestIncome);
            
            // Current year deduction limited to 30% of ATI
            const currentYearDeduction = Math.min(netInterestExpense, limitationAmount);
            
            // Available capacity for carryforward
            const availableCapacity = Math.max(0, limitationAmount - currentYearDeduction);
            const carryforwardDeduction = Math.min(disallowedInterest, availableCapacity);
            
            return {
                deductible: currentYearDeduction + carryforwardDeduction,
                carryforward: Math.max(0, disallowedInterest - carryforwardDeduction)
            };
        }

        function calculateOID() {
            const faceValueEl = document.getElementById('instrumentFaceValue');
            const issuePriceEl = document.getElementById('issuePrice');
            const oidAmountEl = document.getElementById('oidAmount');
            const maturityPeriodEl = document.getElementById('maturityPeriod');
            
            const faceValue = faceValueEl ? parseFloat(faceValueEl.value) || 0 : 0;
            const issuePrice = issuePriceEl ? parseFloat(issuePriceEl.value) || 0 : 0;
            const oidAmount = oidAmountEl ? parseFloat(oidAmountEl.value) || (faceValue - issuePrice) : 0;
            const maturityPeriod = maturityPeriodEl ? parseFloat(maturityPeriodEl.value) || 1 : 1;
            
            // Calculate annual OID accrual using constant yield method (simplified)
            const annualOID = oidAmount / maturityPeriod;
            
            // For worthless instruments, entire OID becomes deductible loss
            return {
                deductible: oidAmount,
                annual: annualOID
            };
        }

        function calculateMarketDiscount() {
            const purchasePriceEl = document.getElementById('purchasePrice');
            const adjustedIssuePriceEl = document.getElementById('adjustedIssuePrice');
            const dispositionPriceEl = document.getElementById('dispositionPrice');
            
            const purchasePrice = purchasePriceEl ? parseFloat(purchasePriceEl.value) || 0 : 0;
            const adjustedIssuePrice = adjustedIssuePriceEl ? parseFloat(adjustedIssuePriceEl.value) || 0 : 0;
            const dispositionPrice = dispositionPriceEl ? parseFloat(dispositionPriceEl.value) || 0 : 0;
            
            const marketDiscount = Math.max(0, adjustedIssuePrice - purchasePrice);
            const dispositionGainLoss = dispositionPrice - purchasePrice;
            
            // Market discount treated as ordinary income to extent of gain
            const ordinaryIncome = Math.min(marketDiscount, Math.max(0, dispositionGainLoss));
            const capitalGainLoss = dispositionGainLoss - ordinaryIncome;
            
            return {
                deductible: Math.max(0, -capitalGainLoss) // Only capital losses are deductible
            };
        }

        function calculateBondPremium() {
            const bondPremiumEl = document.getElementById('bondPremium');
            const maturityPeriodEl = document.getElementById('maturityPeriod');
            
            const bondPremium = bondPremiumEl ? parseFloat(bondPremiumEl.value) || 0 : 0;
            const maturityPeriod = maturityPeriodEl ? parseFloat(maturityPeriodEl.value) || 1 : 1;
            
            // Annual amortization of bond premium
            return bondPremium / maturityPeriod;
        }

        function calculateCapitalizedInterest() {
            const totalCapitalizedEl = document.getElementById('totalCapitalizedInterest');
            const depreciationRecaptureEl = document.getElementById('depreciationRecapture');
            
            const totalCapitalized = totalCapitalizedEl ? parseFloat(totalCapitalizedEl.value) || 0 : 0;
            const currentDeduction = depreciationRecaptureEl ? parseFloat(depreciationRecaptureEl.value) || 0 : 0;
            
            return Math.min(totalCapitalized, currentDeduction);
        }

        function calculateImputedInterest() {
            const contractPriceEl = document.getElementById('contractPrice');
            const statedInterestEl = document.getElementById('statedInterest');
            const applicableRateEl = document.getElementById('applicableRate');
            const paymentPeriodEl = document.getElementById('paymentPeriod');
            
            const contractPrice = contractPriceEl ? parseFloat(contractPriceEl.value) || 0 : 0;
            const statedInterest = statedInterestEl ? parseFloat(statedInterestEl.value) || 0 : 0;
            const applicableRate = applicableRateEl ? parseFloat(applicableRateEl.value) / 100 || 0 : 0;
            const paymentPeriod = paymentPeriodEl ? parseFloat(paymentPeriodEl.value) || 1 : 1;
            
            // Calculate imputed interest using AFR
            const imputedInterest = contractPrice * applicableRate * paymentPeriod;
            const interestAdjustment = imputedInterest - statedInterest;
            
            return {
                adjustment: Math.max(0, interestAdjustment)
            };
        }

        function calculateAHYDO() {
            const deferredInterestEl = document.getElementById('deferredInterest');
            const deferredInterest = deferredInterestEl ? parseFloat(deferredInterestEl.value) || 0 : 0;
            
            // AHYDO rules may allow recognition of deferred interest losses
            return deferredInterest;
        }

        function getInterestCategoryDisplay(type) {
            const categories = {
                'section163j': 'Business Interest Limitation',
                'oid': 'Original Issue Discount',
                'marketdiscount': 'Market Discount',
                'bondpremium': 'Bond Premium Amortization',
                'capitalizedinterest': 'Capitalized Interest',
                'imputedinterest': 'Imputed Interest',
                'ahydo': 'AHYDO Rules',
                'overpaymentinterest': 'Overpayment Interest',
                'foreigninterest': 'Foreign Source Interest'
            };
            return categories[type] || type;
        }

        function generateInterestActionPlan(interestType, deductibleAmount) {
            const actionStepsEl = document.getElementById('interestActionSteps');
            if (!actionStepsEl) return;
            
            let steps = '';

            const commonSteps = `
                <li><strong>Document Interest Calculation:</strong> Prepare comprehensive interest calculation worksheets with supporting documentation.</li>
                <li><strong>Verify Compliance:</strong> Ensure compliance with applicable IRC sections and Treasury Regulations.</li>
                <li><strong>File Required Elections:</strong> Submit any required elections or method change requests.</li>
                <li><strong>Maintain Audit Trail:</strong> Organize complete audit defense file with contemporaneous records.</li>
            `;

            switch(interestType) {
                case 'section163j':
                    steps = `
                        <ol style="margin-left: 20px;">
                            <li><strong>Calculate ATI:</strong> Determine adjusted taxable income under IRC §163(j) rules.</li>
                            <li><strong>Apply 30% Limitation:</strong> Calculate current year business interest limitation.</li>
                            <li><strong>Identify Carryforward:</strong> Determine available carryforward from prior disallowed interest.</li>
                            <li><strong>Optimize Timing:</strong> Plan transactions to maximize ATI and interest deduction capacity.</li>
                            ${commonSteps}
                            <li><strong>File Form 1120:</strong> Report business interest expense and limitation on corporate return.</li>
                        </ol>
                    `;
                    break;

                case 'oid':
                    steps = `
                        <ol style="margin-left: 20px;">
                            <li><strong>Identify OID Instruments:</strong> Catalog all debt instruments with original issue discount.</li>
                            <li><strong>Apply Constant Yield Method:</strong> Calculate proper OID accrual using required method.</li>
                            <li><strong>Determine Worthlessness:</strong> Establish worthlessness date and amount for loss recognition.</li>
                            <li><strong>Consider De Minimis Rules:</strong> Apply de minimis thresholds where applicable.</li>
                            ${commonSteps}
                            <li><strong>Report on Schedule D:</strong> Report OID losses on appropriate capital gain/loss schedules.</li>
                        </ol>
                    `;
                    break;

                case 'bondpremium':
                    steps = `
                        <ol style="margin-left: 20px;">
                            <li><strong>Make Premium Election:</strong> File election to amortize bond premium under IRC §171.</li>
                            <li><strong>Calculate Amortization:</strong> Use constant yield method for premium amortization.</li>
                            <li><strong>Adjust Basis:</strong> Reduce bond basis by amortized premium amounts.</li>
                            <li><strong>Consider Retroactive Elections:</strong> Evaluate benefits of retroactive premium elections.</li>
                            ${commonSteps}
                            <li><strong>Report Premium Deduction:</strong> Deduct amortized premium on corporate return.</li>
                        </ol>
                    `;
                    break;

                default:
                    steps = `
                        <ol style="margin-left: 20px;">
                            ${commonSteps}
                            <li><strong>Report Interest Deduction:</strong> Properly report interest deduction on applicable tax forms.</li>
                        </ol>
                    `;
            }

            actionStepsEl.innerHTML = steps;
        }

        function generateInterestRequiredForms(interestType) {
            const formsDiv = document.getElementById('interestRequiredForms');
            if (!formsDiv) return;
            
            let forms = '';

            const baseForms = [
                'Form 1120 (Corporate Income Tax Return)',
                'Interest Calculation Worksheets',
                'Supporting Documentation Package'
            ];

            const interestForms = {
                'section163j': [
                    'Form 1120, Schedule J (ATI Calculation)',
                    'Business Interest Limitation Worksheet',
                    'Carryforward Schedule',
                    'Supporting Financial Statements'
                ],
                'oid': [
                    'Form 8949 (Sales and Other Dispositions)',
                    'Schedule D (Capital Gains and Losses)',
                    'OID Computation Schedule',
                    'Constant Yield Method Calculations'
                ],
                'marketdiscount': [
                    'Market Discount Election Statement',
                    'Form 1120 (Ordinary Income Reporting)',
                    'Market Discount Calculation Worksheet'
                ],
                'bondpremium': [
                    'Bond Premium Election (IRC §171)',
                    'Premium Amortization Schedule',
                    'Form 1120 (Premium Deduction)',
                    'Constant Yield Method Calculations'
                ],
                'capitalizedinterest': [
                    'Form 4562 (Depreciation and Amortization)',
                    'Interest Capitalization Records',
                    'Placed-in-Service Documentation',
                    'IRC §263A Compliance Records'
                ],
                'imputedinterest': [
                    'Form 1120X (if adjustment needed)',
                    'AFR Documentation',
                    'Imputed Interest Calculations',
                    'Contract Price Adjustment Records'
                ]
            };

            let allForms = [...baseForms];
            if (interestForms[interestType]) {
                allForms = allForms.concat(interestForms[interestType]);
            }

            forms = `
                <h4>Required Tax Forms & Documentation:</h4>
                <ul style="margin-left: 20px;">
                    ${allForms.map(form => `<li>${form}</li>`).join('')}
                </ul>
                
                <h4>Critical Compliance Deadlines:</h4>
                <ul style="margin-left: 20px;">
                    <li><strong>Interest Elections:</strong> Generally due by return due date (including extensions)</li>
                    <li><strong>Method Changes:</strong> Form 3115 required for accounting method changes</li>
                    <li><strong>Carryforward Tracking:</strong> Maintain schedules for indefinite carryforward period</li>
                    <li><strong>Documentation:</strong> Contemporaneous records required for all calculations</li>
                </ul>

                <h4>State and Local Considerations:</h4>
                <ul style="margin-left: 20px;">
                    <li>Review state conformity with federal interest deduction rules</li>
                    <li>Consider state-specific interest limitations or addbacks</li>
                    <li>File required state elections and forms</li>
                    <li>Evaluate combined reporting and apportionment impacts</li>
                </ul>
            `;

            formsDiv.innerHTML = forms;
        }

        function clearInterestForm() {
            // Clear all input fields in the interest tab
            const interestTab = document.getElementById('interest-refunds');
            if (interestTab) {
                const inputs = interestTab.querySelectorAll('input[type="number"], input[type="text"], input[type="checkbox"], input[type="date"]');
                inputs.forEach(input => {
                    if (input.type === 'checkbox') {
                        input.checked = false;
                    } else {
                        input.value = '';
                    }
                });

                // Reset select elements
                const selects = interestTab.querySelectorAll('select');
                selects.forEach(select => {
                    select.selectedIndex = 0;
                });
            }

            // Reset specific elements
            const elementDefaults = [
                { id: 'interestRefundType', value: '' },
                { id: 'interestTaxRate', value: '31' },
                { id: 'amortizationMethod', value: 'constant-yield' }
            ];

            elementDefaults.forEach(({ id, value }) => {
                const element = document.getElementById(id);
                if (element) {
                    element.value = value;
                }
            });

            // Hide all interest-specific fields
            const fieldSets = [
                'section163jFields',
                'oidFields',
                'marketdiscountFields',
                'bondpremiumFields',
                'capitalizedinterestFields',
                'imputedinterestFields',
                'ahydoFields'
            ];

            fieldSets.forEach(fieldSet => {
                const element = document.getElementById(fieldSet);
                if (element) {
                    element.style.display = 'none';
                }
            });

            // Hide results
            const resultsElement = document.getElementById('interestResults');
            if (resultsElement) {
                resultsElement.style.display = 'none';
            }
        }

        function validateInterestDocumentation() {
            const checkboxes = [
                'interestAgreements',
                'interestCalculations', 
                'paymentRecords',
                'interestElections',
                'section163jCalcs',
                'oidComputations',
                'marketDiscountElection',
                'bondPremiumElection',
                'capitalizationRecords',
                'afrDocumentation',
                'priorReturnCopies',
                'carryforwardSchedules',
                'auditDefenseFile'
            ];

            let checked = 0;
            let missing = [];

            checkboxes.forEach(id => {
                const element = document.getElementById(id);
                if (element) {
                    if (element.checked) {
                        checked++;
                    } else {
                        const label = element.parentElement ? element.parentElement.textContent.trim() : id;
                        missing.push(label);
                    }
                }
            });

            const total = checkboxes.length;
            let message = `Interest Refund Documentation Status:\n\n`;
            message += `✓ Complete: ${checked}/${total} items\n\n`;

            if (missing.length > 0) {
                message += `Missing Documentation:\n`;
                missing.forEach(label => {
                    message += `• ${label}\n`;
                });
                message += `\nCompliance Warning: Missing documentation may result in:\n`;
                message += `• IRS disallowance of interest deductions\n`;
                message += `• Recomputation of interest limitations\n`;
                message += `• Loss of carryforward benefits\n`;
                message += `• Potential accuracy-related penalties\n`;
            } else {
                message += `Excellent! All required interest documentation is complete.\n\n`;
                message += `Recommendation: Proceed with interest refund claim filing while maintaining comprehensive records.`;
            }

            showAlert(message, 'Interest Documentation Status');
        }

        function generateInterestReport() {
            const interestTypeEl = document.getElementById('interestRefundType');
            const interestAmountEl = document.getElementById('interestAmount');

            if (!interestTypeEl || !interestAmountEl) {
                showAlert('Please complete all required fields before generating interest report.');
                return;
            }

            const interestType = interestTypeEl.value;
            const interestAmount = parseFloat(interestAmountEl.value) || 0;

            if (!interestType || interestAmount === 0) {
                showAlert('Please complete all required fields before generating interest report.');
                return;
            }

            // Calculate the refund first
            calculateInterestRefund();

            // Get result values safely
            const getElementText = (id) => {
                const el = document.getElementById(id);
                return el ? el.textContent : 'Not calculated';
            };

            const getElementInnerText = (id) => {
                const el = document.getElementById(id);
                return el ? el.innerText : 'Not available';
            };

            // Generate comprehensive report content
            const reportContent = `INTEREST REFUND TAX STRATEGY REPORT
=========================================

Generated on: ${new Date().toLocaleDateString()}
Interest Category: ${getInterestCategoryDisplay(interestType)}
Total Interest Amount: ${formatCurrency(interestAmount)}

EXECUTIVE SUMMARY
================
Interest Category: ${getElementText('resultInterestCategory')}
Deductible Interest Amount: ${getElementText('resultDeductibleInterest')}
Tax Benefit/Refund: ${getElementText('resultInterestTaxBenefit')}
Primary Tax Form: ${getElementText('resultInterestForm')}
Interest Treatment: ${getElementText('detailInterestTreatment')}

LEGAL AUTHORITY & FRAMEWORK
===========================
Primary IRC Section: ${getPrimaryInterestIRCSection(interestType)}
Regulatory Authority: ${getInterestRegulations(interestType)}
Treatment: ${getElementText('detailInterestTreatment')}

IMPLEMENTATION STEPS
===================
${getElementInnerText('interestActionSteps')}

REQUIRED FORMS & FILINGS
=======================
${getElementInnerText('interestRequiredForms')}

COMPLIANCE & RISK ANALYSIS
==========================
Key Compliance Requirements:
• Proper interest calculation methodology
• Required elections and method changes
• Contemporaneous documentation standards
• Audit defense file preparation

Risk Mitigation Strategies:
• Maintain detailed calculation worksheets
• Ensure proper timing of elections and filings
• Obtain professional tax opinions for complex strategies
• Monitor changing regulations and IRS guidance`;

            // Create a modal to display the report
            const reportModal = document.createElement('div');
            reportModal.className = 'modal';
            reportModal.innerHTML = `
                <div class="modal-content" style="max-width: 800px;">
                    <div class="modal-header">
                        <h3>Interest Refund Strategy Report</h3>
                        <button class="close-modal" onclick="this.closest('.modal').remove()">&times;</button>
                    </div>
                    <div class="modal-body" style="white-space: pre-line; font-family: monospace; font-size: 12px; max-height: 70vh; overflow-y: auto;">${reportContent}</div>
                    <div style="text-align: right; margin-top: 20px;">
                        <button class="btn btn-secondary" onclick="this.closest('.modal').remove()">Close</button>
                        <button class="btn btn-primary" onclick="copyToClipboard(\`${reportContent.replace(/`/g, '\\`')}\`)">Copy Report</button>
                    </div>
                </div>
            `;
            document.body.appendChild(reportModal);
        }

        function getPrimaryInterestIRCSection(interestType) {
            const sections = {
                'section163j': 'IRC §163(j) - Limitation on Business Interest',
                'oid': 'IRC §1273-§1275 - Original Issue Discount',
                'marketdiscount': 'IRC §1276-§1278 - Market Discount',
                'bondpremium': 'IRC §171 - Amortizable Bond Premium',
                'capitalizedinterest': 'IRC §263A - Uniform Capitalization Rules',
                'imputedinterest': 'IRC §483 & §1274 - Imputed Interest',
                'ahydo': 'IRC §163(e)(5) - AHYDO Rules',
                'overpaymentinterest': 'IRC §6611 - Interest on Overpayments',
                'foreigninterest': 'IRC §904 & §861 - Foreign Source Interest'
            };
            return sections[interestType] || 'Various IRC Sections';
        }

        function getInterestRegulations(interestType) {
            const regulations = {
                'section163j': 'Treas. Reg. §1.163(j)-1 through §1.163(j)-11',
                'oid': 'Treas. Reg. §1.1273-1 through §1.1275-7',
                'marketdiscount': 'Treas. Reg. §1.1276-1 through §1.1278-3',
                'bondpremium': 'Treas. Reg. §1.171-1 through §1.171-5',
                'capitalizedinterest': 'Treas. Reg. §1.263A-8 through §1.263A-15',
                'imputedinterest': 'Treas. Reg. §1.483-1 through §1.1274-7',
                'ahydo': 'Treas. Reg. §1.163(e)-1',
                'overpaymentinterest': 'Treas. Reg. §301.6611-1',
                'foreigninterest': 'Treas. Reg. §1.861-9T, §1.904-5'
            };
            return regulations[interestType] || 'Treasury Regulations';
        }

        function trcfInit() {
            selectRoute(1);
            selectFIRoute(1);
        }

