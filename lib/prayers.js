// Prayer requests sent from the members app on the church website come into the Care Log.
// Each request is matched to a person in People by email or phone; anyone new is added as a visitor.
// Once a request is in the Care Log, the website deletes it, so it is kept only in the congregation's own records.
const wordpress = require('./wordpress');

const digits = s => String(s || '').replace(/\D/g, '').slice(-10);

async function pullPrayers(config, books, care) {
  const cfg = config();
  if (!cfg.wp_url || !cfg.wp_drma_key) return [];
  const list = await wordpress.appPrayers(cfg);
  const added = [];
  for (const p of list) {
    const email = String(p.email || '').trim().toLowerCase(), phone = digits(p.phone);
    let c = books.contacts().find(x => (email && String(x.email || '').toLowerCase() === email) || (phone.length >= 7 && [x.mobile, x.phone].some(n => digits(n) === phone)));
    if (!c) {
      const name = String(p.name || '').trim() || 'Prayer request';
      let unique = name, i = 2;
      while (books.contacts().some(x => x.name.toLowerCase() === unique.toLowerCase())) unique = `${name} (${i++})`;
      books.saveContact({ name: unique, kind: 'visitor', email: p.email || '', mobile: p.phone || '', notes: 'Added from a prayer request in the members app.' });
      c = books.contacts().find(x => x.name === unique);
    }
    const text = String(p.request || '').trim();
    const summary = text.length > 110 ? text.slice(0, 107).replace(/\s+\S*$/, '') + '…' : text;
    const e = care.save({ contact: c.id, date: /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : new Date().toISOString().slice(0, 10), kind: 'prayer request', by: 'Members app',
      summary: summary.replace(/\n/g, ' '), details: text, private: !!p.private });
    // Saved in the Care Log, so the website deletes its copy (the request, name and contact details) for good.
    await wordpress.appPrayerReceived(cfg, p.id);
    added.push(e.id);
  }
  return added;
}

module.exports = { pullPrayers };
