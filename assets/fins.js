// ════════════════════════════════════════════════════════════
//  45° support fins — stand any part on its edge and hold it there
//  Dependency-free ES module (tests/fins.test.mjs). Works on a plain
//  closed mesh { p, i }, so every tab uses the same code. Manifold is
//  passed in by the caller.
//
//  WHY 45°. A box tilted onto one bottom edge has its floor and its wall
//  both at 45°: neither needs support, layer lines cross every wall
//  diagonally, and hinges and clips stop splitting along layers. What it
//  needs is something to stop it falling over. That is what a fin does.
//
//  A FIN is a thin wall under the part, standing on the bed:
//    web     1 mm wall that follows the underside at a constant `gap`
//    foot    wide pad on the bed
//    flange  crosswise wall at the outer end, so a tall web cannot sway
//    tines   one-layer-high bridges, `tine_w` wide, that touch the part.
//            They are the ONLY contact: bend the fin and they snap.
//  The technique is Slant 3D's; proportions follow the Support Fins
//  project (printfins.com, MIT). This is an independent implementation.
//
//  FRAME. The part arrives as it would print flat (z up, on the bed). It
//  is turned about z until the chosen side faces −y, then tilted 45°
//  about x, so that side's bottom edge becomes the lowest line. Fins are
//  planes of constant x.
// ════════════════════════════════════════════════════════════

export const FIN_DEFAULTS = {
  enabled: false,
  scope: 'main',        // main (bodies and lids; small parts stay flat) | all
  tilt: 'auto',         // auto | front | back | left | right — the side that goes down
  spacing: 15,          // mm between fins, at most
  thick: 1,             // web thickness, mm
  gap: 0.3,             // web to part, mm
  reach: 60,            // fins climb to this % of the tilted height
  tine_pitch: 5,        // mm of height between tines
  tine_w: 0.5,          // mm
  layer: 0.2,           // slicer layer height: tines are one layer high
  foot_w: 8,            // mm
  flat: 1.2,            // width of the strip shaved flat if the part would stand on a sharp edge
};
export const FIN_KEYS = Object.keys(FIN_DEFAULTS);
export const SIDES = ['front', 'back', 'left', 'right'];

const C45 = Math.SQRT1_2;
const FOOT_H = 0.8;
const BITE = 0.08;                             // tines overlap the surface by this much so they fuse
const STEP = 0.5, FINE = 0.1;                  // sampling along y for the webs / for the tine tips, mm
const OVERHANG = -Math.cos(42 * Math.PI / 180); // flatter than 42° from horizontal needs support; true 45° does not
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d) => (Number.isFinite(+v) ? +v : d);

export function finOptions(f = {}) {
  const o = { ...FIN_DEFAULTS };
  for (const k of FIN_KEYS) if (k in f) o[k] = typeof FIN_DEFAULTS[k] === 'number' ? num(f[k], FIN_DEFAULTS[k]) : f[k];
  o.spacing = clamp(o.spacing, 4, 100); o.thick = clamp(o.thick, 0.4, 4); o.gap = clamp(o.gap, 0.1, 1);
  o.reach = clamp(o.reach, 10, 100); o.tine_pitch = clamp(o.tine_pitch, 1, 40); o.tine_w = clamp(o.tine_w, 0.3, 2);
  o.layer = clamp(o.layer, 0.05, 0.6); o.foot_w = clamp(o.foot_w, o.thick, 30); o.flat = clamp(o.flat, 0, 5);
  return o;
}

function bounds(p) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < p.length; v += 3) for (let a = 0; a < 3; a++) {
    if (p[v + a] < lo[a]) lo[a] = p[v + a];
    if (p[v + a] > hi[a]) hi[a] = p[v + a];
  }
  return { lo, hi };
}

// Tilt a mesh onto `side`'s bottom edge; it comes back standing on z = 0, centred in x and y.
export function tiltMesh({ p, i }, side) {
  const turn = { front: (x, y) => [x, y], back: (x, y) => [-x, -y], left: (x, y) => [-y, x], right: (x, y) => [y, -x] }[side];
  const q = new Float64Array(p.length);
  for (let v = 0; v < p.length; v += 3) {
    const [x, y] = turn(p[v], p[v + 1]), z = p[v + 2];
    q[v] = x; q[v + 1] = (y - z) * C45; q[v + 2] = (y + z) * C45;
  }
  const { lo, hi } = bounds(q);
  const cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2;
  for (let v = 0; v < q.length; v += 3) { q[v] -= cx; q[v + 1] -= cy; q[v + 2] -= lo[2]; }
  return { p: q, i };
}

