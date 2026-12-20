<p align="center"><img src="docs/drma-logo-crown.png" alt="DRMA™" width="180"></p>

# DRMA™ Improvements Log

A running record of what has changed in DRMA™ and what is planned next. Add an entry at the top of **Released** every time a change ships, and keep **Planned** in priority order.

Entry format: version, date, then what changed in plain language under Added, Changed, Fixed or Removed.

---

## Planned

Ranked by value to the church. Status: Planned, In progress, or Done (moved to Released).

| # | Improvement | Why it matters | Status |
|---|---|---|---|
| 1 | Bank reconciliation with bank statement CSV import | Confirms the books match the bank every month; the biggest remaining accounting gap | Done (2.2.0) |
| 2 | Password protection and automatic daily backups | Member and giving records are sensitive; protects against loss | Planned |
| 3 | Budgets by account and year-end close | Full annual budget against actuals; rolls each year into net assets | Done (2.2.0) |
| 4 | Recurring transactions | Monthly bills, rent and payroll entries post themselves | Planned |
| 5 | Attendance, events and volunteer scheduling | Service attendance, event sign-ups, kitchen meal counts | Volunteers (2.2.0), events with sign-ups and check-in (2.3.0) done; service attendance planned |
| 6 | Fixed assets and depreciation | Buildings, farm equipment and vehicles with depreciation schedules | Planned |
| 7 | Online giving import (Stripe, PayPal, Tithe.ly) | Brings online gifts in as giving batches without retyping | Planned |
| 8 | Email statements and invoices from the app | Sends giving statements and invoices directly | Email and texting added (2.3.0); statements and invoices next |
| 10 | Branded Android app for members | Events, giving, prayer requests and push notifications on members' phones | Done (2.3.0): members app plugin for WordPress; Android package made with PWABuilder |
| 9 | EULA acceptance screen on first run | Records that each user accepted the license agreement | Planned |

---

## Released

### 2.5.1 · 2026-12-02 (enterprise branch)

- Enterprise Administration: a form whose text is written in the vault (a Volume III note with its Form Reference line) opens New record with its own parts, sections, lines, tick-lists and tables, read from that note. Prepare document prints the note word for word with the entries written in. Forms not yet written keep the general fields.
- Kitchen: the kitchen's records are a sub-folder of the kit's permits folder, numbered from it: 6. MISC FORMS - PERMITS/6.1 KITCHEN with 6.1.1 RECIPES through 6.1.10 EQUIPMENT AND MAINTENANCE (enid, 7 December 2026). The kitchen LLC keeps its operating agreement, bylaws and the rest of its kit as usual. Records kept by the earlier version in 10. KITCHEN move to the matching folder when the app starts.
- Kitchen: the entity that runs the kitchen gets 10. KITCHEN with 101. RECIPES through 110. EQUIPMENT AND MAINTENANCE (approved 2 December 2026). The waste log, kitchen inventory, recipe, SOP and portion screens and templates open in their numbered folders.
- Tax Filings, Refund Claims: the TRCF page from redressright.me/TRCF.html in full, as on her site (calculator, form guidance, tax rates, legal requirements, interest refunds, 1099/1065 refunds, financial instruments), with Fill from the books. Her page's main script ends with a stray "});" that stops it loading in a browser, so on her site the Interest, 1099/1065 and Financial Instruments calculators do nothing; here that line is left out and every calculator works. Underneath, Forms 4466, 1120-X and 1139 line for line as printed (Rev. December 2025), filled from the books, saved to the entity's Tax Filings/Refund Claims folder.
- The app starts after every script has loaded, so the first screen never opens half-drawn.
- Working in: choose the church or one sub-corporation at the top of the menu. The menu, dashboard, journal, invoices, bills, reports, budgets, tax filings, compliance, officers and corporate kit then show that organization only, new records default to it, and the church's own screens (Giving, Events, Messages, Volunteers, Care Log, Sub-Corporations) leave a sub-corporation's menu.
- The menu's sections (Money, People and work, Cases, Organization) open and close like dropdowns and remember how you left them.
- Lists of records show as cards; officers as profile cards; Sub-Corporations as logo and name with a warning mark when something is overdue.
- Corporate Kit: one kit at a time. Choose the church or a sub-corporation from the Kit menu, then a folder from the Folder menu or its card; Add document and Folder menus hold upload, template, import, export and folder actions; a three-step guide shows where you are.
- The private health association, private membership association and publishing company kits keep their books in a tenth folder named after the entity, such as 10. PWA ACCOUNTS. Kit folders sort by number, so 10 follows 9.
- Kit structures follow the vault's 003. ENTITIES/31. CORPORATION KITS folder: the sole proprietor kit has all nine LLC folders, the nonprofit kit uses 31. FORMATION to 39. LEXICON, and new kit types Private health association, Private membership association and Publishing company.

