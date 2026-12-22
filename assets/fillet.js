// ════════════════════════════════════════════════════════════
//  Edge fillets — rounds the exposed edges of a finished solid
//  Dependency-free ES module (tests/fillet.test.mjs); Manifold is
//  passed in by the caller.
//
//  Works on the mesh, not on the recipe that made it: find every convex
//  sharp edge, link edges that run on into each other, sweep a cutter
//  along each run and subtract them all. The cutter's section is the
//  corner outside a circle that touches both faces.
//
//  It only ever REMOVES material, so no clearance gets tighter. The
//  caller names the regions that must stay sharp (`keep`). The radius
//  shrinks by itself where a face is too narrow for it, and an edge that
//  is left with less than MIN_R stays as it is.
// ════════════════════════════════════════════════════════════

const SHARP = Math.cos(25 * Math.PI / 180);      // faces turning less than this are one curved surface
const FOLLOW = Math.cos(35 * Math.PI / 180);     // edges turning less than this are one run
const MIN_R = 0.1;
const LIFT = 0.05;                               // the cutter starts this far outside the faces

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Sharp edges of a closed mesh. Each: a → b as its first face runs, the two
// face normals, the directions into the two faces, convex or not.
export function sharpEdges(mesh) {
  // weld corners on a 0.00005 mm grid: two number-keyed maps, (x, y) then z
  const pos = [], xy = new Map(), id = new Map(), tri = [], seen = new Int32Array(mesh.p.length / 3).fill(-1), S = 2 ** 26;
  const slot = (m, key, n) => { let v = m.get(key); if (v === undefined) m.set(key, v = n); return v; };
  const vid = v => {
    if (seen[v] >= 0) return seen[v];
    const p = [mesh.p[3 * v], mesh.p[3 * v + 1], mesh.p[3 * v + 2]], [x, y, z] = p.map(c => Math.round(c * 2e4));
    const n = slot(id, slot(xy, x * S + y, xy.size) * S + z, pos.length);
    if (n === pos.length) pos.push(p);
    return seen[v] = n;
  };
  for (let t = 0; t < mesh.i.length; t += 3) {
    const q = [vid(mesh.i[t]), vid(mesh.i[t + 1]), vid(mesh.i[t + 2])];
    if (q[0] !== q[1] && q[1] !== q[2] && q[2] !== q[0]) tri.push(q);
  }
  const N = [], solidTri = [];
  for (const [a, b, c] of tri) {
    const u = sub(pos[b], pos[a]), v = sub(pos[c], pos[a]), n = cross(u, v), l = len(n);
    N.push(unit(n));
    solidTri.push(l / Math.max(len(u), len(v), len(sub(pos[c], pos[b]))) > 2e-3);      // height of the triangle: a needle has no reliable normal
  }
  const E = new Map();
  tri.forEach((q, t) => { for (let e = 0; e < 3; e++) {
    const a = q[e], b = q[(e + 1) % 3], key = a < b ? a * 1e7 + b : b * 1e7 + a;
    const f = E.get(key);
    if (f) f.push([t, a, b]); else E.set(key, [[t, a, b]]);
  } });
  // a needle takes the normal of the neighbour across its longest side
  for (let pass = 0; pass < 3; pass++) tri.forEach((q, t) => {
    if (solidTri[t]) return;
    let best = null, L = 0;
    for (let e = 0; e < 3; e++) {
      const a = q[e], b = q[(e + 1) % 3], l = len(sub(pos[a], pos[b])), f = E.get(a < b ? a * 1e7 + b : b * 1e7 + a);
      if (l > L) { L = l; best = f.find(x => x[0] !== t); }
    }
    if (best && solidTri[best[0]]) { N[t] = N[best[0]]; solidTri[t] = true; }
  });
  const parent = tri.map((_, t) => t);
  const find = t => { while (parent[t] !== t) t = parent[t] = parent[parent[t]]; return t; };
  const out = [];
  for (const f of E.values()) {
    if (f.length !== 2) continue;
    const [[s, a, b], [t]] = f;
    if (dot(N[s], N[t]) > SHARP) { parent[find(s)] = find(t); continue; }
    const d = unit(sub(pos[b], pos[a]));
    out.push({ a, b, d, s, t, n1: N[s], n2: N[t], t1: cross(N[s], d), t2: cross(d, N[t]), convex: dot(cross(N[s], N[t]), d) > 0 });
  }
  for (const e of out) { e.f1 = find(e.s); e.f2 = find(e.t); }
  return { pos, tri, N, find, edges: out };
}

