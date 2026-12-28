// ════════════════════════════════════════════════════════════
//  Photo fit — from a photo of tools to compartments that fit them
//  Dependency-free ES module (tests/photofit.test.mjs). The dialog in
//  index.html collects points; everything measured is computed here.
//
//  CALIBRATION. Four corners of a flat rectangle of known size give the
//  homography from photo pixels to mm in the plane the tools lie on.
//
//  HEIGHT. What stands above that plane looks too large. The camera's
//  place over the plane comes from the homography and an assumed lens
//  (focal = 0.72 × the photo's long side, a phone's main camera).
//    round / irregular — the outline comes from about half the height:
//      scale 1 − (h/2)/z.
//    flat top — the outline is the base plus the top magnified by
//      m = z/(z−h) about the point under the camera. Per edge that is
//      undone exactly, wherever the tool lies.
//
//  PACKING. A slicing tree (normalised Polish expression, simulated
//  annealing, fixed seed) in the exact layout format of tray.js: only
//  T-joints, so the 2D editor can go on editing it.
//
//  Spec: docs/photo-fit/.
// ════════════════════════════════════════════════════════════

export const FOCAL = 0.72;          // focal length ÷ long side of the photo
export const MAX_TOOLS = 24;
export const CLEAR_DEFAULT = 3;     // finger room around a tool, mm per side
export const CLEAR_MAX = 20;
export const H_MAX = 300;           // highest tool, mm
const MIN_AREA = 0.01;              // calibration rectangle ÷ photo
const EPS = 1e-6;

// ── Calibration ─────────────────────────────────────────────
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const mul = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
function inv3(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g;
  const D = a * A + b * B + c * C;
  if (!(Math.abs(D) > 1e-15)) return null;
  return [[A / D, (c * h - b * i) / D, (b * f - c * e) / D],
          [B / D, (a * i - c * g) / D, (c * d - a * f) / D],
          [C / D, (b * g - a * h) / D, (a * e - b * d) / D]];
}

// Corners in order round the rectangle: (0,0), (w,0), (w,h), (0,h) mm.
export function solveHomography(quad, w, h, imgW, imgH) {
  if (![w, h].every(v => typeof v === 'number' && Number.isFinite(v) && v > 0)) return { error: 'size' };
  if (!Array.isArray(quad) || quad.length !== 4 || !quad.every(isPoint)) return { error: 'shape' };
  const turns = quad.map((p, i) => cross(p, quad[(i + 1) % 4], quad[(i + 2) % 4]));
  const lim = 1e-6 * imgW * imgH;
  if (!(turns.every(v => v > lim) || turns.every(v => v < -lim))) return { error: 'shape' };
  const area = Math.abs(cross(quad[0], quad[1], quad[2]) + cross(quad[0], quad[2], quad[3])) / 2;
  if (area < MIN_AREA * imgW * imgH) return { error: 'small' };
  // unit square → quad (Heckbert), then inverted
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = quad;
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den, k = (dx1 * sy - sx * dy1) / den;
  const S = [[x1 - x0 + g * x1, x3 - x0 + k * x3, x0], [y1 - y0 + g * y1, y3 - y0 + k * y3, y0], [g, k, 1]];
  const back = inv3(S);
  if (!back) return { error: 'shape' };
  return { H: mul([[w, 0, 0], [0, h, 0], [0, 0, 1]], back) };
}
export function toMm(H, [x, y]) {
  const s = H[2][0] * x + H[2][1] * y + H[2][2];
  return [(H[0][0] * x + H[0][1] * y + H[0][2]) / s, (H[1][0] * x + H[1][1] * y + H[1][2]) / s];
}
// mm → pixels, for drawing on the photo
export const inverse = H => inv3(H);

