const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const sec = require('../lib/security');

const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-sec-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const FAKE = { vault: '/v', port: 4580, courtlistener_token: 'cl-fake', messaging: { smtp_host: 'mail.example.org', smtp_user: 'u', smtp_pass: 'pw-fake', wp_app_password: 'wp-fake', chat_webhook: 'https://hooks.example/x', twilio_token: '' } };

test('secrets move out of the settings file, and the app still reads them', t => {
  const d = tmp(t), cfg = path.join(d, 'config.json'), s = new sec.Secrets(path.join(d, 'home', 'secrets.json'));
  fs.writeFileSync(cfg, JSON.stringify(FAKE));
  assert.equal(s.migrate(cfg), 4);
  const left = fs.readFileSync(cfg, 'utf8');
  for (const v of ['cl-fake', 'pw-fake', 'wp-fake', 'hooks.example']) assert.ok(!left.includes(v), `${v} still in config.json`);
  assert.equal(JSON.parse(left).messaging.smtp_host, 'mail.example.org');
  const m = s.merged(cfg);
  assert.equal(m.courtlistener_token, 'cl-fake');
  assert.equal(m.messaging.smtp_pass, 'pw-fake');
  assert.equal(m.messaging.smtp_host, 'mail.example.org');
  assert.equal(s.migrate(cfg), 0); // nothing left to move
});

test('saving settings keeps secrets out of the settings file, and clearing one removes it', t => {
  const d = tmp(t), cfg = path.join(d, 'config.json'), s = new sec.Secrets(path.join(d, 'secrets.json'));
  s.save(cfg, FAKE);
  assert.ok(!fs.readFileSync(cfg, 'utf8').includes('pw-fake'));
  s.write({ ...s.read(), password_hash: 'kept' });
  const m = s.merged(cfg); delete m.messaging.smtp_pass;
  s.save(cfg, m);
  assert.equal(s.merged(cfg).messaging.smtp_pass, undefined);
  assert.equal(s.merged(cfg).messaging.wp_app_password, 'wp-fake');
  assert.equal(s.read().password_hash, 'kept'); // saving settings never touches the password
});

test('OneSignal settings are deleted from both files', t => {
  const d = tmp(t), cfg = path.join(d, 'config.json'), s = new sec.Secrets(path.join(d, 'secrets.json'));
  fs.writeFileSync(cfg, JSON.stringify({ messaging: { smtp_host: 'mail.example.org', onesignal_app_id: 'abc', onesignal_key: 'os-fake' } }));
  s.write({ messaging: { onesignal_key: 'os-fake-2', smtp_pass: 'keep' } });
  assert.equal(s.purgeRetired(cfg), 3);
  assert.ok(!fs.readFileSync(cfg, 'utf8').includes('onesignal'));
  assert.ok(!fs.readFileSync(s.file, 'utf8').includes('onesignal'));
  assert.equal(s.read().messaging.smtp_pass, 'keep');
  assert.equal(JSON.parse(fs.readFileSync(cfg, 'utf8')).messaging.smtp_host, 'mail.example.org');
  assert.equal(s.purgeRetired(cfg), 0);
});

test('synced folders are recognized', () => {
  const env = { OneDrive: 'C:\\Users\\pat\\OneDrive' };
  assert.equal(sec.syncedPlace('C:\\Users\\pat\\OneDrive\\Desktop\\DRMA', env), 'OneDrive');
  assert.equal(sec.syncedPlace('C:\\Users\\pat\\OneDrive - Church\\x', {}), 'OneDrive');
  assert.equal(sec.syncedPlace('D:\\Dropbox\\vault', {}), 'Dropbox');
  assert.equal(sec.syncedPlace('C:\\Users\\pat\\Google Drive\\a', {}), 'Google Drive');
  assert.equal(sec.syncedPlace('C:\\Users\\pat\\iCloudDrive\\a', {}), 'iCloud Drive');
  assert.equal(sec.syncedPlace('C:\\Example Vault', env), '');
  assert.equal(sec.syncedPlace('C:\\Users\\pat\\DRMA Exports', env), '');
});

test('passwords are hashed and checked', () => {
  const h = sec.hashPassword('correct horse battery');
  assert.ok(!h.includes('correct'));
  assert.ok(sec.verifyPassword('correct horse battery', h));
  assert.ok(!sec.verifyPassword('wrong password!!', h));
  assert.ok(!sec.verifyPassword('anything', ''));
  assert.notEqual(sec.hashPassword('same password1'), sec.hashPassword('same password1')); // salted
  assert.ok(sec.passwordProblem('short'));
  assert.equal(sec.passwordProblem('long enough pw'), '');
});

