// Sign-in accounts: the owner, trustees, officers and members, each with an email and a password.
// Kept in the secrets file (outside the app folder and the vault), with the passwords hashed.
// The owner's password is the one DRMA already had (password_hash); the owner's email is owner_email.
// Every other account is limited to the corporations the owner gives it: 'main' is the church, the rest are sub-corporation ids.
const crypto = require('crypto');
const security = require('./security');

// The owner alone sees everything. Trustees and elders see every record of their own corporations; officers, their corporation's
// records; members, the shared reading (the Lexicon and the Guides) and their own page.
const ROLES = ['trustee', 'elder', 'officer', 'member'];
const ROLE_LABELS = { owner: 'Owner', trustee: 'Trustee', elder: 'Elder', officer: 'Officer', member: 'Member' };
const cleanEmail = e => String(e || '').trim().toLowerCase();
const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
class AccountError extends Error {}

class Accounts {
  constructor(secrets) { this.secrets = secrets; }
  read() { const s = this.secrets.read(); return { s, list: Array.isArray(s.accounts) ? s.accounts : [] }; }
  ownerEmail() { return cleanEmail(this.secrets.read().owner_email); }
  setOwnerEmail(email) {
    const e = cleanEmail(email);
    if (!emailOk(e)) throw new AccountError('Enter a valid email address.');
    if (this.read().list.some(a => a.email === e)) throw new AccountError('Another account already uses that email.');
    this.secrets.write({ ...this.secrets.read(), owner_email: e });
    return e;
  }
  // The accounts, without their password hashes.
  list() { return this.read().list.map(({ password_hash, ...a }) => a); }
  save(b) {
    const { s, list } = this.read();
    const email = cleanEmail(b.email), role = String(b.role || '');
    if (!emailOk(email)) throw new AccountError('Enter a valid email address.');
    if (!ROLES.includes(role)) throw new AccountError('Choose Trustee, Elder, Officer or Member.');
    if (email === this.ownerEmail()) throw new AccountError('That is the owner\'s email.');
    if (list.some(a => a.email === email && a.id !== b.id)) throw new AccountError('Another account already uses that email.');
    const entities = [...new Set((Array.isArray(b.entities) ? b.entities : [b.entities]).filter(Boolean).map(String))];
    if (!entities.length) throw new AccountError('Choose at least one corporation this account may open.');
    const old = b.id && list.find(a => a.id === b.id);
    if (b.id && !old) throw new AccountError('That account was not found.');
    if (!old && !b.password) throw new AccountError('Give the account a starting password.');
    if (b.password) { const p = security.passwordProblem(b.password); if (p) throw new AccountError(p); }
    const a = { id: old ? old.id : crypto.randomBytes(6).toString('hex'), email, name: String(b.name || '').trim(), role, entities,
      person: String(b.person || ''), active: b.active === undefined ? true : !!b.active, created: old ? old.created : new Date().toISOString(),
      password_hash: b.password ? security.hashPassword(b.password) : old.password_hash };
    this.secrets.write({ ...s, accounts: old ? list.map(x => x.id === a.id ? a : x) : [...list, a] });
    const { password_hash, ...shown } = a; return shown;
  }
  remove(id) {
    const { s, list } = this.read();
    if (!list.some(a => a.id === id)) throw new AccountError('That account was not found.');
    this.secrets.write({ ...s, accounts: list.filter(a => a.id !== id) });
    return { ok: true };
  }
  // Who an email and password belong to, or null. allEntities: every corporation's id, 'main' first.
  // The first time the owner signs in with an email, that email becomes the owner's (until then there is none to match).
  verify(email, password, allEntities) {
    const e = cleanEmail(email), s = this.secrets.read();
    const owner = { kind: 'owner', role: 'owner', email: e, name: 'Owner', entities: allEntities };
    if (s.password_hash && (s.owner_email ? cleanEmail(s.owner_email) === e : true) && security.verifyPassword(password, s.password_hash)) {
      if (!s.owner_email && emailOk(e) && !this.read().list.some(a => a.email === e)) this.secrets.write({ ...s, owner_email: e });
      return owner;
    }
    const a = this.read().list.find(x => x.email === e && x.active !== false);
    if (!a || !security.verifyPassword(password, a.password_hash)) return null;
    return { kind: 'account', id: a.id, role: a.role, email: a.email, name: a.name || a.email, person: a.person,
      entities: a.entities.filter(x => allEntities.includes(x)) };
  }
  changePassword(id, current, password) {
    const { s, list } = this.read(), a = list.find(x => x.id === id);
    if (!a || !security.verifyPassword(current, a.password_hash)) throw new AccountError('The current password is not right.');
    const p = security.passwordProblem(password); if (p) throw new AccountError(p);
    a.password_hash = security.hashPassword(password);
    this.secrets.write({ ...s, accounts: list });
    return { ok: true };
  }
}

