// Acceptance test for the council's search: every agent is loaded with its biography and the ICC knowledge base,
// then asked every question in the ICC memory test bank (fixtures/ICC_Memory_Test_Bank.md). For each question we check
// whether the answer key's facts appear in the context the agent would receive. No model is used.
// The bar is the level the improved search reached in OrdoDesk (Python): 77% of questions with every reachable fact retrieved.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Council } = require('../lib/council');

const P = path.join(__dirname, '..', 'public', 'personnel');
const KB = path.join(P, 'knowledge-base');
const read = f => fs.readFileSync(f, 'utf8');

function loadBank() {
  const bank = read(path.join(__dirname, 'fixtures', 'ICC_Memory_Test_Bank.md')).replace(/\r\n/g, '\n');
  const qs = new Map();
  for (const m of bank.matchAll(/^\*\*([A-G][\d.]+)\*\* (.*?)\n> \[!answer\]- Answer\n((?:> .*\n?)+)/gm)) qs.set(m[1], [m[2], m[3].replace(/^> /gm, '')]);
  const fsec = bank.slice(bank.indexOf('## Part F'), bank.indexOf('## Part G'));
  const fq = new Map();
  for (const b of fsec.split(/\n(?=### )/).slice(1)) {
    const name = b.split('\n')[0].slice(4).split(' —')[0];
    fq.set(name, [...b.matchAll(/^(\d)\. (.*?) > (.*)$/gm)].map(([, n, q, a]) => [`F${n}`, [q, a]]));
  }
  return { qs, fq };
}
const STOP = new Set(['reject', 'the', 'and', 'for', 'with', 'that', 'this', 'are', 'not', 'from', 'its', 'one', 'all', 'any', 'per', 'see', 'only', 'two', 'has', 'was', 'who', 'may', 'can', 'each', 'own']);
function facts(key) {
  const f = new Set();
  for (const x of key.match(/\$\d[\d,]*/g) || []) f.add(x);
  for (const x of key.match(/\b\d+(?:\.\d+)?%?/g) || []) if (x.length >= 2) f.add(x);
  for (const x of key.match(/\b[A-Z][A-Z0-9]{0,6}(?:[-/][A-Z0-9]+)+\b/g) || []) f.add(x);
  for (const [, b] of key.matchAll(/\*\*(.+?)\*\*/g)) for (const w of b.match(/[A-Za-z][A-Za-z'’-]{3,}/g) || []) if (!STOP.has(w.toLowerCase())) f.add(w.toLowerCase());
  return f;
}
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function present(fact, text) {
  if (fact.startsWith('$')) return text.includes(fact);
  if (/^\d+(?:\.\d+)?%?$/.test(fact)) return new RegExp('(?<![\\d.,])' + escape(fact) + '(?![\\d])').test(text);
  return text.toLowerCase().includes(fact.toLowerCase());
}

test('council search: at least 77% of test-bank questions get every reachable answer fact', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-ret-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const c = new Council(path.join(dir, 'ICC'), path.join(P, 'registry'), { running: () => false });
  const { qs, fq } = loadBank();
  const docs = [['ICC Knowledge Base Index', path.join(KB, '00_ICC_Knowledge_Base_Index.md')], ['ICC Simulation Fact Sheet', path.join(KB, 'ICC_Simulation_Fact_Sheet.md')],
    ['Constitution of TEMPLI ORDO LUX (Draft 2026-10-07)', path.join(KB, 'Constitution_TEMPLI_ORDO_LUX_Draft_2026-10-07.txt')], ['ICC Zodiac Register', path.join(P, 'biographies', '00_ICC_Zodiac_Register.md')],
    ...fs.readdirSync(path.join(KB, 'Minutes')).filter(f => /^M.*\.md$/.test(f)).sort().map(f => [path.basename(f, '.md').replace(/_/g, ' '), path.join(KB, 'Minutes', f)])];
  const E = 'retrieval-test';
  let questions = 0, full = 0, reachableFacts = 0, gotFacts = 0;
  for (const ag of Object.values(c.people)) {
    const a = ag.agent_id;
    const mem = [[`Biography — ${ag.name}`, read(path.join(P, 'biographies', `${a}.md`))]];
    for (const [title, file] of docs) {
      const body = read(file);
      // Minutes go in as one memory per statement, the recommended setting.
      if (title.startsWith('M') && title.includes('Minutes')) {
        const parts = body.split(/\n(?=### M\d-R\d-\d\d )/);
        mem.push([title + ' — summary and decisions', parts[0]]);
        for (const part of parts.slice(1)) mem.push([title + ' — ' + part.split('\n', 1)[0].replace(/^#+ */, '').trim(), part]);
      } else mem.push([title, body]);
    }
    for (const [title, body] of mem) {
      if (title === 'ICC Simulation Fact Sheet') c.studio.saveMemory(E, a, { title, body, reason: 'retrieval test', pinned: true });
      else c.memory(E, a, title, 'Owner input', body);
    }
    const all = mem.map(([, b]) => b).join('\n');
    for (const [, [q, key]] of [...qs, ...(fq.get(ag.name) || [])]) {
      const context = c.context(E, a, q).ctx.slice(0, 10000);
      const reachable = [...facts(key)].filter(x => present(x, all));
      if (!reachable.length) continue;
      const got = reachable.filter(x => present(x, context));
      questions++; reachableFacts += reachable.length; gotFacts += got.length;
      if (got.length === reachable.length) full++;
    }
  }
  const pctQ = Math.round(1000 * full / questions) / 10, pctF = Math.round(1000 * gotFacts / reachableFacts) / 10;
  t.diagnostic(`${questions} questions across 13 agents: ${pctQ}% with every fact retrieved; ${pctF}% of facts retrieved (OrdoDesk Python: 77.3% and 86.5%).`);
  assert.ok(questions > 1500, `only ${questions} questions were scored`);
  assert.ok(pctQ >= 77, `${pctQ}% of questions got every fact (need 77%)`);
});
