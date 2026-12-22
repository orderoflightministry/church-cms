// The organizational chart: boxes and lines kept in the vault, and moving an officer, which changes only their Reports to.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../lib/store');
const { Books } = require('../lib/books');
const { Org } = require('../lib/org');
const { OrgChart } = require('../lib/orgchart');

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drma-oc-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new Store(dir, 'DRMA', 'drma'), books = new Books(store), org = new Org(store, books);
  return { store, org, chart: new OrgChart(store, org) };
}

test('a chart is saved and read back; lines to missing boxes are dropped', t => {
  const { chart } = setup(t);
  assert.equal(chart.chart('main').saved, false);
  chart.saveChart({ entity: 'main', boxes: [
    { id: 'a', kind: 'office', label: 'Presiding Elder', x: 13, y: 27, w: 240, link: 'Wiki/Presiding Elder.md' },
    { id: 'b', kind: 'council', label: 'Board of Deacons', sub: 'Second line\nThird line', status: 'Not yet erected', x: 0, y: 200 },
    { id: 'f', kind: 'frame', label: 'Trusts', x: 0, y: 400, w: 300, h: 500 }],
  lines: [{ from: 'a', to: 'b', style: 'dashed', route: 'bracket', label: 'Steering' }, { from: 'a', to: 'gone' }] });
  const c = chart.chart('main');
  assert.equal(c.saved, true);
  assert.equal(c.boxes.length, 3);
  assert.deepEqual([c.boxes[0].x, c.boxes[0].y], [13, 27]);
  assert.equal(c.boxes[0].link, 'Wiki/Presiding Elder.md');
  assert.equal(c.boxes[1].sub, 'Second line\nThird line');
  assert.equal(c.boxes[2].h, 500);
  assert.equal(c.lines.length, 1);
  assert.deepEqual([c.lines[0].style, c.lines[0].route, c.lines[0].label], ['dashed', 'bracket', 'Steering']);
  assert.equal(chart.chart('other').saved, false);
});

test('two boxes with the same id are refused', t => {
  const { chart } = setup(t);
  assert.throws(() => chart.saveChart({ entity: 'main', boxes: [{ id: 'a', label: 'One' }, { id: 'a', label: 'Two' }] }));
});

test('moving an officer changes only the Reports to line of their note, and can be put back', t => {
  const { org, store, chart } = setup(t);
  const o = org.saveOfficer({ name: 'Pat Example', title: 'Secretary', bio: 'A longer biography.', reports_to: 'Presiding Elder' });
  const file = store.get('Officers', o.id)._file;
  // The person keeps their own words below the properties and their own property layout.
  const own = fs.readFileSync(file, 'utf8').replace(/\n---\n[\s\S]*$/, '\n---\n# Pat\n\nWritten by hand in Obsidian.\n');
  fs.writeFileSync(file, own);
  const r = chart.setReportsTo(o.id, 'Board of Deacons');
  assert.equal(r.before, 'Presiding Elder');
  const after = fs.readFileSync(file, 'utf8');
  assert.equal(after, own.replace(/^reports_to: .*$/m, 'reports_to: Board of Deacons'));
  assert.equal(store.get('Officers', o.id).reports_to, 'Board of Deacons');
  chart.setReportsTo(o.id, r.before);
  assert.equal(fs.readFileSync(file, 'utf8'), own);
});

test('an officer note without a Reports to line gets one, and nothing else changes', t => {
  const { org, store, chart } = setup(t);
  const o = org.saveOfficer({ name: 'Sam Sample', title: 'Treasurer' });
  const file = store.get('Officers', o.id)._file;
  const own = fs.readFileSync(file, 'utf8').replace(/^reports_to: .*\n/m, '');
  fs.writeFileSync(file, own);
  chart.setReportsTo(o.id, 'Secretary');
  const after = fs.readFileSync(file, 'utf8');
  assert.equal(after.replace(/^reports_to: Secretary\n/m, ''), own);
  assert.throws(() => chart.setReportsTo('nobody', 'X'));
});