// Overhangs of a tilted mesh, mm² seen from below. `blocked` lies above the part
// itself, where nothing standing on the bed can reach.
export function overhangs({ p, i }) {
  const { lo, hi } = bounds(p);
  const cell = Math.max(0.8, Math.max(hi[0] - lo[0], hi[1] - lo[1]) / 400);
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1;
  const low = new Float32Array(nx * ny).fill(Infinity);
  const cells = (t, f) => {
    const a = 3 * i[t], b = 3 * i[t + 1], c = 3 * i[t + 2];
    const ax = p[a] - lo[0], ay = p[a + 1] - lo[1], bx = p[b] - lo[0], by = p[b + 1] - lo[1], cx = p[c] - lo[0], cy = p[c + 1] - lo[1];
    const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(det) < 1e-9) return;
    const u0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) / cell - 0.5)), u1 = Math.min(nx - 1, Math.floor(Math.max(ax, bx, cx) / cell - 0.5));
    const v0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) / cell - 0.5)), v1 = Math.min(ny - 1, Math.floor(Math.max(ay, by, cy) / cell - 0.5));
    for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
      const x = (u + 0.5) * cell - ax, y = (v + 0.5) * cell - ay;
      const s = (x * (cy - ay) - (cx - ax) * y) / det, r = ((bx - ax) * y - x * (by - ay)) / det;
      if (s < 0 || r < 0 || s + r > 1) continue;
      f(v * nx + u, p[a + 2] + s * (p[b + 2] - p[a + 2]) + r * (p[c + 2] - p[a + 2]));
    }
  };
  const flat = [];
  for (let t = 0; t < i.length; t += 3) {
    const a = 3 * i[t], b = 3 * i[t + 1], c = 3 * i[t + 2];
    const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], w = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (n[2] >= 0) continue;
    cells(t, (g, z) => { if (z < low[g]) low[g] = z; });
    if (n[2] < OVERHANG * Math.hypot(...n)) flat.push(t);
  }
  let total = 0, blocked = 0;
  for (const t of flat) cells(t, (g, z) => {
    if (z < 0.3) return;                       // on the bed
    total++;
    if (z > low[g] + 0.5) blocked++;
  });
  return { total: total * cell * cell, blocked: blocked * cell * cell };
}

// The side that leaves the least to support; ties go to the lower, longer stance.
export function pickTilt(mesh) {
  let best = null;
  for (const side of SIDES) {
    const m = tiltMesh(mesh, side), o = overhangs(m), { lo, hi } = bounds(m.p);
    const score = 3 * o.blocked + o.total + 0.5 * (hi[2] - lo[2]);
    if (!best || score < best.score - 1e-6) best = { side, score, mesh: m, over: o };
  }
  return best;
}

