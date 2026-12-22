// Secrets, the owner's sign-in, request checks and automatic backups.
// Passwords, keys and tokens live in a secrets file in the user's home folder (~/.drma), never in the app folder or the vault,
// so copying, zipping or sharing the app folder does not share them.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const MESSAGING_SECRETS = ['twilio_token', 'smtp_pass', 'wp_app_password', 'wp_drma_key', 'chat_webhook'];
// Settings of services DRMA no longer uses (OneSignal push notifications). They are deleted wherever they are found.
const RETIRED = ['onesignal_key', 'onesignal_app_id'];
const TOP_SECRETS = ['courtlistener_token'];

const defaultSecretsFile = demo => path.join(os.homedir(), '.drma', demo ? 'secrets.demo.json' : 'secrets.json');

const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
function writeJson(f, data, mode) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), mode ? { mode } : undefined);
  fs.renameSync(tmp, f);
}

class Secrets {
  constructor(file) { this.file = file; }
  read() { return readJson(this.file); }
  write(s) { writeJson(this.file, s, 0o600); }

  // A settings object with its secrets taken out: [settings without secrets, the secrets].
  static split(full) {
    const c = JSON.parse(JSON.stringify(full || {})), s = { messaging: {} };
    for (const k of TOP_SECRETS) if (k in c) { if (c[k]) s[k] = c[k]; delete c[k]; }
    if (c.messaging) for (const k of MESSAGING_SECRETS) if (k in c.messaging) { if (c.messaging[k]) s.messaging[k] = c.messaging[k]; delete c.messaging[k]; }
    return [c, s];
  }

  // The settings file and the secrets together, as the app reads them.
  merged(configFile) {
    const c = readJson(configFile), s = this.read();
    const out = { ...c, messaging: { ...(c.messaging || {}), ...(s.messaging || {}) } };
    for (const k of TOP_SECRETS) if (s[k]) out[k] = s[k];
    return out;
  }

  // Saves a full settings object: secrets to the secrets file, the rest to the settings file. A secret left out keeps nothing.
  save(configFile, full) {
    const [plain, found] = Secrets.split(full);
    const s = this.read();
    for (const k of TOP_SECRETS) { if (found[k]) s[k] = found[k]; else delete s[k]; }
    s.messaging = found.messaging;
    this.write(s);
    writeJson(configFile, plain);
  }

  // Deletes the settings of retired services from both files. Returns how many were deleted.
  purgeRetired(configFile) {
    let n = 0;
    const strip = o => { for (const k of RETIRED) if (o && k in o) { delete o[k]; n++; } };
    if (fs.existsSync(configFile)) { const c = readJson(configFile); const before = n; strip(c); strip(c.messaging); if (n > before) writeJson(configFile, c); }
    const s = this.read(); const before = n; strip(s); strip(s.messaging); if (n > before) this.write(s);
    return n;
  }

  // Moves any secrets still in the settings file into the secrets file. Returns how many were moved.
  migrate(configFile) {
    if (!fs.existsSync(configFile)) return 0;
    const c = readJson(configFile);
    const [plain, found] = Secrets.split(c);
    const n = Object.keys(found).filter(k => k !== 'messaging').length + Object.keys(found.messaging).length;
    const had = TOP_SECRETS.some(k => k in c) || MESSAGING_SECRETS.some(k => c.messaging && k in c.messaging);
    if (!had) return 0;
    const s = this.read();
    for (const k of TOP_SECRETS) if (found[k]) s[k] = found[k];
    s.messaging = { ...(s.messaging || {}), ...found.messaging };
    this.write(s);
    writeJson(configFile, plain);
    return n;
  }
}

