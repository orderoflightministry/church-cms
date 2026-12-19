// Receipts: a photo or PDF of a receipt kept next to the books, linked to the journal entry or bill it supports.
// Each receipt is a note that embeds the file, so it can be seen in Obsidian, plus the file itself beside it.
const fs = require('fs');
const path = require('path');
const { fileSafe } = require('./store');
const { BookError, money, cents } = require('./books');

const FOLDER = 'Receipts';
const TYPES = /^\.(png|jpe?g|gif|webp|heic|pdf)$/;
const fail = msg => { throw new BookError(msg); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

class Receipts {
  constructor(store, books) { this.s = store; this.b = books; }

  list({ link } = {}) {
    return this.s.list(FOLDER).map(r => {
      const file = r.file ? path.join(path.dirname(r._file), r.file) : '';
      return { ...r, link: r.link || '', amount: Number(r.amount || 0), url: file && fs.existsSync(file) ? this.s.rel(file) : '' };
    }).filter(r => !link || r.link === String(link)).sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
  }
  get(id) { return this.list().find(r => r.id === String(id)); }

  // What a receipt can be linked to: a journal entry or a bill.
  target(link) {
    if (!link) return null;
    const e = this.b.entry(link);
    if (e) return { kind: 'entry', id: e.id, entity: e.lines[0]?.entity || 'main', label: `${e.id} ${e.memo || ''}`.trim() };
    const bill = this.b.doc('bill', link);
    if (bill) return { kind: 'bill', id: bill.id, entity: bill.entity || 'main', label: `${bill.id}` };
    fail('Link the receipt to a journal entry or bill number that exists.');
  }

  // Save a receipt: a new file (base64) is required the first time.
  save(input, originalId) {
    const existing = originalId ? this.get(originalId) : null;
    if (originalId && !existing) fail('Receipt not found.');
    if (!isDate(input.date)) fail('Enter the date on the receipt.');
    const t = this.target(input.link);
    const entity = t ? t.entity : input.entity || existing?.entity || 'main';
    const id = existing ? existing.id : this.s.nextNumber('receipt', n => !!this.get(n));
    const vendor = String(input.vendor || '').trim();
    const r = { id, date: input.date, vendor, amount: money(cents(input.amount)), link: t ? t.id : '', entity, notes: String(input.notes || ''), file: existing?.file || '' };
    if (!input.data && !r.file) fail('Choose the photo or PDF of the receipt.');
    const ext = input.data ? path.extname(input.filename || '').toLowerCase() : '';
    if (input.data && !TYPES.test(ext)) fail('Receipts must be a photo (JPG, PNG, HEIC, GIF, WEBP) or a PDF.');
    const base = fileSafe(`${id}${vendor ? ' ' + vendor : ''}`);
    const oldFile = existing && existing.file ? path.join(path.dirname(this.s.list(FOLDER).find(x => x.id === existing.id)._file), existing.file) : '';
    let saved = this.s.save(FOLDER, { ...r, tags: ['church-cms/receipt'] }, `${input.date.slice(0, 4)}/${base}.md`, '');
    const dir = path.dirname(saved._file);
    if (input.data) {
      if (oldFile) fs.rmSync(oldFile, { force: true });
      r.file = `${base}${ext}`;
      fs.writeFileSync(path.join(dir, r.file), Buffer.from(input.data, 'base64'));
    } else if (oldFile && fs.existsSync(oldFile)) {
      // The note moved (new date or vendor): the file goes with it.
      r.file = `${base}${path.extname(oldFile)}`;
      if (path.resolve(oldFile) !== path.resolve(path.join(dir, r.file))) fs.renameSync(oldFile, path.join(dir, r.file));
    }
    const body = `# Receipt ${id}${vendor ? `: ${vendor}` : ''}\n\nDate: ${r.date}${r.amount ? ` · Amount: ${(this.s.readSettings().currency_symbol || '$')}${r.amount.toFixed(2)}` : ''}${r.link ? ` · For: [[${r.link}]]` : ''}\n\n![[${r.file}]]\n${r.notes ? `\n${r.notes}\n` : ''}`;
    saved = this.s.save(FOLDER, { ...r, tags: ['church-cms/receipt'] }, `${input.date.slice(0, 4)}/${base}.md`, body);
    return this.get(id);
  }

  remove(id) {
    const r = this.get(id);
    if (!r) fail('Receipt not found.');
    const note = this.s.list(FOLDER).find(x => x.id === r.id);
    if (r.file) fs.rmSync(path.join(path.dirname(note._file), r.file), { force: true });
    this.s.remove(FOLDER, r.id);
  }
}

module.exports = { Receipts, FOLDER };
