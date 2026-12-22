<p align="center"><img src="docs/drma-logo-crown.png" alt="DRMA™" width="180"></p>

# DRMA™ Changelog

What changed in each version, newest first. Add an entry at the top every time a change ships: version, date, then what changed in plain language under Added, Changed, Fixed or Removed.

### 2.6.0 · 2026-12-20

**Added**
- **Astrological Calendar** (Calendar): from OrdoDesk v0.9's astrological calendar, rebuilt inside DRMA™. December 2026 to December 2027, Berkeley, California, in Pacific time: sunrise and sunset, astronomical events, each day's planetary hours and twelve two-hour periods, the council officers' natal charts, and **Find a date**, which scores start times for a purpose and the officers taking part and puts an approved date on the Events Calendar. An ICC meeting can be opened from its appointment. Guide 2, Activities 2.26 to 2.28.
- **Irene and the Astrological Calendar**: **Ask Irene to review** under the dates found gives Irene Cho's review of the three highest dates through the local AI model. In a council meeting, Irene's turn is given the best dates for the next 45 days and she may propose one; proposed dates are listed in the meeting under **Dates proposed**, and **Approve** puts the date on the Events Calendar or **Set aside** leaves it off. Guide 2, Activities 2.29 and 2.30.
- **Each corporation's own Events Calendar**: every sub-corporation has its own Events Calendar and Astrological Calendar in its menu, kept apart from the church's. Events carry their corporation; dates found, approved or proposed by Irene go on the Events Calendar of the corporation they were made in. Only the church's events go on the website. **Export** on a corporation's Events Calendar exports only its own events. Guide 2, Activities 2.10, 2.18 and 2.26.


**Changed**
- Kitchen: the kitchen's records are a sub-folder of the kit's permits folder, numbered from it: 6. MISC FORMS - PERMITS/6.1 KITCHEN with 6.1.1 RECIPES through 6.1.10 EQUIPMENT AND MAINTENANCE (enid, 7 December 2026). Records in an old 10. KITCHEN folder move there when DRMA™ starts, and the empty 10. KITCHEN is removed. Guide 4 updated.

### 2.6.0 · 2026-12-16 (merge/ordodesk branch)

**Added**
- The Daily Project Cleanup prompt (`docs/DAILY-PROJECT-CLEANUP-PROMPT.md`) now updates the vault's Register of Digital Records each morning before the scan, by running `Update-DigitalRecordsRegister.ps1` in the vault's `006. OPERATIONS/DRMA` folder. The register covers the vault and the D: drive, and gives every file a registry number and SHA-256 fingerprint. Edits, moves, deletions and restorations are added as new lines, never by changing old ones. The daily report's changelog is taken from it.
- Owner sign-in. The first visit asks for a password (at least 10 characters); after that every page, record, vault file and download needs it. Five wrong passwords pause sign-in for ten minutes; a session ends after 12 hours without use. **Sign out** is at the bottom of the menu.
- Automatic daily backups: one .zip a day in `DRMA Backups` in the home folder, the newest 30 kept.
- The AI Council from OrdoDesk, rebuilt inside DRMA, with its own menu section (Council, Meetings, Council Tasks, Recurring Duties) and Guide 10 with 23 activities: 13 officer agents with their own memory, private chat, meetings with delegations that wait for the owner's approval, profiles with revision history, library grants of vault folders and notes, training curricula with human review, and recurring draft duties. It uses a local AI model through Ollama on this computer only; cloud models are refused. Its records are notes in the vault's DRMA folder under `ICC/`, so they are in the backups. PDFs must be converted to Markdown or text before an agent can use them.
- The officers' headshots, biographies, zodiac register and the ICC knowledge base, in `public/personnel/`.
- Planning and operations from OrdoDesk, with Guide 11 (17 activities): the Project Board with a timeline, milestones and dependencies on projects, Strategy (objectives and key results, read live from the books where chosen), the SOP and workflow register in the corporate kit, and purchase orders that receive stock into inventory and the books.

- **Import calendar (.ics)** on the Events Calendar: brings in a calendar saved from Google Calendar, Proton Calendar, Thunderbird, Outlook or Apple Calendar. Events already there and cancelled events are skipped. Guide 2.22.
- An event can be linked to an **Officer task** as well as a ministry or project, and its page links to both. Guide 2.23.
- **Correspondence** (People and work): email imported from .eml and .mbox files saved on this computer, kept as notes in the vault's Correspondence folder, with search. Attachments are listed by name, not imported. DRMA™ never signs in to a mail account. Guides 2.24–2.25.
- **Organizational Chart** (People and work): drawn from each current officer's **Reports to**, under the office, person or body they report to. Guide 3.16.
- **Vault Browser** (Organization): every folder and note in the vault, read only, with notes shown as pages, search by name and words, **Open in Obsidian** and **Save a copy**. Hidden folders such as .obsidian are not shown. Guide 6.69.

