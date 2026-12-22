// Sign-in accounts: email sign-in, roles, and what each role may reach. Test data only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const security = require('../lib/security');
const { Accounts, allowed, visible, scope, namesOther } = require('../lib/accounts');

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-acct-'));
  const secrets = new security.Secrets(path.join(dir, 'secrets.json'));
  secrets.write({ password_hash: security.hashPassword('owner-pass-0001') });
  return { secrets, accounts: new Accounts(secrets), done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
const ALL = ['main', 'farm', 'llc'];

test('the owner\'s first email sign-in becomes the owner\'s email, and only that email works after', () => {
  const { accounts, done } = setup();
  assert.equal(accounts.verify('owner@example.org', 'owner-pass-0001', ALL).role, 'owner');
  assert.equal(accounts.ownerEmail(), 'owner@example.org');
  assert.equal(accounts.verify('other@example.org', 'owner-pass-0001', ALL), null);
  assert.equal(accounts.verify('owner@example.org', 'wrong-password', ALL), null);
  done();
});

test('accounts sign in with their own email and password and open only the corporations given to them', () => {
  const { accounts, done } = setup();
  accounts.setOwnerEmail('owner@example.org');
  const a = accounts.save({ email: 'Elder@Example.org', name: 'Sample Elder', role: 'elder', entities: ['main', 'farm', 'gone'], password: 'elder-pass-001' });
  assert.equal(a.email, 'elder@example.org');
  assert.ok(!('password_hash' in a));
  const who = accounts.verify('elder@example.org', 'elder-pass-001', ALL);
  assert.deepEqual(who.entities, ['main', 'farm']);
  assert.throws(() => accounts.save({ email: 'owner@example.org', role: 'member', entities: ['main'], password: 'x-pass-00001' }), /owner/);
  assert.throws(() => accounts.save({ email: 'm@example.org', role: 'member', entities: [], password: 'x-pass-00001' }), /corporation/);
  accounts.save({ ...a, active: false });
  assert.equal(accounts.verify('elder@example.org', 'elder-pass-001', ALL), null);
  done();
});

test('members reach only their own page and the Lexicon; officers not Settings or the audit log; only the owner manages accounts', () => {
  const member = { role: 'member', ws: 'main' }, officer = { role: 'officer', ws: 'farm' }, trustee = { role: 'trustee', ws: 'main', entities: ['main'] };
  assert.equal(allowed(member, 'GET', '/api/me'), '');
  assert.equal(allowed(member, 'GET', '/api/lexicon'), '');
  assert.ok(allowed(member, 'GET', '/api/journal'));
  assert.ok(allowed(officer, 'GET', '/api/audit'));
  assert.ok(allowed(officer, 'GET', '/api/giving'), 'church records are closed inside a sub-corporation');
  assert.equal(allowed(officer, 'GET', '/api/journal'), '');
  assert.ok(allowed(trustee, 'GET', '/api/users'));
  assert.ok(allowed(trustee, 'POST', '/api/settings'));
  assert.equal(allowed({ role: 'owner' }, 'POST', '/api/users'), '');
});

test('records of other corporations are removed from answers, and requests naming them are refused', () => {
  const seen = visible({ role: 'officer', ws: 'farm' });
  const out = scope({ items: [{ entity: 'farm', n: 1 }, { entity: 'llc', n: 2 }, { entity: '', n: 3 }],
    journal: [{ lines: [{ entity: 'llc' }] }, { lines: [{ entity: 'farm' }, { entity: 'main' }] }] }, seen);
  assert.deepEqual(out.items.map(x => x.n), [1]);
  assert.equal(out.journal.length, 1);
  assert.deepEqual(out.journal[0].lines, [{ entity: 'farm' }]);
  assert.equal(visible({ role: 'owner' }), null);
  assert.deepEqual(visible({ role: 'elder', ws: 'main', entities: ['main', 'farm'] }), ['main', 'farm']);
  assert.ok(namesOther(seen, new URLSearchParams('entity=llc'), null));
  assert.ok(!namesOther(seen, null, { entity: 'farm' }));
});
