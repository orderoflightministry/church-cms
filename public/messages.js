// DRMA™ messages: texts and emails to groups, the sent log, birthday and anniversary wishes, and the
// accounts used to send (Twilio for texts, the church's mail server for email, WordPress for events).
// Shares helpers and state (S) with app.js.

let msgTab = 'compose';
const MSG_TABS = [['compose', 'Write'], ['sent', 'Sent'], ['wishes', 'Birthdays and reminders'], ['setup', 'Set up']];
const CHANNELS = [['both', 'Text, or email if no mobile'], ['text', 'Text only'], ['email', 'Email only']];

views.messages = async () => {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  if (q.get('event')) msgTab = 'compose';
  const d = await get('/api/messages');
  const tabs = `<div class="tabs no-print">${MSG_TABS.map(([k, l]) => `<button class="${msgTab === k ? 'primary' : ''}" onclick="msgTab='${k}';render()">${l}</button>`).join(' ')}</div>`;
  const notReady = !d.ready.text && !d.ready.email ? `<div class="panel warn">Nothing can be sent until texting or email is set up. <a href="#/messages" onclick="msgTab='setup';render();return false">Set it up</a></div>` : '';
  main(`<h1>Messages</h1>${tabs}${notReady}<div id="msg-body"></div>`);
  await MSG_VIEWS[msgTab](d, q);
};

