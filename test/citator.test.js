// Citator tests. CourtListener is replaced by a fake that answers in the shapes
// its API documentation gives, so these run without a network connection.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store } = require('../lib/store');
const { Citator, classify, classifyCitation } = require('../lib/citator');

const COLGATE = { id: 102563, case_name: 'Colgate v. Harvey', date_filed: '1935-12-16', absolute_url: '/opinion/102563/colgate-v-harvey/',
  citations: [{ volume: 296, reporter: 'U.S.', page: 404, type: 1 }], sub_opinions: ['https://www.courtlistener.com/api/rest/v4/opinions/102563/'] };

function fakeFetch(calls, { searchFails = false } = {}) {
  return async (url, opts = {}) => {
    calls.push({ url, opts });
    const reply = (status, body) => ({ status, ok: status < 400, json: async () => body });
    if (opts.headers?.Authorization !== 'Token abc123abc123abc123abc1') return reply(401, { detail: 'Invalid token.' });
    if (url.endsWith('/citation-lookup/')) {
      const text = new URLSearchParams(opts.body).get('text');
      const i = text.indexOf('296 U.S. 404');
      return reply(200, [
        { citation: '296 U.S. 404', normalized_citations: ['296 U.S. 404'], start_index: i, end_index: i + 12, status: 200, error_message: '', clusters: [COLGATE] },
        { citation: '999 F.4th 1', normalized_citations: ['999 F.4th 1'], start_index: 0, end_index: 11, status: 404, error_message: "Citation not found: '999 F.4th 1'", clusters: [] },
      ]);
    }
    if (url.includes('/opinions-cited/?cited_opinion=102563')) return reply(200, { count: 212, next: null, results: [{ citing_opinion: 'https://www.courtlistener.com/api/rest/v4/opinions/103344/', cited_opinion: 102563, depth: 3 }] });
    if (url.includes('/search/')) {
      if (searchFails) return reply(400, { detail: 'Bad query' });
      return reply(200, { count: 1, results: [{ cluster_id: 103344, caseName: 'Madden v. Kentucky', dateFiled: '1940-01-29', court: 'Supreme Court of the United States', citation: ['309 U.S. 83'],
        absolute_url: '/opinion/103344/madden-v-kentucky/', opinions: [{ id: 103344, snippet: 'Colgate v. Harvey ... is <mark>overruled</mark>.' }] }] });
    }
    if (url.endsWith('/opinions/103344/')) return reply(200, { id: 103344, cluster_id: 103344,
      html_with_citations: '<p>The case of <a href="/opinion/102563/colgate-v-harvey/">Colgate v. Harvey, 296 U.S. 404</a>, decided in 1935, is overruled. We hold the tax valid.</p>' });
    return reply(404, { detail: 'Not found' });
  };
}

function setup(opts) {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'cms-cite-'));
  const store = new Store(vault, 'Church CMS');
  const calls = [];
  const c = new Citator(store, () => 'abc123abc123abc123abc1', fakeFetch(calls, opts));
  return { vault, store, calls, c };
}

test('signal words are classified by strength', () => {
  assert.strictEqual(classify('Colgate v. Harvey is overruled.').level, 'negative');
  assert.strictEqual(classify('That case is distinguishable on its facts.').level, 'caution');
  assert.strictEqual(classify('We follow the rule of that case.').level, 'positive');
  assert.strictEqual(classify('The question presented is narrow.').level, 'neutral');
});

