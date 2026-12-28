// ════════════════════════════════════════════════════════════
//  Box Studio — hinged box with a lid: sizing + geometry
//  ES module, needs only fillet.js. planBox() is plain arithmetic and runs
//  anywhere; buildBox() makes the solids with Manifold, which the
//  caller passes in (browser and tests/box.test.mjs share it).
//
//  COORDINATES. mm, z up, the box closed. x is the width and the hinge
//  axis, −y the FRONT (latch side), +y the BACK (hinge side). The
//  bottom sits on z = 0. The box is centred on x = y = 0.
//
//  HARDWARE PROFILES. Everything on the outside of a wall is a polygon
//  in (u, w) swept along x:
//    u = distance outward from the wall's outer face
//    w = height relative to a reference (hinge or latch axis)
//  so the same `ear` profile makes hinge knuckles and latch ears.
//
//  SUPPORT-FREE. Each half prints with its open side up (the lid upside
//  down), so every ear runs back to the wall at 45° on the side facing
//  the bed. The latch prints on its side.
//
//  MAGNETS go in after printing, from the inside. A rim magnet slides
//  freely into its channel, then snaps past two rounded ridges that stand
//  `magnet_snap` into its path on each side and hug it in its seat.
//
//  SIDES. Every closure is built once, for the front, and turned to the
//  side it belongs to (`closures[].rot`, degrees about z). A hinged box
//  closes at the front; a lift-off lid can close on all four sides.
//
//  FILLET. The last step rounds every exposed edge of every part. Edges
//  that work — bores, screw and magnet seats, snap beads, the latch hook
//  and its catch, gridfinity feet — stay sharp (`worksAt`).
//
//  INNER TUB. A separate liner that drops into the body, with or without
//  dividers, in the box material or a soft one (TPU, PEBA).
// ════════════════════════════════════════════════════════════

import { filletEdges, pocketMesh } from './fillet.js';
import { planLayout } from './tray.js';

export const HINGES = {
  'Screws (strongest)': 'screw', 'Pin / filament': 'pin',
  'Print-in-place': 'pip', 'None (lift-off lid)': 'none',
};
export const CLOSURES = {
  'Latch held by a magnet': 'maglatch', 'Snap latch (no magnet)': 'latch',
  'Magnets in the rim': 'magnets', 'Snap rim': 'snap', 'None': 'none',
};
export const BOX_SIDES = { front: 0, back: 180, left: -90, right: 90 };   // turn about z from the front
// Starting values per tub material. A soft tub may touch the wall, so it needs less play, and more wall to stand up.
export const TUB_MATERIALS = {
  same: { label: 'Same as the box', wall: 0.8, div: 0.6, fit: 0.3, soft: false },
  tpu:  { label: 'TPU', wall: 1.6, div: 1.6, fit: 0.15, soft: true },
  peba: { label: 'PEBA', wall: 1.6, div: 1.6, fit: 0.15, soft: true },
};
export const BOX_PATTERNS = ['none', 'stripes', 'diamonds', 'ribs', 'hexagon'];
export const SCREWS = {           // socket-head screws + standard nuts, mm
  'M2.5': { d: 2.5, head: 4.5, headH: 2.5, af: 5.0, nutT: 2.0, tap: 2.1 },
  M3:     { d: 3.0, head: 5.5, headH: 3.0, af: 5.5, nutT: 2.4, tap: 2.6 },
  M4:     { d: 4.0, head: 7.0, headH: 4.0, af: 7.0, nutT: 3.2, tap: 3.5 },
  M5:     { d: 5.0, head: 8.5, headH: 5.0, af: 8.0, nutT: 4.7, tap: 4.4 },
};
const SCREW_LENGTHS = [10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 60];

export const BOX_DEFAULTS = {
  dims_for: 'inside',                 // inside | outside
  width: 80, depth: 60, height: 40,   // mm
  // The rim is half the wall less its clearance and needs 0.8 mm: 2 mm of wall.
  // The floor and the top of the lid carry no hardware.
  wall: 2, floor: 0.8, corner_r: 8, chamfer: 2,
  fillet: 0.4,                        // radius on every exposed edge, 0.2–1 mm; 0 = sharp
  gridfinity: false,                  // round the footprint up to 42 mm units, add feet
  lid_shape: 'angle',                 // angle | flat
  lid_h: 14, lid_angle: 20,           // lid height at the hinge; slope down to the front
  rim_h: 1.6, fit: 0.15,              // alignment rim; clearance per side
  handle: true,                       // finger tab (only without a latch)
  hinge: 'screw', barrel_d: 8, knuckle_w: 10,
  screw: 'M3', thread: 'nut',         // nut | tap
  pin_d: 1.75, pip_gap: 0.35,
  closure: 'maglatch', latch_n: 1, latch_w: 14, latch_pivot: 'screw',   // screw | pin
  snap_d: 0.25,
  magnet_d: 6, magnet_h: 2, magnet_n: 2,
  magnet_insert: 'inside',            // inside (after printing) | embedded (pause the print)
  magnet_snap: 0.25,                  // how far each ridge stands into the magnet's way, mm
  magnet_roof: 0.8,                   // plastic between a rim magnet and the parting face
  // lift-off lid (hinge: none): what closes each side, and how many
  front: 'maglatch', front_n: 1, back: 'maglatch', back_n: 1,
  left: 'none', left_n: 1, right: 'none', right_n: 1,
  tub: 'none',                        // none | same | tpu | peba — with a tub, the dividers are in the tub
  tub_wall: 0.8, tub_floor: 0.8, tub_fit: 0.3, tub_h: 1,
  div_x: 0, div_y: 0, div_t: 0.6, div_h: 0.7,
  div_layout: null,                   // layout tree of tray.js: dividers at free positions instead of div_x / div_y
  pattern: 'stripes', pattern_depth: 0.8, pattern_scale: 10,
};
export const BOX_KEYS = Object.keys(BOX_DEFAULTS);

const GF = 42, GF_FOOT = 4.75;
const GAP = 0.25;          // side play between knuckles, mm
const PARTING = 0.1;       // lid sits this far above the body, so the hinge never binds
const SEAT = 3;            // solid plastic under a screw head / nut, mm
const SKIN = 0.8;          // plastic between a latch magnet and the outside
const PIN_PLAY = 0.35;     // hole oversize over a pin
const LUG = 3.2;           // how far the catch stands off the body
const PLAY = 0.2;          // hook to catch
const R2 = Math.SQRT2;
const MAX_LIPS = 3000;     // corners in the pattern beyond which rounding its lips takes too long
const RIDGE = 0.8;         // radius of a magnet snap ridge

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d) => (Number.isFinite(+v) ? +v : d);

// Screw through three knuckles: head + seat | moving part | nut or thread.
// `b` (the moving part) grows until a standard screw length fits exactly.
export function screwStack(b, sc, thread) {
  const end = thread === 'nut' ? SEAT + sc.nutT + 0.3 : 2.5 * sc.d;
  const reach = thread === 'nut' ? SEAT + sc.nutT : 2 * sc.d;
  const need = SEAT + GAP + b + GAP + reach;
  const L = SCREW_LENGTHS.find(l => l >= need - 1e-9) ?? null;
  if (L) b += L - need;
  const a = sc.headH + 0.3 + SEAT;
  return { a, b, c: end, L, total: a + b + end + 2 * GAP };
}

const spread = (n, span) => Array.from({ length: n }, (_, k) => n === 1 ? 0 : -span / 2 + span * k / (n - 1));

