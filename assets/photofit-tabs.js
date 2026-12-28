// ════════════════════════════════════════════════════════════
//  Photo fit — what a set of measured tools means for each tab
//  Dependency-free ES module (tests/photofit-tabs.test.mjs). Nothing here
//  changes the caller's state: fitTab() returns the settings to apply, or
//  why nothing fits and a size that would.
//
//  tools: [{ name, w, d, h }] — corrected rectangles, without clearance.
// ════════════════════════════════════════════════════════════
import { needOf, packFree, packInto, expand, unplaced, MAX_TOOLS, CLEAR_MAX } from './photofit.js';
import { planTray, planLayout } from './tray.js';
import { footprint, binInterior, GF } from './gridfinity.js';
import { planBox } from './box.js';

export const LIMITS = {
  trays: { min: 20, side: 400, high: 200 },
  gridfinity: { min: 0.5, side: 8, high: 12 },
  boxes: { min: 15, side: 300, high: 250 },
};
const up = (v, step = 1) => Math.ceil(v / step - 1e-6) * step;
// A rounded corner of radius r takes this much off a rectangle's corner.
const cornerNeed = r => Math.max(0, r) * (1 - Math.SQRT1_2);

// Room a tab offers for tools: clear width and depth, divider thickness,
// clear depth, and the least clearance that keeps a tool off rounded
// corners and out from under a stacking lip.
export function roomOf(tab, state) {
  if (tab === 'trays') {
    const p = planTray(state);
    return { iw: p.iw, id: p.id, t: p.t, high: p.H - p.zFloor, least: cornerNeed(p.ri) };
  }
  if (tab === 'gridfinity') {
    const b = binInterior(state);
    return { iw: b.iw, id: b.id, t: state.div_t ?? 0.6, high: b.clear_h, 
      // the lip's opening has rounded corners of its own
      least: b.lip_in + cornerNeed((state.corner_r ?? 4) - state.wall_t - b.lip_in) };
  }
  const p = planBox({ ...state, div_layout: null }), r = p.dividers.room;
  return { iw: r.w, id: r.d, t: p.dividers.t, high: p.zCeil - r.z, plan: p,
    // without a tub, the pad behind a wall magnet stands into the room
    least: Math.max(cornerNeed(p.tub ? p.tub.r - p.tub.wall : p.ri), p.tub ? 0 : Math.max(0, ...p.closures.map(c => c.latch ? c.latch.pad : 0))) };
}

// The least inside width or depth at which the hinge, the latches and the
// magnets still fit: from there on planBox warns of nothing that a big box
// is not warned of too.
const kinds = p => new Set(p.warnings.map(w => w.replace(/[\d.]+/g, '#')));
function hardwareMin(base, key) {
  const big = kinds(planBox({ ...base, width: 300, depth: 300 }));
  const other = key === 'width' ? 'depth' : 'width';
  for (let v = LIMITS.boxes.min; v < 300; v++)
    if ([...kinds(planBox({ ...base, [other]: 300, [key]: v }))].every(w => big.has(w))) return v;
  return LIMITS.boxes.min;
}

