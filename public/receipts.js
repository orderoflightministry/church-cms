// DRMA™ receipts and audit log. Receipts are photos or PDFs linked to a journal entry or bill; the audit log
// lists every change made in the app. Shares helpers and state (S) with app.js.

const receiptThumb = r => r.url ? (/\.pdf$/i.test(r.file) ? `<a href="${vaultUrl(r.url)}" target="_blank" onclick="event.stopPropagation()">📄 PDF</a>` : `<a href="${vaultUrl(r.url)}" target="_blank" onclick="event.stopPropagation()"><img src="${vaultUrl(r.url)}" alt="" style="height:44px;border-radius:4px"></a>`) : '<span class="bad">file missing</span>';
const receiptRows = list => list.length ? `<table><tr><th></th><th>No.</th><th>Date</th><th>Vendor</th><th>For</th><th class="n">Amount</th></tr>
  ${list.map(r => `<tr class="click" onclick='editReceipt(${JSON.stringify(r.id)})'><td>${receiptThumb(r)}</td><td>${esc(r.id)}</td><td>${esc(r.date)}</td><td>${esc(r.vendor)}</td>
    <td>${r.link ? `<a href="javascript:void 0" onclick='event.stopPropagation(); receiptOpen(${JSON.stringify(r.link)})'>${esc(r.link)}</a>` : '<span class="warn">not linked</span>'}</td><td class="n">${r.amount ? money(r.amount) : ''}</td></tr>`).join('')}</table>` : '<p class="muted">No receipts yet.</p>';

views.receipts = async () => {
  const list = await get('/api/receipts');
  main(`<h1>Receipts<span class="grow"></span><button class="primary" onclick="editReceipt()">Add receipt</button></h1>
    <p class="muted">Snap a photo of each receipt or save the PDF, and link it to its journal entry or bill. The file is kept in the vault next to the books, with a note that shows it in Obsidian. Receipts not yet linked are flagged so nothing is missed.</p>
    ${receiptRows(list)}`);
};

async function drawReceiptsFor(link) {
  const list = await get(`/api/receipts?link=${encodeURIComponent(link)}`);
  const el = $('#receipts-for'); if (!el) return;
  el.innerHTML = list.length ? `<h2>Receipts</h2>${receiptRows(list)}` : '';
}
// A receipt's link is a journal entry or a bill; open whichever it is.
async function receiptOpen(id) {
  const bills = await get('/api/bills');
  if (bills.some(b => b.id === id)) { closeModal(); location.hash = `#/bill/${encodeURIComponent(id)}`; } else viewEntry(id);
}

async function editReceipt(id, link) {
  const r = id ? (await get('/api/receipts')).find(x => x.id === id) : { date: S.today, link: link || '' };
  // The journal entries and bills to choose from; a number can still be typed.
  const [journal, bills] = await Promise.all([get('/api/journal').catch(() => []), get('/api/bills').catch(() => [])]);
  const money = n => Number(n || 0).toFixed(2);
  const choices = [...journal.filter(j => j.status !== 'void').slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .map(j => [j.id, `${j.date} · ${j.memo || ''} · ${money(j.lines.reduce((t, l) => t + Number(l.debit || 0), 0))}`]),
    ...bills.filter(b => b.status !== 'void').map(b => [b.id, `${b.date} · ${b.reference || 'Bill'} · ${money(b.total)}`])];
  modal(`<h1>${id ? 'Receipt ' + esc(id) : 'Add a receipt'}</h1><form id="rcf">
    ${id && r.url ? `<p>${/\.pdf$/i.test(r.file) ? `<a href="${vaultUrl(r.url)}" target="_blank">Open the PDF</a>` : `<img src="${vaultUrl(r.url)}" alt="" style="max-width:100%;max-height:320px;border-radius:6px">`}</p>` : ''}
    <label>${id ? 'Replace the photo or PDF' : 'Photo or PDF of the receipt'}<input type="file" name="file" accept="image/*,.pdf" ${id ? '' : 'required'} capture="environment"></label>
    <div class="row"><label>Date<input type="date" name="date" value="${esc(r.date)}" required></label><label>Vendor<input name="vendor" value="${esc(r.vendor)}"></label><label>Amount<input type="number" step="0.01" name="amount" value="${r.amount || ''}"></label></div>
    <label>For journal entry or bill number<input name="link" list="rc-links" value="${esc(r.link)}" placeholder="Choose or type, e.g. JE-000123 or BILL-0042"></label>
    <datalist id="rc-links">${choices.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</datalist>
    <label>Notes<textarea name="notes">${esc(r.notes)}</textarea></label>
    <div class="actions"><button class="primary">Save</button>${id ? `<button type="button" class="danger" onclick='deleteReceipt(${JSON.stringify(id)})'>Delete</button>` : ''}<button type="button" onclick="closeModal()">Cancel</button></div></form>`);
  $('#rcf').onsubmit = async e => {
    e.preventDefault();
    const f = $('#rcf').elements.file.files[0];
    const body = { ...form($('#rcf')), originalId: id };
    delete body.file;
    if (f) { body.filename = f.name; body.data = await fileB64(f); }
    const saved = await act(() => post('/api/receipts', body), 'Saved');
    closeModal();
    if (link && saved.link) return /^BILL/i.test(saved.link) ? render() : viewEntry(saved.link);
    render();
  };
}
async function deleteReceipt(id) { if (!confirm('Delete this receipt and its file?')) return; await act(() => api('DELETE', `/api/receipts/${encodeURIComponent(id)}`), 'Deleted'); closeModal(); render(); }

views.audit = async (month) => {
  const d = await get(`/api/audit${month ? '?month=' + encodeURIComponent(month) : ''}`);
  main(`<h1>Audit Log<span class="grow"></span>${d.months.length ? `<select onchange="location.hash='#/audit/'+this.value">${d.months.map(m => `<option ${m === d.month ? 'selected' : ''}>${m}</option>`).join('')}</select>` : ''}<button onclick="window.print()">Print</button></h1>
    <p class="muted">Every change made in DRMA™: when, by which computer user, and to which record. The log is kept in monthly notes in the app folder and is only ever added to.</p>
    ${d.rows.length ? `<table><tr><th>When</th><th>Who</th><th>Area</th><th>Action</th><th>Record</th></tr>${d.rows.map(r => `<tr><td>${esc(r.when)}</td><td>${esc(r.who)}</td><td>${esc(r.area)}</td><td>${esc(r.action)}</td><td>${esc(r.record)}</td></tr>`).join('')}</table>` : '<p class="muted">No changes recorded yet.</p>'}`);
};
