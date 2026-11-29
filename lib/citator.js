// Citator: checks the case citations in a text against CourtListener (Free Law
// Project) and looks for later opinions that cite each case with negative
// language near the citation. It finds and ranks; a person reads the passages
// and decides. Every record says which sources were used and who confirmed it.
const fs = require('fs');
const path = require('path');
const { fileSafe } = require('./store');
const { BookError, today } = require('./books');
const { writeNote } = require('./yaml');

const fail = msg => { throw new BookError(msg); };
// COURTLISTENER_BASE lets tests point the citator at a local stand-in.
const BASE = (process.env.COURTLISTENER_BASE || 'https://www.courtlistener.com').replace(/\/$/, '');
const API = `${BASE}/api/rest/v4`;
const CHUNK = 60000;

// Words that, near a citation, suggest how the later court treated the case.
const SIGNALS = [
  ['negative', /\b(overrul\w*|abrogat\w*|supersed\w*|disapprov\w*|repudiat\w*|no longer (?:good|valid|binding) law|wrongly decided|vacat\w*|revers\w*)\b/i],
  ['caution', /\b(distinguish\w*|criticiz\w*|questioned|limit\w* (?:to its facts|its holding)|declin\w* to (?:follow|extend)|call\w* into (?:question|doubt)|not follow\w*|inapposite)\b/i],
  ['positive', /\b(follow\w*|affirm\w*|reaffirm\w*|relied (?:on|upon)|consistent with|accord)\b/i],
];
const RANK = { negative: 3, caution: 2, positive: 1, neutral: 0 };
const NEGATIVE_QUERY = '(overrul* OR abrogat* OR supersed* OR disapprov* OR "no longer good law" OR repudiat*)';

const stripHtml = html => String(html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&sect;/g, '§').replace(/\s+/g, ' ').trim();

function classify(text) {
  for (const [level, re] of SIGNALS) { const m = String(text).match(re); if (m) return { level, word: m[0] }; }
  return { level: 'neutral', word: '' };
}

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
          const text = stripHtml(html.slice(Math.max(0, m.index - 900), Math.min(html.length, m.index + 900)));
          const k = classify(text);
          passages.push({ text: text.slice(0, 700), level: k.level, word: k.word });
        }
        if (!passages.length && !html && o.plain_text && case_name) {
          const plain = String(o.plain_text); const short = case_name.split(' v. ')[0];
          let i = plain.indexOf(short), n = 0;
          while (i >= 0 && n < 5) { const text = plain.slice(Math.max(0, i - 500), i + 500).replace(/\s+/g, ' '); const k = classify(text); passages.push({ text, level: k.level, word: k.word }); i = plain.indexOf(short, i + short.length); n++; }
        }
        const level = passages.reduce((best, p) => RANK[p.level] > RANK[best] ? p.level : best, 'neutral');
        read.push({ ...c, opinion: op, cluster: c.cluster || o.cluster_id || opinionIdFromUrl(o.cluster) || '', url: c.url || (o.absolute_url ? BASE + o.absolute_url : ''), level, passages });
      }
    }
    read.sort((a, b) => RANK[b.level] - RANK[a.level] || String(b.date_filed || '').localeCompare(String(a.date_filed || '')));
    if (candidates.length > max) notes.push(`${candidates.length - max} further candidate opinion(s) were not read (limit ${max}, set in Settings).`);

    return { checked: new Date().toISOString(), cluster: clusterId, opinions: ops, case_name, citation, citingCount, searchUsed, candidates: candidates.length, read, notes,
      signal: read.some(r => r.level === 'negative') ? 'negative' : read.some(r => r.level === 'caution') ? 'caution' : 'none found' };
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
      `\n## Check\n\nDate checked: ${String(a.checked || date).slice(0, 10)}\nCitator used: CourtListener (Free Law Project) citation lookup, citation graph${a.searchUsed ? ' and case law search' : ''}, read by Church CMS. This is not a Shepard's or KeyCite report.\nOpinions citing this case in the citation graph: ${a.citingCount ?? ''}\nCandidate opinions with negative words: ${a.candidates ?? ''}; opinions read: ${(a.read || []).length}\n${(a.notes || []).map(n => `Note: ${n}`).join('\n')}\n` +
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

module.exports = { Citator, classify, stripHtml, SIGNALS };
