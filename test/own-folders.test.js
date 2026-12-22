// DRMA's own folders kept inside the vault (the program folder, daily backups, the sign-in file) stay out of
// records, note scans, backups and served files.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { Store } = require('../lib/store');
const { VaultBrowser } = require('../lib/imports');
const { Vault, Silos } = require('../lib/silos');
const { readZip } = require('../lib/zip');

const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-own-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const put = (f, text) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };

test('the program folder, backups and sign-in file inside the books are not read as records or notes', t => {
  const vault = tmp(t);
  const store = new Store(vault, 'DRMA');
  const program = path.join(store.root, 'DRMA-enterprise'), secrets = path.join(store.root, 'secrets.json');
  put(path.join(program, 'Demo Vault', 'DRMA', 'Contacts', 'Demo Person.md'), '---\nid: C-DEMO\nname: Demo Person\n---\n');
  put(path.join(program, 'README.md'), '# DRMA lexicon term\n');
  put(path.join(program, 'config.json'), '{"courtlistener_token":"cl-fake"}');
  put(secrets, '{"password_hash":"x"}');
  put(path.join(store.root, 'drma-backup-2026-12-01.zip'), 'old');
  put(path.join(store.root, 'Contacts', 'Real Person.md'), '---\nid: C-REAL\nname: Real Person\n---\n');
  store.setExcluded({ dirs: [program, path.dirname(secrets)], files: [secrets], backupDir: store.root });

  const all = store.walk(store.root).map(f => path.relative(store.root, f).split(path.sep).join('/'));
  assert.ok(all.includes('Contacts/Real Person.md'));
  for (const f of all) assert.ok(!f.startsWith('DRMA-enterprise/') && f !== 'secrets.json' && !f.startsWith('drma-backup-'), f);
  assert.ok(store.isExcluded(path.join(program, 'README.md')));
  assert.ok(!store.isExcluded(store.root)); // the books' own folder is never shut out
  assert.ok(!store.isExcluded(path.join(store.root, 'Contacts', 'Real Person.md')));

  // The vault screen: its search skips them, and the sign-in file and program folder are not shown or opened.
  const vb = new VaultBrowser(vault, f => store.isExcluded(f));
  assert.equal(vb.search('lexicon term').results.length, 0);
  const listed = vb.list('DRMA').items.map(i => i.name);
  assert.ok(!listed.includes('secrets.json') && !listed.includes('DRMA-enterprise') && listed.includes('Contacts'));
  assert.throws(() => vb.read('DRMA/secrets.json'));
  assert.throws(() => vb.read('DRMA/DRMA-enterprise/README.md'));

  // The council's folder sharing skips them too.
  const v = new Vault(vault, f => store.isExcluded(f));
  assert.throws(() => v.resolve('DRMA/DRMA-enterprise'));
});

test('a backups folder beside the books is shut out whole; a backups folder that holds the books is not', t => {
  const vault = tmp(t);
  const store = new Store(vault, 'DRMA');
  store.setExcluded({ backupDir: path.join(store.root, 'Daily Backups') });
  assert.ok(store.isExcluded(path.join(store.root, 'Daily Backups', 'anything.zip')));
  store.setExcluded({ dirs: [vault], backupDir: vault });
  assert.ok(!store.isExcluded(path.join(store.root, 'Contacts', 'x.md')));
  assert.ok(store.isExcluded(path.join(vault, 'drma-backup-2026-12-01.zip')));
});

function req(port, method, p, { body, cookie } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : undefined;
    const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: { Host: `localhost:${port}`, Origin: `http://localhost:${port}`, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) } }, res => {
      let b = ''; res.on('data', c => b += c); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: b }));
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}

test('the backup zip leaves out the sign-in file and earlier backups kept with the books, and neither is served', async t => {
  const d = tmp(t), port = 4890 + Math.floor(Math.random() * 300);
  const vault = path.join(d, 'vault'), root = path.join(vault, 'DRMA'), cfg = path.join(d, 'config.json'), secretsFile = path.join(root, 'secrets.json');
  fs.mkdirSync(root, { recursive: true });
  put(path.join(root, 'drma-backup-2026-12-01.zip'), 'an older backup');
  fs.writeFileSync(cfg, JSON.stringify({ vault, port, backup_dir: root, exports_dir: path.join(d, 'exports') }));
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, DRMA_DEMO: '', DRMA_CONFIG: cfg, DRMA_SECRETS: secretsFile, VAULT: vault, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => child.kill());
  let out = '';
  await new Promise((resolve, reject) => {
    const to = setTimeout(() => reject(new Error('server did not start: ' + out)), 15000);
    const on = c => { out += c; if (out.includes('is running')) { clearTimeout(to); resolve(); } };
    child.stdout.on('data', on); child.stderr.on('data', on);
  });
  const made = await req(port, 'POST', '/api/auth/setup', { body: { password: 'a long password', confirm: 'a long password' } });
  const cookie = made.headers['set-cookie'][0].split(';')[0];
  assert.ok(fs.existsSync(secretsFile));

  const r = await req(port, 'POST', '/api/exports/save', { cookie, body: { url: '/export/backup.zip', deliver: true } });
  assert.equal(r.status, 200, r.body);
  const names = readZip(Buffer.from(JSON.parse(r.body).data, 'base64')).map(f => f.name);
  assert.ok(names.some(n => n.startsWith('DRMA/Settings/')));
  for (const n of names) assert.ok(!/secrets\.json$/.test(n) && !/drma-backup-/.test(n), n);

  assert.equal((await req(port, 'GET', '/vault/secrets.json', { cookie })).status, 404);
  assert.equal((await req(port, 'GET', '/vault/drma-backup-2026-12-01.zip', { cookie })).status, 404);
});
