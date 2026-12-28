// ════════════════════════════════════════════════════════════
//  Tray Studio — organiser tray with dividers: layout + geometry
//  Dependency-free ES module: the layout tree, the cell / divider
//  plan and the print layout run in Node (tests/tray.test.mjs); the
//  solids are built with Manifold, which the caller passes in, so the
//  browser and the tests share one builder.
//
//  LAYOUT. A tree of splits over the clear interior. A node is either
//  a leaf (a compartment, `{}`) or `{ dir, cuts, kids }`: `dir` 'v'
//  is a divider at constant x (splits left / right), 'h' at constant
//  y. `cuts` are the divider CENTRES as fractions of the node's
//  extent, sorted; `kids` has one more entry than `cuts`. Splits only
//  ever subdivide a region, so dividers meet in T-joints, never cross.
//
//  COORDINATES. mm, z up. The tray is centred on x = y = 0 and stands
//  on z = 0. The clear interior is x ∈ ±iw/2, y ∈ ±id/2.
//
//  DIVIDERS. 'builtin' — unioned with the tray, one closed solid.
//  'removable' — the tray gets a floor track under every divider and a
//  vertical slot where a divider meets the wall; each divider is a flat
//  plate printed on its side, `fit` short of its neighbours.
// ════════════════════════════════════════════════════════════

export const TRAY_DEFAULTS = {
  width: 150, depth: 100, height: 30,  // outside, mm
  wall: 0.8, floor: 0.8, corner_r: 4,  // two lines, four layers: enough for a tray, and little plastic
  dividers: 'builtin',      // builtin | removable
  div_t: 0.6,               // divider thickness
  rim_gap: 2,               // dividers stop this far below the rim
  fit: 0.25,                // removable: clearance per side
  track_depth: 1,           // removable: floor track depth
  lid: false, lid_t: 2, lid_lip: 4, lid_fit: 0.3,
  stack: false, stack_h: 3, stack_fit: 0.3,
};
export const TRAY_KEYS = Object.keys(TRAY_DEFAULTS);
// Starting thicknesses per divider type. Removable plates stand in a slot
// in the wall (wall − 1 mm deep) and a track in the floor, so both need body.
export const TRAY_THICKNESS = {
  builtin: { wall: TRAY_DEFAULTS.wall, floor: TRAY_DEFAULTS.floor, div_t: TRAY_DEFAULTS.div_t },
  removable: { wall: 2, floor: 1.8, div_t: 1.6 },
};
export const MIN_CELL = 5;          // mm, narrowest compartment the editor allows
export const PART_GAP = 6;          // mm between parts in the print layout
const LIP_W = 1.6;                  // lid lip wall, mm
const SEGS = 32;                    // circular segments per full turn of a corner

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d) => (Number.isFinite(+v) ? +v : d);
const isLeaf = n => !n || !n.dir;

// ── Layout tree ─────────────────────────────────────────────
export const openLayout = () => ({});

// Centres of N−1 dividers that leave N equal clear cells in extent R.
export function equalCuts(n, R, t) {
  const c = (R - (n - 1) * t) / n;
  return Array.from({ length: n - 1 }, (_, k) => ((k + 1) * (c + t) - t / 2) / R);
}

// rows × cols equal compartments: full-length 'h' dividers, then the
// 'v' dividers of each row between them.
export function gridLayout(cols, rows, iw, id, t) {
  cols = Math.max(1, Math.round(cols)); rows = Math.max(1, Math.round(rows));
  const row = () => cols > 1
    ? { dir: 'v', cuts: equalCuts(cols, iw, t), kids: Array.from({ length: cols }, () => ({})) }
    : {};
  if (rows === 1) return row();
  return { dir: 'h', cuts: equalCuts(rows, id, t), kids: Array.from({ length: rows }, row) };
}

const clone = n => JSON.parse(JSON.stringify(n || {}));
function nodeAt(root, path) {
  let n = root;
  for (const k of path) n = n.kids[k];
  return n;
}

