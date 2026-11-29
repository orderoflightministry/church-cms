# DRMA

DRMA is a complete business management system for churches, ministries and the entities around them. In one program it keeps the books, receives and acknowledges giving, maintains the membership directory, tracks ministries and enterprises against their budgets, keeps officer rosters and the corporate minute book, runs sub-corporations as separate entities, counts kitchen and farm inventory, and manages cases and causes with their dockets, deadlines, time, billing, client trust money and citator records.

Every record is saved as a Markdown note in your own Obsidian vault, and the program runs on your own computer. Nothing is sent anywhere, except the case citations you choose to check with CourtListener.

The full user guide is in [GUIDE.md](GUIDE.md) and inside the app under **Guide**.

## Why DRMA

**Your records belong to you.** There is no hidden database and no online account. Each account, gift, invoice, person, matter and document is a readable note in your vault, which you can open, search, link to and back up like the rest of your notes. If DRMA were never opened again, every record would still be readable.

**Books an auditor can follow.** DRMA keeps double-entry, accrual-basis books with fund accounting, the method used for nonprofit financial statements. Gifts, invoices, bills, payments, time and trust transactions all become balanced journal entries. Posted entries are never deleted, only voided, so every figure can be traced to its source and every correction leaves a trail.

**Restricted money stays restricted.** Every line carries a fund. Optionally, each fund must balance within every entry. The Fund Balances report shows that designated gifts were kept for their purpose.

**One system for every entity.** An LLC, school, auxiliary, farm or trust can sit alongside the church in one ledger, each with books that balance on their own and its own letterhead. Every report runs for one entity or consolidated.

**One directory for everyone.** The same person record serves pastoral care, giving statements, officer rosters, billing and case files, so no name is kept in several lists.

**Case files that a successor can pick up.** Each matter holds its parties, docket, calendar, time, invoices and trust money in one place. The client trust ledger makes the most serious errors impossible: a matter can never pay out more than it holds, and one client's money can never pay for another's. Its three-way reconciliation proves the trust account is intact.

**Authorities checked and the check written down.** The citator checks the cases and U.S. Code sections cited in any note. It shows the evidence of how later courts treated each case, links each statute to its official text with its positive-law status, and saves a record of the conclusion with the reviewer's name.

**Simple to run and to keep.** It needs only Node.js, with no other packages, no build step, no database and no subscription. It works offline. Your usual vault backup also backs up DRMA, and a one-click .zip backup is built in.

## What it does

Each area is described step by step in [GUIDE.md](GUIDE.md).

**Accounting.** Double-entry journal entries with any number of lines, each carrying an account, a fund, a ministry and a category. Debits must equal credits, and optionally each fund must balance. Entries made by other screens show their source and are changed there. You can void or duplicate entries, and search the journal by date, memo, number or account.

**Giving.** Each Sunday or deposit is entered as a batch. Typing an envelope number fills in the donor, gifts can be split across funds and ministries, and non-deductible gifts are marked. A printable deposit report has totals by fund and by method and lines for two counters to sign. Posting records the deposit in the books. Pledges and campaigns show each pledge's progress. Year-end giving statements, one per donor or for everyone, carry your logo, EIN and acknowledgment wording, ready to print or save as PDF.

**Invoices and bills.** Each one starts as a draft. Posting records it in the books on the accrual basis. Full and partial payments are recorded, and a single payment or the whole document can be voided. Invoices print on the issuing entity's letterhead with your payment instructions.

**Reports.** Statement of Financial Position, Statement of Activities (by fund, entity or ministry), Trial Balance, Fund Balances, General Ledger, Ministries and Projects budget against actual, Giving Summary, and Receivables and Payables Aging. Each report can be printed or saved as PDF, downloaded as CSV, or saved as a dated note in your vault.

