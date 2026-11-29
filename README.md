# DRMA

DRMA is a complete business management system for churches, ministries and the entities around them. It keeps the books with double-entry, accrual-basis accounting and fund tracking; manages members, giving, pledges and giving statements; tracks ministries, missions, projects and enterprises like a kitchen or farm against their budgets; keeps officer and director rosters; runs sub-corporations as separate entities in one set of books; counts kitchen and farm inventory; creates invoices and bills; and stores your corporate kit (articles, bylaws, minutes, resolutions, tax letters). It also manages cases: matters with parties and dockets, a calendar, time and billing, a client trust ledger and a CourtListener citator. Everything is saved as Markdown notes inside your Obsidian vault, so you can open, search, link and back up your records in Obsidian.

It runs on your own computer. Nothing is sent anywhere.

## Start it

1. Install Node.js 18 or newer from https://nodejs.org (the LTS download).
2. Unzip this folder somewhere permanent, such as your Documents folder.
3. Start the app:
   - Mac: double-click `start-mac.command` (the first time, right-click it and choose Open).
   - Windows: double-click `start-windows.bat`.
   - Or, in a terminal in this folder: `node server.js`
4. Open http://localhost:4580 in your browser.
5. Go to **Settings → Obsidian vault**, paste the full path of your vault folder (for example `/Users/you/Documents/MyVault` or `C:\Users\you\Documents\MyVault`) and click **Use this vault**.

Until you choose a vault, the app uses a `Demo Vault` folder next to `server.js`, which you can open in Obsidian with "Open folder as vault" to try things out.

## What's in it

**Accounting (double-entry, accrual basis)**
- Journal entries with any number of lines. Debits must equal credits before an entry saves. Optionally require each fund to balance too (Settings).
- Every line carries an account, a fund and an optional category (ministry or department).
- Invoices post to Accounts Receivable when issued and payments clear them later. Bills post to Accounts Payable the same way. That is what makes it accrual: income and expenses are recorded when earned or incurred, not when cash moves.
- Posted entries are never deleted. Voiding keeps an audit trail, and voiding an invoice or bill voids its entries and payments.

**People and membership**
- One directory for members, attenders, visitors, donors, customers, vendors and organizations, with households, membership status, envelope numbers, member-since, baptism and birthday dates, roles, and the ministries each person serves in. Filter, group by household and print the directory.
- Each person's page shows lifetime giving by year, pledges, offices held, invoices and bills.

**Giving**
- Enter each Sunday or deposit as a batch: type an envelope number to fill in the donor, split gifts across funds and ministries, and mark gifts that are not tax deductible. Posting a batch records the deposit in the books.
- Printable deposit report for counters.
- Pledges and campaigns with progress toward each pledge.
- Year-end giving statements for one donor or everyone, with your own IRS acknowledgment wording, ready to print or save as PDF.

**Ministries, missions, projects and enterprises**
- Add any ministry, mission, project, department or enterprise (the kitchen and farm are set up to start). Give it a leader, budget, dates, goal and entity.
- Tag journal lines, invoices, bills and gifts with it, then see income, spending and budget used, the people serving, its inventory and its transactions.

**Officers and directors**
- Current and past officers, directors, elders, deacons, trustees and staff for the church and each sub-corporation, with terms and the resolution that elected them. Save the roster into the corporate kit with one click.

**Sub-corporations**
- Add LLCs, auxiliaries, schools or DBAs with their own legal name, EIN, address and logo. Every transaction line belongs to an entity, each entity's books must balance on their own (use Due From 1300 and Due To 2400 between entities), and every report runs for one entity or consolidated. Invoices print with the issuing entity's letterhead. Each new entity gets its own corporate kit folders.

**Kitchen and farm inventory**
- Items by location with units, cost, reorder level and a full history of what came in (received, purchased, harvested, donated) and went out (used, served, sold, donated, spoiled). Physical counts, low-stock alerts on the dashboard and a printable count sheet.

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
- Export the whole kit or one folder as a .zip with a CSV index. Import a .zip to bring a kit in.

**Import and export**
- CSV export of people, gifts, ministries and projects, officers, inventory, sub-corporations, accounts, funds, journal lines, invoices and bills, and (from the case pages) matters, time, trust transactions and calendar.
- CSV import of people, gift history from another church system, ministries and projects, accounts, funds and journal entries (sample files are on the Import and Export page).
- Full backup to .zip and restore from .zip.

## How it uses your vault

```
<your vault>/Church CMS/
  Church CMS Home.md      links and Dataview tables of open invoices and recent entries
  Settings/Organization.md
  Accounts/1000 Operating Checking.md ...
  Funds/General Fund.md ...
  Contacts/               people and organizations
  Giving/2026/GB-0001.md  deposit batches
  Pledges/
  Programs/               ministries, missions, projects, kitchen, farm
  Officers/
  Entities/               sub-corporations
  Inventory/Kitchen/ ...
  Journal/2026/JE-000001.md ...
  Invoices/INV-0001.md ...
  Bills/
  Matters/                cases and causes, with parties and docket
  Time/2026/TE-0001.md    time and expense entries
  Trust/2026/TR-0001.md   client trust transactions
  Calendar/2026/          hearings, deadlines and appointments
  Citator/                citator records (or the folder chosen in Settings)
  Reports/                saved reports
  Corporate Kit/<folders>/
  Assets/Logos/
```

Each record is a note with properties at the top (YAML frontmatter) and a readable summary below. Journal entries link to their accounts and funds, so an account's backlinks pane shows its activity. The app re-reads the files on every page, so changes you make to properties in Obsidian appear in the app. The Home note's tables need the free Dataview community plugin; everything else works in plain Obsidian.

Vaults created by earlier versions are upgraded automatically: this version adds the case folders, the accounts 1050 Client Trust Account, 2050 Client Trust Funds Held, 4450 Professional Service Fees and 4460 Reimbursed Matter Expenses if they are missing, and the case settings, the first time this version opens them. Nothing you entered is changed.

Be careful editing journal lines by hand in Obsidian: the app trusts that each entry's debits equal its credits.

## The vault folder name

DRMA keeps its notes in a folder inside your vault. For compatibility with vaults created before the name changed, that folder is still called `Church CMS` by default, and notes are still tagged `church-cms/...`, so existing vaults, links and Dataview tables keep working. To use another folder name, rename the folder in Obsidian with **Settings → Files and links → Automatically update internal links** turned on, then enter the new name under **Settings → Obsidian vault → App folder inside the vault**.

## Settings file

`config.json` (created when you choose a vault) remembers the vault path and, once you add it in Settings, your CourtListener API token. It sits next to `server.js`, outside the vault, so the token never enters your notes. You can also set `VAULT=/path/to/vault`, `PORT=4580` and `COURTLISTENER_TOKEN=...` as environment variables.

## Citator setup

1. Create a free account at https://www.courtlistener.com and copy the API token from your profile.
2. In the app, go to **Settings → CourtListener token**, paste it and click **Save token**.
3. Optionally set **Settings → Case management → Citator records folder** to a folder in your vault (for example your law library's citator records folder). The path is measured from the vault folder.

## Tests

`npm test` runs the case management and citator tests (22 at present) with Node's built-in test runner. They use temporary vaults and a stand-in for CourtListener, so they need no network connection.
