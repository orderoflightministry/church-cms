// Astrological Calendar: planetary hours, periods, the officers' charts, date finding and approval onto the Events Calendar.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Astrology, planetaryHours, planetaryAt, periodAt, periods, data, angular } = require('../lib/astrology');

const CHALDEAN = ['Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon'];
function fakeEvents() {
  const list = [];
  return {
    list,
    all: () => list.map(e => ({ ...e })),
    event: id => { const e = list.find(x => x.id === id); return e ? { ...e } : undefined; },
    between: (from, to) => list.filter(e => (e.end_date || e.date) >= from && e.date <= to),
    save: input => { const e = { id: `${input.date} ${input.title}`, ...input, start: input.start || '' }; list.push(e); return { ...e, made: [e.id] }; },
    write: e => { const i = list.findIndex(x => x.id === e.id); list[i] = { ...e }; return e; },
    remove: id => { const i = list.findIndex(x => x.id === id); return list.splice(i, 1)[0]; },
  };
}

test('planetary hours: 24 hours, weekday ruler first, Chaldean order, equal day and night parts', () => {
  for (const date of ['2027-01-04', '2027-03-14', '2027-06-21', '2027-11-07', '2027-12-21']) {
    const p = planetaryHours(date), h = p.hours;
    assert.strictEqual(h.length, 24);
    assert.strictEqual(h[0].ruler, ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'][new Date(date + 'T00:00:00Z').getUTCDay()]);
    assert.strictEqual(h[0].start, p.sunrise.slice(0, 19) + p.sunrise.slice(-6));
    assert.strictEqual(h[12].start, p.sunset);
    assert.strictEqual(h[23].end, p.next_sunrise);
    for (let i = 0; i < 23; i++) {
      assert.strictEqual(h[i].end_ms, h[i + 1].start_ms);
      assert.strictEqual(h[i + 1].ruler, CHALDEAN[(CHALDEAN.indexOf(h[i].ruler) + 1) % 7]);
    }
  }
  assert.ok(planetaryHours('2027-06-21').hours[0].minutes > 60);
  assert.ok(planetaryHours('2027-12-21').hours[0].minutes < 60);
});

test('before sunrise belongs to the previous planetary day; clock changes keep elapsed time', () => {
  const t = planetaryAt('2027-01-05T03:00:00-08:00');
  assert.strictEqual(t.planetary_date, '2027-01-04');
  for (const x of ['2027-03-14T01:30:00-08:00', '2027-03-14T03:00:00-07:00', '2027-11-07T01:15:00-07:00', '2027-11-07T01:15:00-08:00']) {
    const h = planetaryAt(x), ms = Date.parse(x);
    assert.ok(h.start_ms <= ms && ms < h.end_ms);
  }
});

test('two-hour periods: twelve signs from the chosen Aries hour', () => {
  for (let a = 0; a < 24; a += 2) {
    const p = periods(a);
    assert.strictEqual(new Set(p.map(x => x.sign)).size, 12);
    assert.strictEqual(periodAt(a, a).sign, 'Aries');
    assert.strictEqual(periodAt((a + 22) % 24, a).sign, 'Pisces');
  }
  assert.strictEqual(periodAt(6).body, 'Head');
  assert.strictEqual(periodAt(4).body, 'Feet');
  assert.throws(() => periods(5));
});

test("officers' charts follow the ICC Zodiac Register", () => {
  const reg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'personnel', 'biographies', 'roster_with_zodiac.json'), 'utf8'));
  const d = data();
  assert.strictEqual(d.roster.length, reg.length);
  for (const z of reg) {
    const c = d.charts[z.agent_id], r = d.roster.find(x => x.agent === z.agent_id);
    assert.strictEqual(r.birthday, z.birth_date);
    assert.strictEqual(r.sign, z.zodiac_sign);
    assert.ok(c.birth_local.startsWith(z.birth_date));
    assert.strictEqual(c.birthplace, z.fictional_hometown);
    if (z.zodiac_sign !== 'Ophiuchus') assert.strictEqual(c.planets.Sun.sign, z.zodiac_sign);
    assert.strictEqual(c.houses.length, 12);
    assert.ok(Math.abs(c.houses[0] - c.angles.Ascendant) < 1e-5);
    assert.ok(Math.abs(angular(c.planets['North Node'].longitude, c.planets['South Node'].longitude) - 180) < 1e-5);
  }
});

