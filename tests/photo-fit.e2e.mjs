// Photo fit — the dialog in a real browser (docs/photo-fit/test-plan.md, e2e rows)
// Run: node tests/photo-fit.e2e.mjs      needs APP_DEPS and Playwright, see photo-fit.harness.mjs
//   PF_ONLY=17,19 runs only those rows.
import { readFile } from 'node:fs/promises';
import { startApp } from './photo-fit.harness.mjs';
import { planLayout, planTray, gridLayout } from '../assets/tray.js';
import { footprint, lipSeatInset, LIP_H } from '../assets/gridfinity.js';
import { planBox, BOX_DEFAULTS } from '../assets/box.js';

const app = await startApp({ viewport: { width: 1280, height: 1000 } });
const page = app.page;
page.setDefaultTimeout(15000);
const dialogs = [];
let accept = true;
page.on('dialog', async d => { dialogs.push(d.message()); await (accept ? d.accept() : d.dismiss()); });

let pass = 0, fail = 0, failures;
const check = (cond, what) => { if (!cond) failures.push(what); };
const only = process.env.PF_ONLY?.split(',').map(Number);
async function test(n, title, fn) {
  if (only && !only.includes(n)) return;
  failures = [];
  accept = true;
  try { await fn(); } catch (e) { failures.push('threw: ' + e.message.split('\n').slice(0, 9).join(' ')); }
  if (failures.length) { fail++; console.error(`  ✗ [PHOTO-TP-${n}] ${title}\n      ${failures.join('\n      ')}`); }
  else { pass++; console.log(`  ✓ [PHOTO-TP-${n}] ${title}`); }
}

// ── Helpers ─────────────────────────────────────────────────
const TABS = ['trays', 'gridfinity', 'boxes'];
const sleep = ms => page.waitForTimeout(ms);
const j = JSON.stringify;
// the same data, whatever the order of the keys
const canon = v => j(v, (k, o) => o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).sort()) : o);
const fresh = async tab => { await page.goto('about:blank'); await app.open(tab); };
const png = async (w = 1000, h = 800) => ({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from((await page.evaluate(([w, h]) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = '#2a6'; g.fillRect(0, 0, w, h); g.fillStyle = '#eee'; g.fillRect(100, 100, 200, 40);
  return c.toDataURL('image/png');
}, [w, h])).split(',')[1], 'base64') });

// the Boxes "Dividers" folder starts closed
async function unfold() {
  const t = page.locator('.lil-gui .title[aria-expanded="false"]').filter({ hasText: /^Dividers$/ }).locator('visible=true');
  if (await t.count()) { await t.first().click(); await sleep(400); }
}
async function openDialog(tab) {
  if (await page.locator('#modal-photo[open]').count()) return;
  if (tab === 'trays') await page.click('#te-photo');
  else { await unfold(); await page.locator('.lil-gui button').filter({ hasText: 'Dividers from photo' }).locator('visible=true').first().click(); }
  await page.waitForSelector('#modal-photo[open]');
}
const closeDialog = () => page.evaluate(() => document.getElementById('modal-photo').close());
const msg = () => page.textContent('#ph-msg');
const stats = async () => { await sleep(600); return page.textContent('#stats'); };

async function upload(file) {
  await page.setInputFiles('#ph-file', file);
  await sleep(300);
}
// page position of a pixel of the photo
async function at(x, y) {
  await page.locator('#ph-stage').scrollIntoViewIfNeeded();
  return page.evaluate(([x, y]) => {
    const s = document.getElementById('ph-svg'), b = s.getBoundingClientRect(), v = s.viewBox.baseVal;
    return [b.x + x / v.width * b.width, b.y + y / v.height * b.height];
  }, [x, y]);
}
const clickAt = async (x, y) => page.mouse.click(...await at(x, y));
async function drag(key, x, y) {
  await page.locator('#ph-stage').scrollIntoViewIfNeeded();
  const b = await page.locator(`[data-knob="${key}"]`).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(...await at(x, y), { steps: 5 });
  await page.mouse.up();
}
// a straight-on photo at 2 px per mm: rectangle 400 × 300 mm
const QUAD = [[100, 100], [900, 100], [900, 700], [100, 700]];
async function calibrate() {
  await page.click('#ph-step-corners');
  await page.fill('#ph-w', '400');
  await page.fill('#ph-h', '300');
  for (let i = 0; i < 4; i++) await drag('q' + i, ...QUAD[i]);
  await page.click('#ph-step-tools');
}
async function outline(pts) {
  for (const [x, y] of pts) await clickAt(x, y);
  await page.keyboard.press('Enter');
}
const rectPx = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const row = (i = 0) => page.locator('#ph-list li').nth(i);
const field = (f, i = 0) => row(i).locator(`[data-f="${f}"]`);
async function setField(f, v, i = 0) { await field(f, i).fill(String(v)); await field(f, i).press('Tab'); }
const sizeText = (i = 0) => row(i).locator('.size').textContent();
const size = async (i = 0) => (await sizeText(i)).match(/[\d.]+/g)?.slice(0, 2).map(Number) || [];
const near = (a, b, e = 0.6) => Math.abs(a - b) <= e;

