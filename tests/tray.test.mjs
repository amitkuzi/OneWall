// Tray Studio — layout tree, plan and (when manifold-3d is available) geometry
// Run: node tests/tray.test.mjs
//   Geometry checks need manifold-3d: `npm i manifold-3d` next to the repo, or
//   point MANIFOLD_JS at its manifold.js. Without it they are skipped.
import { pathToFileURL } from 'node:url';
import {
  TRAY_DEFAULTS, MIN_CELL, equalCuts, gridLayout, splitCell, removeDivider,
  mergeCell, setCut, planTray, buildTray, printLayout, meshVolume,
} from '../assets/tray.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.error('  ✗', msg); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

// every directed edge once, with its reverse once
function openEdges({ i }) {
  const dir = new Map();
  for (let t = 0; t < i.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const k = i[t + e] + '>' + i[t + (e + 1) % 3];
      dir.set(k, (dir.get(k) || 0) + 1);
    }
  let bad = 0;
  for (const [k, n] of dir) {
    const [a, b] = k.split('>');
    if (n !== 1 || dir.get(b + '>' + a) !== 1) bad++;
  }
  return bad;
}

console.log('1. layout tree');
{
  const cuts = equalCuts(3, 100, 2);
  const c = (100 - 2 * 2) / 3;
  ok(near(cuts[0] * 100, c + 1) && near(cuts[1] * 100, 2 * c + 3), 'equal cuts leave equal clear cells');

  let L = splitCell({}, [], 'v');
  ok(L.dir === 'v' && L.cuts.length === 1 && L.kids.length === 2, 'split the open tray in two');
  L = splitCell(L, [1], 'v');
  ok(L.cuts.length === 2 && L.kids.length === 3 && near(L.cuts[1], 0.75), 'same-direction split adds a cut to the parent');
  L = splitCell(L, [0], 'h');
  ok(L.kids[0].dir === 'h' && L.kids[0].kids.length === 2, 'cross split nests a node');
  const m = mergeCell(L, [0, 1]);
  ok(Object.keys(m.kids[0]).length === 0, 'merging the last cell of a node collapses it to a leaf');
  const r = removeDivider(L, [], 1);
  ok(r.cuts.length === 1 && Object.keys(r.kids[1]).length === 0, 'removing a divider merges its two sides');
  const keep = removeDivider(L, [], 0);
  ok(keep.cuts.length === 1 && keep.kids[0].dir === 'h', 'the merged side keeps the subdivided side\'s dividers');
  const g = gridLayout(3, 2, 100, 60, 2);
  const rows = removeDivider(g, [], 0);
  ok(rows.dir === 'v' && rows.cuts.length === 2, 'removing the row divider of a grid keeps the column dividers');
  ok(Object.keys(removeDivider({ dir: 'v', cuts: [0.5], kids: [{}, {}] }, [], 0)).length === 0, 'removing the only divider gives an open tray');
  ok(setCut(L, [], 0, 0.3).cuts[0] === 0.3 && L.cuts[0] === 0.5, 'setCut does not mutate its input');
}

console.log('2. plan');
{
  const o = { ...TRAY_DEFAULTS };
  const iw = o.width - 2 * o.wall, id = o.depth - 2 * o.wall;
  const L = gridLayout(3, 2, iw, id, o.div_t);
  const p = planTray(o, L);
  ok(p.cells.length === 6, '3×2 grid → 6 compartments');
  ok(p.divs.length === 1 + 2 * 2, '1 full row divider + 2 per row');
  const ws = p.cells.map(c => c.w), ds = p.cells.map(c => c.d);
  ok(ws.every(w => near(w, ws[0], 1e-6)) && ds.every(d => near(d, ds[0], 1e-6)), 'grid cells are equal');
  const area = p.cells.reduce((s, c) => s + c.w * c.d, 0);
  const divArea = p.divs.reduce((s, d) => s + p.t * (d.a1 - d.a0), 0);
  ok(near(area + divArea, iw * id, 1e-6), 'cells + dividers tile the interior exactly');
  ok(p.divs.filter(d => d.dir === 'h').every(d => d.ends[0] === 'wall' && d.ends[1] === 'wall'), 'full divider meets both walls');
  ok(p.divs.filter(d => d.dir === 'v').every(d => d.ends.includes('div') && d.ends.includes('wall')), 'row dividers end on a wall and a T');
  ok(near(p.zTop, o.height - o.rim_gap), 'dividers stop rim_gap below the rim');
  const lid = planTray({ ...o, lid: true, rim_gap: 0 }, L);
  ok(lid.zTop <= o.height - o.lid_lip - 0.4 + 1e-9, 'dividers clear the lid lip');
  const st = planTray({ ...o, stack: true, rim_gap: 0 }, L);
  ok(st.zTop <= o.height - st.stackH - 0.4 + 1e-9 && near(st.zFloor, st.stackH + o.floor), 'stackable: foot under the floor, dividers clear the next foot');
  const rm = planTray({ ...o, wall: 2, dividers: 'removable', floor: 1 }, L);
  ok(rm.floor >= rm.trackD + 0.8 && rm.warnings.length > 0, 'removable raises a thin floor under the tracks (and says so)');
  ok(rm.plates.length === p.divs.length, 'one plate per divider');
  const full = rm.plates.find(pl => pl.div.dir === 'h');
  ok(near(full.len, rm.iw + 2 * (rm.slotD - rm.fit)), 'a wall-to-wall plate reaches into both slots, less the fit');
  const tee = rm.plates.find(pl => pl.div.dir === 'v');
  ok(near(tee.len, tee.div.a1 - tee.div.a0 + (rm.slotD - rm.fit) - rm.fit), 'a T-joint plate stops fit short of its neighbour');
  ok(rm.wall - rm.slotD >= 1 - 1e-9, 'wall slots leave ≥ 1 mm of wall');
  const d0 = p.divs[0];
  ok(d0.lo < d0.c && d0.c < d0.hi, 'divider drag range contains its position');
  const tiny = planTray(o, { dir: 'v', cuts: [0.01, 0.5], kids: [{}, {}, {}] });
  ok(tiny.warnings.some(w => w.includes(`${MIN_CELL} mm`)), 'a sliver compartment is flagged');
}