// Split the compartment at `path` in two at its middle. Splitting in
// the parent's own direction adds a cut to the parent, so a row of
// cells stays one flat node and drags as one.
export function splitCell(layout, path, dir) {
  const root = clone(layout);
  const leaf = nodeAt(root, path);
  if (!isLeaf(leaf)) return root;
  const parent = path.length ? nodeAt(root, path.slice(0, -1)) : null;
  const k = path[path.length - 1];
  if (parent && parent.dir === dir) {
    const lo = k === 0 ? 0 : parent.cuts[k - 1];
    const hi = k === parent.cuts.length ? 1 : parent.cuts[k];
    parent.cuts.splice(k, 0, (lo + hi) / 2);
    parent.kids.splice(k + 1, 0, {});
    return root;
  }
  const node = { dir, cuts: [0.5], kids: [{}, {}] };
  if (!parent) return node;
  parent.kids[k] = node;
  return root;
}

// Remove divider `idx` of the node at `path`: the two sides become one.
// The merged side keeps the subdivisions of the first side that has
// any, stretched over both — removing a long divider must not wipe out
// every short one hanging off it.
export function removeDivider(layout, path, idx) {
  const root = clone(layout);
  const node = nodeAt(root, path);
  if (isLeaf(node) || idx < 0 || idx >= node.cuts.length) return root;
  const [a, b] = node.kids.slice(idx, idx + 2);
  const merged = !isLeaf(a) ? a : !isLeaf(b) ? b : {};
  node.cuts.splice(idx, 1);
  node.kids.splice(idx, 2, merged);
  if (node.kids.length === 1) {
    if (!path.length) return merged;
    nodeAt(root, path.slice(0, -1)).kids[path[path.length - 1]] = merged;
  }
  return root;
}

// "Remove split" on a compartment: drop the divider on its far side
// (or the near one for the last cell).
export function mergeCell(layout, path) {
  if (!path.length) return clone(layout);
  const k = path[path.length - 1];
  const parent = nodeAt(layout, path.slice(0, -1));
  return removeDivider(layout, path.slice(0, -1), k < parent.cuts.length ? k : k - 1);
}

export function setCut(layout, path, idx, frac) {
  const root = clone(layout);
  const node = nodeAt(root, path);
  if (!isLeaf(node) && idx >= 0 && idx < node.cuts.length) node.cuts[idx] = frac;
  return root;
}

// ── Plan ────────────────────────────────────────────────────
// Walks the tree over the interior rectangle. Every compartment and
// every divider segment comes out with its path, so the editor can
// point back into the tree.
function walk(node, rect, t, path, cells, divs) {
  if (isLeaf(node)) {
    cells.push({ path, x0: rect.x0, y0: rect.y0, x1: rect.x1, y1: rect.y1,
                 w: rect.x1 - rect.x0, d: rect.y1 - rect.y0 });
    return;
  }
  const v = node.dir === 'v';
  const r0 = v ? rect.x0 : rect.y0, r1 = v ? rect.x1 : rect.y1;
  const a0 = v ? rect.y0 : rect.x0, a1 = v ? rect.y1 : rect.x1;
  const centres = node.cuts.map(f => r0 + f * (r1 - r0));
  centres.forEach((c, i) => {
    const lo = (i === 0 ? r0 : centres[i - 1] + t / 2) + MIN_CELL + t / 2;
    const hi = (i === centres.length - 1 ? r1 : centres[i + 1] - t / 2) - MIN_CELL - t / 2;
    divs.push({ path, idx: i, dir: node.dir, c, a0, a1, r0, r1, lo, hi });
  });
  node.kids.forEach((kid, i) => {
    const s = i === 0 ? r0 : centres[i - 1] + t / 2;
    const e = i === centres.length ? r1 : centres[i] - t / 2;
    const sub = v ? { x0: s, x1: e, y0: rect.y0, y1: rect.y1 }
                  : { x0: rect.x0, x1: rect.x1, y0: s, y1: e };
    walk(kid, sub, t, [...path, i], cells, divs);
  });
}

// Compartments and dividers of a layout over a clear interior iw × id
// centred on the origin. Also used by the Gridfinity bins and the boxes.
export function planLayout(layout, iw, id, t) {
  const cells = [], divs = [];
  walk(layout, { x0: -iw / 2, x1: iw / 2, y0: -id / 2, y1: id / 2 }, t, [], cells, divs);
  return { cells, divs };
}