test('treatment is read from the citing sentence, not from words elsewhere in the passage', () => {
  const at = t => t.indexOf('Colgate');
  const cases = [
    ['We reverse the judgment of the Court of Appeals. In Colgate v. Harvey, 296 U.S. 404, the Court considered the privileges of national citizenship.', 'neutral', 'reverse about the case under review'],
    ['The tax is valid. Colgate v. Harvey, 296 U.S. 404, is overruled. The judgment is affirmed.', 'negative', 'overruled in the citing sentence'],
    ['The tax is valid. See Colgate v. Harvey, 296 U.S. 404 (1935). To that extent it is overruled.', 'negative', 'overruled in the next sentence'],
    ['See Colgate v. Harvey, 296 U.S. 404, rev\'d, 300 U.S. 1 (1936).', 'negative', 'citation history'],
    ['See Colgate v. Harvey, 296 U.S. 404 (1935), overruled on other grounds by Madden v. Kentucky, 309 U.S. 83 (1940).', 'caution', 'other grounds'],
    ['We distinguish Colgate v. Harvey, 296 U.S. 404, because the statute differs.', 'caution', 'distinguished'],
    ['The question presented is narrow. Colgate v. Harvey, 296 U.S. 404, is not in point.', 'neutral', 'question presented'],
    ['The court below was reversed in 1950. Later, in Colgate v. Harvey, 296 U.S. 404 (1935), the Court followed the rule.', 'positive', 'followed; reversed elsewhere'],
  ];
  for (const [text, want, why] of cases) assert.strictEqual(classifyCitation(text, at(text)).level, want, why);
});

test('lookup identifies citations, sends the token and the text, and reports misses', async () => {
  const { c, calls } = setup();
  const { rows, next } = await c.lookup('The privileges clause, Colgate v. Harvey, 296 U.S. 404 (1935), and 999 F.4th 1.');
  assert.strictEqual(next, null);
  assert.strictEqual(calls[0].opts.method, 'POST');
  assert.match(calls[0].opts.body, /text=/);
  assert.strictEqual(rows[0].status, 200);
  assert.strictEqual(rows[0].clusters[0].case_name, 'Colgate v. Harvey');
  assert.deepStrictEqual(rows[0].clusters[0].opinions, [102563]);
  assert.match(rows[0].context, /Colgate v\. Harvey/);
  assert.strictEqual(rows[1].status, 404);
});

test('analyze counts citing opinions and finds negative language next to the citation', async () => {
  const { c } = setup();
  const a = await c.analyze({ cluster: 102563, opinions: [102563], case_name: 'Colgate v. Harvey', citation: '296 U.S. 404' });
  assert.strictEqual(a.citingCount, 212);
  assert.strictEqual(a.signal, 'negative');
  assert.strictEqual(a.read[0].case_name, 'Madden v. Kentucky');
  assert.strictEqual(a.read[0].passages[0].word.toLowerCase(), 'overruled');
});

test('if the search step fails, analyze falls back to the citation graph', async () => {
  const { c } = setup({ searchFails: true });
  const a = await c.analyze({ cluster: 102563, opinions: [102563], case_name: 'Colgate v. Harvey' });
  assert.strictEqual(a.searchUsed, false);
  assert.strictEqual(a.read[0].opinion, 103344);
  assert.strictEqual(a.signal, 'negative');
});

