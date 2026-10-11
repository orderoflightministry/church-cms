// Minimal YAML frontmatter reader/writer for the subset this app writes:
// scalars, lists of scalars, and lists of flat objects. Kept dependency-free
// so the app runs with a plain Node install.

const RESERVED = /^(true|false|null|yes|no|on|off|~)$/i;

function emitScalar(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  const s = String(v);
  if (s === '') return '""';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^[A-Za-z][A-Za-z0-9 _\-\/.()&']*$/.test(s) && !RESERVED.test(s) && !/\s$/.test(s)) return s;
  return JSON.stringify(s);
}

function emit(obj) {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      if (!v.length) { out.push(`${k}: []`); continue; }
      out.push(`${k}:`);
      for (const item of v) {
        if (item && typeof item === 'object') {
          const entries = Object.entries(item).filter(([, x]) => x !== undefined);
          entries.forEach(([ik, iv], i) => out.push(`${i === 0 ? '  - ' : '    '}${ik}: ${emitScalar(iv)}`));
          if (!entries.length) out.push('  - {}');
        } else out.push(`  - ${emitScalar(item)}`);
      }
    } else out.push(`${k}: ${emitScalar(v)}`);
  }
  return out.join('\n');
}

function parseScalar(raw) {
  const s = raw.trim();
  if (s === '' || s === '~' || s === 'null') return null;
  if (s.startsWith('"')) { try { return JSON.parse(s); } catch { return s.slice(1, -1); } }
  if (s.startsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === '[]') return [];
  if (s === '{}') return {};
  if (s.startsWith('[') && s.endsWith(']')) return s.slice(1, -1).split(',').map(x => parseScalar(x)).filter(x => x !== null);
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s.replace(/\s+#.*$/, '');
}

function splitKV(line) {
  const m = line.match(/^([^:]+?):(\s+(.*)|\s*)$/);
  return m ? [m[1].trim(), m[3] ?? ''] : null;
}

function parse(text) {
  const obj = {};
  const lines = text.split(/\r?\n/);
  let key = null, list = null, item = null;
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const indent = line.match(/^\s*/)[0].length;
    const t = line.trim();
    if (indent === 0 && !t.startsWith('- ')) {
      const kv = splitKV(t);
      if (!kv) continue;
      key = kv[0]; item = null;
      if (kv[1].trim() === '') { list = []; obj[key] = list; } else { obj[key] = parseScalar(kv[1]); list = null; }
      continue;
    }
    if (!key) continue;
    if (!list) { list = []; obj[key] = list; }
    if (t.startsWith('- ') || t === '-') {
      const rest = t.slice(2);
      const kv = splitKV(rest);
      if (kv && !rest.startsWith('"') && !rest.startsWith("'") && !rest.startsWith('[[')) {
        item = { [kv[0]]: parseScalar(kv[1]) }; list.push(item);
      } else { item = null; list.push(parseScalar(rest)); }
    } else if (item) {
      const kv = splitKV(t);
      if (kv) item[kv[0]] = parseScalar(kv[1]);
    }
  }
  for (const k of Object.keys(obj)) if (Array.isArray(obj[k]) && obj[k].length === 0 && lines.some(l => l.startsWith(k + ':') && l.trim() === k + ':')) obj[k] = null;
  return obj;
}

function readNote(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: text };
  return { data: parse(m[1]), body: m[2] };
}

function writeNote(data, body = '') {
  return `---\n${emit(data)}\n---\n${body}`;
}

module.exports = { emit, parse, readNote, writeNote };
