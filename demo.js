// npm run demo: opens DRMA™ on the demonstration vault (fictional records only), building it the first time.
// It uses its own settings file (config.demo.json) and port 4581, so your live vault and settings are untouched.
const path = require('path');
process.env.DRMA_DEMO = '1';
const vault = process.env.VAULT || path.join(__dirname, 'DRMA Demonstration Vault');
process.env.VAULT = vault;
const { build } = require('./lib/demo');
const r = build(vault);
if (r.built) console.log(`Demonstration vault created at ${vault}`);
require('./server').start();