export function fitTab(tab, state, tools, { resize = false, clear = 3, tall = false, bed = null } = {}) {
  if (!tools.length) return { ok: false, why: 'none' };
  if (tools.length > MAX_TOOLS) return { ok: false, why: 'many' };
  if (tab === 'gridfinity') state = { ...state, part: 'bin', style: 'normal' };
  const now = roomOf(tab, state), lim = LIMITS[tab];
  const used = Math.min(Math.max(clear, now.least), Math.max(clear, CLEAR_MAX));
  const needs = tools.map(q => needOf(q, used)), top = Math.max(...tools.map(q => q.h));
  const placed = tools.map((q, i) => ({ name: q.name, h: q.h, ...needs[i] }));
  const small = (a, b) => a * b * 1e-6;                    // among equal sizes, the tighter layout
  // a size that can be printed in one piece is preferred to a smaller one that cannot
  const onBed = (a, b) => !bed || (a <= bed.w && b <= bed.d) || (b <= bed.w && a <= bed.d) ? 1 : 3;

  // settings that give a clear room of at least w × d (and `high`)
  let sizeFor, score;
  if (tab === 'trays') {
    const wall = (state.width - now.iw) / 2;
    const side = v => Math.max(lim.min, up(v + 2 * wall));
    score = (w, d) => side(w) > lim.side || side(d) > lim.side ? Infinity : side(w) * side(d) * onBed(side(w), side(d)) + small(w, d);
    sizeFor = (w, d, high) => ({ width: side(w), depth: side(d),
      ...(high > now.high ? { height: Math.min(lim.high, up(state.height + high - now.high)) } : {}) });
  } else if (tab === 'gridfinity') {
    const edge = footprint(1) - binInterior({ ...state, units_x: 1 }).iw + GF.FOOT_GAP;
    const units = v => Math.max(lim.min, up((v + edge) / GF.PITCH, 0.5));
    score = (w, d) => units(w) > lim.side || units(d) > lim.side ? Infinity : units(w) * units(d) * onBed(footprint(units(w)), footprint(units(d))) * 1000 + small(w, d);
    sizeFor = (w, d, high) => ({ units_x: units(w), units_y: units(d),
      ...(high > now.high ? { height_units: Math.min(lim.high, up(state.height_units + (high - now.high) / GF.HU, 0.5)) } : {}) });
  } else {
    // inside dimensions; an inner tub takes its walls and play off them
    const base = { ...state, dims_for: 'inside', gridfinity: false, div_layout: null, width: 100, depth: 100, height: 100 };
    const ref = roomOf(tab, base), T = ref.plan.W - 100, ox = 100 - ref.iw, oy = 100 - ref.id, oz = 100 - ref.high;
    const minW = hardwareMin(base, 'width'), minD = hardwareMin(base, 'depth');
    const sideW = v => Math.max(minW, up(v + ox)), sideD = v => Math.max(minD, up(v + oy));
    score = (w, d) => sideW(w) > lim.side || sideD(d) > lim.side ? Infinity : sideW(w) * sideD(d) * onBed(sideW(w) + T, sideD(d) + T) + small(w, d);
    const height = Math.max(up(now.plan.zCeil - now.plan.zFloor), up(top + oz));
    sizeFor = (w, d) => ({ dims_for: 'inside', width: sideW(w), depth: sideD(d), height });
  }
  const wantHigh = tab === 'boxes' || tall ? top : 0;
  const settle = found => {
    const set = sizeFor(found.w, found.d, wantHigh), next = { ...state, ...set };
    if (tab === 'boxes' && set.height > lim.high) return { ok: false, why: 'height', limit: lim.high };
    const room = roomOf(tab, next);
    return { set, next, room };
  };
  const finish = (set, room, pack) => {
    const extra = tab === 'gridfinity' ? { part: 'bin', style: 'normal' } : {};
    const proud = tab === 'boxes' ? [] : tools.filter(q => q.h > room.high + 0.05).map(q => q.name);
    return { ok: true, set: { ...extra, ...set }, layout: pack.layout, cells: pack.cells, placed, clear: used,
             proud, high: room.high, capped: !!tall && proud.length > 0,
             // box warnings that were not there before
             warnings: room.plan ? room.plan.warnings.filter(w => !kinds(now.plan).has(w.replace(/[\d.]+/g, '#'))) : [] };
  };

  if (!resize) {
    const low = tab === 'boxes' && top > now.high + 1e-6;
    const pack = low ? null : packInto(needs, now.iw, now.id, now.t);
    if (pack) return finish({}, now, pack);
    const free = packFree(needs, now.t, score);
    if (free && !low && free.w <= now.iw + 1e-6 && free.d <= now.id + 1e-6) return finish({}, now, expand(free, now.iw, now.id, now.t));
    if (!free) return { ok: false, why: 'limit' };
    const s = settle(free);
    if (s.ok === false) return s;
    return { ok: false, why: 'nofit', size: shown(tab, state, s.next) };
  }
  const free = packFree(needs, now.t, score);
  if (!free) return { ok: false, why: 'limit' };
  const s = settle(free);
  if (s.ok === false) return s;
  // a bigger tray can have rounder corners than the one we started from
  if (s.room.least > used + 1e-6) return fitTab(tab, state, tools, { resize, clear: s.room.least, tall, bed });
  return finish(s.set, s.room, expand(free, s.room.iw, s.room.id, now.t));
}

// The size named in a message, in the dimensions the tab is showing.
function shown(tab, state, next) {
  if (tab === 'trays') return { w: next.width, d: next.depth };
  if (tab === 'gridfinity') return { w: next.units_x, d: next.units_y };
  if (state.dims_for === 'inside') return { w: next.width, d: next.depth, h: next.height, dims: 'inside' };
  const p = planBox(next);
  return { w: up(p.W), d: up(p.D), h: up(p.H - (p.zFloor - p.floor)), dims: 'outside' };
}

// Names of the placed tools that have lost their compartment.
export function misfits(tab, state, layout, placed) {
  if (!placed || !placed.length) return [];
  const room = roomOf(tab, state);
  const cells = planLayout(layout || {}, room.iw, room.id, room.t).cells;
  const out = new Set(unplaced(placed, cells));
  if (tab === 'boxes') placed.forEach((q, i) => { if (q.h > room.high + 0.05) out.add(i); });
  return [...out].sort((a, b) => a - b).map(i => placed[i].name);
}