export function planTray(params = {}, layout = {}) {
  const start = { ...TRAY_DEFAULTS, ...TRAY_THICKNESS[params.dividers] };
  const o = { ...start };
  for (const k of TRAY_KEYS) if (k in params) o[k] = typeof TRAY_DEFAULTS[k] === 'number' ? num(params[k], start[k]) : params[k];
  const warnings = [];
  const W = clamp(o.width, 20, 600), D = clamp(o.depth, 20, 600), H = clamp(o.height, 6, 300);
  const wall = clamp(o.wall, 0.8, Math.min(W, D) / 4);
  const R = clamp(o.corner_r, 0, Math.min(W, D) / 2 - 0.01);
  const t = clamp(o.div_t, 0.4, 10);
  const removable = o.dividers === 'removable';
  const fit = clamp(o.fit, 0, 1);
  const trackD = removable ? clamp(o.track_depth, 0.2, 3) : 0;
  // keep at least 0.8 mm of floor under a track
  let floor = clamp(o.floor, 0.6, H / 2);
  if (removable && floor < trackD + 0.8) {
    floor = trackD + 0.8;
    warnings.push(`floor raised to ${floor.toFixed(1)} mm to fit the ${trackD} mm tracks`);
  }
  const slotD = removable ? clamp(wall - 1, 0, 1.2) : 0;
  const stackH = o.stack ? clamp(o.stack_h, 1, H / 3) : 0;
  const iw = W - 2 * wall, id = D - 2 * wall;
  const ri = Math.max(R - wall, 0);
  const zFloor = stackH + floor;                  // top of the floor, where the cells start

  // Dividers stop below the rim: the user's gap, and clear of whatever
  // drops into the opening — the lid's lip, the next tray's foot.
  let gap = clamp(o.rim_gap, 0, H);
  const lidLip = o.lid ? clamp(o.lid_lip, 1, H - zFloor - 1) : 0;
  if (o.lid && gap < lidLip + 0.4) gap = lidLip + 0.4;
  if (o.stack && gap < stackH + 0.4) gap = stackH + 0.4;
  const zTop = H - gap;
  if (zTop - zFloor < 1) warnings.push('dividers would be under 1 mm tall — make the tray taller or lower the rim gap');

  const { cells, divs } = planLayout(layout, iw, id, t);
  const narrow = cells.filter(c => c.w < MIN_CELL - 1e-6 || c.d < MIN_CELL - 1e-6);
  if (narrow.length) warnings.push(`${narrow.length} compartment(s) narrower than ${MIN_CELL} mm`);
  const EPS = 1e-6;
  for (const d of divs) {
    const lim = d.dir === 'v' ? id / 2 : iw / 2;
    d.ends = [d.a0 <= -lim + EPS ? 'wall' : 'div', d.a1 >= lim - EPS ? 'wall' : 'div'];
  }

  // Removable plates: span, plus into the wall slot, less `fit` at a T.
  const plates = removable ? divs.map(d => {
    const ext = e => e === 'wall' ? slotD - fit : -fit;
    const len = d.a1 - d.a0 + ext(d.ends[0]) + ext(d.ends[1]);
    return { div: d, len, h: zTop - (zFloor - trackD), t };
  }).filter(p => p.len > 1) : [];

  return {
    W, D, H, wall, R, ri, floor, t, iw, id, zFloor, zTop, gap, removable, fit, trackD, slotD,
    stackH, stackFit: clamp(o.stack_fit, 0, 1),
    lid: !!o.lid, lidT: clamp(o.lid_t, 0.8, 10), lidLip, lidFit: clamp(o.lid_fit, 0, 1),
    cells, divs, plates, warnings,
  };
}