test('a citator record is written, and a conclusion needs a reviewer', async () => {
  const { c, vault } = setup();
  const analysis = await c.analyze({ cluster: 102563, opinions: [102563], case_name: 'Colgate v. Harvey', citation: '296 U.S. 404' });
  assert.throws(() => c.saveRecord({ analysis, conclusion: 'not good law' }), /who reviewed/);
  const r = c.saveRecord({ analysis, conclusion: 'not good law', confirmed_by: '[REVIEWER]', proposition: 'Privileges of national citizenship', history: 'Overruled by Madden v. Kentucky, 309 U.S. 83 (1940).' });
  const text = fs.readFileSync(path.join(vault, r.path), 'utf8');
  assert.match(text, /CITATOR RECORD, Colgate v\. Harvey, 296 U\.S\. 404/);
  assert.match(text, /This is not a Shepard's or KeyCite report/);
  assert.match(text, /Confirmed by: \[REVIEWER\]/);
  assert.doesNotMatch(text, /[–—]/, 'no en or em dashes in generated text');
  assert.strictEqual(c.records().length, 1);
});

test('the citator folder can point anywhere inside the vault but not outside it', () => {
  const { c, store } = setup();
  const s = store.readSettings();
  s.citator_folder = '007. LIBRARY/71. BOOKS/7130. LAW LIBRARY/7139. SECONDARY AUTHORITIES/7139.8 CITATOR RECORDS'; store.writeSettings(s);
  assert.ok(c.folder().endsWith('7139.8 CITATOR RECORDS'));
  s.citator_folder = '../outside'; store.writeSettings(s);
  assert.throws(() => c.folder(), /inside the vault/);
});

test('long texts are sent in parts, and a rate limit returns what was found with the place to continue', async () => {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'cms-long-'));
  const store = new Store(vault, 'Church CMS');
  const sent = [];
  let n = 0;
  const fetch = async (url, opts) => {
    const text = new URLSearchParams(opts.body).get('text');
    sent.push(text.length);
    n++;
    if (n === 3) return { status: 429, ok: false, json: async () => ({ wait_until: '2026-11-28T10:00:00Z' }) };
    const i = text.indexOf('296 U.S. 404');
    return { status: 200, ok: true, json: async () => [{ citation: '296 U.S. 404', start_index: i, end_index: i + 12, status: 200, clusters: [COLGATE] }] };
  };
  const c = new Citator(store, () => 'abc123abc123abc123abc1', fetch);
  const para = 'Colgate v. Harvey, 296 U.S. 404. ' + 'x'.repeat(29000) + '\n\n';
  const text = para.repeat(6);
  const r = await c.lookup(text);
  assert.ok(sent.every(len => len <= 60000), 'each part is at most 60,000 characters');
  assert.strictEqual(r.rows.length, 2);
  assert.ok(r.next > 0 && r.next < text.length);
  assert.match(r.notes[0], /try again after 2026-11-28T10:00:00Z/);
  assert.strictEqual(text.slice(r.rows[1].start, r.rows[1].end), '296 U.S. 404', 'positions are measured in the whole text');
});

test('statutes are found, listed sections are split, letters are normalized and positive law is marked', () => {
  const { c } = setup();
  const r = c.statutes('See 8 U.S.C. §1101(a)(21) and 8 U.S.C. § 1101(a)(22); 28 U.S.C. §§754 and 959(a); 22 U.S.C.A. §286E and 22 U.S.C. §286e; 42 USC 1983; 15 U.S.C., §17; 26 U.S.C. §7701(a)(26).');
  const by = Object.fromEntries(r.map(x => [x.citation, x]));
  assert.deepStrictEqual(by['8 U.S.C. §1101'].subsections, ['(a)(21)', '(a)(22)']);
  assert.ok(by['28 U.S.C. §754'] && by['28 U.S.C. §959'], 'both sections after §§');
  assert.strictEqual(by['22 U.S.C. §286e'].count, 2, '286E and 286e are one section');
  assert.ok(by['42 U.S.C. §1983'] && by['15 U.S.C. §17']);
  assert.strictEqual(by['28 U.S.C. §754'].positive, true);
  assert.strictEqual(by['26 U.S.C. §7701'].positive, false);
  assert.strictEqual(by['26 U.S.C. §7701'].url, 'https://www.govinfo.gov/link/uscode/26/7701');
});

test('a statute record states the evidence rule and needs a reviewer for a conclusion', () => {
  const { c, vault } = setup();
  const [st] = c.statutes('26 U.S.C. §7701(a)(26)');
  assert.throws(() => c.saveStatuteRecord({ statute: st, conclusion: 'in force' }), /who read/);
  const r = c.saveStatuteRecord({ statute: st, conclusion: 'in force as amended', confirmed_by: '[REVIEWER]', stat: 'Act of Aug. 16, 1954, ch. 736, 68A Stat. 3' });
  const text = fs.readFileSync(path.join(vault, r.path), 'utf8');
  assert.match(text, /CITATOR RECORD, 26 U\.S\.C\. §7701/);
  assert.match(text, /prima facie evidence/);
  assert.match(text, /68A Stat\. 3/);
  assert.doesNotMatch(text, /[\u2013\u2014]/);
});

