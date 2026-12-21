// Calendar and email imported from files, events linked to tasks, and the read-only vault browser.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../lib/store');
const { Books } = require('../lib/books');
const { Events } = require('../lib/events');
const { parseIcs, importIcs, parseEmail, Correspondence, VaultBrowser } = require('../lib/imports');

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-imp-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new Store(dir, 'DRMA', 'drma'), books = new Books(store);
  return { dir, store, books, events: new Events(store, books) };
}

const ICS = ['BEGIN:VCALENDAR', 'VERSION:2.0',
  'BEGIN:VEVENT', 'UID:a1', 'SUMMARY:Board meeting', 'DTSTART:20270115T190000', 'DTEND:20270115T203000', 'LOCATION:Fellowship hall\\, east', 'DESCRIPTION:Line one\\nLine', ' two', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a2', 'SUMMARY:Harvest', 'DTSTART;VALUE=DATE:20270910', 'DTEND;VALUE=DATE:20270913', 'RRULE:FREQ=YEARLY', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a3', 'SUMMARY:Called off', 'DTSTART;VALUE=DATE:20270101', 'STATUS:CANCELLED', 'END:VEVENT',
  'END:VCALENDAR'].join('\r\n');

test('an .ics file is read: times, all-day spans, folded lines and escapes', () => {
  const [a, b] = parseIcs(ICS);
  assert.deepEqual([a.title, a.date, a.start, a.end, a.all_day, a.location, a.description], ['Board meeting', '2027-01-15', '19:00', '20:30', false, 'Fellowship hall, east', 'Line one\nLinetwo']);
  assert.deepEqual([b.date, b.end_date, b.all_day, b.repeats], ['2027-09-10', '2027-09-12', true, true]);
  assert.throws(() => parseIcs('hello'), /not a calendar/);
});

test('importing a calendar adds new events once and skips cancelled ones', t => {
  const { events } = setup(t);
  const r = importIcs(events, ICS, { category: 'Imported' });
  assert.equal(r.added, 2); assert.equal(r.repeating, 1); assert.match(r.skipped.join(), /cancelled/);
  assert.equal(events.all().find(e => e.title === 'Board meeting').category, 'Imported');
  const again = importIcs(events, ICS);
  assert.equal(again.added, 0); assert.equal(events.all().length, 2);
});

test('an event keeps the officer task it is linked to', t => {
  const { events } = setup(t);
  const e = events.save({ title: 'Roof inspection', date: '2027-02-01', task: '2027-01-20 Get roof quotes' });
  assert.equal(events.event(e.id).task, '2027-01-20 Get roof quotes');
});

const EML = ['From: =?UTF-8?B?Sm9zw6kgUsOtb3M=?= <jose@example.org>', 'To: office@example.org', 'Subject: Building fund', 'Date: Tue, 05 Jan 2027 10:30:00 +0000',
  'Message-ID: <m1@example.org>', 'MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary="XX"', '', '--XX', 'Content-Type: text/plain; charset=utf-8',
  'Content-Transfer-Encoding: quoted-printable', '', 'Thank you for the gift =E2=80=94 received.', '--XX', 'Content-Type: application/pdf; name="receipt.pdf"',
  'Content-Disposition: attachment; filename="receipt.pdf"', 'Content-Transfer-Encoding: base64', '', 'JVBERi0=', '--XX--', ''].join('\r\n');

test('an email is read: encoded names, quoted-printable text and attachment names', () => {
  const m = parseEmail(EML);
  assert.equal(m.from, 'José Ríos <jose@example.org>'); assert.equal(m.subject, 'Building fund');
  assert.equal(m.body, 'Thank you for the gift — received.'); assert.deepEqual(m.attachments, ['receipt.pdf']); assert.equal(m.message_id, 'm1@example.org');
  const html = parseEmail('From: a@b.c\nSubject: Hi\nContent-Type: text/html\n\n<p>Hello&nbsp;there</p><script>x()</script>');
  assert.equal(html.body, 'Hello there');
});

test('email from .eml and .mbox files becomes correspondence notes, each message once', t => {
  const { store } = setup(t);
  const c = new Correspondence(store);
  const mbox = `From jose@example.org Tue Jan 05 10:30:00 2027\n${EML.replace(/\r\n/g, '\n')}\nFrom x@example.org Wed Jan 06 09:00:00 2027\nFrom: x@example.org\nSubject: Second\nDate: Wed, 06 Jan 2027 09:00:00 +0000\nMessage-ID: <m2@example.org>\n\n>From the desk of X\n`;
  assert.deepEqual(c.import([{ name: 'folder.mbox', text: mbox }], { direction: 'received' }), { added: 2, skipped: 0, unreadable: 0 });
  assert.deepEqual(c.import([{ name: 'one.eml', text: EML }]), { added: 0, skipped: 1, unreadable: 0 });
  const list = c.all();
  assert.equal(list.length, 2); assert.equal(list[0].subject, 'Second');
  assert.equal(c.get(list[0].id).body, 'From the desk of X');
  assert.match(c.get(list[1].id).body, /Thank you for the gift/);
  c.remove(list[0].id); assert.equal(c.all().length, 1);
});

test('the vault browser lists, reads and searches, and stays inside the vault', t => {
  const { dir } = setup(t);
  fs.mkdirSync(path.join(dir, 'Minutes')); fs.mkdirSync(path.join(dir, '.obsidian'));
  fs.writeFileSync(path.join(dir, 'Minutes', '2027-01 Board.md'), '# Board\n\nThe roof fund was approved.');
  fs.writeFileSync(path.join(dir, '.obsidian', 'app.json'), '{}');
  fs.writeFileSync(path.join(dir, 'scan.pdf'), 'x');
  const v = new VaultBrowser(dir);
  const top = v.list('').items.map(i => i.name);
  assert.ok(top.includes('Minutes') && top.includes('scan.pdf') && !top.includes('.obsidian'));
  assert.equal(v.read('Minutes/2027-01 Board.md').text, '# Board\n\nThe roof fund was approved.');
  assert.equal(v.read('scan.pdf').text, null);
  assert.equal(v.search('roof approved').results[0].path, 'Minutes/2027-01 Board.md');
  assert.equal(v.search('roof bananas').results.length, 0);
  assert.throws(() => v.read('../outside.md'), /outside the vault/);
  assert.throws(() => v.list('.obsidian'), /not shown/);
});