test('finding dates: best start per date, taken dates skipped, approval goes on the Events Calendar once, cancel frees it', () => {
  const ev = fakeEvents();
  ev.list.push({ id: '2027-01-12 Board', title: 'Board', date: '2027-01-12', start: '10:00' });
  const a = new Astrology(ev, null);
  const req = { title: 'Fictional launch', purpose: 'Project launch', start: '2027-01-04', end: '2027-01-15', first_hour: 9, last_hour: 17, people: ['irene-cho', 'clara-holmes'] };
  const r = a.recommend(req);
  assert.ok(r.candidates.length > 0 && r.candidates.length <= 10);
  assert.deepStrictEqual(r.blocked_dates, ['2027-01-12']);
  for (const c of r.candidates) {
    const day = c.local.slice(0, 10), hour = Number(c.local.slice(11, 13));
    assert.notStrictEqual(day, '2027-01-12');
    assert.ok(![0, 6].includes(new Date(day + 'T00:00:00Z').getUTCDay()));
    assert.ok(hour >= 9 && (hour < 17 || c.local.slice(14, 16) === '00'));
    assert.strictEqual(c.score, Math.round(Object.values(c.components).reduce((t, x) => t + x, 0) * 1000) / 1000);
  }
  for (let i = 1; i < r.candidates.length; i++) assert.ok(r.candidates[i - 1].score >= r.candidates[i].score);
  assert.throws(() => a.approve({ ...req, utc: r.candidates[0].utc }), /Approve/);
  const e = a.approve({ ...req, utc: r.candidates[0].utc, approved: true });
  assert.strictEqual(e.date, r.candidates[0].local.slice(0, 10));
  assert.strictEqual(e.start, r.candidates[0].local.slice(11, 16));
  assert.strictEqual(a.approve({ ...req, utc: r.candidates[0].utc, approved: true }).id, e.id);
  assert.strictEqual(ev.list.length, 2);
  assert.ok(!a.recommend(req).candidates.some(c => c.local.startsWith(e.date)));
  a.cancel({ id: e.id, approved: true });
  assert.strictEqual(ev.list.length, 1);
  assert.throws(() => a.cancel({ id: '2027-01-12 Board', approved: true }), /not an appointment/);
});

test('requests are checked', () => {
  const a = new Astrology(fakeEvents(), null);
  const ok = { title: 'x', purpose: 'Business meeting', start: '2027-02-01', end: '2027-02-10' };
  assert.throws(() => a.request({ ...ok, title: '' }));
  assert.throws(() => a.request({ ...ok, purpose: 'Nope' }));
  assert.throws(() => a.request({ ...ok, start: '2026-11-20', end: '2026-11-30' }), /outside/);
  assert.throws(() => a.request({ ...ok, end: '2027-06-01' }), /93 days/);
  assert.throws(() => a.request({ ...ok, people: ['nobody'] }));
  assert.throws(() => a.request({ ...ok, purpose: 'ICC meeting' }), /officers/);
  assert.throws(() => a.request({ ...ok, first_hour: 18, last_hour: 9 }));
  assert.throws(() => a.request({ ...ok, clock_anchor: 7 }));
  assert.strictEqual(a.request(ok).first_hour, 9);
});