console.log('3. geometry');
let MF = null;
try {
  const mod = process.env.MANIFOLD_JS
    ? await import(pathToFileURL(process.env.MANIFOLD_JS).href)
    : await import('manifold-3d');
  MF = await mod.default();
  MF.setup();
} catch { console.log('  – manifold-3d not available, geometry checks skipped'); }
if (MF) {
  const o = { ...TRAY_DEFAULTS };
  const iw = o.width - 2 * o.wall, id = o.depth - 2 * o.wall;
  const L = gridLayout(3, 2, iw, id, o.div_t);
  const open = buildTray(o, {}, MF);
  const b = buildTray(o, L, MF);
  ok(open.parts.length === 1 && b.parts.length === 1, 'built-in dividers: one part');
  ok(openEdges(b.parts[0]) === 0, 'tray is a closed solid');
  const vOpen = meshVolume(open.parts[0]), vDiv = meshVolume(b.parts[0]);
  const expect = b.plan.divs.reduce((s, d) => s + o.div_t * (d.a1 - d.a0), 0) * (b.plan.zTop - b.plan.zFloor);
  ok(near(vDiv - vOpen, expect, expect * 0.03), `dividers add their volume (${(vDiv - vOpen).toFixed(0)} ≈ ${expect.toFixed(0)} mm³)`);

  const r = buildTray({ ...o, dividers: 'removable', lid: true, stack: true }, L, MF);
  ok(r.parts.length === 2 + r.plan.plates.length, 'removable + lid: tray, lid and one plate per divider');
  ok(r.parts.every(pt => openEdges(pt) === 0 && meshVolume(pt) > 0), 'every part is a closed, outward solid');
  const tray = r.parts[0];
  const same = buildTray({ ...o, floor: r.plan.floor, lid: true, stack: true }, {}, MF).parts[0];
  ok(meshVolume(tray) < meshVolume(same), 'tracks and slots remove material (same floor)');
  const plate = r.parts.find(pt => pt.kind === 'plate'), pl0 = r.plan.plates[0];
  const vPl = pl0.len * pl0.h * pl0.t;
  ok(near(meshVolume(plate), vPl, vPl * 0.01), `plate volume = length × height × thickness (${vPl.toFixed(0)} mm³)`);

  const lay = printLayout(r.parts, 220);
  ok(lay.parts.every(pt => Math.min(...pt.p.filter((_, k) => k % 3 === 2)) > -1e-6), 'print layout: every part on the bed (z ≥ 0)');
  const lp = lay.parts.find(pt => pt.kind === 'plate');
  const zs = lp.p.filter((_, k) => k % 3 === 2);
  ok(near(Math.max(...zs), o.div_t, 1e-4), 'plates lie flat — their thickness is the print height');
  const lidL = lay.parts.find(pt => pt.kind === 'lid');
  const zl = lidL.p.filter((_, k) => k % 3 === 2);
  ok(near(Math.max(...zl), r.plan.lidT + r.plan.lidLip, 0.6), 'lid prints plate-down with its lip up');
  ok(lay.parts.every(pt => near(meshVolume(pt), meshVolume(r.parts.find(q => q.name === pt.name)), 1e-3 * meshVolume(pt))),
     'layout rotations keep every volume (and winding)');
  // no two parts overlap in plan view
  const bb = pt => { const x = pt.p.filter((_, k) => k % 3 === 0), y = pt.p.filter((_, k) => k % 3 === 1);
    return [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]; };
  const boxes = lay.parts.map(bb);
  let overlap = 0;
  for (let a = 0; a < boxes.length; a++) for (let c = a + 1; c < boxes.length; c++) {
    const A = boxes[a], B = boxes[c];
    if (A[0] < B[1] - 1e-6 && B[0] < A[1] - 1e-6 && A[2] < B[3] - 1e-6 && B[2] < A[3] - 1e-6) overlap++;
  }
  ok(overlap === 0, 'print layout parts do not overlap');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
