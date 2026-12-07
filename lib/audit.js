// Audit log: one line for every change made in the app (who, when, what, which record), kept in
// monthly notes in the app folder. Lines are only ever added; the log itself cannot be edited from the app.
const fs = require('fs');
const os = require('os');

const user = () => { try { return os.userInfo().username; } catch { return ''; } };
const cell = s => String(s ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim().slice(0, 120);
const VERB = { POST: 'saved', DELETE: 'deleted', PUT: 'saved' };

// A readable action from the API path: "/api/recon/1000 2026-09-30/finish" → "recon … finish".
function describe(method, pathname) {
  const parts = pathname.replace(/^\/api\//, '').split('/');
  // Marks keeps three registers under one path: /api/marks/<register>/<record>/<action>.
  if (parts[0] === 'marks' && parts.length > 1) return { what: `marks ${parts[1]}`, action: parts.length > 3 ? parts[3] : VERB[method] || method.toLowerCase(), target: parts.length > 2 ? decodeURIComponent(parts[2]) : '' };
  // A sub-collection with its record and action (/api/payroll/runs/<id>/post) is named by both parts and the record.
  if (parts.length === 4) return { what: `${parts[0]} ${parts[1]}`.replace(/-/g, ' '), action: parts[3].replace(/-/g, ' '), target: decodeURIComponent(parts[2]) };
  const what = parts[0].replace(/-/g, ' ');
  const action = parts.length > 2 ? parts[parts.length - 1].replace(/-/g, ' ') : VERB[method] || method.toLowerCase();
  return { what, action, target: parts.length > 1 ? decodeURIComponent(parts[1]) : '' };
}

class Audit {
  constructor(store) { this.s = store; }
  file(month) { return this.s.p('Audit Log', `${month}.md`); }

  record(method, pathname, body, result) {
    if (method === 'GET') return;
    let { what, action, target } = describe(method, pathname);
    let rec = target || body?.originalId || result?.id || body?.id || body?.name || body?.year || '';
    const parts = pathname.replace(/^\/api\//, '').split('/');
    // A record saved under a sub-collection (/api/tax/filings, /api/payroll/employees) is named by the record saved.
    if (method === 'POST' && parts.length === 2 && result && result.id !== undefined && String(result.id) !== target) { what = `${parts[0]} ${parts[1]}`.replace(/-/g, ' '); rec = String(result.id); }
    // A message sent to the website's news is a publication.
    if (pathname === '/api/messages/send') { action = body?.news ? 'news' : 'send'; rec = body?.title || body?.subject || ''; }
    // Corporate Kit files (a template filled, a file uploaded, a roster written) are named by their path in the vault.
    const file = typeof result?.path === 'string' ? result.path : typeof body?.path === 'string' ? body.path : '';
    if (file && parts.length === 2) { action = target.replace(/-/g, ' '); rec = file; }
    this.write(what, action, rec);
  }

  // A line for something done outside the API's changes, such as a backup or kit downloaded.
  write(what, action, rec) {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString();
    const month = local.slice(0, 7);
    const f = this.file(month);
    fs.mkdirSync(require('path').dirname(f), { recursive: true });
    if (!fs.existsSync(f)) fs.writeFileSync(f, `---\ntags:\n  - church-cms/audit\n---\n# Audit log ${month}\n\nEvery change made in DRMA™ this month. Added to automatically; do not edit.\n\n| When | Who | Area | Action | Record |\n|---|---|---|---|---|\n`);
    fs.appendFileSync(f, `| ${local.slice(0, 19).replace('T', ' ')} | ${cell(user())} | ${cell(what)} | ${cell(action)} | ${cell(rec)} |\n`);
  }

  months() {
    const dir = this.s.p('Audit Log');
    return fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^\d{4}-\d{2}\.md$/.test(f)).map(f => f.slice(0, 7)).sort().reverse() : [];
  }
  rows(month) {
    const f = this.file(month);
    if (!fs.existsSync(f)) return [];
    return fs.readFileSync(f, 'utf8').split('\n').filter(l => /^\| \d{4}-/.test(l)).map(l => {
      const [when, who, area, action, record] = l.slice(2, -2).split(' | ');
      return { when, who, area, action, record };
    }).reverse();
  }
}

module.exports = { Audit, describe };
