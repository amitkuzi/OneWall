// Photo fit — per-tab geometry (docs/photo-fit/test-plan.md, integration rows)
// Run: node tests/photofit-tabs.test.mjs
//   Tray and box solids need manifold-3d (MANIFOLD_JS or an installed package).
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { fitTab } from '../assets/photofit-tabs.js';
import { TRAY_DEFAULTS, gridLayout, planLayout, planTray, buildTray, meshVolume } from '../assets/tray.js';
import { buildBin, footprint, manifoldReport } from '../assets/gridfinity.js';
import { BOX_DEFAULTS, planBox, buildBox } from '../assets/box.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.error('  ✗', msg); }
};
const near = (a, b, eps = 0.01) => Math.abs(a - b) <= eps;

let MF = null;
try {
  const url = process.env.MANIFOLD_JS ? pathToFileURL(process.env.MANIFOLD_JS).href : 'manifold-3d';
  MF = await (await import(url)).default();
  MF.setup();
} catch { console.error('  ✗ manifold-3d is needed for [PHOTO-TP-22, 25, 33]'); fail++; }

const closed = ({ i }) => manifoldReport({ indices: i }).ok;
const tool = (name, w, d, h = 10) => ({ name, w, d, h });
const TOOLS = [tool('a', 90, 20), tool('b', 60, 30), tool('c', 45, 45), tool('d', 70, 15), tool('e', 30, 25)];
const binState = { part: 'bin', style: 'normal', units_x: 1, units_y: 1, height_units: 3, leg_mult: 1,
  wall_t: 1.2, floor_t: 1, lip: true, div_x: 0, div_y: 0, div_t: 0.6, corner_r: 4 };
const holds = (w, d, q) => (q.w <= w + 1e-6 && q.d <= d + 1e-6) || (q.d <= w + 1e-6 && q.w <= d + 1e-6);
// is there a one-to-one choice of cells for the tools?
const match = (tools, cells, fits, used = new Set(), k = 0) => k === tools.length
  || cells.some((c, j) => !used.has(j) && fits(c, tools[k]) && (used.add(j), match(tools, cells, fits, used, k + 1) || !used.delete(j)));

if (MF) {
  console.log('1. trays');
  const r = fitTab('trays', { ...TRAY_DEFAULTS }, TOOLS, { resize: true });
  const res = ['builtin', 'removable'].map(dividers => {
    const b = buildTray({ ...TRAY_DEFAULTS, ...r.set, dividers }, r.layout, MF);
    return { ok: b.parts.every(p => closed(p) && meshVolume(p) > 0), n: b.parts.length, cells: b.plan.cells.length };
  });
  ok(r.ok && res.every(x => x.ok && x.cells === 5) && res[1].n > res[0].n,
    `[PHOTO-TP-22] tray parts closed for both divider styles (${res.map(x => `${x.n} parts, ${x.cells} cells`)})`);
}