const MSG_VIEWS = {
  async compose(d, q) {
    const ev = await get(`/api/events?from=${S.today}&to=9999-12-31`);
    const people = S.contacts.filter(c => !['vendor', 'customer', 'organization'].includes(c.kind));
    const pre = q.get('event');
    $('#msg-body').innerHTML = `<form id="mf" class="panel">
      <div class="row"><label>To<select name="group" id="mg">
        <option value="everyone">Everyone in People</option><option value="members">Members</option><option value="officers">Officers and directors</option>
        ${S.programs.length ? `<optgroup label="A ministry">${S.programs.map(p => `<option value="ministry|${esc(p.id)}">${esc(p.name)}</option>`).join('')}</optgroup>` : ''}
        ${d.households.length ? `<optgroup label="A household">${d.households.map(h => `<option value="household|${esc(h)}">${esc(h)}</option>`).join('')}</optgroup>` : ''}
        ${ev.events.length || pre ? `<optgroup label="Everyone registered for">${ev.events.map(e => `<option value="event|${esc(e.id)}" ${e.id === pre ? 'selected' : ''}>${esc(e.date)} ${esc(e.title)}</option>`).join('')}${pre && !ev.events.some(e => e.id === pre) ? `<option value="event|${esc(pre)}" selected>${esc(pre)}</option>` : ''}</optgroup>` : ''}
        <option value="people">People I choose…</option></select></label>
        <label>Send by<select name="channel" id="mch">${[...CHANNELS, ['app', 'Only the members app'], ['chat', "Only the officers' chat"]].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label></div>
      <div class="row"><label class="fit"><span>Also send an app notification</span><input type="checkbox" name="push" ${d.ready.push ? '' : 'disabled title="Set up OneSignal in Set up first"'}></label>
        <label class="fit"><span>Also post it on the app's news</span><input type="checkbox" name="news" ${d.ready.app ? '' : 'disabled title="Connect the members app in Set up first"'}></label>
        <label class="fit"><span>Also post it in the officers' chat</span><input type="checkbox" name="chat" ${d.ready.chat ? '' : 'disabled title="Set up the officers\' chat in Set up first"'}></label></div>
      <div id="mpick" class="chips" style="display:none;max-height:180px;overflow:auto">${people.map(c => `<label style="display:inline-flex;gap:4px;align-items:center;margin:0 12px 6px 0"><input type="checkbox" name="ids" value="${esc(c.id)}" style="width:auto">${esc(c.name)}</label>`).join('')}</div>
      <label>Subject (for email)<input name="subject" placeholder="This Sunday at ${esc(S.settings.name || 'church')}"></label>
      <label>Message<textarea name="body" rows="6" id="mbody" placeholder="Hi {first_name}, …"></textarea></label>
      <p class="muted" id="mcount"></p>
      <p class="muted">Put <code>{first_name}</code>, <code>{name}</code>, <code>{church}</code> or <code>{member_id}</code> in the message and each person gets their own. People marked "no texts" or "no emails" are skipped. Texts include Twilio's opt-out: anyone who replies STOP gets no more texts.</p>
      <div class="actions"><button type="button" id="mprev">Who will get it?</button><button class="primary">Send</button></div><div id="mwho"></div></form>`;
    const to = () => {
      const g = $('#mg').value;
      if (g === 'people') return { group: 'people', ids: $$('#mf [name=ids]:checked').map(i => i.value) };
      const [group, id] = g.split('|'); return { group, id };
    };
    $('#mg').onchange = () => $('#mpick').style.display = $('#mg').value === 'people' && $('#mch').value !== 'app' ? '' : 'none';
    $('#mch').onchange = () => { const app = ['app', 'chat'].includes($('#mch').value); $('#mg').closest('label').style.display = app ? 'none' : ''; $('#mg').onchange(); if ($('#mch').value === 'app' && d.ready.push) $('#mf [name=push]').checked = true; };
    $('#mbody').oninput = () => { const n = $('#mbody').value.length; $('#mcount').textContent = n ? `${n} characters${n > 160 ? `, sent as ${Math.ceil(n / 153)} texts each` : ''}` : ''; };
    const preview = async () => {
      if ($('#mch').value === 'chat') { $('#mwho').innerHTML = "<p>Posted in the officers' chat only.</p>"; return { total: "the officers' chat", app: true, chat: true }; }
      if ($('#mch').value === 'app') { $('#mwho').innerHTML = '<p>Everyone who has the members app (as a notification and/or on its news page).</p>'; return { total: 'everyone with the app', app: true }; }
      const p = await act(() => post('/api/messages/preview', { to: to() })); $('#mwho').innerHTML = `<p>${p.total} ${p.total === 1 ? 'person' : 'people'}: ${p.text} can get texts, ${p.email} can get email.${p.none.length ? ` <span class="warn">No way to reach: ${esc(p.none.join(', '))}.</span>` : ''}</p>`; return p; };
    $('#mprev').onclick = preview;
    $('#mf').onsubmit = async e => {
      e.preventDefault();
      const v = form($('#mf'));
      const p = await preview();
      if (!confirm(p.chat ? "Post this in the officers' chat now?" : p.app ? 'Send this to everyone with the members app now?' : `Send this to ${p.total} ${p.total === 1 ? 'person' : 'people'} now${v.push || v.news ? ', and to the members app' : ''}?`)) return;
      const r = await act(() => post('/api/messages/send', { channel: v.channel, subject: v.subject, body: v.body, to: to(), push: !!v.push, news: !!v.news, chat: !!v.chat }));
      toast(`Reached ${r.reached} of ${r.total}`, r.reached < r.total);
      msgTab = 'sent'; location.hash = '#/messages'; render();
    };
  },
  async sent(d) {
    $('#msg-body').innerHTML = d.log.length ? `<table><tr><th>Sent</th><th>What</th><th>Kind</th><th>By</th><th class="n">Reached</th></tr>${d.log.map(m => `<tr class="click" onclick='viewMessage(${JSON.stringify(m.id)})'>
      <td>${esc(String(m.sent_at).replace('T', ' '))}</td><td>${esc(m.subject || String(m.body).slice(0, 60))}</td><td>${esc(m.kind)}</td><td>${esc(m.channel)}</td><td class="n ${m.reached < m.total ? 'warn' : ''}">${m.reached} of ${m.total}</td></tr>`).join('')}</table>` : '<p class="muted">Nothing sent yet.</p>';
  },
  async wishes(d) {
    const s = d.settings;
    $('#msg-body').innerHTML = `<h2>Coming up in the next 30 days</h2>${d.upcoming.length ? `<table><tr><th>Date</th><th>Person</th><th>Occasion</th></tr>${d.upcoming.map(u => `<tr><td>${esc(u.date)}</td><td><a href="#/person/${encodeURIComponent(u.contact)}">${esc(u.name)}</a></td><td>${esc(u.what)}${u.years ? ` (${u.years})` : ''}</td></tr>`).join('')}</table>` : '<p class="muted">No birthdays or anniversaries in the next 30 days. Add them on each person\'s record.</p>'}
      <form id="wf" class="panel" style="margin-top:16px"><h2 style="margin-top:0">Birthday and anniversary wishes</h2>
        <div class="row"><label class="fit"><span>Send wishes automatically</span><input type="checkbox" name="wishes_on" ${s.wishes_on === false || s.wishes_on === 'false' ? '' : 'checked'}></label>
          <label>Send by<select name="wishes_channel">${CHANNELS.map(([v, l]) => `<option value="${v}" ${(s.wishes_channel || 'both') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label>Not before (hour of the day)<select name="wishes_hour">${Array.from({ length: 15 }, (_, i) => i + 7).map(h => `<option value="${h}" ${Number(s.wishes_hour ?? 9) === h ? 'selected' : ''}>${h <= 12 ? h : h - 12}:00 ${h < 12 ? 'am' : 'pm'}</option>`).join('')}</select></label></div>
        <label>Birthday message<textarea name="birthday_message" rows="2">${esc(s.birthday_message)}</textarea></label>
        <label>Anniversary message<textarea name="anniversary_message" rows="2">${esc(s.anniversary_message)}</textarea></label>
        <h2>Event reminders</h2>
        <div class="row"><label>Send by<select name="reminder_channel">${CHANNELS.map(([v, l]) => `<option value="${v}" ${(s.reminder_channel || 'both') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
        <label>Reminder message<textarea name="event_reminder_message" rows="2">${esc(s.event_reminder_message)}</textarea></label>
        <p class="muted">Wishes and reminders go out while DRMA™ is open: it checks when it starts and every 15 minutes, and never sends the same one twice. Reminders can use <code>{event}</code>, <code>{when}</code>, <code>{location}</code> and <code>{at_location}</code>.</p>
        <div class="actions"><button class="primary">Save</button><button type="button" id="wrun">Send anything due now</button></div></form>`;
    $('#wf').onsubmit = async e => { e.preventDefault(); const v = form($('#wf')); v.wishes_on = !!v.wishes_on; S = await act(() => post('/api/settings', v), 'Saved'); render(); };
    $('#wrun').onclick = async () => { const r = await act(() => post('/api/messages/run')); toast(r.sent ? `Sent ${r.sent}` : 'Nothing due right now'); };
  },
  async setup() {
    const c = await get('/api/messaging/config');
    const f = (k, label, type = 'text', ph = '') => `<label>${label}<input type="${type}" name="${k}" value="${esc(c[k])}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
    const secret = (k, label, set) => `<label>${label}<input type="password" name="${k}" placeholder="${set ? 'Saved. Type a new one to replace it.' : ''}" autocomplete="new-password"></label>`;
    $('#msg-body').innerHTML = `<form id="cf">
      <div class="panel"><h2 style="margin-top:0">Text messages ${c.ready.text ? '<span class="pill paid">ready</span>' : ''}</h2>
        <p class="muted">Texts are sent through a <a href="https://www.twilio.com/" target="_blank" rel="noopener">Twilio</a> account (pay as you go). In Twilio, buy a number and register it for business texting (A2P 10DLC), then copy the Account SID and Auth Token from the Twilio console.</p>
        <div class="row">${f('twilio_sid', 'Account SID', 'text', 'AC…')}${secret('twilio_token', 'Auth Token', c.twilio_token_set)}${f('twilio_from', 'Your Twilio number', 'text', '+1 555 123 4567')}${f('twilio_service', 'Or a Messaging Service SID', 'text', 'MG… (optional)')}</div></div>
      <div class="panel"><h2 style="margin-top:0">Email ${c.ready.email ? '<span class="pill paid">ready</span>' : ''}</h2>
        <p class="muted">Use the church's own mailbox. For Gmail or Google Workspace: smtp.gmail.com, port 587, and an app password. For Outlook or Microsoft 365: smtp.office365.com, port 587. Your web host's mail works too.</p>
        <div class="row">${f('smtp_host', 'Mail server', 'text', 'smtp.gmail.com')}${f('smtp_port', 'Port', 'number', '587')}<label>Security<select name="smtp_security">${[['starttls', 'STARTTLS (port 587)'], ['ssl', 'SSL (port 465)'], ['none', 'None (this computer only)']].map(([v, l]) => `<option value="${v}" ${(c.smtp_security || 'starttls') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
        <div class="row">${f('smtp_user', 'User name', 'text', 'office@ordolux.org')}${secret('smtp_pass', 'Password or app password', c.smtp_pass_set)}${f('smtp_from', 'Send from (email)', 'email', 'office@ordolux.org')}${f('smtp_from_name', 'Send from (name)', 'text', S.settings.name || '')}</div></div>
      <div class="panel"><h2 style="margin-top:0">Website (WordPress)</h2>
        <p class="muted">Puts events on the site's calendar through The Events Calendar plugin. In WordPress, open Users, your profile, Application Passwords, add one named DRMA, and paste it here.</p>
        <div class="row">${f('wp_url', 'Site address', 'text', 'https://www.ordolux.org')}${f('wp_user', 'WordPress user name')}${secret('wp_app_password', 'Application password', c.wp_app_password_set)}</div></div>
      <div class="panel"><h2 style="margin-top:0">Members app ${c.ready.app ? '<span class="pill paid">connected</span>' : ''} ${c.ready.push ? '<span class="pill paid">notifications ready</span>' : ''}</h2>
        <p class="muted">The members app is the DRMA Members App plugin on your WordPress site (the site address above). Paste its connection key from WordPress, Settings, DRMA Members App. Prayer requests sent in the app then come into the Care Log, and messages can be posted on the app's news.</p>
        <div class="row">${secret('wp_drma_key', 'DRMA connection key', c.wp_drma_key_set)}<div class="fit"><button type="button" onclick="testApp()">Check the connection</button></div></div>
        <p class="muted">App notifications go through a free <a href="https://onesignal.com/" target="_blank" rel="noopener">OneSignal</a> account (the same one the OneSignal plugin on your site uses). In OneSignal, open Settings, Keys and IDs.</p>
        <div class="row">${f('onesignal_app_id', 'OneSignal App ID')}${secret('onesignal_key', 'OneSignal App API key', c.onesignal_key_set)}<div class="fit"><button type="button" onclick="testSend('push')">Test notification</button></div></div></div>
      <div class="panel"><h2 style="margin-top:0">Officers' chat ${c.ready.chat ? `<span class="pill paid">${esc(c.chat_app)}</span>` : ''}</h2>
        <p class="muted">Officer tasks and messages can be posted in a channel your officers share. In <strong>Slack</strong> (free plan works): make a channel such as #officers, then go to api.slack.com/apps, Create New App, From scratch, turn on Incoming Webhooks, Add New Webhook to Workspace, pick the channel and copy the webhook URL. <strong>Microsoft Teams</strong>: in the channel, Workflows, "Post to a channel when a webhook request is received". <strong>Discord</strong>: channel settings, Integrations, Webhooks. <strong>Google Chat</strong>: the space's Apps and integrations, Webhooks.</p>
        <div class="row">${secret('chat_webhook', 'Webhook URL', c.chat_webhook_set)}<div class="fit"><button type="button" onclick="testSend('chat')">Test post</button></div></div>
        <p class="muted">Add each officer's Slack member ID on their record in Officers and Directors so posts @mention them.</p></div>
      <p class="muted">These are saved in config.json in the DRMA™ program folder on this computer, not in your vault, so they are not synced or included in backups.</p>
      <div class="actions"><button class="primary">Save</button></div></form>
      <div class="panel"><h2 style="margin-top:0">Send a test</h2><div class="row"><label>Mobile number or email<input id="tto"></label><div class="fit"><button type="button" onclick="testSend('text')">Test text</button> <button type="button" onclick="testSend('email')">Test email</button></div></div></div>`;
    $('#cf').onsubmit = async e => { e.preventDefault(); await act(() => post('/api/messaging/config', form($('#cf'))), 'Saved'); render(); };
  },
};

async function testSend(channel) {
  const to = ['push', 'chat'].includes(channel) ? '' : $('#tto').value.trim();
  if (!['push', 'chat'].includes(channel) && !to) return toast('Enter where to send the test.', true);
  // Save what was typed first, so the test uses it without a separate click on Save.
  if ($('#cf')) await act(() => post('/api/messaging/config', form($('#cf'))));
  await act(() => post('/api/messaging/test', { channel, to }), { text: 'Test text sent', email: 'Test email sent', push: 'Test notification sent', chat: 'Test posted in the chat' }[channel]);
}
async function testApp() {
  if ($('#cf')) await act(() => post('/api/messaging/config', form($('#cf'))));
  const r = await act(() => post('/api/messaging/app-test'));
  toast(`Connected to ${r.name}${r.events_calendar ? '' : ' (The Events Calendar is not active there)'}`);
}
async function viewMessage(id) {
  const m = await get(`/api/messages/${encodeURIComponent(id)}`);
  modal(`<h1>${esc(m.subject || m.kind)}</h1><p class="muted">${esc(String(m.sent_at).replace('T', ' '))} · by ${esc(m.channel)} · reached ${m.reached} of ${m.total}</p>
    <p style="white-space:pre-wrap">${esc(m.body)}</p>
    <table><tr><th>Name</th><th>By</th><th>To</th><th>Result</th></tr>${(m.results || []).map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.via)}</td><td>${esc(r.to)}</td><td class="${r.ok ? 'good' : 'bad'}">${r.ok ? 'sent' : esc(r.error)}</td></tr>`).join('')}</table>
    <div class="actions"><button onclick="closeModal()">Close</button></div>`);
}

// Dashboard: this week's events and birthdays.
async function drawDashPeople() {
  const el = $('#dash-people'); if (!el) return;
  const [ev, m] = await Promise.all([get(`/api/events?from=${S.today}&to=${new Date(Date.parse(S.today) + 13 * 864e5).toISOString().slice(0, 10)}`), get('/api/messages')]);
  const soon = m.upcoming.filter(u => u.date <= new Date(Date.parse(S.today) + 13 * 864e5).toISOString().slice(0, 10));
  if (!$('#dash-people') || (!ev.events.length && !soon.length)) return;
  $('#dash-people').innerHTML = `<div class="grid">
    <div class="panel"><h2 style="margin-top:0">Events in the next two weeks <a href="#/events" style="font-size:13px;font-weight:400">Calendar</a></h2>${ev.events.length ? `<table>${ev.events.map(e => `<tr class="click" onclick="location.hash='#/event/${encodeURIComponent(e.id)}'"><td>${esc(eventWhen(e))}</td><td>${esc(e.title)}</td><td class="n">${e.registration || e.count ? placesLeft(e) : ''}</td></tr>`).join('')}</table>` : '<p class="muted">None.</p>'}</div>
    <div class="panel"><h2 style="margin-top:0">Birthdays and anniversaries <a href="#/messages" onclick="msgTab='wishes'" style="font-size:13px;font-weight:400">Wishes</a></h2>${soon.length ? `<table>${soon.map(u => `<tr><td>${esc(u.date)}</td><td><a href="#/person/${encodeURIComponent(u.contact)}">${esc(u.name)}</a></td><td>${esc(u.what)}${u.years ? ` (${u.years})` : ''}</td></tr>`).join('')}</table>` : '<p class="muted">None.</p>'}</div></div>`;
}
