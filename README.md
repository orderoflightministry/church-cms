<p align="center"><img src="docs/drma-logo-crown.png" alt="DRMAâ„¢" width="220"></p>

# DRMAâ„¢

Version 2.6 Â· Proprietary software of Ordo Lux Publishing. Use is governed by the [End User License Agreement](EULA.md). Â· [Features](FEATURES.md) Â· [Changelog](CHANGELOG.md) Â· [Planned](IMPROVEMENTS.md)

DRMAâ„¢ is a complete business management system for churches and ministries. It keeps the books with double-entry, accrual-basis accounting and fund tracking; manages members, giving, pledges and giving statements; tracks ministries, missions, projects and enterprises like a kitchen or farm against their budgets; keeps officer and director rosters; runs sub-corporations as separate entities in one set of books; counts kitchen and farm inventory; creates invoices and bills; and stores your corporate kit (articles, bylaws, minutes, resolutions, tax letters). Everything is saved as Markdown notes inside your Obsidian vault, so you can open, search, link and back up your records in Obsidian.

It runs on your own computer. Nothing is sent anywhere.

## Start it

1. Install Node.js 18 or newer from https://nodejs.org (the LTS download).
2. Get the app. On GitHub, click the green **Code** button, then **Download ZIP**. Unzip it somewhere permanent, such as your Documents folder.
3. Start the app:
   - Mac: double-click `start-mac.command` (the first time, right-click it and choose Open).
   - Windows: double-click `start-windows.bat`.
   - Or, in a terminal in this folder: `node server.js`
4. Open http://localhost:4580 in your browser. The first time, create the owner password (at least 10 characters); after that, sign in with it. **Sign out** is at the bottom of the menu.
5. Go to **Settings â†’ Obsidian vault**, paste the full path of your vault folder (for example `/Users/you/Documents/MyVault` or `C:\Users\you\Documents\MyVault`) and click **Use this vault**.

Until you choose a vault, the app uses a `Demo Vault` folder next to `server.js`, which you can open in Obsidian with "Open folder as vault" to try things out. To see the app filled with fictional example records, run `npm run demo` instead (see Demonstration vault below).

## What's in it

Double-entry accrual accounting with budgets, receipts and bank reconciliation; people, membership, events, messages, care log and volunteers; giving, pledges and statements; ministries and projects; officers and sub-corporations; inventory, kitchen waste and payroll; tax filing worksheets and a compliance calendar; case management with a citator; reports; a project board (Kanban) and timeline (Gantt), strategy (objectives and key results), SOPs and purchase orders; correspondence imported from email files, calendar import, an astrological calendar, an organizational chart and a read-only vault browser; owner sign-in and daily backups; and the AI Council. Each area has a step-by-step guide in the app.

- **[FEATURES.md](FEATURES.md):** everything DRMAâ„¢ does, area by area.
- **[CHANGELOG.md](CHANGELOG.md):** what changed in each version.
- **[IMPROVEMENTS.md](IMPROVEMENTS.md):** what is planned next.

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

If your vault already has numbered sections (`003. ENTITIES`, `004. CHURCH RECORDS`, `005. PEOPLE`, `006. OPERATIONS`), the app saves into them instead of making its own folder. You can also choose this under **Settings â†’ Obsidian vault â†’ Layout**.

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

- **Thunderbird or Outlook (desktop):** set it as the default email app (Windows: Settings â€º Apps â€º Default apps â€º Email; Mac: Mail â€º Settings â€º General â€º Default email reader).
- **Gmail:** open Gmail in Chrome or Edge, click the handler icon at the right of the address bar and choose Allow. Firefox: Settings â€º Applications â€º mailto â€º Use Gmail.

Phone numbers open your default calling app (FaceTime or Phone Link, Skype, or a softphone), which can hand the call to your phone.

## Updating to a new version

Download the new version and replace the app folder with it. Your records stay in your vault, so nothing is lost. If a new version needs new folders or settings, it adds them the first time it opens your vault and leaves your data as it was. See the [changelog](CHANGELOG.md) for what changed.

## Settings file

`config.json` (created when you choose a vault) remembers the vault path and the account settings from Messages â†’ Set up, such as the mail server and user name. It holds no passwords, keys or tokens.

Passwords, keys and tokens (the email password, WordPress application password and DRMA key, the chat webhook, the CourtListener token) and the hashed owner password are kept in `.drma/secrets.json` in your home folder. That file is outside the app folder and the vault, so it is not in backups, the download or anything you share. A version before 2.6.0 kept them in `config.json`; DRMA moves them across the first time it starts.

You can also set `VAULT=/path/to/vault` and `PORT=4580` and `COURTLISTENER_TOKEN=...` as environment variables, and `DRMA_SECRETS=/path/to/secrets.json` to keep the secrets file somewhere else.

## Sign-in and security