- **California nonprofit corporations.** Adding a sub-corporation of type Non-Profit in California puts its filing reminders on the Compliance Calendar, dated from its incorporation date and fiscal year end, each naming its source: Statement of Information (within 90 days, then every two years), Attorney General registration (CT-1) and annual renewal (RRF-1), the IRS exemption application's 27-month deadline, the Franchise Tax Board exemption (3500A or 3500) and return (199 or 199N), the IRS annual return (990-N, 990-EZ or 990), the annual report to members and directors, the property tax welfare exemption claim, and the EDD payroll report (off until there are employees). Guide 1.34.
- **Fiscal year end** and **giving statement wording** for each sub-corporation. Giving statements are now prepared per organization, on its own letterhead; a sub-corporation without its own wording uses the IRS statement without religious wording.
- **Received in return** on each gift: what the donor received and its value. The deductible total on statements leaves that value out, and a posted gift over $75 has a printable **Disclosure** (IRS quid pro quo rules). Guide 6.70.
- Reminders can repeat **every two years**.
- **Legal office** on each officer: President, Chair of the board, Secretary, Treasurer, Chief financial officer or None of these. The California officer check uses it for titles that do not say, such as Presiding Elder or Office of the Overseer.
- **Guides for establishing an organization**, stage by stage (Activities 1.37 to 1.52): the name, the articles, the agent, the EIN, the bylaws and first meeting, the officers, the Statement of Information, Attorney General registration, federal and California exemption, the books, payroll, the property tax exemption, the fictitious business name, trusts and estates, each with its legal source.
- **Guide 12, Tokens**: seeing awards, the Token Index, earning tokens for compliance steps, how awards are withdrawn, and which activity earns each code. Every new activity ends with the tokens it earns. Guides for the Share Ledger, Fixed Assets and Membership and Consents (Activities 4.37 to 4.40), which had none.
- The demonstration now holds a year of fictional activity on every screen: monthly giving and pledges, bills and invoices, payroll, a budget, events with sign-ups, care log, volunteer shifts, officer tasks, compliance marked done, correspondence, project milestones, strategy, SOPs, a purchase order and a matter before the Curia. It is added once, to a new or an existing demo, and nothing is deleted.
- **Sign-in accounts.** The sign-in page asks for an email and password, then for the corporation to open when the account may open more than one. The owner adds accounts on **Sign-in Accounts**: Trustees and Elders see every record of the corporations given to them, Officers the records of the one corporation they open, and Members their own page (their giving), the Lexicon and the Guides. The owner alone sees everything. The limits are kept by the server: records of other corporations are removed from every answer, and requests that name them are refused. Passwords are kept hashed in the secrets file. Guide 6, Activities 6.65 and 6.71 to 6.73.
- The demonstration's Lexicon holds the 105 definitions written for the vault (kept in `demo-data/lexicon`), and the demo has council tasks, a closed council meeting with its turns, and church minutes. The council's turns are sample text, marked as such.
- The Vault Browser names the vault it shows, offers a way back to the folders after a search, says how many notes were searched when nothing is found, and runs a repeated search again.
- **Executive summary** at the top of the dashboard, in the approved Private Bank layout: a greeting and the date; ledger income, net income and the share retained, organizations and officers; six months of income and expenses; recent activity from the Audit Log; the project portfolio; officer task completion; and the organizations. Everything the dashboard showed before follows below it. Guide 11.18.
- The demonstration now includes the AI Council's 13 officers under Officers and Directors, each with portrait, role, department, short profile, duties and full biography (from `public/personnel`), so rebuilding the demo keeps them.
- **The menu in twelve sections**, as in the OrdoApp plan: Executive, Finance, Projects, Operations, Personnel, Governance, Records, Inventory, Communications, Calendar, Intelligence and Rewards, with Settings at the bottom. Cases (Matters, Case Calendar, Time and Billing, Client Trust Ledger, Citator) sit under Governance and show only for the church, whose ICC is the curia, and for an estate. Every guide's menu paths follow the new sections.
- New guide activities for actions that had none: recording and changing trademarks (5.3 and 5.4), and retiring or deleting a sub-corporation (1.53).
- **Every activity in every guide ends with its token count** (235 activities added), giving the number of tokens only. The Token Index itself, with its codes, limits and steps, stays on the owner's Tokens screen (Activity 12.2); members and other officers do not see it.
- Filing reminders are tied to their Token Index step (Statement of Information, tax exemption, franchise tax, estimated fee), so marking them done earns GOV-1 or CMP-1.
- **Filing reminders for every kind of organization.** Saving a sub-corporation puts its federal returns on the Compliance Calendar (Form 1120, 1120-S, 1065, 1040 with Schedule C, or 1041), and in California its state filings: the Statement of Information (every year for business corporations, every two years for LLCs), Forms 100, 100S and 568, the LLC's $800 annual tax and estimated fee, the trustee's yearly account, an estate's inventory and creditor claims period, and the fictitious business name renewal. Each names its source. Guide 1.36.
- **California churches.** With **Date incorporated** filled in under Settings, a California church gets the Statement of Information every two years on its Compliance Calendar (Corporations Code 9660). Guide 1.35.