function segPoint(p, a, b) {
  const d = sub(b, a), s = Math.min(1, Math.max(0, dot(sub(p, a), d) / (dot(d, d) || 1)));
  return add(a, d, s);
}

// The closest points of two segments.
function segClosest(p1, q1, p2, q2) {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), w = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, w), c = dot(d1, w), b = dot(d1, d2);
  const cl = v => Math.min(1, Math.max(0, v)), den = a * e - b * b;
  let s = den > 1e-9 * a * e ? cl((b * f - c * e) / den) : 0, t = (b * s + f) / (e || 1);
  if (t < 0) { t = 0; s = cl(-c / (a || 1)); } else if (t > 1) { t = 1; s = cl((b - c) / (a || 1)); }
  return [add(p1, d1, s), add(p2, d2, t)];
}

function touches(a, b) {
  for (let q = 0; q < 3; q++) if (a.lo[q] > b.hi[q] || b.lo[q] > a.hi[q]) return false;
  const reach = a.far + b.far + 0.01;
  for (let i = 0; i + 1 < a.spine.length; i++) for (let j = 0; j + 1 < b.spine.length; j++)
    if (len(sub(...segClosest(a.spine[i], a.spine[i + 1], b.spine[j], b.spine[j + 1]))) < reach) return true;
  return false;
}