// ── Plan ────────────────────────────────────────────────────
export function planBox(params = {}) {
  const o = { ...BOX_DEFAULTS };
  for (const k of BOX_KEYS) if (k in params) o[k] = typeof BOX_DEFAULTS[k] === 'number' ? num(params[k], BOX_DEFAULTS[k]) : params[k];
  const warnings = [];
  const wall = clamp(o.wall, 1.6, 10);
  const floor = clamp(o.floor, 0.6, 10);          // and the top of the lid
  const texD = o.pattern === 'none' ? 0 : clamp(o.pattern_depth, 0.2, 3);
  const T = wall + texD;              // the pattern is cut into extra wall, never into the strength
  const grow = o.dims_for === 'inside' ? 1 : 0;
  let W = clamp(o.width, 15, 600) + grow * 2 * T, D = clamp(o.depth, 15, 600) + grow * 2 * T;
  let R = o.corner_r, z0 = 0, cells = null;
  if (o.gridfinity) {
    cells = [Math.max(1, Math.ceil((W + 0.5) / GF - 1e-6)), Math.max(1, Math.ceil((D + 0.5) / GF - 1e-6))];
    W = cells[0] * GF - 0.5; D = cells[1] * GF - 0.5; R = 3.75; z0 = GF_FOOT;
  }
  if (W < 2 * T + 5) W = 2 * T + 5;
  if (D < 2 * T + 5) D = 2 * T + 5;
  R = clamp(R, 0.5, Math.min(W, D) / 2 - 1);
  const H = z0 + Math.max(clamp(o.height, 10, 500) + grow * 2 * floor, 2 * floor + 8);
  const ch = clamp(o.chamfer, 0, Math.min(R, H / 5));
  const fillet = o.fillet > 0 ? clamp(o.fillet, 0.2, 1) : 0;
  const iw = W - 2 * T, id = D - 2 * T, ri = Math.max(R - T, 0.5);
  const zFloor = z0 + floor, zCeil = H - floor;
  const ext = texD + Math.min(1, wall / 3);          // hardware roots this deep into the wall

  const hinged = o.hinge !== 'none';
  const sc = SCREWS[o.screw] || SCREWS.M3;
  const nutR = sc.af / 2 / Math.cos(Math.PI / 6);
  const screwR = Math.max(sc.head / 2 + 0.3, nutR + 0.2) + 1.6;
  const pinD = clamp(o.pin_d, 1, 6);
  const barrelR = Math.max(o.barrel_d / 2, o.hinge === 'screw' ? screwR : o.hinge === 'pin' ? pinD / 2 + 1.8 : 3);

  // ── parting line: high at the hinge, sloping down to the front lip
  // what closes which side: [side, type, count]
  const wanted = (hinged ? [['front', o.closure, o.closure === 'magnets' ? o.magnet_n : o.latch_n]]
    : Object.keys(BOX_SIDES).map(sd => [sd, o[sd], o[sd + '_n']])).filter(c => c[1] !== 'none');
  const uses = t => wanted.some(c => c[1] === t);
  if (!hinged && !wanted.length) warnings.push('nothing holds the lift-off lid — choose a closure for at least one side');
  const rimH = uses('snap') ? clamp(o.rim_h, 3, 6) : clamp(o.rim_h, 0, 6);
  // both halves need a stretch of full wall between their chamfer (outside
  // and inside) and the rim, or the rim cuts a sliver loose
  const root = Math.max(ch, floor + Math.max(ch - wall / 2, 0));
  const lidMin = root + rimH + 1.5, lidMax = H - zFloor - 5;
  let zHinge = o.hinge === 'pip' ? z0 + (H - z0) / 2 : H - Math.min(Math.max(o.lid_h, lidMin), lidMax);
  if (o.hinge !== 'pip' && o.lid_h < lidMin && lidMin <= lidMax) warnings.push(`lid height raised to ${lidMin.toFixed(1)} mm to leave room for the chamfer and the rim`);
  if (H - zHinge < lidMin - 1e-9) warnings.push('the box is too low for this chamfer and rim — make it taller or the chamfer smaller');
  if (o.hinge === 'pip' && z0) warnings.push('print-in-place hinge: the gridfinity feet put the two halves at different heights — use another hinge or turn the feet off');
  const md = clamp(o.magnet_d, 2, 25), mh = clamp(o.magnet_h, 0.8, 12);

  // ── latch numbers, relative to its own axis (see `u, w` above)
  const latchOf = mag => {
    const pivotScrew = o.latch_pivot === 'screw';
    const r = pivotScrew ? screwR : pinD / 2 + 2.2;
    const minW = mag ? md + 0.3 + 2.4 : 6;
    const bw = Math.max(o.latch_w, minW);
    const st = pivotScrew ? screwStack(bw, sc, o.thread) : { a: 5, b: bw, c: 5, L: null, total: bw + 10 + 2 * GAP };
    const ua = r + 0.5, up = r + 0.9;                // axis: off the wall, above the lip
    const wt = -(up + 1.2), wb = wt - 3.5;           // catch: top and bottom of its outer edge
    const Rc = Math.hypot(ua - LUG, wb);             // the bearing face is an arc round the axis: load never pushes the latch open
    const us = 0.5 + SKIN;                           // magnet slot starts here
    const pi = LUG + 0.35;
    const po = Math.max(pi + (mag ? 3 : 2.4), mag ? us + mh + 0.3 + 0.9 : 0);
    const wm = -(Rc + PLAY + 1.2 + (md + 0.3) / 2);
    const len = mag ? -wm + md / 2 + 1 : Rc + PLAY + 4;
    return { mag, r, st, w: st.b, ua, up, wt, wb, Rc, us, pi, po, wm, len, pivotScrew, below: len - up };
  };
  const isLatch = uses('latch') || uses('maglatch');
  const tall = isLatch ? latchOf(uses('maglatch')) : null;    // the longest latch in use
  // the front wall must clear the floor, and hold whatever closes the box
  const minFront = Math.max(root + 1, isLatch ? tall.below + 2 : uses('magnets') ? 2 * mh + 6 : 0);
  const run = id * 0.34;                             // the middle third slopes
  // a lift-off lid is always flat: it has no hinge side to slope away from
  let drop = hinged && o.lid_shape === 'angle' ? Math.tan(clamp(o.lid_angle, 0, 70) * Math.PI / 180) * run : 0;
  const maxDrop = Math.max(0, zHinge - (z0 + minFront));
  if (drop > maxDrop + 1e-9) {
    drop = maxDrop;
    warnings.push('lid slope reduced so the front wall stays tall enough for the closure');
  }
  let zLip = zHinge - drop;
  if (isLatch && zLip - tall.below < z0 + 1) warnings.push(`the latch reaches ${tall.below.toFixed(0)} mm below the lip but the front wall is only ${(zLip - z0).toFixed(0)} mm — make the box taller or the lid lower`);
  if (isLatch && H - zLip < tall.up + Math.max(ch, 2)) warnings.push('the lid is too low at the front for the latch ears — raise the lid height');
  const yA = -id / 2 + id * 0.33, yB = yA + run;     // slope from (yA, zLip) to (yB, zHinge)

  // ── hinge
  const usable = W - 2 * R;
  const hinge = { type: o.hinge, r: barrelR, off: barrelR + 0.4, segs: [], groups: [], z: zHinge };
  hinge.y = D / 2 + hinge.off;
  const reachUp = hinge.off + barrelR * R2;
  if (hinged && H - zHinge < barrelR + 1) warnings.push('the lid is lower than the hinge barrel — raise the lid height');
  if (o.hinge === 'screw') {
    const st = screwStack(Math.max(o.knuckle_w, 5), sc, o.thread);
    if (!st.L) warnings.push('hinge knuckle is wider than the longest listed screw — make it narrower');
    const two = usable >= 2 * st.total + 2;
    if (!two && usable < st.total) warnings.push(`one screw hinge needs ${st.total.toFixed(0)} mm of straight back wall, there is ${usable.toFixed(0)} mm — smaller corners, narrower knuckles or a wider box`);
    hinge.stack = st;
    // `dir` points from the nut to the head; heads face outward
    hinge.groups = two ? [{ outer: -usable / 2, dir: -1 }, { outer: usable / 2, dir: 1 }] : [{ outer: st.total / 2, dir: 1 }];
    for (const g of hinge.groups) {
      const seg = (from, len, owner, role) => {
        const a = g.outer - g.dir * from, b = g.outer - g.dir * (from + len);
        hinge.segs.push({ x0: Math.min(a, b), x1: Math.max(a, b), owner, role });
      };
      seg(0, st.a, 'body', 'head');
      seg(st.a + GAP, st.b, 'lid', 'mid');
      seg(st.a + st.b + 2 * GAP, st.c, 'body', 'end');
    }
  } else if (hinged) {
    const gap = o.hinge === 'pip' ? clamp(o.pip_gap, 0.15, 0.8) : GAP;
    let n = Math.floor((usable + gap) / (Math.max(o.knuckle_w, 5) + gap));
    n = Math.max(3, n % 2 ? n : n - 1);
    const w = (usable - (n - 1) * gap) / n;
    if (w < 4) warnings.push('hinge knuckles are under 4 mm wide — smaller corners or a wider box');
    hinge.gap = gap; hinge.kw = w;
    for (let k = 0; k < n; k++) {
      const x = -usable / 2 + k * (w + gap);
      hinge.segs.push({ x0: x, x1: x + w, owner: k % 2 ? 'lid' : 'body', role: 'mid' });
    }
    hinge.cone = Math.max(0.8, Math.min(barrelR - 1.6, w - 1.6));
  }
  hinge.hole = o.hinge === 'screw' ? sc.d + 0.4 : o.hinge === 'pin' ? pinD + PIN_PLAY : 0;
  if (hinged && o.hinge !== 'pip' && H - zHinge < reachUp * 0.75) warnings.push('low lid: the hinge gusset is cut short — a lid height of ' + Math.ceil(reachUp + 1) + ' mm or more is stronger');

  // ── closure
  const fit = clamp(o.fit, 0, 0.5);
  const closures = [];
  for (const [side, type, count] of wanted) {
    const across = side === 'front' || side === 'back';
    const c = { side, type, rot: BOX_SIDES[side], half: (across ? D : W) / 2, usable: (across ? W : D) - 2 * R, across, latch: null, magnets: null };
    if (type === 'magnets') {
      const bore = md + 0.4, ph = mh + 0.4, lobe = bore / 2 + 0.9;
      const roof = clamp(o.magnet_roof, 0.4, 3), snap = clamp(o.magnet_snap, 0.05, 0.6);
      const span = c.usable - 2 * lobe;
      let n = Math.max(1, Math.round(count));
      const fits = Math.max(1, Math.floor(Math.max(0, span) / (2 * lobe + 1)) + 1);
      if (n > fits) { warnings.push(`only ${fits} magnet pair(s) fit across the ${side}`); n = fits; }
      // ridge centres: ±rx off the channel's axis, ry before the seat, just touching the seated disc
      const rx = md / 2 - snap + RIDGE, ry = Math.sqrt((md / 2 + RIDGE + 0.05) ** 2 - rx ** 2);
      c.magnets = { xs: spread(n, Math.max(0, span)), bore, ph, lobe, roof, embedded: o.magnet_insert === 'embedded',
                    snap, neck: md - 2 * snap, rx, ry, ci: Math.max(md / 2 + 1, ry + RIDGE),
                    pauseBody: zLip - roof, pauseLid: H - (zLip + PARTING + roof) };
    } else if (type === 'latch' || type === 'maglatch') {
      const L = latchOf(type === 'maglatch');
      const n = clamp(Math.round(count), 1, 4), tot = Math.max(L.st.total, L.w + 0.8 + 6);
      L.n = Math.max(1, Math.min(n, Math.floor((c.usable + 4) / (tot + 4))));
      if (L.n < n) warnings.push(`only ${L.n} latch(es) fit across the ${side}`);
      if (tot > c.usable + 2 * ch) warnings.push(`the latch is wider than the straight part of the ${side} wall`);
      if (L.pivotScrew && !L.st.L) warnings.push('latch is wider than the longest listed screw — make it narrower');
      L.xs = spread(L.n, L.n > 1 ? c.usable - tot : 0);
      L.tot = tot;
      L.y = -c.half - L.ua; L.z = zLip + L.up;       // the latch axis, before the turn to its side
      // magnet in the wall: click-in from the inside; a pad thickens a thin wall
      L.need = SKIN + mh + 0.2 + 0.5;
      L.pad = L.mag ? Math.max(0, L.need - T) : 0;
      L.zm = L.z + L.wm;
      if (L.mag && ch - (L.zm - md / 2 - z0) > 0.4) warnings.push('the wall magnet reaches down into the chamfer — make the chamfer smaller or the box taller');
      if (L.mag && L.zm - md / 2 < zFloor + 0.5) warnings.push('the wall magnet sits at floor level — make the box taller to reach its pocket');
      c.latch = L;
    }
    closures.push(c);
  }
  const front = closures.find(c => c.side === 'front');
  const latches = closures.filter(c => c.latch), rims = closures.filter(c => c.magnets);

  // ── dividers
  const free = !!o.div_layout;
  const nx = free ? 0 : clamp(Math.round(o.div_x), 0, 20), ny = free ? 0 : clamp(Math.round(o.div_y), 0, 20), dt = clamp(o.div_t, 0.4, 6);
  const at = (n, len) => Array.from({ length: n }, (_, k) => -len / 2 + (k + 1) * (len + dt) / (n + 1) - dt / 2);
  // ── inner tub: takes over the dividers
  let tub = null;
  if (o.tub !== 'none') {
    const mat = TUB_MATERIALS[o.tub] ? o.tub : 'same', { soft, label } = TUB_MATERIALS[mat];
    const tw = clamp(o.tub_wall, 0.8, 5), tf = clamp(o.tub_floor, 0.6, 5), play = clamp(o.tub_fit, 0.05, 1);
    // a pad behind a wall magnet stands into the box: the whole side of the tub steps back, so it can drop past
    const pad = sd => { const c = closures.find(q => q.side === sd); return c && c.latch && c.latch.pad ? c.latch.pad + 0.1 : 0; };
    const x0 = -iw / 2 + pad('left') + play, x1 = iw / 2 - pad('right') - play, y0 = -id / 2 + pad('front') + play, y1 = id / 2 - pad('back') - play;
    const zb = zFloor + 0.2, top = zb + clamp(o.tub_h, 0.2, 1) * (zHinge - 0.5 - zb);
    tub = { mat, soft, label, wall: tw, floor: tf, fit: play, x0, x1, y0, y1, w: x1 - x0, d: y1 - y0, zb, top,
            r: Math.max(ri - play, 0.5), ch: Math.max(ch - wall / 2, 0.001), name: mat === 'same' ? 'tub' : 'tub_' + mat };
    if (tub.w - 2 * tw < 8 || tub.d - 2 * tw < 8 || Math.min(top, zLip - 0.5) - zb - tf < 4) warnings.push('the tub has almost no room inside — make the box bigger or the tub wall thinner');
    if (soft && tw < 1.2) warnings.push(`a ${label} tub under 1.2 mm walls will flop — use 1.6 mm or more`);
    if (soft && dt < 1.2 && (nx || ny || free)) warnings.push(`${label} dividers under 1.2 mm will flop — use 1.6 mm or more`);
    tub.magnetsFirst = closures.some(c => c.magnets || (c.latch && c.latch.mag));   // the tub covers their pockets
  }
  const room = tub ? { w: tub.w - 2 * tub.wall, d: tub.d - 2 * tub.wall, cx: (tub.x0 + tub.x1) / 2, cy: (tub.y0 + tub.y1) / 2, z: tub.zb + tub.floor, top: tub.top }
                   : { w: iw, d: id, cx: 0, cy: 0, z: zFloor, top: zHinge };
  const dividers = { x: at(nx, room.w).map(v => v + room.cx), y: at(ny, room.d).map(v => v + room.cy), t: dt, room, top: room.z + clamp(o.div_h, 0.05, 1) * (room.top - room.z) };
  const inside = planLayout(o.div_layout || {}, room.w, room.d, dt);
  dividers.free = free ? inside.divs.map(v => {
    const [cc, ca] = v.dir === 'v' ? [room.cx, room.cy] : [room.cy, room.cx];
    return { dir: v.dir, c: v.c + cc, a0: v.a0 + ca, a1: v.a1 + ca };
  }) : [];
  dividers.cells = free ? inside.cells : null;
  if (free ? inside.cells.some(c => c.w < 5 - 1e-6 || c.d < 5 - 1e-6) : (nx && (room.w - nx * dt) / (nx + 1) < 5) || (ny && (room.d - ny * dt) / (ny + 1) < 5)) warnings.push('compartments narrower than 5 mm');
  if (!tub) for (const c of closures) {
    // positions along a wall, turned to its side
    const xs = c.magnets && !c.magnets.embedded ? c.magnets.xs : c.latch && c.latch.mag ? c.latch.xs : [];
    const flip = c.side === 'back' || c.side === 'left' ? -1 : 1;
    // free dividers count only where they reach this wall
    const reach = (c.across ? room.d : room.w) / 2 - 1e-6, mid = c.across ? room.cy : room.cx, far = c.side === 'back' || c.side === 'right';
    const at = [...(c.across ? dividers.x : dividers.y), ...dividers.free
      .filter(v => v.dir === (c.across ? 'v' : 'h') && (far ? v.a1 - mid >= reach : v.a0 - mid <= -reach)).map(v => v.c)];
    if (xs.some(x => at.some(v => Math.abs(v - flip * x) < md / 2 + dt / 2))) { warnings.push(`a divider stands in front of a magnet pocket (${c.side}) — change the divider count`); break; }
  }
  if (o.hinge === 'pip') warnings.push('print-in-place: prints open, flat, as one piece — free the hinge gently after cooling');

  // ── weak-point checks (analytic)
  const strength = [];
  const check = (label, value, limit) => strength.push({ label, value, limit, ok: value >= limit - 1e-9 });
  if (hinge.hole) {
    check('plastic round the hinge pin', barrelR - hinge.hole / 2, 1.6);
    if (o.hinge === 'screw') check('plastic round the screw head / nut', barrelR - screwR + 1.6, 1.5);
  }
  if (hinged) check('hinge root height', Math.min(reachUp, H - zHinge), barrelR + 1);
  check('wall behind the pattern', T - texD, 1.6);
  if (rimH > 0) check('rim thickness', wall / 2 - fit, 0.8);
  for (const s of strength) if (!s.ok) warnings.push(`Weak point: ${s.label} is ${s.value.toFixed(1)} mm (needs ${s.limit.toFixed(1)} mm)`);

  // ── shopping list
  const bom = [];
  const screws = new Map();
  const addScrew = (L, n) => L && screws.set(L, (screws.get(L) || 0) + n);
  if (o.hinge === 'screw') addScrew(hinge.stack.L, hinge.groups.length);
  for (const { latch: L } of latches) if (L.pivotScrew) addScrew(L.st.L, L.n);
  let nScrews = 0;
  for (const [L, n] of screws) { bom.push(`${n} × ${o.screw}×${L} socket-head screw`); nScrews += n; }
  if (nScrews && o.thread === 'nut') bom.push(`${nScrews} × ${o.screw} nut`);
  if (o.hinge === 'pin') bom.push(`1 × ⌀${pinD} mm pin, ${(usable - 2).toFixed(0)} mm`);
  const pins = new Map();
  for (const { latch: L } of latches) if (!L.pivotScrew) { const mm = (L.st.total - 1.5).toFixed(0); pins.set(mm, (pins.get(mm) || 0) + L.n); }
  for (const [mm, n] of pins) bom.push(`${n} × ⌀${pinD} mm pin, ${mm} mm`);
  const nMag = closures.reduce((n, c) => n + (c.magnets ? 2 * c.magnets.xs.length : c.latch && c.latch.mag ? 2 * c.latch.n : 0), 0);
  if (nMag) bom.push(`${nMag} × ⌀${md}×${mh} mm magnet`);

  return {
    o, W, D, H, R, T, wall, floor, texD, ch, fillet, iw, id, ri, z0, cells, zFloor, zCeil, zHinge, zLip, yA, yB, ext, usable,
    hinged, hinge, closures, latch: latches[0]?.latch ?? null, magnets: rims[0]?.magnets ?? null, front, tub, md, mh, rimH, fit, dividers, sc, nutR, pinD, strength, bom, warnings,
  };
}