test('a missing or refused token gives a plain message', async () => {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'cms-tok-'));
  const store = new Store(vault, 'Church CMS');
  await assert.rejects(new Citator(store, () => '', fakeFetch([])).lookup('x 296 U.S. 404'), /Add your CourtListener API token/);
  await assert.rejects(new Citator(store, () => 'wrongtokenwrongtoken12', fakeFetch([])).lookup('x 296 U.S. 404'), /refused the token/);
});

test('case law and oral argument search send the documented parameters and read the results', async () => {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'cms-cls-'));
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    const u = new URL(url);
    const json = u.searchParams.get('type') === 'oa'
      ? { count: 1, next: null, results: [{ id: 91, caseName: 'Doe v. <mark>Roe</mark>', docketNumber: '21-100', court: 'Court of Appeals for the Ninth Circuit', dateArgued: '2022-03-01T00:00:00-08:00',
        judge: 'Smith', duration: 1834, absolute_url: '/audio/91/doe-v-roe/', local_path: 'mp3/2022/03/01/doe_v._roe.mp3', download_url: 'https://cdn.ca9.uscourts.gov/x.mp3', snippet: 'oral <mark>argument</mark>' }] }
      : { count: 40, next: 'https://www.courtlistener.com/api/rest/v4/search/?cursor=abc%3D&q=habeas&type=o', results: [{ cluster_id: 5, caseName: 'Ex parte <mark>Milligan</mark>', citation: ['71 U.S. 2'],
        court: 'Supreme Court of the United States', dateFiled: '1866-12-17', docketNumber: '', absolute_url: '/opinion/5/ex-parte-milligan/', opinions: [{ id: 6, snippet: 'writ of <mark>habeas</mark> corpus' }] }] };
    return { status: 200, ok: true, json: async () => json };
  };
  const c = new Citator(new Store(vault, 'Church CMS'), () => 'abc123abc123abc123abc1', fetchImpl);

  const o = await c.search({ q: 'habeas', court: 'SCOTUS, ca9', after: '1860-01-01', order: 'newest' });
  const q1 = new URL(calls[0]).searchParams;
  assert.strictEqual(q1.get('type'), 'o');
  assert.strictEqual(q1.get('court'), 'scotus ca9');
  assert.strictEqual(q1.get('filed_after'), '1860-01-01');
  assert.strictEqual(q1.get('order_by'), 'dateFiled desc');
  assert.strictEqual(o.cursor, 'abc=');
  assert.strictEqual(o.results[0].case_name, 'Ex parte Milligan');
  assert.strictEqual(o.results[0].citation, '71 U.S. 2');
  assert.strictEqual(o.results[0].url, 'https://www.courtlistener.com/opinion/5/ex-parte-milligan/');

  await c.search({ q: 'habeas', cursor: o.cursor });
  assert.strictEqual(new URL(calls[1]).searchParams.get('cursor'), 'abc=');

  const a = await c.search({ kind: 'oral', q: 'argument', before: '2023-01-01', order: 'oldest' });
  const q3 = new URL(calls[2]).searchParams;
  assert.strictEqual(q3.get('type'), 'oa');
  assert.strictEqual(q3.get('argued_before'), '2023-01-01');
  assert.strictEqual(q3.get('order_by'), 'dateArgued asc');
  assert.strictEqual(a.results[0].date_argued, '2022-03-01');
  assert.strictEqual(a.results[0].duration, 1834);
  assert.strictEqual(a.results[0].mp3, 'https://storage.courtlistener.com/mp3/2022/03/01/doe_v._roe.mp3');

  await assert.rejects(c.search({ q: '' }), /Type what to search for/);
  await assert.rejects(c.search({ q: 'x', after: '03/01/2022' }), /YYYY-MM-DD/);
});