// Lowest z of the part over x ∈ [xa, xb] at y = y0 + j·STEP (Infinity = nothing
// overhead). With `safe` the straight line between two nodes never rises above the
// part: each node is lowered by the worst dip in the steps beside it.
function underside({ p, i }, faces, xa, xb, y0, n, STEP, safe) {
  const h = new Float64Array(n).fill(Infinity), dips = [];
  const clip = (poly, x, keepAbove) => {
    const out = [];
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length];
      const ia = keepAbove ? a[0] >= x : a[0] <= x, ib = keepAbove ? b[0] >= x : b[0] <= x;
      if (ia) out.push(a);
      if (ia !== ib) { const s = (x - a[0]) / (b[0] - a[0]); out.push([x, a[1] + s * (b[1] - a[1]), a[2] + s * (b[2] - a[2])]); }
    }
    return out;
  };
  for (const t of faces) {
    const a = 3 * i[t], b = 3 * i[t + 1], c = 3 * i[t + 2];
    if (Math.max(p[a], p[b], p[c]) < xa || Math.min(p[a], p[b], p[c]) > xb) continue;
    let poly = [[p[a], p[a + 1], p[a + 2]], [p[b], p[b + 1], p[b + 2]], [p[c], p[c + 1], p[c + 2]]];
    poly = clip(poly, xa, true); if (poly.length) poly = clip(poly, xb, false);
    for (let k = 0; k < poly.length; k++) {
      const q = poly[k], r = poly[(k + 1) % poly.length];
      dips.push(q);
      const s0 = Math.min(q[1], r[1]), s1 = Math.max(q[1], r[1]);
      for (let j = Math.max(0, Math.ceil((s0 - y0) / STEP)); j < n && y0 + j * STEP <= s1; j++) {
        const f = s1 - s0 < 1e-9 ? 0 : (y0 + j * STEP - q[1]) / (r[1] - q[1]);
        const z = s1 - s0 < 1e-9 ? Math.min(q[2], r[2]) : q[2] + f * (r[2] - q[2]);
        if (z < h[j]) h[j] = z;
      }
    }
  }
  if (!safe) return h;
  const dip = new Float64Array(n);
  for (const [, y, z] of dips) {
    const s = (y - y0) / STEP, j = Math.floor(s);
    if (j < 0 || j + 1 >= n || h[j] === Infinity || h[j + 1] === Infinity) continue;
    const d = h[j] + (s - j) * (h[j + 1] - h[j]) - z;
    if (d > dip[j]) dip[j] = d;
  }
  return h.map((z, j) => z - Math.max(dip[j], j ? dip[j - 1] : 0));
}

// Contiguous stretches of nodes that pass `use`, as [first, last].
function runs(n, use) {
  const out = [];
  let a = -1;
  for (let j = 0; j <= n; j++) {
    const on = j < n && use(j);
    if (on && a < 0) a = j;
    if (!on && a >= 0) { if (j - 1 > a) out.push([a, j - 1]); a = -1; }
  }
  return out;
}