### 2.5.0 · 2026-12-02 (enterprise branch)

- Enterprise Administration rebuilt from the enterprise expansion requirements: records on the 253 Volume III forms tied to organizations (including the church), officers, projects and posted transactions; memorandum amounts kept off the ledger; Prepare document fills the form's own Volume III wording from the records for editing before it is filed in the Corporate Kit; the six volume folders set up in the kit of the organization you choose.
- Demonstration vault (`npm run demo`): fictional multi-entity records and balanced example books in their own vault, settings file and port.
- Sub-Corporations: an entity can be Independent (no parent).
- Case management (matters, calendar, time and billing, client trust ledger, citator) merged in from main.
- Fixed: the earlier Enterprise Administration could not choose the main organization.

### 2.4.0 · 2026-10-15

- Officer Tasks: give tasks to officers and directors with due dates, priority, status and a running list of updates. Officers get each task by email and in the officers' team chat (Slack, Microsoft Teams, Discord or Google Chat), with a reminder the day before it is due and once if it becomes overdue. Open tasks due this week show on the Dashboard; tasks export to CSV.
- Messages: "Officers and directors" as a group to send to, "Also post it in the officers' chat", and "Only the officers' chat".
- Officers and Directors: a Slack member ID on each officer for @mentions, and a Give a task button.
- Task notes written into the vault (by the daily briefing or in Obsidian) marked notify_pending are sent to their officers by email and Slack on the next check, then marked sent. Officers can be named by id, email or office title.

### 2.3.0 · 2026-10-11

