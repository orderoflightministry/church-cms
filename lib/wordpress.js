// Publishing events to the church's WordPress site through The Events Calendar plugin's REST API.
// Needs the site address, a WordPress user and an application password (Users, Profile, Application Passwords).
const { BookError } = require('./books');

const fail = msg => { throw new BookError(msg); };

function site(cfg) {
  if (!cfg.wp_url || !cfg.wp_user || !cfg.wp_app_password) fail('The website is not connected. Add it in Settings, Messaging and website.');
  return String(cfg.wp_url).replace(/\/+$/, '').replace(/^(?!https?:\/\/)/, 'https://');
}

async function call(cfg, method, rel, body) {
  const base = site(cfg);
  let res;
  try {
    res = await fetch(`${base}/wp-json/tribe/events/v1/${rel}`, {
      method, body: body ? JSON.stringify(body) : undefined,
      headers: { Authorization: 'Basic ' + Buffer.from(`${cfg.wp_user}:${String(cfg.wp_app_password).replace(/\s+/g, '')}`).toString('base64'), 'Content-Type': 'application/json' },
    });
  } catch (e) { fail(`Could not reach ${base}: ${e.message}`); }
  let data = {}; try { data = await res.json(); } catch {}
  if (res.status === 404 && method === 'DELETE') return {};
  if (!res.ok) fail(res.status === 401 || res.status === 403 ? 'The website refused the login. Check the user name and application password.'
    : res.status === 404 && !rel.includes('/') ? 'The Events Calendar plugin was not found on the website.' : `The website said: ${data.message || res.status}`);
  return data;
}

const stamp = (date, time, fallback) => `${date} ${time || fallback}:00`;

// Creates the event on the website, or updates it when it was published before. Returns the website's event id and link.
async function publishEvent(cfg, e, churchName) {
  const body = {
    title: e.title, description: (e.description || '').replace(/\n/g, '<br>'), status: 'publish',
    start_date: stamp(e.date, e.all_day ? '' : e.start, '00:00'), end_date: stamp(e.end_date || e.date, e.all_day ? '' : e.end || e.start, e.all_day ? '23:59' : '23:59'),
    all_day: !!e.all_day || !e.start,
  };
  if (e.location) body.venue = { venue: e.location };
  if (churchName) body.organizer = { organizer: churchName };
  const data = await call(cfg, 'POST', e.wp_id ? `events/${e.wp_id}` : 'events', body);
  return { id: data.id, url: data.url || '' };
}

async function unpublishEvent(cfg, wpId) { if (wpId) await call(cfg, 'DELETE', `events/${wpId}`); }

// ---------- the DRMA Members App plugin (news, prayer requests) ----------
// Uses the connection key shown in WordPress under Settings, DRMA Members App.
async function app(cfg, method, rel, body) {
  if (!cfg.wp_url || !cfg.wp_drma_key) fail('The members app is not connected. Add the site address and the DRMA connection key in Messages, Set up.');
  const base = String(cfg.wp_url).replace(/\/+$/, '').replace(/^(?!https?:\/\/)/, 'https://');
  let res;
  try {
    res = await fetch(`${base}/wp-json/drma/v1/${rel}`, { method, body: body ? JSON.stringify(body) : undefined, headers: { 'X-DRMA-Key': cfg.wp_drma_key, 'Content-Type': 'application/json' } });
  } catch (e) { fail(`Could not reach ${base}: ${e.message}`); }
  let data = {}; try { data = await res.json(); } catch {}
  if (!res.ok) fail(res.status === 401 ? 'The website refused the DRMA connection key. Copy it again from Settings, DRMA Members App.'
    : res.status === 404 ? 'The DRMA Members App plugin was not found on the website.' : `The website said: ${data.message || res.status}`);
  return data;
}
const appPing = cfg => app(cfg, 'GET', 'ping');
const appPrayers = cfg => app(cfg, 'GET', 'prayers');
const appPrayerReceived = (cfg, id) => app(cfg, 'POST', `prayers/${Number(id)}/received`);
const appNews = (cfg, title, text) => app(cfg, 'POST', 'news', { title, text });

module.exports = { publishEvent, unpublishEvent, appPing, appPrayers, appPrayerReceived, appNews };