// ── The part with its fins ──────────────────────────────────
// Returns { p, i, info }. The result is one closed solid when the part is
// one; a part Manifold cannot read keeps its own mesh and gets the fins as
// extra closed shells in the same mesh.
export function finPart(mesh, options, MF) {
  const o = finOptions(options);
  const { Manifold, CrossSection } = MF;
  const keep = [];
  const k = x => (keep.push(x), x);
  const warnings = [];
  const pick = SIDES.includes(o.tilt)
    ? (m => ({ side: o.tilt, mesh: m, over: overhangs(m) }))(tiltMesh(mesh, o.tilt))
    : pickTilt(mesh);
  let part = pick.mesh, solid = null, shaved = 0;

  try {
    try {
      const m = new MF.Mesh({ numProp: 3, vertProperties: Float32Array.from(part.p), triVerts: Uint32Array.from(part.i) });
      m.merge();
      solid = k(new Manifold(m));
      if (solid.isEmpty()) solid = null;
    } catch { solid = null; }

    let b = bounds(part.p);
    const width = b.hi[0] - b.lo[0];
    const contactOf = m => {
      let area = 0;
      for (let t = 0; t < m.i.length; t += 3) {
        const a = 3 * m.i[t], q = 3 * m.i[t + 1], c = 3 * m.i[t + 2];
        if (m.p[a + 2] > 0.02 || m.p[q + 2] > 0.02 || m.p[c + 2] > 0.02) continue;
        area += Math.abs((m.p[q] - m.p[a]) * (m.p[c + 1] - m.p[a + 1]) - (m.p[c] - m.p[a]) * (m.p[q + 1] - m.p[a + 1])) / 2;
      }
      return area;
    };
    let contact = contactOf(part);
    if (contact < Math.max(o.flat, 0.4) * Math.min(20, 0.3 * width)) {
      if (solid && o.flat > 0) {
        shaved = o.flat / 2;                    // a square edge at 45°: this deep gives `flat` wide
        solid = k(k(solid.trimByPlane([0, 0, 1], shaved)).translate([0, 0, -shaved]));
        const m = solid.getMesh();
        part = { p: Float64Array.from(m.vertProperties), i: m.triVerts };
        contact = contactOf(part);
        b = bounds(part.p);
      } else warnings.push('the part stands on a sharp edge — add a brim');
    }

    const H = b.hi[2], reachZ = H * o.reach / 100;
    const faces = [];
    for (let t = 0; t < part.i.length; t += 3) {
      const a = 3 * part.i[t], q = 3 * part.i[t + 1], c = 3 * part.i[t + 2], { p } = part;
      if ((p[q] - p[a]) * (p[c + 1] - p[a + 1]) - (p[c] - p[a]) * (p[q + 1] - p[a + 1]) <= 1e-9) faces.push(t);
    }
    const y0 = b.lo[1] - STEP, n = Math.ceil((b.hi[1] - b.lo[1]) / STEP) + 3;
    const yOf = j => y0 + j * STEP;

    const poly = pts => k(new CrossSection([pts], 'NonZero'));
    const rect = (u0, u1, v0, v1) => poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    const alongX = (cs, x0, w) => k(k(cs.extrude(w)).transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, x0, 0, 0, 1]));
    // region under the envelope `h`, held `gap` away from it, above the bed
    const under = (h, use) => {
      const list = runs(n, j => h[j] < Infinity && use(j)).filter(([a, z]) => (z - a) * STEP >= 1.5);
      if (!list.length) return null;
      const shapes = list.map(([a, z]) => {
        const pts = [[yOf(a), -5], [yOf(z), -5]];
        for (let j = z; j >= a; j--) pts.push([yOf(j), h[j]]);
        return poly(pts);
      });
      const all = shapes.length > 1 ? k(CrossSection.union(shapes)) : shapes[0];
      const cs = k(k(k(all.offset(-o.gap, 'Round', 2, 16)).intersect(rect(b.lo[0] - 1e4, 1e4, 0, H + 10))).simplify(0.01));
      return cs.isEmpty() ? null : cs;
    };

    const inset = Math.min(width / 4, Math.max(o.foot_w / 2, 3));
    const span = width - 2 * inset;
    const count = Math.max(width < 12 ? 1 : 2, Math.ceil(span / o.spacing) + 1);
    const pieces = [];
    let fins = 0, tines = 0, free = 0, dropped = 0;
    for (let f = 0; f < count; f++) {
      const x = count === 1 ? (b.lo[0] + b.hi[0]) / 2 : b.lo[0] + inset + span * f / (count - 1);
      const env = half => underside(part, faces, x - half, x + half, y0, n, STEP, true);
      const hWeb = env(o.thick / 2 + o.gap), hFoot = env(o.foot_w / 2 + o.gap);
      // the true surface on the fin's centre line, where the tines land
      const nFine = Math.ceil((n - 1) * STEP / FINE), hTine = underside(part, faces, x - 0.05, x + 0.05, y0, nFine, FINE, false);
      const flatHere = j => j > 0 && j < n - 1 && Math.abs(hWeb[j + 1] - hWeb[j - 1]) < 2 * STEP * 0.8;
      const web = under(hWeb, j => hWeb[j] <= reachZ || flatHere(j));
      // a hair lower than the web, so the two never share a sloped face
      const wide0 = under(hFoot, () => true), wide = wide0 && k(wide0.translate([0, -0.05]));
      if (!web) continue;
      for (const piece of web.decompose()) {
        k(piece);
        const { min, max } = piece.bounds();
        if (piece.area() < 3 || max[0] - min[0] < 1.5 || min[1] > 0.01) continue;
        const parts = [alongX(piece, x - o.thick / 2, o.thick)];
        const addWide = cs => { if (wide) { const w = k(wide.intersect(cs)); if (!w.isEmpty()) parts.push(alongX(w, x - o.foot_w / 2, o.foot_w)); } };
        addWide(rect(min[0] + 0.02, max[0] - 0.02, 0, FOOT_H));
        // flange on the end away from where the part touches the bed
        const mid = (min[0] + max[0]) / 2;
        const touch = lowestY();
        addWide(mid > touch ? rect(max[0] - o.thick * 1.2, max[0] - 0.02, 0, H) : rect(min[0] + 0.02, min[0] + o.thick * 1.2, 0, H));
        // tines: one layer high, level, on the slicer's layer grid
        const tinesAt = z => {
          const list = [];
          let last = -Infinity;
          for (let j = 0; j + 1 < nFine; j++) {
            const h0 = hTine[j], h1 = hTine[j + 1];
            if (h0 === Infinity || h1 === Infinity || (h0 - z) * (h1 - z) > 0 || h0 === h1) continue;
            const slope = (h1 - h0) / FINE;
            if (Math.abs(slope) < 0.6 || Math.abs(slope) > 8) continue;
            const y = y0 + j * FINE + (z - h0) / slope, dir = Math.sign(slope);
            if (y - last < 1.5) continue;
            const len = o.gap * Math.hypot(1, slope) / Math.abs(slope) + 0.8;
            const cs = dir > 0 ? rect(y - BITE, y + len, z, z + o.layer) : rect(y - len, y + BITE, z, z + o.layer);
            // only where the web really is: a tine in mid-air holds nothing
            if (k(cs.intersect(piece)).area() > 0.3 * o.layer) { list.push(cs); last = y; }
          }
          return list;
        };
        const grid = z => Math.round(z / o.layer) * o.layer;
        let mine = [];
        for (let z = 1; z < max[1]; z += z < 5 ? Math.min(2, o.tine_pitch) : o.tine_pitch) mine.push(...tinesAt(grid(z)));
        // a narrow fin under a small feature can fall between the levels: look closer
        for (let z = max[1]; mine.length < 2 && z > 1; z -= 0.6) mine.push(...tinesAt(grid(z)));
        // nothing to hold on to: only a squat pillar may stand alone
        if (!mine.length && max[1] > 4 * Math.min(o.foot_w, max[0] - min[0])) { dropped++; continue; }
        if (!mine.length) free++;
        for (const cs of mine) parts.push(alongX(cs, x - o.tine_w / 2, o.tine_w));
        pieces.push(...parts); fins++; tines += mine.length;
      }
    }
    // y of the contact line, once
    function lowestY() {
      if (lowestY.v === undefined) {
        let s = 0, c = 0;
        for (let v = 0; v < part.p.length; v += 3) if (part.p[v + 2] < 0.05) { s += part.p[v + 1]; c++; }
        lowestY.v = c ? s / c : 0;
      }
      return lowestY.v;
    }

    let out;
    const all = pieces.length ? k(Manifold.union(pieces)) : null;
    if (solid) {
      const res = all ? k(solid.add(all)) : solid;
      const m = res.getMesh();
      out = { p: Array.from(m.vertProperties), i: Array.from(m.triVerts) };
    } else {
      out = { p: Array.from(part.p), i: Array.from(part.i) };
      if (all) {
        const m = all.getMesh(), at = out.p.length / 3;
        for (const v of m.vertProperties) out.p.push(v);
        for (const v of m.triVerts) out.i.push(v + at);
      }
    }
    const over = shaved ? overhangs(part) : pick.over;
    if (!fins) warnings.push('no room for a fin under this part — use the slicer’s own support');
    if (over.blocked > 40) warnings.push(`${over.blocked.toFixed(0)} mm² of overhang sits above the part itself, where no fin reaches — try another side down, or add slicer support there`);
    return { ...out, info: { side: pick.side, height: H, fins, tines, shaved, contact, overhang: over.total, blocked: over.blocked, free, dropped, fused: !!solid,
                             finVolume: all ? all.volume() : 0, partVolume: solid ? solid.volume() : null, warnings } };
  } finally {
    keep.forEach(x => { try { x.delete(); } catch { /* already freed */ } });
  }
}