// ── Geometry (Manifold) ─────────────────────────────────────
// Returns the parts closed, in place, as { name, kind, p, i }, plus the
// bought hardware as plain cylinders for the preview.
export function buildBox(params, MF) {
  const P = planBox(params);
  const { Manifold, CrossSection } = MF;
  const { o } = P;
  const keep = [];
  const k = x => (keep.push(x), x);
  const toMesh = (man, name, kind, extra = {}) => {
    const m = man.getMesh();
    return { name, kind, p: Array.from(m.vertProperties), i: Array.from(m.triVerts), ...extra };
  };

  // 2D: rounded rectangle, polygon, disc, half-plane-free booleans
  const rr = (w, d, r) => {
    r = clamp(r, 0.05, Math.min(w, d) / 2 - 0.01);
    return k(k(CrossSection.square([w - 2 * r, d - 2 * r], true)).offset(r, 'Round', 2, 64));
  };
  const poly = pts => k(new CrossSection([pts], 'NonZero'));
  const disc = (r, x, y, n = 64) => k(k(CrossSection.circle(r, n)).translate([x, y]));
  const uni = list => k(list.reduce((a, b) => k(a.add(b))));
  // 3D: z-prism, prism along x of a (y, z) section, prism along −y of an (x, z) section
  const prism = (cs, a, b) => k(k(cs.extrude(b - a)).translate([0, 0, a]));
  const alongX = (cs, a, b) => k(k(cs.extrude(b - a)).transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, a, 0, 0, 1]));
  const alongNegY = (cs, yFrom, len) => k(k(cs.extrude(len)).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, yFrom, 0, 1]));
  const box = (x0, x1, y0, y1, a, b) => k(k(Manifold.cube([x1 - x0, y1 - y0, b - a])).translate([x0, y0, a]));
  const loft = (...slices) => k(Manifold.hull(slices.map(([cs, z]) => prism(cs, z, z + 0.001))));
  const sum = list => list.length === 1 ? list[0] : k(Manifold.union(list));

  // (u, w) → (y, z) on the back (+1) or front (−1) wall, `half` away from the middle
  const place = (side, zRef, half = P.D / 2) => ([u, w]) => [side * (half + u), zRef + w];

  // Where a 45° root runs out onto the chamfered edge the wall has stepped
  // back, and the tip would start in mid-air. This wedge follows the wall
  // in. The root's sloped face is w = c − u, measured from zRef toward `dir`.
  // A big chamfer or a thin wall steps back further than the wall is thick:
  // there the wedge reaches all the way, and `rooted` cuts off what would
  // stand into the box.
  const eDeep = Math.min(P.T - 0.2, P.ext + P.ch), deep = P.ch > 3 || P.wall < 3, eFoot = deep ? P.ext + P.ch : eDeep;
  let cavityOf = null;
  const rooted = (m, c) => deep && P.ch >= 0.05 ? k(m.subtract(c && c.rot ? k(cavityOf.rotate([0, 0, -c.rot])) : cavityOf)) : m;
  const chamferAt = (zRef, dir) => dir < 0 && P.z0 ? Infinity : Math.abs((dir > 0 ? P.H : 0) - zRef) - P.ch;
  const chamferFoot = (at, zRef, dir, c) => {
    const w = Math.max(chamferAt(zRef, dir) - 0.3, P.rimH + 0.6);
    return P.ch < 0.05 || c + P.ext <= w || c + eFoot <= w + 0.05 ? [] : [poly([[-eFoot, dir * w], [c - w, dir * w], [-eFoot, dir * (c + eFoot)]].map(at))];
  };

  // Knuckle: barrel + a root that leaves the wall at 45° toward `dir`
  // (−1 down for the body, +1 up for the lid), so it prints support-free
  // and carries the load into a tall patch of wall.
  const ear = (side, zRef, u, r, dir, half) => {
    const at = place(side, zRef, half);
    const e = P.ext, s = dir > 0 ? PARTING : 0;
    const [cy, cz] = at([u, 0]);
    const root = zBase => poly([[-e, zBase], [u, zBase], [u + r / R2, dir * r / R2], [-e, dir * (u + r * R2 + e)]].map(at));
    return uni([root(side > 0 ? s : 0), disc(r, cy, cz), ...chamferFoot(at, zRef, dir, u + r * R2)]);
  };
  const xCyl = (r, y, z, a, b, n = 48) => alongX(disc(r, y, z, n), a, b);
  // Hole for a screw that cuts its own thread: wide enough to pass the
  // screw, with ribs along it that reach in to the tapping size. The
  // screw cuts only the ribs, so it turns easily and the barrel does not
  // split. A rib hanging from the ceiling would print in mid-air, so there
  // the hole is closed by a flat, a short bridge. `up` is +1 for the body
  // and −1 for the lid, which prints upside down.
  const tapHole = (y, z, a, b, up) => {
    const { d, tap } = P.sc, rOut = d / 2 + 0.15, rTip = tap / 2 - 0.05, w = Math.max(1.2, d * 0.35);
    let cs = k(k(CrossSection.circle(rOut, 48)).intersect(poly([[-9, -9], [9, -9], [9, rTip], [-9, rTip]])));
    for (const ang of d < 4 ? [210, 330] : [180, 240, 300, 360])
      cs = k(cs.subtract(k(poly([[rTip, -w / 2], [rOut + 1, -w / 2], [rOut + 1, w / 2], [rTip, w / 2]]).rotate(ang))));
    if (up < 0) cs = k(cs.rotate(180));
    return alongX(k(cs.translate([y, z])), a, b);
  };
  // a piece made for the front wall, turned to side `c`
  const turned = (c, m) => c.rot ? k(m.rotate([0, 0, c.rot])) : m;
  const turnedPart = (c, h) => {
    const [x, y, z] = h.c;
    const q = { 0: [x, y], 180: [-x, -y], '-90': [y, -x], 90: [-y, x] }[c.rot];
    const axis = Math.abs(c.rot) === 90 ? { x: 'y', y: 'x', z: 'z' }[h.axis] : h.axis;
    return { ...h, axis, c: [q[0], q[1], z] };
  };

  try {
    const HG = P.hinge;

    // ── shell ──
    const zOut = P.z0 ? P.z0 - 0.25 : 0, chB = P.z0 ? 0.001 : Math.max(P.ch, 0.001), chT = Math.max(P.ch, 0.001);
    let outer = loft([rr(P.W - 2 * chB, P.D - 2 * chB, P.R - chB), zOut], [rr(P.W, P.D, P.R), zOut + chB],
                     [rr(P.W, P.D, P.R), P.H - chT - 0.001], [rr(P.W - 2 * chT, P.D - 2 * chT, P.R - chT), P.H - 0.001]);
    if (P.cells) {
      const feet = [];
      for (let a = 0; a < P.cells[0]; a++) for (let b = 0; b < P.cells[1]; b++) {
        const f = sum([loft([rr(35.6, 35.6, 0.8), 0], [rr(37.2, 37.2, 1.6), 0.8], [rr(37.2, 37.2, 1.6), 2.6]),
                       loft([rr(37.2, 37.2, 1.6), 2.59], [rr(41.5, 41.5, 3.75), GF_FOOT])]);
        feet.push(k(f.translate([(a - (P.cells[0] - 1) / 2) * GF, (b - (P.cells[1] - 1) / 2) * GF, 0])));
      }
      outer = sum([outer, ...feet]);
    }
    const hullOf = outer;                              // before the pattern is cut
    const ci = Math.max(P.ch - P.wall / 2, 0.001);
    const cavity = loft([rr(P.iw - 2 * ci, P.id - 2 * ci, P.ri - ci), P.zFloor], [rr(P.iw, P.id, P.ri), P.zFloor + ci],
                        [rr(P.iw, P.id, P.ri), P.zCeil - ci - 0.001], [rr(P.iw - 2 * ci, P.id - 2 * ci, P.ri - ci), P.zCeil - 0.001]);
    cavityOf = cavity;
    if (P.texD > 0) {
      const g = patternCutters();
      if (g) outer = k(outer.subtract(g));
    }
    const shell = k(outer.subtract(cavity));

    // ── split along the parting profile ──
    const far = 2 * Math.max(P.W, P.D) + 50;
    const line = dz => [[far, P.zHinge + dz], [P.yB, P.zHinge + dz], [P.yA, P.zLip + dz], [-far, P.zLip + dz]];
    const below = dz => poly([[-far, -50], [far, -50], ...line(dz)]);
    const band = (a, b) => poly([...line(b), ...line(a).reverse()]);
    const wide = far;
    let body = k(shell.intersect(alongX(below(0), -wide, wide)));
    let lid = k(shell.subtract(alongX(below(PARTING), -wide, wide)));

    // ── dividers, in the body or in the tub ──
    const V = P.dividers;
    const walls = () => {
      const { w, d, cx, cy, z } = V.room, e = 0.3;
      return sum([...V.x.map(x => box(x - V.t / 2, x + V.t / 2, cy - d / 2 - e, cy + d / 2 + e, z - e, V.top)),
                  ...V.y.map(y => box(cx - w / 2 - e, cx + w / 2 + e, y - V.t / 2, y + V.t / 2, z - e, V.top)),
                  ...V.free.map(v => v.dir === 'v' ? box(v.c - V.t / 2, v.c + V.t / 2, v.a0 - e, v.a1 + e, z - e, V.top)
                                                   : box(v.a0 - e, v.a1 + e, v.c - V.t / 2, v.c + V.t / 2, z - e, V.top))]);
    };
    const divided = V.x.length || V.y.length || V.free.length;
    let tub = null;
    if (P.tub) {
      const U = P.tub, cx = (U.x0 + U.x1) / 2, cy = (U.y0 + U.y1) / 2, c = Math.min(U.ch, U.w / 4, U.d / 4);
      const at = m => k(m.translate([cx, cy, 0]));
      const out = at(loft([rr(U.w - 2 * c, U.d - 2 * c, U.r - c), U.zb], [rr(U.w, U.d, U.r), U.zb + c], [rr(U.w, U.d, U.r), U.top - 0.001]));
      const iw = U.w - 2 * U.wall, id = U.d - 2 * U.wall, r = Math.max(U.r - U.wall, 0.5), zf = U.zb + U.floor;
      const inn = at(loft([rr(iw - 2 * c, id - 2 * c, r - c), zf], [rr(iw, id, r), zf + c], [rr(iw, id, r), P.H + 5]));
      tub = k(out.subtract(inn));
      if (divided) tub = k(tub.add(k(walls().intersect(out))));
      tub = k(tub.intersect(alongX(below(-0.5), -wide, wide)));       // clear of the lid, slope and all
    } else if (divided) {
      const clip = k(alongX(below(-0.4), -wide, wide).intersect(prism(rr(P.iw + 0.6, P.id + 0.6, P.ri + 0.3), P.zFloor - 0.3, P.H)));
      body = k(body.add(k(walls().intersect(clip))));
    }

    // ── alignment rim: tongue on the body, recess in the lid ──
    if (P.rimH > 0) {
      const tw = P.wall / 2 - P.fit;
      const ring = t => k(rr(P.iw + 2 * t, P.id + 2 * t, P.ri + t).subtract(rr(P.iw, P.id, P.ri)));
      let tongue = k(prism(ring(tw), 0, P.H).intersect(alongX(band(-0.4, P.rimH), -wide, wide)));
      const wider = k(rr(P.iw + P.wall, P.id + P.wall, P.ri + P.wall / 2).subtract(rr(P.iw - 1, P.id - 1, P.ri)));
      let recess = k(prism(wider, 0, P.H).intersect(alongX(band(-0.4, P.rimH + 0.2), -wide, wide)));
      for (const c of P.closures) if (c.magnets) {
        // the pockets need the full wall at the parting face: no rim there
        const M = c.magnets;
        const slot = m => turned(c, sum(M.xs.map(x => box(x - M.lobe - m, x + M.lobe + m, -2 * c.half, -c.half + P.T + 1, 0, P.H))));
        tongue = k(tongue.subtract(slot(0.5)));
        recess = k(recess.subtract(slot(0.2)));
      }
      body = k(body.add(tongue));
      lid = k(lid.subtract(recess));
      for (const c of P.closures) if (c.type === 'snap') {
        const half = c.usable * 0.35, inn = c.half - P.T, zc = P.zLip + P.rimH / 2, dp = clamp(o.snap_d, 0.05, 0.8);
        const wedge = (y, d, h) => poly([[0.1 - y, zc - h], [-y - d, zc], [0.1 - y, zc + h]]);
        body = k(body.add(turned(c, alongX(wedge(inn + tw, P.fit + dp, 0.8), -half, half))));
        lid = k(lid.subtract(turned(c, alongX(wedge(inn + P.wall / 2, dp + 0.1, 1), -half - 0.5, half + 0.5))));
      }
    }

    const hardware = [];

    // ── hinge ──
    if (P.hinged) {
      const zTopClip = m => k(m.intersect(box(-wide, wide, -far, far, P.z0, P.H)));
      const earB = ear(1, HG.z, HG.off, HG.r, -1), earL = ear(1, HG.z, HG.off, HG.r, 1);
      const add = { body: [], lid: [] }, cut = { body: [], lid: [] };
      for (const s of HG.segs) add[s.owner].push(rooted(zTopClip(alongX(s.owner === 'body' ? earB : earL, s.x0, s.x1))));
      const bore = (r, a, b, n) => xCyl(r, HG.y, HG.z, Math.min(a, b), Math.max(a, b), n);
      if (HG.type === 'screw') {
        const st = HG.stack, sc = P.sc;
        for (const g of HG.groups) {
          const x = t => g.outer - g.dir * t;       // t = depth from the head side
          const shank = bore(HG.hole / 2, x(-1), x(st.total - (o.thread === 'nut' ? -1 : st.c)));
          cut.lid.push(shank); cut.body.push(shank, bore(sc.head / 2 + 0.3, x(-1), x(sc.headH + 0.3)));
          if (o.thread === 'nut') cut.body.push(bore(P.nutR + 0.18, x(st.total - sc.nutT - 0.3), x(st.total + 0.6), 6));
          else {
            const [a, b] = [x(st.total - st.c - 0.1), x(st.total + 1)];
            cut.body.push(tapHole(HG.y, HG.z, Math.min(a, b), Math.max(a, b), 1));
          }
          if (st.L) hardware.push({ type: 'screw', owner: 'body', axis: 'x', d: sc.d, h: st.L, c: [x(sc.headH + 0.3 + st.L / 2), HG.y, HG.z] },
                                  { type: 'screw', owner: 'body', axis: 'x', d: sc.head, h: sc.headH, c: [x(0.3 + sc.headH / 2), HG.y, HG.z] });
        }
      } else if (HG.type === 'pin') {
        // open at the left, blind at the right: the pin cannot walk out that way
        const hole = bore(HG.hole / 2, -P.usable / 2 - 1, P.usable / 2 - 1.5);
        cut.body.push(hole); cut.lid.push(hole);
        hardware.push({ type: 'screw', owner: 'body', axis: 'x', d: P.pinD, h: P.usable - 2, c: [-0.8, HG.y, HG.z] });
      } else {
        // print-in-place: a 45° cone on every knuckle turns in a socket in the next one
        const c = HG.gap, rb = HG.r - 1.2, hc = HG.cone;
        const cone = (r, x, h) => k(k(k(Manifold.cylinder(h, r, r - h, 48)).rotate([0, 90, 0])).translate([x, HG.y, HG.z]));
        HG.segs.slice(0, -1).forEach((s, j) => {
          const next = HG.segs[j + 1];
          add[s.owner].push(cone(rb + 0.05, s.x1 - 0.05, Math.min(hc, rb - 0.2) + 0.05));
          cut[next.owner].push(cone(rb + (R2 - 1) * c + 0.05, next.x0 - 0.05, Math.min(hc, rb - 0.2) + 0.05));
        });
      }
      // sockets are cut from the knuckles before the cones go on
      if (HG.type === 'pip') {
        const cones = { body: [], lid: [] };
        for (const w of ['body', 'lid']) { const n = HG.segs.filter(s => s.owner === w).length; cones[w] = add[w].splice(n); }
        const make = w => { let m = sum(add[w]); if (cut[w].length) m = k(m.subtract(sum(cut[w]))); return cones[w].length ? sum([m, ...cones[w]]) : m; };
        body = k(body.add(make('body'))); lid = k(lid.add(make('lid')));
      } else {
        body = k(k(body.add(sum(add.body))).subtract(sum(cut.body)));
        lid = k(k(lid.add(sum(add.lid))).subtract(sum(cut.lid)));
      }
    }

    // ── magnets in the rim ──
    for (const c of P.closures) if (c.magnets) {
      const M = c.magnets, yIn = -c.half + P.T, yc = yIn - M.ci, out = Math.max(0, M.ci + M.lobe - P.T);
      const h = M.ph + M.roof + 0.8;
      // `dir`: −1 hangs below the parting (body), +1 stands above it (lid)
      const boss = (x, z, dir) => {
        const lo = dir < 0 ? z - h : z, slab = (y, r, a, b) => box(x - r, x + r, y - 0.2, y, a, b);
        const wallY = -c.half + P.ext;
        return k(Manifold.hull([k(k(Manifold.cylinder(h, M.lobe, M.lobe, 48)).translate([x, yc, lo])),
          slab(wallY, M.lobe, dir < 0 ? z - h - out - P.ext : z, dir < 0 ? z : z + h + out + P.ext),
          ...(P.ch > 0 && h + out + P.ext > chamferAt(z, dir) ? [slab(-c.half + eDeep, M.lobe, ...(dir < 0 ? [z - h - out - eDeep, z - h] : [z + h, z + h + out + eDeep]))] : [])]));
      };
      const pocket = (x, z, dir) => {
        const lo = dir < 0 ? z - M.roof - M.ph : z + M.roof;
        const bore = k(k(Manifold.cylinder(M.ph, M.bore / 2, M.bore / 2, 48)).translate([x, yc, lo]));
        if (M.embedded) return bore;
        // an open channel, minus two half-height ridges on the side that prints first
        const channel = sum([bore, box(x - M.bore / 2, x + M.bore / 2, yc, yIn + 1, lo, lo + M.ph)]);
        const ridge = s => k(k(Manifold.cylinder(M.ph / 2 + 0.1, RIDGE, RIDGE, 32)).translate([x + s * M.rx, yc + M.ry, dir < 0 ? lo - 0.1 : lo + M.ph / 2]));
        return k(channel.subtract(sum([ridge(-1), ridge(1)])));
      };
      const zb = P.zLip, zl = P.zLip + PARTING;
      const inside = m => {
        const b = k(m.intersect(box(-wide, wide, -far, yIn, P.z0, P.H)));
        // a big chamfer on a thin wall steps back past the boss: keep it from coming out through the chamfer
        const at = turned(c, b), proud = k(at.subtract(hullOf));
        return proud.volume() > 1e-3 ? k(at.intersect(hullOf)) : at;
      };
      body = k(k(body.add(inside(sum(M.xs.map(x => boss(x, zb, -1)))))).subtract(turned(c, sum(M.xs.map(x => pocket(x, zb, -1))))));
      lid = k(k(lid.add(inside(sum(M.xs.map(x => boss(x, zl, 1)))))).subtract(turned(c, sum(M.xs.map(x => pocket(x, zl, 1))))));
      for (const x of M.xs) hardware.push(...[
        { type: 'magnet', owner: 'body', axis: 'z', d: P.md, h: P.mh, c: [x, yc, zb - M.roof - M.ph / 2] },
        { type: 'magnet', owner: 'lid', axis: 'z', d: P.md, h: P.mh, c: [x, yc, zl + M.roof + M.ph / 2] }].map(h => ({ ...turnedPart(c, h), side: c.side })));
    }

    // ── finger tab ──
    if (o.handle && !P.front?.latch) {
      const M = P.front?.magnets;
      const at = place(-1, P.zLip + PARTING), hd = 4, half = Math.min(P.usable, Math.max(12, P.W * 0.3)) / 2;
      // rooted in the wall, but short of the snap groove
      const e = P.front?.type === 'snap' ? Math.min(P.ext, Math.max(0.05, P.texD + P.wall / 2 - clamp(o.snap_d, 0.05, 0.8) - 0.15)) : P.ext;
      const tab = alongX(uni([poly([[-e, 0], [hd, 0], [hd, 1.4], [-e, 1.4 + hd + e]].map(at)), ...chamferFoot(at, P.zLip + PARTING, 1, 1.4 + hd)]), -half, half);
      let t = rooted(k(tab.intersect(box(-wide, wide, -far, far, 0, P.H))));
      if (M) t = k(t.subtract(sum(M.xs.map(x => k(k(Manifold.cylinder(P.H, M.lobe - 0.3, M.lobe - 0.3, 48)).translate([x, -P.id / 2 - M.ci, 0]))))));
      lid = k(lid.add(t));
    }

    // ── latches ──
    const flaps = [], flapSolids = [];
    for (const c of P.closures) if (c.latch) {
      const L = c.latch, at = place(-1, L.z, c.half), st = L.st;
      const [ay, az] = [L.y, L.z];
      const rect = (u0, u1, w0, w1) => poly([[u0, w0], [u1, w0], [u1, w1], [u0, w1]].map(at));
      const snap = !L.mag;
      const earSec = ear(-1, L.z, L.ua, L.r, 1, c.half);
      const lugEar = uni([poly([[-P.ext, L.wt], [LUG, L.wt], [LUG, L.wb], [-P.ext, L.wb - LUG - P.ext]].map(at)), ...chamferFoot(at, L.z, -1, LUG - L.wb)]);
      // catch: a bar bridged between two gusseted ears, its underside an arc round the latch axis
      let bar = k(rect(-P.ext, LUG, L.wb - 1, L.wt).intersect(disc(L.Rc, ay, az, 180)));
      if (snap) bar = k(bar.subtract(k(rect(-0.01, 1.9, L.wb - 2, L.wb + 3).subtract(disc(L.Rc - 0.45, ay, az, 180)))));
      // latch: barrel, plate, and a hook that closes under the bar
      let hook = k(rect(0.5, L.po, -L.len, 0).subtract(disc(L.Rc + PLAY, ay, az, 180)));
      if (snap) hook = k(hook.add(k(rect(0.5, 1.5, -L.len, 0).subtract(disc(L.Rc - 0.2, ay, az, 180)))));
      const pull = poly([[L.po - 0.1, -L.len], [L.po + 3, -L.len], [L.po + 3, -L.len + 1.5], [L.po - 0.1, -L.len + 5]].map(at));
      const flapSec = uni([disc(L.r, ay, az), rect(L.pi, L.po, -L.len, 0), hook, pull]);
      const addB = [], cutB = [], addL = [], cutL = [], bought = [];
      L.xs.forEach(xc => {
        const name = `latch_${flaps.length + 1}`;
        const x0 = xc - st.total / 2;                // nut side → head side runs −x → +x
        const f0 = x0 + st.c + GAP, f1 = f0 + st.b, xf = (f0 + f1) / 2, xe = x0 + st.total;
        addL.push(rooted(alongX(earSec, x0, x0 + st.c), c), rooted(alongX(earSec, f1 + GAP, xe), c));
        const hb = st.b / 2 + 0.4;
        addB.push(alongX(bar, xf - hb - 0.5, xf + hb + 0.5), rooted(alongX(lugEar, xf - hb - 3, xf - hb), c), rooted(alongX(lugEar, xf + hb, xf + hb + 3), c));
        let flap = alongX(flapSec, f0, f1);
        const cyl = (r, a, b, seg) => xCyl(r, ay, az, a, b, seg);
        if (L.pivotScrew) {
          const { sc } = P;
          cutL.push(cyl(sc.d / 2 + 0.2, f1, xe + 1), cyl(sc.head / 2 + 0.3, xe - sc.headH - 0.3, xe + 1));
          if (o.thread === 'nut') cutL.push(cyl(sc.d / 2 + 0.2, x0 - 1, f0), cyl(P.nutR + 0.18, x0 - 1, x0 + sc.nutT + 0.3, 6));
          else cutL.push(tapHole(ay, az, x0 - 1, f0, -1));
          flap = k(flap.subtract(cyl(sc.d / 2 + 0.25, f0 - 1, f1 + 1)));
          if (st.L) bought.push({ type: 'screw', owner: 'lid', axis: 'x', d: sc.d, h: st.L, c: [xe - sc.headH - 0.3 - st.L / 2, ay, az] },
                                  { type: 'screw', owner: 'lid', axis: 'x', d: sc.head, h: sc.headH, c: [xe - 0.3 - sc.headH / 2, ay, az] });
        } else {
          const hr = (P.pinD + PIN_PLAY) / 2;
          cutL.push(cyl(hr, x0 + 1.2, xe + 1));
          flap = k(flap.subtract(cyl(hr, f0 - 1, f1 + 1)));
          bought.push({ type: 'screw', owner: 'lid', axis: 'x', d: P.pinD, h: st.total - 1.5, c: [xc + 0.6, ay, az] });
        }
        if (L.mag) {
          const d = P.md, h = P.mh, zm = L.zm;
          // latch magnet: slides up from the hidden lower end and clicks past the neck
          const slot = uni([disc((d + 0.3) / 2, xf, zm, 48), poly([[xf - (d - 0.4) / 2, zm], [xf + (d - 0.4) / 2, zm], [xf + (d - 0.4) / 2, L.z - L.len - 1], [xf - (d - 0.4) / 2, L.z - L.len - 1]])]);
          flap = k(flap.subtract(alongNegY(slot, -c.half - L.us, h + 0.3)));
          // wall magnet: pushed in from inside the box, pulled into its seat by the latch
          const yOut = -c.half + SKIN, yIn = -c.half + P.T + L.pad, hh = d / 2 + 2, half = d / 2 + 2;
          if (L.pad > 0) {
            const pad = alongX(poly([[-c.half + P.T - 0.5, zm + hh], [yIn, zm + hh], [yIn, zm - hh], [-c.half + P.T - 0.5, zm - hh - L.pad - 0.5]]), xf - half, xf + half);
            // not out through a big chamfer
            addB.push(deep ? k(pad.intersect(c.rot ? k(hullOf.rotate([0, 0, -c.rot])) : hullOf)) : pad);
          }
          cutB.push(alongNegY(disc((d + 0.25) / 2, xf, zm, 48), yOut + h + 0.2, h + 0.2),
                    alongNegY(disc((d - 0.35) / 2, xf, zm, 48), yIn + 1, yIn + 1 - yOut));
          bought.push({ type: 'magnet', owner: 'body', axis: 'y', d, h, c: [xf, yOut + h / 2, zm] },
                        { type: 'magnet', owner: name, axis: 'y', d, h, c: [xf, -c.half - L.us - 0.15 - h / 2, zm] });
        }
        const placed = turned(c, flap);
        flaps.push(toMesh(placed, name, 'latch', { side: c.side, rot: c.rot, axis: { y: ay, z: az } }));
        flapSolids.push([name, placed]);
      });
      const inBox = m => k(m.intersect(box(-wide, wide, -far, far, 0, P.H)));
      body = k(body.add(turned(c, inBox(sum(addB)))));
      if (cutB.length) body = k(body.subtract(turned(c, sum(cutB))));
      lid = k(k(lid.add(turned(c, inBox(sum(addL))))).subtract(turned(c, sum(cutL))));
      hardware.push(...bought.map(h => ({ ...turnedPart(c, h), side: c.side })));
    }

    // ── edge fillet ──
    if (P.fillet) {
      const round = (name, m) => {
        const f = k(filletEdges(m, P.fillet, worksAt, MF).solid), bits = f.decompose().map(k);
        const real = bits.filter(s => s.volume() > 0.01);       // a crumb where cutters meet is not a part
        const before = m.decompose().map(k).filter(s => s.volume() > 0.01).length;
        if (real.length && real.length <= before) return real.length === bits.length ? f : sum(real);
        P.warnings.push(`${name} keeps sharp edges: rounding them by ${P.fillet} mm would cut it apart — choose a smaller fillet`);
        return m;
      };
      body = round('body', body); lid = round('lid', lid);
      if (tub) tub = round(P.tub.name, tub);
      flapSolids.forEach((f, j) => { f[1] = round(f[0], f[1]); Object.assign(flaps[j], toMesh(f[1], f[0], 'latch')); });
    }

    // Last line of defence: measure the finished solids, whatever the plan said.
    const solids = [['body', body], ['lid', lid], ...(tub ? [[P.tub.name, tub]] : []), ...flapSolids];
    for (const [name, m] of solids) {
      const n = m.decompose().map(k).filter(s => s.volume() > 0.5).length;
      if (n !== 1) P.warnings.unshift(`${name} came out as ${n} separate pieces — these sizes do not work together; make the box bigger or the hardware smaller`);
    }
    for (let a = 0; a < (tub ? 3 : 2); a++) for (let b = a + 1; b < solids.length; b++)
      if (k(solids[a][1].intersect(solids[b][1])).volume() > 0.5) P.warnings.unshift(`${solids[a][0]} and ${solids[b][0]} run into each other — make the box bigger or the hardware smaller`);
    return { plan: P, parts: [toMesh(body, 'body', 'body'), toMesh(lid, 'lid', 'lid'), ...flaps, ...(tub ? [toMesh(tub, P.tub.name, 'tub')] : [])], hardware };
  } finally {
    keep.forEach(x => { try { x.delete(); } catch { /* already freed */ } });
  }

  // Edges that must keep their size: where parts turn, seat, snap or hook.
  function worksAt([x, y, z]) {
    if (z < P.z0) return true;                                   // gridfinity feet follow the standard
    const HG = P.hinge, near = (v, a, b) => v > a && v < b;
    // the pattern has its rounded lips already; only the parting line across it is still sharp
    if (P.texD) {
      const u = Math.max(Math.abs(x) - P.W / 2, Math.abs(y) - P.D / 2), top = P.z0 + Math.max(P.ch, 1);
      const zp = P.zLip + clamp((y - P.yA) / (P.yB - P.yA), 0, 1) * (P.zHinge - P.zLip);
      if (near(u, -P.texD - 0.05, 0.01) && near(z, top + 0.4, P.H - Math.max(P.ch, 1) - 0.4) && !near(z - zp, -0.3, PARTING + 0.3)
        && (Math.abs(x) < P.usable / 2 + 1 || Math.abs(y) < P.D / 2 - P.R + 1)) return true;
    }
    if (P.hinged && Math.hypot(y - HG.y, z - HG.z) < HG.r - 0.3) return true;
    for (const c of P.closures) {
      // into the front frame: `a` along the wall, `u` out from its face
      const t = -c.rot * Math.PI / 180, a = x * Math.cos(t) - y * Math.sin(t), u = -(x * Math.sin(t) + y * Math.cos(t)) - c.half;
      if (c.latch) {
        const L = c.latch, d = Math.hypot(u - L.ua, z - L.z);
        if (u > 0 && d < L.r - 0.3) return true;                 // pivot bore, screw head, nut, thread ribs
        if (near(u, 0.05, L.po - 0.05) && z < L.z && near(d, L.Rc - 0.65, L.Rc + PLAY + 0.15)) return true;   // hook and catch
        if (L.mag) for (const xc of L.xs) {
          const s = a - (xc - L.st.total / 2 + L.st.c + GAP + L.st.b / 2), r = P.md / 2 + 0.5;
          if (near(u, -P.T - L.pad - 0.3, -0.1) && Math.hypot(s, z - L.zm) < r) return true;                  // magnet in the wall
          if (near(u, L.us - 0.1, L.us + P.mh + 0.4) && Math.abs(s) < r && z < L.zm + r) return true;         // magnet in the latch
        }
      } else if (c.magnets) {
        const M = c.magnets, h = Math.abs(z - P.zLip - PARTING / 2);
        if (near(h, M.roof - 0.1, M.roof + M.ph + 0.3) && near(u, -P.T - 0.3, -P.T + M.ci + M.lobe - 0.3) && M.xs.some(m => Math.abs(a - m) < M.lobe - 0.2)) return true;
      } else if (c.type === 'snap') {
        if (Math.abs(z - P.zLip - P.rimH / 2) < 1.25 && near(u, -P.T, -P.T + P.wall / 2 + 1.2) && Math.abs(a) < c.usable * 0.35 + 1) return true;
      }
    }
    return false;
  }

  // Grooves cut into the flat part of each side wall. They cross the
  // parting line, so body and lid match when closed.
  function patternCutters() {
    const s = clamp(o.pattern_scale, 3, 60), m = 1.5;
    const zLo = P.z0 + Math.max(P.ch, 1) + m, zHi = P.H - Math.max(P.ch, 1) - m;
    const zc = (zLo + zHi) / 2, hz = zHi - zLo;
    if (hz < 4) return null;
    const face = (len, blocked) => {
      if (len < 4) return null;
      const reach = Math.hypot(len, hz) / 2 + s;
      const shapes = [];
      const bars = (ang, pitch, w) => {
        for (let t = 0; t <= reach; t += pitch) for (const q of t ? [t, -t] : [0])
          shapes.push(k(k(k(CrossSection.square([w, 2 * reach], true)).translate([q, 0])).rotate(ang)));
      };
      if (o.pattern === 'stripes') bars(45, s, s * 0.4);
      else if (o.pattern === 'diamonds') { bars(45, s, s * 0.25); bars(-45, s, s * 0.25); }
      else if (o.pattern === 'ribs') bars(0, s, s * 0.45);
      else {
        const r = s / 2 * 0.86, dy = s * Math.sqrt(3) / 2;      // pointy-top: no flat ceiling
        for (let b = -Math.ceil(hz / dy); b <= Math.ceil(hz / dy); b++) for (let a = -Math.ceil(len / s) - 1; a <= Math.ceil(len / s) + 1; a++) {
          const x = (a + (b & 1 ? 0.5 : 0)) * s, y = b * dy;
          if (Math.abs(x) < len / 2 + s && Math.abs(y) < hz / 2 + s) shapes.push(k(k(k(CrossSection.circle(r, 6)).rotate(30)).translate([x, y])));
        }
      }
      let cs = k(uni([k(CrossSection.union(shapes))]).intersect(k(CrossSection.square([len, hz], true))));
      for (const [a, b] of blocked) cs = k(cs.subtract(k(k(CrossSection.square([b - a, hz + 2], true)).translate([(a + b) / 2, 0]))));
      return cs.isEmpty() ? null : k(k(cs.simplify(0.01)).translate([0, zc]));   // an empty section would wipe out the whole solid
    };
    const land = { stripes: 0.6, diamonds: 0.75, ribs: 0.55, hexagon: 0.25 }[o.pattern] * s;      // width left between grooves
    const lipR = Math.min(P.fillet, land * 0.35, P.texD * 0.8);
    const lx = P.usable, ly = P.D - 2 * P.R, d = P.texD;
    const out = [], faces = [];
    for (const [side, rot] of Object.entries(BOX_SIDES)) {
      const across = side === 'front' || side === 'back', c = P.closures.find(q => q.side === side);
      const hide = c && c.latch ? c.latch.xs.map(x => [x - c.latch.tot / 2 - 1, x + c.latch.tot / 2 + 1]) : [];
      const cs = face(across ? lx : ly, hide);
      if (cs) faces.push({ cs, rot, wallY: -(across ? P.D : P.W) / 2 });
    }
    const corners = faces.reduce((n, f) => n + f.cs.numVert(), 0), rounded = lipR >= 0.1 && corners <= MAX_LIPS;
    if (lipR >= 0.1 && !rounded) P.warnings.push('the pattern has too many edges to round, so its grooves stay sharp (everything else is rounded) — a larger pattern scale rounds them too');
    for (const { cs, rot, wallY } of faces) {
      if (!rounded) { out.push(turned({ rot }, alongNegY(cs, wallY + d, d + 1))); continue; }
      // the lips are rounded here: there can be thousands, far too many to look for later
      const q = pocketMesh(cs.toPolygons(), d, lipR, MF);
      const cut = k(k(new Manifold(new MF.Mesh({ numProp: 3, vertProperties: Float32Array.from(q.p), triVerts: Uint32Array.from(q.i) }))).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, wallY, 0, 1]));
      out.push(turned({ rot }, cut));
    }
    return out.length ? sum(out) : null;
  }
}