console.log('2. bins');
{
  const four = TOOLS.slice(0, 4);
  const r = fitTab('gridfinity', binState, four, { resize: true });
  const state = { ...binState, ...r.set };
  const iw = footprint(state.units_x) - 2 * state.wall_t, id = footprint(state.units_y) - 2 * state.wall_t;
  const { cells, divs } = planLayout(r.layout, iw, id, state.div_t);
  const bare = buildBin({ ...state, divs: null }), full = buildBin({ ...state, divs });
  const nv = bare.positions.length, ni = bare.indices.length;
  const extraV = (full.positions.length - nv) / 24, extraI = (full.indices.length - ni) / 36;
  let atPlace = extraV === divs.length && extraI === divs.length, solid = atPlace;
  divs.forEach((v, k) => {
    if (!atPlace) return;
    const P = full.positions.slice(nv + 24 * k, nv + 24 * (k + 1));
    const axis = i => { const a = Array.from({ length: 8 }, (_, j) => P[3 * j + i]); return [Math.min(...a), Math.max(...a)]; };
    const [across, along] = v.dir === 'v' ? [axis(0), axis(1)] : [axis(1), axis(0)];
    atPlace = near(across[0], v.c - state.div_t / 2) && near(across[1], v.c + state.div_t / 2) && along[0] <= v.a0 && along[1] >= v.a1;
    const indices = Array.from(full.indices.slice(ni + 36 * k, ni + 36 * (k + 1)), x => x - nv / 3 - 8 * k);
    solid = solid && indices.every(x => x >= 0 && x < 8) && manifoldReport({ indices }).ok;
  });
  const half = u => near(u * 2, Math.round(u * 2), 1e-9);
  ok(r.ok && half(state.units_x) && half(state.units_y) && cells.length === 4 && atPlace && solid,
    `[PHOTO-TP-23] bin dividers at layout positions and closed (${state.units_x}x${state.units_y} units, ${divs.length} dividers)`);
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const lite = { ...state, style: 'lite' };
  ok(same(full.positions.slice(0, nv), bare.positions) && same(full.indices.slice(0, ni), bare.indices)
     && same(buildBin({ ...lite, divs }).positions, buildBin(lite).positions)
     && same(buildBin({ ...lite, divs }).indices, buildBin(lite).indices),
    '[PHOTO-TP-24] bin body, feet and lip identical without dividers');

  // [PHOTO-TP-46] the opening is measured on the mesh, by casting rays from the middle
  const rays = mesh => {
    const P = mesh.positions, I = mesh.indices;
    return (z, dx, dy) => {
      let best = Infinity;
      for (let t = 0; t < I.length; t += 3) {
        const [a, b, c] = [0, 1, 2].map(k => [P[3 * I[t + k]], P[3 * I[t + k] + 1], P[3 * I[t + k] + 2]]);
        const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const p = [dy * e2[2], -dx * e2[2], dx * e2[1] - dy * e2[0]];
        const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
        if (Math.abs(det) < 1e-12) continue;
        const s = [-a[0], -a[1], z - a[2]];
        const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
        const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
        const v = (dx * q[0] + dy * q[1]) / det, l = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
        if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9 && l > 1e-6 && l < best) best = l;
      }
      return best;
    };
  };
  const notes = [];
  let allPass = true;
  for (const [name, tools, units] of [
    ['mixed', [tool('a', 50, 18), tool('b', 30, 30), tool('c', 25, 12)], 2],
    ['one big', [tool('big', 2 * 42 - 0.5 - 2.4 - 3, 2 * 42 - 0.5 - 2.4 - 3)], 2],
    ['rows', [tool('r1', 75, 10), tool('r2', 75, 10), tool('r3', 75, 10), tool('r4', 75, 10)], 2]]) {
    const start = { ...binState, units_x: units, units_y: units, height_units: 4 };
    const f = fitTab('gridfinity', start, tools, { clear: 0, resize: false });
    const res = f.ok ? f : fitTab('gridfinity', start, tools, { clear: 0, resize: true });
    const st = { ...start, ...res.set };
    const w = footprint(st.units_x) - 2 * st.wall_t, d = footprint(st.units_y) - 2 * st.wall_t;
    const plan = planLayout(res.layout, w, d, st.wall_t);
    const mesh = buildBin({ ...st, divs: null }), ray = rays(mesh);
    const zs = [];
    for (let z = mesh.height - 5; z < mesh.height; z += 0.1) zs.push(z + 0.003);
    const ox = Math.min(...zs.map(z => Math.min(ray(z, 1, 0), ray(z, -1, 0))));
    const oy = Math.min(...zs.map(z => Math.min(ray(z, 0, 1), ray(z, 0, -1))));
    const inside = (x, y) => { const l = Math.hypot(x, y); return zs.every(z => ray(z, x / l, y / l) >= l - 0.01); };
    // room for the tool in this compartment, under the opening
    const fits = (c, q) => [[q.w, q.d], [q.d, q.w]].some(([a, b]) => {
      const x0 = Math.max(c.x0, -ox), x1 = Math.min(c.x1, ox), y0 = Math.max(c.y0, -oy), y1 = Math.min(c.y1, oy);
      if (x1 - x0 < a - 0.01 || y1 - y0 < b - 0.01) return false;
      const x = Math.min(x1 - a / 2, Math.max(x0 + a / 2, 0)), y = Math.min(y1 - b / 2, Math.max(y0 + b / 2, 0));
      return [-1, 1].every(i => [-1, 1].every(j => inside(x + i * a / 2, y + j * b / 2)));
    });
    const got = res.ok && match(tools, plan.cells, fits);
    if (process.env.PF_DEBUG) console.log(name, st.units_x, st.units_y, w, d, ox, oy, res.clear, tools[0].w, plan.cells);
    notes.push(`${name} ${got ? 'fits' : 'BLOCKED'}`);
    allPass &&= got;
  }
  ok(allPass, `[PHOTO-TP-46] every tool passes the lip at clearance 0 (${notes.join(', ')})`);
}