- DRMA answers only on this computer (http://localhost:4580) and only to someone signed in.
- After 5 wrong passwords, sign-in waits ten minutes. You are signed out after 12 hours without use, and when DRMA stops.
- Changes are accepted only from DRMA's own pages, never from another website.
- **Lost password:** stop DRMA, open `.drma/secrets.json` in your home folder, delete the `password_hash` line, and start DRMA again. It asks you to create a new password. Your records are not affected.

## Exports

Exports (CSV files, calendar files, ID cards, kit .zip files, backups, reports) are not downloaded through the browser. Each one asks first, then DRMAâ„¢ saves it in `DRMA Exports` in your home folder, in a folder named after the vault, and shows the full path. Set `exports_dir` in `config.json` to use another folder, such as an encrypted USB drive. DRMAâ„¢ will not save exports into OneDrive, Dropbox, Google Drive, iCloud Drive or Box, and shows a red **Cloud sync** bar while any of its folders is inside one of them.

## Automatic backups

While DRMA is running it saves one backup .zip a day of the vault's DRMA notes in `DRMA Backups` in your home folder, in a folder named after the vault, and keeps the newest 30. Set `backup_dir` in `config.json` to keep them somewhere else, such as an external drive. **Import and Export â†’ Download backup** still makes one whenever you want.

## Citator setup

1. Create a free account at https://www.courtlistener.com and copy the API token from your profile.
2. In the app, go to **Settings â†’ CourtListener token**, paste it and click **Save token**.
3. Optionally set **Settings â†’ Case management â†’ Citator records folder** to a folder in your vault (for example your law library's citator records folder). The path is measured from the vault folder.

## Tests

`npm test` runs every test (127 at present) with Node's built-in test runner. They use temporary vaults, temporary settings files, a stand-in for CourtListener and a stand-in for the AI model, so they need no network connection and no Ollama. The council search test takes about half a minute.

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
| `lib/security.js`, `public/login.html` | Secrets file, owner sign-in, request checks, automatic daily backups |
| `lib/ai.js` | Local AI engine: runs Ollama on 127.0.0.1:11435 only, with cloud features off; refuses cloud and remote models |
| `lib/council.js`, `lib/studio.js`, `lib/silos.js`, `lib/training.js`, `lib/duties.js`, `lib/icc-table.js`, `lib/icc-routes.js` | The AI Council (from OrdoDesk): agent memory and search, chat, meetings, delegations and approvals, profiles, library grants, training, recurring draft duties. Records are notes in the vault's DRMA folder under `ICC/` |
| `public/council.js`, `public/guides/10.md` | The AI Council's screens, and its guide |
| `lib/profiles.js`, `public/profiles.js` | Officer, sub-corporation and person pages; their documents, filed in the corporate kit |
| `lib/astrology.js`, `public/astro.js`, `lib/astro-data/` | Astrological Calendar (from OrdoDesk v0.9): astronomical events, sunrise and sunset, planetary hours, two-hour periods, the officers' natal charts, and dates found, reviewed by Irene, proposed by her in council meetings and approved onto each corporation's Events Calendar. Positions are precomputed files |
| `lib/imports.js`, `public/extras.js` | Calendar (.ics) and email (.eml, .mbox) import from files, Correspondence, the organizational chart and the read-only vault browser |
| `lib/planning.js`, `public/planning.js`, `public/guides/11.md` | Planning and operations: project milestones and dependencies, the board and timeline, strategy, SOPs and workflows, purchase orders; and Guide 11 |
| `public/personnel/` | The 13 council officers: headshots, biographies, zodiac register, personnel registry and the ICC knowledge base |
| `ordodesk/` | OrdoDesk v0.7 Python source, unchanged, kept for reference while it is merged in. Not run |
| `lib/seed.js` | Starter content for a new vault and upgrades for older vaults |
| `lib/yaml.js`, `lib/zip.js` | Small YAML and ZIP helpers |
| `public/` | The browser app (`app.js` core screens, `modules.js` church operations screens, `ops.js` waste, payroll, tax and compliance screens, `legal.js` case screens, `enterprise.js` enterprise administration, `gaap-filings.html`/`.js`/`.css` the filing forms copied from the GAAP tab) |
| `public/assets/drma-mark.svg`, `drma-wordmark.svg`, `drma-icon.svg` | The DRMAâ„¢ mark in the Private Bank style (gold and navy): the full mark, the menu wordmark and the tab icon |
| `public/assets/drma-logo.png`, `drma-wordmark.png`, `drma-icon.png` | The original purple DRMAâ„¢ mark, kept unchanged |
| `docs/drma-logo-crown.png` | The DRMAâ„¢ crown logo used in these documents |

With every change, update [CHANGELOG.md](CHANGELOG.md), [FEATURES.md](FEATURES.md) and this README where they are affected, and the guide for every action the change adds or alters (`public/guides/`). Keep the plan in [IMPROVEMENTS.md](IMPROVEMENTS.md).

## License

Copyright Â© 2026 Ordo Lux Publishing. All rights reserved. DRMAâ„¢ and the DRMAâ„¢ logos are trademarks of Ordo Lux Publishing. This software is licensed, not sold, under the [End User License Agreement](EULA.md), which includes a confidentiality (non-disclosure) agreement and a binding arbitration agreement with a class action waiver. Installing or using the software means you accept it.