test('an approved date is saved in the vault with its reasons', () => {
  const { Store } = require('../lib/store');
  const { Books } = require('../lib/books');
  const { Events } = require('../lib/events');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-astro-'));
  const store = new Store(dir), events = new Events(store, new Books(store));
  const a = new Astrology(events, null);
  const req = { title: 'Fictional review', purpose: 'Budget / accounting review', start: '2027-05-03', end: '2027-05-14', people: ['clara-holmes'] };
  const c = a.recommend(req).candidates[0];
  const e = a.approve({ ...req, utc: c.utc, approved: true });
  const back = events.event(e.id);
  assert.strictEqual(back.astro_utc, c.utc);
  assert.deepStrictEqual(back.astro_people, ['clara-holmes']);
  assert.ok(Array.isArray(back.astro_reasons) && back.astro_reasons.length >= c.reasons.length);
  assert.strictEqual(a.state('2027-05').scheduled.length, 1);
});

// Irene and the council: date options on her turn, dates she proposes, approval onto the Events Calendar, and her review.
function councilSetup(t, answer) {
  const { Council } = require('../lib/council');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-astro-icc-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const ai = { calls: [], answer, running: () => true, async ask(model, prompt, context, system) { this.calls.push({ model, prompt, context, system }); return { model, answer: this.answer }; } };
  const c = new Council(path.join(dir, 'ICC'), path.join(__dirname, '..', 'public', 'personnel', 'registry'), ai);
  const ev = fakeEvents(), a = new Astrology(ev, () => c);
  c.dateOptions = (e, m, shared) => a.dateOptions(e, m, shared, '2027-02-01');
  return { c, ai, ev, a };
}

test('date options: an ICC meeting and the purposes the agenda names, three each, numbered', () => {
  const a = new Astrology(fakeEvents(), null);
  const o = a.dateOptions('main', { title: 'Planning', agenda: 'Set the budget review and the website launch.', people: JSON.stringify(['clara-holmes', 'elias-park']) }, '', '2027-02-01');
  const purposes = [...new Set(o.list.map(x => x.request.purpose))];
  assert.deepStrictEqual(purposes.sort(), ['Budget / accounting review', 'ICC meeting', 'Project launch', 'Website / systems launch'].sort());
  assert.deepStrictEqual(o.list.map(x => x.n), o.list.map((_, i) => i + 1));
  for (const x of o.list) { assert.ok(x.local >= '2027-02-01' && x.local.slice(0, 10) <= '2027-03-17'); assert.ok(o.text.includes(`${x.n}. ${x.request.purpose}`)); }
  assert.deepStrictEqual(a.dateOptions('main', { title: 'x', agenda: 'y', people: '[]' }, '', '2028-06-01').list, []);
});

test("Irene's turn gets the dates; a date she proposes waits for approval, then goes on the Events Calendar once", async t => {
  const s = councilSetup(t, 'I suggest the first.\nPROPOSE DATE | 1 | February council session\nPROPOSE DATE | 99 | Not on the list');
  const { id } = await s.c.dispatch('main', 'create-meeting', { title: 'Scheduling', agenda: 'Choose a date for the next council session.', people: ['irene-cho', 'clara-holmes'], model: 'm' });
  const m = await s.c.dispatch('main', 'turn', { id });
  assert.ok(s.ai.calls[0].prompt.includes('Astrological Calendar, best dates'));
  assert.ok(s.ai.calls[0].prompt.includes('PROPOSE DATE | option-number'));
  assert.strictEqual(m.dates.length, 1);
  const p = m.dates[0];
  assert.strictEqual(p.title, 'February council session');
  assert.strictEqual(p.purpose, 'ICC meeting');
  assert.strictEqual(p.status, 'proposed');
  assert.throws(() => s.a.approveProposal({ id: p.id }, 'main'), /Approve/);
  const e = s.a.approveProposal({ id: p.id, approved: true }, 'main');
  assert.strictEqual(e.title, 'February council session');
  assert.strictEqual(e.astro_utc, p.utc);
  assert.strictEqual(s.a.approveProposal({ id: p.id, approved: true }, 'main').id, e.id);
  assert.strictEqual(s.ev.list.length, 1);
  assert.strictEqual(s.c.meeting('main', id).dates[0].status, 'approved');
  assert.throws(() => s.a.dismissProposal({ id: p.id }, 'main'), /already/);
  // Clara's turn is not given the dates.
  await s.c.dispatch('main', 'turn', { id });
  assert.ok(!s.ai.calls[1].prompt.includes('Astrological Calendar'));
});