// ── Print layout ────────────────────────────────────────────
// Shelf-pack parts onto the bed, in place: rows no wider than `maxW`,
// first row at the back, centred on the origin, every part on z = 0.
export function packParts(parts, maxW = 220, gap = 6) {
  let x = 0, y = 0, rowD = 0, W = 0, height = 0;
  const boxes = parts.map(pt => bounds(pt.p));
  const rowW = Math.max(maxW, ...boxes.map(b => b.hi[0] - b.lo[0]));
  const at = boxes.map(b => {
    const w = b.hi[0] - b.lo[0], d = b.hi[1] - b.lo[1];
    if (x > 0 && x + w > rowW) { y += rowD + gap; x = 0; rowD = 0; }
    const pos = [x, y];
    x += w + gap; rowD = Math.max(rowD, d); W = Math.max(W, x - gap);
    return pos;
  });
  const depth = y + rowD;
  parts.forEach((pt, n) => {
    const b = boxes[n], dx = at[n][0] - W / 2 - b.lo[0], dy = depth / 2 - at[n][1] - b.hi[1], dz = -b.lo[2];
    height = Math.max(height, b.hi[2] - b.lo[2]);
    for (let v = 0; v < pt.p.length; v += 3) { pt.p[v] += dx; pt.p[v + 1] += dy; pt.p[v + 2] += dz; }
  });
  return { width: W, depth, height };
}