// What each role may reach, by API path. The owner reaches everything.
// Members: only their own page. Officers: not the Token Index, Settings, accounts, imports, restores, exports or the audit log.
// Trustees and elders: every record of their corporations, but not accounts or the settings that change DRMA itself.
const OWNER_ONLY = /^\/api\/(users|config|setup|restore|import)(\/|$)/;
const OFFICER_BLOCKED = /^\/api\/(users|config|setup|restore|import|settings|audit|exports|messaging)(\/|$)/;
const MEMBER_ALLOWED = /^\/api\/(state|me|lexicon)(\/|$)/;
// The church's own records: closed to anyone signed in to a sub-corporation.
const CHURCH_ONLY = /^\/api\/(giving|gifts|pledges|statements|volunteers|care|messages|messaging)(\/|$)/;
function allowed(user, method, pathname) {
  if (!user || user.role === 'owner') return '';
  if (user.role === 'member') return MEMBER_ALLOWED.test(pathname) ? '' : 'Members see only their own page.';
  if (OWNER_ONLY.test(pathname)) return 'Only the owner can do that.';
  if (method !== 'GET' && /^\/api\/settings(\/|$)/.test(pathname)) return 'Only the owner can change Settings.';
  if (user.role === 'officer' && OFFICER_BLOCKED.test(pathname)) return 'Officers cannot open that.';
  if (user.ws !== 'main' && CHURCH_ONLY.test(pathname)) return 'That belongs to the church, not to this corporation.';
  return '';
}
// The corporations a signed-in person sees now: the owner, all; trustees and elders, every one given to them; officers and members, the one they chose.
const visible = user => !user || user.role === 'owner' ? null : ['trustee', 'elder'].includes(user.role) ? user.entities : [user.ws];
// A record's corporation: its entity field, the church when it has none.
function outside(x, seen) { return Object.prototype.hasOwnProperty.call(x, 'entity') && !seen.includes(x.entity || 'main'); }
// Removes from an API answer every record that belongs to a corporation this person may not see.
function scope(value, seen) {
  if (!seen) return value;
  if (Array.isArray(value)) {
    const out = [];
    for (const x of value) {
      if (x && typeof x === 'object' && !Array.isArray(x) && outside(x, seen)) continue;
      const y = scope(x, seen);
      // A journal entry whose lines all belong to other corporations is left out too.
      if (x && typeof x === 'object' && Array.isArray(x.lines) && x.lines.length && !y.lines.length) continue;
      out.push(y);
    }
    return out;
  }
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scope(v, seen)]));
  return value;
}
// A request that names a corporation this person may not see is refused.
function namesOther(seen, q, body) {
  if (!seen) return false;
  const names = [q && q.get('entity'), body && typeof body === 'object' ? body.entity : ''].filter(Boolean);
  return names.some(e => !seen.includes(e));
}

module.exports = { Accounts, AccountError, ROLES, ROLE_LABELS, allowed, visible, scope, namesOther, cleanEmail };