if (MF) {
  console.log('3. boxes');
  const res = [];
  for (const tub of ['none', 'same']) {
    const r = fitTab('boxes', { ...BOX_DEFAULTS, tub }, TOOLS.slice(0, 4), { resize: true });
    const state = { ...BOX_DEFAULTS, tub, ...r.set, div_layout: r.layout };
    const plan = planBox(state);
    const room = tub === 'none' ? { w: plan.iw, d: plan.id, cx: 0, cy: 0, z: plan.zFloor }
      : { w: plan.tub.w - 2 * plan.tub.wall, d: plan.tub.d - 2 * plan.tub.wall,
          cx: (plan.tub.x0 + plan.tub.x1) / 2, cy: (plan.tub.y0 + plan.tub.y1) / 2, z: plan.tub.zb + plan.tub.floor };
    const { cells, divs } = planLayout(r.layout, room.w, room.d, state.div_t);
    const positions = divs.length === plan.dividers.free.length && divs.every(v => plan.dividers.free.some(f => f.dir === v.dir
      && near(f.c, v.c + (v.dir === 'v' ? room.cx : room.cy)) && near(f.a0, v.a0 + (v.dir === 'v' ? room.cy : room.cx))
      && near(f.a1, v.a1 + (v.dir === 'v' ? room.cy : room.cx))));
    const built = buildBox(state, MF);
    const solids = built.parts.map(p => { const m = new MF.Mesh({ numProp: 3, vertProperties: Float32Array.from(p.p), triVerts: Uint32Array.from(p.i) }); m.merge(); return new MF.Manifold(m); });
    const holder = solids[built.parts.findIndex(p => tub === 'none' ? p.kind === 'body' : p.kind === 'tub')];
    const filled = (x, y) => holder.intersect(MF.Manifold.cube([0.2, 0.2, 0.2], true).translate([x + room.cx, y + room.cy, room.z + 1])).volume() > 0.004;
    const walls = divs.every(v => { const m = (v.a0 + v.a1) / 2; return v.dir === 'v' ? filled(v.c, m) : filled(m, v.c); });
    const open = cells.every(c => !filled((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2));
    const shut = built.parts.every(closed) && solids.every(s => s.volume() > 0);
    res.push({ tub, ok: r.ok && positions && walls && open && shut && cells.length === 4, detail: `${tub}: pos ${positions} walls ${walls} open ${open} closed ${shut}` });
  }
  ok(res.every(x => x.ok), `[PHOTO-TP-25] box with and without tub closed and matching (${res.map(x => x.detail).join('; ')})`);

  // the defaults became thinner later (docs/thin-defaults): the thicknesses of 0.5.0 are given here
  console.log('4. models are those of 0.5.0 (commit e22d790)');
  const hash = parts => {
    const s = createHash('sha256');
    for (const [p, i] of parts) { s.update(Buffer.from(Float64Array.from(p).buffer)); s.update(Buffer.from(Uint32Array.from(i).buffer)); }
    return s.digest('hex').slice(0, 16);
  };
  const t = { ...TRAY_DEFAULTS, wall: 2, floor: 1.6, div_t: 1.6 }, oldBox = { wall: 3, floor: 3, div_t: 1.6, tub_wall: 1.2, tub_floor: 1.2 }, L = gridLayout(3, 2, t.width - 2 * t.wall, t.depth - 2 * t.wall, t.div_t);
  const bin = a => { const r = buildBin({ wall_t: 1.2, floor_t: 1, ...a }); return hash([[r.positions, r.indices]]); };
  const bx = a => hash(buildBox({ ...oldBox, ...a }, MF).parts.map(q => [q.p, q.i]));
  const got = {
    tray: hash(buildTray(t, L, MF).parts.map(q => [q.p, q.i])), bin: bin(),
    appBin: bin({ wall_t: 1.2, lip: true, height_units: 3, spacing: 2.2, layer_step: 1.4 }),
    box: bx({}), boxTub: bx({ tub: 'same' }),
  };
  // generated once from `git show e22d790:assets/{tray,gridfinity,box,fillet}.js` with manifold-3d 3.5.4
  const WANT = { tray: '98ee2dbc92b276cb', bin: '347f4e6469af7872', appBin: '77f441dfe7473933', box: '933a6afff09f8bc1', boxTub: 'cb96ba29b0722314' };
  const off = Object.keys(WANT).filter(k => got[k] !== WANT[k]);
  ok(!off.length && planTray(t, L).cells.length === 6, `[PHOTO-TP-33] default meshes identical to 0.5.0 (${off.join(', ') || 'all match'})`);
}

console.log('5. messages');
{
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const src = html.match(/const PHOTO_TEXT = (\{[\s\S]*?\n\});/)[1];
  const TEXT = new Function(`return ${src}`)();
  const code = html.slice(html.indexOf('const phText ='), html.indexOf('//  SESSION — save / load'));
  const used = new Set([...code.matchAll(/phText\(([^()]*(?:\([^()]*\))?[^()]*)\)/g)].flatMap(m => [...m[1].split(',')[0].replace(/[=!]==\s*'\w+'/g, '').matchAll(/'(\w+)'/g)].map(x => x[1])));
  // keys that reach phText through a variable: calibration errors and fitTab reasons
  ['size', 'shape', 'small', 'setCorners', 'none', 'many', 'limit', 'noFit', 'boxHigh'].forEach(k => used.add(k));
  const missing = [...used].filter(k => !(TEXT[k]?.[0]?.trim() && /[֐-׿]/.test(TEXT[k]?.[1] || '')));
  // a message written straight into the dialog would bypass the table
  const literal = [...code.matchAll(/phSay\(\s*['"`]([^'"`]+)['"`]/g)].map(m => m[1]);
  ok(used.size > 20 && !missing.length && !literal.length,
    `[PHOTO-TP-50] photo dialog messages have English and Hebrew (${used.size} keys, missing: ${[...missing, ...literal].join(', ') || 'none'})`);
}

// round inside corners: a tool filling its compartment must clear them
{
  const st = { ...TRAY_DEFAULTS, corner_r: 30 }, r = fitTab('trays', st, [{ name: 'a', w: 100, d: 60, h: 10 }], { clear: 0, resize: true });
  const ri = 30 - st.wall, { w, d } = r.cells[0], slack = Math.min(Math.max(w, d) - 100, Math.min(w, d) - 60) / 2;
  ok(r.ok && Math.SQRT2 * (ri - slack) <= ri + 1e-6, 'round tray corners are kept clear of the tools at clearance 0');
  // 230 × 60 and 60 × 60: end to end is smaller in area, but does not fit a 240 mm bed
  const tools = [{ name: 'a', w: 230, d: 60, h: 9 }, { name: 'b', w: 60, d: 60, h: 9 }], bed = { w: 240, d: 240 };
  const free = fitTab('trays', TRAY_DEFAULTS, tools, { resize: true }), onBed = fitTab('trays', TRAY_DEFAULTS, tools, { resize: true, bed });
  ok(Math.max(free.set.width, free.set.depth) > 240 && Math.max(onBed.set.width, onBed.set.depth) <= 240, 'a size that fits the bed is preferred');
}

// found by the code review of 2026-12-28
{
  const one = (w, d, h) => [{ name: 'a', w, d, h }];
  const tiny = fitTab('boxes', BOX_DEFAULTS, one(20, 8, 8), { resize: true });
  const p = planBox({ ...BOX_DEFAULTS, ...tiny.set, div_layout: null });
  ok(tiny.ok && !p.warnings.some(w => /screw hinge needs|wider than the straight part/.test(w)), `a box for one small tool still has room for its hinge and latch (${p.iw.toFixed(0)}×${p.id.toFixed(0)})`);
  const pad = { ...BOX_DEFAULTS, width: 100, depth: 80, height: 40, wall: 1.6, pattern: 'none', magnet_h: 5 };
  const stands = planBox(pad).closures[0].latch.pad;
  ok(stands > 3 && !fitTab('boxes', pad, one(94, 74, 10)).ok && fitTab('boxes', pad, one(100 - 2 * stands - 0.1, 80 - 2 * stands - 0.1, 10)).ok, 'tools keep clear of the pad behind a wall magnet');
  const odd = { ...TRAY_DEFAULTS, width: 20, depth: 200, corner_r: 30 }, r = fitTab('trays', odd, one(150, 100, 5), { clear: 0, resize: true });
  const ri = planTray({ ...odd, ...r.set }).ri;
  ok(r.ok && r.clear >= ri * (1 - Math.SQRT1_2) - 1e-6, 'corner clearance follows the size that results');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
