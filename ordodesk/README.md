# OrdoDesk 0.7 — ICC

## Windows installation

1. Extract the archive into a new directory.
2. Install Python 3.10+ if absent.
3. Install the Qt WebEngine runtime:
   - Online: run `Install-Browser-Windows.cmd` and confirm the installation.
   - Offline: place compatible PySide6 wheels and their dependencies in a local `wheels` folder and run `py -3 -m pip install --no-index --find-links wheels -r requirements.txt`.
4. Run `Start-Windows.cmd`.
5. Create your local account and primary entity.
6. Open **Settings** and connect the Obsidian vault. For evaluation, choose **Open fictional demo**.

Linux: install compatible PySide6 wheels, then run `sh start-linux.sh`.

If Qt WebEngine is not installed, use `Start-Local-Server.cmd` (Windows) or `sh start-local-server.sh` (Linux) and manually open http://127.0.0.1:8765 in a browser. This optional server-only mode provides ICC and the dashboard but not OrdoDesk’s integrated general web browser. The app does not launch or redirect to an external browser.

## Account and entities

- **Account**: profile, organization registry, add entities, sign out.
- **Settings**: vault root, optional project/transaction folder mappings, managed writes, demo.
- The entity selector filters the dashboard by matching the Markdown `organization` property.
- Account setup requires username, full name, password (8–256 characters) and entity name.
- Account registry: `~/.ordodesk/account.json`. Password verifier: salted PBKDF2-SHA256, 600,000 iterations.
- Vault configuration: `~/.ordodesk/settings.json`.
- Account is single-owner; entity filtering is not multi-user access control.

## Browser

- Native toolbar: Dashboard, Settings, + Browser tab, Back, Forward, Reload, Stop, address, Go.
- Web browser: enter an address or choose New tab.
- Shortcuts: Ctrl+T new tab, Ctrl+L address, Ctrl+W close web tab.
- The dashboard and external browser use separate Qt WebEngine profiles.
- Browser tabs use an off-the-record profile. Public HTTP/HTTPS sites load within OrdoDesk, not in an external browser application. Literal private/local addresses and non-HTTP schemes are blocked for external web tabs.
- External page downloads prompt for a destination.

## AI agent

1. Install a current version of Ollama and compatible local model weights separately.
2. Open AI Agent > Start engine > Refresh models.
3. Select an installed model, enter a request, optionally attach notes from Vault browser, select context consent and Run local agent.
4. Export response or draft a task. Records-only brief works without a model.

Ollama process: 127.0.0.1:11435, OLLAMA_NO_CLOUD=1. No automatic model downloads. No direct cloud API. The model cannot execute commands or write to the vault.

## Vault records

- Existing vault files: read-only.
- Managed writes: explicit opt-in; reset on restart/sign-out.
- New records: `OrdoDesk Records` folder.
- Notes: UTF-8 Markdown, flat scalar frontmatter.
- Project: `type: project`, `title`, `organization`, `status`, `owner`, `due`.
- Task: Markdown `- [ ]` and `- [x]`, date `📅 YYYY-MM-DD` or `[due:: YYYY-MM-DD]`.
- Transaction: `type: transaction`, `date`, `kind: income` or `expense`, positive `amount` (USD), `category`, `account`.
- Event: `type: event`, `date`.
- Goal: `type: goal`, `current`, `target`, `unit`.
- Vault transaction notes: income/expense register. Enterprise Finance: separate double-entry books.
- Recurring tasks remain managed by Obsidian.
- Markdown scan limit: 30,000 files, 2 MB per note; attachment downloads: 20 MB per file.

## Tests

`python -m unittest discover -s tests -v`

`node tests/test_frontend.cjs` (optional development check).

Runtime dependencies: Python and PySide6; Ollama and model weights optional for AI. The one-time runtime installation may require internet or offline wheels. No cloud service is required for application operation. See TEST_RESULTS.txt for validation results.

## Enterprise modules

Data: ~/.ordodesk/enterprise.sqlite3 (entity ID on every record, account, journal and reward entry). Fictional data: ~/.ordodesk/fictional-demo.sqlite3 and bundled DemoVault; separate from real entities.

