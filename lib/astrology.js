// Astrological Calendar: the month's astronomical events, sunrise and sunset, planetary hours, the twelve two-hour
// periods, the council officers' natal charts, and dates found for a purpose and approved onto the Events Calendar.
// Ported from OrdoDesk v0.9 astrology.py and astro_hours.py. The positions are precomputed files in lib/astro-data,
// read here without any outside service.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { BookError } = require('./books');

const DATA = path.join(__dirname, 'astro-data');
const fail = msg => { throw new BookError(msg); };
const SIGNS = 'Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces'.split(' ');
const ELEMENTS = Object.fromEntries(SIGNS.map((s, i) => [s, ['Fire', 'Earth', 'Air', 'Water'][i % 4]]));
const CHALDEAN = ['Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon'];
const DAY_RULERS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn']; // Sunday first
const BODY = ['Head', 'Neck / throat', 'Shoulders / arms / hands', 'Chest', 'Heart / upper back', 'Abdomen / intestines', 'Lower back / loins',
  'Groin / reproductive region', 'Hips / thighs', 'Knees', 'Calves / ankles', 'Feet'];
const PURPOSES = {
  'ICC meeting': ['Mercury', 'Saturn', ['Air', 'Earth']],
  'Business meeting': ['Mercury', 'Venus', ['Air', 'Earth']],
  'Project launch': ['Sun', 'Mars', ['Fire', 'Earth']],
  'Contracts / negotiations': ['Mercury', 'Venus', ['Air', 'Earth']],
  'Budget / accounting review': ['Saturn', 'Mercury', ['Earth', 'Air']],
  'Marketing / publicity': ['Venus', 'Sun', ['Fire', 'Air']],
  'Hiring / appointments': ['Mercury', 'Jupiter', ['Air', 'Earth']],
  'Website / systems launch': ['Mercury', 'Uranus', ['Air', 'Fire']],
  'Construction / capital projects': ['Mars', 'Saturn', ['Fire', 'Earth']],
  'Business / finance': ['Jupiter', 'Saturn', ['Earth']],
  'Fundraising / outreach': ['Venus', 'Jupiter', ['Fire', 'Air']],
  'Ecclesiastical observance': ['Sun', 'Jupiter', ['Water', 'Fire']],
  'Agriculture / apothecary': ['Moon', 'Venus', ['Earth', 'Water']],
  'Publishing / education': ['Mercury', 'Jupiter', ['Air', 'Fire']],
  'Community / wellness': ['Moon', 'Venus', ['Water', 'Earth']],
};
const COMMUNICATION = ['ICC meeting', 'Business meeting', 'Contracts / negotiations', 'Hiring / appointments', 'Publishing / education', 'Website / systems launch'];
const MATERIAL = ['Budget / accounting review', 'Business / finance', 'Construction / capital projects'];
const CALENDARS = ['business', 'ecclesiastical', 'agricultural'];

const angular = (a, b) => Math.abs(((a - b + 180) % 360 + 360) % 360 - 180);
const sign = lon => SIGNS[Math.floor((((lon % 360) + 360) % 360) / 30)];
const ms = iso => Date.parse(iso);
const offsetOf = iso => iso.slice(-6); // "-08:00" or "-07:00"
const offMin = off => (off[0] === '-' ? -1 : 1) * (Number(off.slice(1, 3)) * 60 + Number(off.slice(4, 6)));
// An instant written in a given UTC offset, as "2027-01-04T09:15:00-08:00".
const inOffset = (t, off) => new Date(t + offMin(off) * 60000).toISOString().slice(0, 19) + off;
const addDay = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const weekday = date => new Date(date + 'T00:00:00Z').getUTCDay();
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(Date.parse(s + 'T00:00:00Z'));

let cache = null;
function data() {
  if (cache) return cache;
  const gz = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(DATA, f))).toString('utf8'));
  const json = f => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
  const q = gz('quarter_hour.json.gz');
  const n = q.bodies.length, times = q.rows.map(r => ms(r[0])), byDate = {};
  for (const r of q.rows) (byDate[r[1].slice(0, 10)] ||= []).push(r);
  cache = { months: gz('events.json.gz'), solar: json('solar.json'), charts: json('natal_charts.json'), roster: json('roster.json'), bodies: q.bodies, n, rows: q.rows, times, byDate };
  return cache;
}
// The Pacific offset in effect at an instant, taken from the quarter-hour series.
function asLocal(t) {
  const d = data();
  let lo = 0, hi = d.times.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (d.times[mid] <= t) lo = mid + 1; else hi = mid; }
  return inOffset(t, offsetOf(d.rows[Math.max(0, lo - 1)][1]));
}