// Where the camera stands over the measured plane, mm.
export function cameraOver(H, imgW, imgH, focal = FOCAL) {
  const back = inv3(H);
  if (!back) return null;
  const f = focal * Math.max(imgW, imgH);
  const B = mul([[1 / f, 0, -imgW / 2 / f], [0, 1 / f, -imgH / 2 / f], [0, 0, 1]], back);
  const col = j => [B[0][j], B[1][j], B[2][j]];
  const a = col(0), b = col(1), t = col(2);
  const s = Math.sqrt(Math.hypot(...a) * Math.hypot(...b));
  const r1 = a.map(v => v / s), r2 = b.map(v => v / s), T = t.map(v => v / s);
  const r3 = [r1[1] * r2[2] - r1[2] * r2[1], r1[2] * r2[0] - r1[0] * r2[2], r1[0] * r2[1] - r1[1] * r2[0]];
  const Ri = inv3([[r1[0], r2[0], r3[0]], [r1[1], r2[1], r3[1]], [r1[2], r2[2], r3[2]]]);
  if (!Ri) return null;
  const c = Ri.map(r => -(r[0] * T[0] + r[1] * T[1] + r[2] * T[2]));
  return c.every(Number.isFinite) && Math.abs(c[2]) > 1 ? { x: c[0], y: c[1], z: Math.abs(c[2]) } : null;
}

