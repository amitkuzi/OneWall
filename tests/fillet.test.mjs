// Edge fillet — radius, what it touches, what it leaves alone
// Run: node tests/fillet.test.mjs   (needs manifold-3d, see box.test.mjs)
import { pathToFileURL } from 'node:url';
import { sharpEdges, filletEdges, pocketMesh } from '../assets/fillet.js';
import { planBox, buildBox } from '../assets/box.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.error('  ✗', msg); }
};

ok(planBox({ fillet: 0 }).fillet === 0 && planBox({ fillet: 0.1 }).fillet === 0.2 && planBox({ fillet: 5 }).fillet === 1, 'radius is 0 or 0.2–1 mm');

let MF = null;
try {
  MF = await (await import(process.env.MANIFOLD_JS ? pathToFileURL(process.env.MANIFOLD_JS).href : 'manifold-3d')).default();
  MF.setup();
} catch { console.log('  – manifold-3d not available, geometry checks skipped'); }

if (MF) {
  const cube = (x, y, z) => MF.Manifold.cube([x, y, z]);
  const solid = pt => { const m = new MF.Mesh({ numProp: 3, vertProperties: Float32Array.from(pt.p), triVerts: Uint32Array.from(pt.i) }); m.merge(); return new MF.Manifold(m); };
  const pieces = s => s.decompose().length;
  const cut = 1 - Math.PI / 4;                       // area a unit radius takes off a square corner

  console.log('1. plain shapes');
  for (const r of [0.2, 0.5, 1]) {
    const c = cube(20, 10, 8), f = filletEdges(c, r, null, MF), want = 152 * cut * r * r, got = c.volume() - f.solid.volume();
    ok(Math.abs(got / want - 1) < 0.12 && pieces(f.solid) === 1, `r ${r}: a cube loses ${got.toFixed(2)} mm³ (12 round edges take ${want.toFixed(2)})`);
    // section through the middle of the long edges: the corner point nearest to the sharp corner sits r(√2−1) away
    const pts = f.solid.rotate([0, -90, 0]).slice(10).toPolygons().flat().map(([x, y]) => [Math.abs(x), y]);
    const d = Math.min(...pts.map(([x, y]) => Math.hypot(x, y)));
    ok(Math.abs(d - r * (Math.SQRT2 - 1)) < 0.06 * r + 0.005, `r ${r}: the corner is ${d.toFixed(3)} mm off the sharp one (a circle gives ${(r * (Math.SQRT2 - 1)).toFixed(3)})`);
  }
  {
    const c = MF.Manifold.cylinder(10, 8, 8, 64), f = filletEdges(c, 1, null, MF);
    ok(f.runs === 2 && pieces(f.solid) === 1 && Math.abs((c.volume() - f.solid.volume()) / (4 * Math.PI * 8 * cut) - 1) < 0.12, 'a cylinder has two closed round edges; its side stays smooth');
    const thin = cube(20, 20, 1), t = filletEdges(thin, 1, null, MF).solid, bb = t.boundingBox();
    ok(pieces(t) === 1 && Math.abs(bb.max[2] - bb.min[2] - 1) < 1e-3, 'a 1 mm plate gets a smaller radius, not a cut through it');
    const l = cube(20, 20, 4).add(cube(6, 6, 10).translate([7, 7, 0])), g = filletEdges(l, 0.5, null, MF).solid;
    ok(l.subtract(g).volume() > 0 && g.subtract(l).volume() < 1e-3, 'material is only removed, never added');
    const k = filletEdges(l, 0.5, p => p[2] > 5, MF).solid;
    ok(k.boundingBox().max[2] === 10 && Math.abs(k.slice(9.99).area() - 36) < 1e-3, 'edges marked as working edges stay sharp');
    const q = pocketMesh([[[0, 0], [10, 0], [10, 6], [0, 6]]], 1, 0.4, MF), p = new MF.Manifold(new MF.Mesh({ numProp: 3, vertProperties: Float32Array.from(q.p), triVerts: Uint32Array.from(q.i) }));
    ok(Math.abs(p.slice(-0.9).area() - 60) < 1e-3 && Math.abs(p.slice(0).area() - 10.8 * 6.8) < 1e-3, 'a pattern groove keeps its size at the bottom and opens by the radius at the face');
  }

  console.log('2. every part of the box');
  const round = { fillet: 1 }, all = { pattern: 'none', tub: 'same', div_x: 1 };
  const A = buildBox({ ...all, fillet: 0 }, MF).parts.map(solid), B = buildBox({ ...all, ...round }, MF);
  B.parts.forEach((pt, j) => {
    const s = solid(pt), n = m => { const g = m.getMesh(), S = sharpEdges({ p: g.vertProperties, i: g.triVerts }); return S.edges.filter(e => e.convex && Math.abs(e.n1.reduce((t, v, q) => t + v * e.n2[q], 0)) < 0.2).reduce((t, e) => t + Math.hypot(...[0, 1, 2].map(q => S.pos[e.a][q] - S.pos[e.b][q])), 0); };
    const a = n(A[j]), b = n(s);
    ok(b < a * 0.5 && s.volume() < A[j].volume() && s.subtract(A[j]).volume() < 0.05, `${pt.name}: square edges ${a.toFixed(0)} → ${b.toFixed(0)} mm`);
  });
  ok(!B.plan.warnings.length, 'no warnings at 1 mm');

  console.log('3. what has to fit still fits: these sections are identical with and without the fillet');
  for (const [name, q] of Object.entries({ 'magnet latch, screw hinge': {}, 'self-tapping': { thread: 'tap' }, 'snap latch on pins': { closure: 'latch', latch_pivot: 'pin', hinge: 'pin' },
    'rim magnets': { closure: 'magnets' }, 'snap rim': { closure: 'snap' }, 'print-in-place': { hinge: 'pip' } })) {
    const s = buildBox({ ...q, pattern: 'none', fillet: 0 }, MF), r = buildBox({ ...q, pattern: 'none', ...round }, MF), P = s.plan, bad = [];
    const same = (what, tool, slack = 0.02) => s.parts.forEach((pt, j) => {
      const d = solid(pt).intersect(tool).subtract(solid(r.parts[j]).intersect(tool)).volume();
      if (d > slack) bad.push(`${what} in ${pt.name} ${d.toFixed(3)} mm³`);
    });
    const rod = (rad, y, z) => MF.Manifold.cylinder(400, rad, rad, 48, true).rotate([0, 90, 0]).translate([0, y, z]);
    same('hinge bore', rod(P.hinge.r - 1.05, P.hinge.y, P.hinge.z));
    if (P.latch) {
      const L = P.latch;
      same('latch bore', rod(L.r - 1.05, L.y, L.z));
      same('hook and catch', rod(L.Rc + 0.25, L.y, L.z).subtract(rod(L.Rc - 0.5, L.y, L.z)).intersect(cube(400, 2.7, 60).translate([-200, -P.D / 2 - 3.2, L.z - 60])));
    }
    if (P.magnets) for (const x of P.magnets.xs) same('magnet seat', cube(P.magnets.bore, P.magnets.ci + P.magnets.bore / 2, P.magnets.ph).translate([x - P.magnets.bore / 2, -P.id / 2 - P.magnets.ci - P.magnets.bore / 2, P.zLip - P.magnets.roof - P.magnets.ph]));
    if (P.o.closure === 'snap') same('snap bead', cube(P.usable * 0.7, 2, 1.6).translate([-P.usable * 0.35, -P.id / 2 - 2, P.zLip + P.rimH / 2 - 0.8]), P.usable * 0.7 * 0.005);      // under 0.005 mm² of its section
    ok(!bad.length, name + (bad.length ? ': ' + bad.join(', ') : ''));
  }
  ok(buildBox({ gridfinity: true, ...round }, MF).parts.slice(0, 1).every(p => Math.abs(solid(p).slice(0.05).area() - solid(buildBox({ gridfinity: true, fillet: 0 }, MF).parts[0]).slice(0.05).area()) < 0.01), 'gridfinity feet keep the standard shape');
  ok(buildBox({ width: 200, depth: 160, height: 100, pattern: 'hexagon', pattern_scale: 6 }, MF).plan.warnings.some(w => /pattern has too many edges/.test(w)), 'a very fine pattern stays sharp and says so');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