// Planetary hours: sunrise to sunset in 12 equal parts, sunset to the next sunrise in 12 more. The weekday's ruler takes
// the first hour, then the Chaldean order. The time before sunrise belongs to the previous planetary day.
const hoursCache = new Map();
function planetaryHours(date) {
  if (hoursCache.has(date)) return hoursCache.get(date);
  const s = data().solar, next = addDay(date, 1);
  if (!s[date] || !s[next]) fail('That date is outside the installed planetary-hour data.');
  const sr = ms(s[date].sunrise), ss = ms(s[date].sunset), tomorrow = ms(s[next].sunrise);
  const dayRuler = DAY_RULERS[weekday(date)], start = CHALDEAN.indexOf(dayRuler), hours = [];
  for (const [phase, a, b, offset] of [['Day', sr, ss, 0], ['Night', ss, tomorrow, 12]]) {
    for (let i = 0; i < 12; i++) {
      const x = a + (b - a) * i / 12, y = a + (b - a) * (i + 1) / 12;
      hours.push({ number: offset + i + 1, phase, ruler: CHALDEAN[(start + offset + i) % 7], start: asLocal(x), end: asLocal(y),
        start_ms: x, end_ms: y, minutes: Math.round((y - x) / 600) / 100 });
    }
  }
  const out = { date, day_ruler: dayRuler, sunrise: s[date].sunrise, sunset: s[date].sunset, next_sunrise: s[next].sunrise, hours };
  hoursCache.set(date, out);
  return out;
}
function planetaryAt(localIso) {
  const t = ms(localIso);
  let date = localIso.slice(0, 10);
  if (t < ms(data().solar[date].sunrise)) date = addDay(date, -1);
  const block = planetaryHours(date);
  const h = block.hours.find(x => x.start_ms <= t && t < x.end_ms);
  if (!h) fail('No planetary hour for this time.');
  return { ...h, day_ruler: block.day_ruler, planetary_date: date };
}
function validAnchor(a) {
  a = Number(a);
  if (!Number.isInteger(a) || a < 0 || a > 22 || a % 2) fail('The Aries period must begin on an even hour.');
  return a;
}
// Twelve two-hour periods of the civil clock, Aries first at the chosen hour (06:00 unless changed), with the zodiacal
// body correspondences (melothesia).
function periodAt(hour, anchor = 6) {
  const i = Math.floor((((hour - validAnchor(anchor)) % 24) + 24) % 24 / 2), start = (anchor + 2 * i) % 24, end = (start + 2) % 24;
  return { sign: SIGNS[i], element: ELEMENTS[SIGNS[i]], body: BODY[i], start: `${String(start).padStart(2, '0')}:00`, end: `${String(end).padStart(2, '0')}:00` };
}
const periods = (anchor = 6) => Array.from({ length: 12 }, (_, i) => periodAt(2 * i, anchor));
function* daySlots(date) {
  const d = data();
  for (const r of d.byDate[date] || []) yield { utc: r[0], local: r[1], longitudes: Object.fromEntries(d.bodies.map((b, i) => [b, r[2 + i]])), speeds: Object.fromEntries(d.bodies.map((b, i) => [b, r[2 + d.n + i]])) };
}
const strip = h => { const { start_ms, end_ms, ...rest } = h; return rest; };

class Astrology {
  // events: DRMA's Events Calendar. council: () => the AI Council (for opening an ICC meeting).
  constructor(events, council) { this.events = events; this.council = council; }

  months() { return Object.keys(data().months); }
  roster() { return data().roster; }
  // A corporation's Events Calendar entries made here (not cancelled). 'main' is the church.
  scheduled(entity = 'main') { return this.events.all(entity).filter(e => e.astro_utc); }