// `solid`: a Manifold. `keepSharp(p)`: true where the edge at p must stay sharp.
// Returns { solid, runs, edges } — the caller owns the new solid.
export function filletEdges(solid, r, keepSharp, MF) {
  const m = solid.getMesh();
  const { pos, tri, N, find, edges } = sharpEdges({ p: m.vertProperties, i: m.triVerts });
  const byFace = new Map();
  for (const e of edges) { e.mid = add(pos[e.a], pos[e.b]).map(x => x / 2); e.hl = len(sub(pos[e.a], pos[e.b])) / 2; }
  for (const e of edges) for (const f of new Set([e.f1, e.f2])) (byFace.get(f) || byFace.set(f, []).get(f)).push(e);

  // ── radius each edge can take ──
  // `room`: how far the tangent line may go into the two faces before it
  // meets another edge. Beside a corner that is measured from points along
  // the edge; for edges that do not touch, at their closest approach.
  const room = (A, B, e, near, reach) => {
    const L = len(sub(B, A)), probes = [0.5, ...(L > 1 ? [0.05, 0.95] : [])].map(s => add(A, sub(B, A), s));
    for (const [g, t, corner] of near) {
      const pairs = corner ? probes.map(p => [p, segPoint(p, pos[g.a], pos[g.b])]) : [segClosest(A, B, pos[g.a], pos[g.b])];
      for (const [p, o] of pairs) {
        const q = sub(o, p), l = len(q);
        if (l > 1e-6 && dot(q, t) > 0.5 * l) reach = Math.min(reach, l * (g.convex ? 0.35 : 0.8));
      }
    }
    return reach;
  };
  const todo = [];
  for (const e of edges) {
    if (!e.convex) continue;
    const A = pos[e.a], B = pos[e.b], L = len(sub(B, A)), mid = e.mid;
    if (keepSharp && [0.5, ...(L > 1 ? [0.05, 0.95] : []), ...(L > 12 ? [0.25, 0.75] : [])].some(s => keepSharp(add(A, sub(B, A), s)))) continue;
    // tan of half the angle between the faces: tangent length = radius / half
    const c = Math.min(1, Math.max(-1, dot(e.t1, e.t2))), half = Math.sqrt((1 - c) / (1 + c + 1e-9));
    if (half < 0.15) continue;
    const want = r / half, near = [];
    for (const [f, t] of [[e.f1, e.t1], [e.f2, e.t2]]) for (const g of byFace.get(f)) {
      const far = g.hl + L / 2 + 3 * want;
      if (g === e || Math.abs(g.mid[0] - mid[0]) > far || Math.abs(g.mid[1] - mid[1]) > far || Math.abs(g.mid[2] - mid[2]) > far) continue;
      near.push([g, t, g.a === e.a || g.b === e.b || g.a === e.b || g.b === e.a]);
    }
    const whole = room(A, B, e, near, want), parts = whole < 0.9 * want && L > 4 ? Math.min(60, Math.ceil(L / 2)) : 1;
    // a long edge with one tight spot is only slimmed there
    let from = e.a;
    for (let q = 1; q <= parts; q++) {
      const to = q === parts ? e.b : pos.push(add(A, sub(B, A), q / parts)) - 1;
      const R = Math.min(r, (parts > 1 ? room(pos[from], pos[to], e, near, want) : whole) * half);
      if (R >= MIN_R) todo.push({ ...e, a: from, b: to, r: R });
      from = to;
    }
  }

  // ── link edges into runs ──
  const at = new Map();
  for (const e of todo) for (const v of [e.a, e.b]) (at.get(v) || at.set(v, []).get(v)).push(e);
  const next = (e, v) => {
    // orientation is by the first face, so a run may meet an edge written the other way round
    const out = e.b === v, dir = out ? e.d : e.d.map(x => -x);
    let best = null, score = FOLLOW;
    for (const g of at.get(v)) {
      if (g === e) continue;
      const gd = g.a === v ? g.d : g.d.map(x => -x), same = (g.a === v) === out;
      const [n1, n2] = same ? [g.n1, g.n2] : [g.n2, g.n1];
      const s = Math.min(dot(dir, gd), dot(e.n1, n1), dot(e.n2, n2));
      if (s > score) { score = s; best = g; }
    }
    return best;
  };
  const used = new Set(), runs = [];
  const mutual = (e, v) => { const g = next(e, v); return g && next(g, v) === e ? g : null; };
  for (const e0 of todo) {
    if (used.has(e0)) continue;
    // walk back to the start of the run, or all the way round a closed one
    let e = e0, v = e0.a, closed = false;
    for (let g; (g = mutual(e, v)); ) { if (g === e0) { closed = true; break; } v = g.a === v ? g.b : g.a; e = g; if (used.has(e)) break; }
    if (closed) { e = e0; v = e0.a; }
    const run = [];
    for (;;) {
      if (used.has(e)) break;
      used.add(e);
      const fwd = e.a === v;
      run.push(fwd ? { a: e.a, b: e.b, d: e.d, n1: e.n1, n2: e.n2, t1: e.t1, t2: e.t2, r: e.r, f1: e.f1, f2: e.f2 }
                   : { a: e.b, b: e.a, d: e.d.map(x => -x), n1: e.n2, n2: e.n1, t1: e.t2, t2: e.t1, r: e.r, f1: e.f2, f2: e.f1 });
      v = fwd ? e.b : e.a;
      const g = mutual(e, v);
      if (!g) break;
      e = g;
    }
    if (run.length) runs.push({ run, closed });
  }

  // ── sweep a cutter along each run ──
  const fan = new Map();
  tri.forEach((q, t) => q.forEach(v => (fan.get(v) || fan.set(v, []).get(v)).push(t)));
  const swept = [], temp = [], keep = x => (temp.push(x), x);
  try {
    for (const { run, closed } of runs) {
      // one point count for the whole run
      const turn = Math.max(...run.map(e => Math.acos(Math.min(1, Math.max(-1, dot(e.n1, e.n2))))));
      const arc = Math.max(2, Math.ceil(turn / (Math.PI / 8)));
      const section = (v, e, g) => {
        // on a shared vertex: the mean of the two edges, widened for the turn
        const n1 = g ? unit(add(e.n1, g.n1)) : e.n1, n2 = g ? unit(add(e.n2, g.n2)) : e.n2, d = g ? unit(add(e.d, g.d)) : e.d;
        const wide = g ? 1 / Math.max(0.8, dot(d, e.d)) : 1, R = g ? Math.min(e.r, g.r) : e.r, V = pos[v];
        const t1 = unit(cross(n1, d)), t2 = unit(cross(d, n2));
        const c = Math.min(0.9999, dot(t1, t2)), half = Math.sqrt((1 - c) / (1 + c)), T = R / half * wide;
        const P1 = add(V, t1, T), P2 = add(V, t2, T);
        const C = add(V, unit(add(t1, t2)), Math.hypot(T, R * wide));
        const pts = [add(V, add(n1, n2), LIFT / (1 + dot(n1, n2))), add(P1, n1, LIFT), P1];
        const a = sub(P1, C), z = sub(P2, C), w = Math.acos(Math.min(1, Math.max(-1, dot(unit(a), unit(z)))));
        for (let j = 1; j < arc; j++) { const s = j / arc; pts.push(add(add(C, a, Math.sin((1 - s) * w) / Math.sin(w)), z, Math.sin(s * w) / Math.sin(w))); }
        pts.push(P2, add(P2, n2, LIFT));
        return pts;
      };
      // An open end stops on whatever the edge runs into: short of a wall that
      // rises there, just past a face that ends there.
      const finish = (pts, v, e, out) => {
        let wall = null, face = null;
        for (const t of fan.get(v) || []) {
          const f = find(t);
          if (f === e.f1 || f === e.f2) continue;
          const s = dot(N[t], out);
          if (s < -0.2 && (!wall || s < dot(wall, out))) wall = N[t];
          if (s > 0.2 && (!face || s > dot(face, out))) face = N[t];
        }
        const nrm = wall || face;
        if (!nrm) return pts;
        return pts.map(p => {
          const s = dot(sub(pos[v], p), nrm) / dot(out, nrm) + (wall ? -0.01 : LIFT);
          return add(p, out, Math.max(-2 * e.r, Math.min(2 * e.r, s)));
        });
      };
      const n = run.length, rings = [];
      for (let j = 0; j < n; j++) rings.push(j || closed ? section(run[j].a, run[j], run[(j + n - 1) % n]) : finish(section(run[0].a, run[0]), run[0].a, run[0], run[0].d.map(x => -x)));
      if (!closed) rings.push(finish(section(run[n - 1].b, run[n - 1]), run[n - 1].b, run[n - 1], run[n - 1].d));
      const M = rings[0].length, p = rings.flat(2), idx = [], laps = closed ? n : n - 1 + 1;
      if (closed && n < 3) continue;
      for (let j = 0; j < laps; j++) {
        const a = j * M, b = ((j + 1) % rings.length) * M;
        for (let q = 0; q < M; q++) { const w = (q + 1) % M; idx.push(a + q, b + q, b + w, a + q, b + w, a + w); }
      }
      if (!closed) { const z = (rings.length - 1) * M; for (let q = 1; q + 1 < M; q++) { idx.push(0, q, q + 1); idx.push(z, z + q + 1, z + q); } }
      let vol = 0;
      for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map(q => p.slice(3 * idx[t + q], 3 * idx[t + q] + 3)); vol += dot(a, cross(b, c)); }
      if (vol < 0) for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
      // how far the cutter reaches from its edge, and the box round it
      const spine = [...run.map(e => pos[e.a]), pos[run[n - 1].b]];
      let far = 0;
      rings.forEach((ring, j) => { for (const q of ring) far = Math.max(far, len(sub(q, spine[j]))); });
      const lo = [0, 1, 2].map(q => Math.min(...spine.map(v => v[q])) - far), hi = [0, 1, 2].map(q => Math.max(...spine.map(v => v[q])) + far);
      swept.push({ p, idx, spine, far, lo, hi });
    }
    // Cutters that stay clear of each other go into one mesh: a handful of
    // booleans instead of hundreds.
    const groups = [], cutters = [];
    for (const c of swept.sort((a, b) => b.spine.length - a.spine.length)) {
      const g = groups.find(q => !q.some(o => touches(c, o)));
      if (g) g.push(c); else groups.push([c]);
    }
    const make = list => {
      const p = [], idx = [];
      for (const c of list) { const b = p.length / 3; for (const v of c.p) p.push(v); for (const v of c.idx) idx.push(v + b); }
      return keep(new MF.Manifold(new MF.Mesh({ numProp: 3, vertProperties: Float32Array.from(p), triVerts: Uint32Array.from(idx) })));
    };
    for (const g of groups) {
      try { cutters.push(make(g)); }
      catch { for (const c of g) try { cutters.push(make([c])); } catch { /* a degenerate run keeps its sharp edge */ } }
    }
    const res = keep(cutters.length ? solid.subtract(keep(MF.Manifold.union(cutters))) : solid.translate([0, 0, 0]));
    temp.splice(temp.indexOf(res), 1);
    return { solid: res, runs: swept.length, edges: todo.length };
  } finally { temp.forEach(c => c.delete()); }
}