// ── Geometry (Manifold) ─────────────────────────────────────
// `MF` is the initialised manifold-3d module. Returns the parts in
// their assembled position as { name, kind, p, i } (flat arrays).
export function buildTray(params, layout, MF) {
  const plan = planTray(params, layout);
  const { Manifold, CrossSection } = MF;
  const keep = [];
  const k = x => (keep.push(x), x);
  const segs = r => Math.max(8, Math.round(SEGS * Math.min(1, 0.25 + r / 8)));
  const rr = (w, d, r) => {
    w = Math.max(w, 0.1); d = Math.max(d, 0.1);
    r = Math.min(r, w / 2 - 0.01, d / 2 - 0.01);
    if (r <= 0.05) return k(CrossSection.square([w, d], true));
    const core = k(CrossSection.square([w - 2 * r, d - 2 * r], true));
    return k(core.offset(r, 'Round', 2, segs(r) * 4));
  };
  const prism = (cs, z0, z1) => k(k(cs.extrude(z1 - z0)).translate([0, 0, z0]));
  const box = (x0, x1, y0, y1, z0, z1) =>
    k(k(Manifold.cube([x1 - x0, y1 - y0, z1 - z0], false)).translate([x0, y0, z0]));
  const toMesh = (man, name, kind, extra = {}) => {
    const m = man.getMesh();
    return { name, kind, p: Array.from(m.vertProperties), i: Array.from(m.triVerts), ...extra };
  };
  // A divider-shaped box: thickness `th` across, the span [a0, a1] along.
  const divBox = (d, th, a0, a1, z0, z1) => d.dir === 'v'
    ? box(d.c - th / 2, d.c + th / 2, a0, a1, z0, z1)
    : box(a0, a1, d.c - th / 2, d.c + th / 2, z0, z1);

  const P = plan;
  try {
    const parts = [];
    let body = k(prism(rr(P.W, P.D, P.R), P.stackH, P.H)
      .subtract(prism(rr(P.iw, P.id, P.ri), P.zFloor, P.H + 1)));
    if (P.stackH > 0) {
      // the foot drops into the opening of the tray below
      const f = P.stackFit;
      body = k(body.add(prism(rr(P.iw - 2 * f, P.id - 2 * f, Math.max(P.ri - f, 0)), 0, P.stackH + Math.min(0.5, P.floor / 2))));
    }
    const ov = 0.3;
    if (!P.removable && P.divs.length && P.zTop - P.zFloor >= 1) {
      // Dividers run 0.3 mm into the floor, the walls and each other so
      // the union is one solid; clipping them to the (slightly grown)
      // cavity keeps the ends inside a rounded corner.
      const ds = k(Manifold.union(P.divs.map(d => divBox(d, P.t, d.a0 - ov, d.a1 + ov, P.zFloor - ov, P.zTop))));
      const clip = prism(rr(P.iw + 2 * ov, P.id + 2 * ov, P.ri + ov), P.zFloor - ov, P.zTop);
      body = k(body.add(k(ds.intersect(clip))));
    }
    if (P.removable && P.divs.length) {
      const tw = P.t + 2 * P.fit, z0 = P.zFloor - P.trackD;
      const cuts = [];
      for (const d of P.divs) {
        // track: into the wall slot at a wall end, through the
        // crossing track at a T
        const e = x => x === 'wall' ? P.slotD : P.t / 2 + P.fit;
        cuts.push(divBox(d, tw, d.a0 - e(d.ends[0]), d.a1 + e(d.ends[1]), z0, P.zFloor + 1));
        if (P.slotD > 0) d.ends.forEach((end, j) => {
          if (end !== 'wall') return;
          const a = j === 0 ? d.a0 : d.a1, s = j === 0 ? -1 : 1;
          cuts.push(divBox(d, tw, Math.min(a, a + s * P.slotD), Math.max(a, a + s * P.slotD), z0, P.H + 1));
        });
      }
      body = k(body.subtract(k(Manifold.union(cuts))));
    }
    parts.push(toMesh(body, 'tray', 'tray'));

    if (P.lid) {
      const f = P.lidFit;
      const plate = prism(rr(P.W, P.D, P.R), P.H, P.H + P.lidT);
      const lw = P.iw - 2 * f, ld = P.id - 2 * f, lr = Math.max(P.ri - f, 0);
      const lip = k(prism(rr(lw, ld, lr), P.H - P.lidLip, P.H + 0.5)
        .subtract(prism(rr(lw - 2 * LIP_W, ld - 2 * LIP_W, Math.max(lr - LIP_W, 0)), P.H - P.lidLip - 1, P.H + 0.6)));
      parts.push(toMesh(k(plate.add(lip)), 'lid', 'lid'));
    }

    if (P.removable) {
      const grow = Math.max(P.slotD - P.fit, 0);
      const clip = prism(rr(P.iw + 2 * grow, P.id + 2 * grow, P.ri + grow), P.zFloor - P.trackD - 1, P.H + 1);
      P.plates.forEach((pl, n) => {
        const d = pl.div;
        const ext = e => e === 'wall' ? P.slotD - P.fit : -P.fit;
        const b = divBox(d, P.t, d.a0 - ext(d.ends[0]), d.a1 + ext(d.ends[1]), P.zFloor - P.trackD, P.zTop);
        parts.push(toMesh(k(b.intersect(clip)), `divider_${n + 1}`, 'plate', { dir: d.dir }));
      });
    }
    return { plan, parts };
  } finally {
    keep.forEach(x => { try { x.delete(); } catch { /* already freed */ } });
  }
}