| Module | Controls |
|---|---|
| Executive | Dashboard, objective register, key results, measured progress |
| Finance | Chart of accounts, balanced multi-line journals, reversals, general ledger, trial balance, income statement, balance sheet, monthly account budgets and CSV |
| Projects | Kanban, date-based Gantt, milestones, entity-scoped dependencies |
| Operations | Tasks, recurring templates, SOP and workflow registers, status / owner |
| Personnel | Personnel, officers, reporting relationships, assignments, appointments |
| Governance | Resolutions, minutes, approval decisions, organization chart |
| Records | Vault register, archive status, history, local record restoration |
| Inventory | Assets, stock receipts/issues, quantities, reorder levels, purchase orders |
| Communications | Email .eml import/export, correspondence, meeting records |
| Calendar | Monthly view, business/agricultural/ecclesiastical event categories |
| Intelligence | Reports, scheduled snapshots, local AI |
| Rewards | Explicit rule initialization, early-completion ledger, undo, cap and audit |

Entity selector: one registered entity or all registered entities. Combined finance view aggregates posted amounts without inter-entity eliminations. Finance postings are USD, not a tax or statutory reporting package. ERP schedules run while OrdoDesk is open; recurring occurrence keys prevent repeated generation. Existing vault recurrence is still controlled by Obsidian.

Rewards operate only on ERP task completion transitions, not imported vault status or a separate existing DRMA deployment. A rule must be activated for each entity before any award. A completion must be before the previously recorded due date. Undo reverses awarded tokens; re-completion is subject to the daily gross award cap.

Email uses local .eml files; direct mailbox sync and sending are not configured. Workflow records provide ordered tasks and manual status; no BPM execution engine. Records history tracks ERP revisions and entity-matched managed note mutations, not third-party edits. Local reports and drafts require manual review.


## ICC and AI Personnel

1. Extract this release to a new folder. Keep the previous release until you verify the update.
2. Start OrdoDesk and sign in. Account and enterprise data remain in the existing ~/.ordodesk directory.
3. Register APTHCRY as its own entity using Account. Connect the desired vault using Settings.
4. Select **AI Personnel**, then choose the entity and agent. The 13 fictional personnel profiles and portraits are included. Irene Cho is Director of Wellness & Apothecary.
5. Start the local Ollama engine and refresh models. Install local model weights separately beforehand. Choose a model, or set an installed-model override per agent. Instructions and model overrides are saved per entity and agent.
6. Use Individual memory to enter reference material or import an explicitly authorized Markdown note. The application copies the note into the agent's memory; updates to the original require re-import or manual replacement. For PDFs, provide extracted text or Markdown. Retrieval uses keyword-ranked text chunks, not model fine-tuning. Recent private chats are included in later requests; model context is bounded.
7. Send a direct message or assign a task from the agent's profile. Review the generated draft.
8. Select **ICC**, select an entity and model, choose New meeting, enter agenda and select participants. Add executive remarks. Next runs one speaking turn; Run round runs one turn per participant sequentially. Each participant receives the agenda, recent ICC turns, and their own retrieved memory. The selected agents may propose delegated tasks in the specified format; approve or reject, then run an approved task. Outputs are drafts, not external actions.
9. Close or reopen meetings, export minutes as Markdown and export all selected-entity ICC records as JSON.

### Persistence and backup

- ICC database: ~/.ordodesk/icc.sqlite3. Demonstration ICC: ~/.ordodesk/icc-demo.sqlite3.
- Agent registry, biographies, headshots, signatures and training templates: PersonnelRegistry/ in the install directory. Copy that folder into Obsidian if desired.
- Export ICC data as JSON for readable archival access. For complete restoration, close OrdoDesk and back up the entire ~/.ordodesk folder and PersonnelRegistry directory to encrypted media. Restore the folder to the same location before launching. The JSON export is not an automated restore/import format.
- ICC data is local, not encrypted by OrdoDesk; protect the computer and backup media. The local owner can access all entity records.
- Agent memory and private conversations are isolated by entity and agent in storage and retrieval. ICC participants see recent generated meeting contributions; an agent may disclose relevant information from its own sources when speaking. Only import documents authorized for that entity and meeting. The application does not automatically modify the vault, send email, make payments, publish content, or grant real-world authority to personas.
- One local model engine serves independent contexts sequentially; separate model instances and weight files are not required. No model weights or mailboxes are bundled; no agents have completed curriculum training.
- The thirteen college-aged portraits are generated fictional headshots; the academic references are training targets.