test('sessions expire when idle, and five wrong passwords lock sign-in', () => {
  const s = new sec.Sessions(50);
  const tok = s.create();
  assert.ok(s.valid(tok));
  assert.ok(!s.valid('made-up'));
  const t0 = Date.now(); while (Date.now() - t0 < 60); // let it go idle
  assert.ok(!s.valid(tok));
  for (let i = 0; i < 4; i++) s.failed();
  assert.ok(!s.locked());
  s.failed();
  assert.ok(s.locked());
});

test('only this computer, and only DRMA pages, are accepted', () => {
  const r = (host, origin) => ({ headers: { host, ...(origin ? { origin } : {}) } });
  assert.ok(sec.hostAllowed(r('localhost:4580'), 4580));
  assert.ok(sec.hostAllowed(r('127.0.0.1:4580'), 4580));
  assert.ok(!sec.hostAllowed(r('evil.example:4580'), 4580)); // DNS rebinding
  assert.ok(sec.originAllowed(r('localhost:4580', 'http://localhost:4580'), 4580));
  assert.ok(!sec.originAllowed(r('localhost:4580', 'https://evil.example'), 4580));
  assert.ok(sec.originAllowed(r('localhost:4580'), 4580));
});

test('daily backups: one per day, newest 30 kept', t => {
  const d = tmp(t);
  for (let i = 1; i <= 31; i++) fs.writeFileSync(path.join(d, `drma-backup-2026-01-${String(i).padStart(2, '0')}.zip`), 'x');
  fs.writeFileSync(path.join(d, 'my-notes.txt'), 'not a backup');
  let calls = 0;
  const r = sec.dailyBackup(d, () => { calls++; return Buffer.from('zip'); }, 30, '2026-12-16');
  assert.ok(r.made);
  assert.equal(sec.dailyBackup(d, () => { calls++; return Buffer.from('zip'); }, 30, '2026-12-16').made, false);
  assert.equal(calls, 1);
  const zips = fs.readdirSync(d).filter(f => f.endsWith('.zip'));
  assert.equal(zips.length, 30);
  assert.ok(zips.includes('drma-backup-2026-12-16.zip'));
  assert.ok(!zips.includes('drma-backup-2026-01-01.zip'));
  assert.ok(!zips.includes('drma-backup-2026-01-02.zip'));
  assert.ok(fs.existsSync(path.join(d, 'my-notes.txt')));
});

// The real server, on temporary files only.
function req(port, method, p, { body, cookie, origin, host } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : undefined;
    const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: { Host: host || `localhost:${port}`, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(origin ? { Origin: origin } : {}) } }, res => {
      let b = ''; res.on('data', c => b += c); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: b }));
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}

