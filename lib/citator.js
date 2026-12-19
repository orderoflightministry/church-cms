// Citator: checks the case citations in a text against CourtListener (Free Law
// Project) and looks for later opinions that cite each case with negative
// language near the citation. It finds and ranks; a person reads the passages
// and decides. Every record says which sources were used and who confirmed it.
const fs = require('fs');
const path = require('path');
const { fileSafe } = require('./store');
const { BookError, today, nowLocal } = require('./books');
const { writeNote } = require('./yaml');

const fail = msg => { throw new BookError(msg); };
// COURTLISTENER_BASE lets tests point the citator at a local stand-in.
const BASE = (process.env.COURTLISTENER_BASE || 'https://www.courtlistener.com').replace(/\/$/, '');
const API = `${BASE}/api/rest/v4`;
const CHUNK = 60000;

// Words that, in the sentence citing a case, suggest how the later court treated it.
// "Reversed" and "vacated" are not here: courts use them about the decision under review,
// so they count only as citation history right after the citation (WEAK_HISTORY below).
const SIGNALS = [
  ['negative', /\b(overrul\w*|abrogat\w*|supersed\w*|disapprov\w*|repudiat\w*|no longer (?:good|valid|binding) law|wrongly decided)\b/i],
  ['caution', /\b(distinguish\w*|criticiz\w*|questioned|limit\w* (?:to its facts|its holding)|declin\w* to (?:follow|extend)|call\w* into (?:question|doubt)|not follow\w*|inapposite)\b/i],
  ['positive', /\b(follow\w*|affirm\w*|reaffirm\w*|relied (?:on|upon)|consistent with|accord)\b/i],
];
const RANK = { negative: 3, caution: 2, positive: 1, neutral: 0 };
// Negative treatment limited to another point leaves the case good law for the rest: caution, not negative.
const OTHER_GROUNDS = /\b(?:overruled|abrogated|reversed|vacated|disapproved|superseded)(?: in part)?,? on other grounds\b/i;
// Subsequent history in a citation string, e.g. "296 U.S. 404, rev'd, 300 U.S. 1" or "vacated by".
const WEAK_HISTORY = /\b(rev'?d|reversed (?:by|sub nom\.?|in part)|vacated (?:by|sub nom\.?|in part)|aff'?d in part and rev'?d)\b/i;
const ABBREV = new Set(['v', 'vs', 'co', 'ct', 'cir', 'f', 'supp', 'app', 'inc', 'corp', 'no', 'nos', 'stat', 'al', 'id', 'cf', 'ed', 'mr', 'mrs', 'dr', 'jr', 'sr', 'st',
  'ann', 'rev', 'wash', 'cal', 'ill', 'ind', 'pa', 'md', 'ala', 'okla', 'wis', 'mo', 'mich', 'fla', 'tex', 'wheat', 'wall', 'pet', 'dall', 'how', 'bl', 'comm', 'rep', 'dec', 'dig',
  'atl', 'so', 'art', 'sec', 'cl', 'amend', 'const', 'u', 'e.g', 'i.e', 'n.d', 's.d', 'e.d', 'w.d', 'm.d', 'd']);
const NEGATIVE_QUERY = '(overrul* OR abrogat* OR supersed* OR disapprov* OR "no longer good law" OR repudiat*)';

const stripHtml = html => String(html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&sect;/g, '§').replace(/\s+/g, ' ').trim();

function classify(text) {
  const g = String(text).match(OTHER_GROUNDS);
  if (g) return { level: 'caution', word: g[0] };
  for (const [level, re] of SIGNALS) { const m = String(text).match(re); if (m) return { level, word: m[0] }; }
  return { level: 'neutral', word: '' };
}

// Sentence boundaries that ignore legal abbreviations such as "v.", "U.S." and "F. Supp.".
function boundaries(text) {
  const out = [];
  const re = /[.!?]["')\]]?\s+(?=["'(]?[A-Z])/g;
  let m;
  while ((m = re.exec(text))) {
    const word = (text.slice(0, m.index).match(/(\S+)$/) || [''])[0].replace(/^[("']+/, '');
    const bare = word.toLowerCase();
    if (word.length <= 2 || ABBREV.has(bare) || /\.[A-Za-z]/.test(word)) continue;
    out.push(m.index + m[0].length);
  }
  return out;
}

// Classify the treatment of the case cited at position `at` in `text`: look at the
// citing sentence and the next one, and at citation history right after the citation.
function classifyCitation(text, at) {
  const b = boundaries(text);
  const start = [0, ...b].filter(x => x <= at).pop();
  const ends = b.filter(x => x > at + 1);
  const end = ends[0] ?? text.length, next = ends[1] ?? text.length;
  const prevStart = [0, ...b].filter(x => x < start).pop() ?? 0;
  const sentence = text.slice(start, end), following = text.slice(end, next);
  const passage = text.slice(prevStart, next).trim().slice(0, 700);
  const g = (sentence + ' ' + following).match(OTHER_GROUNDS);
  if (g) return { level: 'caution', word: g[0], passage };
  const strong = sentence.match(SIGNALS[0][1]) || following.match(SIGNALS[0][1]);
  if (strong) return { level: 'negative', word: strong[0], passage };
  const hist = text.slice(at, Math.min(text.length, at + 160)).match(WEAK_HISTORY);
  if (hist) return { level: 'negative', word: hist[0], passage };
  for (const [level, re] of SIGNALS.slice(1)) { const m = sentence.match(re); if (m) return { level, word: m[0], passage }; }
  return { level: 'neutral', word: '', passage };
}

// Titles of the United States Code enacted into positive law (1 U.S.C. §204 and the notes to it).
// Checked 28 November 2026 against the starred titles on the Office of the Law Revision Counsel's
// download page, https://uscode.house.gov/download/download.shtml (27 titles).
// Editable in Settings as positive_law_titles, so it can be corrected without a new version.
const POSITIVE_LAW_TITLES = [1, 3, 4, 5, 9, 10, 11, 13, 14, 17, 18, 23, 28, 31, 32, 35, 36, 37, 38, 39, 40, 41, 44, 46, 49, 51, 54];
// "8 U.S.C. §1101(a)(21)", "26 U.S.C. § 7701(a)(26)", "12 U.S.C.A. §95a", "28 U.S.C. §§754 and 959(a)", "42 USC 1983", "15 U.S.C., §17"
const USC_RE = /\b(\d{1,2})\s*U\.?\s?S\.?\s?C\.?(?:\s?A\.?|\s?S\.?)?,?\s*(?:§§?|[Ss]ec(?:tion)?s?\.?)?\s*(\d+[a-zA-Z]*(?:-\d+[a-zA-Z]*)?)((?:\([0-9A-Za-z]+\))*)/g;
const govinfoUrl = (title, section) => `https://www.govinfo.gov/link/uscode/${title}/${section}`;

const opinionIdFromUrl = u => { const m = String(u || '').match(/\/opinions\/(\d+)\/?$/); return m ? Number(m[1]) : null; };

class Citator {
  // getToken returns the CourtListener token; fetchImpl defaults to the global fetch (Node 18+).
  constructor(store, getToken, fetchImpl) {
    this.s = store; this.getToken = getToken; this.fetch = fetchImpl || ((...a) => globalThis.fetch(...a));
  }

  async call(url, { method = 'GET', form } = {}) {
    const token = this.getToken();
    if (!token) fail('Add your CourtListener API token in Settings (Case management) first. A free account at courtlistener.com provides one.');
    let res;
    try {
      res = await this.fetch(url, { method, headers: { Authorization: `Token ${token}`, Accept: 'application/json', ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
        body: form ? new URLSearchParams(form).toString() : undefined });
    } catch (e) { fail(`Could not reach CourtListener: ${e.message}`); }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 || res.status === 403) fail('CourtListener refused the token. Check it in Settings (Case management).');
    if (res.status === 429 && !Array.isArray(data)) {
      const wait = data.wait_until || data.wait_util || '';
      const e = new BookError(`CourtListener's rate limit was reached${wait ? `; try again after ${wait}` : ''}.`);
      e.status = 429; e.waitUntil = wait; throw e;
    }
    if (!res.ok && !Array.isArray(data)) fail(`CourtListener answered ${res.status}${data.detail ? `: ${data.detail}` : ''}.`);
    return data;
  }

  // Step 1: find and identify every case citation in a text. Long texts are sent
  // in parts of up to 60,000 characters, split at paragraph breaks. CourtListener
  // looks up 60 citations a minute; if it stops partway, the citations found so far
  // are returned with the place to continue from.
  async lookup(text, { offset = 0 } = {}) {
    const t = String(text || '');
    if (!t.trim()) fail('Paste the text to check, or choose a note.');
    const start = Math.max(0, Math.min(t.length, Number(offset) || 0));
    const rows = [], notes = [];
    let pos = start, next = null;
    while (pos < t.length) {
      let end = Math.min(t.length, pos + CHUNK);
      if (end < t.length) {
        const para = t.lastIndexOf('\n\n', end), line = t.lastIndexOf('\n', end);
        end = para > pos + CHUNK / 2 ? para : line > pos + CHUNK / 2 ? line : end;
      }
      let part;
      try { part = await this.call(`${API}/citation-lookup/`, { method: 'POST', form: { text: t.slice(pos, end) } }); }
      catch (e) { if (e.status !== 429 || !rows.length && pos === start) throw e; next = pos; notes.push(e.message); break; }
      if (!Array.isArray(part)) fail('CourtListener returned an unexpected answer.');
      const limited = part.findIndex(r => r.status === 429);
      const done = limited < 0 ? part : part.slice(0, limited);
      rows.push(...done.map(r => this.row(t, r, pos)));
      if (limited >= 0) { next = pos + (part[limited].start_index || 0); notes.push('CourtListener looks up 250 citations per request; continue for the rest.'); break; }
      pos = end;
    }
    return { rows, next, total: t.length, notes };
  }

  row(t, r, base) {
    const s0 = base + (r.start_index || 0), e0 = base + (r.end_index || 0);
    return ({
      citation: r.citation, normalized: r.normalized_citations || [], start: s0, end: e0, status: r.status, error: r.error_message || '',
      context: t.slice(Math.max(0, s0 - 120), Math.min(t.length, e0 + 60)).replace(/\s+/g, ' '),
      clusters: (r.clusters || []).map(c => ({
        id: c.id, case_name: c.case_name || c.case_name_short || c.case_name_full || '', date_filed: c.date_filed || '',
        url: c.absolute_url ? BASE + c.absolute_url : '', citations: (c.citations || []).map(x => `${x.volume} ${x.reporter} ${x.page}`),
        opinions: (c.sub_opinions || []).map(opinionIdFromUrl).filter(Boolean),
      })),
    });
  }

  // Step 2: for one identified case, count the opinions that cite it, find those
  // with negative language, and read the passages around the citation.
  async analyze({ cluster, opinions = [], case_name = '', citation = '' }, { limit } = {}) {
    const clusterId = Number(cluster);
    if (!clusterId) fail('Choose a case identified by the citation lookup.');
    const ops = (Array.isArray(opinions) ? opinions : String(opinions).split(',')).map(Number).filter(Boolean);
    if (!ops.length) fail('CourtListener did not list an opinion for this case.');
    const max = Math.max(1, Math.min(50, Number(limit || this.s.readSettings().citator_fetch_limit || 10)));
    const notes = [];

    // Total citing opinions from the citation graph (documented endpoint).
    let citingCount = 0;
    for (const op of ops) {
      const r = await this.call(`${API}/opinions-cited/?cited_opinion=${op}`);
      citingCount += Number(r.count || 0);
    }

    // Opinions that cite the case and contain negative words anywhere (search query), newest first.
    let candidates = [], searchUsed = true;
    try {
      const q = `cites:(${ops.join(' OR ')}) AND ${NEGATIVE_QUERY}`;
      const r = await this.call(`${API}/search/?type=o&highlight=on&order_by=${encodeURIComponent('dateFiled desc')}&q=${encodeURIComponent(q)}`);
      candidates = (r.results || []).map(x => ({ cluster: x.cluster_id, case_name: x.caseName || '', date_filed: String(x.dateFiled || '').slice(0, 10), court: x.court || x.court_id || '',
        citation: (x.citation || []).join(', '), url: x.absolute_url ? BASE + x.absolute_url : '', opinions: (x.opinions || []).map(o => o.id).filter(Boolean),
        snippet: stripHtml((x.opinions || []).map(o => o.snippet).join(' ')) }));
      notes.push(`Search for citing opinions with negative words returned ${r.count ?? candidates.length} result(s).`);
    } catch (e) {
      searchUsed = false;
      notes.push(`The search step was not available (${e.message}); citing opinions were taken from the citation graph instead.`);
      const seen = new Set();
      for (const op of ops) {
        const r = await this.call(`${API}/opinions-cited/?cited_opinion=${op}`);
        for (const x of r.results || []) {
          const id = opinionIdFromUrl(x.citing_opinion) || Number(x.citing_opinion);
          if (id && !seen.has(id)) { seen.add(id); candidates.push({ opinions: [id], depth: x.depth }); }
        }
      }
      candidates.sort((a, b) => (b.depth || 0) - (a.depth || 0));
    }

    // Read each candidate opinion and take the passages around links to this case.
    const read = [];
    for (const c of candidates.slice(0, max)) {
      for (const op of c.opinions.slice(0, 1)) {
        const o = await this.call(`${API}/opinions/${op}/`);
        const html = o.html_with_citations || '';
        const passages = [];
        const re = new RegExp(`href="[^"]*/opinion/${clusterId}/`, 'g');
        let m;
        while ((m = re.exec(html)) && passages.length < 5) {
          const before = stripHtml(html.slice(Math.max(0, m.index - 1500), m.index));
          const after = stripHtml(html.slice(m.index, Math.min(html.length, m.index + 1500)).replace(/^href="[^"]*"[^>]*>/, ''));
          const text = `${before} ${after}`;
          const k = classifyCitation(text, before.length + 1);
          passages.push({ text: k.passage, level: k.level, word: k.word });
        }
        if (!passages.length && !html && o.plain_text && case_name) {
          const plain = String(o.plain_text); const short = case_name.split(' v. ')[0];
          let i = plain.indexOf(short), n = 0;
          while (i >= 0 && n < 5) { const from = Math.max(0, i - 1500); const text = plain.slice(from, i + 1500).replace(/\s+/g, ' '); const k = classifyCitation(text, plain.slice(from, i).replace(/\s+/g, ' ').length); passages.push({ text: k.passage, level: k.level, word: k.word }); i = plain.indexOf(short, i + short.length); n++; }
        }
        const level = passages.reduce((best, p) => RANK[p.level] > RANK[best] ? p.level : best, 'neutral');
        read.push({ ...c, opinion: op, cluster: c.cluster || o.cluster_id || opinionIdFromUrl(o.cluster) || '', url: c.url || (o.absolute_url ? BASE + o.absolute_url : ''), level, passages });
      }
    }
    read.sort((a, b) => RANK[b.level] - RANK[a.level] || String(b.date_filed || '').localeCompare(String(a.date_filed || '')));
    if (candidates.length > max) notes.push(`${candidates.length - max} further candidate opinion(s) were not read (limit ${max}, set in Settings).`);

    return { checked: nowLocal(), cluster: clusterId, opinions: ops, case_name, citation, citingCount, searchUsed, candidates: candidates.length, read, notes,
      signal: read.some(r => r.level === 'negative') ? 'negative' : read.some(r => r.level === 'caution') ? 'caution' : 'none found' };
  }

  // Statutes: CourtListener does not look them up, so U.S. Code citations are found here,
  // linked to the official text and marked as positive or non-positive law.
  positiveTitles() {
    const v = this.s.readSettings().positive_law_titles;
    const list = (Array.isArray(v) && v.length ? v : POSITIVE_LAW_TITLES).map(Number).filter(Boolean);
    return new Set(list);
  }

  statutes(text) {
    const t = String(text || '');
    const positive = this.positiveTitles();
    const seen = new Map();
    let m;
    USC_RE.lastIndex = 0;
    const add = (title, section, sub, at, written) => {
      section = section.toLowerCase(); // Code section letters are lower case: 286e, not 286E.
      const key = `${title}|${section}`;
      if (seen.has(key)) { const r = seen.get(key); r.count++; if (sub && !r.subsections.includes(sub)) r.subsections.push(sub); return; }
      const ctx = t.slice(Math.max(0, at - 120), Math.min(t.length, at + written.length + 60)).replace(/\s+/g, ' ');
      seen.set(key, { citation: `${title} U.S.C. §${section}`, as_written: written.trim(), title, section, subsections: sub ? [sub] : [], count: 1, start: at, context: ctx,
        positive: positive.has(title), url: govinfoUrl(title, section) });
    };
    while ((m = USC_RE.exec(t))) {
      const title = Number(m[1]);
      if (title < 1 || title > 54) continue;
      add(title, m[2], m[3] || '', m.index, m[0]);
      // "§§754 and 959(a)" or "§§ 1, 2, and 3": every section in the list belongs to the same title.
      if (/§§|sections/i.test(m[0])) {
        let rest = t.slice(USC_RE.lastIndex), n;
        let pos = USC_RE.lastIndex;
        while ((n = rest.match(/^(?:,\s*and|,|\s+and|\s*&)\s+(\d+[a-zA-Z]*(?:-\d+[a-zA-Z]*)?)((?:\([0-9A-Za-z]+\))*)/))) {
          add(title, n[1], n[2] || '', pos, n[0]);
          pos += n[0].length; rest = rest.slice(n[0].length);
        }
      }
    }
    return [...seen.values()].sort((a, b) => a.title - b.title || a.section.localeCompare(b.section, undefined, { numeric: true }));
  }

  saveStatuteRecord(input) {
    const st = input.statute || {};
    const title = Number(st.title), section = String(st.section || '').trim();
    if (!title || !section) fail('Choose a statute found in the text.');
    const conclusion = ['in force', 'in force as amended', 'repealed, transferred or renumbered', 'pending review'].includes(input.conclusion) ? input.conclusion : 'pending review';
    const reviewer = String(input.confirmed_by || '').trim();
    if (conclusion !== 'pending review' && !reviewer) fail('Enter who read the current text and confirmed the conclusion.');
    const positive = this.positiveTitles().has(title);
    const citation = `${title} U.S.C. §${section}`;
    const name = `CITATOR RECORD, ${citation}`;
    const date = today();
    const body = `# ${name}

## Authority

${citation}${(st.subsections || []).length ? ` (cited as ${st.subsections.map(x => citation + x).join(', ')})` : ''}
` +
      `Official text: ${govinfoUrl(title, section)}
${input.proposition ? `
Cited for: ${input.proposition}
` : ''}${input.cited_in ? `Cited in: ${input.cited_in}
` : ''}` +
      `
## Evidence of the law

Title ${title} ${positive ? 'is a positive law title. Its text is legal evidence of the law (1 U.S.C. §204(a)).' : 'is not a positive law title. Its text is prima facie evidence of the law (1 U.S.C. §204(a)); where it differs from the Statutes at Large, the Statutes at Large prevail. Confirm the wording against the enacting Act.'}
` +
      `
## Check

Date checked: ${date}
Source: United States Code, Office of the Law Revision Counsel, through GovInfo's link service, found by DRMA. This is not a Shepard's or KeyCite report.
` +
      `
## Currency and history

${String(input.history || '').trim() || 'To be completed by the reviewer: whether the section is current, its amendments, and any repeal, transfer or renumbering shown in the notes.'}
` +
      `${!positive ? `
## Statutes at Large

${String(input.stat || '').trim() || 'Enacting Act and Statutes at Large citation to be recorded by the reviewer.'}
` : ''}` +
      `
## Conclusion

${conclusion}${input.reason ? `

${String(input.reason).trim()}` : ''}

Confirmed by: ${reviewer || '______________________'}
Date: ${reviewer ? date : '__________'}
`;
    const data = { title: name, authority: citation, citation, usc_title: title, usc_section: section, positive_law: positive, checked: date, signal: positive ? 'positive law title' : 'non-positive law title',
      conclusion, confirmed_by: reviewer, proposition: String(input.proposition || ''), tags: ['church-cms/citator'] };
    const dir = this.folder();
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${fileSafe(name)}.md`);
    fs.writeFileSync(file, writeNote(data, body));
    return { path: this.s.vaultRel(file) };
  }

  // Case law and oral argument search (CourtListener search API, type o and oa).
  // Dates are YYYY-MM-DD; court is one or more CourtListener court ids separated by spaces.
  async search({ kind = 'opinions', q = '', court = '', after = '', before = '', order = '', cursor = '' } = {}) {
    const oa = kind === 'oral';
    const query = String(q || '').trim();
    if (!query && !cursor) fail('Type what to search for.');
    const date = v => { const s = String(v || '').trim(); if (s && !/^\d{4}-\d{2}-\d{2}$/.test(s)) fail('Dates must be YYYY-MM-DD.'); return s; };
    const field = oa ? 'dateArgued' : 'dateFiled';
    const orders = { relevance: 'score desc', newest: `${field} desc`, oldest: `${field} asc` };
    const params = new URLSearchParams({ type: oa ? 'oa' : 'o', q: query, highlight: 'on', order_by: orders[order] || orders.relevance });
    if (String(court).trim()) params.set('court', String(court).trim().toLowerCase().split(/[\s,]+/).filter(Boolean).join(' '));
    const a = date(after), b = date(before);
    if (a) params.set(oa ? 'argued_after' : 'filed_after', a);
    if (b) params.set(oa ? 'argued_before' : 'filed_before', b);
    if (cursor) params.set('cursor', String(cursor));
    const r = await this.call(`${API}/search/?${params}`);
    const nextCursor = r.next ? (new URL(r.next, BASE).searchParams.get('cursor') || '') : '';
    const results = (r.results || []).map(x => oa ? {
      id: x.id, case_name: stripHtml(x.caseName), docket_number: stripHtml(x.docketNumber), court: x.court || x.court_id || '', date_argued: String(x.dateArgued || '').slice(0, 10),
      judge: stripHtml(x.judge), duration: Number(x.duration) || 0, url: x.absolute_url ? BASE + x.absolute_url : '',
      mp3: x.local_path ? `https://storage.courtlistener.com/${String(x.local_path).replace(/^\//, '')}` : '', source_url: x.download_url || '', snippet: stripHtml(x.snippet),
    } : {
      cluster: x.cluster_id, case_name: stripHtml(x.caseName), citation: (x.citation || []).join(', '), court: x.court || x.court_id || '', date_filed: String(x.dateFiled || '').slice(0, 10),
      docket_number: stripHtml(x.docketNumber), judge: stripHtml(x.judge), status: x.status || '', url: x.absolute_url ? BASE + x.absolute_url : '',
      snippet: stripHtml((x.opinions || []).map(o => o.snippet).filter(Boolean).join(' … ')),
    });
    return { kind: oa ? 'oral' : 'opinions', count: r.count ?? results.length, results, cursor: nextCursor };
  }

  // Where citator records are written: a folder relative to the vault root.
  folder() {
    const rel = String(this.s.readSettings().citator_folder || '').trim() || `${this.s.appFolder}/Citator`;
    const full = path.resolve(this.s.vault, rel);
    if (full !== this.s.vault && !full.startsWith(this.s.vault + path.sep)) fail('The citator folder must be inside the vault.');
    return full;
  }

  records() {
    const dir = this.folder();
    return this.s.walk(dir, f => f.endsWith('.md')).map(f => { try { return this.s.readFile(f); } catch { return null; } })
      .filter(r => r && (r.tags || []).includes('church-cms/citator'))
      .map(r => ({ title: r.title, authority: r.authority, citation: r.citation, checked: r.checked, signal: r.signal, conclusion: r.conclusion, confirmed_by: r.confirmed_by,
        path: this.s.vaultRel(r._file) })).sort((a, b) => String(b.checked).localeCompare(String(a.checked)));
  }

  // Step 3: write the citator record as a note. The person reviewing supplies the conclusion.
  saveRecord(input) {
    const a = input.analysis || {};
    if (!a.cluster) fail('Run the check on a case before saving its record.');
    const conclusion = ['good law', 'good law with caution', 'not good law', 'pending review'].includes(input.conclusion) ? input.conclusion : 'pending review';
    const reviewer = String(input.confirmed_by || '').trim();
    if (conclusion !== 'pending review' && !reviewer) fail('Enter who reviewed the passages and confirmed the conclusion.');
    const authority = String(a.case_name || input.authority || '').trim() || `CourtListener cluster ${a.cluster}`;
    const title = `CITATOR RECORD, ${authority}${a.citation ? `, ${a.citation}` : ''}`;
    const date = today();
    const level = { negative: 'Negative language near the citation', caution: 'Cautionary language near the citation', positive: 'Positive language near the citation', neutral: 'No signal words near the citation' };
    const rows = (a.read || []).map(r => `| ${r.date_filed || ''} | ${r.url ? `[${(r.case_name || `Opinion ${r.opinion}`).replace(/[|\]]/g, '-')}](${r.url})` : (r.case_name || `Opinion ${r.opinion}`)} | ${r.court || ''} | ${level[r.level] || r.level} |`).join('\n');
    const passages = (a.read || []).filter(r => r.passages?.length && r.level !== 'neutral').map(r =>
      `### ${r.case_name || `Opinion ${r.opinion}`}${r.date_filed ? ` (${r.date_filed})` : ''}\n\n${r.passages.filter(p => p.level !== 'neutral').map(p => `> ${p.text.replace(/\n/g, ' ')}\n\nSignal word: ${p.word}`).join('\n\n')}`).join('\n\n');
    const body = `# ${title}\n\n` +
      `## Authority\n\n${authority}${a.citation ? `, ${a.citation}` : ''}\nCourtListener: ${BASE}/opinion/${a.cluster}/\n${input.proposition ? `\nCited for: ${input.proposition}\n` : ''}${input.cited_in ? `Cited in: ${input.cited_in}\n` : ''}` +
      `\n## Check\n\nDate checked: ${String(a.checked || date).slice(0, 10)}\nCitator used: CourtListener (Free Law Project) citation lookup, citation graph${a.searchUsed ? ' and case law search' : ''}, read by DRMA. This is not a Shepard's or KeyCite report.\nOpinions citing this case in the citation graph: ${a.citingCount ?? ''}\nCandidate opinions with negative words: ${a.candidates ?? ''}; opinions read: ${(a.read || []).length}\n${(a.notes || []).map(n => `Note: ${n}`).join('\n')}\n` +
      `\n## Subsequent history\n\n${String(input.history || '').trim() || 'To be completed by the reviewer from the official reports.'}\n` +
      `\n## Treatment by later opinions\n\n| Date | Opinion | Court | Signal |\n|---|---|---|---|\n${rows}\n\n${passages}\n` +
      `\n## Conclusion\n\n${conclusion}${input.reason ? `\n\n${String(input.reason).trim()}` : ''}\n\nConfirmed by: ${reviewer || '______________________'}\nDate: ${reviewer ? date : '__________'}\n`;
    const data = { title, authority, citation: a.citation || '', courtlistener_cluster: a.cluster, checked: String(a.checked || date).slice(0, 10), signal: a.signal || '',
      conclusion, confirmed_by: reviewer, proposition: String(input.proposition || ''), tags: ['church-cms/citator'] };
    const dir = this.folder();
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${fileSafe(title)}.md`);
    fs.writeFileSync(file, writeNote(data, body));
    return { path: this.s.vaultRel(file) };
  }

  // Read a note from anywhere in the vault so its citations can be checked.
  readVaultNote(rel) {
    const full = path.resolve(this.s.vault, String(rel || ''));
    if (!full.startsWith(this.s.vault + path.sep)) fail('That note is outside the vault.');
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) fail('Note not found. Give the path from the vault folder, e.g. 007. LIBRARY/My note.md');
    return fs.readFileSync(full, 'utf8');
  }
}

module.exports = { Citator, classify, classifyCitation, boundaries, stripHtml, SIGNALS, POSITIVE_LAW_TITLES };
