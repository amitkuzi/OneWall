// Thin defaults in a real browser (docs/thin-defaults/task.md, e2e rows)
// Run: node tests/thin-defaults.e2e.mjs   needs APP_DEPS and Playwright, see photo-fit.harness.mjs
import { readFile } from 'node:fs/promises';
import { startApp } from './photo-fit.harness.mjs';
const app = await startApp({ viewport: { width: 1000, height: 800 } }), page = app.page;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.error('  ✗ ' + m); } };
const save = async () => {
  const dl = page.waitForEvent('download');
  await page.evaluate(() => document.getElementById('mi-save').click());
  return JSON.parse(await readFile(await (await dl).path(), 'utf8'));
};
const load = async data => {
  const chooser = page.waitForEvent('filechooser');
  await page.evaluate(() => document.getElementById('mi-load').click());
  await (await chooser).setFiles({ name: 's.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'svase_session', version: 1, ...data })) });
  await page.waitForTimeout(900);
};
// lil-gui rows by folder and name; hidden folders work the same
const row = (folder, name) => `(() => { const f = [...document.querySelectorAll('.lil-gui')].find(g => g.querySelector(':scope > .title')?.textContent === ${JSON.stringify(folder)});
  return [...f.querySelectorAll('.controller')].find(c => c.querySelector('.name').textContent === ${JSON.stringify(name)}); })()`;
const get = (folder, name) => page.evaluate(`+${row(folder, name)}.querySelector('input').value`);
const set = (folder, name, v) => page.evaluate(`(() => { const i = ${row(folder, name)}.querySelector('input'); i.value = '${v}'; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('blur')); })()`);
const choose = (folder, name, label) => page.evaluate(`(() => { const s = ${row(folder, name)}.querySelector('select'); s.selectedIndex = [...s.options].findIndex(o => o.textContent.startsWith(${JSON.stringify(label)})); s.dispatchEvent(new Event('change')); })()`);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

try {
  await app.open('trays');
  const s = await save();
  ok(same([s.tray.wall, s.tray.floor, s.tray.div_t], [0.8, 0.8, 0.6]) && same([s.gridfinity.wall_t, s.gridfinity.div_t], [0.8, 0.6])
     && same([s.box.wall, s.box.floor, s.box.div_t, s.box.tub_wall, s.box.tub_floor], [2, 0.8, 0.6, 0.8, 0.8])
     && same([s.container.wall, s.container.floor_t, s.fins.vase_wall], [2, 1.2, 0.8]), '[THIN-TP-2] a fresh page starts with the thin defaults');
  const tray = async () => [await get('Size (outside, mm)', 'Wall'), await get('Size (outside, mm)', 'Floor'), (await save()).tray.div_t];
  ok(same(await tray(), [0.8, 0.8, 0.6]), '[THIN-TP-2] and the sliders show them');
  const kind = l => page.evaluate(`(() => { const s = [...document.querySelectorAll('.controller select')].find(s => [...s.options].some(o => o.textContent.startsWith('Removable —'))); s.selectedIndex = [...s.options].findIndex(o => o.textContent.startsWith('${l}')); s.dispatchEvent(new Event('change')); })()`);
  await kind('Removable'); const a = await tray(); await page.waitForTimeout(500);
  const line = await page.textContent('#stats');
  await kind('Built-in'); const b = await tray();
  ok(same(a, [2, 1.8, 1.6]) && same(b, [0.8, 0.8, 0.6]) && !/⚠/.test(line), `[THIN-TP-2] removable dividers and back: ${j(a)} ${j(b)}`);
  await set('Size (outside, mm)', 'Wall', 1.4); await kind('Removable'); const c = await tray(); await kind('Built-in'); const d = await tray();
  ok(same(c, [1.4, 1.8, 1.6]) && same(d, [1.4, 0.8, 0.6]), `[THIN-TP-2] a wall set by hand stays: ${j(c)} ${j(d)}`);
  const box = async () => { const x = (await save()).box; return [x.tub_wall, x.div_t]; };
  const got = [];
  for (const m of ['TPU', 'PEBA', 'Same', 'TPU', 'No tub']) { await choose('Inner tub', 'Tub material', m); got.push(await box()); }
  ok(same(got.map(g => g[1]), [1.6, 1.6, 0.6, 1.6, 0.6]) && same(got.slice(0, 3).map(g => g[0]), [1.6, 1.6, 0.8]), `[THIN-TP-2] tub materials: ${j(got)}`);
  await load({ mode: 'boxes', box: { ...s.box, div_t: 1 } });
  await choose('Inner tub', 'Tub material', 'TPU');
  ok((await box())[1] === 1, '[THIN-TP-2] a divider thickness set by hand stays');

  // ribs and patterns bring their wall with them, visibly, and let go of it
  await load({ mode: 'gridfinity', gridfinity: s.gridfinity, container: s.container });
  const wall = async () => (await save()).gridfinity.wall_t, seen = [];
  await set('Bin', 'Spiral ribs', 24); seen.push(await wall());
  await set('Bin', 'Rib depth', 1); seen.push(await wall());
  await set('Bin', 'Wall (mm)', 1); seen.push(await wall()); await page.waitForTimeout(500);
  const warned = /ribs leave 0.0 mm|החריצים משאירים 0.0/.test(await page.textContent('#stats'));
  await set('Bin', 'Rib depth', 0.4); seen.push(await wall()); await set('Bin', 'Spiral ribs', 0); seen.push(await wall());
  ok(same(seen, [1.2, 1.8, 1, 1.2, 0.8]) && warned, `[THIN-TP-9] the bin's wall follows the ribs, can be set thinner with a warning: ${j(seen)}`);

  // a session of 0.5.0: no gridfinity.div_t, no box.floor
  const old = structuredClone(s);
  delete old.photo; delete old.gridfinity_layout; delete old.gridfinity.div_t; delete old.box.floor; delete old.box.div_layout;
  Object.assign(old.tray, { wall: 2, floor: 1.6, div_t: 1.6 }); Object.assign(old.gridfinity, { wall_t: 1.2, div_x: 1, div_y: 1 });
  Object.assign(old.box, { wall: 3, div_t: 1.6, tub: 'same', tub_wall: 1.2, tub_floor: 1.2 }); Object.assign(old.container, { wall: 2.4, floor_t: 3 }); old.fins.vase_wall = 1.2;
  await load({ ...old, mode: 'boxes' });
  const t = await save();
  ok(same([t.tray.wall, t.tray.floor, t.tray.div_t, t.gridfinity.wall_t, t.gridfinity.div_t, t.box.wall, t.box.floor, t.box.div_t, t.box.tub_wall, t.box.tub_floor, t.container.wall, t.container.floor_t, t.fins.vase_wall],
          [2, 1.6, 1.6, 1.2, 1.2, 3, 3, 1.6, 1.2, 1.2, 2.4, 3, 1.2]), '[THIN-TP-4] a 0.5.0 session keeps its thicknesses');
  ok(!app.errors.length, `no page errors ${app.errors.join('; ')}`);
} catch (e) { fail++; console.error('  ✗ threw: ' + e.message.split('\n').slice(0, 4).join(' ')); }
function j(v) { return JSON.stringify(v); }
console.log(`\n${pass} passed, ${fail} failed`);
await app.close();
process.exit(fail ? 1 : 0);
