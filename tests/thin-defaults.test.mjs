// Thin defaults (docs/thin-defaults/task.md) — run: node tests/thin-defaults.test.mjs
//   needs MANIFOLD_JS like the tray and box tests
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { TRAY_DEFAULTS, TRAY_THICKNESS, gridLayout, planTray, buildTray, meshVolume } from '../assets/tray.js';
import { buildBin, binInterior, binWallFor, GF } from '../assets/gridfinity.js';
import { BOX_DEFAULTS, HINGES, CLOSURES, TUB_MATERIALS, planBox, buildBox } from '../assets/box.js';
import { CONTAINER_DEFAULTS, jarWallFor, buildContainer } from '../assets/container.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.error('  ✗ ' + m); } };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const OLD = { tray: { wall: 2, floor: 1.6, div_t: 1.6 }, bin: { wall_t: 1.2, floor_t: 1, div_t: 1.2 },
  box: { wall: 3, floor: 3, div_t: 1.6, tub_wall: 1.2, tub_floor: 1.2 }, jar: { wall: 2.4, floor_t: 3 } };

console.log('1. thicknesses');
{
  const p = planTray(), r = planTray({ dividers: 'removable' }, gridLayout(2, 1, 146, 96, 1.6));
  ok(near(p.wall, 0.8) && near(p.floor, 0.8) && near(p.t, 0.6), '[THIN-TP-3] built-in tray: 0.8 / 0.8 / 0.6');
  ok(near(r.wall, 2) && near(r.floor, 1.8) && near(r.t, 1.6) && near(r.slotD, 1) && !r.warnings.length, `[THIN-TP-3] removable: 2 / 1.8 / 1.6, slot 1 mm, no warning ${r.warnings.join('; ')}`);
  ok(planTray({ dividers: 'removable', wall: 3 }).wall === 3, '[THIN-TP-3] a given wall is used as it is');
  const b = binInterior({ units_x: 1, units_y: 1, height_units: 3 });
  ok(near(b.iw, 41.5 - 1.6) && near(b.clear_h, 3 * GF.HU - 0.8), '[THIN-TP-1] bin: 0.8 wall and floor');
  const x = planBox();
  ok(near(x.wall, 2) && near(x.zFloor, 0.8) && near(x.H - x.zCeil, 0.8) && near(x.dividers.t, 0.6) && near(x.zCeil - x.zFloor, 40), '[THIN-TP-1] box: wall 2, floor and lid top 0.8, dividers 0.6, inside height kept');
  ok(TUB_MATERIALS.same.wall === 0.8 && BOX_DEFAULTS.tub_floor === 0.8 && TUB_MATERIALS.tpu.wall === 1.6 && TUB_MATERIALS.peba.wall === 1.6 && TUB_MATERIALS.tpu.div === 1.6 && TUB_MATERIALS.peba.div === 1.6, '[THIN-TP-1] tubs: 0.8 rigid, 1.6 soft, floor 0.8');
  const j = buildContainer(CONTAINER_DEFAULTS).plan;
  ok(near(j.box.wall, 2, 1e-3) && near(j.box.floorT, 1.2) && near(j.box.Rw - j.box.radius, 1.2, 1e-3) && !j.warnings.length, '[THIN-TP-1] jar: 1.2 mm solid behind the pattern, 1.2 floor, no warnings');
}

const hash = parts => {
  const s = createHash('sha256');
  for (const [p, i] of parts) { s.update(Buffer.from(Float64Array.from(p).buffer)); s.update(Buffer.from(Uint32Array.from(i).buffer)); }
  return s.digest('hex').slice(0, 16);
};
const jarMeshes = o => buildContainer({ ...CONTAINER_DEFAULTS, ...o }).parts.map(q => [q.body.p, q.body.i]);
{
  const bin = a => { const r = buildBin({ ...a, div_x: 2, div_y: 1 }); return hash([[r.positions, r.indices]]); };
  // from `git show e22d790:assets/…`: the bin with two and one dividers, and the jar
  ok(bin(OLD.bin) === '5a3c98789150371b' && hash(jarMeshes(OLD.jar)) === 'd3b071b4c59da807', `[THIN-TP-4] divided bin and jar with the thicknesses of 0.5.0 are those of 0.5.0`);
}

