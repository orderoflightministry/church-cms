<p align="center"><img src="docs/drma-logo-crown.png" alt="DRMA™" width="220"></p>

# DRMA™

Version 2.1 · Proprietary software of Ordo Lux Publishing. Use is governed by the [End User License Agreement](EULA.md). · [Improvements log](IMPROVEMENTS.md)

DRMA™ is a complete business management system for churches and ministries. It keeps the books with double-entry, accrual-basis accounting and fund tracking; manages members, giving, pledges and giving statements; tracks ministries, missions, projects and enterprises like a kitchen or farm against their budgets; keeps officer and director rosters; runs sub-corporations as separate entities in one set of books; counts kitchen and farm inventory; creates invoices and bills; and stores your corporate kit (articles, bylaws, minutes, resolutions, tax letters). Everything is saved as Markdown notes inside your Obsidian vault, so you can open, search, link and back up your records in Obsidian.

It runs on your own computer. Nothing is sent anywhere.

## Start it

1. Install Node.js 18 or newer from https://nodejs.org (the LTS download).
2. Get the app. On GitHub, click the green **Code** button, then **Download ZIP**. Unzip it somewhere permanent, such as your Documents folder.
3. Start the app:
   - Mac: double-click `start-mac.command` (the first time, right-click it and choose Open).
   - Windows: double-click `start-windows.bat`.
   - Or, in a terminal in this folder: `node server.js`
4. Open http://localhost:4580 in your browser.
5. Go to **Settings → Obsidian vault**, paste the full path of your vault folder (for example `/Users/you/Documents/MyVault` or `C:\Users\you\Documents\MyVault`) and click **Use this vault**.

Until you choose a vault, the app uses a `Demo Vault` folder next to `server.js`, which you can open in Obsidian with "Open folder as vault" to try things out. To see the app filled with fictional example records, run `npm run demo` instead (see Demonstration vault below).

## What's in it

**Guides** (Guides): step-by-step instruction guides for each area, one numbered business activity at a time, with a Guide button on each screen that opens its own guide.

