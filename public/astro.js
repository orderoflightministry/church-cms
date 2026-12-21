// DRMA™ Astrological Calendar: the month's astronomical events with sunrise and sunset, each day's planetary hours and
// two-hour periods, the council officers' natal charts, and dates found for a purpose and approved onto the Events
// Calendar. Shares helpers and state (S) with app.js.

let astroMonth = null, astroData = null, astroResults = null, astroDraft = null, astroReview = null;
const AZ_SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const AZ_GLYPH = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'].map(g => g + '\uFE0E'); // text, not emoji
const AZ_PLANET = { Sun: '☉', Moon: '☽', Mercury: '☿', Venus: '♀', Mars: '♂', Jupiter: '♃', Saturn: '♄', Uranus: '♅', Neptune: '♆', Pluto: '♇', 'North Node': '☊', 'South Node': '☋' };
const azPos = l => { const n = Math.round(l * 60) % 21600, i = Math.floor(n / 1800), d = Math.floor((n % 1800) / 60), m = n % 60; return `${AZ_GLYPH[i]} ${AZ_SIGNS[i]} ${d}° ${String(m).padStart(2, '0')}′`; };
const azZone = t => (t.endsWith('-07:00') ? 'PDT' : 'PST');
const azTime = t => `${t.slice(0, 10)} ${t.slice(11, 16)} ${azZone(t)}`;
const azTable = (head, rows) => rows.length ? `<table><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>` : '<p class="muted">None.</p>';
const azName = id => (astroData?.profiles.find(z => z.agent === id) || {}).name || id;