let MF = null;
try {
  const src = process.env.MANIFOLD_JS;
  MF = await (await import(src ? pathToFileURL(src).href : 'manifold-3d')).default();
  MF.setup();
} catch { console.log('  (manifold-3d not found: solid checks skipped)'); }
if (MF) {
  const solid = p => new MF.Manifold(new MF.Mesh({ numProp: 3, vertProperties: new Float32Array(p.p), triVerts: new Uint32Array(p.i) }));
  const closed = b => b.parts.every(p => { try { const s = solid(p), v = s.volume(); s.delete(); return v > 0; } catch { return false; } });
  const vol = b => b.parts.reduce((s, p) => s + meshVolume(p), 0);
  const L = o => gridLayout(3, 2, 150 - 2 * o.wall, 100 - 2 * o.wall, o.div_t);
  const tray = o => buildTray({ ...TRAY_DEFAULTS, ...o }, L({ ...TRAY_DEFAULTS, ...o }), MF);

  console.log('2. solids');
  ok(closed(tray({})) && closed(tray(TRAY_THICKNESS.removable)) && closed(buildTray({ dividers: 'removable' }, L(TRAY_THICKNESS.removable), MF)) && closed(tray({ lid: true, stack: true })), '[THIN-TP-5] trays: built-in, removable, with lid and foot');
  // cut through the middle of the tray: outer wall, dividers, floor
  {
    const m = solid(tray({}).parts[0]), area = m.slice(20).area(), l = 0.8, t = 0.6;
    const want = (150 * 100 - 148.4 * 98.4) + 148.4 * t + 2 * (98.4 - t) * t;
    ok(near(area, want, 8) && near(m.slice(0.4).area(), 150 * 100, 20) && near(m.slice(0.9).area(), area, 1), `[THIN-TP-1] tray cross-section: ${area.toFixed(0)} mm² for ${l} walls and ${t} dividers (${want.toFixed(0)})`);
  }
  const bad = [], more = [];
  const kinds = p => new Set(p.warnings.map(w => w.replace(/[\d.]+/g, '#')));
  for (const hinge of Object.values(HINGES)) for (const closure of Object.values(CLOSURES)) for (const tub of ['none', ...Object.keys(TUB_MATERIALS)]) {
    const m = TUB_MATERIALS[tub], side = hinge === 'none' ? { front: closure, back: closure } : { closure };
    const div = { div_x: 1, div_y: 1 };
    const now = { hinge, ...side, tub, ...div, ...(m ? { tub_wall: m.wall, tub_fit: m.fit, div_t: m.div } : {}) };
    const then = { ...now, ...OLD.box, ...(m && m.soft ? { tub_wall: 1.6 } : {}) };
    const b = buildBox(now, MF), was = kinds(planBox(then)), name = [hinge, closure, tub].join('/');
    if (!closed(b)) bad.push(name);
    const extra = [...kinds(b.plan)].filter(w => !was.has(w));
    // one notice may take another's place (THIN-AC-4)
    if (extra.some(w => /Weak point/.test(w)) || kinds(b.plan).size > was.size) more.push(`${name}: ${extra.join(' | ')}`);
  }
  ok(!bad.length, `[THIN-TP-5] every hinge × closure × tub is closed ${bad.join(', ')}`);
  ok(!more.length && !planBox().warnings.length, `[THIN-TP-5] and has no weak point and no more warnings than before ${more.join('\n      ')}`);
  ok(closed(tray({ div_t: 0.4 })) && closed(buildBox({ floor: 0.6, div_x: 2, div_y: 1, div_t: 0.4 }, MF)) && closed(buildBox({ floor: 0.6, wall: 1.6, chamfer: 8, height: 60 }, MF)), '[THIN-TP-7] thinnest dividers and box floor');
  {
    const q = planBox({ wall: 4, floor: 2, div_t: 2 }), a = planTray({ wall: 3, floor: 2.4, div_t: 2 }), c = buildContainer({ ...CONTAINER_DEFAULTS, wall: 4, floor_t: 5 }).plan.box, g = binInterior({ wall_t: 2 });
    ok(near(q.wall, 4) && near(q.zFloor, 2) && near(q.dividers.t, 2) && near(a.wall, 3) && near(a.floor, 2.4) && near(a.t, 2) && near(c.wall, 4, 1e-3) && near(c.floorT, 5) && near(g.iw, 37.5)
      && closed(buildBox({ wall: 4, floor: 2, div_t: 2, div_x: 1 }, MF)) && closed(tray({ wall: 3, floor: 2.4, div_t: 2 })), '[THIN-TP-7] thicker values are used as given');
  }

  console.log('2b. thin walls with other settings (code review of 2026-12-28)');
  // every new island must have something under it; the lid prints upside down
  const floating = (p, dz = 0.2) => {
    let m = solid(p);
    if (p.name === 'lid') m = m.mirror([0, 0, 1]);
    const { min, max } = m.boundingBox();
    let below = null, n = 0;
    for (let z = min[2] + dz / 2; z < max[2]; z += dz) {
      const cs = m.slice(z);
      if (below) for (const q of cs.decompose()) if (q.area() > 0.3 && q.intersect(below).area() < 0.02) n++;
      below = cs.offset(0.45, 'Round');
    }
    m.delete();
    return n;
  };
  const air = [];
  for (const chamfer of [4, 6, 8]) for (const [n, o] of Object.entries({ screw: {}, 'pin, latch': { hinge: 'pin', closure: 'latch' }, 'in place': { hinge: 'pip', closure: 'latch' }, 'lift-off': { hinge: 'none', left: 'magnets', right: 'latch' } })) {
    const b = buildBox({ ...o, chamfer }, MF);
    if (!closed(b)) air.push(`${chamfer} ${n} open`);
    for (const p of b.parts) if (p.kind !== 'latch' && floating(p)) air.push(`${chamfer} ${n} ${p.name}`);
    const cavity = MF.Manifold.cube([b.plan.iw - 2 * b.plan.ri, b.plan.id - 2 * (b.plan.latch?.pad || 0) - 0.2, 4], true).translate([0, 0, b.plan.zFloor + chamfer + 3]);
    if (b.parts.slice(0, 2).some(p => solid(p).intersect(cavity).volume() > 0.01) && n !== 'lift-off') air.push(`${chamfer} ${n} stands into the box`);
  }
  ok(!air.length, `[THIN-TP-8] big chamfers: nothing starts in mid-air or stands into the box ${air.join(', ')}`);
  for (const rib_amp of [0.4, 1, 1.5]) {
    const r = buildBin({ ribs: 24, rib_amp, wall_t: binWallFor({ ribs: 24, rib_amp }), height_units: 6, units_x: 2, units_y: 2 }), m = solid({ p: r.positions, i: r.indices });
    const wall = m.slice(20).decompose(), gone = m.slice(20).offset(-0.36, 'Round');
    ok(wall.length === 1 && gone.decompose().length === 1 && gone.area() > 20, `[THIN-TP-9] bin ribs ${rib_amp} mm deep leave a closed wall over 0.7 mm`);
  }
  ok([0.8, 1.2, 1.5].every(pattern_amp => { const o = { ...CONTAINER_DEFAULTS, pattern_amp }, p = buildContainer({ ...o, wall: jarWallFor(o) }).plan; return p.box.Rw - p.box.radius >= 1.2 - 1e-3 && !p.warnings.length; })
     && jarWallFor(CONTAINER_DEFAULTS) === CONTAINER_DEFAULTS.wall, '[THIN-TP-9] the wall suggested for a sealed jar keeps 1.2 mm behind any pattern');
  {
    const thin = buildContainer({ ...CONTAINER_DEFAULTS, wall: 1.6 }).plan, old = buildContainer({ ...CONTAINER_DEFAULTS, ...OLD.jar, pattern_amp: 1.5 }).plan;
    ok(near(thin.box.wall, 1.6, 1e-3) && thin.warnings.some(w => /airtight jar needs 1.2 mm/.test(w)) && near(old.box.wall, 2.4, 1e-3), '[THIN-TP-9] a thinner jar is built as asked, with a warning; saved walls are kept');
    ok(near(binInterior({ wall_t: 0.8 }).iw, 39.9) && binWallFor({ ribs: 0, rib_amp: 1 }) === 0.8, '[THIN-TP-9] a bin uses the wall it is given');
  }

  console.log('3. material');
  const pct = (a, b) => Math.round(100 * (1 - a / b));
  const binV = a => { const r = buildBin({ lip: true, ...a }); return meshVolume({ p: r.positions, i: r.indices }); };
  const jarV = o => jarMeshes(o).reduce((s, [p, i]) => s + meshVolume({ p, i }), 0);
  const save = { tray: pct(vol(tray({})), vol(tray(OLD.tray))), box: pct(vol(buildBox({}, MF)), vol(buildBox(OLD.box, MF))), bin: pct(binV({}), binV(OLD.bin)), jar: pct(jarV({}), jarV(OLD.jar)) };
  ok(save.tray >= 40 && save.box > 0 && save.bin > 0 && save.jar > 0, `[THIN-TP-6] less material: tray ${save.tray} %, box ${save.box} %, bin ${save.bin} %, jar ${save.jar} %`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