test('the server: sign-in required, password set once, secrets never served', async t => {
  const d = tmp(t), port = 4590 + Math.floor(Math.random() * 300);
  const cfg = path.join(d, 'config.json'), secretsFile = path.join(d, 'secrets.json'), vault = path.join(d, 'vault');
  fs.mkdirSync(vault);
  const exportsDir = path.join(d, 'exports');
  fs.writeFileSync(cfg, JSON.stringify({ ...FAKE, vault, port, exports_dir: exportsDir }));
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, DRMA_DEMO: '1', DRMA_CONFIG: cfg, DRMA_SECRETS: secretsFile, VAULT: vault, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => child.kill());
  let out = '';
  await new Promise((resolve, reject) => {
    const to = setTimeout(() => reject(new Error('server did not start: ' + out)), 15000);
    const on = c => { out += c; if (out.includes('is running')) { clearTimeout(to); resolve(); } };
    child.stdout.on('data', on); child.stderr.on('data', on);
  });
  assert.match(out, /Moved 4 password/);
  assert.ok(!fs.readFileSync(cfg, 'utf8').includes('pw-fake'));

  assert.equal((await req(port, 'GET', '/api/state')).status, 401);
  assert.equal((await req(port, 'GET', '/')).headers.location, '/login');
  assert.equal((await req(port, 'GET', '/vault/x.md')).status, 302);
  assert.equal((await req(port, 'GET', '/export/backup.zip')).status, 302);
  assert.equal((await req(port, 'GET', '/api/state', { host: `evil.example:${port}` })).status, 403);
  assert.equal((await req(port, 'GET', '/login')).status, 200);
  assert.equal(JSON.parse((await req(port, 'GET', '/api/auth/status')).body).setup, true);

  assert.equal((await req(port, 'POST', '/api/auth/setup', { body: { password: 'short', confirm: 'short' } })).status, 400);
  assert.equal((await req(port, 'POST', '/api/auth/setup', { body: { password: 'a long password', confirm: 'different one!' } })).status, 400);
  const made = await req(port, 'POST', '/api/auth/setup', { body: { password: 'a long password', confirm: 'a long password' } });
  assert.equal(made.status, 200);
  assert.match(made.headers['set-cookie'][0], /HttpOnly; SameSite=Strict/);
  assert.equal((await req(port, 'POST', '/api/auth/setup', { body: { password: 'another long one', confirm: 'another long one' } })).status, 400); // only once
  assert.ok(!fs.readFileSync(secretsFile, 'utf8').includes('a long password'));

  assert.equal((await req(port, 'POST', '/api/auth/login', { body: { password: 'wrong password' } })).status, 400);
  const login = await req(port, 'POST', '/api/auth/login', { body: { password: 'a long password' } });
  assert.equal(login.status, 200);
  const cookie = login.headers['set-cookie'][0].split(';')[0];

  const state = await req(port, 'GET', '/api/state', { cookie });
  assert.equal(state.status, 200);
  const flags = await req(port, 'GET', '/api/messaging/config', { cookie });
  assert.equal(flags.status, 200);
  for (const v of ['pw-fake', 'wp-fake', 'cl-fake', 'hooks.example']) { assert.ok(!flags.body.includes(v)); assert.ok(!state.body.includes(v)); }
  assert.equal(JSON.parse(flags.body).smtp_pass_set, true);

  // A change from another site is refused even with the cookie; from DRMA itself it goes through, and its secrets go to the secrets file.
  assert.equal((await req(port, 'POST', '/api/messaging/config', { cookie, origin: 'https://evil.example', body: { smtp_pass: 'x' } })).status, 403);
  const saved = await req(port, 'POST', '/api/messaging/config', { cookie, origin: `http://localhost:${port}`, body: { smtp_host: 'smtp.changed.example', smtp_pass: 'new-pass-fake' } });
  assert.equal(saved.status, 200);
  assert.ok(!fs.readFileSync(cfg, 'utf8').includes('new-pass-fake'));
  assert.ok(fs.readFileSync(cfg, 'utf8').includes('smtp.changed.example'));
  assert.ok(fs.readFileSync(secretsFile, 'utf8').includes('new-pass-fake'));

  // The AI Council's routes, signed in: 13 agents, 54 training modules, memory saved as a note; the AI engine is off.
  const o = `http://localhost:${port}`;
  assert.equal((await req(port, 'GET', '/api/icc/state')).status, 401);
  assert.equal(JSON.parse((await req(port, 'GET', '/api/icc/state', { cookie })).body).agents.length, 13);
  assert.equal(JSON.parse((await req(port, 'POST', '/api/training/overview', { cookie, origin: o, body: {} })).body).reduce((n, r) => n + r.total, 0), 54);
  assert.equal((await req(port, 'POST', '/api/icc/remember', { cookie, origin: o, body: { agent: 'irene-cho', title: 'Sample', body: 'Fictional memory' } })).status, 200);
  assert.equal(JSON.parse((await req(port, 'POST', '/api/icc/detail', { cookie, origin: o, body: { agent: 'irene-cho' } })).body).memory.length, 1);
  assert.equal((await req(port, 'POST', '/api/icc/detail', { cookie, origin: o, body: { agent: 'nobody' } })).status, 400);
  assert.equal(JSON.parse((await req(port, 'GET', '/api/ai/status', { cookie })).body).running, false);
  assert.equal((await req(port, 'POST', '/api/icc/ask', { cookie, origin: o, body: { agent: 'irene-cho', question: 'hello', model: 'any' } })).status, 400);

  // Exports: never sent to the browser; saved into the exports folder on this computer.
  assert.equal((await req(port, 'GET', '/export/contacts.csv', { cookie })).status, 403);
  assert.equal((await req(port, 'GET', '/export/backup.zip', { cookie })).status, 403);
  const info = JSON.parse((await req(port, 'GET', '/api/exports/info', { cookie })).body);
  assert.equal(info.folder, exportsDir);
  const savedExport = JSON.parse((await req(port, 'POST', '/api/exports/save', { cookie, origin: o, body: { url: '/export/contacts.csv', label: 'People' } })).body);
  assert.ok(savedExport.path.startsWith(exportsDir) && fs.existsSync(savedExport.path), savedExport.path);
  assert.match(fs.readFileSync(savedExport.path, 'utf8'), /member_id/);
  const again = JSON.parse((await req(port, 'POST', '/api/exports/save', { cookie, origin: o, body: { url: '/export/contacts.csv' } })).body);
  assert.notEqual(again.path, savedExport.path); // never overwrites an earlier export
  const written = JSON.parse((await req(port, 'POST', '/api/exports/write', { cookie, origin: o, body: { filename: '../../escape.csv', data: Buffer.from('a,b').toString('base64') } })).body);
  assert.ok(written.path.startsWith(exportsDir), written.path);
  assert.equal((await req(port, 'POST', '/api/exports/save', { cookie, origin: o, body: { url: '/export/nothing.csv' } })).status, 400);
  assert.equal((await req(port, 'POST', '/api/exports/save', { body: { url: '/export/contacts.csv' } })).status, 401);

  assert.equal((await req(port, 'POST', '/api/auth/logout', { cookie })).status, 200);
  assert.equal((await req(port, 'GET', '/api/state', { cookie })).status, 401);
});