**Fixed**
- A slow screen that finished loading after you had moved on covered the newer screen, so pages looked empty or broken. The dashboard's data also loads faster.
- An officer's page broke when the biography contained an apostrophe; **Full bio** now opens the whole biography with its headings.
- Saving a full backup or exporting the corporate kit earns its tokens again; since exports go to the exports folder they were logged under a name the token rules did not know.
- A guide saved with Windows line endings showed its title twice (Guides 5, 7 and 9 did); the guide reader now handles either kind.
- In a California nonprofit or church, the same person can no longer be president or chair and also secretary, treasurer or chief financial officer (Corporations Code 5213 for nonprofits, 9213 for religious corporations).
- New vaults: the property tax reminder is now an annual check. A religious exemption, once granted, stays in effect until the property changes hands or stops being used for religious purposes; the assessor must be told by February 15 if it no longer qualifies (RTC 257); the welfare exemption is claimed every year.
- The 1099-NEC threshold now follows the year the payments were made: $600 through 2025, $2,000 for 2026, $2,100 for 2027 (IRS Publication 15 and the 1099 instructions).
- New vaults: the property tax exemption reminder is dated February 15 (the California claim date), the 990 reminder names Form 990-N, and the state annual report reminder explains California's Statement of Information.
- The Compliance Calendar shows due dates up to three years ahead, so a deadline years away shows its date.

**Changed**
- Officer, sub-corporation and person pages in the approved layout: portrait or seal (click for full screen), name, title and key facts, a strip of IDs, and sections in two columns. Officers get a page of their own, with a badge and identification card, a short profile and **Full bio**, role and duties, and documents. Officer and sub-corporation documents (contracts, appointments, oaths of office, articles, bylaws) can be listed and uploaded; files go into the organization's corporate kit. Guides 1.32–1.33, 3.12–3.15 and 4.36.
- The DRMA™ mark redrawn to match: the crown over the lettering, flat gold and navy instead of glowing purple, without the ring. New menu wordmark and tab icon. The original purple files are kept unchanged.
- New look throughout, the approved "Private Bank" design: ivory paper and navy ink, gold accents, serif headings, small-caps labels, hairline rules and square corners, with a navy menu whose sections open as dropdowns. Dark mode follows the same design in deep navy. The tax filing and refund claim pages follow it too. The accent color now defaults to gold; an organization that chose its own color keeps it.
- Passwords, keys and tokens moved out of `config.json` into `.drma/secrets.json` in the home folder, outside the app folder and the vault. Existing ones move automatically the first time 2.6.0 starts.
- DRMA refuses requests addressed to any other host, and changes sent from any other website.

**Changed (exports)**
- Exports are no longer downloads. Every export (CSV files, calendar files, ID cards, kit .zip files, backups, reports, saved tax filings, the council's records) asks first, then DRMA™ saves it in its exports folder on this computer (`DRMA Exports` in the home folder, or `exports_dir` in `config.json`) and shows the full path. The browser's Downloads folder, which Windows often syncs to OneDrive, is never used, and the old download addresses no longer send files. DRMA™ will not save exports into a cloud-synced folder.
- A red **Cloud sync** bar shows on every screen while the DRMA™ program, the vault, the backups or the exports are inside OneDrive, Dropbox, Google Drive, iCloud Drive or Box. Guides 6.67 and 6.68.

**Changed (members app plugin 1.1.0)**
- Prayer requests are deleted from the website for good once DRMA™ has saved them in the Care Log, so they are kept only in the congregation's own records. Requests collected by older versions are deleted at the next collection.
- The website's email for a new prayer request no longer contains the request, the name or the contact details: only that a request arrived.

**Fixed**
- A request that is not valid JSON now gets "bad request" instead of a server error. Found by a local attack test: 50 attempts from this computer (no sign-in, path tricks, forged hosts and cookies, password guessing, cross-site changes, vault escapes, oversized uploads, network access), all now blocked.

**Removed**
- OneSignal push notifications, from DRMA™ and from the members app plugin. They sent data to a third-party service. Any OneSignal settings found in `config.json` or the secrets file are deleted the first time 2.6.0 starts. Messages can still post news on the members app on your own website.
- A stray `undefined/` folder of old screenshots.


### 2.5.1 · 2026-12-02 (enterprise branch)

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