// ── Tools ───────────────────────────────────────────────────
const isPoint = p => Array.isArray(p) && p.length === 2 && p.every(v => typeof v === 'number' && Number.isFinite(v));
export function hull(points) {
  const P = points.map(p => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return P;
  const half = Q => {
    const r = [];
    for (const p of Q) { while (r.length > 1 && cross(r[r.length - 2], r[r.length - 1], p) <= 1e-9) r.pop(); r.push(p); }
    r.pop();
    return r;
  };
  return [...half(P), ...half([...P].reverse())];
}
function extent(P, u) {
  let a = Infinity, b = -Infinity;
  for (const p of P) { const v = p[0] * u[0] + p[1] * u[1]; if (v < a) a = v; if (v > b) b = v; }
  return [a, b];
}
function edgeAxes(H) {
  const out = [];
  H.forEach((p, i) => {
    const q = H[(i + 1) % H.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l > 0.3) out.push([(q[0] - p[0]) / l, (q[1] - p[1]) / l]);
  });
  return out;
}
const asRect = (x, y, u) => ({ w: Math.max(x, y), d: Math.min(x, y),
  angle: Math.atan2(x >= y ? u[1] : u[0], x >= y ? u[0] : -u[1]) });

function smallestRect(H) {
  let best = null;
  for (const u of edgeAxes(H)) {
    const v = [-u[1], u[0]], [a, b] = extent(H, u), [c, d] = extent(H, v);
    if (!best || (b - a) * (d - c) < best.area) best = { area: (b - a) * (d - c), ...asRect(b - a, d - c, u) };
  }
  return best;
}
const FAN = Array.from({ length: 48 }, (_, i) => [Math.cos(i * Math.PI / 24), Math.sin(i * Math.PI / 24)]);
// The box whose base and magnified top together give outline H (relative
// to the point under the camera).
function boxUnder(H, m) {
  const want = FAN.map(u => extent(H, u)[1]);
  const undo = ([a, b]) => [a < 0 ? a / m : a, b > 0 ? b / m : b];
  let best = null;
  for (const u of edgeAxes(H)) {
    const v = [-u[1], u[0]], [a, b] = undo(extent(H, u)), [c, d] = undo(extent(H, v));
    if (b - a <= 0 || d - c <= 0) continue;
    const base = [[a, c], [b, c], [b, d], [a, d]].map(([p, q]) => [p * u[0] + q * v[0], p * u[1] + q * v[1]]);
    const all = [...base, ...base.map(p => [p[0] * m, p[1] * m])];
    const err = FAN.reduce((s, w, i) => s + Math.abs(extent(all, w)[1] - want[i]), 0);
    if (!best || err < best.err) best = { err, ...asRect(b - a, d - c, u) };
  }
  return best;
}
// Can the outline of a tool this high be corrected with this camera?
export const canCorrect = (h, cam) => !(h > 0) || !!(cam && cam.z > 0 && h < 0.9 * cam.z);

// Smallest rectangle around the tool, mm, w ≥ d.
export function toolRect({ pts, h = 0, flat = false }, H, cam) {
  if (!H || !Array.isArray(pts) || pts.length < 3) return null;
  let P = pts.map(p => toMm(H, p));
  if (!P.every(isPoint)) return null;
  const fix = h > 0 && canCorrect(h, cam);
  if (fix && flat) P = P.map(p => [p[0] - cam.x, p[1] - cam.y]);
  const Q = hull(P);
  if (Q.length < 3) return null;
  let r = fix && flat ? boxUnder(Q, cam.z / (cam.z - h)) : null;
  if (!r) {
    r = smallestRect(Q);
    if (!r) return null;
    const s = fix ? 1 - (h / 2) / cam.z : 1;
    r = { ...r, w: r.w * s, d: r.d * s };
  }
  return { w: r.w, d: r.d, angle: r.angle };
}
export const needOf = (r, clear) => ({ w: r.w + 2 * clear, d: r.d + 2 * clear });

// ── Packing ─────────────────────────────────────────────────
// Expression: tool numbers and the operators V (side by side) and H (one
// behind the other), never two equal operators in a row.
const V = -1, HH = -2;
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Shapes of a subtree: w rising, d falling. l / r point into the children.
function combine(op, A, B, t) {
  const out = [];
  const a = op === V ? 'w' : 'd', b = op === V ? 'd' : 'w';
  // walk both lists along the shared (max) side
  const SA = op === V ? A.list : [...A.list].reverse(), SB = op === V ? B.list : [...B.list].reverse();
  let i = 0, j = 0;
  while (i < SA.length && j < SB.length) {
    const p = SA[i], q = SB[j], s = { l: p, r: q };
    s[a] = p[a] + q[a] + t; s[b] = Math.max(p[b], q[b]);
    out.push(s);
    if (p[b] > q[b]) i++; else if (q[b] > p[b]) j++; else { i++; j++; }
  }
  return { op, A, B, list: op === V ? out : out.reverse() };
}
const isOp = x => x < 0;
function evaluate(expr, leaves, t) {
  const st = [];
  for (const x of expr) {
    if (!isOp(x)) st.push(leaves[x]);
    else { const B = st.pop(), A = st.pop(); st.push(combine(x, A, B, t)); }
  }
  return st[0];
}
function search(needs, t, score, minCell, done = () => false) {
  const n = needs.length;
  if (!n || n > MAX_TOOLS || !needs.every(q => q.w > 0 && q.d > 0 && Number.isFinite(q.w + q.d))) return null;
  const leaves = needs.map((q, tool) => {
    const lo = Math.max(minCell, Math.min(q.w, q.d)), hi = Math.max(minCell, Math.max(q.w, q.d));
    const rot = (w) => Math.abs(Math.max(minCell, q.w) - w) > 1e-9;
    const list = hi - lo < 1e-9 ? [{ w: lo, d: hi }] : [{ w: lo, d: hi }, { w: hi, d: lo }];
    return { tool, list: list.map(s => ({ ...s, rot: rot(s.w) })) };
  });
  // Beyond the limits there is no score; a size-based stand-in still
  // leads the search back.
  const judge = tree => {
    let best = null;
    for (const s of tree.list) {
      const v = score(s.w, s.d), c = Number.isFinite(v) ? v : 1e9 + Math.max(s.w, s.d) * 1e3 + s.w * s.d;
      if (!best || c < best.c) best = { c, ok: Number.isFinite(v), shape: s, tree };
    }
    return best;
  };
  const R = rng(20261228 + n);
  const pick = k => Math.floor(R() * k);
  let best = null;
  const starts = n === 1 ? 1 : 3, steps = n === 1 ? 0 : Math.min(40000, 5000 + 1500 * n);
  for (let s = 0; s < starts && !(best && done(best)); s++) {
    // big tools first, alternating rows
    const order = needs.map((_, i) => i).sort((a, b) => needs[b].w * needs[b].d - needs[a].w * needs[a].d);
    if (s) for (let i = n - 1; i > 0; i--) { const j = pick(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
    let expr = [order[0]];
    for (let i = 1; i < n; i++) expr.push(order[i], (i + s) % 2 ? V : HH);
    let cur = judge(evaluate(expr, leaves, t));
    if (!best || cur.c < best.c) best = cur;
    const T0 = 0.25, T1 = 0.002;
    for (let k = 0; k < steps && !done(best); k++) {
      const next = mutate(expr, n, R, pick);
      if (!next) continue;
      const got = judge(evaluate(next, leaves, t));
      const T = T0 * Math.pow(T1 / T0, k / steps);
      const rel = (got.c - cur.c) / Math.max(cur.c, 1);
      if (rel <= 0 || R() < Math.exp(-rel / T)) { expr = next; cur = got; if (cur.c < best.c) best = cur; }
    }
  }
  return best;
}
function mutate(expr, n, R, pick) {
  const e = expr.slice(), r = R();
  if (r < 0.4) {                                   // swap two tools
    const at = e.map((x, i) => isOp(x) ? -1 : i).filter(i => i >= 0);
    const i = at[pick(n)], j = at[pick(n)];
    if (i === j) return null;
    [e[i], e[j]] = [e[j], e[i]];
    return e;
  }
  if (r < 0.65) {                                  // turn a run of operators over
    const at = e.map((x, i) => isOp(x) ? i : -1).filter(i => i >= 0);
    let i = at[pick(at.length)];
    while (i > 0 && isOp(e[i - 1])) i--;
    for (; i < e.length && isOp(e[i]); i++) e[i] = e[i] === V ? HH : V;
    return e;
  }
  const i = pick(e.length - 1);                    // move an operator past a tool
  if (isOp(e[i]) === isOp(e[i + 1])) return null;
  [e[i], e[i + 1]] = [e[i + 1], e[i]];
  let tools = 0, ops = 0;
  for (let k = 0; k < e.length; k++) {
    if (isOp(e[k])) { ops++; if (ops >= tools || e[k] === e[k - 1]) return null; } else tools++;
  }
  return e;
}

// Best clear size found for the tools, by the caller's score.
export function packFree(needs, t, score, minCell = 5) {
  const b = search(needs, t, score, minCell);
  return b && b.ok ? { w: b.shape.w, d: b.shape.d, tree: { node: b.tree, shape: b.shape } } : null;
}
// That solution spread over an interior at least as large; what is left
// over is shared equally between the compartments of each row.
export function expand(found, iw, id, t) {
  const cells = [];
  const build = (node, shape, W, D, path) => {
    if (!node.op) { cells.push({ tool: node.tool, path, rot: shape.rot, w: W, d: D }); return {}; }
    const dir = node.op, flatRow = [];
    const collect = (nd, sh) => {
      if (nd.op === dir) { collect(nd.A, sh.l); collect(nd.B, sh.r); } else flatRow.push([nd, sh]);
    };
    collect(node, shape);
    const along = dir === V ? 'w' : 'd', total = dir === V ? W : D;
    const used = flatRow.reduce((s, [, sh]) => s + sh[along], 0) + (flatRow.length - 1) * t;
    const extra = Math.max(0, total - used) / flatRow.length;
    const cuts = [], kids = [];
    let at = 0;
    flatRow.forEach(([nd, sh], i) => {
      const len = sh[along] + extra;
      kids.push(build(nd, sh, dir === V ? len : W, dir === V ? D : len, [...path, i]));
      at += len;
      if (i < flatRow.length - 1) { cuts.push((at + t / 2) / total); at += t; }
    });
    return { dir: dir === V ? 'v' : 'h', cuts, kids };
  };
  const layout = build(found.tree.node, found.tree.shape, iw, id, []);
  return { layout, cells };
}
export function packInto(needs, iw, id, t, minCell = 5) {
  if (!(iw > 0 && id > 0)) return null;
  const over = (w, d) => { const e = Math.max(w, iw) * Math.max(d, id) - iw * id; return e < EPS ? 0 : e; };
  const b = search(needs, t, over, minCell, x => x.c === 0);
  if (!b || b.c !== 0) return null;
  return expand({ tree: { node: b.tree, shape: b.shape } }, iw, id, t);
}

// Tools that no compartment is left for: one tool per compartment,
// turned or not, matched so that as many as possible get one.
export function unplaced(needs, cells) {
  const tol = 0.05;
  const fits = (q, c) => (q.w <= c.w + tol && q.d <= c.d + tol) || (q.d <= c.w + tol && q.w <= c.d + tol);
  const owner = new Array(cells.length).fill(-1);
  const place = (i, seen) => {
    for (let j = 0; j < cells.length; j++) {
      if (seen[j] || !fits(needs[i], cells[j])) continue;
      seen[j] = true;
      if (owner[j] < 0 || place(owner[j], seen)) { owner[j] = i; return true; }
    }
    return false;
  };
  return needs.map((_, i) => i).filter(i => !place(i, []));
}

// ── Session data ────────────────────────────────────────────
const inRange = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
const text = (v, d) => typeof v === 'string' && v.trim() ? v.slice(0, 60) : d;
export const PLACED_TABS = ['trays', 'gridfinity', 'boxes'];
export const emptyPhoto = () => ({ imgW: 0, imgH: 0, quad: null, ref: { w: 200, h: 200 }, camZ: null,
  clear: CLEAR_DEFAULT, tools: [], placed: { trays: null, gridfinity: null, boxes: null } });
export function sanitizePhoto(raw) {
  const out = emptyPhoto();
  if (!raw || typeof raw !== 'object') return out;
  if (inRange(raw.imgW, 1, 20000) && inRange(raw.imgH, 1, 20000)) { out.imgW = Math.round(raw.imgW); out.imgH = Math.round(raw.imgH); }
  if (out.imgW) {
    if (Array.isArray(raw.quad) && raw.quad.length === 4 && raw.quad.every(isPoint)) out.quad = raw.quad.map(p => [p[0], p[1]]);
    if (Array.isArray(raw.tools))
      out.tools = raw.tools.filter(t => t && typeof t === 'object' && Array.isArray(t.pts) && t.pts.length >= 3
          && t.pts.length <= 500 && t.pts.every(isPoint) && inRange(t.h, 0, H_MAX)).slice(0, 200)
        .map((t, i) => ({ id: i + 1, name: text(t.name, `Tool ${i + 1}`), on: t.on !== false, h: t.h, flat: t.flat === true, pts: t.pts.map(p => [p[0], p[1]]) }));
  }
  if (raw.ref && inRange(raw.ref.w, 1e-3, 1e5) && inRange(raw.ref.h, 1e-3, 1e5)) out.ref = { w: raw.ref.w, h: raw.ref.h };
  else out.quad = null;                            // corners without their size would measure wrongly
  if (inRange(raw.camZ, 1, 1e5)) out.camZ = raw.camZ;
  if (inRange(raw.clear, 0, CLEAR_MAX)) out.clear = raw.clear;
  for (const tab of PLACED_TABS) {
    const list = raw.placed && raw.placed[tab];
    if (!Array.isArray(list)) continue;
    const ok = list.filter(q => q && inRange(q.w, 0, 1e4) && inRange(q.d, 0, 1e4) && inRange(q.h, 0, H_MAX)).slice(0, MAX_TOOLS)
      .map((q, i) => ({ name: text(q.name, `Tool ${i + 1}`), w: q.w, d: q.d, h: q.h }));
    if (ok.length) out.placed[tab] = ok;
  }
  return out;
}
// A layout tree from a file, or null when it is damaged.
export function sanitizeLayout(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 40) return null;
  if (!node.dir) return {};
  if (node.dir !== 'v' && node.dir !== 'h') return null;
  const { cuts, kids } = node;
  if (!Array.isArray(cuts) || !Array.isArray(kids) || !cuts.length || kids.length !== cuts.length + 1) return null;
  if (!cuts.every((c, i) => inRange(c, 0, 1) && (i === 0 || c > cuts[i - 1]))) return null;
  const sub = kids.map(k => sanitizeLayout(k, depth + 1));
  return sub.includes(null) ? null : { dir: node.dir, cuts: [...cuts], kids: sub };
}
