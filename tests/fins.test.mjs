// 45° support fins — tilt choice, clearances, contact, bed fit, on parts from every tab
// Run: node tests/fins.test.mjs   (needs manifold-3d, see tests/tray.test.mjs)
import { pathToFileURL } from 'node:url';
import { finOptions, tiltMesh, overhangs, pickTilt, finPart, finLayout, shellFromRings, SIDES } from '../assets/fins.js';
import { buildBox, boxPrintParts } from '../assets/box.js';
import { buildTray, gridLayout, printLayout } from '../assets/tray.js';
import { buildBin, buildBaseplate } from '../assets/gridfinity.js';
import { buildContainer } from '../assets/container.js';
import { buildBayonet } from '../assets/bayonet.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.error('  ✗', msg); }
};
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const cube = (w, d, h) => ({
  p: [0, 1, 2, 3, 4, 5, 6, 7].flatMap(n => [(n & 1 ? 1 : -1) * w / 2, (n & 2 ? 1 : -1) * d / 2, n & 4 ? h : 0]),
  i: [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5],
});
const range = (p, a) => { let lo = Infinity, hi = -Infinity; for (let v = a; v < p.length; v += 3) { lo = Math.min(lo, p[v]); hi = Math.max(hi, p[v]); } return [lo, hi]; };

console.log('1. tilt');
for (const side of SIDES) {
  const m = tiltMesh(cube(40, 30, 20), side);
  const [z0, z1] = range(m.p, 2), across = side === 'front' || side === 'back' ? 30 : 40;
  ok(near(z0, 0, 1e-9) && near(z1, (across + 20) * Math.SQRT1_2, 1e-9), `${side} down: stands on z = 0, ${z1.toFixed(1)} mm tall`);
}
ok(overhangs(tiltMesh(cube(40, 30, 20), 'front')).total === 0, 'a box at 45° has no overhang to support');
{
  const up = (m, dz) => ({ p: m.p.map((v, k) => k % 3 === 2 ? v + dz : v), i: m.i });
  const a = cube(40, 30, 5), b = up(cube(40, 30, 5), 15), both = { p: [...a.p, ...b.p], i: [...a.i, ...b.i.map(v => v + 8)] };
  const f = overhangs({ p: [...up(cube(4, 4, 5), 0).p, ...b.p], i: both.i }), g = overhangs(both);
  ok(near(f.total, 1200, 60) && f.blocked < 40, `a level ceiling counts as overhang (${f.total.toFixed(0)} of 1200 mm²)`);
  ok(near(g.blocked, 1200, 60), 'over the part itself it counts as out of reach');
}
ok(['front', 'back'].includes(pickTilt(cube(80, 30, 20)).side), 'auto tilt picks the long edge of a plain box');
ok(finOptions({ gap: 'x', spacing: 0 }).gap === 0.3 && finOptions({ spacing: 0 }).spacing === 4, 'bad settings fall back to safe ones');

let MF = null;
try {
  const url = process.env.MANIFOLD_JS ? pathToFileURL(process.env.MANIFOLD_JS).href : 'manifold-3d';
  MF = await (await import(url)).default();
  MF.setup();
} catch { console.log('  – manifold-3d not available, geometry checks skipped'); }