**Accounting (double-entry, accrual basis)**
- Journal entries with any number of lines. Debits must equal credits before an entry saves. Optionally require each fund to balance too (Settings).
- Every line carries an account, a fund and an optional category (ministry or department).
- Invoices post to Accounts Receivable when issued and payments clear them later. Bills post to Accounts Payable the same way. That is what makes it accrual: income and expenses are recorded when earned or incurred, not when cash moves.
- Posted entries are never deleted. Voiding keeps an audit trail, and voiding an invoice or bill voids its entries and payments.
- **Budgets and year-end** (Money → Budgets and Year-End): an annual budget for every revenue and expense account (start from last year's actuals, or actuals plus 3%), saved as a note per fiscal year and entity. Budget vs actual shows the budget for the period (spread by month), the actual, the variance (positive is favorable) and the percent used. Closing a fiscal year locks it: nothing dated in it can be added, edited or voided until it is reopened, and a closing note records the year's results by fund.
- **Receipts** (Money → Receipts): add a photo or PDF of each receipt (a phone camera works) and link it to its journal entry or bill. The file is kept next to the books with a note that shows it in Obsidian; each entry and bill lists its receipts, and receipts not yet linked are flagged.
- **Audit log** (Audit Log): every change made in the app, with the time, the computer user, the area and the record, in monthly notes in the app folder that are only ever added to.
- **Bank reconciliation** (Money → Bank Reconciliation): enter the statement's ending date and balance, import the bank's CSV download, and tick what cleared. Statement lines with the same amount within ten days are matched for you; anything missing from the books (fees, interest, automatic payments) is added to the journal in one click. A month is finished when the difference is 0.00, and each reconciliation is saved as a note with its outstanding items. Only the latest month can be reopened, and a warning shows if an entry cleared in an earlier month was later changed or voided.

**People and membership**
- Every member and officer has a Member ID (assigned automatically, editable), a headshot, email, phone and mobile. Click an email address to write to them in your default mail program (Thunderbird, Outlook, or Gmail if your browser handles email links); click a phone number to call with your computer's calling app or your phone.
- One directory for members, attenders, visitors, donors, customers, vendors and organizations, with households, membership status, envelope numbers, member-since, baptism and birthday dates, roles, and the ministries each person serves in. Filter, group by household and print the directory.
- Each person's page shows lifetime giving by year, pledges, offices held, invoices and bills.
- **Events Calendar** (People and work → Events Calendar): a month calendar and a list of services, classes, meetings and gatherings, repeating weekly or monthly if you like. Turn on sign-ups (with a limit on places if needed), sign up members or guests, and send everyone registered a reminder by text or email. On the day, check people in by scanning the QR code on their ID card (any USB or Bluetooth scanner works) or typing their Member ID; walk-ins are added as they arrive. Events can also be put on your WordPress site's calendar (The Events Calendar plugin). In a numbered vault events are saved in `006 / CALENDARS / Events`.
- **Messages** (People and work → Messages): send a text or email to everyone, members, a ministry, a household, an event's sign-ups or people you choose, with each person's first name filled in. Birthday and anniversary wishes go out on the day automatically (add an anniversary on each person's record), and each send is saved with who it reached. People marked "no texts" or "no emails" are always skipped. Texts go through a Twilio account; emails go through the church's own mailbox (Gmail, Outlook or your web host). Set both up in Messages → Set up.
- **Members app and Android app**: the DRMA Members App plugin (`wordpress/drma-members`) puts a members app on your WordPress site at `/app`, with news, events, prayer requests, giving and push notifications (through OneSignal). It installs on phones and is what the Android app opens. DRMA™ posts news and sends notifications to it from Messages, and its prayer requests come into the Care Log. Setup and the Android app steps are in [docs/members-app.md](docs/members-app.md).
- **Officer Tasks** (People and work → Officer Tasks): give a task to one or more officers or directors with a due date and priority, follow it as Open, In progress, Waiting, Done or Cancelled, and keep a running list of updates on the task. Each officer gets the task by email, and it is posted in the officers' team chat: **Slack** (the free plan works), Microsoft Teams, Discord or Google Chat, through a webhook set up in Messages → Set up → Officers' chat. Add an officer's Slack member ID on their record so posts @mention them. A reminder goes out the day before a task is due and once more if it becomes overdue. Messages can also go to **Officers and directors** as a group, and be posted in the officers' chat. Tasks are saved as notes in the DRMA folder under Officer Tasks. A task note added there from Obsidian or by Claude's daily briefing, with `notify_pending: true` and `drma: Officer Tasks` in its properties, is sent to its officers at the next check (every 15 minutes while DRMA™ is open); officers can be named by record id, email or office title.
- **ID cards** (People → ID cards): downloads a spreadsheet of members with their photos and Member IDs, ready to import into IDCreator or another badge maker. Put a QR code on the card design that reads the Member ID column, and the card works for event check-in.
- **Care Log** (People and work → Care Log): visits, phone calls, letters, counseling, hospital visits and prayer requests, each a dated note linked to the person, with follow-up dates (overdue ones are flagged) and a confidential flag. Each person's page shows their contact history. In a numbered vault these are saved in `004 / 43 / 437. PASTORAL CARE`; keep that folder confidential.
- **Volunteers** (People and work → Volunteers): shifts with a role, time, ministry, location and how many people are needed, repeated weekly if you like. Sign people up, print the sign-up sheet, then record who served and their hours. Track each volunteer's background check and safety training with expiry dates (expiring and missing ones are flagged), and see hours by person and by ministry for the year, with a CSV download. In a numbered vault shifts are saved in `004 / 43 / 435. VOLUNTEERS / Shifts`.

**Giving**
- Enter each Sunday or deposit as a batch: type an envelope number to fill in the donor, split gifts across funds and ministries, and mark gifts that are not tax deductible. Posting a batch records the deposit in the books.
- Printable deposit report for counters.
- Pledges and campaigns with progress toward each pledge.
- Year-end giving statements for one donor or everyone, with your own IRS acknowledgment wording, ready to print or save as PDF.

**Ministries, missions, projects and enterprises**
- Add any ministry, mission, project, department or enterprise (the kitchen and farm are set up to start). Give it a leader, budget, dates, goal and entity.
- Tag journal lines, invoices, bills and gifts with it, then see income, spending and budget used, the people serving, its inventory and its transactions.

**Officers and directors**
- Each officer shows a headshot, Member ID, email and phone (from People, or entered on the officer if they aren't in People), with click-to-email and click-to-call.
- Current and past officers, directors, elders, deacons, trustees and staff for the church and each sub-corporation, with terms and the resolution that elected them. Save the roster into the corporate kit with one click.

**Sub-corporations**
- Add LLCs, auxiliaries, schools or DBAs with their own corporate logo, legal name, EIN, contact person, email, phone and address. Every transaction line belongs to an entity, each entity's books must balance on their own (use Due From 1300 and Due To 2400 between entities), and every report runs for one entity or consolidated. Invoices print with the issuing entity's letterhead. Each new entity gets its own corporate kit folders.

**Inventory**
- The kitchen's inventory is in Corporate Kit / Kitchen / Inventory Management. Each sub-corporation, such as the farm, has its own page under Sub-Corporations with its own inventory. The church's other stock (office, storage) is under Inventory on the main menu.
- Inventory is kept on the books. Each item has an inventory account (Kitchen Inventory 1410, Farm Inventory 1420, or Inventory 1400) and a cost account. Stock coming in is debited to inventory and credited to the cost account (In-Kind Contributions 4050 for donated food); stock used, served, sold or donated out goes back to the cost account; spoilage goes to Food Waste and Spoilage; a count posts the difference. Stock already on hand when you upgrade is put on the books once against Opening Balance Equity.
- Transfer stock between locations: when the farm brings 10 lb of collards to the kitchen, the kitchen goes up 10 and the farm goes down 10, and both histories show the transfer. Its value moves from Farm Inventory to Kitchen Inventory, through Due From and Due To Related Entities so each corporation's books stay balanced. Use Receive from farm in the kitchen, or Transfer on a farm item.
- Items by location with units, cost, reorder level and a full history of what came in (received, purchased, harvested, donated) and went out (used, served, sold, donated, spoiled). Physical counts, low-stock alerts on the dashboard and a printable count sheet.

**Kitchen waste log** (in Corporate Kit / Kitchen / Waste Log)
- Record what was lost: "Wednesday we lost 6 lb of chicken, worth $110." Saving it posts a journal entry that moves the $110 from Kitchen Food and Supplies (5500) to Food Waste and Spoilage (5530), so the loss shows on your reports. Pick an inventory item and its count goes down as spoiled. Voiding reverses both. Totals by reason and item; the accounts are set in Settings.

**Payroll** (modeled on the payroll tab at redressright.me/GAAP.html, built into the ledger)
- Employees, ministers and 1099 contractors with pay rate, schedule, W-4 withholding, contact details and the account, fund and program their wages charge.
- Pay runs work out gross pay, Social Security and Medicare (with the wage base and Additional Medicare), federal and state withholding, and net pay. Ministers get no FICA withholding and their housing allowance is tracked separately. Posting books wages, employer taxes, payroll liabilities and net pay in one journal entry.
- Quarterly Form 941 worksheet, year-end W-2 worksheet and 1099-NEC worksheet with the reporting threshold.

**Tax filings** (copied from the tax filing tab at redressright.me/GAAP.html)
- The GAAP tab's seven filing forms, as on her page: Form 1120 (consolidated, with subsidiaries), 990/990-EZ, 1041 (with beneficiaries), 1041-ES and 1040-ES (quarterly schedules), 1040 and Schedule C (with home office). Calculate, Save Filing and Export Data work as on her page; saved filings are kept in Tax Filings/Saved Filings. Fill from the books puts the ledger's figures for a year and entity into the 1120, 990, 1041 and Schedule C fields.
- Form 990, 990-EZ, 990-T with Schedule A (unrelated business income from the kitchen and farm), 1120 (for-profit subsidiaries), 1041, 1041-ES, 1040, 1040-ES and Schedule C worksheets built from your ledger for any year and entity. Every part, schedule, question and column of each form appears, numbered and worded as printed on the IRS form: for example the 990's Parts I through XII with Part VIII and IX columns (A) through (D), the 1120's Schedules C, J, K, L, M-1 and M-2, the 1041's Schedules A, B, G, I and J, and the 1040's Schedules 1, 2, 3, A, B, D, SE and 8812. Schedule totals flow to the page-1 lines the form names. Net assets on the 990 balance sheet split between with and without donor restrictions by fund. Each account goes to a form line by default and you can move any account to any amount line. You can type or override any figure, including beginning-of-year balances; typed figures are saved in Tax Filings/Worksheets.
- Save a dated copy to the Tax Filings folder and track prepared, filed and accepted status with the confirmation number. Worksheets are for you or your tax preparer to review; they are not filed returns.

**Compliance calendar**
- Annual, semiannual, quarterly, monthly and one-time reminders: Form 941, W-2 and 1099 deadlines, 990-T, state annual reports, sales tax, the housing allowance resolution, board elections, conflict-of-interest statements, insurance, the kitchen health permit and food certification cards. Edit or add your own.
- **Add all to my calendar** downloads a calendar file (.ics) that Thunderbird, Outlook and Apple Calendar open directly and Google Calendar imports. Each item repeats on its schedule with an alert ahead of time and on the day. Each row also has Google, Outlook.com and Email links. Upcoming and overdue items show on the dashboard.
**Case management**
- Matters: every case, cause, estate or engagement gets a number, kind, status, court or tribunal, case number, client, responsible person, hourly rate and a list of parties drawn from People (or typed in). Each matter keeps a docket of filings, orders and hearings in date order. Anything you write under "## Notes" in a matter's note in Obsidian is kept when the app updates the note.
- Calendar: hearings, deadlines, filings and appointments, tied to matters, on the dashboard for the next two weeks and downloadable as an .ics file for Outlook, Google, Apple or Thunderbird calendars.
- Time and billing: record time (hours and rate; the rate defaults to the matter's) and expenses against a matter. "Bill unbilled" puts every billable, unbilled entry on one draft invoice to the client, which you review and post like any invoice. Voiding or deleting that invoice frees the entries to bill again.
- Client trust ledger: deposits, disbursements and transfers of earned fees are kept for each matter (any of them can be voided; voiding a transfer returns the money to trust and makes the invoice owed again) and posted to a trust bank account and a trust liability account. A disbursement or transfer can never exceed what the matter holds. A transfer pays the client's invoice into your operating account. The reconciliation page compares the matter ledgers, the trust bank account, the trust liability account and, if you enter it, the bank statement.
- Citator: checks the case citations in pasted text or any note in the vault against CourtListener (Free Law Project). It identifies each case, counts the later opinions that cite it, finds those with words such as overruled, abrogated or distinguished near the citation, and shows the passages. You read them and save a citator record note with your conclusion and the reviewer's name. Long notes are checked in parts; if CourtListener's limit of 60 citations a minute is reached, the app keeps what it found and offers Continue. Treatment is read from the sentence that cites the case and the one after it, so "we reverse the judgment below" in another sentence is not mistaken for treatment of the cited case; "overruled on other grounds" is marked as caution. The citator also lists every United States Code section in the text (CourtListener does not look up statutes), links each to its official text through GovInfo, and marks whether its title is positive law (legal evidence of the law) or not (prima facie evidence, where the Statutes at Large prevail), under 1 U.S.C. §204; statute records note the enacting Act for non-positive titles. Statutes are checked without a CourtListener token. It is not a Shepard's or KeyCite report, and each record says so. Law reviews, id. and supra citations are not looked up.

**Reports** (print or save as PDF, download CSV, or save as a note in your vault)
- Statement of Financial Position (balance sheet), Statement of Activities (income statement) by fund, program and entity, Trial Balance, Fund Balances, General Ledger, Ministries and Projects budget vs actual, Giving Summary, Receivables Aging and Payables Aging. Filter by date range, fund, entity and program.

**Customization**
- Chart of accounts: add, rename, regroup or deactivate accounts. Report groups control subtotals. A starter church chart of accounts is included.
- Funds: add restricted or unrestricted funds (General, Building, Missions and Benevolence are included).
- Categories for transactions and for documents.
- Logos: upload several and pick the one used on invoices, reports and the sidebar. Choose an accent color.
- Organization details, invoice and bill numbering, payment terms, currency symbol, fiscal year start, payment instructions and invoice footer.
- Corporate kit folders: add, rename, nest and delete.

**Corporate kit**
- Upload any file (PDF, Word, images) by button or drag and drop. Each file gets a companion note with title, category, date, tags and description that embeds the file, so Obsidian previews it.
- Create Board Meeting Minutes, Board Resolutions, an Officers and Directors roster or a Conflict of Interest statement from templates as Markdown notes.
- A Kitchen folder with SOPs, Recipes, Inventory Management, Waste Log, Portion Controls, and Health Permits and Food Certification Cards. The kitchen's working screens open inside their folders: the waste log in Waste Log, live kitchen counts in Inventory Management, and the permit and certification reminders in Health Permits and Food Certification Cards. They post to the books exactly as before. The folder also has templates for an SOP, a recipe card with costing, a portion control chart, an inventory count sheet and a permit or certification record.
- Export the whole kit or one folder as a .zip with a CSV index. Import a .zip to bring a kit in.

**Import and export**
- CSV export of people, gifts, ministries and projects, officers, inventory, waste log, employees, payroll, compliance calendar, sub-corporations, accounts, funds, journal lines, invoices, bills, matters, time entries, trust transactions and the case calendar.
- CSV import of people, gift history from another church system, ministries and projects, accounts, funds and journal entries (sample files are on the Import and Export page).
- Full backup to .zip and restore from .zip.

**Enterprise Administration** (Organization → Enterprise Administration)
- Records on the Master Instrument's forms and registers (Volume III, 253 forms in the catalog). Each record names the organization, the project, the counterparty, the officers or authorized representatives acting and the journal entries, invoices and bills it concerns, plus the governing articles and schedules and the supporting evidence.
- Memorandum amounts (internal service valuations, projected liabilities, hypothetical credits) are kept on the record and totalled on their own tab. They never post to the journal, reports or statements. A record points to transactions posted the normal way, so nothing is recognized twice.
- Records are never overwritten: each change is a new revision with a fingerprint (SHA-256) of its content and of the revision before it, so a later edit made outside the app is detected.
- **Prepare document** takes the form's own wording from Volume III in the Corporate Kit, fills in what the records answer for certain (organization, enterprise reference, revision, project, transaction numbers and dates, service provider, evidence, preparation date), leaves every other line blank for the preparer, and lets you edit it before it is saved to the kit. Saving never signs, adopts or amends anything.
- **The six volumes** tab sets up the folders Volume I — Principal Instrument through Volume VI — Permanent Operational Records in the Corporate Kit of the organization you choose, and lists each document's ID, version, status and whether it has been adopted.

**Demonstration vault**
- `npm run demo` opens DRMA™ at http://localhost:4581 on a separate `DRMA Demonstration Vault` with fictional organizations (a California sole proprietorship, a corporation, an independent institution and the church as the ecclesiastical organization), customers, vendors, professional service providers, officers, research projects, property and balanced example books: a capital contribution, an expense paid personally by the proprietor, equipment bought with financing, an accrued legal fee settled by a promissory note and paid in part, research costs, receivables, payables and a finished bank reconciliation. Every screen says it is a demonstration. It has its own settings file (`config.demo.json`), will not open any other vault, sends no messages, and enters no tax identification numbers.

## How it uses your vault

```
<your vault>/DRMA/
  DRMA Home.md      links and Dataview tables of open invoices and recent entries
  Settings/Organization.md
  Accounts/1000 Operating Checking.md ...
  Funds/General Fund.md ...
  Contacts/               people and organizations (with Member IDs)
  Giving/2026/GB-0001.md  deposit batches
  Pledges/
  Programs/               ministries, missions, projects, kitchen, farm
  Officers/
  Entities/               sub-corporations
  Inventory/Kitchen/ ...
  Journal/2026/JE-000001.md ...
  Invoices/INV-0001.md ...
  Bills/
  Payroll/Employees/  Payroll/Runs/2026/PR-0001.md
  Tax Filings/2026/       saved tax worksheets and filing status
  Tax Filings/Saved Filings/  filings saved from the GAAP filing forms
  Compliance/             one note per reminder
  Matters/                cases and causes, with parties and docket
  Time/2026/TE-0001.md    time and expense entries
  Trust/2026/TR-0001.md   client trust transactions
  Calendar/2026/          hearings, deadlines and appointments
  Citator/                citator records (or the folder chosen in Settings)
  Reports/                saved reports
  Corporate Kit/<folders>/
  Corporate Kit/Kitchen/  SOPs, Recipes, Inventory Management, Waste Log, Portion Controls,
                          Health Permits and Food Certification Cards
  Assets/Logos/           your logos and corporate logos
  Assets/Photos/          headshots
```

Each record is a note with properties at the top (YAML frontmatter) and a readable summary below. Journal entries link to their accounts and funds, so an account's backlinks pane shows its activity. The app re-reads the files on every page, so changes you make to properties in Obsidian appear in the app. The Home note's tables need the free Dataview community plugin; everything else works in plain Obsidian.

Vaults created by an earlier version are upgraded automatically the first time this version opens them: new folders, accounts and settings are added, people get Member IDs, the case folders and the accounts 1050 Client Trust Account, 2050 Client Trust Funds Held, 4450 Professional Service Fees and 4460 Reimbursed Matter Expenses are added if missing, and nothing you entered is changed. A vault that already has a `Church CMS` folder keeps using it.

Be careful editing journal lines by hand in Obsidian: the app trusts that each entry's debits equal its credits.

### A vault organized in numbered sections

If your vault already has numbered sections (`003. ENTITIES`, `004. CHURCH RECORDS`, `005. PEOPLE`, `006. OPERATIONS`), the app saves into them instead of making its own folder. You can also choose this under **Settings → Obsidian vault → Layout**.

| Record | Where it goes |
|---|---|
| People and members | `005. PEOPLE/54. MEMBERS AND AFFILIATES` |
| Officers and board members | `005. PEOPLE/53. OFFICERS AND BOARD MEMBERS` |
| Invoices and bills | `006. OPERATIONS/67. INVOICES/Invoices` and `/Bills` |
| Ministries and projects | `006. OPERATIONS/Projects` |
| The church's journal, chart of accounts and funds | `004. CHURCH RECORDS/46. PERMITS, LICENSES AND TAXES/463. ACCOUNTS AND LEDGERS` |
| The church's giving and pledges, payroll, tax filings, and budgets and reports | `46/464`, `46/465`, `46/466`, `46/467` |
| The church's minutes and resolutions | `44. MINUTES/441. BOARD AND COUNCIL`, `44/444. RESOLUTIONS AND DECREES` |
| The church's officer roster and staff files | `43. GOVERNANCE/432. OFFICERS AND BOARD`, `43/434. STAFF AND EMPLOYEES` |
| A new entity | `003. ENTITIES/<TYPE>/<NAME>`, with its note `<NAME>.md` beside the folder |
| An entity's journal, tax filings and payroll | its accounting folder (`8. TAXES AND ACCOUNTING` for an LLC, corporation or sole proprietor; `6. REPORTING` for a trust; `6. ADMINISTRATION` for an association or order) |
| An entity's inventory | its assets folder (`7. ASSETS AND RECORDS` for an LLC) |
| Employee files | its contracts folder (`9. CONTRACTS AND AGREEMENTS` for an LLC) |
| Kitchen SOPs, recipes, inventory management, waste log and portion controls | the `KITCHEN` folder of the one entity marked **Runs a kitchen** |
| Kitchen permits, food safety cards and health inspections | that entity's permits folder (`6. MISC FORMS - PERMITS` for an LLC) |
| Settings, compliance calendar, logos and backups | `006. OPERATIONS/DRMA` |

Every new corporation gets its own folder in `003. ENTITIES`, with kit folders that follow its type: LLC, corporation, sole proprietor, trust, association or order, or nonprofit (a nonprofit uses the LLC's nine folders, 1. FORMATION AND CHARTER through 9. CONTRACTS AND AGREEMENTS). To use a folder you already have, put its path in **Folder in the vault** when you add the entity; missing kit folders are added and nothing there is moved. The Corporate Kit screen shows the church's kit (`004. CHURCH RECORDS`) and each entity's kit under its name.

The church's kit keeps the nine folders 41 to 49 and adds numbered sub-folders inside each one (411. CHARTER AND ARTICLES through 491. ECCLESIASTICAL TERMS): registers for baptisms, marriages, burials and members in 45, liturgies, prayers, sermons and hymns in 47, and the church's books in 46. It also has 469. GRANTS (in 46), 478. PLANS AND PRESS and 479. NOTICES (in 47), and 486. AGREEMENTS AND CONTRACTS and 487. MEETING AND REPORTING TEMPLATES (in 48). Missing sub-folders are added when the app starts; your own notes stay where they are. Church records saved by an earlier version in `46` (Journal, Accounts, Funds and so on) are moved into the new sub-folders.

Every kit folder, the church's and each entity's, gets a table of contents note named the vault's way (`00. TOC, FORMATION.md`). It links up to its parent folder's TOC and down to each sub-folder's, and lists the notes inside with Obsidian's built-in embedded search, so it stays current without plugins. A folder that already has a TOC note keeps it; the app never writes over one.

The folders are shared with your own notes, so the app only reads notes it wrote, which carry `drma: <kind of record>` in their properties. It never writes over a note it did not make; if a name is taken it adds a number. Backups include the app folder and every note the app keeps in the vault's sections.

## Email and phone links

Clicking an email address opens a new message in whatever your computer uses for email links. To choose:

- **Thunderbird or Outlook (desktop):** set it as the default email app (Windows: Settings › Apps › Default apps › Email; Mac: Mail › Settings › General › Default email reader).
- **Gmail:** open Gmail in Chrome or Edge, click the handler icon at the right of the address bar and choose Allow. Firefox: Settings › Applications › mailto › Use Gmail.

Phone numbers open your default calling app (FaceTime or Phone Link, Skype, or a softphone), which can hand the call to your phone.

## Updating to a new version

Download the new version and replace the app folder with it. Your records stay in your vault, so nothing is lost. If a new version needs new folders or settings, it adds them the first time it opens your vault and leaves your data as it was. See the [improvements log](IMPROVEMENTS.md) for what changed.

## Settings file

`config.json` (created when you choose a vault) remembers the vault path, the texting, email and website accounts from Messages → Set up, and your CourtListener API token once you add it in Settings. It stays on this computer: it is not in your vault, not in backups and not in the download. You can also set `VAULT=/path/to/vault` and `PORT=4580` and `COURTLISTENER_TOKEN=...` as environment variables.

## Citator setup

1. Create a free account at https://www.courtlistener.com and copy the API token from your profile.
2. In the app, go to **Settings → CourtListener token**, paste it and click **Save token**.
3. Optionally set **Settings → Case management → Citator records folder** to a folder in your vault (for example your law library's citator records folder). The path is measured from the vault folder.

## Tests

`npm test` runs the case management and citator tests (22 at present) with Node's built-in test runner. They use temporary vaults and a stand-in for CourtListener, so they need no network connection.

## For developers

No build step and no dependencies: plain Node.js on the server and plain JavaScript in the browser.

| Path | What it holds |
|---|---|
| `server.js` | Web server, API routes, CSV import and export, backups |
| `lib/books.js` | Ledger: accounts, funds, entities, programs, journal, invoices, bills, reports |
| `lib/org.js` | Giving batches, pledges, statements, officers, inventory |
| `lib/taxforms.js` | Line-by-line definitions of each IRS form used by the tax worksheets |
| `lib/ops.js` | Kitchen waste log, payroll, tax filing worksheets, compliance calendar and .ics export |
| `lib/legal.js` | Matters, calendar, time and billing, client trust ledger |
| `lib/citator.js` | Case and statute citator (CourtListener and GovInfo) |
| `lib/enterprise.js`, `lib/enterprise-forms.json`, `lib/enterprise-volumes.json` | Enterprise Administration: form records (memorandum only, never posted), documents from the Volume III form text, the six volumes |
| `lib/demo.js`, `demo.js` | The demonstration vault and `npm run demo` |
| `lib/kit.js` | Corporate kit folders, uploads, templates, zip import and export |
| `lib/store.js` | Reads and writes vault notes |
| `lib/seed.js` | Starter content for a new vault and upgrades for older vaults |
| `lib/yaml.js`, `lib/zip.js` | Small YAML and ZIP helpers |
| `public/` | The browser app (`app.js` core screens, `modules.js` church operations screens, `ops.js` waste, payroll, tax and compliance screens, `legal.js` case screens, `enterprise.js` enterprise administration, `gaap-filings.html`/`.js`/`.css` the filing forms copied from the GAAP tab) |
| `public/assets/drma-logo.png` | The DRMA™ app icon |
| `docs/drma-logo-crown.png` | The DRMA™ crown logo used in these documents |

Record every change in [IMPROVEMENTS.md](IMPROVEMENTS.md).

## License

Copyright © 2026 Ordo Lux Publishing. All rights reserved. DRMA™ and the DRMA™ logos are trademarks of Ordo Lux Publishing. This software is licensed, not sold, under the [End User License Agreement](EULA.md), which includes a confidentiality (non-disclosure) agreement and a binding arbitration agreement with a class action waiver. Installing or using the software means you accept it.