**People.** Members, attenders, visitors, donors, customers, vendors and organizations, with households, membership status, envelope numbers, key dates, roles and the ministries each person serves in. The directory can be filtered, grouped by household and printed. Each person's page shows giving by year, pledges, offices held, invoices and bills.

**Ministries and projects.** Ministries, missions, projects, departments and enterprises (the kitchen and farm to start), each with a leader, budget, dates, goal and entity. Tag transactions and gifts with them to see income, spending, budget used, the people serving and the inventory.

**Kitchen and farm inventory.** Items by location with units, cost and a reorder level. Stock in and out is recorded with reasons, physical counts are kept, and a full history is held for each item. Low-stock alerts appear on the dashboard, and a count sheet can be printed.

**Officers and directors.** Current and past terms for every body of the church and each sub-corporation, with the resolution that elected them. A dated roster can be saved to the corporate kit with one click.

**Matters.** Every case, cause, estate, trust administration or engagement has a number, kind, status, court or tribunal, case number, client, responsible person, rate and parties, plus a docket in date order. The matter page brings together its docket, parties, time, invoices, trust ledger and calendar. Your own notes under `## Notes` in the matter's note are preserved.

**Calendar.** Hearings, deadlines, filings, appointments and meetings, each tied to a matter. The next two weeks show on the dashboard, and the calendar downloads as an .ics file for Outlook, Google, Apple or Thunderbird calendars.

**Time and billing.** Time is recorded in hundredths of an hour, with rates defaulting to the matter's. Expenses are recorded too. One click puts all unbilled, billable work on a draft invoice to the client, which posts to the same books. Voiding the invoice frees the entries to bill again.

**Client trust ledger.** Deposits, disbursements and transfers of earned fees are kept for each matter and posted to the trust bank and trust liability accounts. A matter can never pay out more than it holds. A transfer pays the client's invoice into the operating account in one step. Any transaction can be voided, and voiding a transfer reverses both sides. The three-way reconciliation compares the matter ledgers, the trust bank account, the trust liability account and the bank statement.

**Citator.** It checks the case citations in pasted text or any vault note against CourtListener, the Free Law Project's public library of American case law. It counts the later opinions citing each case and finds those with words such as overruled, abrogated, distinguished or followed. It reads the treatment from the sentence that cites the case, so a court reversing the case before it is not mistaken for treatment of the case it cites. It also lists every U.S. Code section in the text, links each to its official text on GovInfo, and marks it as positive law (legal evidence) or non-positive (prima facie evidence, where the Statutes at Large prevail), under 1 U.S.C. §204. Records are saved as notes with the evidence, the conclusion and the reviewer's name, and each states that it is not a Shepard's or KeyCite report. Long notes are checked in parts, and the app pauses and resumes at CourtListener's limit of 60 citations a minute.

**Sub-corporations.** LLCs, auxiliaries, schools, farms, DBAs and trusts, each with its own legal name, EIN, letterhead and corporate kit folders, and books that must balance on their own. Due From and Due To accounts record dealings between entities.

**Corporate kit.** Upload any file by button or drag and drop. Each file gets a companion note with title, category, date, tags and description that previews it in Obsidian. Templates are included for minutes, resolutions, officer rosters and conflict-of-interest statements. Folders can be nested. The whole kit or one folder exports as a .zip with a CSV index, and kits can be imported.

**Customization.** The chart of accounts, funds, categories, membership statuses, officer bodies, inventory locations, matter kinds, party roles, calendar kinds and the list of positive-law titles are all editable. You can also set logos and an accent color, numbering for every kind of record, payment terms, currency, fiscal year, statement wording and invoice text.

**Import and export.** CSV export of every kind of record. CSV import of accounts, funds, people, gift history, ministries and journal entries, with sample files. Full backup and restore as a .zip.

## Start it

1. Install Node.js 18 or newer from https://nodejs.org (the LTS download).
2. Put this folder somewhere permanent, such as your Documents folder.
3. Start DRMA:
   - Mac: double-click `start-mac.command` (the first time, right-click it and choose Open).
   - Windows: double-click `start-windows.bat`.
   - Or, in a terminal in this folder: `node server.js`
