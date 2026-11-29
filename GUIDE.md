# DRMA User Guide

This guide explains every part of DRMA: what each screen is for, the benefit it gives you, and the steps to use it. It follows the order of the sidebar. If you are new, read **Part 1** and **Part 2** first, then turn to the part you need.

The guide is also available inside the app: click **Guide** in the sidebar.

## Contents

1. [What DRMA is and why it works this way](#1-what-drma-is-and-why-it-works-this-way)
2. [Your first day: setting up](#2-your-first-day-setting-up)
3. [The dashboard](#3-the-dashboard)
4. [Giving, pledges and statements](#4-giving-pledges-and-statements)
5. [Invoices and bills](#5-invoices-and-bills)
6. [The journal](#6-the-journal)
7. [Reports](#7-reports)
8. [People](#8-people)
9. [Ministries and projects](#9-ministries-and-projects)
10. [Kitchen and farm inventory](#10-kitchen-and-farm-inventory)
11. [Officers and directors](#11-officers-and-directors)
12. [Matters](#12-matters)
13. [Calendar](#13-calendar)
14. [Time and billing](#14-time-and-billing)
15. [Client trust ledger](#15-client-trust-ledger)
16. [Citator](#16-citator)
17. [Sub-corporations](#17-sub-corporations)
18. [Corporate kit](#18-corporate-kit)
19. [Chart of accounts and funds](#19-chart-of-accounts-and-funds)
20. [Import, export and backup](#20-import-export-and-backup)
21. [Settings](#21-settings)
22. [Working in Obsidian alongside DRMA](#22-working-in-obsidian-alongside-drma)
23. [Common questions and problems](#23-common-questions-and-problems)
24. [Glossary](#24-glossary)

## 1. What DRMA is and why it works this way

DRMA is one system for the whole business of a church or ministry and the entities around it: the books, the giving, the people, the ministries and enterprises, the officers, the sub-corporations, the corporate records, and the cases and causes you manage. Four design decisions shape everything in it, and each one is a benefit to you.

**Your records are your own files.** Every account, gift, invoice, person, matter and document is saved as a Markdown note inside your Obsidian vault. Nothing is kept in a hidden database and nothing is sent to a server. You can open any record in Obsidian, search it, link to it from your own notes, and back it up with the rest of your vault. If DRMA were never opened again, your records would still be readable by anyone with a text editor.

**It runs on your computer.** DRMA is a small program that runs locally and shows its screens in your web browser. It needs no account, no subscription and no internet connection, except when you choose to use the citator, which asks CourtListener about case citations.

**The books are kept the way auditors expect.** DRMA uses double-entry, accrual-basis accounting with fund tracking, the method used for nonprofit financial statements. Every transaction, whether it begins as a gift, an invoice, a bill, a time entry or a trust deposit, ends as a balanced journal entry. Nothing that has been posted is ever deleted; it can only be voided, which leaves a visible trail. This means your reports always agree with each other, and anyone reviewing your books can trace any figure back to its source.

**One ledger serves every entity.** If you operate an LLC, a school, an auxiliary or a trust alongside the church, each one is an entity inside the same ledger, with books that must balance on their own. You can report on each entity separately or on all of them together.

## 2. Your first day: setting up

These steps take about half an hour and give you a working system.

**Install and start.** Install Node.js 18 or newer from nodejs.org (choose the LTS download). Put the DRMA folder somewhere permanent, such as your Documents folder. On a Mac, double-click `start-mac.command` (the first time, right-click it and choose Open). On Windows, double-click `start-windows.bat`. Your browser opens at http://localhost:4580. Keep the small terminal window open while you work; closing it stops DRMA.

**Connect your vault.** Go to **Settings**, scroll to **Obsidian vault**, paste the full path of your vault folder (for example `C:\Users\you\Documents\MyVault`) and click **Use this vault**. DRMA creates its folder inside the vault, with a starter chart of accounts, four funds and its settings. Until you do this, DRMA uses a practice vault called `Demo Vault` beside the program, which you can explore freely.

**Enter your organization.** In **Settings → Organization**, enter the display name, the legal name that appears on invoices and reports, the EIN, the address, phone, email and website. Under **Logos and color**, upload your logo and choose an accent color. The logo appears on invoices, giving statements, reports and in the sidebar.

**Review the chart of accounts and funds.** Open **Chart of Accounts** and **Funds** (Part 19). The starter chart covers a typical church. Rename, add or deactivate accounts to match your bank accounts and the way you want income and expenses grouped.

**Record your opening balances.** Open **Journal → New entry** and enter what you have on the day you start: each bank account balance as a debit, any amounts owed to you or by you, and the balancing credit to net assets (equity) in the right fund. This one entry makes every later report correct from the start.

**Add your people.** Add members, donors, vendors and clients in **People**, or import them from a spreadsheet (Part 20). Give members envelope numbers if you use offering envelopes; it makes entering giving much faster.

**Add your ministries and entities.** Add the ministries, missions, projects and enterprises you want to track (Part 9) and any sub-corporations (Part 17).

**If you manage cases**, add your CourtListener token in **Settings → CourtListener token** and review **Settings → Case management** (Part 21).

## 3. The dashboard

The dashboard is the first screen and gives you the state of the organization at a glance. The top row shows cash and bank balances, what others owe you (receivables), what you owe others (payables), the change in net assets since the start of the year, giving since the start of the year, and the number of members.

Below that, DRMA warns you about what needs attention: hearings, deadlines and appointments in the next two weeks, with the number of open matters, and inventory items that have fallen to their reorder level. It then shows each ministry's spending against its budget, fund balances, bank balances, and the most recent journal entries.

The buttons at the top (**Enter giving**, **New journal entry**, **New invoice**, **New bill**) take you straight to the most common tasks.

**Why it matters:** a pastor, treasurer or trustee can see in one screen whether the organization is solvent, what is coming due, and where attention is needed, without running a report.

## 4. Giving, pledges and statements

Open **Giving** in the sidebar. It has three tabs.

**Deposit batches.** Each Sunday's offering or each bank deposit is one batch. Click **Enter giving**, choose the deposit date and the bank account, and add a memo such as "Sunday 10/5 services". Each row is one gift: choose the donor (or leave it as anonymous or loose cash), the fund, the ministry if the gift is designated, the method (check, cash, online, card, bank transfer, stock, in-kind) and the check number, then enter the amount. Typing an envelope number fills in the donor for you. Untick **Deductible** for anything that is not a tax-deductible gift, such as a payment for a meal. The running total appears at the bottom so you can match it to the deposit slip.

Click **Save batch** to keep it as a draft while counting, or **Save and post to books** when it is final. Posting records the deposit in the books: the bank account is debited and each fund's contribution income is credited. A posted batch can be voided but not edited, which protects the giving records you will report to donors.

Every batch has a **Print deposit report** button. The report lists each gift, totals by fund and by method, and has lines for two counters to sign, which supports the practice of having two people count every offering.

**Pledges and campaigns.** Click **New pledge** to record a commitment: the donor, the campaign name (for example "2027 Building Campaign"), the amount, the fund and ministry it applies to, the start and end dates and the frequency. DRMA counts the donor's posted gifts to that fund and ministry between those dates and shows the amount given, a progress bar and the amount remaining. You see at once how each campaign is doing without keeping a separate spreadsheet.

**Giving statements.** Choose the year and either one donor or everyone who gave, then click **Prepare statements**. DRMA produces one printable statement per donor with your logo, legal name and EIN, the donor's envelope number, every posted gift for the year with its date, fund, method and check number, totals by fund, any gift that is not deductible marked as such with the tax-deductible portion shown separately, and your acknowledgment wording, which you set in **Settings**. Print them or save them as PDF to mail or email. Statements are the record donors need for their tax returns, and preparing them for an entire congregation takes a single click.

## 5. Invoices and bills

**Invoices** are what others owe you: rent for the fellowship hall, a farm sale, catering, or legal and professional fees. **Bills** are what you owe: utilities, suppliers, contractors.

Click **New invoice** (or **New bill**), choose the person or organization, the date and the due date (calculated from your payment terms), add a reference if you like, and add one line for each item with its description, quantity, rate and the income (or expense) account it belongs to. Each line can also carry a fund, a ministry and a category. If you have sub-corporations, choose which entity issues the invoice; it prints on that entity's letterhead.

An invoice begins as a **draft**, which you can edit or delete. When it is right, click **Post to ledger**. Posting records the income and the amount owed to you, even though no money has arrived yet; that is what accrual accounting means, and it gives a true picture of what the organization has earned and owes. When the customer pays, click **Record payment**, choose the bank account, date, method and reference. Partial payments are allowed, and the invoice shows as **partial** until paid in full.

If a payment was recorded in error, open the invoice and click **Void** beside that payment; the balance becomes owed again and the payment's ledger entry is voided. To cancel an entire posted invoice, click **Void** at the top. A payment that came from the client trust ledger can only be undone from the trust ledger (Part 15), so the trust records and the invoice always agree.

The tabs above the list (All, Draft, Open, Partial, Paid, Void) show invoices by status. Every invoice and bill has **Print or save PDF**.

## 6. The journal

The journal is the complete record of every transaction, whatever screen it began on. Gifts, invoices, bills, payments and trust transactions all create journal entries automatically. You add your own entries for anything else: opening balances, bank fees, transfers between accounts or funds, depreciation, corrections.

Click **New entry**, enter the date, a memo and a reference, and add lines. Each line has an account, a fund, an optional ministry and category, a memo, and either a debit or a credit. DRMA will not save an entry until the debits equal the credits. If you switch on **Require every fund to balance** in Settings, it also checks that each fund balances within the entry, which keeps restricted money from being mixed with unrestricted money.

Click any entry to see its lines. You can **Void** an entry you made, which keeps it visible but removes its effect, or **Duplicate** it to make a similar entry. Entries created by giving, invoices, bills or the trust ledger show where they came from and must be changed or voided there, so the source record and the books never disagree. Use the date range and search box to find entries by memo, number or account.

## 7. Reports

Open **Reports** and choose a report from the tabs. Every report can be filtered by date and, where it makes sense, by fund, entity and ministry. Every report has **Print or PDF**, **CSV** for a spreadsheet, and **Save to Obsidian**, which saves the report as a note in your vault so you have a permanent copy of what was reported on a given date, for example in board minutes.

The reports are:

- **Statement of Financial Position**: the balance sheet. What the organization owns, owes, and its net assets, as of a date.
- **Statement of Activities**: the income statement. Income and expenses for a period, which you can view by fund, by entity or for one ministry.
- **Trial Balance**: every account's debit or credit balance. The two columns must be equal, which proves the books are in balance.
- **Fund Balances**: how much each fund holds. This is how you show that restricted gifts have been kept for their purpose.
- **General Ledger**: every line posted to one account in a period, with a running balance. Use it to reconcile a bank account against the statement.
- **Ministries and Projects: Budget vs Actual**: each ministry's income and spending against its budget.
- **Giving Summary**: giving by fund, ministry and method for a period.
- **Receivables Aging** and **Payables Aging**: what is owed to you and by you, grouped by how long it has been outstanding.

With sub-corporations, every report can run for one entity or consolidated for all.

## 8. People

**People** is one directory for everyone the organization deals with: members, attenders, visitors, donors, customers, vendors and organizations. Click **Add person or organization** and record the name, type, membership status, household, envelope number, email, phone and address, member-since, baptism and birthday dates, roles and gifts (usher, choir, cook), the ministries the person serves in, and notes.

Filter the list by type, membership status or ministry, search by name, email, phone or household, and tick **Group by household** to see families together. **Print directory** produces a printable directory.

Click a person to see their page: lifetime giving by year, pledges and progress, offices held, and invoices and bills. A person who is a client, party or trust payee on a matter cannot be deleted, which protects the case records.

**Why it matters:** the same record serves pastoral care, giving statements, officer rosters, billing and case files, so you never maintain the same name in several lists.

## 9. Ministries and projects

Add any ministry, mission, project, department or enterprise (the kitchen and farm are set up to start). Give it a leader, a status, an entity, a main fund, an annual budget, start and end dates, a goal (for example "Raise $250,000 for the new fellowship hall") and a description.

Then tag journal lines, invoice and bill lines, and gifts with that ministry. Each ministry's page shows its income, spending and net for the year, how much of its budget has been used, gifts designated to it, the people who serve in it, its inventory, and its recent transactions, with a link to its full Statement of Activities.

**Why it matters:** leaders can see what their ministry brings in and spends without access to the whole ledger, and the board can see at once which ministries are over budget.

## 10. Kitchen and farm inventory

Track anything you count: pantry stock, kitchen supplies, seed, feed, eggs, harvests. Add an item with its location, the ministry or enterprise it belongs to, category, unit (lb, case, dozen, bale), unit cost, starting quantity and the level at which to reorder.

Use **+ In** when stock comes in (received, purchased, harvested, donated in, produced) and **− Out** when it goes out (used, served, sold, donated, spoiled). Use **Count** after a physical count; DRMA records the difference. Click an item to see its full history. Items at or below their reorder level are flagged here and on the dashboard. **Print count sheet** gives volunteers a sheet to count from.

**Why it matters:** you know what you have, what it is worth, and what is being used or lost, and the farm's harvests and the kitchen's use are recorded for the year-end report.

## 11. Officers and directors

Record the officers, directors, elders, deacons, trustees, staff and committee members of the church and of each sub-corporation, with the office, the body, the term start and end, and the resolution or meeting that elected or appointed them. When a term ends, enter the end date rather than deleting the record; **Show past terms** keeps the full history.

**Save roster to corporate kit** writes a dated Officers and Directors roster into the corporate kit as a note, ready for the minute book or for a bank or government office that asks who your officers are.

## 12. Matters

The **Cases** section of the sidebar manages every case, cause, estate or engagement you track, whether it is a court case, a probate or trust administration, an ecclesiastical cause, a tax matter or a transaction.

**Opening a matter.** Click **Matters → New matter**. Enter a title (for example "Estate of [DECEDENT]"), the kind, the status (open, pending or closed), the client, the responsible person, the hourly rate, the court or tribunal, the case or docket number and the date opened. If you have sub-corporations, choose which entity handles it. Add a description. Under **Parties**, add each party with a role (client, plaintiff, petitioner, defendant, respondent, appellant, appellee, counsel, opposing counsel, witness, judge, trustee, beneficiary or other), choosing the person from People or typing a name for someone not in the directory. DRMA numbers the matter for you (MAT-0001, MAT-0002 and so on).

**The matter page.** Click a matter to open its page. The left panel shows its details. The right panel shows four figures: hours recorded, the value of unbilled work, the amount owed on its invoices, and the money held in trust for it. The buttons across the top let you edit the matter, add time, add an expense, bill unbilled work, make a trust deposit and add a date to the calendar. The tabs below show:

- **Docket**: every filing, order, hearing and event in date order. Click **Add docket entry**, enter the date, the entry (for example "Petition for probate filed"), who filed it, and the document's file name or vault link.
- **Parties**: everyone in the matter and their role, with links to their People pages.
- **Time and expenses**: every entry on the matter, with totals.
- **Invoices**: every invoice for the matter, with its status and balance.
- **Trust ledger**: every deposit, disbursement and transfer for the matter, with a running balance.
- **Calendar**: every hearing, deadline and appointment for the matter.

**In Obsidian.** Each matter is a note in the Matters folder with its parties and docket written out as tables. Anything you write under a heading `## Notes` at the end of the note is kept when DRMA updates the note, so you can keep your own working notes, research links and strategy beside the record.

**Closing a matter.** Set the status to closed; the closed date is recorded. A matter with time, trust or calendar records cannot be deleted, only closed, so the history is never lost.

**Why it matters:** the file for each matter lives in one place, the docket is complete and in order, and anyone who takes over the matter can see its parties, history, money and deadlines at once.

## 13. Calendar

The calendar holds hearings, deadlines, filings, appointments and meetings. Click **New date**, enter the title, kind, date, start and end time (leave the time blank for an all-day deadline), the matter it belongs to, the location and notes. Tick **Done** when it is finished.

The calendar screen lists everything from today for the next ninety days, grouped by day. Change the dates, filter by matter, or tick **Show done** to see completed items. The next two weeks also appear on the dashboard.

**Download .ics** saves the whole calendar as a file that Outlook, Google Calendar, Apple Calendar and Thunderbird can import, so hearings and deadlines appear on your phone and in your usual calendar.

**Why it matters:** a missed deadline can lose a case. Keeping every date with its matter, on the dashboard and on your phone, guards against that.

## 14. Time and billing

**Recording time.** On a matter page click **Add time**, or use **Time and Billing → Add time**. Choose the matter, the date, describe the work performed, enter the hours (hundredths are allowed, so 1.25 or 0.1 both work) and who did it. Leave the rate blank to use the matter's rate, or the default rate in Settings if the matter has none. Untick **Billable** for internal work you want to record but not charge.

**Recording expenses.** Click **Add expense**, choose the matter and date, describe the expense (for example a filing fee or copying), and enter the amount.

**Billing.** On the matter page, click **Bill unbilled** and choose the invoice date. DRMA puts every billable entry that has not yet been billed onto one draft invoice to the client. Each time entry becomes a line with its date, who did the work, the description, the hours and the rate. Each expense becomes a line of its own. Time is posted to the professional fees income account and expenses to the reimbursed expenses account (both set in Settings). Review the draft, then post it like any invoice (Part 5).

Entries on an invoice show as billed and cannot be changed or deleted. If you void or delete the invoice, its entries become unbilled again automatically, so nothing is lost or billed twice.

The **Time and Billing** screen lists every entry, filtered by matter, date range and billed or unbilled, with totals of hours and amounts. **Export CSV** gives a spreadsheet for review or payroll.

**Why it matters:** time is recorded when the work is done, billed accurately in a single step, and posted to the same books as everything else, so fees appear in your financial statements without re-entry.

## 15. Client trust ledger

When you hold money that belongs to a client or beneficiary, for example a retainer paid in advance, settlement proceeds or estate funds, it must be kept separate from the organization's own money and accounted for client by client. The client trust ledger does this.

**How it is kept.** Trust money is held in a separate trust bank account (account 1050, Client Trust Account) and owed back to the clients through a liability account (account 2050, Client Trust Funds Held). Every trust transaction posts to both, so the money never appears as the organization's income. DRMA keeps a separate ledger for each matter.

**Recording a deposit.** On the matter page click **Trust deposit**, or open the **Trust ledger** tab and click **Deposit**. Enter the date, amount, memo and reference (such as a check number).

**Recording a disbursement.** Click **Disbursement**, choose who is paid, and enter the amount. DRMA refuses any disbursement larger than what that matter holds. One client's money can never be used for another.

**Paying earned fees from trust.** When you have billed a matter and posted the invoice, click **Transfer for earned fees**. Choose the invoice and the operating bank account that receives the money, and enter the amount. DRMA moves the money out of trust and records the payment on the invoice in one step. The transfer cannot exceed either the trust balance or the invoice balance.

**Correcting a mistake.** Any trust transaction can be voided from the matter's trust ledger. Voiding a deposit is refused if the money has already been spent. Voiding a transfer returns the money to trust and voids the invoice payment it made, so the invoice is owed again.

**Reconciliation.** Open **Client Trust Ledger** in the sidebar. Choose a date and, if you have it, enter the balance on your trust bank statement, then click **Reconcile**. DRMA compares four figures: the total of all the matter ledgers, the trust bank account in the books, the trust liability account, and the bank statement. If they all agree the page says **Reconciled**; if not, it says so and lists any matter with a negative balance. Below are the balance held for each matter and every trust transaction. Print this page each month as your record that the trust account was reconciled.

**Why it matters:** this three-way reconciliation is the standard test that trust money is intact and correctly attributed to each client. DRMA performs it in seconds, and its rules make the most serious errors (spending one client's money for another, or paying out more than is held) impossible.

## 16. Citator

The citator helps you check that the authorities cited in a document are still good law. It is a finding aid: it gathers the evidence and points you to the passages that matter, and you read them and record the conclusion.

**Setting it up.** Create a free account at courtlistener.com, copy your API token from your profile, and paste it in **Settings → CourtListener token**. Optionally set **Settings → Case management → Citator records folder** to the folder in your vault where records should be kept, for example your law library's citator records folder. Statutes are checked without a token.

**Checking a document.** Open **Citator**. Either give the path of a note in your vault, measured from the vault folder (for example `005. PEOPLE/56. TEACHERS AND INFLUENCERS/SEDM/POLICY DOCUMENT, U.C.C. REDEMPTION.md`), or paste the text. Click **Find citations**.

DRMA returns two lists.

**Case citations.** CourtListener, the Free Law Project's public library of American case law, identifies each case citation and shows the case name, date, parallel citations and where the citation appears in your text. Each row shows the lookup result: found, not in CourtListener, ambiguous (more than one case shares the citation), or reporter not recognized. Long documents are sent in parts. CourtListener looks up at most 60 citations a minute; if that limit is reached, DRMA keeps everything found so far and shows a **Continue** button to carry on after a minute.

Click **Check treatment** beside a case. DRMA counts the later opinions that cite it, finds those containing words such as overruled, abrogated, superseded or disapproved, reads each one, and shows the passages where the case is cited. Each passage is marked:

- **negative** when the sentence citing the case, or the next sentence, says it was overruled, abrogated, superseded or disapproved, or when the citation's history says it was reversed or vacated (rev'd, reversed by, vacated by);
- **caution** when the case was distinguished, criticized, questioned, limited or not followed, or when it was overruled or abrogated only "on other grounds", meaning it may remain good law on the point you cite it for;
- **positive** when it was followed, affirmed or relied on;
- **neutral** when the passage contains no signal words.

DRMA reads the sentence that cites the case, not the surrounding page, so a court saying "we reverse the judgment below" about the case before it is not mistaken for treatment of the case it cites. Even so, signal words are a guide, not a verdict. Read the passages, open the opinions, and confirm the case's history from the official reports.

**United States Code sections.** CourtListener does not look up statutes, so DRMA finds every U.S. Code section in your text itself, including lists such as "§§754 and 959(a)" and the U.S.C.A. form, and counts how often each is cited. Each section links to its official text through GovInfo, the Government Publishing Office's official site. Each is marked **positive law** or **non-positive**. Under 1 U.S.C. §204, the text of a positive law title is legal evidence of the law; the text of a non-positive title is only prima facie evidence, and where it differs from the Statutes at Large, the Statutes at Large prevail. For a non-positive title, check the wording against the enacting Act. Open each section and read its notes to confirm that it is current and whether it has been amended, repealed, transferred or renumbered.

**Saving a citator record.** After checking a case, fill in the form below the results: the proposition the case is cited for, where it is cited, its subsequent history from the official reports, your conclusion (good law, good law with caution, not good law, or pending review), who confirmed it, and your reason. For a statute, click **Record** beside it and enter its currency and history, the enacting Act for a non-positive title, your conclusion (in force, in force as amended, repealed, transferred or renumbered, or pending review) and who confirmed it. Any conclusion other than pending review requires the reviewer's name.

The record is saved as a note named "CITATOR RECORD, [authority]" in your citator folder. It sets out the authority, the date and method of the check, the evidence found, the passages, the history and the conclusion. Each record states that it was prepared from CourtListener and the official U.S. Code and is not a Shepard's or KeyCite report. The **Citator records** list on the screen shows every record with its signal, conclusion and reviewer.

**What it does not check.** Law reviews, *id.* and *supra* citations, state statutes, regulations, and treatises such as Blackstone are not looked up. English and other foreign cases are found only if CourtListener holds them. Check those by hand and record them in the same folder.

**Why it matters:** every authority relied on is checked and the check is written down, with the evidence and the name of the person who confirmed it. A successor can see exactly why each authority was trusted and when it was last verified.

## 17. Sub-corporations

Add an LLC, auxiliary, school, farm, DBA or trust with its short name, legal name, type, EIN, state and date of incorporation, parent organization, address, phone, email, website and logo. Each one becomes an entity in the ledger.

Every journal line, gift batch, invoice, bill and matter belongs to an entity. DRMA requires each entity's books to balance on their own; when one entity pays for another, record it through **Due From Related Entities** (1300) and **Due To Related Entities** (2400). Every report runs for one entity or consolidated. Invoices print on the issuing entity's letterhead, and each new entity gets its own folders in the corporate kit.

**Why it matters:** each entity keeps the separate books that its legal separateness requires, while you keep one system and can still see the whole.

## 18. Corporate kit

The corporate kit is the minute book and records cabinet: articles, bylaws, minutes, resolutions, tax letters, deeds, insurance policies, contracts.

**Adding documents.** Click **Upload files** or drag files onto the page. Each file is stored in the chosen folder with a companion note holding its title, category, date, tags and description; the note embeds the file, so Obsidian previews PDFs and images. Choose the category for uploads before you upload. Click **Edit** on a document to change its details or move it to another folder.

**Templates.** Click **New from template** to create Board Meeting Minutes, a Board Resolution, an Officers and Directors Roster or a Conflict of Interest Statement as a Markdown note in the right folder, ready to complete in Obsidian.

**Folders.** Add, rename, nest and delete folders on the left. **Export** saves the whole kit or one folder as a .zip with a CSV index of every document, which is what a bank, auditor or attorney usually asks for. **Import .zip** brings an existing kit in.

## 19. Chart of accounts and funds

**Chart of accounts.** Each account has a code, a name, a type (asset, liability, net assets, revenue or expense), a report group that controls subtotals on the statements, a role, and a description. Roles tell DRMA which account to use automatically: bank or cash accounts receive deposits; accounts receivable and payable are used by invoices and bills; the client trust bank account and client trust funds held are used by the trust ledger. Add, rename, regroup or deactivate accounts. An account with transactions cannot be deleted, only deactivated, which keeps the history intact.

**Funds.** Funds separate money by purpose and restriction. DRMA starts with the General Fund (unrestricted) and the Building, Missions and Benevolence funds (restricted). Add a fund for any restricted gift or campaign. Every journal line carries a fund, and the Fund Balances report shows how much each one holds.

**Why it matters:** donors who give for a purpose are entitled to know their gift was used for it. Funds, with the fund-balance option in Settings, make that demonstrable.

## 20. Import, export and backup

**Export to spreadsheet.** Download CSV files of people, gifts, ministries and projects, officers, inventory, sub-corporations, accounts, funds, journal lines, invoices and bills. Matters, time, trust transactions and the calendar have their own **Export CSV** buttons on their screens.

**Import from a spreadsheet.** Choose what to import (chart of accounts, funds, people, gift history, ministries and projects, or journal entries), choose the CSV file and click **Import**. **Download sample file** gives the exact column layout for each. DRMA reports how many rows were imported and lists any rows it could not use and why. Gift history from another church system can be imported this way.

**Full backup.** **Download backup** saves everything in DRMA's vault folder (books, cases, kit, logos and settings) as one .zip. **Restore from backup .zip** puts a backup back; before restoring, DRMA saves a safety copy of the current data to the Backups folder.

Because your records are files in your vault, your usual vault backup (Obsidian Sync, a cloud folder or a copy to another drive) also backs up DRMA.

## 21. Settings

- **Organization**: display name, legal name, EIN, address, phone, email and website.
- **Logos and color**: upload several logos and choose the one used on invoices, statements, reports and the sidebar; choose the accent color.
- **Invoices, bills and numbering**: prefixes and next numbers for invoices, bills, journal entries and giving batches; payment terms; currency symbol; the start of the fiscal year; whether every fund must balance within each journal entry; the giving statement wording; payment instructions and the footer printed on invoices.
- **Case management**: prefixes and next numbers for matters, time entries, trust transactions and calendar dates; the default hourly rate; the income accounts for fees and reimbursed expenses; the trust bank and trust liability accounts; the citator records folder; how many citing opinions the citator reads per check (1 to 50; more is thorough but slower); and the lists of matter kinds, party roles, calendar kinds and positive law titles of the U.S. Code. The positive law list was checked against the Office of the Law Revision Counsel on 28 November 2026 (27 titles); update it here if Congress enacts another title.
- **Categories**: transaction categories (for ministries or departments), document categories for the corporate kit, membership statuses, officer bodies and inventory locations.
- **CourtListener token**: saved in `config.json` beside the program, outside your vault, and never shown again on screen. Enter a new token to replace it or click **Remove**.
- **Obsidian vault**: the vault folder and the name of DRMA's folder inside it.

Click **Save settings** after changes; the token and vault have their own buttons.

## 22. Working in Obsidian alongside DRMA

DRMA's folder in your vault (called `Church CMS` for compatibility with earlier vaults) holds one note per record, organized as Accounts, Funds, Contacts, Giving, Pledges, Programs, Officers, Entities, Inventory, Journal, Invoices, Bills, Matters, Time, Trust, Calendar, Citator, Reports, Corporate Kit and Assets. Each note has its properties at the top and a readable summary below. Journal entries link to their accounts and funds, so an account's backlinks show its activity; matters link to their clients and parties.

DRMA re-reads the files on every screen, so a property you change in Obsidian appears in DRMA immediately. Take care with two things: do not edit journal lines by hand (DRMA trusts that each entry balances), and in matters, time entries and calendar notes keep your own writing under the `## Notes` heading, which DRMA preserves. The `Church CMS Home` note has tables of open invoices and recent entries that need the free Dataview community plugin; everything else works in plain Obsidian.

To give DRMA's folder another name, rename it in Obsidian with **Settings → Files and links → Automatically update internal links** turned on, then enter the new name in DRMA under **Settings → Obsidian vault → App folder inside the vault**.

## 23. Common questions and problems

**The browser says it cannot reach the page.** DRMA is not running. Start it again with the start file and keep its window open.

**A form will not save and nothing happens.** A required field is empty or a number is in the wrong form; the browser marks the field. Hours and money accept hundredths (1.25, 187.50).

**The date filled in is wrong.** DRMA uses the date on the computer it runs on. Check the computer's date and time zone.

**"Debits must equal credits".** Add or correct a line so that the totals match. If **Require every fund to balance** is on, each fund must also balance within the entry.

**I cannot delete a person, account, entity or matter.** It is used by other records (gifts, invoices, matters, transactions). Deactivate the account, close the matter, or leave the person in the directory; the history stays intact.

**I cannot void an invoice.** One of its payments came from the client trust ledger. Void that trust transfer first (Part 15), then void the invoice.

**The citator says to add a token, or that the token was refused.** Paste a current token from your CourtListener profile in Settings.

**The citator says the rate limit was reached.** CourtListener allows 60 citation lookups a minute. Wait a minute and click **Continue**.

**A case shows "not in CourtListener".** The case may be too old, unreported, from a court CourtListener does not hold, or cited incorrectly. Check the citation and look it up in the official reports.

**A statute link does not open the section I expected.** Check the citation in your text; a mistyped title or section number links to the wrong place. Repealed and renumbered sections may not appear at all, which is itself a sign that the citation needs checking.

## 24. Glossary

**Accrual basis**: income is recorded when earned and expenses when incurred, not when cash moves. An invoice is income when it is posted, not when it is paid.

**Citator**: a tool that lists the later authorities citing a case and how they treated it, used to confirm that a case is still good law. Shepard's and KeyCite are the commercial citators; DRMA's citator uses CourtListener's public data and records a human reviewer's conclusion.

**Docket**: the chronological record of filings, orders and events in a matter.

**Double-entry**: every transaction is recorded with equal debits and credits, so the books always balance and every figure can be traced.

**Entity**: a separate organization (such as an LLC or school) whose books are kept within DRMA's ledger but balance on their own.

**Fund**: a division of the books by purpose or restriction, so restricted gifts can be shown to have been used as the donor intended.

**Good law**: a case that has not been reversed, overruled or superseded on the point for which it is cited.

**Matter**: any case, cause, estate, trust administration or engagement tracked in DRMA.

**Net assets**: what remains when liabilities are subtracted from assets; the nonprofit equivalent of equity.

**Positive law title**: a title of the United States Code that Congress has enacted as a whole. Its text is legal evidence of the law (1 U.S.C. §204). A non-positive title is an editorial compilation; its text is prima facie evidence, and the Statutes at Large prevail where they differ.

**Posting**: recording a transaction in the ledger. Drafts are not in the books until posted.

**Prima facie evidence**: evidence accepted as correct unless shown otherwise.

**Three-way reconciliation**: the monthly test that the trust bank balance, the trust liability in the books and the sum of the individual client ledgers all agree, together with the bank statement.

**Trust account**: a bank account holding money that belongs to clients or beneficiaries, kept separate from the organization's own money.

**Void**: cancel a posted record while keeping it visible, so the audit trail is preserved.
