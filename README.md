# DRMA

**The business office, minute book and case file of a church, kept in your own vault.**

DRMA keeps the books, receives and acknowledges giving, knows your people and ministries, records your officers and corporate documents, runs your sub-corporations and manages every case and cause, in one program that runs on your computer and saves every record as a note in your Obsidian vault.

[Start it](#start-it) · [Read the guide](GUIDE.md) (also inside the app under **Guide**)

## Built so your records outlast the software

### Your files, not a database
Every account, gift, invoice, person, matter and document is a readable note in your vault. You can open, search, link and back it up like the rest of your notes, and it stays readable even if DRMA is never opened again.

### Private by design
DRMA runs on your own computer, with no online account and no subscription. Nothing leaves it, except the case citations you choose to check with CourtListener.

### Nothing posted is ever erased
Corrections are voids that stay visible, so every figure can be traced to its source and every change leaves a trail.

### Simple to run and keep
It needs only Node.js: no other packages, no build step, no database. Your usual vault backup also backs up DRMA, and a one-click .zip backup is built in.

## Keep books an auditor can follow

Double-entry, accrual-basis accounting with fund tracking: the method nonprofit financial statements are built on, applied to everything you record.

### Journal
Entries with any number of lines, each carrying an account, a fund, a ministry and a category. Debits must equal credits, and optionally every fund must balance. Gifts, invoices, bills, payments, time and trust transactions all post here automatically.

### Funds
Restricted and unrestricted funds keep designated gifts for their purpose. The Fund Balances report shows that they were.

### Reports
Statement of Financial Position, Statement of Activities, Trial Balance, Fund Balances, General Ledger, budget against actual, Giving Summary and agings. Each one can be printed, downloaded as CSV, or saved as a dated note in your vault.

### Sub-corporations
LLCs, schools, auxiliaries, farms and trusts each keep books that balance on their own, with their own letterhead and corporate kit. Every report runs for one entity or consolidated.

Learn more: [Guide, Parts 5 to 7, 17 and 19](GUIDE.md).

## Receive giving and acknowledge every gift

From Sunday's count to the year-end statement, without a separate donor system.

### Deposit batches
Typing an envelope number fills in the donor. Gifts can be split across funds and ministries, and non-deductible gifts are marked. A printed deposit report has lines for two counters to sign.

### Pledges and campaigns
Each pledge shows what was promised, what has been given and what remains, counted from posted gifts.

### Giving statements
One statement per donor, or for everyone, with your logo, EIN and acknowledgment wording, ready to print or email.

Learn more: [Guide, Part 4](GUIDE.md).

## Know your people and your work

One directory, every ministry and enterprise, every office held.

### People
Members, attenders, donors, vendors and clients, with households, envelope numbers, key dates, roles and the ministries they serve in. One record serves pastoral care, giving, rosters, billing and case files.

### Ministries and projects
Ministries, missions, projects and enterprises such as the kitchen and farm, each with a leader, budget and goal. Each shows its income, spending, budget used and the people serving.

### Kitchen and farm inventory
Stock in and out, physical counts and full history for each item, with low-stock alerts on the dashboard.

### Officers and directors
Current and past terms for every body of the church and each sub-corporation. A dated roster goes into the corporate kit in one click.

Learn more: [Guide, Parts 8 to 11](GUIDE.md).

## Run every matter from one file

Cases, causes, estates and trust administrations, with everything a successor needs in one place.

### Matters and dockets
Parties drawn from your directory, the court or tribunal, the case number, and a docket of every filing and order in date order. Your own working notes in Obsidian are preserved beside the record.

### Calendar
Hearings, deadlines and appointments tied to their matters. The next two weeks show on the dashboard, and the calendar downloads as an .ics file for your phone's calendar.

### Time and billing
Time is recorded in hundredths of an hour, and expenses as they occur. One click turns unbilled work into a draft invoice that posts to the same books.

### Client trust ledger
Money held for each matter is kept apart from the organization's own, and a matter can never pay out more than it holds. Earned fees transfer straight onto the client's invoice. A three-way reconciliation proves the trust account is intact.

### Citator
It checks the cases and U.S. Code sections cited in any note. For cases, it shows how later courts treated them, read from the sentence that cites the case. For statutes, it links the official text and marks positive-law status under 1 U.S.C. §204. Each record keeps the evidence, the conclusion and the reviewer's name.

Learn more: [Guide, Parts 12 to 16](GUIDE.md).

## Keep the records of an institution

### Corporate kit
Articles, bylaws, minutes, resolutions and tax letters are uploaded, described and previewed in Obsidian. Templates are included for minutes, resolutions, rosters and conflict-of-interest statements, and the kit exports as a .zip with an index.

### Import, export and backup
CSV import of accounts, funds, people, gift history, ministries and journal entries. CSV export of everything. Full backup and restore as a .zip.

### Made to fit
The chart of accounts, funds, categories, roles, kinds and numbering are all editable, along with your logos and color, statement wording, invoice text and fiscal year.

Learn more: [Guide, Parts 18, 20 and 21](GUIDE.md).

## Questions

### What is DRMA?
A local program for the business of a church or ministry and its related entities: accounting, giving, people, ministries, inventory, officers, sub-corporations, corporate records and case management. Its records are Markdown notes in your Obsidian vault.

### Do I need the internet?
No. DRMA runs entirely on your computer. Only the citator's case lookup contacts CourtListener, and only when you ask it to. Statute links open the official text in your browser when you click them.

### Where is my data, and who can see it?
In DRMA's folder in your vault, as ordinary notes, and nowhere else. Your CourtListener token is kept in `config.json` beside the program, outside the vault and out of Git.

### Is the citator the same as Shepard's or KeyCite?
No. It uses CourtListener's public case law and the official U.S. Code. It finds the citing opinions, reads the passages and shows the signals, and a person confirms the conclusion. Each record says so. Law reviews, state statutes, regulations and treatises are checked by hand.

### Can I use it for more than one organization?
Yes. Each sub-corporation is a separate entity with its own balanced books, letterhead and corporate kit, and every report runs for one entity or all of them.

### What happens to my existing vault when I upgrade?
The first time a new version opens it, DRMA adds any new folders, accounts and settings and changes nothing you entered.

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