- Events Calendar: month and list views, weekly or monthly repeats, sign-ups with a limit on places, guests, reminders by text or email, check-in by QR scan or Member ID (walk-ins added), CSV of sign-ups, and publishing to a WordPress site with The Events Calendar plugin.
- Messages: texts (Twilio) and emails (the church's own mail server) to everyone, members, a ministry, a household, an event's sign-ups or chosen people, with first names filled in and a saved record of who each send reached.
- Birthday and anniversary wishes sent on the day, never twice, skipping anyone marked deceased or inactive. People get a wedding anniversary date and "no texts" and "no emails" choices.
- ID card export for IDCreator: members spreadsheet with photos and a Member ID column for the card's QR code.
- Members app: a WordPress plugin (DRMA Members App) for /app on the church site with news, events, prayer requests, giving and push notifications through OneSignal, plus everything the Android app needs (manifest, offline page, assetlinks.json). Messages can post news and send app notifications; app prayer requests come into the Care Log, matched by email or phone. Steps in docs/members-app.md.
- Dashboard shows the next two weeks' events, birthdays and anniversaries.
- Account details for texting, email and the website are kept in config.json on this computer, never in the vault.
- Church kit: new sub-folders 469. GRANTS, 478. PLANS AND PRESS, 479. NOTICES, 486. AGREEMENTS AND CONTRACTS and 487. MEETING AND REPORTING TEMPLATES. White papers stay in 007 / 71 / 7120; seals stay in 456.
- Tax Filings now uses the same font and colors as the rest of DRMA™, in light and dark mode. Forms, lines, dropdowns and math are unchanged.

### 2.2.0 · 2026-10-11

- Bank reconciliation: statement CSV import with automatic matching, one-click entries for fees and interest, monthly finish at a 0.00 difference, a reconciliation note with outstanding items, and a warning when an earlier cleared entry changes. Saved next to each set of books (the church's in 463 in a numbered vault).
- Volunteers: shifts with sign-ups and weekly repeats, hours served by person and ministry, and background check and safety training dates with expiry flags. Editing a person now keeps any extra properties on their note.
- Budgets for the whole books with budget vs actual by account, and a year-end close that locks the year and saves a closing note by fund.
- Receipts: photos or PDFs linked to journal entries and bills, kept next to the books.
- Audit log of every change (time, computer user, area, record) in monthly notes.
- Care Log: visits, calls, letters, counseling and prayer requests per person with follow-ups and a confidential flag, shown on each person's page.

### 2.1.1 · 2026-10-11

**Changed**
- Vaults organized in numbered sections (003. ENTITIES, 004. CHURCH RECORDS, 005. PEOPLE, 006. OPERATIONS) are used as they are: people go in 005, invoices and projects in 006, the church's books in 004 / 46, and each entity's books, inventory, payroll and employee files in its own corporate kit in 003. A new entity gets the kit folders for its type (LLC, corporation, sole proprietor, trust, association or order, nonprofit), copied from the vault's own kits. Kitchen folders are added only to the entity that runs the kitchen. Existing folders are never moved and notes are never written over.
- The church's kit in 004 gets numbered sub-folders in each of its nine folders (411 through 491), following the vault's own numbering and register names. The church's books go in 46 (463 accounts and ledgers, 464 giving and pledges, 465 payroll, 466 tax filings, 467 budgets and reports), minutes in 441, resolutions in 444, the officer roster in 432 and staff files in 434. Records an earlier version saved in 46 are moved into place on start.
- Every kit folder gets a `00. TOC, <FOLDER>.md` table of contents note linking its parent and sub-folders and listing its notes live (Obsidian embedded search). Existing TOC notes are kept.
- Tax Filings now opens with the tax filing tab copied from redressright.me/GAAP.html: the seven filing cards (Form 1120, 990/990-EZ, 1041, 1041-ES, 1040, 1040-ES, Schedule C) and each form's fields, labels, dropdowns, Calculate, Save Filing and Export Data, with her math unchanged. Saved filings go to the vault in Tax Filings/Saved Filings instead of the browser, so they survive a restart; subsidiaries and beneficiaries are saved with the filing. Fill from the books copies the ledger's figures for the chosen year and entity into the 1120, 990, 1041 and Schedule C fields. The every-line IRS worksheet is underneath, under Every IRS line (worksheet).
- The kitchen's screens moved off the main menu into Corporate Kit / Kitchen: the waste log opens in Waste Log, kitchen inventory in Inventory Management, and permit and certification reminders in Health Permits and Food Certification Cards. Waste still posts to the journal and lowers inventory. Each sub-corporation now has its own page with its own inventory; the farm's stock lives there. The main menu's Inventory covers the church's other stock.
- Inventory transfers between locations: the farm sends 10 lb of collards to the kitchen, and the kitchen goes up 10 while the farm goes down 10.
- Inventory posts to the accounts: every count, movement and transfer is a journal entry at quantity × unit cost (Kitchen Inventory 1410, Farm Inventory 1420, In-Kind Contributions 4050 are added). A transfer from the farm to the kitchen runs through Due From / Due To Related Entities.

**Fixed**
- Form 1041 on the GAAP filing forms: a simple trust's exemption is $300, as the IRS sets it (it was $100), and the 1041-ES exemption choices now read $100 complex trust, $300 simple trust, $600 estate.
- Tax worksheets now list every line of each IRS form, numbered and worded exactly as printed. Earlier worksheets skipped lines and grouped others. The account dropdowns offer every amount line on the form.

**Added**
- Form 1041, 1041-ES, 1040, 1040-ES and Schedule C worksheets, matching the GAAP tab's forms.
- Type or override a figure on any line, including beginning-of-year balances, check boxes and text entries. Typed figures are saved per year and entity in Tax Filings/Worksheets.
- Every remaining part, schedule and column: Form 990 heading and Parts II through VII and XII, Parts VIII and IX columns (B) through (D); 990-EZ heading and Parts III through VI; 990-T heading and Schedule A Parts III through XI with Part I's three columns; 1120 heading and Schedules C, J, K, L, M-1 and M-2; 1041 heading, Schedules A, B, G, I and J and Other Information; 1040 heading, dependents and signature blocks with Schedules 1, 2, 3, A, B, D, SE and 8812; Schedule C heading and Parts III through V.
- Schedule totals flow to the page-1 lines the form names (for example Schedule 1 line 10 to Form 1040 line 8).
- Closing net income on the 990 balance sheet splits between net assets with and without donor restrictions by fund.
- Option to hide empty lines.

### 2.1.0 · 2026-10-11

**Added**
- The app is now named DRMA™, with the DRMA™ app icon. Copyright and trademarks belong to Ordo Lux Publishing.
- Headshots, Member IDs, mobile numbers and click-to-email and click-to-call for members and officers. Member IDs are assigned automatically and can be edited.
- Corporate logos, contact person, email and phone for sub-corporations, with click-to-email and click-to-call.
- Kitchen folders in the corporate kit: SOPs, Recipes, Inventory Management, Waste Log, Portion Controls, and Health Permits and Food Certification Cards, with kitchen templates.
- Kitchen waste log that posts each loss to the journal (Food Waste and Spoilage) and reduces inventory.
- Payroll: employees, ministers and contractors, pay runs posted to the journal, and 941, W-2 and 1099-NEC worksheets.
- Tax Filings: Form 990, 990-EZ, 990-T and 1120 worksheets from the ledger, with filing records.
- Compliance calendar with annual, quarterly and monthly reminders that add to Thunderbird, Outlook, Apple Calendar or Google Calendar, plus email reminders and a dashboard list.
- New starter accounts for payroll liabilities, clergy housing, contract labor, kitchen and farm, food waste and project costs.

**Changed**
- New vaults use a `DRMA` folder. Existing vaults keep their `Church CMS` folder and upgrade automatically.

### 2.0.1 · 2026-10-11

**Added**
- End User License Agreement (`EULA.md`) with confidentiality (NDA) and binding arbitration terms.
- This improvements log.

**Changed**
- README now covers downloading from GitHub, updating, the code layout and licensing.
- Package marked proprietary (was MIT) to match the EULA.

### 2.0.0 · 2026-10-10

**Added**
- People: one directory for members, attenders, visitors, donors, customers, vendors and organizations, with households, membership status, envelope numbers, key dates, roles and the ministries each person serves in. Person page with lifetime giving, pledges, offices held, invoices and bills.
- Giving: deposit batches with envelope-number lookup, gifts split by fund and ministry, non-deductible gifts, printable deposit report, posting to the books.
- Pledges and campaigns with progress tracking.
- Year-end giving statements for one donor or everyone, with editable IRS acknowledgment wording.
- Ministries, missions, projects, departments and enterprises (kitchen and farm included) with leaders, budgets, goals and a budget vs actual page.
- Officers and directors for the church and each sub-corporation, with terms and one-click roster export to the corporate kit.
- Sub-corporations as separate entities in one ledger, each balancing on its own, with entity letterhead on invoices and reports, plus their own corporate kit folders.
- Kitchen and farm inventory with locations, movements, physical counts, low-stock alerts and a printable count sheet.
- Reports: Ministries and Projects budget vs actual, Giving Summary, and entity and program filters on all ledger reports.
- New starter accounts: Due From and Due To Related Entities, Inventory, Kitchen and Farm sales, Kitchen and Farm supplies, Project Costs.
- CSV import for people, gift history and ministries. CSV export for people, gifts, ministries, officers, inventory and sub-corporations.

**Changed**
- Contacts became People, with many more fields.
- Each fund now names the revenue account its gifts post to.
- Vaults from version 1 upgrade automatically the first time they open, without changing existing records.

**Fixed**
- Imported people now link to their ministries by name.

### 1.0.0 · 2026-10-10

**Added**
- Double-entry, accrual-basis journal with fund tracking and categories; voiding instead of deleting.
- Chart of accounts for churches, fully editable, with report groups and special roles (bank, receivable, payable).
- Funds (restricted and unrestricted).
- Invoices and bills that post to receivables and payables, partial payments, printable invoices with logo.
- Reports: Statement of Financial Position, Statement of Activities, Trial Balance, Fund Balances, General Ledger, Receivables and Payables Aging; print, CSV and save to Obsidian.
- Corporate kit: folders, uploads with properties, templates for minutes, resolutions, rosters and conflict-of-interest statements, zip import and export.
- Settings: organization details, multiple logos, accent color, numbering, terms, categories.
- CSV import and export, full backup and restore.
- All records stored as Markdown notes with properties in an Obsidian vault.

**Fixed**
- Journal entry memo was not saved.
- Two contacts with the same name overwrote each other.
- Typed settings were lost when a logo was uploaded.