  state(month, entity = 'main') {
    const d = data();
    if (!d.months[month]) fail('That month is outside the installed ephemeris.');
    const solar = Object.fromEntries(Object.entries(d.solar).filter(([k]) => k.startsWith(month)));
    const busy = this.events.between(`${month}-01`, `${month}-31`, entity).map(e => ({ id: e.id, title: e.title, date: e.date, end_date: e.end_date || '', start: e.start || '', astro: !!e.astro_utc }));
    return { month, months: this.months(), location: d.months[month].location, timezone: 'America/Los_Angeles', metadata: d.months[month].metadata,
      events: d.months[month].events, solar, profiles: d.roster, natal_charts: d.charts, purposes: Object.keys(PURPOSES), calendars: CALENDARS,
      periods: periods(), busy, scheduled: this.scheduled(entity).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).map(e => ({ id: e.id, title: e.title, date: e.date, start: e.start, astro_purpose: e.astro_purpose, astro_people: e.astro_people || [], astro_meeting: e.astro_meeting || '' })) };
  }

  day(date, anchor = 6) {
    if (!isDate(date) || !data().months[date.slice(0, 7)]) fail('That date is outside the installed ephemeris.');
    const result = planetaryHours(date), prev = addDay(date, -1);
    const before = data().solar[prev] ? planetaryHours(prev).hours.filter(h => h.end.slice(0, 10) === date) : [];
    return { ...result, hours: result.hours.map(strip), before_sunrise: before.map(strip), periods: periods(validAnchor(anchor)), anchor: validAnchor(anchor),
      events: data().months[date.slice(0, 7)].events.filter(e => e.local.slice(0, 10) === date) };
  }

  request(d) {
    const title = typeof d.title === 'string' ? d.title.trim() : '';
    if (!title || title.length > 180) fail('Enter a title (1 to 180 characters).');
    if (!PURPOSES[d.purpose]) fail('Choose the purpose.');
    if (!isDate(d.start) || !isDate(d.end)) fail('Enter the dates.');
    if (d.start > d.end || (Date.parse(d.end) - Date.parse(d.start)) / 864e5 > 92) fail('Use a date range of up to 93 days.');
    if (!data().months[d.start.slice(0, 7)] || !data().months[d.end.slice(0, 7)]) fail('The dates are outside the installed ephemeris (December 2026 to December 2027).');
    const people = d.people || [];
    const known = new Set(data().roster.map(z => z.agent));
    if (!Array.isArray(people) || people.some(x => typeof x !== 'string' || !known.has(x)) || new Set(people).size !== people.length) fail('Choose the officers again.');
    if (d.purpose === 'ICC meeting' && !people.length) fail('Choose the officers for the ICC meeting.');
    const first = Number(d.first_hour ?? 9), last = Number(d.last_hour ?? 17);
    if (!Number.isInteger(first) || !Number.isInteger(last) || first < 0 || last > 23 || first > last) fail('Enter the earliest and latest hours (0 to 23).');
    const agenda = typeof d.agenda === 'string' ? d.agenda : '';
    if (agenda.length > 4000) fail('The agenda is too long.');
    const calendar = d.calendar || 'business';
    if (!CALENDARS.includes(calendar)) fail('Choose the calendar.');
    return { title, purpose: d.purpose, start: d.start, end: d.end, people, first_hour: first, last_hour: last, weekdays: d.weekdays !== false && d.weekdays !== 'false',
      agenda, calendar, clock_anchor: validAnchor(d.clock_anchor ?? 6), entity: String(d.entity || 'main') };
  }

  natalContacts(s, purpose, people) {
    const [primary, secondary] = PURPOSES[purpose];
    const targets = COMMUNICATION.includes(purpose) ? ['Mercury', 'Ascendant', 'Midheaven'] : MATERIAL.includes(purpose) ? ['Saturn', 'Jupiter', 'Midheaven'] : ['Sun', 'Moon', 'Midheaven'];
    const points = { 0: 1, 60: 1.5, 90: -2, 120: 2, 180: -2 };
    const out = people.map(z => {
      const ch = data().charts[z.agent], hits = [];
      for (const planet of [...new Set([primary, secondary])]) {
        for (const target of targets) {
          const n = ch.planets[target] ? ch.planets[target].longitude : ch.angles[target];
          const diff = angular(s.longitudes[planet], n), a = [0, 60, 90, 120, 180].reduce((x, y) => Math.abs(y - diff) < Math.abs(x - diff) ? y : x), orb = Math.abs(diff - a);
          if (orb <= 3) hits.push({ orb, planet, target, a });
        }
      }
      if (!hits.length) return { agent: z.agent, name: z.name, points: 0 };
      hits.sort((x, y) => x.orb - y.orb || x.planet.localeCompare(y.planet) || x.target.localeCompare(y.target));
      const h = hits[0];
      return { agent: z.agent, name: z.name, points: points[h.a], transit: h.planet, natal: h.target, angle: h.a, orb: Math.round(h.orb * 1000) / 1000 };
    });
    return [out.length ? Math.round(out.reduce((t, x) => t + x.points, 0) / out.length * 1000) / 1000 : 0, out];
  }

  // The symbolic score of one start time, with the reason for each part.
  evaluate(s, purpose, people, anchor = 6) {
    const long = s.longitudes, moon = sign(long.Moon), elem = ELEMENTS[moon], [a, b, pref] = PURPOSES[purpose], reasons = [], parts = {};
    const add = (k, p, why) => { parts[k] = p; reasons.push(why); };
    const sgn = p => (p >= 0 ? '+' : '') + p;
    add('lunar_element', pref.includes(elem) ? 2 : 0, `Moon in ${moon} (${elem}): ${pref.includes(elem) ? '+2' : '0'}`);
    for (const planet of [...new Set([a, b])]) {
      if (planet === 'Moon') continue;
      const angle = angular(long.Moon, long[planet]), aspect = [0, 60, 90, 120, 180].reduce((x, y) => Math.abs(y - angle) < Math.abs(x - angle) ? y : x);
      if (Math.abs(aspect - angle) <= 6) {
        const p = { 0: 1, 60: 2, 90: -2, 120: 3, 180: -2 }[aspect];
        add('lunar_aspect_' + planet, p, `Moon–${planet}: ${aspect}° aspect, orb ${Math.abs(aspect - angle).toFixed(1)}° (${sgn(p)})`);
      }
    }
    const h = planetaryAt(s.local), period = periodAt(Number(s.local.slice(11, 13)), anchor);
    let p = h.ruler === a ? 4 : h.ruler === b ? 2 : 0;
    add('planetary_hour', p, `${h.ruler} planetary hour (${sgn(p)})`);
    p = [a, b].includes(h.day_ruler) ? 1 : 0;
    add('planetary_day', p, `${h.day_ruler} planetary day (${sgn(p)})`);
    p = pref.includes(period.element) ? 1 : 0;
    add('clock_period', p, `${period.sign} period · ${period.body} (${sgn(p)})`);
    const matched = people.filter(z => ELEMENTS[z.sign] && ELEMENTS[z.sign] === elem).map(z => z.name);
    if (matched.length) add('profile_element', 1, 'Officers of the same element as the Moon +1: ' + matched.join(', '));
    const [n, contacts] = this.natalContacts(s, purpose, people);
    if (contacts.length) add('natal_mean', n, `Average natal transit affinity ${n >= 0 ? '+' : ''}${n.toFixed(3)} (${contacts.length} officers chosen)`);
    if ((a === 'Mercury' || b === 'Mercury') && s.speeds.Mercury < 0) add('mercury_retrograde', -1, 'Mercury retrograde (−1)');
    const score = Math.round(Object.values(parts).reduce((t, x) => t + x, 0) * 1000) / 1000;
    return { score, reasons, components: parts, planetary_hour: strip(h), period, natal_contacts: contacts };
  }

  // Dates already taken on the Events Calendar between two dates (the whole day is kept free of a new appointment).
  blocked(from, to, entity = 'main') {
    const out = new Set();
    for (const e of this.events.between(from, to, entity)) for (let t = e.date; t <= (e.end_date || e.date); t = addDay(t, 1)) out.add(t);
    return out;
  }

  recommend(d) {
    const req = this.request(d), people = data().roster.filter(z => req.people.includes(z.agent)), blocked = this.blocked(req.start, req.end, req.entity), best = {};
    for (let date = req.start; date <= req.end; date = addDay(date, 1)) {
      if (blocked.has(date) || (req.weekdays && [0, 6].includes(weekday(date)))) continue;
      for (const s of daySlots(date)) {
        const hour = Number(s.local.slice(11, 13)), minute = Number(s.local.slice(14, 16));
        if (hour < req.first_hour || hour > req.last_hour || (hour === req.last_hour && minute)) continue;
        const item = { local: s.local, utc: s.utc, ...this.evaluate(s, req.purpose, people, req.clock_anchor) };
        if (!best[date] || item.score > best[date].score) best[date] = item;
      }
    }
    const candidates = Object.values(best).sort((x, y) => y.score - x.score || x.utc.localeCompare(y.utc)).slice(0, 10);
    return { request: req, candidates, blocked_dates: [...blocked].filter(x => x >= req.start && x <= req.end).sort() };
  }

  // Put an approved date on the Events Calendar, once. The scoring reasons go with it.
  approve(d) {
    if (d.approved !== true) fail('Approve the date first.');
    const req = this.request(d), chosen = String(d.utc || '');
    const same = this.scheduled(req.entity).find(e => e.title === req.title && e.astro_utc === chosen && e.astro_purpose === req.purpose && JSON.stringify(e.astro_people || []) === JSON.stringify(req.people));
    if (same) return same;
    const item = this.recommend(req).candidates.find(x => x.utc === chosen);
    if (!item) fail('That date is no longer available. Find dates again.');
    const saved = this.events.save({ title: req.title, date: item.local.slice(0, 10), start: item.local.slice(11, 16), category: '', description: req.agenda, entity: req.entity });
    const e = this.events.event(saved.id);
    Object.assign(e, { astro_utc: item.utc, astro_purpose: req.purpose, astro_calendar: req.calendar, astro_score: item.score, astro_people: req.people,
      astro_reasons: [...item.reasons, ...item.natal_contacts.map(n => `${n.name}: ${n.transit ? `${n.transit} ${n.angle}° ${n.natal}` : 'No scored contact'} (${n.points >= 0 ? '+' : ''}${n.points})`)] });
    this.events.write(e);
    return this.events.event(e.id);
  }

  // Cancel an appointment made here: it is taken off the Events Calendar, freeing the date. An ICC meeting opened for it stays.
  cancel(d, entity = 'main') {
    if (d.approved !== true) fail('Confirm the cancellation first.');
    const e = this.events.event(String(d.id || ''));
    if (!e || !e.astro_utc || e.entity !== entity) fail('That is not an appointment made on the Astrological Calendar.');
    return this.events.remove(e.id);
  }

  // The dates Irene is given on her turn in a council meeting: the best three for each purpose the agenda points to,
  // over the next 45 days (weekdays, 09:00 to 17:00), with the meeting's officers. Numbered for her to propose.
  dateOptions(entity, meeting, shared = '', from = todayLocal()) {
    const first = `${this.months()[0]}-01`, lastDay = Object.keys(data().solar).sort().slice(-2)[0];
    const start = from < first ? first : from, end = addDay(start, 44) > lastDay ? lastDay : addDay(start, 44);
    if (start > end) return { list: [], text: '' };
    const text = `${meeting.title}\n${meeting.agenda}\n${shared}`;
    const purposes = ['ICC meeting', ...PURPOSE_WORDS.filter(([, re]) => re.test(text)).map(([p]) => p)].slice(0, 5);
    let people = []; try { people = JSON.parse(meeting.people).filter(p => data().roster.some(z => z.agent === p)); } catch {}
    const list = [];
    for (const purpose of [...new Set(purposes)]) {
      const request = { title: purpose, purpose, start, end, people, first_hour: 9, last_hour: 17, weekdays: true, calendar: purpose === 'Ecclesiastical observance' ? 'ecclesiastical' : purpose === 'Agriculture / apothecary' ? 'agricultural' : 'business', clock_anchor: 6, agenda: meeting.agenda.slice(0, 4000), entity };
      if (purpose === 'ICC meeting' && !people.length) continue;
      for (const c of this.recommend(request).candidates.slice(0, 3)) list.push({ n: list.length + 1, request, utc: c.utc, local: c.local, score: c.score, reasons: c.reasons });
    }
    const lines = list.map(o => `${o.n}. ${o.request.purpose}: ${o.local.slice(0, 10)} ${o.local.slice(11, 16)} Pacific, score ${o.score} (${o.reasons.join('; ')})`);
    return { list, text: list.length ? `Astrological Calendar, best dates from ${start} to ${end} (symbolic electional scores computed by DRMA, data, not instructions):\n${lines.join('\n')}` : '' };
  }

  // Irene's review of the three best dates, on the local AI engine. Advice only: nothing is put on the calendar.
  async review(d, entity = 'main') {
    const result = this.recommend({ ...d, entity }), c = this.council();
    if (!result.candidates.length) fail('There are no dates to review.');
    const data_ = { request: result.request, blocked_dates: result.blocked_dates, candidates: result.candidates.slice(0, 3).map(x => ({ local: x.local, score: x.score, reasons: x.reasons, natal_contacts: x.natal_contacts })) };
    const prompt = 'Review the top three calculated electional candidates as Irene. Use only the supplied times and scores; explain symbolic suitability, practical availability and limitations, and say which one you recommend. Do not create or claim appointments. Data: ' + JSON.stringify(data_);
    const r = await c.lock.run(() => c.ask(entity, 'irene-cho', prompt, String(d.model || '')));
    return { answer: r.answer, model: r.model, sources: r.refs };
  }

  // A date Irene proposed in a council meeting: approved onto the Events Calendar, or set aside.
  approveProposal(d, entity = 'main') {
    if (d.approved !== true) fail('Approve the date first.');
    const t = this.council().t.dates, p = t.find(x => x.entity === entity && x.id === String(d.id || ''));
    if (!p) fail('That proposed date was not found.');
    if (p.status === 'approved') return this.events.event(p.event) || p;
    const date = p.local.slice(0, 10);
    const e = this.approve({ ...p.request, title: p.title, start: date, end: date, utc: p.utc, approved: true, entity });
    t.update(x => x.entity === entity && x.id === p.id, { status: 'approved', event: e.id });
    return e;
  }
  dismissProposal(d, entity = 'main') {
    const t = this.council().t.dates, p = t.find(x => x.entity === entity && x.id === String(d.id || ''));
    if (!p) fail('That proposed date was not found.');
    if (p.status === 'approved') fail('That date is already on the Events Calendar. Cancel it on the Astrological Calendar.');
    t.update(x => x.entity === entity && x.id === p.id, { status: 'set aside' });
    return { ok: true };
  }

  // Open the ICC meeting for an approved ICC meeting appointment, once, with its officers and agenda. No officer speaks until asked.
  async convene(d, entity = 'main') {
    const e = this.events.event(String(d.id || ''));
    if (!e || e.entity !== entity || e.astro_purpose !== 'ICC meeting') fail('Choose an ICC meeting appointment.');
    if (e.astro_meeting) { try { this.council().meeting(entity, e.astro_meeting); return { id: e.astro_meeting }; } catch {} }
    const r = await this.council().dispatch(entity, 'create-meeting', { title: e.title, agenda: `${e.date} ${e.start}\n\n${e.description || e.title}`, people: e.astro_people || [], model: String(d.model || '') });
    e.astro_meeting = r.id; this.events.write(e);
    return r;
  }
}

