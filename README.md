# Church CMS

Version 2.0 · Proprietary software. Use is governed by the [End User License Agreement](EULA.md). · [Improvements log](IMPROVEMENTS.md)

A complete business management system for churches. It keeps the books with double-entry, accrual-basis accounting and fund tracking; manages members, giving, pledges and giving statements; tracks ministries, missions, projects and enterprises like a kitchen or farm against their budgets; keeps officer and director rosters; runs sub-corporations as separate entities in one set of books; counts kitchen and farm inventory; creates invoices and bills; and stores your corporate kit (articles, bylaws, minutes, resolutions, tax letters). Everything is saved as Markdown notes inside your Obsidian vault, so you can open, search, link and back up your records in Obsidian.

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
- CSV export of people, gifts, ministries and projects, officers, inventory, sub-corporations, accounts, funds, journal lines, invoices and bills.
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
  Reports/                saved reports
  Corporate Kit/<folders>/
  Assets/Logos/
```

Each record is a note with properties at the top (YAML frontmatter) and a readable summary below. Journal entries link to their accounts and funds, so an account's backlinks pane shows its activity. The app re-reads the files on every page, so changes you make to properties in Obsidian appear in the app. The Home note's tables need the free Dataview community plugin; everything else works in plain Obsidian.

Vaults created by the first version are upgraded automatically the first time this version opens them; nothing you entered is changed.

Be careful editing journal lines by hand in Obsidian: the app trusts that each entry's debits equal its credits.

## Updating to a new version

Download the new version and replace the app folder with it. Your records stay in your vault, so nothing is lost. If a new version needs new folders or settings, it adds them the first time it opens your vault and leaves your data as it was. See the [improvements log](IMPROVEMENTS.md) for what changed.

## Settings file

`config.json` (created when you choose a vault) remembers the vault path. You can also set `VAULT=/path/to/vault` and `PORT=4580` as environment variables.

## For developers

No build step and no dependencies: plain Node.js on the server and plain JavaScript in the browser.

| Path | What it holds |
|---|---|
| `server.js` | Web server, API routes, CSV import and export, backups |
| `lib/books.js` | Ledger: accounts, funds, entities, programs, journal, invoices, bills, reports |
| `lib/org.js` | Giving batches, pledges, statements, officers, inventory |
| `lib/kit.js` | Corporate kit folders, uploads, templates, zip import and export |
| `lib/store.js` | Reads and writes vault notes |
| `lib/seed.js` | Starter content for a new vault and upgrades for older vaults |
| `lib/yaml.js`, `lib/zip.js` | Small YAML and ZIP helpers |
| `public/` | The browser app (`app.js` core screens, `modules.js` church operations screens) |

Record every change in [IMPROVEMENTS.md](IMPROVEMENTS.md).

## License

Copyright © 2026 Order of Light Ministry. All rights reserved. This software is licensed, not sold, under the [End User License Agreement](EULA.md), which includes a confidentiality (non-disclosure) agreement and a binding arbitration agreement with a class action waiver. Installing or using the software means you accept it.
