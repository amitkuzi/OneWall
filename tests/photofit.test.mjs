// Photo fit — maths (docs/photo-fit/test-plan.md, unit rows)
// Run: node tests/photofit.test.mjs
import {
  solveHomography, toMm, cameraOver, toolRect, needOf, packFree, expand, packInto, unplaced,
  sanitizePhoto, sanitizeLayout,
} from '../assets/photofit.js';
import { planLayout } from '../assets/tray.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.error('  ✗', msg); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ── Synthetic camera ────────────────────────────────────────
// World: mat x right, y down, `up` = height above the mat.
const IW = 3000, IH = 2000, F = 0.72 * IW, CZ = 420;
function camera({ tx = 0, ty = 0, roll = 0, at = [140, 100] } = {}) {
  const rot = ([x, y, z]) => {                 // applied to the camera's axes
    let a = tx * Math.PI / 180;
    [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
    a = ty * Math.PI / 180;
    [x, z] = [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
    a = roll * Math.PI / 180;
    return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
  };
  const right = rot([1, 0, 0]), down = rot([0, 1, 0]), fwd = rot([0, 0, -1]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return (x, y, up = 0) => {
    const v = [x - at[0], y - at[1], up - CZ];
    return [IW / 2 + F * dot(v, right) / dot(v, fwd), IH / 2 + F * dot(v, down) / dot(v, fwd)];
  };
}
const RW = 280, RH = 200;
const cornersOf = P => [P(0, 0), P(RW, 0), P(RW, RH), P(0, RH)];
const solve = P => solveHomography(cornersOf(P), RW, RH, IW, IH);
const hull = pts => {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = q => { const r = []; for (const p of q) { while (r.length > 1 && c(r[r.length - 2], r[r.length - 1], p) <= 0) r.pop(); r.push(p); } r.pop(); return r; };
  return [...half(s), ...half([...s].reverse())];
};

console.log('1. calibration');
{
  const P = camera({ tx: 30 }), r = solve(P);
  const lens = [];
  for (const [a, b] of [[[20, 30], [170, 30]], [[60, 40], [150, 160]], [[300, 210], [450, 210]], [[-120, -40], [-120, 110]]]) {
    const A = toMm(r.H, P(...a)), B = toMm(r.H, P(...b));
    lens.push(Math.hypot(B[0] - A[0], B[1] - A[1]));
  }
  ok(lens.every(l => l >= 149.25 && l <= 150.75), `[PHOTO-TP-3] second length within 0.5 percent under tilt (${lens.map(l => l.toFixed(3))})`);

  const q = cornersOf(camera());
  const bad = [0, -5, NaN, Infinity, 'abc'].flatMap(v => [solveHomography(q, v, 200, IW, IH), solveHomography(q, 280, v, IW, IH)]);
  ok(bad.every(x => x.error === 'size' && !x.H), '[PHOTO-TP-4] invalid sizes are refused');

  const sq = (x, y) => solveHomography(x, 100, 100, 1000, 1000).error;
  const crossed = [[100, 100], [900, 900], [900, 100], [100, 900]];
  const reflex = [[100, 100], [900, 100], [400, 400], [100, 900]];
  const line = [[100, 100], [500, 100], [900, 100], [500, 900]];
  ok([crossed, reflex, line].every(x => sq(x) === 'shape'), `[PHOTO-TP-5] crossed and non-convex quads are refused (${[crossed, reflex, line].map(x => sq(x))})`);
  const box = s => solveHomography([[0, 0], [s, 0], [s, s], [0, s]], 100, 100, 1000, 1000);
  ok(box(99).error === 'small' && !!box(101).H, '[PHOTO-TP-6] one percent area boundary');
}

console.log('2. camera and heights');
{
  const worst = { z: 0, xy: 0 };
  for (const tx of [0, 3, 15]) for (const ty of [0, -3, -15]) {
    if (Math.hypot(tx, ty) > 15.01) continue;
    const r = solve(camera({ tx, ty, roll: 7 })), c = cameraOver(r.H, IW, IH);
    worst.z = Math.max(worst.z, Math.abs(c.z - 420));
    worst.xy = Math.max(worst.xy, Math.hypot(c.x - 140, c.y - 100));
  }
  ok(worst.z <= 8.4 && worst.xy <= 8.4, `[PHOTO-TP-10] camera height within 2 percent (dz ${worst.z.toFixed(3)}, dxy ${worst.xy.toFixed(3)})`);

  const TILTS = [[0, 0], [3, 0], [0, -3], [15, 0], [0, 15], [-15, 0], [0, -15]];
  const PLACES = [[0, 0]];
  for (const dist of [75, 150]) for (let k = 0; k < 8; k++) PLACES.push([dist * Math.cos(k * Math.PI / 4), dist * Math.sin(k * Math.PI / 4)]);
  const run = (rots, surface, flat) => {
    const out = { wLo: Infinity, wHi: -Infinity, dLo: Infinity, dHi: -Infinity };
    for (const [tx, ty] of TILTS) {
      const P = camera({ tx, ty }), H = solve(P).H, cam = cameraOver(H, IW, IH);
      for (const [dx, dy] of PLACES) for (const deg of rots) {
        const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
        const pts = hull(surface.map(([u, v, up]) => P(140 + dx + u * c - v * s, 100 + dy + u * s + v * c, up)));
        const r = toolRect({ pts, h: 30, flat }, H, cam);
        out.wLo = Math.min(out.wLo, r.w); out.wHi = Math.max(out.wHi, r.w);
        out.dLo = Math.min(out.dLo, r.d); out.dHi = Math.max(out.dHi, r.d);
      }
    }
    return out;
  };
  const fmt = o => `w ${o.wLo.toFixed(2)}..${o.wHi.toFixed(2)}, d ${o.dLo.toFixed(2)}..${o.dHi.toFixed(2)}`;
  const box = [];
  for (const u of [-30, 30]) for (const v of [-20, 20]) for (const up of [0, 30]) box.push([u, v, up]);
  const b = run([0, 30, 90], box, true);
  ok(b.wLo >= 59.4 && b.wHi <= 60.6 && b.dLo >= 39.6 && b.dHi <= 40.4, `[PHOTO-TP-11] flat-topped tool within 1 percent anywhere (${fmt(b)})`);
  const cyl = [];
  for (const u of [-75, 75]) for (let k = 0; k < 180; k++) cyl.push([u, 15 * Math.cos(k * Math.PI / 90), 15 + 15 * Math.sin(k * Math.PI / 90)]);
  const y = run([0, 45, 90], cyl, false);
  ok(y.wLo >= 150 - 0.01 && y.wHi <= 165 && y.dLo >= 30 - 0.01 && y.dHi <= 34, `[PHOTO-TP-36] lying cylinder never undersized, at most 10 percent or 4 mm over (${fmt(y)})`);

  const P = camera(), H = solve(P).H;
  const pts = [P(100, 80), P(160, 80), P(160, 120), P(100, 120)];
  const raw = toolRect({ pts, h: 0 }, H, null);
  const cam = { x: 140, y: 100, z: 200 };
  const size = (h, flat, c = cam) => toolRect({ pts, h, flat }, H, c);
  const unc = r => near(r.w, raw.w, 1e-6) && near(r.d, raw.d, 1e-6);
  ok(near(raw.w, 60, 1e-6) && [false, true].every(flat => unc(size(30, flat, null)) && unc(size(0, flat))
      && !unc(size(179, flat)) && unc(size(180, flat)) && unc(size(300, flat))),
    '[PHOTO-TP-12] unknown camera and too-high tool are not corrected');
}

console.log('3. packing');
const randomNeeds = n => Array.from({ length: n }, (_, i) => ({ w: 20 + (i * 37) % 90, d: 12 + (i * 23) % 35 }));
const holds = (cell, q) => {
  const [w, d] = cell.rot ? [q.d, q.w] : [q.w, q.d];
  return cell.w >= w - 1e-6 && cell.d >= d - 1e-6;
};
// every tool once, cells large enough, and the same cells planLayout makes of the layout
function goodPack(pack, needs, iw, id, t) {
  if (!pack) return false;
  const once = same(pack.cells.map(c => c.tool).sort((a, b) => a - b), needs.map((_, i) => i));
  const real = planLayout(pack.layout, iw, id, t).cells;
  return once && real.length === needs.length && pack.cells.every(c => {
    const r = real.find(x => same(x.path, c.path));
    return r && near(r.w, c.w, 1e-6) && near(r.d, c.d, 1e-6) && holds({ ...r, rot: c.rot }, needs[c.tool])
      && r.x0 >= -iw / 2 - 1e-6 && r.x1 <= iw / 2 + 1e-6 && r.y0 >= -id / 2 - 1e-6 && r.y1 <= id / 2 + 1e-6;
  });
}
const area = (w, d) => w * d;
{
  const res = [1, 2, 8, 24].map(n => {
    const needs = randomNeeds(n).map(r => needOf(r, 3));
    const f = packFree(needs, 1.2, area);
    const iw = f.w + 25, id = f.d + 10;
    return goodPack(packInto(needs, iw, id, 1.2), needs, iw, id, 1.2);
  });
  ok(res.every(Boolean), `[PHOTO-TP-14] every tool gets its own large enough cell (${res})`);

  const turned = packInto([{ w: 100, d: 30 }], 40, 120, 1.2);
  const eight = randomNeeds(8);
  const a = [packInto(eight, 260, 200, 1.2), packFree(eight, 1.2, area)];
  const b = [packInto(eight, 260, 200, 1.2), packFree(eight, 1.2, area)];
  const n0 = needOf({ w: 50, d: 20 }, 0), n20 = needOf({ w: 50, d: 20 }, 20);
  ok(turned?.cells[0].rot === true && a[0] && same(a[0], b[0]) && same(a[1], b[1])
     && n0.w === 50 && n0.d === 20 && n20.w === 90 && n20.d === 60, '[PHOTO-TP-15] turning, clearance range and same result twice');

  const needs = randomNeeds(6), t = 1.6, f = packFree(needs, t, area);
  const e1 = expand(f, f.w, f.d, t), e2 = expand(f, f.w + 30, f.d + 20, t), into = packInto(needs, f.w + 100, f.d + 100, t);
  // the contract lets packInto give null where expand succeeds, so it is checked with room to spare
  ok(f.w > 0 && f.d > 0 && !!f.tree && goodPack(e1, needs, f.w, f.d, t) && goodPack(e2, needs, f.w + 30, f.d + 20, t)
     && goodPack(into, needs, f.w + 100, f.d + 100, t) && same(Object.keys(into).sort(), Object.keys(e1).sort())
     && packInto(needs, 10, 10, t) === null && packFree(needs, t, () => Infinity) === null,
    '[PHOTO-TP-43] packFree, expand and packInto contracts');

  const n = (w, d) => ({ w, d });
  ok(same(unplaced([n(50, 20), n(30, 30)], [n(60, 40), n(55, 25)]), [])
     && same(unplaced([n(50, 20)], [n(20, 50)]), [])
     && unplaced([n(30, 30), n(30, 30)], [n(40, 40)]).length === 1
     && same(unplaced([n(1, 1), n(2, 2)], []), [0, 1]), '[PHOTO-TP-44] unplaced returns tools left without a cell');
}

console.log('4. session data');
{
  const good = { id: 1, name: 'knife', on: true, h: 12, flat: false, pts: [[1, 1], [50, 1], [50, 20]] };
  let threw = false, out, nulls;
  try {
    nulls = [sanitizePhoto(null), sanitizePhoto('x'), sanitizePhoto(undefined)];
    out = sanitizePhoto({ imgW: 100, imgH: 100, quad: [[0, 0], [1, 0], [1, 1]], tools: [
      { ...good, pts: [[NaN, 1], [2, 2], [3, 1]] }, { ...good, pts: [[1, 1], [2, 2]] }, { ...good, h: '12' },
      { ...good, name: 'yes-flat', flat: 'yes' }, null, good] });
  } catch (e) { threw = e.message; }
  const names = out?.tools.map(t => t.name);
  ok(!threw && nulls.every(x => x.tools.length === 0 && x.quad === null) && out.quad === null
     && same(names, ['yes-flat', 'knife']) && out.tools[0].flat === false
     && sanitizeLayout({ dir: 'v', cuts: [0.5], kids: [{}] }) === null
     && sanitizeLayout({ dir: 'x', cuts: [0.5], kids: [{}, {}] }) === null
     && sanitizeLayout({ dir: 'v', cuts: [2], kids: [{}, {}] }) === null,
    `[PHOTO-TP-30] damaged photo data is dropped (${threw || names})`);
}

ok(sanitizePhoto({ imgW: 100, imgH: 100, quad: [[0, 0], [9, 0], [9, 9], [0, 9]], ref: { w: null, h: 297 } }).quad === null, 'corners are dropped when the size of their rectangle is missing');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
