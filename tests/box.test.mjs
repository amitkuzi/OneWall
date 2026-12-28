// Box Studio — plan, geometry and (with manifold-3d) moving-part clearances
// Run: node tests/box.test.mjs
//   Geometry checks need manifold-3d: `npm i manifold-3d` next to the repo, or
//   point MANIFOLD_JS at its manifold.js. Without it they are skipped.
import { pathToFileURL } from 'node:url';
import { BOX_DEFAULTS, HINGES, CLOSURES, BOX_PATTERNS, SCREWS, screwStack, planBox, buildBox, boxPrintParts } from '../assets/box.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => {
  if (cond) { pass++; console.log('  ✓', msg); }
  else { fail++; console.error('  ✗', msg); }
};
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

console.log('1. plan');
{
  const p = planBox();
  ok(near(p.iw, 80) && near(p.id, 60) && near(p.zCeil - p.zFloor, 40), 'inside dimensions are honoured');
  const q = planBox({ dims_for: 'outside' });
  ok(near(q.W, 80) && near(q.D, 60) && near(q.H, 40), 'outside dimensions are honoured');
  ok(p.warnings.length === 0, 'defaults give no warnings' + (p.warnings.length ? ' — ' + p.warnings.join('; ') : ''));
  ok(p.strength.length >= 4 && p.strength.every(s => s.ok), 'defaults pass every weak-point check');
  ok(p.hinge.r >= 4.6, `hinge barrel is ⌀${(2 * p.hinge.r).toFixed(1)} mm (the reference box has 4.6)`);
  ok(near(planBox({ pattern_depth: 2 }).T - 2, BOX_DEFAULTS.wall), 'a pattern adds wall instead of eating it');
  const g = planBox({ gridfinity: true });
  ok(near(g.W % 42, 41.5) && near(g.D % 42, 41.5), 'gridfinity footprint is n × 42 − 0.5');
  for (const [name, sc] of Object.entries(SCREWS)) for (const th of ['nut', 'tap']) {
    const s = screwStack(10, sc, th);
    const engaged = s.L - 3 - s.b - 0.5;
    ok(s.L && (th === 'nut' ? near(engaged, 3 + sc.nutT) : near(engaged, 2 * sc.d) && engaged < s.c), `${name} ${th}: ${s.L} mm screw ends exactly ${th === 'nut' ? 'through the nut' : 'inside the thread'}`);
  }
  ok(planBox({ width: 15, hinge: 'screw' }).warnings.some(w => /screw hinge needs/.test(w)), 'too narrow for a screw hinge → says so');
  ok(planBox({ height: 12 }).warnings.length > 0, 'too low for the latch → says so');
  ok(planBox({ hinge: 'none', left: 'magnets', left_n: 2, right: 'maglatch' }).bom.some(b => /^10 × ⌀6×2/.test(b)), 'parts list adds up magnets from every side');
  ok(planBox({ closure: 'maglatch', latch_n: 2, width: 160 }).bom.some(b => /^4 × ⌀6×2/.test(b)), 'parts list counts the magnets');
}

let MF = null;
try {
  const url = process.env.MANIFOLD_JS ? pathToFileURL(process.env.MANIFOLD_JS).href : 'manifold-3d';
  MF = await (await import(url)).default();
  MF.setup();
} catch { console.log('  – manifold-3d not available, geometry checks skipped'); }

