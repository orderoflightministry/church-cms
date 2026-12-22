// Officer tasks: give a task to one or more officers or directors, with a due date, priority and a running list of updates.
// Each task is a note. The officers it is given to get an email, and it is posted in the officers' chat (Slack, Teams,
// Discord or Google Chat) when that is set up. A reminder goes out the day before it is due and again once it is overdue.
const { fileSafe } = require('./store');
const { BookError, today, addDays } = require('./books');
const { sendEmails } = require('./mailer');
const { postChat, mention } = require('./chat');

const FOLDER = 'Officer Tasks';
const STATUSES = ['Open', 'In progress', 'Waiting', 'Done', 'Cancelled'];
const PRIORITIES = ['Normal', 'High', 'Urgent'];
const CLOSED = ['Done', 'Cancelled'];
const fail = msg => { throw new BookError(msg); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const yes = v => v === true || v === 'true' || v === 'on';
const esc = s => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const stamp = () => { const d = new Date(); return `${today()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

class Tasks {
  // org gives the officers; config() returns the email and chat accounts from config.json.
  constructor(store, books, org, config) { this.s = store; this.b = books; this.org = org; this.config = config; }

  ready() { const c = this.config(); return { email: !!(c.smtp_host && (c.smtp_from || c.smtp_user)), chat: !!c.chat_webhook }; }

  officers() { return this.org.officers(); }
  officer(id) { return this.officers().find(o => o.id === String(id)); }
  // A task note written in Obsidian (or by the daily briefing) can name an officer by record id, email or office title.
  resolve(v) {
    const k = String(v || '').trim().toLowerCase(), all = this.officers().filter(o => o.current);
    return (all.find(o => o.id.toLowerCase() === k) || all.find(o => String(o.email_shown).toLowerCase() === k) || all.find(o => String(o.title).toLowerCase() === k))?.id || String(v);
  }

  all() {
    const t = today();
    return this.s.list(FOLDER).map(x => {
      const assigned = [...new Set((Array.isArray(x.assigned) ? x.assigned : x.assigned ? [x.assigned] : []).map(v => this.resolve(v)))];
      const status = STATUSES.includes(x.status) ? x.status : 'Open', open = !CLOSED.includes(status);
      return { ...x, title: String(x.title || x.id), assigned, status, open, priority: PRIORITIES.includes(x.priority) ? x.priority : 'Normal',
        notify_email: x.notify_email === undefined ? true : yes(x.notify_email), notify_chat: x.notify_chat === undefined ? true : yes(x.notify_chat), notify_pending: yes(x.notify_pending),
        updates: Array.isArray(x.updates) ? x.updates : [], reminded: Array.isArray(x.reminded) ? x.reminded : [],
        overdue: open && isDate(x.due) && x.due < t, due_soon: open && isDate(x.due) && x.due >= t && x.due <= addDays(t, 3),
        names: assigned.map(id => this.officer(id)).filter(Boolean).map(o => `${o.display} (${o.title})`) };
    }).sort((a, b) => (a.open === b.open ? 0 : a.open ? -1 : 1) || (a.due || '9999').localeCompare(b.due || '9999') || PRIORITIES.indexOf(b.priority) - PRIORITIES.indexOf(a.priority) || a.title.localeCompare(b.title));
  }
  task(id) { return this.all().find(x => x.id === String(id)); }

  newId(title) {
    const base = `${today()} ${title}`.slice(0, 100);
    let id = base, i = 2;
    while (this.task(id)) id = `${base} ${i++}`;
    return id;
  }

  // Save a task. notify: tell the officers now (on a new task, or when "Let them know" is ticked on a change).
  async save(input, originalId) {
    const existing = originalId ? this.task(originalId) : null;
    if (originalId && !existing) fail('Task not found.');
    const title = String(input.title || '').trim();
    if (!title) fail('Say what the task is.');
    const assigned = [...new Set((Array.isArray(input.assigned) ? input.assigned : input.assigned ? [input.assigned] : []).map(String))];
    // A task handed over from the Council may come in before an officer is chosen for it.
    if (!assigned.length && !input.allow_unassigned && !existing?.council_task) fail('Choose who the task is for.');
    for (const id of assigned) if (!this.officer(id)) fail('Unknown officer.');
    if (input.due && !isDate(input.due)) fail('Enter the due date.');
    const status = STATUSES.includes(input.status) ? input.status : existing?.status || 'Open';
    const t = {
      id: existing ? existing.id : this.newId(title), title, details: String(input.details || ''), assigned, due: input.due || '',
      priority: PRIORITIES.includes(input.priority) ? input.priority : 'Normal', status, entity: input.entity || existing?.entity || 'main',
      assigned_by: String(input.assigned_by ?? existing?.assigned_by ?? '').trim(), created: existing?.created || stamp(),
      done_on: CLOSED.includes(status) ? existing?.done_on || today() : '',
      notify_email: input.notify_email === undefined ? existing?.notify_email ?? true : yes(input.notify_email),
      notify_chat: input.notify_chat === undefined ? existing?.notify_chat ?? true : yes(input.notify_chat),
      updates: existing?.updates || [], reminded: existing && existing.due === (input.due || '') ? existing.reminded : [],
    };
    const councilTask = String(input.council_task ?? existing?.council_task ?? '').trim();
    if (councilTask) t.council_task = councilTask;
    const changes = existing ? [
      existing.status !== t.status && `Status: ${t.status}`, existing.due !== t.due && `Due date: ${t.due || 'none'}`,
      existing.priority !== t.priority && `Priority: ${t.priority}`,
      existing.assigned.join() !== t.assigned.join() && `Given to: ${t.assigned.map(id => this.officer(id)?.display).join(', ')}`,
    ].filter(Boolean) : [];
    if (changes.length) t.updates = [...t.updates, { at: stamp(), by: t.assigned_by || 'DRMA', text: changes.join('. ') }];
    this.write(t);
    const sent = !existing || yes(input.notify) ? await this.notify(this.task(t.id), existing ? 'changed' : 'new', changes.join('. ')) : [];
    return { ...this.task(t.id), sent };
  }

  // Add a note to a task's running list (what was done, a question, a reply an officer sent by email or chat).
  async addUpdate(id, { text, by, status, notify }) {
    const x = this.task(id); if (!x) fail('Task not found.');
    if (!String(text || '').trim() && !status) fail('Write the update.');
    const st = STATUSES.includes(status) ? status : x.status;
    const line = [String(text || '').trim(), st !== x.status ? `Status: ${st}` : ''].filter(Boolean).join(' · ');
    const t = { ...x, status: st, done_on: CLOSED.includes(st) ? x.done_on || today() : '', updates: [...x.updates, { at: stamp(), by: String(by || '').trim() || x.assigned_by || 'DRMA', text: line }] };
    this.write(t);
    const sent = yes(notify) ? await this.notify(this.task(id), 'update', line) : [];
    return { ...this.task(id), sent };
  }

  remove(id) { if (!this.s.remove(FOLDER, id)) fail('Task not found.'); }

  write(t) {
    const clean = { ...t };
    for (const k of ['open', 'overdue', 'due_soon', 'names', '_file', '_body']) delete clean[k];
    const who = t.assigned.map(id => this.officer(id)).filter(Boolean);
    const body = `# ${t.title}\n\n**For:** ${who.map(o => `${o.person && this.b.contact(o.person) ? this.b.link(this.b.contact(o.person), o.display, false) : o.display} (${o.title})`).join(', ') || '—'}\n`
      + `**Due:** ${t.due || 'no date'} · **Priority:** ${t.priority} · **Status:** ${t.status}${t.assigned_by ? ` · **From:** ${t.assigned_by}` : ''}\n\n${t.details ? t.details + '\n\n' : ''}`
      + (t.updates.length ? `## Updates\n\n| When | By | Update |\n|---|---|---|\n${t.updates.map(u => `| ${u.at} | ${esc(u.by)} | ${esc(u.text)} |`).join('\n')}\n` : '');
    return this.s.save(FOLDER, { ...clean, tags: ['church-cms/task'] }, `${String(t.created || today()).slice(0, 4)}/${fileSafe(t.id)}.md`, body);
  }

  // Email each officer the task and post it in the chat. Returns who was reached; failures are listed, not thrown.
  async notify(x, why, note = '') {
    const cfg = this.config(), ready = this.ready(), church = this.s.readSettings().name || 'the church';
    const who = x.assigned.map(id => this.officer(id)).filter(Boolean);
    const head = { new: 'New task', changed: 'Task changed', update: 'Task update', reminder: 'Reminder: task due tomorrow', overdue: 'Overdue task' }[why] || 'Task';
    const due = x.due ? `Due ${x.due}` : 'No due date';
    const out = [];
    if (x.notify_email && ready.email) {
      const list = who.filter(o => o.email_shown);
      for (const o of who.filter(o => !o.email_shown)) out.push({ name: o.display, via: 'email', ok: false, error: 'no email address' });
      if (list.length) {
        const msgs = list.map(o => ({ to: o.email_shown, subject: `${head}: ${x.title}`,
          text: `${o.display.split(/\s+/)[0]},\n\n${head} from ${x.assigned_by || church}:\n\n${x.title}\n${due} · Priority: ${x.priority} · Status: ${x.status}\n`
            + `${x.details ? `\n${x.details}\n` : ''}${note ? `\n${note}\n` : ''}${who.length > 1 ? `\nAlso given to: ${who.filter(w => w !== o).map(w => `${w.display} (${w.title})`).join(', ')}\n` : ''}`
            + `\nReply to this email with questions or when it is done.\n\n${church}` }));
        let res; try { res = await sendEmails(cfg, msgs); } catch (e) { res = msgs.map(() => ({ ok: false, error: e.message })); }
        list.forEach((o, i) => out.push({ name: o.display, via: 'email', to: o.email_shown, ok: res[i].ok, error: res[i].error || '' }));
      }
    }
    if (x.notify_chat && ready.chat) {
      const text = `*${head}:* ${x.title}\n${who.length ? `For: ${who.map(o => mention(cfg, o.chat_id, o.display)).join(', ')}\n` : ''}${due} · Priority: ${x.priority} · Status: ${x.status}`
        + `${x.details && why === 'new' ? `\n${x.details}` : ''}${note ? `\n${note}` : ''}${x.assigned_by ? `\nFrom: ${x.assigned_by}` : ''}`;
      try { const r = await postChat(cfg, text); out.push({ name: `Officers' chat (${r.app})`, via: 'chat', ok: true }); }
      catch (e) { out.push({ name: "Officers' chat", via: 'chat', ok: false, error: e.message }); }
    }
    return out;
  }

  // Tasks saved straight into the vault (by the daily briefing, or typed in Obsidian) with notify_pending: true
  // are sent to their officers on the next check, then marked sent.
  async sendPending() {
    const ready = this.ready();
    if (!ready.email && !ready.chat) return [];
    const done = [];
    for (const x of this.all().filter(x => x.open && x.notify_pending)) {
      if (!x.assigned.some(id => this.officer(id))) continue;
      const sent = await this.notify(x, 'new');
      this.write({ ...x, notify_pending: false, updates: [...x.updates, { at: stamp(), by: 'DRMA', text: `Sent to ${x.names.join(', ')}` }] });
      done.push({ task: x.id, why: 'new', sent });
    }
    return done;
  }

  // Reminders: the day before a task is due, and the day after it was due if still open. Each goes out once.
  async sendReminders() {
    const ready = this.ready();
    if (!ready.email && !ready.chat) return [];
    const t = today(), done = await this.sendPending();
    for (const x of this.all().filter(x => x.open && x.due)) {
      const why = x.due === addDays(t, 1) ? 'reminder' : x.due < t && x.due >= addDays(t, -7) ? 'overdue' : '';
      if (!why || x.reminded.includes(why)) continue;
      const sent = await this.notify(x, why);
      this.write({ ...x, reminded: [...x.reminded, why] });
      done.push({ task: x.id, why, sent });
    }
    return done;
  }
}

module.exports = { Tasks, FOLDER, STATUSES, PRIORITIES };