// Cutter for pockets in a flat face, `depth` deep, with rounded lips.
// `polys`: the outline (outer loops counter-clockwise, holes clockwise), in
// (x, y); z is the height above the face. Made as one mesh: a pattern can have
// thousands of lips. A loop too small for the radius gets a sharp lip.
export function pocketMesh(polys, depth, r, MF, steps = 3) {
  const p = [], i = [], caps = MF.triangulate(polys), total = polys.reduce((n, q) => n + q.length, 0);
  const rows = [[0, -depth]];
  for (let q = 0; q <= steps; q++) { const w = q / steps * Math.PI / 2; rows.push([r * (1 - Math.cos(w)), r * (Math.sin(w) - 1)]); }
  rows.push([r, 1]);
  const flare = polys.map(loop => {
    const n = loop.length;
    const dir = loop.map((a, j) => { const b = loop[(j + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
    const mit = dir.map((e, j) => { const d = dir[(j + n - 1) % n], k = 1 + d[0] * e[0] + d[1] * e[1]; return k < 0.2 ? null : [(d[1] + e[1]) / k, -(d[0] + e[0]) / k]; });
    const ok = !mit.includes(null) && loop.every((a, j) => {      // no edge may shrink to nothing or turn round
      const h = (j + 1) % n, b = loop[h];
      return (b[0] - a[0] + (mit[h][0] - mit[j][0]) * r) * dir[j][0] + (b[1] - a[1] + (mit[h][1] - mit[j][1]) * r) * dir[j][1] > 0.02;
    });
    return ok ? mit : loop.map(() => [0, 0]);
  });
  for (const [t, z] of rows) polys.forEach((loop, l) => loop.forEach(([x, y], j) => p.push(x + flare[l][j][0] * t, y + flare[l][j][1] * t, z)));
  let start = 0;
  for (const { length: n } of polys) {
    for (let q = 0; q + 1 < rows.length; q++) for (let j = 0; j < n; j++) {
      const a = q * total + start + j, b = q * total + start + (j + 1) % n;
      i.push(a, b, b + total, a, b + total, a + total);
    }
    start += n;
  }
  const top = (rows.length - 1) * total;
  for (const [a, b, c] of caps) i.push(a, c, b, top + a, top + b, top + c);
  return { p, i };
}
