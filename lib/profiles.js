// Documents on officer and entity pages: employment contracts, appointments, oaths of office, articles, bylaws and the like.
// Each document is a line on the officer's or entity's record. An uploaded file goes into that organization's corporate kit
// (its officers or governance folder for an officer; its formation or governance folder for an entity), so it also appears in the kit.
const crypto = require('crypto');
const { BookError, today } = require('./books');

const fail = m => { throw new BookError(m); };
const STATUSES = ['Draft', 'Pending', 'Signed', 'Recorded', 'Superseded'];
const OFFICER_KINDS = ['Employment contract', 'Letter of appointment', 'Oath of office', 'Resolution of election', 'Conflict of interest acknowledgment', 'Confidentiality agreement', 'Other'];
const ENTITY_KINDS = ['Articles of incorporation', 'Bylaws', 'Operating agreement', 'Charter', 'EIN letter', 'Certificate of good standing', 'Annual report', 'Resolution', 'Minutes', 'Other'];
const str = (v, max) => { const s = String(v ?? '').trim(); if (s.length > max) fail('A field is too long.'); return s; };

class Profiles {
  constructor(store, books, org, kit) { this.s = store; this.b = books; this.org = org; this.kit = kit; }

  // The kit folder for an organization's documents: a matching folder under its kit root, or a new one named for the purpose.
  folderFor(entity, purpose) {
    const roots = this.kit.roots(), folders = this.kit.folders();
    let root = '';
    if (this.s.layout) root = roots.find(r => r.id === (entity || 'main'))?.label || '';
    else if (entity && entity !== 'main') { const e = this.b.entity(entity); root = e ? `Sub-Corporations/${e.name}` : ''; }
    const under = folders.filter(f => (root ? f.startsWith(root + '/') : !f.includes('/') || true) && (!root ? !/^Sub-Corporations(\/|$)/.test(f) : true));
    // The most specific match wins: an officers folder before a general governance folder.
    const prefs = purpose === 'officer' ? [/officers and (board|directors)/i, /officers/i, /minutes and governance/i, /governance$/i] : [/formation and charter|articles|charter/i, /bylaws|operating agreement/i, /governance$/i];
    const rel = f => f.split('/').slice(root ? 1 : 0).join('/') || f;
    let hit; for (const re of prefs) { hit = under.filter(f => re.test(rel(f))).sort((a, b) => a.split('/').length - b.split('/').length)[0]; if (hit) break; }
    if (hit) return hit;
    const name = purpose === 'officer' ? 'Officers and Directors' : 'Governing Documents';
    this.kit.addFolder(name, root);
    return root ? `${root}/${name}` : name;
  }

  owner(kind, id) {
    if (kind === 'officer') { const o = this.s.get('Officers', id); if (!o) fail('Officer not found.'); return o; }
    if (kind === 'entity') { const e = this.b.entity(id); if (!e) fail('Entity not found.'); return e; }
    fail('Choose an officer or entity.');
  }
  write(kind, rec, documents) {
    if (kind === 'officer') return this.org.saveOfficer({ ...rec, documents }, rec.id);
    return this.b.saveEntity({ ...rec, documents }, rec.id);
  }

  saveDocument(input) {
    const kind = input.kind, rec = this.owner(kind, input.owner);
    const list = [...(rec.documents || [])], existing = input.id ? list.find(d => d.id === input.id) : null;
    if (input.id && !existing) fail('Document not found.');
    const kinds = kind === 'officer' ? OFFICER_KINDS : ENTITY_KINDS;
    const d = { id: existing?.id || crypto.randomBytes(5).toString('hex'), title: str(input.title, 180) || fail('Name the document.'),
      type: kinds.includes(input.type) ? input.type : 'Other', reference: str(input.reference, 60), status: STATUSES.includes(input.status) ? input.status : 'Draft',
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(input.date || '')) ? input.date : '', note: str(input.note, 500), path: existing?.path || '' };
    if (input.data) {
      if (!input.filename) fail('The file has no name.');
      const folder = this.folderFor(kind === 'officer' ? rec.entity || 'main' : rec.id, kind);
      d.path = this.kit.upload(folder, input.filename, Buffer.from(input.data, 'base64'), { title: d.title, category: d.type, date: d.date || today(), description: d.note });
    }
    this.write(kind, rec, existing ? list.map(x => (x.id === d.id ? d : x)) : [...list, d]);
    return d;
  }
  // Takes the line off the page. A file already in the kit stays there.
  removeDocument({ kind, owner, id }) {
    const rec = this.owner(kind, owner);
    if (!(rec.documents || []).some(d => d.id === id)) fail('Document not found.');
    this.write(kind, rec, rec.documents.filter(d => d.id !== id));
    return { ok: true };
  }
}

function registerProfileRoutes(route, profiles) {
  route('GET', '/api/profiles/choices', () => ({ statuses: STATUSES, officer: OFFICER_KINDS, entity: ENTITY_KINDS }));
  route('POST', '/api/profiles/document', b => profiles.saveDocument(b));
  route('POST', '/api/profiles/document/delete', b => profiles.removeDocument(b));
}

module.exports = { Profiles, registerProfileRoutes, STATUSES, OFFICER_KINDS, ENTITY_KINDS };