views.astrology = async () => {
  astroMonth ||= S.today.slice(0, 7);
  let s;
  try { s = await get('/api/astrology?month=' + encodeURIComponent(astroMonth) + '&entity=' + encodeURIComponent(WS())); }
  catch (e) { const d = await get('/api/astrology?entity=' + encodeURIComponent(WS())); astroMonth = d.month; s = d; }
  astroData = s;
  const [y, m] = astroMonth.split('-').map(Number), i = s.months.indexOf(astroMonth);
  const head = `<h1>Astrological Calendar<span class="grow"></span><button onclick="location.hash='#/events'">Events Calendar</button></h1>
    <div class="panel row no-print"><div class="fit"><button onclick="astroMove(-1)" ${i <= 0 ? 'disabled' : ''}>‹</button> <button onclick="astroMove(0)">Today</button> <button onclick="astroMove(1)" ${i >= s.months.length - 1 ? 'disabled' : ''}>›</button></div>
      <strong class="fit" style="font-size:18px;align-self:center">${MONTHS[m - 1]} ${y}</strong><span class="grow"></span>
      <span class="fit muted" style="align-self:center">${esc(s.location.name)} · Pacific time</span></div>`;
  // The month: sunrise and sunset, what is already on the Events Calendar, and the astronomical events of each day.
  const first = new Date(y, m - 1, 1).getDay(), days = new Date(y, m, 0).getDate(), cells = [];
  for (let k = 0; k < Math.ceil((first + days) / 7) * 7; k++) {
    const n = k - first + 1;
    if (n < 1 || n > days) { cells.push('<div class="cal-day other"></div>'); continue; }
    const date = `${astroMonth}-${String(n).padStart(2, '0')}`, sol = s.solar[date];
    const ev = s.events.filter(x => x.local.slice(0, 10) === date), busy = s.busy.filter(e => e.date <= date && (e.end_date || e.date) >= date);
    cells.push(`<div class="cal-day astro-day ${date === S.today ? 'today' : ''}"><div class="cal-num"><a href="#" onclick="astroDay('${date}');return false" title="Planetary hours and periods">${n}</a></div>
      ${sol ? `<div class="astro-sun">↑ ${esc(sol.sunrise.slice(11, 16))} ↓ ${esc(sol.sunset.slice(11, 16))}</div>` : ''}
      ${busy.map(e => `<a class="cal-ev" href="#/event/${encodeURIComponent(e.id)}" title="${esc(e.title)}">${e.start && e.date === date ? `<b>${esc(e.start)}</b> ` : ''}${esc(e.title)}</a>`).join('')}
      ${ev.slice(0, 3).map(x => `<div class="astro-ev" title="${esc(x.title)}">${esc(x.local.slice(11, 16))} ${esc(x.title)}</div>`).join('')}
      ${ev.length > 3 ? `<a href="#" class="astro-more" onclick="astroDay('${date}');return false">+${ev.length - 3} more</a>` : ''}</div>`);
  }
  const cal = `<div class="cal">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(x => `<div class="cal-head">${x}</div>`).join('')}${cells.join('')}</div>`;

  // Finding a date.
  const irene = s.profiles.find(z => z.agent === 'irene-cho');
  const f = astroDraft || { title: '', purpose: 'ICC meeting', start: `${astroMonth}-01`, end: `${astroMonth}-${String(days).padStart(2, '0')}`, first_hour: 9, last_hour: 17,
    weekdays: true, clock_anchor: 6, calendar: 'business', agenda: '', people: s.profiles.map(z => z.agent) };
  const opts = (list, v) => list.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const form = `<div class="panel no-print"><h2 style="margin-top:0">Find a date</h2>
    ${irene ? `<div class="row" style="align-items:center"><img class="astro-portrait fit" src="/personnel/Headshots/Irene%20Cho.png" alt="${esc(irene.name)}" onerror="this.remove()"><div><strong>${esc(irene.name)}</strong><div class="muted">${esc(irene.role)} · ${esc(irene.sign)} · ${esc(irene.birthday)}</div></div></div>` : ''}
    <form id="astro-f">
      <div class="row"><label>Title<input name="title" required maxlength="180" value="${esc(f.title)}"></label><label>Purpose<select name="purpose">${opts(s.purposes, f.purpose)}</select></label><label>Calendar<select name="calendar">${opts(s.calendars, f.calendar)}</select></label></div>
      <div class="row"><label>From<input type="date" name="start" required value="${esc(f.start)}"></label><label>Through<input type="date" name="end" required value="${esc(f.end)}"></label>
        <label>Earliest hour<input type="number" name="first_hour" min="0" max="23" required value="${esc(f.first_hour)}"></label><label>Latest hour<input type="number" name="last_hour" min="0" max="23" required value="${esc(f.last_hour)}"></label>
        <label>Aries period begins<select name="clock_anchor">${Array.from({ length: 12 }, (_, k) => `<option value="${2 * k}" ${Number(f.clock_anchor) === 2 * k ? 'selected' : ''}>${String(2 * k).padStart(2, '0')}:00</option>`).join('')}</select></label>
        <label class="fit"><span>Weekdays only</span><input type="checkbox" name="weekdays" style="width:auto" ${f.weekdays ? 'checked' : ''}></label></div>
      <label>Agenda or notes<textarea name="agenda" rows="3" maxlength="4000">${esc(f.agenda)}</textarea></label>
      <div><strong>Officers</strong> <a href="#" onclick="astroAll(true);return false">All</a> · <a href="#" onclick="astroAll(false);return false">None</a></div>
      <div class="astro-people">${s.profiles.map(z => `<label class="fit"><input type="checkbox" name="people" value="${esc(z.agent)}" style="width:auto" ${f.people.includes(z.agent) ? 'checked' : ''}> ${esc(z.name)} · ${esc(z.sign)}</label>`).join('')}</div>
      <div class="actions"><button class="primary" id="astro-go">Find dates</button></div></form></div>`;

  let results = '';
  if (astroResults) {
    const r = astroResults;
    results = `<div class="panel" id="astro-results"><h2 style="margin-top:0">Recommended dates</h2><p class="muted">Symbolic score · 15-minute samples · the highest-scoring start on each date</p>
      ${r.candidates.length ? r.candidates.map((x, k) => `<div class="astro-choice"><div class="row" style="align-items:center"><strong class="fit">${esc(azTime(x.local))}</strong><span class="pill open fit">score ${esc(x.score)}</span><span class="grow"></span><button class="primary fit no-print" onclick="astroApprove(${k})">Approve date</button></div>
        <ul>${x.reasons.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        <div class="muted">Planetary hour: ${esc(x.planetary_hour.start.slice(11, 16))} to ${esc(x.planetary_hour.end.slice(11, 16))}</div>
        ${x.natal_contacts.length ? `<details><summary>Officers' natal contacts</summary>${azTable(['Officer', 'Transit to natal', 'Points'], x.natal_contacts.map(n => [esc(n.name), n.transit ? esc(`${n.transit} ${n.angle}° ${n.natal} (orb ${n.orb}°)`) : 'No scored contact', esc(n.points)]))}</details>` : ''}</div>`).join('')
        : '<p class="muted">No dates are free for these choices.</p>'}
      <p class="muted">Dates already taken on the Events Calendar: ${esc(r.blocked_dates.join(', ') || 'none')}</p>
      ${r.candidates.length ? `<form id="astro-rv" class="row no-print" style="align-items:flex-end">${await modelField('model', lastModel, 'Local model')}<div class="fit"><button id="astro-rvb">Ask Irene to review</button></div></form>` : ''}
      ${astroReview ? `<div class="panel" id="astro-review"><p><strong>Irene Cho</strong> <small class="muted">${esc(astroReview.model)}</small></p>${pre(astroReview.answer)}</div>` : ''}</div>`;
  }

  const sched = s.scheduled;
  const appointments = `<h2>Appointments</h2>${azTable(['Appointment', 'Date and time', 'Purpose', 'Officers', ''], sched.map(e => [
    `<a href="#/event/${encodeURIComponent(e.id)}">${esc(e.title)}</a>`, esc(`${e.date} ${e.start}`), esc(e.astro_purpose), esc((e.astro_people || []).map(azName).join(', ')),
    `<span class="no-print">${e.astro_purpose === 'ICC meeting' ? `<button class="small" onclick='astroConvene(${JSON.stringify(e.id)})'>${e.astro_meeting ? 'Open the ICC meeting' : 'Open an ICC meeting'}</button> ` : ''}<button class="small danger" onclick='astroCancel(${JSON.stringify(e.id)})'>Cancel</button></span>`]))}`;

  const charts = `<h2>Officers' natal charts</h2>${azTable(['Officer', 'Sign', 'Tropical Sun', 'Birth date', ''], s.profiles.map(z => [esc(z.name), esc(z.sign),
    esc(s.natal_charts[z.agent].planets.Sun.sign), esc(z.birthday), `<button class="small" onclick='astroChart(${JSON.stringify(z.agent)})'>Natal chart</button>`]))}`;

  main(`${head}${cal}${form}${results}${appointments}${charts}`);
  $('#astro-f').onsubmit = astroFind;
  if ($('#astro-rv')) $('#astro-rv').onsubmit = astroAskIrene;
  if (astroReview) $('#astro-review')?.scrollIntoView({ block: 'start' }); else if (astroResults) $('#astro-results')?.scrollIntoView({ block: 'start' });
};

function astroMove(n) {
  const list = astroData?.months || [];
  if (!n) astroMonth = list.includes(S.today.slice(0, 7)) ? S.today.slice(0, 7) : list[0];
  else { const k = list.indexOf(astroMonth) + n; if (k < 0 || k >= list.length) return; astroMonth = list[k]; }
  astroResults = null; astroDraft = null; astroReview = null; render();
}
function astroAll(on) { document.querySelectorAll('#astro-f [name=people]').forEach(x => { x.checked = on; }); }

async function astroFind(ev) {
  ev.preventDefault();
  const fd = new FormData(ev.target), d = Object.fromEntries(fd);
  d.people = fd.getAll('people'); d.weekdays = fd.has('weekdays'); d.first_hour = Number(d.first_hour); d.last_hour = Number(d.last_hour); d.clock_anchor = Number(d.clock_anchor);
  astroDraft = d;
  const b = $('#astro-go'); b.disabled = true; b.textContent = 'Finding dates…';
  astroReview = null;
  try { astroResults = await post('/api/astrology/recommend', { ...d, entity: WS() }); } catch (e) { b.disabled = false; b.textContent = 'Find dates'; return toast(e.message, true); }
  render();
}

async function astroApprove(k) {
  const x = astroResults.candidates[k], r = astroResults.request;
  if (!confirm(`Put "${r.title}" on the Events Calendar for ${azTime(x.local)}?`)) return;
  const e = await act(() => post('/api/astrology/approve', { ...r, utc: x.utc, approved: true, entity: WS() }), 'Added to the Events Calendar');
  if (!e) return;
  astroResults = null; astroDraft = null; astroReview = null; render();
}

async function astroAskIrene(ev) {
  ev.preventDefault();
  const model = form($('#astro-rv')).model || '';
  if (!model) return toast('Start the AI engine (AI Council, Council) and choose a local model.', true);
  const b = $('#astro-rvb'); b.disabled = true; b.textContent = 'Irene is reviewing… (this can take a minute)';
  try { astroReview = await post('/api/astrology/review', { ...astroResults.request, model, entity: WS() }); rememberModel(model); }
  catch (e) { b.disabled = false; b.textContent = 'Ask Irene to review'; return toast(e.message, true); }
  render();
}

async function astroCancel(id) {
  if (!confirm('Cancel this appointment? It is taken off the Events Calendar. An ICC meeting already opened for it is kept.')) return;
  if (await act(() => post('/api/astrology/cancel', { id, approved: true, entity: WS() }), 'Appointment cancelled')) render();
}

async function astroConvene(id) {
  const r = await act(() => post('/api/astrology/convene', { id, entity: WS() }));
  if (r) location.hash = '#/meeting/' + encodeURIComponent(r.id);
}

async function astroDay(date) {
  const anchor = Number($('#astro-f [name=clock_anchor]')?.value ?? 6);
  let d;
  try { d = await get(`/api/astrology/day?date=${date}&anchor=${anchor}`); } catch (e) { return toast(e.message, true); }
  const times = h => `${esc(h.start.slice(11, 19))} – ${esc(h.end.slice(11, 19))}${h.start.slice(0, 10) !== h.end.slice(0, 10) ? ' (+1 day)' : ''}${h.start.slice(-6) !== h.end.slice(-6) ? ' (clock change)' : ''}`;
  const row = h => [esc(`${h.phase} ${h.number > 12 ? h.number - 12 : h.number}`), esc(h.ruler), times(h), esc(`${h.minutes} min`)];
  modal(`<h1>${esc(date)}<span class="grow"></span><button onclick="closeModal()">Close</button></h1>
    <p>Sunrise ${esc(d.sunrise.slice(11, 19))} · Sunset ${esc(d.sunset.slice(11, 19))} · ${esc(d.day_ruler)} day</p>
    <h2>Planetary hours, sunrise to next sunrise</h2>${azTable(['Hour', 'Ruler', 'Pacific time', 'Length'], d.hours.map(row))}
    ${d.before_sunrise.length ? `<h2>Before sunrise (the previous planetary day)</h2>${azTable(['Hour', 'Ruler', 'Pacific time', 'Length'], d.before_sunrise.map(row))}` : ''}
    <h2>Two-hour periods</h2>${azTable(['Time', 'Sign', 'Element', 'Body'], d.periods.map(p => [esc(`${p.start} – ${p.end}`), esc(p.sign), esc(p.element), esc(p.body)]))}
    <h2>Astronomical events</h2>${azTable(['Pacific time', 'Event'], d.events.map(x => [esc(x.local.slice(11, 16)), esc(x.title)]))}`);
}

function natalWheel(c) {
  const asc = c.angles.Ascendant, rad = l => (180 + (l - asc)) * Math.PI / 180, pt = (l, r) => [210 + r * Math.cos(rad(l)), 210 - r * Math.sin(rad(l))];
  const line = (l, r1, r2, cl) => { const a = pt(l, r1), b = pt(l, r2); return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="${cl}"/>`; };
  const label = (l, r, t, cl) => { const a = pt(l, r); return `<text x="${a[0]}" y="${a[1]}" class="${cl}" text-anchor="middle" dominant-baseline="central">${esc(t)}</text>`; };
  let svg = `<svg class="natal-wheel" viewBox="-12 -12 444 444" role="img" aria-label="Natal chart of ${esc(c.name)}"><circle cx="210" cy="210" r="199" class="natal-ring"/><circle cx="210" cy="210" r="165" class="natal-ring"/><circle cx="210" cy="210" r="112" class="natal-ring"/>`;
  for (let k = 0; k < 12; k++) svg += line(k * 30, 165, 199, 'natal-sign-line') + label(k * 30 + 15, 182, AZ_GLYPH[k], 'natal-zodiac');
  c.houses.forEach((l, k) => { const next = c.houses[(k + 1) % 12], mid = l + ((next - l + 360) % 360) / 2; svg += line(l, 112, 165, 'natal-house-line') + label(mid, 154, k + 1, 'natal-house-label'); });
  const placed = Object.entries(c.planets).sort((a, b) => a[1].longitude - b[1].longitude).map(([k, p]) => ({ k, l: p.longitude, v: p.longitude }));
  // Labels are spread apart so they do not overlap; each tick stays at the body's true longitude.
  for (let it = 0; it < 30; it++) {
    let moved = false;
    for (let k = 0; k < placed.length; k++) {
      const a = placed[k], b = placed[(k + 1) % placed.length], diff = (b.v + (k === placed.length - 1 ? 360 : 0)) - a.v;
      if (diff < 11) { const dl = (11 - diff) / 2; a.v -= dl; b.v += dl; moved = true; }
    }
    if (!moved) break;
  }
  for (const { k, l, v } of placed) { const a = pt(l, 165), b = pt(v, 131); svg += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="natal-tick"/>` + label(v, 131, AZ_PLANET[k] || k, 'natal-planet'); }
  for (const x of c.aspects) {
    if (!c.planets[x.a] || !c.planets[x.b] || x.angle === 0) continue;
    const a = pt(c.planets[x.a].longitude, 111), b = pt(c.planets[x.b].longitude, 111);
    svg += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="${[60, 120].includes(x.angle) ? 'natal-harmony' : 'natal-tension'}"/>`;
  }
  for (const [k, l] of Object.entries(c.angles)) svg += line(l, 165, 199, 'natal-axis') + label(l, 205, { Ascendant: 'AC', Midheaven: 'MC', Descendant: 'DC', IC: 'IC' }[k], 'natal-axis-text');
  return svg + '</svg>';
}

function astroChart(agent) {
  const c = astroData.natal_charts[agent];
  if (!c) return;
  modal(`<h1>${esc(c.name)} · Natal chart<span class="grow"></span><button onclick="window.print()">Print</button><button onclick="closeModal()">Close</button></h1>
    <div class="astro-natal"><div>${natalWheel(c)}</div><div>
      <p>${esc(c.birthplace)} · ${esc(c.birth_local.slice(0, 16).replace('T', ' '))} (${esc(c.timezone)})</p><p class="muted">Tropical · Placidus</p>
      ${azTable(['Placement', 'Position'], [['Sign', esc(c.profile_sign)], ['Sun', esc(azPos(c.planets.Sun.longitude))], ['Moon', esc(azPos(c.planets.Moon.longitude))], ...Object.entries(c.angles).map(([k, v]) => [esc(k), esc(azPos(v))])])}</div></div>
    <h2>Planets and nodes</h2>${azTable(['Body', 'Position', 'House', 'Motion'], Object.entries(c.planets).map(([k, v]) => [esc(k), esc(azPos(v.longitude)), esc(v.house), v.retrograde ? 'Retrograde' : 'Direct']))}
    <h2>House cusps</h2>${azTable(['House', 'Position'], c.houses.map((v, k) => [k + 1, esc(azPos(v))]))}
    <h2>Aspects</h2>${azTable(['Body or angle', 'Aspect', 'Body or angle', 'Orb'], c.aspects.map(x => [esc(x.a), esc(x.aspect), esc(x.b), esc(x.orb + '°')]))}`);
}