// ── Print orientation ───────────────────────────────────────
// Body as it stands, lid upside down, latches on their side. A
// print-in-place box is ONE part: the lid turned open 180° on its hinge.
// The tub stands as it is.
export function boxPrintParts({ plan, parts }) {
  const map = (pt, f) => {
    const p = new Array(pt.p.length);
    for (let v = 0; v < p.length; v += 3) [p[v], p[v + 1], p[v + 2]] = f(pt.p[v], pt.p[v + 1], pt.p[v + 2]);
    return { ...pt, p };
  };
  const drop = pt => {
    let lo = Infinity;
    for (let v = 2; v < pt.p.length; v += 3) lo = Math.min(lo, pt.p[v]);
    return map(pt, (x, y, z) => [x, y, z - lo]);
  };
  const latches = parts.filter(p => p.kind === 'latch').map(p => {
    const q = { 0: (x, y) => [x, y], 180: (x, y) => [-x, -y], '-90': (x, y) => [-y, x], 90: (x, y) => [y, -x] }[p.rot];
    return drop(map(p, (x, y, z) => { const [a, b] = q(x, y); return [b, z, a]; }));
  });
  const [body, lid] = parts, tubs = parts.filter(p => p.kind === 'tub').map(drop);
  if (plan.hinge.type === 'pip') {
    const { y: hy, z: hz } = plan.hinge;
    const open = map(lid, (x, y, z) => [x, 2 * hy - y, 2 * hz - z]);
    const n = body.p.length / 3;
    return [{ name: 'box', kind: 'body', p: [...body.p, ...open.p], i: [...body.i, ...open.i.map(v => v + n)] }, ...latches, ...tubs];
  }
  return [body, drop(map(lid, (x, y, z) => [x, -y, -z])), ...latches, ...tubs];
}
