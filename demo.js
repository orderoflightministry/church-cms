// npm run demo: opens DRMA™ on the demonstration vault (fictional records only), building it the first time.
// It uses its own settings file (config.demo.json) and port 4581, so your live vault and settings are untouched.
const path = require('path');
process.env.DRMA_DEMO = '1';
const vault = process.env.VAULT || path.join(__dirname, 'DRMA Demonstration Vault');
process.env.VAULT = vault;
const { build, seedYear, seedExtras, seedSamples } = require('./lib/demo');
const r = build(vault);
if (r.built) console.log(`Demonstration vault created at ${vault}`);
// A year of sample activity, added once (to a new demo or an existing one; nothing is deleted).
(async () => {
  const { Books } = require('./lib/books'), { Org } = require('./lib/org');
  const books = new Books(r.store);
  const errors = await seedYear(r.store, books, new Org(r.store, books));
  errors.push(...await seedExtras(r.store));
  errors.push(...await seedSamples(r.store));
  for (const e of errors) console.error('Demonstration sample not added:', e);
  require('./server').start();
})();