## Agent training — v0.5

1. Open **Agent training**, select an entity, agent and module. Each role has original applied exercises, with reference targets retained from the personnel registry; university materials are not bundled.
2. Import owner-authorized vault notes or attach the agent's existing memory to a module. Sources are copied locally. For PDFs, first supply text extracted locally to Markdown. No external fetching occurs.
3. Select an installed local Ollama model (or use the agent's saved override). Generate study notes. Review them, then explicitly approve into private memory if useful. AI notes are labeled secondary references, not primary sources. Source excerpts and hashes are recorded.
4. Run an isolated fictional assessment. The agent receives only the module's attached source excerpts (up to six, first 1,500 characters each) and the case, not prior attempts, private chat, rubric answers or human review scores. Use shorter relevant excerpts for lengthy documents. Assessment cases are not current operational records.
5. Review each criterion: 0 = absent/incorrect, 1 = partial, 2 = satisfactory. Suggested internal threshold: at least 7/8, with no zeros. A human must enter findings and all four ratings. The latest attempt determines current status; old attempts and reviews remain available. A passed module is not a professional license or a claim of university attendance.
6. The dashboard reflects actual stored reviews, not synthetic proficiency measurements. Initial progress is zero. Source snapshots persist in history even after memory removal; protect the exported records accordingly.
7. Export via **ICC > Export ICC data** to include training studies, attached source IDs, assessments and reviewer findings. Portable curriculum Markdown files are in PersonnelRegistry/Curriculum. Existing ICC database files migrate additively on startup; use a backup before installation.

This is source retrieval, supervised study, and evaluated performance of a local model, not weight fine-tuning. No professional credential is issued, and training does not grant authority, external privileges or automatic task execution.

## Library silos and recurring agent duties — v0.6

Library silos are scoped by selected entity and persona. Source files remain in their existing Obsidian vault locations. No physical reorganization or bulk access is performed on installation.

1. Select **Library silos**, choose entity and agent, enter a vault-relative folder or individual document path, and preview. The exact file list and content hashes are reviewed before grant. Grant copies the authorized snapshots into only that agent's memory. Folder assignment is recursive but bounded to 200 supported files and 20 MB extracted text; hidden paths and symlinks are excluded. Root-wide assignment is prohibited. Empty text files are excluded.
2. Markdown and UTF-8 text are supported directly. For local PDF extraction install pypdf from a trusted local package (optional requirements-library.txt). Text-based PDFs are extracted with page markers, up to 500 pages, 20 MB file size and 1,000,000 characters per source. Encrypted or scanned-without-text PDFs fail explicitly; OCR locally first. No network request is made for extraction. A whole-folder grant is rejected if an included source cannot be safely extracted within these bounds.
3. All new vault imports are recorded as one-document assignments (private by default). Existing manually entered memory and previous-release copies remain private agent memory. In direct chat and local task drafts the agent can retrieve its own approved memories. Training modules require explicit links to the applicable agent's memory; assessment contexts include only linked excerpts. No sharing to other agents by default.
4. Enable ICC sharing per assignment only when those sources may be discussed in the boardroom. ICC turns receive only those explicitly board-enabled silo sources, plus shared meeting turns and agenda; private chat history and unassigned memory are excluded. This prevents automatic cross-agent retrieval but cannot guarantee that a human-provided agenda, previous shared turns or AI-generated statements never contain sensitive information.
5. Review source updates before refreshing. New files and changed content are not silently included. Confirmation checks the reviewed manifest against the current content. Unchanged snapshots retain IDs; modified/removed snapshots are retired, and module links transfer to changed replacements. Revocation removes active grant memory and associated training links, blocks reuse of affected approved study notes and suppresses prior private chat context for that agent. Original files are untouched. Audit snapshots, prior work products, meeting turns already shared, other separately authorized copies, and manually copied content are not automatically erased. Close or start a new meeting to avoid reusing old shared turns. No OS-level filesystem sandboxing or encryption is claimed.

### Duties

Open **Agent duties** and set entity, role, title, instructions, frequency, first occurrence, and authorization. Defaults offer role-specific draft instructions and next 9 AM in the computer's local time. Daily, weekly, monthly, quarterly and annual schedules are supported. Monthly schedules preserve the original day, clamping shorter months. The server checks every ~30 seconds while running, and Check due duties checks immediately. Overdue schedules coalesce to one latest occurrence rather than replaying all missed work. Generated tasks are owner-authorized draft assignments. Automatic drafting is optional and requires a selected installed local model and running local engine; otherwise tasks wait in the approved queue. One automatic draft at a time per active council, error recorded rather than repeatedly retried; manually Run draft after resolving the error. Pause stops future queueing and automatic starts, but in-flight inference can finish and previously queued tasks remain available. No external send, publishing, spending, or vault changes are automated.

Duty performance counts reflect actual generated tasks, draft-ready results and recorded unresolved errors—not hypothetical productivity or workforce measurements. Exports include grants, source mappings, training records, duty schedules and runs. Close OrdoDesk and back up ~/.ordodesk and the registry before updating.

## Agent Development Studio — v0.7

Open **Development studio**, select the entity and agent. All thirteen characters have independently editable default settings. No previous persona, roster identity key, portrait or source file is overwritten.

- Identity & duties: edit display name, role, department, fictional biography, voice, values, interests, habits, boundaries, reporting, duties, delegated authority, approval requirements, performance indicators and continuing-development goals. Twelve sliders are authoring preferences on a 0–100 scale, not measured personality traits. Save a revision with a reason. Revision history permits restoring prior configurations as a new revision; all revisions persist locally per entity and agent.
- Irene Cho's authored default voice is bubbly, expressive and lightly flirtatious in welcome casual adult interactions, with professional ICC and wellness duties. Orla McLocklan is reserved and exacting, with precise evidence recall. Precise recall boosts exact phrase and repeated-term retrieval and directs the model to cite titles/locators; it is not guaranteed photographic memory. All settings are editable. Other personalities are proposed defaults.
- The effective profile is applied to direct chat, local task drafting and ICC turns. Training uses the effective role and name; assessed curricula remain isolated from chat and reviewer scores. All profiles are fictional and cannot grant external permissions. Do not put confidential source documents in identity fields; use library silos.
- Memory: create owner-written records, classify as core, semantic, episodic, procedural, corrective, working or shared, adjust priority, pin, archive, restore by unarchiving, edit or remove from active retrieval. Source snapshots stay immutable; edit metadata only and refresh source contents through Library silos. Corrections must be owner-written. To share owner-written memory in ICC, choose shared category and explicitly confirm permission; document sharing is set separately in Library silos. Private memory and private chat do not enter ICC retrieval. Manual agenda and prior shared turns are still shared. Retrieval remains bounded to four chunks, up to two from pinned sources; priorities break relevance ties. Exact recall uses quoted and literal phrases. Archived sources are excluded from assessment and ordinary retrieval, even after source refresh. Edits and archiving suppress earlier private chat context and invalidate affected adopted study notes; historical exports and past shared turns retain prior content.
- Memory revisions include prior and saved content. Removal deletes active memory and associated module links, not audit history. Inspect/edit active memory history or export ICC data for historical removed records. This is not secure erasure.
- Development reviews: record human observations and agreed actions at one-on-one or ICC reviews. Reviews do not automatically become instructions: enter explicitly approved corrections under Memory or edit the profile. No actual performance is fabricated or scored automatically.
- Recurring duties: use Agent duties to create, edit, pause and resume schedules. Editing preserves prior generated task history and stores the old schedule in ICC exports; assignments already queued are unchanged. Changes affect future occurrences and automatic starts. Library permissions remain in Library silos and assessments in Agent training.
- Back up ~/.ordodesk and the registry before installing. The SQLite schema changes are additive. Export ICC data includes profile settings, revisions, memory metadata/audit history, development reviews, and duty revisions. All authoring controls refine prompt/context and retrieval, not model weights.

Live model personality fidelity, photographic-recall behavior, and desktop operation are unverified; included automated tests use a deterministic adapter and frontend rendering checks.