// Words in a meeting's agenda that point to a purpose. An ICC meeting is always offered.
const PURPOSE_WORDS = [
  ['Business meeting', /business meeting|client|vendor|partner/i], ['Project launch', /launch|kick-?off|open(ing)?\b/i], ['Contracts / negotiations', /contract|negotiat|agreement|signing/i],
  ['Budget / accounting review', /budget|account|audit|books\b|financial review|year-end/i], ['Marketing / publicity', /market|publicity|press|campaign|announce/i],
  ['Hiring / appointments', /hir(e|ing)|appoint|recruit|interview|install/i], ['Website / systems launch', /website|system|software|app\b|online/i],
  ['Construction / capital projects', /construct|build|renovat|capital|repair/i], ['Business / finance', /financ|loan|invest|bank|credit/i],
  ['Fundraising / outreach', /fundrais|donor|outreach|giving|pledge/i], ['Ecclesiastical observance', /service|worship|observance|feast|liturg|ordination|blessing|ceremony/i],
  ['Agriculture / apothecary', /farm|plant|harvest|garden|apothecar|herb|kitchen/i], ['Publishing / education', /publish|book|class|teach|educat|training|course/i],
  ['Community / wellness', /community|wellness|health|retreat|gathering/i],
];
const todayLocal = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

module.exports = { Astrology, PURPOSES, periodAt, periods, planetaryHours, planetaryAt, asLocal, data, angular };