if (MF) {
  const solid = pt => { const m = new MF.Mesh({ numProp: 3, vertProperties: Float32Array.from(pt.p), triVerts: Uint32Array.from(pt.i) }); m.merge(); return new MF.Manifold(m); };
  const pieces = s => s.decompose().filter(d => d.volume() > 0.01).length;
  const hit = (a, b) => a.intersect(b).volume();
  const about = (s, y, z, deg) => s.translate([0, -y, -z]).rotate([deg, 0, 0]).translate([0, y, z]);

  console.log('2. every hinge × closure: one closed piece per part, nothing overlaps');
  for (const hinge of Object.values(HINGES)) for (const closure of Object.values(CLOSURES)) {
    const all = hinge === 'none' ? { front: closure, back: closure, left: closure, right: closure } : {};
    const b = buildBox({ hinge, closure, ...all }, MF);
    const S = b.parts.map(solid);
    const one = S.every(s => pieces(s) === 1 && s.volume() > 0);
    let clash = 0;
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) clash = Math.max(clash, hit(S[i], S[j]));
    ok(one && clash < 0.01, `${hinge} + ${closure}: ${b.parts.length} parts, ${S.map(pieces)} piece(s), overlap ${clash.toFixed(3)} mm³`);
  }

  console.log('3. the lid opens to 180° without touching the body');
  for (const [hinge, closure, extra] of [['screw', 'maglatch', {}], ['pin', 'snap', {}], ['pip', 'magnets', {}], ['screw', 'magnets', { lid_shape: 'flat', thread: 'tap' }], ['screw', 'latch', { screw: 'M4', lid_angle: 35, height: 60 }]]) {
    const b = buildBox({ hinge, closure, ...extra }, MF);
    const [body, lid] = b.parts.map(solid), H = b.plan.hinge;
    let worst = 0, at = 0;
    for (const a of [0.5, 1, 2, 4, 8, 15, 30, 60, 90, 120, 150, 180]) { const v = hit(body, about(lid, H.y, H.z, -a)); if (v > worst) { worst = v; at = a; } }
    // a snap rim must interfere — that is the snap
    ok(closure === 'snap' ? worst < 6 : worst < 0.05, `${hinge} + ${closure}: worst overlap ${worst.toFixed(3)} mm³ at ${at}°`);
  }

  console.log('4. the latch: swings freely, holds the lid down');
  for (const closure of ['maglatch', 'latch']) {
    const b = buildBox({ closure }, MF);
    const [body, lid, flap] = b.parts.map(solid), L = b.plan.latch;
    let worst = 0;
    for (const a of [1, 2, 4, 7, 12, 20, 40, 70, 90, 110]) worst = Math.max(worst, hit(body.add(lid), about(flap, L.y, L.z, -a)));
    ok(closure === 'latch' ? worst > 0.05 && worst < 6 : worst < 0.01, closure === 'latch' ? `snap latch passes a small bump (${worst.toFixed(2)} mm³)` : `magnetic latch swings with no contact (${worst.toFixed(3)} mm³)`);
    ok(hit(body, flap.translate([0, 0, 0.6])) > 1, 'closed latch catches the body when the lid is pulled up');
    ok(hit(body, flap.translate([0, 0, 0.1])) < 0.01, 'closed latch has play, it does not bind');
  }

  console.log('5. magnets go in from the inside and stay in');
  for (const [d, h, wall] of [[6, 2, 3], [5, 2, 2], [8, 3, 3], [10, 3, 4]]) {
    const b = buildBox({ closure: 'maglatch', magnet_d: d, magnet_h: h, wall, height: 50 }, MF);
    const S = Object.fromEntries(b.parts.map(p => [p.name, solid(p)]));
    for (const m of b.hardware.filter(x => x.type === 'magnet')) {
      const cyl = r => MF.Manifold.cylinder(h, r, r, 48, true).rotate([90, 0, 0]).translate(m.c);
      ok(hit(S[m.owner], cyl(d / 2 - 0.02)) < 0.05, `⌀${d}×${h} seat in ${m.owner} takes the magnet`);
    }
    const w = b.hardware.find(x => x.type === 'magnet' && x.owner === 'body');
    const out = MF.Manifold.cylinder(h, d / 2, d / 2, 48, true).rotate([90, 0, 0]);
    ok(hit(S.body, out.translate([w.c[0], w.c[1] + h, w.c[2]])) > 0.3, 'wall seat: the mouth is narrower than the magnet');
    ok(b.plan.T + b.plan.latch.pad >= 0.8 + h + 0.7 - 1e-9, 'wall seat leaves 0.8 mm outside, thin walls get a pad');
  }
  {
    const b = buildBox({ closure: 'magnets' }, MF), P = b.plan, M = P.magnets;
    const [body, lid] = b.parts.map(solid);
    const c = MF.Manifold.cylinder(2, 3, 3, 48, true);
    for (const m of b.hardware.filter(x => x.type === 'magnet')) {
      const S = m.owner === 'body' ? body : lid;
      ok(hit(S, c.translate(m.c)) < 0.05, `rim pocket in the ${m.owner} takes a ⌀6×2 disc`);
      const at = y => hit(S, c.translate([m.c[0], m.c[1] + y, m.c[2]]));
      const peak = at(M.ry);
      ok(at(M.ry + 2.2) < 0.02 && peak > 0.1 && peak < 3 && at(0) < 0.02, `…slides in free, snaps past the ridges (${peak.toFixed(2)} mm³), sits free`);
      ok(at(0.35) > 0.001, '…and the ridges hold it: 0.35 mm back out already touches');
      ok(hit(S, c.translate([m.c[0], m.c[1] + 9, m.c[2]])) < 0.01, '…from inside the box, with nothing in the way');
    }
    ok(near(M.bore, 6.4) && near(M.neck, 5.5) && near(M.ph, 2.4), 'pocket keeps the sample STL sizes: 6.4 bore, 5.5 between the ridges, 2.4 high');
    const e = buildBox({ closure: 'magnets', magnet_insert: 'embedded' }, MF);
    ok(solid(e.parts[0]).genus() !== undefined && e.plan.magnets.embedded && solid(e.parts[0]).volume() > body.volume(), 'embedded variant closes the pockets');
  }

  console.log('6. screws reach');
  for (const thread of ['nut', 'tap']) {
    const b = buildBox({ thread }, MF);
    const all = b.parts.map(solid);
    const S = b.hardware.filter(x => x.type === 'screw');
    const v = S.map(s => all.reduce((t, m) => t + hit(m, MF.Manifold.cylinder(s.h, s.d / 2, s.d / 2, 48, true).rotate([0, 90, 0]).translate(s.c)), 0));
    ok(thread === 'nut' ? v.every(x => x < 0.01) : v.some(x => x > 1), thread === 'nut' ? 'nut version: shank and head sit in clearance' : 'tap version: the thread bites plastic');
  }

  {
    // the self-tapping hole: free between the ribs, plastic at the ribs
    const b = buildBox({ thread: 'tap', closure: 'none', handle: false }, MF), P = b.plan, body = solid(b.parts[0]);
    const g = P.hinge.segs.find(s => s.role === 'end'), len = g.x1 - g.x0 - 0.6;
    const rod = d => hit(body, MF.Manifold.cylinder(len, d / 2, d / 2, 48, true).rotate([0, 90, 0]).translate([(g.x0 + g.x1) / 2, P.hinge.y, P.hinge.z]));
    const ring = Math.PI / 4 * (3 ** 2 - 2.5 ** 2) * len, bite = rod(3);
    ok(rod(2.45) < 0.05, 'tapping hole: the screw core passes');
    ok(bite > 0.25 * ring && bite < 0.7 * ring, `tapping hole: the thread cuts ribs, not a full ring (${Math.round(100 * bite / ring)} % of it)`);
  }

  console.log('7. print layout, patterns, options');
  for (const hinge of ['screw', 'pip']) {
    const b = buildBox({ hinge }, MF), pr = boxPrintParts(b);
    const lo = pt => { let m = 1e9; for (let v = 2; v < pt.p.length; v += 3) m = Math.min(m, pt.p[v]); return m; };
    ok(pr.every(p => near(lo(p), 0, 1e-3) && solid(p).volume() > 0), `${hinge}: every part stands on the bed, right side out`);
    if (hinge === 'pip') {
      const s = solid(pr[0]);
      const bed = s.slice(0.05).area(), half = solid(b.parts[0]).slice(0.05).area();
      ok(pieces(s) === 2 && bed > 1.8 * half, 'print-in-place: two linked halves, both flat on the bed');
      const [body, lid] = b.parts.map(solid), H = b.plan.hinge;
      ok(hit(body, about(lid, H.y, H.z, -180).translate([1.2, 0, 0])) > 1, 'print-in-place cones lock the halves together sideways');
      ok(hit(body, about(lid, H.y, H.z, -180).translate([0, 1.5, 0])) > 1, '…and against pulling apart');
    }
  }
  for (const pattern of BOX_PATTERNS) {
    const b = buildBox({ pattern }, MF);
    ok(b.parts.every(p => pieces(solid(p)) === 1), `pattern ${pattern}`);
  }
  for (const [n, q] of Object.entries({
    gridfinity: { gridfinity: true, width: 70, depth: 70 }, dividers: { div_x: 2, div_y: 1 }, 'two latches': { width: 160, latch_n: 2 },
    'pin latch': { latch_pivot: 'pin', hinge: 'pin' }, 'thin wall': { wall: 2, rim_h: 1.2, pattern: 'none' }, 'sharp corners': { corner_r: 0.5, chamfer: 0 },
    big: { width: 250, depth: 180, height: 90, latch_n: 2, screw: 'M4' }, 'flat lid': { lid_shape: 'flat' } })) {
    const b = buildBox({ ...BOX_DEFAULTS, ...q }, MF), S = b.parts.map(solid);
    let clash = 0;
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) clash = Math.max(clash, hit(S[i], S[j]));
    ok(S.every(s => pieces(s) === 1) && clash < 0.01, `${n}: closed, separate parts${b.plan.warnings.length ? ' (' + b.plan.warnings.join('; ') + ')' : ''}`);
  }

  console.log('7b. lift-off lid: any side, any type, any count');
  {
    const q = { hinge: 'none', width: 120, depth: 100, height: 50, front: 'maglatch', front_n: 2, back: 'latch', back_n: 1, left: 'magnets', left_n: 3, right: 'snap', lid_shape: 'angle' };
    const b = buildBox(q, MF), P = b.plan, S = Object.fromEntries(b.parts.map(p => [p.name, solid(p)]));
    ok(near(P.zLip, P.zHinge), 'the parting line is flat even if a slope is set');
    ok(P.closures.map(c => c.side + ':' + c.type).join() === 'front:maglatch,back:latch,left:magnets,right:snap', 'each side keeps its own type');
    ok(b.parts.filter(p => p.kind === 'latch').map(p => p.side).join() === 'front,front,back', 'two latches in front, one at the back');
    ok(P.warnings.length === 0 && Object.values(S).every(s => pieces(s) === 1), 'closed parts, nothing collides' + P.warnings.join('; '));
    ok(b.hardware.filter(h => h.type === 'magnet' && h.side === 'left').every(h => h.c[0] < -P.iw / 2 && hit(S[h.owner], MF.Manifold.cylinder(2, 3, 3, 48, true).translate(h.c)) < 0.05), 'left-side magnets sit in the left wall');
    for (const p of b.parts.filter(p => p.kind === 'latch')) {
      const swing = a => S[p.name].rotate([0, 0, -p.rot]).translate([0, -p.axis.y, -p.axis.z]).rotate([-a, 0, 0]).translate([0, p.axis.y, p.axis.z]).rotate([0, 0, p.rot]);
      ok(Math.max(...[20, 45, 90].map(a => hit(S.body.add(S.lid), swing(a)))) < 0.01 && hit(S.body, S[p.name].translate([0, 0, 0.6])) > 1, `${p.name} (${p.side}) swings outward and hooks the body`);
    }
    const four = buildBox({ hinge: 'none', width: 100, depth: 100, height: 50, front: 'maglatch', back: 'maglatch', left: 'maglatch', right: 'maglatch' }, MF);
    const vol = four.parts.filter(p => p.kind === 'latch').map(p => solid(p).volume());
    ok(vol.length === 4 && vol.every(v => near(v, vol[0], 0.01 * v)), 'four sides, four equal latches');
    const flat = boxPrintParts(four).filter(p => p.kind === 'latch').map(p => solid(p).boundingBox());
    ok(flat.every(x => near(x.max[2] - x.min[2], flat[0].max[2] - flat[0].min[2], 0.01) && near(x.max[2] - x.min[2], four.plan.latch.w, 0.01)), 'latches of every side lie on their side to print');
    ok(planBox({ hinge: 'none', front: 'none', back: 'none' }).warnings.some(w => /nothing holds/.test(w)), 'no closure at all → says so');
    ok(planBox({ hinge: 'screw', back: 'latch' }).closures.length === 1, 'a hinged box still closes only at the front');
  }

  console.log('7c. inner tub');
  for (const [n, q] of Object.entries({ 'same material': { tub: 'same' }, 'TPU, dividers': { tub: 'tpu', tub_wall: 1.6, tub_fit: 0.15, div_x: 2, div_y: 1 }, 'PEBA, flat lid': { tub: 'peba', hinge: 'none' },
    'thin wall with magnet pads': { tub: 'same', wall: 2, pattern: 'none', rim_h: 1.2 }, 'gridfinity': { tub: 'same', gridfinity: true, div_x: 1 }, 'steep lid': { tub: 'same', lid_angle: 40, height: 60, div_y: 3 } })) {
    const b = buildBox(q, MF), P = b.plan, S = Object.fromEntries(b.parts.map(p => [p.name, solid(p)])), t = S[P.tub.name];
    ok(t && pieces(t) === 1 && hit(t, S.body) < 0.01 && hit(t, S.lid) < 0.01, `${n}: one piece, touches neither body nor lid`);
    ok([2, 5, 10, 20, 40].every(z => hit(t.translate([0, 0, z]), S.body) < 0.01), `${n}: lifts straight out`);
    const body0 = solid(buildBox({ ...q, tub: 'none', div_x: 0, div_y: 0 }, MF).parts[0]);
    ok(near(S.body.volume(), body0.volume(), 0.5), `${n}: the dividers are in the tub, not in the body`);
  }
  {
    const a = buildBox({ tub: 'tpu' }, MF), b = buildBox({ tub: 'tpu', div_x: 2 }, MF);
    const v = x => solid(x.parts.at(-1)).volume();
    ok(a.parts.at(-1).name === 'tub_tpu' && v(b) > v(a) + 500, 'with or without dividers; the file part is named after its material');
    ok(boxPrintParts(a).length === 4 && near(solid(boxPrintParts(a)[3]).boundingBox().min[2], 0, 1e-3), 'the tub is on the bed, open side up');
  }

  console.log('7d. nothing starts printing in mid-air');
  {
    // walk up in layers: every new island must overlap the layer below it
    const floating = (m, dz = 0.2) => {
      const top = m.boundingBox().max[2];
      let below = m.slice(dz / 2), n = 0;
      for (let z = 1.5 * dz; z < top; z += dz) {
        const cs = m.slice(z);
        for (const part of cs.decompose()) if (part.area() > 0.05 && part.intersect(below).area() < 1e-3) n++;
        below = cs;
      }
      return n;
    };
    ok(floating(MF.Manifold.cube([10, 10, 2]).translate([0, 0, 5]).add(MF.Manifold.cube([2, 2, 5.5]).translate([20, 0, 0]))) === 1, 'the check itself finds a floating slab');
    for (const [n, q] of Object.entries({ 'plain walls': { pattern: 'none' }, 'big chamfer': { pattern: 'none', chamfer: 5, wall: 4, height: 60 }, 'low lid, rim magnets': { closure: 'magnets', lid_h: 12, lid_shape: 'flat' },
      'self-tapping, tub': { thread: 'tap', closure: 'magnets', pattern: 'none', tub: 'tpu', div_x: 2 }, 'self-tapping M5 latch': { thread: 'tap', screw: 'M5', height: 60, width: 110 }, 'lift-off, mixed sides': { hinge: 'none', width: 120, depth: 100, height: 50, left: 'magnets', right: 'latch', chamfer: 4, pattern: 'none' }, 'low body': { hinge: 'none', height: 34, lid_h: 20, pattern: 'none', chamfer: 3 } })) {
      const bad = boxPrintParts(buildBox(q, MF)).map(p => [p.name, floating(solid(p))]).filter(x => x[1]);
      ok(!bad.length, `${n}: every island grows from the layer below ${bad.join(' ')}`);
    }
  }

  console.log('8. awkward sizes that once broke the solids');
  for (const [n, q] of Object.entries({
    'latch as wide as the front (empty pattern)': { width: 75, depth: 107, height: 92, corner_r: 20, hinge: 'pip', pattern: 'stripes' },
    'steep lid down to the floor chamfer': { width: 239, depth: 70, height: 73, wall: 6.4, corner_r: 28, chamfer: 6.5, lid_angle: 56, hinge: 'pip', closure: 'snap' },
    'low lid with a big chamfer': { dims_for: 'outside', width: 145, depth: 106, height: 108, wall: 4.3, corner_r: 26.5, chamfer: 7, lid_h: 8, lid_angle: 0, closure: 'snap', pattern: 'none' },
    'thin wall, deep snap, finger tab': { width: 143, depth: 29, height: 118, wall: 1.7, corner_r: 30, lid_shape: 'flat', hinge: 'pip', barrel_d: 17.5, knuckle_w: 18, closure: 'snap', snap_d: 0.6, pattern: 'none' },
  })) {
    const b = buildBox(q, MF), S = b.parts.map(solid);
    ok(S.every(s => pieces(s) === 1) && S.every((s, i) => S.every((t, j) => i >= j || hit(s, t) < 0.5)), n);
  }
  ok(buildBox({ dims_for: 'outside', width: 18, depth: 99, height: 137, knuckle_w: 30, closure: 'none' }, MF).plan.warnings.some(w => /separate pieces/.test(w)), 'sizes that cannot work are measured and reported, not exported silently');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