if (MF) {
  const solid = m => { const x = new MF.Mesh({ numProp: 3, vertProperties: Float32Array.from(m.p), triVerts: Uint32Array.from(m.i) }); x.merge(); return new MF.Manifold(x); };
  const make = ({ body, add, cuts = [] }) => { let s = solid(body); if (add) s = s.add(solid(add)); for (const c of cuts) s = s.subtract(solid(c)); const m = s.getMesh(); return { p: Array.from(m.vertProperties), i: Array.from(m.triVerts) }; };
  const gf = r => ({ p: Array.from(r.positions), i: Array.from(r.indices) });
  const count = s => s.decompose().filter(c => c.volume() > 0.01).length;

  const vase = (() => {                              // a small ring-grid bin, as buildGeometry() lays it out
    const M = 60, p = [];
    for (let l = 0; l <= 20; l++) for (let k = 0; k < M; k++) {
      const a = 2 * Math.PI * k / M, r = 25 + l * 0.3 + 0.6 * Math.cos(15 * a);
      p.push(r * Math.cos(a), r * Math.sin(a), l * 3);
    }
    const i = [], I = (l, k) => l * M + k % M;
    for (let l = 0; l < 20; l++) for (let k = 0; k < M; k++) i.push(I(l, k), I(l, k + 1), I(l + 1, k + 1), I(l, k), I(l + 1, k + 1), I(l + 1, k));
    for (let k = 1; k < M - 1; k++) i.push(0, k + 1, k, 20 * M, 20 * M + k, 20 * M + k + 1);
    return { p, i, M };
  })();

  console.log('2. OneWall bin gets a real wall');
  const cavity = solid(shellFromRings(vase.p, vase.M, 1.2, 1.2));
  const shell = solid(vase).subtract(cavity);
  const sm = shell.getMesh(), bin = { p: Array.from(sm.vertProperties), i: Array.from(sm.triVerts) };
  ok(count(shell) === 1 && shell.volume() < 0.25 * solid(vase).volume(), `hollow, one piece, ${(100 * shell.volume() / solid(vase).volume()).toFixed(0)} % of the solid`);
  const cut = shell.slice(30).area() / (2 * Math.PI * 27.4);
  ok(cut > 1.1 && cut < 1.6, `wall is ${cut.toFixed(2)} mm of plastic per mm of outline`);
  ok(near(shell.slice(0.6).area(), solid(vase).slice(0.6).area(), 1), 'the floor is solid');

  console.log('3. every tab: stands on the bed, one closed solid, touches only through tines');
  const box = boxPrintParts(buildBox({}, MF)), tray = printLayout(buildTray({ lid: true }, gridLayout(3, 2, 146, 96, 1.6), MF).parts).parts;
  const cases = {
    'OneWall bin': bin,
    'Gridfinity bin': gf(buildBin({ units_x: 2, units_y: 1, height_units: 3 })),
    'Gridfinity baseplate': gf(buildBaseplate({ cells_x: 3, cells_y: 2, mult: 1 })),
    'Bayonet half': make(buildBayonet({}).parts[0]),
    'Container body': make(buildContainer({}).parts.find(p => p.name === 'body')),
    'Container lid': make(buildContainer({}).parts.find(p => p.name === 'lid')),
    Tray: tray[0], 'Tray lid': tray.find(p => p.kind === 'lid'),
    'Box body': box[0], 'Box lid': box[1], 'Box latch': box[2],
  };
  for (const [name, mesh] of Object.entries(cases)) {
    const r = finPart(mesh, {}, MF), { info } = r;
    const s = solid(r), [z0] = range(r.p, 2);
    ok(near(z0, 0, 1e-3) && info.fused && info.contact > 3, `${name}: ${info.side} down, ${info.fins} fins, ${info.tines} tines, stands on ${info.contact.toFixed(0)} mm²`);
    // what the fins and the part share is only the bite of the tines
    const shared = info.finVolume + info.partVolume - s.volume();
    ok(shared >= -0.5 && shared < info.tines * 0.12 + 0.5, `${name}: fins and part share ${shared.toFixed(2)} mm³ (tine tips only)`);
    ok(info.fins >= 2 && info.tines >= 2 * (info.fins - info.free) && count(s) <= Math.max(1, count(solid(mesh))) + info.free, `${name}: every fin holds the part (${info.free} free pillar(s), ${info.dropped} left out)`);
  }

  console.log('4. clearance');
  {
    // a plain box: measure the web's distance from the part directly
    const m = cube(60, 40, 30), r = finPart(m, { flat: 0, tilt: 'front', gap: 0.4 }, MF);
    const part = solid(tiltMesh(m, 'front')), fins = solid(r).subtract(part);
    const moved = d => fins.translate([0, 0, d * Math.SQRT2]).intersect(part).volume();
    ok(moved(0.3) < 1.5 * moved(0.05) + 3, `0.3 mm closer: still only tines touch (${moved(0.3).toFixed(1)} mm³)`);
    ok(moved(0.6) > 5 * moved(0.3), `0.6 mm closer: the webs hit (${moved(0.6).toFixed(1)} mm³) — so the gap is real and about 0.4`);
    ok(r.info.warnings.some(w => /sharp edge/.test(w)), 'no shaving allowed → warns about the sharp edge');
    const s = finPart(m, { tilt: 'front' }, MF);
    ok(near(s.info.shaved, 0.6) && s.info.contact > 60, 'a sharp edge is shaved 0.6 mm to give a 1.2 mm strip on the bed');
    ok(finPart(m, { tilt: 'left' }, MF).info.side === 'left', 'the chosen side goes down');
    ok(finPart(m, { spacing: 8 }, MF).info.fins > finPart(m, { spacing: 25 }, MF).info.fins, 'closer spacing gives more fins');
    ok(finPart(m, { reach: 100 }, MF).info.finVolume > 1.5 * finPart(m, { reach: 25 }, MF).info.finVolume, 'reach sets how high they climb');
  }

  console.log('5. a mesh that is not a closed solid still gets fins');
  {
    const m = cube(60, 40, 30), r = finPart({ p: m.p, i: m.i.slice(3) }, {}, MF);
    ok(!r.info.fused && r.info.fins > 0 && r.i.length > m.i.length, 'fins are added beside it instead of failing');
  }

  console.log('6. layout');
  {
    const L = finLayout(box, {}, MF, 220), A = finLayout(box, { scope: 'all' }, MF, 220);
    ok(L.parts.length === 3 && L.parts[2].info === null && A.parts[2].info, 'small parts stay flat unless asked');
    const bb = L.parts.map(p => [...range(p.p, 0), ...range(p.p, 1), ...range(p.p, 2)]);
    ok(bb.every(b => near(b[4], 0, 1e-3)), 'everything on the bed');
    let over = 0;
    for (let a = 0; a < bb.length; a++) for (let b = a + 1; b < bb.length; b++)
      if (bb[a][0] < bb[b][1] && bb[b][0] < bb[a][1] && bb[a][2] < bb[b][3] && bb[b][2] < bb[a][3]) over++;
    ok(over === 0 && L.width <= 220, `parts do not overlap (${L.width.toFixed(0)} × ${L.depth.toFixed(0)} mm)`);
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