4. Open http://localhost:4580 in your browser. Keep the terminal window open while you work.
5. Go to **Settings → Obsidian vault**, paste the full path of your vault folder (for example `/Users/you/Documents/MyVault` or `C:\Users\you\Documents\MyVault`) and click **Use this vault**.

Until you choose a vault, DRMA uses a `Demo Vault` folder next to `server.js`, which you can open in Obsidian with "Open folder as vault" to try things out. Part 2 of the guide walks through a first day's setup: organization details, logo, chart of accounts, opening balances, people and ministries.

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

Each record is a note with properties at the top (YAML frontmatter) and a readable summary below. Journal entries link to their accounts and funds, so an account's backlinks pane shows its activity. DRMA re-reads the files on every screen, so changes you make to properties in Obsidian appear in DRMA. The Home note's tables need the free Dataview community plugin; everything else works in plain Obsidian. Do not edit journal lines by hand: DRMA trusts that each entry's debits equal its credits.

Vaults created by earlier versions are upgraded automatically the first time this version opens them. The upgrade adds the case folders, the accounts 1050 Client Trust Account, 2050 Client Trust Funds Held, 4450 Professional Service Fees and 4460 Reimbursed Matter Expenses if they are missing, and the case settings. Nothing you entered is changed.

## The vault folder name

DRMA keeps its notes in a folder inside your vault. For compatibility with vaults created before the name changed, that folder is still called `Church CMS` by default, and notes are still tagged `church-cms/...`, so existing vaults, links and Dataview tables keep working. To use another folder name, rename the folder in Obsidian with **Settings → Files and links → Automatically update internal links** turned on, then enter the new name under **Settings → Obsidian vault → App folder inside the vault**.

## Settings file and privacy

`config.json` (created when you choose a vault) remembers the vault path and, once you add it in Settings, your CourtListener API token. It sits next to `server.js`, outside the vault, so the token never enters your notes or your vault backups, and it is excluded from Git. You can also set `VAULT=/path/to/vault`, `PORT=4580` and `COURTLISTENER_TOKEN=...` as environment variables.

DRMA makes no network requests except to CourtListener, and only when you use the citator's case lookup. Statute checking is done on your computer; the statute links open GovInfo in your browser when you click them.

## Citator setup

1. Create a free account at https://www.courtlistener.com and copy the API token from your profile.
2. In DRMA, go to **Settings → CourtListener token**, paste it and click **Save token**.
3. Optionally set **Settings → Case management → Citator records folder** to a folder in your vault, such as your law library's citator records folder. The path is measured from the vault folder.

Part 16 of the guide explains how to read the results and record conclusions.

## For developers

DRMA is plain Node.js (18 or newer) with no dependencies and no build step.

- `server.js`: the HTTP server, routes and CSV, backup and calendar exports.
- `lib/store.js`: reads and writes vault notes; `lib/yaml.js` handles frontmatter.
- `lib/books.js`: accounts, funds, entities, the journal, invoices, bills, payments and reports.
- `lib/org.js`: people, giving, pledges, statements, programs, officers and inventory.
- `lib/legal.js`: matters, docket, time, billing, the client trust ledger and the calendar.
- `lib/citator.js`: the CourtListener client, treatment classification, U.S. Code detection and citator records.
- `lib/kit.js`, `lib/zip.js`: the corporate kit and .zip handling.
- `lib/seed.js`: the starter vault and the upgrades between schema versions.
- `public/`: the browser screens (`app.js`, `modules.js`, `legal.js`, `guide.js`) and styles.

`npm test` runs the case management and citator tests (22 at present) with Node's built-in test runner. They use temporary vaults and a stand-in for CourtListener, so they need no network connection. `COURTLISTENER_BASE` points the citator at another address and exists for testing.