// ── Print layout ────────────────────────────────────────────
// Lid flipped onto its plate, divider plates laid flat; the tray first,
// then the rest shelf-packed in rows no wider than `maxW`. Returns new
// parts (the input is not touched) centred on the origin.
function bounds(p) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < p.length; v += 3)
    for (let a = 0; a < 3; a++) {
      if (p[v + a] < lo[a]) lo[a] = p[v + a];
      if (p[v + a] > hi[a]) hi[a] = p[v + a];
    }
  return { lo, hi };
}
// proper rotations only, so the winding stays outward
const ROT = {
  flipX: (x, y, z) => [x, -y, -z],          // 180° about X
  layV: (x, y, z) => [z, y, -x],            // 90° about Y: a 'v' plate's thickness (x) goes to z
  layH: (x, y, z) => [x, z, -y],            // 90° about X: an 'h' plate's thickness (y) goes to z
};
export function printLayout(parts, maxW = 220, gap = PART_GAP) {
  const out = parts.map(pt => {
    const f = pt.kind === 'lid' ? ROT.flipX : pt.kind === 'plate' ? (pt.dir === 'v' ? ROT.layV : ROT.layH) : null;
    const p = pt.p.slice();
    if (f) for (let v = 0; v < p.length; v += 3) [p[v], p[v + 1], p[v + 2]] = f(p[v], p[v + 1], p[v + 2]);
    const b = bounds(p);
    for (let v = 0; v < p.length; v += 3) { p[v] -= b.lo[0]; p[v + 1] -= b.lo[1]; p[v + 2] -= b.lo[2]; }
    return { ...pt, p, w: b.hi[0] - b.lo[0], d: b.hi[1] - b.lo[1] };
  });
  // shelf packing: the tray and the lid side by side, plates below
  const rowsW = Math.max(maxW, out[0] ? out[0].w : 0);
  let x = 0, y = 0, rowD = 0, W = 0;
  const order = [...out.filter(p => p.kind !== 'plate'), ...out.filter(p => p.kind === 'plate').sort((a, b) => b.w - a.w)];
  for (const p of order) {
    if (x > 0 && x + p.w > rowsW) { y += rowD + gap; x = 0; rowD = 0; }
    p.x = x; p.y = y;
    x += p.w + gap; rowD = Math.max(rowD, p.d); W = Math.max(W, x - gap);
  }
  const Dt = y + rowD;
  for (const p of out) {
    // rows run toward −y so the first row sits at the back
    const ox = p.x - W / 2, oy = Dt / 2 - p.y - p.d;
    for (let v = 0; v < p.p.length; v += 3) { p.p[v] += ox; p.p[v + 1] += oy; }
    delete p.x; delete p.y;
  }
  return { parts: out, width: W, depth: Dt };
}

// Signed volume of a closed {p, i} mesh, mm³.
export function meshVolume({ p, i }) {
  let v = 0;
  for (let t = 0; t < i.length; t += 3) {
    const a = i[t] * 3, b = i[t + 1] * 3, c = i[t + 2] * 3;
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1])
       - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c])
       + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return v / 6;
}
