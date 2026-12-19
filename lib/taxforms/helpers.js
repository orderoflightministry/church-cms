// Building blocks for the IRS form line definitions (see lib/taxforms.js for the line kinds).
const L = (line, label, kind = 'a', extra = {}) => ({ line, label, kind, ...(typeof extra === 'string' ? { f: extra } : extra) });
const T = (line, label, f, extra = {}) => L(line, label, 't', { f, ...extra });
const X = (line, label, options, extra = {}) => L(line, label, 'x', { ...(options ? { options } : {}), ...extra });
const R = (line, label = 'Reserved for future use') => L(line, label, 'r');
const sum = (p, ids) => ids.map(i => `{${p}${i}}`).join('+');
const YN = ['Yes', 'No'];
module.exports = { L, T, X, R, sum, YN };