// Owner password: scrypt with a random salt.
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(pw), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$${salt.toString('base64')}$${hash.toString('base64')}`;
}
function verifyPassword(pw, stored) {
  const [kind, n, salt, hash] = String(stored || '').split('$');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const want = Buffer.from(hash, 'base64');
  const got = crypto.scryptSync(String(pw), Buffer.from(salt, 'base64'), want.length, { N: Number(n), r: 8, p: 1 });
  return crypto.timingSafeEqual(want, got);
}
const passwordProblem = pw => String(pw || '').length < 10 ? 'Use a password of at least 10 characters.' : '';

// Signed-in browsers. Sessions end after 12 hours without use, and when DRMA stops.
class Sessions {
  constructor(idleMs = 12 * 3600e3) { this.idle = idleMs; this.map = new Map(); this.fails = []; }
  // user: who signed in (the owner, or an account) and the corporation they chose.
  create(user = { role: 'owner', ws: 'main' }) { const t = crypto.randomBytes(32).toString('base64url'); this.map.set(t, { at: Date.now(), user }); return t; }
  valid(t) {
    const s = t && this.map.get(t);
    if (!s) return false;
    if (Date.now() - s.at > this.idle) { this.map.delete(t); return false; }
    s.at = Date.now();
    return true;
  }
  user(t) { return this.valid(t) ? this.map.get(t).user : null; }
  // Ends every session of one account (when the owner removes or changes it).
  endUser(id) { for (const [t, s] of this.map) if (s.user && s.user.id === id) this.map.delete(t); }
  end(t) { this.map.delete(t); }
  endAll() { this.map.clear(); }
  // After 5 wrong passwords in 10 minutes, sign-in waits until the oldest of them is 10 minutes old.
  locked() { const now = Date.now(); this.fails = this.fails.filter(x => now - x < 600e3); return this.fails.length >= 5; }
  failed() { this.fails.push(Date.now()); }
}

const cookie = (req, name) => {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
};

// Only this computer's own address may reach DRMA, and a change must come from DRMA's own pages.
function hostAllowed(req, port) {
  const host = String(req.headers.host || '').toLowerCase();
  return [`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`].includes(host);
}
function originAllowed(req, port) {
  const origin = req.headers.origin;
  if (!origin) return true; // not sent by a browser page (the cookie is SameSite=Strict, so other sites cannot use it)
  return [`http://localhost:${port}`, `http://127.0.0.1:${port}`, `http://[::1]:${port}`].includes(String(origin).toLowerCase());
}

// The syncing service a folder is inside (its files are uploaded to that company), or '' when none.
// Checks the folders Windows reports for OneDrive, then the usual folder names of other services.
function syncedPlace(p, env = process.env) {
  const full = path.resolve(String(p || '')).toLowerCase();
  const under = root => root && (full === path.resolve(root).toLowerCase() || full.startsWith(path.resolve(root).toLowerCase() + path.sep));
  if (['OneDrive', 'OneDriveConsumer', 'OneDriveCommercial'].some(k => under(env[k]))) return 'OneDrive';
  const parts = full.split(/[\\/]+/);
  const names = [[/^onedrive( - .*)?$/, 'OneDrive'], [/^dropbox( \(.*\))?$/, 'Dropbox'], [/^google ?drive$|^my drive$/, 'Google Drive'], [/^icloud ?drive$|^iclouddrive$|^mobile documents$/, 'iCloud Drive'], [/^box( sync)?$/, 'Box']];
  for (const seg of parts) for (const [re, name] of names) if (re.test(seg)) return name;
  return '';
}

// Automatic backups: one zip a day, the newest `keep` kept.
function dailyBackup(dir, makeZip, keep = 30, day = new Date().toISOString().slice(0, 10)) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `drma-backup-${day}.zip`);
  let made = false;
  if (!fs.existsSync(file)) { const tmp = `${file}.tmp`; fs.writeFileSync(tmp, makeZip()); fs.renameSync(tmp, file); made = true; }
  const all = fs.readdirSync(dir).filter(f => /^drma-backup-\d{4}-\d{2}-\d{2}\.zip$/.test(f)).sort().reverse();
  for (const old of all.slice(keep)) fs.rmSync(path.join(dir, old), { force: true });
  return { file, made, kept: Math.min(all.length, keep) };
}

module.exports = { syncedPlace, RETIRED, Secrets, Sessions, hashPassword, verifyPassword, passwordProblem, cookie, hostAllowed, originAllowed, dailyBackup, defaultSecretsFile, MESSAGING_SECRETS, TOP_SECRETS };