// marked tools, as they would come from a session: exact sizes in mm
const T = (name, w, d, h = 10, x = 100, y = 100) => ({ name, on: true, h, flat: false, pts: rectPx(x, y, w * 2, d * 2) });
const photo = (tools, extra = {}) => ({ imgW: 1000, imgH: 800, quad: QUAD, ref: { w: 400, h: 300 }, camZ: 100000, clear: 3,
  tools: tools.map((t, i) => ({ id: i + 1, ...t })), ...extra });
async function load(data) {
  const chooser = page.waitForEvent('filechooser');
  await page.evaluate(() => document.getElementById('mi-load').click());
  await (await chooser).setFiles({ name: 's.json', mimeType: 'application/json', buffer: Buffer.from(j({ format: 'svase_session', version: 1, ...data })) });
  await sleep(700);
}
async function save() {
  const dl = page.waitForEvent('download');
  await page.evaluate(() => document.getElementById('mi-save').click());
  const text = await readFile(await (await dl).path(), 'utf8');
  return { ...JSON.parse(text), text };
}
// a tab loaded with tools and settings, dialog closed
async function setup(tab, tools, settings = {}, extra = {}) {
  await fresh(tab);
  await load({ mode: tab, photo: photo(tools, extra), ...settings });
}
async function apply(tab, { resize = false, tall = false } = {}) {
  await openDialog(tab);
  if (await page.locator('#ph-tools-pane[hidden]').count()) await page.click('#ph-step-tools');
  await page.check(resize ? '#ph-resize' : '#ph-keep');
  if (tall) await page.check('#ph-tall');
  await page.click('#ph-apply');
  await sleep(200);
  const m = await msg();
  await closeDialog();
  return m;
}
// what a session says about the model of a tab
const model = (s, tab) => tab === 'trays' ? { width: s.tray.width, depth: s.tray.depth, height: s.tray.height, layout: s.tray.layout }
  : tab === 'gridfinity' ? { x: s.gridfinity.units_x, y: s.gridfinity.units_y, h: s.gridfinity.height_units, layout: s.gridfinity_layout }
    : { width: s.box.width, depth: s.box.depth, height: s.box.height, dims: s.box.dims_for, layout: s.box.div_layout };
const read = async tab => model(await save(), tab);
const count = l => l?.dir ? l.kids.reduce((n, k) => n + count(k), 0) : 1;
const settings = (tab, o) => tab === 'trays' ? { tray: o } : tab === 'gridfinity' ? { gridfinity: o } : { box: o };
const START = {
  trays: { width: 200, depth: 150, height: 40 },
  gridfinity: { part: 'bin', style: 'normal', units_x: 4, units_y: 3, height_units: 4, lip: false },
  boxes: { width: 160, depth: 120, height: 60, dims_for: 'inside', tub: 'none' },
};
const SMALL = {
  trays: { width: 50, depth: 40, height: 40 },
  gridfinity: { ...START.gridfinity, units_x: 1, units_y: 1 },
  boxes: { ...START.boxes, width: 50, depth: 40 },
};
function room(s, tab) {
  if (tab === 'trays') { const p = planTray(s.tray); return { iw: p.iw, id: p.id, t: p.t, high: p.H - p.zFloor }; }
  if (tab === 'gridfinity') {
    const g = s.gridfinity, lip = g.lip ? Math.abs(lipSeatInset(LIP_H) - g.wall_t) : 0;
    return { iw: footprint(g.units_x) - 2 * g.wall_t, id: footprint(g.units_y) - 2 * g.wall_t, t: g.div_t, high: g.height_units * 7 - 0.8 - lip };
  }
  const p = planBox({ ...BOX_DEFAULTS, ...s.box, div_layout: null }), r = p.dividers.room;
  return { iw: r.w, id: r.d, t: p.dividers.t, high: p.zCeil - r.z };
}
const layoutOf = (s, tab) => tab === 'trays' ? s.tray.layout : tab === 'gridfinity' ? s.gridfinity_layout : s.box.div_layout;
// does every w × d (+ clear each side) have its own compartment?
function allHeld(s, tab, sizes, clear = 3) {
  const r = room(s, tab), cells = planLayout(layoutOf(s, tab) || {}, r.iw, r.id, r.t).cells, used = new Set();
  const fits = (c, [w, d]) => { const a = w + 2 * clear - 0.05, b = d + 2 * clear - 0.05; return (c.w >= a && c.d >= b) || (c.w >= b && c.d >= a); };
  const go = k => k === sizes.length || cells.some((c, i) => !used.has(i) && fits(c, sizes[k]) && (used.add(i), go(k + 1) || !used.delete(i)));
  return cells.length === sizes.length && go(0);
}
// a lil-gui control, by its label
const ctl = name => page.locator('.lil-gui .controller').filter({ has: page.locator('.name', { hasText: new RegExp(`^${name.replace(/[()]/g, '\\$&')}$`) }) }).locator('visible=true').first();
async function setCtl(name, v) {
  await unfold();
  const input = ctl(name).locator('input').first();
  await input.scrollIntoViewIfNeeded();
  await input.fill(String(v));
  await input.press('Enter');
  await input.blur();
  await sleep(150);
}
async function press(name) {
  await unfold();
  await page.locator('.lil-gui button').filter({ hasText: name }).locator('visible=true').first().click();
  await sleep(150);
}