test("Irene's review: the three best dates, advice only", async t => {
  const s = councilSetup(t, 'The second date is best.');
  const req = { title: 'Fictional launch', purpose: 'Project launch', start: '2027-04-05', end: '2027-04-23', people: ['nadia-rahman'], model: 'm' };
  const r = await s.a.review(req, 'main');
  assert.strictEqual(r.answer, 'The second date is best.');
  const sent = JSON.parse(s.ai.calls[0].prompt.slice(s.ai.calls[0].prompt.indexOf('Data: ') + 6));
  assert.strictEqual(sent.candidates.length, 3);
  assert.deepStrictEqual(sent.candidates.map(x => x.local), s.a.recommend(req).candidates.slice(0, 3).map(x => x.local));
  assert.strictEqual(s.ev.list.length, 0);
});

test('each corporation has its own Events Calendar; astrological dates go on the one they were made in', (t) => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { Store } = require('../lib/store'), { Books } = require('../lib/books'), { Events } = require('../lib/events');
  const { allowed, scope } = require('../lib/accounts');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-ent-ev-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new Store(dir, 'DRMA', 'drma'), books = new Books(store), events = new Events(store, books);
  const farm = books.saveEntity({ name: 'Fictional Farm LLC', kind: 'LLC' });
  events.save({ title: 'Church supper', date: '2027-01-12', start: '18:00' });
  events.save({ title: 'Harvest day', date: '2027-01-13', start: '09:00', entity: farm.id, publish: true });
  assert.deepStrictEqual(events.all('main').map(e => e.title), ['Church supper']);
  assert.deepStrictEqual(events.all(farm.id).map(e => [e.title, e.publish]), [['Harvest day', false]]);
  assert.deepStrictEqual(events.between('2027-01-01', '2027-01-31', farm.id).map(e => e.title), ['Harvest day']);
  assert.throws(() => events.save({ title: 'X', date: '2027-01-14', entity: 'no-such' }), /Unknown corporation/);
  // A change keeps the event with its corporation.
  const h = events.all(farm.id)[0];
  events.save({ ...h, title: 'Harvest day', entity: 'main' }, h.id);
  assert.strictEqual(events.event(h.id).entity, farm.id);

  const a = new Astrology(events, null);
  const req = { title: 'Fictional launch', purpose: 'Project launch', start: '2027-01-11', end: '2027-01-15', first_hour: 9, last_hour: 17, people: ['irene-cho'] };
  assert.deepStrictEqual(a.recommend({ ...req, entity: farm.id }).blocked_dates, ['2027-01-13']);
  assert.deepStrictEqual(a.recommend(req).blocked_dates, ['2027-01-12']);
  const pick = a.recommend({ ...req, entity: farm.id }).candidates[0];
  const e = a.approve({ ...req, entity: farm.id, utc: pick.utc, approved: true });
  assert.strictEqual(e.entity, farm.id);
  assert.deepStrictEqual(a.state('2027-01', farm.id).scheduled.map(x => x.id), [e.id]);
  assert.deepStrictEqual(a.state('2027-01', 'main').scheduled, []);
  assert.ok(!a.state('2027-01', 'main').busy.some(x => x.id === e.id));
  assert.throws(() => a.cancel({ id: e.id, approved: true }, 'main'), /not an appointment/);
  a.cancel({ id: e.id, approved: true }, farm.id);
  assert.ok(!events.event(e.id));

  // Officers working in a sub-corporation reach its calendars, and see none of the church's events.
  const officer = { role: 'officer', ws: farm.id };
  assert.strictEqual(allowed(officer, 'GET', '/api/events'), '');
  assert.strictEqual(allowed(officer, 'POST', '/api/astrology/approve'), '');
  assert.deepStrictEqual(scope({ events: events.all() }, [farm.id]).events.map(x => x.title), ['Harvest day']);
});