// `parts`: [{ name, kind?, p, i }] as they would print flat. Parts of
// a kind in `small` stay flat unless scope is 'all'. Everything is
// shelf-packed, centred on the origin, no row wider than `maxW`.
export function finLayout(parts, options, MF, maxW = 220, gap = 6, small = ['plate', 'latch', 'tub']) {
  const o = finOptions(options);
  const made = new Map();                       // identical parts (two bayonet halves) are finned once
  const out = parts.map(pt => {
    const fin = o.scope === 'all' || !small.includes(pt.kind);
    if (!fin) return { ...pt, p: Array.from(pt.p), i: pt.i, info: null };
    const key = pt.same ?? pt;
    if (!made.has(key)) made.set(key, finPart(pt, o, MF));
    const r = made.get(key);
    return { ...pt, p: r.p.slice(), i: r.i, info: r.info };
  });
  const { width: W, depth, height } = packParts(out, maxW, gap);
  const infos = [...new Set(out.map(p => p.info).filter(Boolean))];
  return {
    parts: out, width: W, depth, height,
    fins: out.reduce((s, p) => s + (p.info ? p.info.fins : 0), 0),
    tines: out.reduce((s, p) => s + (p.info ? p.info.tines : 0), 0),
    warnings: infos.flatMap(f => { const pt = out.find(p => p.info === f); return f.warnings.map(w => `${pt.name}: ${w}`); }),
  };
}

// ── OneWall bins ────────────────────────────────────────────
// A vase bin is modelled solid and hollowed by the slicer's spiral mode,
// which cannot print a tilted part. For 45° it needs a real wall: a copy
// of the ring grid pulled `wall` toward the axis, open at the top.
// `rings`: L rings of M points, bottom to top, in one flat array.
export function shellFromRings(p, M, wall, floor) {
  const L = p.length / 3 / M;
  const q = [], idx = [];
  const inner = l => {
    const r = [];
    for (let k = 0; k < M; k++) {
      const at = n => 3 * (l * M + (n + M) % M);
      // the outline smoothed over ±2 points gives a steady normal under a fine texture
      const a = at(k - 2), b = at(k + 2), c = at(k);
      const tx = p[b] - p[a], ty = p[b + 1] - p[a + 1], len = Math.hypot(tx, ty) || 1;
      r.push([p[c] - ty / len * wall, p[c + 1] + tx / len * wall, p[c + 2]]);
    }
    return r;
  };
  const rings = [];
  for (let l = 0; l < L; l++) if (p[3 * l * M + 2] >= floor - 1e-6) rings.push(inner(l));
  if (rings.length < 2) throw new Error('the bin is too low for its floor thickness');
  rings.push(rings[rings.length - 1].map(([x, y, z]) => [x, y, z + 1]));   // clean cut through the rim
  for (const r of rings) for (const v of r) q.push(...v);
  const n = rings.length, I = (l, k) => l * M + k % M;
  for (let l = 0; l + 1 < n; l++) for (let k = 0; k < M; k++) idx.push(I(l, k), I(l, k + 1), I(l + 1, k + 1), I(l, k), I(l + 1, k + 1), I(l + 1, k));
  // caps as fans round the centre: the outline is star-shaped
  for (const [l, up] of [[0, false], [n - 1, true]]) {
    const c = q.length / 3; q.push(0, 0, rings[l][0][2]);
    for (let k = 0; k < M; k++) up ? idx.push(c, I(l, k), I(l, k + 1)) : idx.push(c, I(l, k + 1), I(l, k));
  }
  return { p: q, i: idx };                       // the cavity: subtract it from the bin
}