// ── Loading a photo ─────────────────────────────────────────
await test(1, 'JPG loads in three tabs without upload', async () => {
  for (const tab of TABS) {
    await fresh(tab);
    const jpg = Buffer.from((await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 640, 480); return c.toDataURL('image/jpeg'); })).split(',')[1], 'base64');
    await openDialog(tab);
    const from = app.requests.length;
    await upload({ name: 'p.jpg', mimeType: 'image/jpeg', buffer: jpg });
    await sleep(500);
    check(await page.locator('#ph-canvas').isVisible(), `${tab}: photo not shown`);
    const px = await page.evaluate(() => [...document.getElementById('ph-canvas').getContext('2d').getImageData(320, 240, 1, 1).data]);
    check(px[0] > 150 && px[1] < 100, `${tab}: canvas pixel ${px}`);
    const bad = app.requests.slice(from).filter(r => !/^(blob|data):/.test(r.url) && (r.method !== 'GET' || r.body || !r.url.startsWith(app.origin)));
    check(!bad.length, `${tab}: requests ${j(bad)}`);
  }
});

await test(2, 'non-image gives message and dialog stays usable', async () => {
  await fresh('trays'); await openDialog('trays');
  for (const file of [{ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') },
    { name: 'b.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(Array.from({ length: 500 }, (_, i) => (i * 91) % 256)) }]) {
    await page.evaluate(() => { document.getElementById('ph-msg').textContent = ''; });
    await upload(file);
    const m = await msg();
    check(/JPG/.test(m) && /PNG/.test(m) && /WebP/i.test(m), `${file.name}: message "${m}"`);
  }
  await upload(await png());
  check(await page.locator('#ph-canvas').isVisible(), 'valid photo not shown afterwards');
});

// ── Marking ─────────────────────────────────────────────────
await test(7, 'refused calibration shows reason and no measurement', async () => {
  await fresh('trays'); await openDialog('trays'); await upload(await png()); await calibrate();
  await outline(rectPx(200, 200, 200, 40));
  check((await size()).length === 2, 'no measurement after good calibration');
  await page.click('#ph-step-corners');
  check(await page.locator('#ph-svg path.grid').count() === 1, 'no grid after good calibration');
  await page.fill('#ph-w', '0');
  check((await msg()).length > 10, 'no reason shown');
  check(!/\d/.test(await sizeText()), `size still shown: ${await sizeText()}`);
  check(await page.locator('#ph-svg path.grid').count() === 0, 'grid still drawn');
  await page.click('#ph-step-tools');
  check((await msg()).length > 10, 'tools step gives no reason');
});

await test(8, 'add, move, remove, rename, height, flat top, leave out, delete', async () => {
  await fresh('trays'); await openDialog('trays'); await upload(await png()); await calibrate();
  await outline(rectPx(200, 200, 200, 40));
  await setField('h', 0);
  let s = await size();
  check(near(s[0], 100) && near(s[1], 20), `size ${s}, expected 100 x 20`);
  await drag('p1', 480, 180);
  const grown = await size();
  check(grown[0] > 110, `drag: size ${grown}`);
  await clickAt(480, 180);
  await page.keyboard.press('Backspace');
  const back = await size();
  check(back[0] < grown[0] - 10 && await page.locator('[data-knob^="p"]').count() === 3, `remove: size ${back}`);
  await setField('name', 'knife');
  check((await page.locator('#ph-svg text').allTextContents()).includes('knife'), 'rename not shown');
  const flatSize = await size();
  await setField('h', 40);
  const high = await size();
  check(high[0] < flatSize[0] - 1, `height 40: ${flatSize} -> ${high}`);
  await field('flat').check();
  const top = await size();
  check(j(top) !== j(high), `flat top: size unchanged ${top}`);
  await field('on').uncheck();
  check(await page.locator('#ph-svg .tool.off').count() === 1, 'left-out tool not marked');
  await field('del').click();
  check(await page.locator('#ph-list li').count() === 0 && await page.locator('#ph-svg .tool').count() === 0, 'not deleted');
});

await test(9, 'fewer than three points and dialog close', async () => {
  await fresh('trays'); const before = await read('trays');
  await openDialog('trays'); await upload(await png()); await calibrate();
  await outline([[200, 200], [300, 200]]);
  check(await page.locator('#ph-list li').count() === 0, 'tool made from 2 points');
  check(/3/.test(await msg()), `message "${await msg()}"`);
  await clickAt(300, 300);
  await clickAt(200, 200);
  check(await page.locator('#ph-list li').count() === 1, 'click on first point did not close');
  await closeDialog(); await openDialog('trays');
  check(await page.locator('#ph-list li').count() === 1, 'tool lost on close');
  await closeDialog();
  check(j(await read('trays')) === j(before), 'model changed');
});

await test(12, 'unknown camera and too-high tool: the list says so', async () => {
  await fresh('trays'); await openDialog('trays'); await upload(await png()); await calibrate();
  await outline(rectPx(200, 200, 200, 40));
  await setField('h', 200);
  const plain = await sizeText();
  await page.click('#ph-step-corners'); await page.fill('#ph-cam', '210'); await page.click('#ph-step-tools');
  const t = await sizeText();
  check(/not corrected/.test(t) && !/not corrected/.test(plain), `list says "${plain}" then "${t}"`);
  const s = await size();
  check(near(s[0], 100) && near(s[1], 20), `size ${s} should be uncorrected`);
});

await test(13, 'typed camera height changes size and clearing restores', async () => {
  await fresh('trays'); await openDialog('trays'); await upload(await png()); await calibrate();
  await outline(rectPx(200, 200, 200, 80));
  await setField('h', 30);
  const before = await size();
  await page.click('#ph-step-corners');
  const est = +await page.getAttribute('#ph-cam', 'placeholder');
  check(near(est, 360, 2), `estimate ${est}, expected 360`);
  await page.fill('#ph-cam', '200');
  const typed = await size();
  const k = 0.925 / (1 - 15 / est);
  check(near(typed[0], before[0] * k, 0.2) && near(typed[1], before[1] * k, 0.2), `${before} -> ${typed}, factor ${k}`);
  await page.fill('#ph-cam', '');
  check(j(await size()) === j(before) && +await page.getAttribute('#ph-cam', 'placeholder') === est, 'not restored');
});

await test(37, 'arrow keys move a point', async () => {
  await fresh('trays'); await openDialog('trays'); await upload(await png()); await calibrate();
  await outline(rectPx(200, 200, 200, 40));
  await setField('h', 0);
  await clickAt(400, 200);                                  // the knob p1
  const knob = page.locator('[data-knob="p1"]');
  const pos = async () => [+await knob.getAttribute('cx'), +await knob.getAttribute('cy')];
  await knob.focus();
  for (const [key, dx, dy] of [['ArrowRight', 1, 0], ['ArrowUp', 0, -1], ['ArrowLeft', -1, 0], ['ArrowDown', 0, 1]]) {
    const a = await pos(); await page.keyboard.press(key); const b = await pos();
    check(Math.sign(Math.round((b[0] - a[0]) * 100)) === dx && Math.sign(Math.round((b[1] - a[1]) * 100)) === dy, `${key}: ${a} -> ${b}`);
  }
  const before = await size();
  for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowRight');
  const after = await size();
  check(after[0] > before[0] + 10, `size ${before} -> ${after}`);
  await page.keyboard.press('Backspace');
  check(await page.locator('[data-knob^="p"]').count() === 3, 'selected point not removed');
});

await test(16, 'zero and over 24 tools are refused', async () => {
  for (const tab of TABS) {
    await setup(tab, [{ ...T('x', 20, 10), on: false }], settings(tab, START[tab]));
    const before = await read(tab);
    const none = await apply(tab);
    check(/at least one/i.test(none), `${tab} 0 tools: "${none}"`);
    check(j(await read(tab)) === j(before), `${tab} 0 tools changed the model`);
    await setup(tab, Array.from({ length: 25 }, (_, i) => T('t' + i, 10, 8)), settings(tab, START[tab]));
    const b2 = await read(tab);
    const many = await apply(tab, { resize: true });
    check(/24/.test(many) && many !== none, `${tab} 25 tools: "${many}"`);
    check(j(await read(tab)) === j(b2), `${tab} 25 tools changed the model`);
  }
});

// ── Applying ────────────────────────────────────────────────
await test(17, 'keep size leaves outer size unchanged', async () => {
  for (const tab of TABS) {
    await setup(tab, [T('a', 60, 20), T('b', 60, 20)], settings(tab, START[tab]));
    const before = await read(tab);
    const m = await apply(tab);
    const s = await save(), after = model(s, tab);
    check(j({ ...after, layout: 0 }) === j({ ...before, layout: 0 }), `${tab}: ${j(before)} -> ${j(after)} "${m}"`);
    check(allHeld(s, tab, [[60, 20], [60, 20]]), `${tab}: two cells not applied "${m}"`);
  }
});

await test(18, 'resize fits all tools within tab limits', async () => {
  for (const tab of TABS) {
    await setup(tab, [T('a', 150, 60), T('b', 120, 80)], settings(tab, SMALL[tab]));
    const m = await apply(tab, { resize: true });
    const s = await save(), a = model(s, tab);
    check(allHeld(s, tab, [[150, 60], [120, 80]]), `${tab}: tools do not fit ${j(a)} "${m}"`);
    if (tab === 'trays') check(a.width <= 400 && a.depth <= 400, `${tab}: ${j(a)}`);
    if (tab === 'gridfinity') check(a.x <= 8 && a.y <= 8 && Number.isInteger(a.x * 2) && Number.isInteger(a.y * 2), `${tab}: ${j(a)}`);
    if (tab === 'boxes') check(a.width <= 300 && a.depth <= 300, `${tab}: ${j(a)}`);
  }
});

async function refusedThenNamed(tab, tools, start, sizes, label) {
  await setup(tab, tools, settings(tab, start));
  const before = await read(tab);
  const m = await apply(tab);
  check(j(await read(tab)) === j(before), `${label}: model changed "${m}"`);
  const n = m.match(/([\d.]+)×([\d.]+)(?:×([\d.]+))?/);
  if (!n) { check(false, `${label}: no size named: "${m}"`); return; }
  const [w, d, h] = n.slice(1).map(v => v && +v);
  check(!/outside|inside/.test(m) || m.includes(start.dims_for || 'outside'), `${label}: wrong dimension mode "${m}"`);
  const named = tab === 'gridfinity' ? { units_x: w, units_y: d } : { width: w, depth: d, ...(h ? { height: h } : {}) };
  await setup(tab, tools, settings(tab, { ...start, ...named }));
  const m2 = await apply(tab);
  const s = await save();
  check(allHeld(s, tab, sizes), `${label}: named size ${n[0]} does not work: "${m2}"`);
  return m;
}
await test(19, 'failure changes nothing and named size works', async () => {
  const tools = [T('a', 60, 30), T('b', 60, 30)], sizes = [[60, 30], [60, 30]];
  for (const tab of TABS) await refusedThenNamed(tab, tools, SMALL[tab], sizes, tab);
  await refusedThenNamed('boxes', tools, { ...SMALL.boxes, dims_for: 'outside' }, sizes, 'boxes outside');
});

await test(20, 'no size found within limits', async () => {
  for (const tab of TABS) for (const resize of [false, true]) {
    await setup(tab, [T('long', 500, 20)], settings(tab, START[tab]));
    const before = await read(tab);
    const m = await apply(tab, { resize });
    check(/No size was found/i.test(m), `${tab} resize=${resize}: "${m}"`);
    check(j(await read(tab)) === j(before), `${tab} resize=${resize}: model changed`);
  }
});

await test(21, 'photo layout stays editable in 2D editor', async () => {
  await setup('trays', [T('a', 60, 20), T('b', 50, 30), T('c', 40, 40), T('d', 30, 20)], { tray: { width: 250, depth: 200, height: 40 } });
  await apply('trays');
  const l0 = (await read('trays')).layout;
  check(count(l0) === 4, `cells ${count(l0)}`);
  const div = page.locator('#te-svg .te-div.v, #te-svg .te-div.h').first();
  await div.scrollIntoViewIfNeeded();
  const vertical = (await div.getAttribute('class')).includes(' v');
  const b = await div.locator('rect.hit').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + (vertical ? 12 : 0), y + (vertical ? 0 : 12), { steps: 4 }); await page.mouse.up();
  const l1 = (await read('trays')).layout;
  check(count(l1) === 4 && j(l1) !== j(l0), 'drag did not move a divider');
  // the largest compartment has room to be split
  const cells = page.locator('#te-svg .te-cell');
  const areas = await cells.evaluateAll(g => g.map(e => +e.querySelector('rect').getAttribute('width') * +e.querySelector('rect').getAttribute('height')));
  await cells.nth(areas.indexOf(Math.max(...areas))).locator('rect').click();
  await page.click('#tray-editor [data-act="v"]');
  const l2 = (await read('trays')).layout;
  check(count(l2) === 5, `split: cells ${count(l2)} ${await page.textContent('#te-msg')}`);
  await page.locator('#te-svg .te-div').first().focus();
  await page.keyboard.press('Enter');
  await page.click('#tray-editor [data-act="del"]');
  check(count((await read('trays')).layout) < 5, 'divider not removed');
});

await test(26, 'applied box closes over tallest tool', async () => {
  for (const tub of ['none', 'same']) {
    await setup('boxes', [T('tall', 60, 20, 55), T('low', 40, 20, 10)], { box: { ...START.boxes, height: 30, dims_for: 'outside', tub } });
    const m = await apply('boxes', { resize: true });
    const s = await save();
    check(s.box.dims_for === 'inside', `${tub}: dims ${s.box.dims_for} "${m}"`);
    check(room(s, 'boxes').high >= 55 - 1e-6, `${tub}: clear height ${room(s, 'boxes').high} "${m}"`);
    check(allHeld(s, 'boxes', [[60, 20], [40, 20]]), `${tub}: tools do not fit`);
  }
});

await test(27, 'box height limit applies nothing', async () => {
  await setup('boxes', [T('pole', 40, 20, 300)], { box: START.boxes });
  const before = await read('boxes');
  const m = await apply('boxes', { resize: true });
  check(/250/.test(m), `message "${m}"`);
  check(j(await read('boxes')) === j(before), 'model changed');
});

await test(38, '24 tools laid out within 5 seconds', async () => {
  const tools = Array.from({ length: 24 }, (_, i) => T('t' + i, 20 + (i * 37) % 60, 10 + (i * 23) % 25));
  for (const tab of TABS) for (const resize of [false, true]) {
    await setup(tab, tools, settings(tab, resize ? START[tab] : SMALL[tab]));
    await openDialog(tab);
    await page.check(resize ? '#ph-resize' : '#ph-keep');
    const t0 = Date.now();
    await page.click('#ph-apply', { timeout: 60000 });
    await page.waitForFunction(() => document.getElementById('ph-msg').textContent.length > 0, null, { timeout: 60000 });
    const dt = (Date.now() - t0) / 1000;
    console.log(`      24 tools, ${tab}, ${resize ? 'resize' : 'keep'}: ${dt.toFixed(1)} s — ${(await msg()).slice(0, 60)}`);
    check(dt <= 5, `${tab} resize=${resize}: ${dt.toFixed(1)} s`);
    await closeDialog();
  }
});

await test(39, 'box keep size refuses a too-tall tool', async () => {
  for (const tub of ['none', 'same']) {
    const tools = [T('tall', 60, 20, 90), T('low', 40, 20, 10)];
    const m = await refusedThenNamed('boxes', tools, { ...START.boxes, tub }, [[60, 20], [40, 20]], tub);
    check(!m || /\d×[\d.]+×\d/.test(m), `${tub}: named size has no height "${m}"`);
    const s = await save();
    check(room(s, 'boxes').high >= 90 - 1e-6, `${tub}: clear height after ${room(s, 'boxes').high}`);
  }
});

await test(40, 'lite and baseplate switch to normal bin with message', async () => {
  for (const wrong of [{ style: 'lite' }, { part: 'baseplate' }]) {
    await setup('gridfinity', [T('a', 60, 20), T('b', 60, 20)], { gridfinity: { ...START.gridfinity, ...wrong } });
    const m = await apply('gridfinity');
    const s = await save();
    check(s.gridfinity.part === 'bin' && s.gridfinity.style === 'normal' && count(s.gridfinity_layout) === 2, `${j(wrong)}: ${s.gridfinity.part}/${s.gridfinity.style} "${m}"`);
    check(/normal bin/i.test(m), `${j(wrong)}: message "${m}"`);
  }
  const combo = ctl('Style (normal / vase)').locator('select');
  await combo.selectOption({ label: 'lite' });
  const t = await stats();
  check(/photo dividers are off/i.test(t), `status "${t}"`);
});

// ── Heights ─────────────────────────────────────────────────
const shallow = { trays: { width: 200, depth: 150, height: 20 }, gridfinity: { ...START.gridfinity, height_units: 2 } };
await test(31, 'tools above the rim are named', async () => {
  for (const tab of ['trays', 'gridfinity']) {
    await setup(tab, [T('Xtall', 40, 20, 60), T('Ylow', 40, 20, 10)], settings(tab, shallow[tab]));
    const before = await read(tab);
    const m = await apply(tab);
    const after = await read(tab);
    check(count(after.layout) === 2, `${tab}: layout not applied "${m}"`);
    check(/Xtall/.test(m) && !/Ylow/.test(m), `${tab}: message "${m}"`);
    check(j({ ...after, layout: 0 }) === j({ ...before, layout: 0 }), `${tab}: size changed`);
  }
});

await test(32, 'height fits tallest tool or reports limit', async () => {
  for (const tab of ['trays', 'gridfinity']) {
    const tools = [T('Xtall', 40, 20, 60), T('Ylow', 40, 20, 10)];
    await setup(tab, tools, settings(tab, shallow[tab]));
    await openDialog(tab);
    if (await page.locator('#ph-tools-pane[hidden]').count()) await page.click('#ph-step-tools');
    await page.check('#ph-keep');
    check(await page.isDisabled('#ph-tall'), `${tab}: tick box usable with keep size`);
    await closeDialog();
    const m = await apply(tab, { resize: true, tall: true });
    let s = await save();
    check(room(s, tab).high >= 60 - 1e-6, `${tab}: clear depth ${room(s, tab).high} "${m}"`);
    const deep = tab === 'trays' ? { ...shallow.trays, height: 120 } : { ...shallow.gridfinity, height_units: 12 };
    await setup(tab, tools, settings(tab, deep));
    await apply(tab, { resize: true, tall: true });
    s = await save();
    check(tab === 'trays' ? s.tray.height === 120 : s.gridfinity.height_units === 12, `${tab}: deeper model lowered`);
    await setup(tab, [T('pole', 40, 20, 250)], settings(tab, shallow[tab]));
    const m2 = await apply(tab, { resize: true, tall: true });
    check(/limit/i.test(m2) && /pole/.test(m2), `${tab}: 250 mm message "${m2}"`);
  }
});

await test(41, 'lip bottom limits the clear depth', async () => {
  const g = { ...START.gridfinity, lip: true, height_units: 4 };
  const bottom = 4 * 7 - 1 - Math.abs(lipSeatInset(LIP_H) - 1.2);
  await setup('gridfinity', [T('Xover', 40, 20, bottom + 1), T('Yunder', 40, 20, bottom - 1)], { gridfinity: g });
  const m = await apply('gridfinity');
  check(/Xover/.test(m) && !/Yunder/.test(m), `lip bottom ${bottom}: "${m}"`);
  await setup('gridfinity', [T('Xover', 40, 20, bottom + 1)], { gridfinity: g });
  await apply('gridfinity', { resize: true, tall: true });
  const s = await save();
  check(room(s, 'gridfinity').high >= bottom + 1 - 1e-6, `clear depth ${room(s, 'gridfinity').high}`);
});

// ── Later changes ───────────────────────────────────────────
const SHRINK = { trays: ['Width', 50, 200], gridfinity: ['Width (units)', 1, 4], boxes: ['Width X (mm)', 50, 160] };
const sizeCtl = async (tab, big) => {
  await setCtl(SHRINK[tab][0], SHRINK[tab][big ? 2 : 1]);
};
await test(45, 'status names the tool that no longer fits, then clears', async () => {
  for (const tab of TABS) {
    const tools = [T('knife', 120, 20, 40), T('pin', 20, 15, 10)];
    await setup(tab, tools, settings(tab, START[tab]));
    await apply(tab);
    check(!/No compartment left/.test(await stats()), `${tab}: warning right after applying`);
    await sizeCtl(tab, false);
    let t = await stats();
    check(/No compartment left.*knife/.test(t), `${tab}: after shrink "${t}"`);
    await sizeCtl(tab, true);
    t = await stats();
    check(!/No compartment left/.test(t), `${tab}: warning stays after restoring "${t}"`);
    if (tab === 'boxes') {
      await setCtl('Height Z (mm)', 30);
      t = await stats();
      check(/No compartment left.*knife/.test(t), `boxes: low box "${t}"`);
      await setCtl('Height Z (mm)', 60);
      check(!/No compartment left/.test(await stats()), 'boxes: warning stays after height restored');
    }
    for (const act of tab === 'trays' ? ['grid', 'open'] : ['equal']) {
      await setup(tab, tools, settings(tab, START[tab]));
      await apply(tab);
      if (act === 'equal') await press('Equal dividers'); else await page.click(`#tray-editor [data-act="${act}"]`);
      await sizeCtl(tab, false);
      t = await stats();
      check(!/No compartment left/.test(t), `${tab} after ${act}: "${t}"`);
    }
  }
});

await test(42, 'equal dividers replace the photo layout', async () => {
  const meshOf = async () => (await stats()).match(/verts=\d+\s+tris=\d+/)?.[0];
  for (const tab of ['gridfinity', 'boxes']) {
    const names = tab === 'gridfinity' ? ['Dividers X', 'Dividers Y'] : ['Across the width', 'Across the depth'];
    const keys = ['div_x', 'div_y'];
    for (const act of [0, 1, 'equal']) {
      await setup(tab, [T('a', 60, 20), T('b', 50, 30), T('c', 30, 30)], settings(tab, START[tab]));
      await apply(tab);
      const applied = await read(tab);
      check(count(applied.layout) === 3, `${tab}: no photo layout`);
      if (act === 'equal') await press('Equal dividers'); else await setCtl(names[act], 2);
      const s = await save(), got = await meshOf();
      check(layoutOf(s, tab) === null, `${tab} ${act}: layout ${j(layoutOf(s, tab))}`);
      const o = tab === 'gridfinity' ? s.gridfinity : s.box;
      check(act === 'equal' || o[keys[act]] === 2, `${tab} ${act}: count ${o[keys[act]]}`);
      await fresh(tab);
      await load({ mode: tab, ...settings(tab, o) });
      const want = await meshOf();
      check(got === want, `${tab} ${act}: mesh ${got}, fresh ${want}`);
    }
  }
});

// ── Session ─────────────────────────────────────────────────
await test(28, 'session keeps tools and layouts without image', async () => {
  const tools = [T('round', 60, 20, 12), { ...T('flat', 40, 30, 20), flat: true }, { ...T('off', 30, 30), on: false }];
  await fresh('trays');
  await load({ mode: 'trays', photo: photo(tools, { camZ: 500, clear: 4 }), tray: START.trays, gridfinity: START.gridfinity, box: START.boxes });
  await apply('trays');
  for (const tab of ['gridfinity', 'boxes']) {
    await page.goto(`${app.origin}/#${tab}`); await sleep(500);
    await apply(tab);
  }
  const a = await save();
  check(count(a.tray.layout) === 2 && count(a.gridfinity_layout) === 2 && count(a.box.div_layout) === 2, 'layouts not applied');
  check(!/data:|blob:/.test(a.text), 'file holds image data');
  const measure = async () => { await openDialog('boxes'); const r = await page.locator('#ph-list .size').allTextContents(); return r; };
  const sizes = await measure(); await closeDialog();
  await fresh('boxes');
  const { text, ...data } = a;
  await load(data);
  const b = await save();
  for (const k of Object.keys(a.photo)) check(canon(b.photo[k]) === canon(a.photo[k]), `photo.${k}: saved ${j(a.photo[k]).slice(0, 300)} after load ${j(b.photo[k]).slice(0, 300)}`);
  check(j(b.photo.tools.map(t => [t.h, t.flat, t.on])) === j([[12, false, true], [20, true, true], [10, false, false]]) && b.photo.camZ === 500 && b.photo.clear === 4, 'fields lost');
  for (const k of ['gridfinity_layout']) check(j(b[k]) === j(a[k]), k);
  check(j(b.tray.layout) === j(a.tray.layout) && j(b.box.div_layout) === j(a.box.div_layout), 'tray or box layout differs');
  check(j(await measure()) === j(sizes), 'measurements differ');
  check(await page.locator('#ph-svg .tool').count() === 3 && await page.locator('#ph-stage').isVisible(), 'outlines not shown on blank ground');
  await closeDialog();
});

await test(29, '0.5.0 session keeps its Trays layout and has no photo data', async () => {
  await fresh('trays');
  await load({ mode: 'trays', photo: photo([T('a', 40, 20)]), tray: START.trays, gridfinity: START.gridfinity, box: START.boxes });
  await apply('trays');
  for (const tab of ['gridfinity', 'boxes']) { await page.goto(`${app.origin}/#${tab}`); await sleep(500); await apply(tab); }
  const own = gridLayout(2, 2, 196, 146, 1.6);
  const gp = { ...START.gridfinity, div_x: 1 }, box = { ...BOX_DEFAULTS, div_x: 2 };
  delete box.div_layout;
  await load({ mode: 'trays', tray: { ...START.trays, layout: own }, gridfinity: gp, box });
  const s = await save();
  check(j(s.tray.layout) === j(own), 'tray layout changed');
  check(s.gridfinity_layout === null && s.box.div_layout === null, 'bin or box layout not null');
  check(s.photo.tools.length === 0 && s.photo.quad === null && Object.values(s.photo.placed).every(v => v === null), `photo data ${j(s.photo)}`);
  await load({ mode: 'trays', gridfinity_layout: { dir: 'v', cuts: [0.5], kids: [{}] }, box: { div_layout: 'junk' }, photo: 'junk' });
  const d = await save();
  check(d.gridfinity_layout === null && d.box.div_layout === null && d.photo.tools.length === 0, 'damaged layout not dropped');
});

await test(47, 'replacing a photo needs confirmation and clears outlines', async () => {
  await fresh('trays'); await openDialog('trays'); await upload(await png()); await calibrate();
  await page.click('#ph-step-corners'); await page.fill('#ph-cam', '500'); await page.click('#ph-step-tools');
  await outline(rectPx(200, 200, 200, 40));
  const state = async () => { const s = await save(); return j(s.photo); };
  await closeDialog(); const before = await state(); await openDialog('trays');
  accept = false; let n = dialogs.length;
  await upload(await png(900, 700));
  check(dialogs.length === n + 1, 'no confirmation');
  await closeDialog(); check(await state() === before, 'cancel changed the marks'); await openDialog('trays');
  check(await page.getAttribute('#ph-canvas', 'width') === '1000', 'cancel replaced the photo');
  accept = true; n = dialogs.length;
  await upload(await png(900, 700));
  check(dialogs.length === n + 1, 'no confirmation the second time');
  check(await page.getAttribute('#ph-canvas', 'width') === '900', 'new photo not shown');
  await closeDialog();
  const p = (await save()).photo;
  check(p.quad === null && p.camZ === null && p.tools.length === 0, `not cleared ${j(p)}`);
});

await test(48, 'same-size photo keeps outlines after session load', async () => {
  await setup('trays', [T('a', 40, 20)], {}, { camZ: 500 });
  await openDialog('trays');
  let n = dialogs.length;
  await upload(await png(1000, 800));
  check(dialogs.length === n, 'asked for confirmation on the same size');
  await closeDialog();
  let p = (await save()).photo;
  check(p.tools.length === 1 && j(p.quad) === j(QUAD) && p.camZ === 500, `marks lost ${j(p)}`);
  await setup('trays', [T('a', 40, 20)]);
  await openDialog('trays');
  accept = false; n = dialogs.length;
  await upload(await png(900, 800));
  check(dialogs.length === n + 1, 'different size did not ask');
  await closeDialog();
  p = (await save()).photo;
  check(p.tools.length === 1, 'marks lost after cancel');
});

await test(49, 'layout applies before the geometry engine loads', async () => {
  for (const tab of ['trays', 'boxes']) {
    let release;
    const gate = new Promise(r => { release = r; });
    const hold = async route => { await gate; await route.continue(); };
    await page.route('**/deps/manifold-3d/**', hold);
    try {
      await page.goto('about:blank');
      await page.goto(`${app.origin}/#${tab}`);
      await page.waitForFunction(() => document.getElementById('stats').textContent.includes('rebuild='), null, { timeout: 30000 });
      await load({ mode: tab, photo: photo([T('a', 60, 20), T('b', 60, 20)]), ...settings(tab, START[tab]) });
      const m = await apply(tab);
      check(count((await read(tab)).layout) === 2, `${tab}: layout not applied "${m}"`);
      check(/Loading the geometry engine/.test(await stats()), `${tab}: no waiting note`);
      release();
      await page.waitForFunction(() => !/Loading the geometry/.test(document.getElementById('stats').textContent), null, { timeout: 30000 });
      const t = await stats();
      check(tab === 'trays' ? /2 compartments/.test(t) : /mm outside/.test(t), `${tab}: model not built "${t}"`);
    } finally { release(); await page.unroute('**/deps/manifold-3d/**', hold); }
  }
});

if (app.errors.length) { fail++; console.error('  ✗ page errors:', [...new Set(app.errors)].slice(0, 5)); }
await app.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
