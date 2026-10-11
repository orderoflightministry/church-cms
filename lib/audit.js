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
  const what = parts[0].replace(/-/g, ' ');
  const action = parts.length > 2 ? parts[parts.length - 1].replace(/-/g, ' ') : VERB[method] || method.toLowerCase();
  return { what, action, target: parts.length > 1 ? decodeURIComponent(parts[1]) : '' };
}

class Audit {
  constructor(store) { this.s = store; }
  file(month) { return this.s.p('Audit Log', `${month}.md`); }

  record(method, pathname, body, result) {
    if (method === 'GET') return;
    const { what, action, target } = describe(method, pathname);
    const rec = target || body?.originalId || result?.id || body?.id || body?.name || '';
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
