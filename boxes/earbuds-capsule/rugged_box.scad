// Parametric rugged hinged box — base, lid, over-centre draw latches (or snap levers), optional pocketed insert.
// Original design for the rugged-box-from-photo skill. OpenSCAD 2021.01+.
// All dimensions in mm. Interior dims are the usable cavity (what the items need).
// Customizer-friendly: open in OpenSCAD and tweak, or drive with -D from make_box.py.

/* [What to render] */
part = "assembly"; // [assembly, base, lid, latch, insert, plate]

/* [Interior (usable cavity)] */
inner_l = 120;       // X
inner_w = 80;        // Y
inner_h_base = 40;   // depth of base cavity
inner_h_lid  = 12;   // depth of lid cavity

/* [Shell] */
wall = 2.4;          // side wall (multiple of nozzle width: 0.4 x 6)
floor_t = 2.0;       // base floor and lid top thickness
corner_r = 6;        // outer corner radius
clearance = 0.3;     // fit gap between moving parts

/* [Seal tongue (lid drops into base)] */
tongue_h = 4;
tongue_t = 1.6;

/* [Ribs and rim] */
rib_spacing = 30;    // vertical ribs on short sides and front, approx spacing
rib_w = 2.4;
rib_d = 1.6;         // how far ribs stand out
rim_h = 3;           // reinforcing rim at the parting line
rim_d = 1.6;

/* [Hinge] */
hinge_d = 8;         // knuckle diameter
pin_d = 1.95;        // 1.75 mm filament as pin (+0.2)
hinge_len_ratio = 0.7;
hinge_segments = 5;  // odd: base gets the outer ones
hinge_gap = 0.4;

/* [Metal screws as pins (hinge + latch pivots)] */
// none = 1.75 mm filament pins; Mx = socket-head (Allen, DIN 912) screw + hex nut trapped in a recess
screw = "none";      // [none, M3, M4, M5, M6]
screw_max_len = 60;  // longest hinge screw; longer hinges are split into two hinge groups

/* [Latches] */
// draw: over-centre lever in raised guard flanges + separate hook over a lid bar, cable-lockable
// snap: one-piece lever whose head snaps over the lid pin
latch_style = "snap"; // [snap, draw]
latch_count = 2;
latch_w = 0;         // draw: hook width (8..16 auto); snap: lever width (12..22 auto); 0 = auto
latch_t = 8;         // lever thickness (Y)
latch_drop = 0;      // pivot distance below the parting line; 0 = auto (18..40)
latch_pin_up = 0;    // lid pin height above the parting line; 0 = auto (mid lid)
lid_pin_d = 4;       // printed pin between the lid ears
ear_t = 6;           // ear plate thickness
ear_boss_add = 1.5;  // base latch ears: extra boss radius around the pivot (stronger ears)
ear_gap = 0.5;       // side gap between lever and ears
latch_snap = 0.35;   // mouth interference per side (+ = harder snap)
latch_preload = 0.2; // hook seat sits this much low: pulls the lid down (+ = tighter)
guard_t = 4;         // draw: guard flange thickness
lock_d = 5;          // draw: cable-lock hole through both guard flanges (0 = none; fits a cable up to ~4 mm)
// screws: a smooth metal tube slid over the lid-bar screw, so the latch snaps onto a polished
// surface instead of the thread (or use a shoulder screw of the same diameter)
lid_sleeve = true;
lid_sleeve_od = 0;   // 0 = auto: M3 4, M4 5, M5 6, M6 8 (common brass/aluminium tube OD, ID = screw size)

/* [Insert with pockets] */
insert_h = 0;        // 0 = no insert
// pockets: [x_center, y_center, l, w, depth, corner_r] in cavity coords (origin = cavity centre)
pockets = [];

/* [Layers: removable trays above a bottom layer] */
post_size = 0;       // corner posts in the base that carry the first tray (0 = none)
post_h = 0;          // post height above the floor
trays = [];          // [[z_bottom_above_floor, height], ...] bottom to top
tray_t = 1.6;        // tray wall
tray_floor = 2;      // tray floor
tray_index = 0;      // which tray part="tray" renders

/* [Printing] */
bed_chamfer = 0.6;   // 45° chamfer on the bed-side outer edge of base, lid, insert, trays (0 = off)
edge_r = 0.8;        // rounding of the edges of knuckles, latch ears, ribs and rim (0 = sharp)

$fn = 48;
eps = 0.01;

// ---------- derived ----------
// screw table: [clearance hole, nut across flats, nut height, head dia, head height]
function screw_spec(m) = m == "M3" ? [3.4, 5.5, 2.4, 5.5, 3]
                       : m == "M4" ? [4.5, 7.0, 3.2, 7.0, 4]
                       : m == "M5" ? [5.5, 8.0, 4.0, 8.5, 5]
                       : m == "M6" ? [6.6, 10.0, 5.0, 10.0, 6] : undef;
use_screw = screw != "none";
SS = use_screw ? screw_spec(screw) : [pin_d, 0, 0, 0, 0];
nut_d  = use_screw ? (SS[1] + 0.3) / cos(30) : 0;     // nut recess, across corners
nut_dp = use_screw ? SS[2] + 0.4 : 0;                   // nut recess depth
pin_h  = SS[0];                                         // pin / screw hole
// lid latch bar: with screws the latch snaps over the sleeve (or the bare shank), not a printed bar
screw_nom = use_screw ? (screw == "M3" ? 3 : screw == "M4" ? 4 : screw == "M5" ? 5 : 6) : 0;
sleeve = use_screw && lid_sleeve;
sleeve_od = !sleeve ? 0 : lid_sleeve_od > 0 ? lid_sleeve_od
          : (screw == "M3" ? 4 : screw == "M4" ? 5 : screw == "M5" ? 6 : 8);
lpd = sleeve ? sleeve_od : use_screw ? screw_nom : lid_pin_d;
lid_ear_rmin = use_screw ? nut_d/2 + 1.2 : 0;           // lid ear boss must surround the nut
hd = use_screw ? max(hinge_d, nut_d + 3.2) : hinge_d;   // knuckle / pivot boss diameter
et = use_screw ? max(ear_t, nut_dp + 2.5) : ear_t;      // ear plate thickness
gt = use_screw ? max(guard_t, nut_dp + 1.6) : guard_t;  // draw guard flange thickness
STD = [6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80];
function std_floor(x) = max([for (l = STD) if (l <= x) l, 6]);
function std_ceil(x)  = min([for (l = STD) if (l >= x) l, 80]);
lt = use_screw ? max(latch_t, pin_h + 4.4) : latch_t;   // lever thickness: >= 2.2 mm wall around the screw
out_l = inner_l + 2*wall;
out_w = inner_w + 2*wall;
base_h = floor_t + inner_h_base;
lid_h  = floor_t + inner_h_lid;
in_r   = max(0.5, corner_r - wall);
hinge_y = out_w/2 + rim_d + hd/2 + 0.5;
hinge_z = base_h;
hinge_len = out_l * hinge_len_ratio;
hinge_groups = use_screw && hinge_len > screw_max_len ? 2 : 1;
// with screws each group is exactly one standard screw length (head on one end, nut in the other)
hinge_span = use_screw ? std_floor(min(screw_max_len, hinge_groups == 2 ? hinge_len*0.45 : hinge_len)) : hinge_len;
hinge_gx = hinge_groups == 2 ? [-(hinge_len - hinge_span)/2, (hinge_len - hinge_span)/2] : [0];
hinge_segs = hinge_groups == 2 ? 3 : hinge_segments;
seg_len = (hinge_span - (hinge_segs-1)*hinge_gap) / hinge_segs;
lw0 = latch_w > 0 ? latch_w : min(22, max(12, out_l*0.07));
lw = use_screw ? std_ceil(lw0 + 2*ear_gap + 2*et) - 2*ear_gap - 2*et : lw0;   // snap lever width
// --- draw latch (all in assembled coordinates; y < 0 is the front) ---
hw   = latch_w > 0 ? latch_w : min(16, max(8, out_l*0.05));    // hook width = slot between the lever cheeks
dl_W = hw + 2*(ear_gap + et);                                // lever full width (cheeks are et thick)
d_yc = -(out_w/2 + 0.8 + lt/2);                            // lever centre line (rim is notched here)
d_rb = lpd/2;                                                   // lid bar radius
d_re = max(d_rb + 2.5, lid_ear_rmin);                                            // lid ear boss radius
d_yk = d_yc - (d_rb + 2.3);                                     // lid bar sits outward of the lever pivots
d_zk = base_h + (latch_pin_up > 0 ? latch_pin_up : d_re + 0.5); // lid bar height
d_ztop = base_h - 0.5;                                          // lever top
d_zp = base_h - (latch_drop > 0 ? latch_drop
       : min(40, base_h - lt/2 - 2, max(20, base_h*0.3))); // lever pivot
d_zL = d_zp + 0.33*(d_zk - d_zp);                               // hook pivot on the lever (over-centre ~0.33*bar offset)
d_rs = max(3, pin_h/2 + 2);// hook eye radius
d_lock_y = d_yc - lt/2 - 0.6 - lock_d/2;
d_lock_z = d_ztop - 3.6 - lock_d/2;                             // just under the finger lips
d_yg = lock_d > 0 ? min(d_lock_y - lock_d/2 - 2.5, d_yc - lt/2 - 5)
                  : d_yc - lt/2 - 5;                       // guard flange front edge
latch_span = latch_style == "draw" ? dl_W + 2*ear_gap + 2*gt
                                   : lw + 2*ear_gap + 2*et;  // latch + its flanking ears/guards
boss_r = hd/2;                                             // lever pivot boss radius
ear_r  = boss_r + ear_boss_add;                            // base latch ear boss radius
hook_r = max(lpd/2 + 2.5, lid_ear_rmin);                                    // lid ear radius / lever head half-height
latch_y = -(out_w/2 + rim_d + 0.5 + max(lt/2, boss_r));                 // lever centre line (clears the rim)
latch_zl = base_h + (latch_pin_up > 0 ? latch_pin_up
           : max(hook_r + 0.3, min(hook_r + 4, lid_h - hook_r - 0.3)));    // lid pin centre
latch_zp = base_h - (latch_drop > 0 ? latch_drop
           : min(40, base_h - boss_r - 2, max(18, base_h*0.3)));           // pivot centre
ear_reach = abs(latch_y) - out_w/2;                             // how far ears stand off the wall

function latch_xs() = latch_count == 1 ? [0]
    : [for (i=[0:latch_count-1]) -out_l*0.3 + i*(out_l*0.6/(latch_count-1))];

// ---------- primitives ----------
module rbox(l, w, h, r) {
    rr = min(r, l/2 - eps, w/2 - eps);
    hull() for (sx=[-1,1], sy=[-1,1])
        translate([sx*(l/2-rr), sy*(w/2-rr), 0]) cylinder(r=rr, h=h);
}
module xcyl(d, len) rotate([0,90,0]) cylinder(d=d, h=len, center=true);
// x-axis cylinder with its two end edges rounded by c
module rxcyl(d, len, c=edge_r) {
    cc = min(c, d/2 - 0.3, len/2 - eps);
    if (cc <= 0.05) xcyl(d, len);
    else hull() for (s=[-1,1]) translate([s*(len/2 - cc), 0, 0]) rotate([0,90,0])
        rotate_extrude() translate([d/2 - cc, 0]) circle(r=cc, $fn=12);
}
// x-axis rod of length len with fully rounded ends (radius c): a rounded hull anchor
module xrod(len, c=edge_r) {
    cc = min(c, len/2 - eps);
    if (cc <= 0.05) cube([len, 2*eps, 2*eps], center=true);
    else hull() for (s=[-1,1]) translate([s*(len/2 - cc), 0, 0]) sphere(r=cc, $fn=12);
}

// Support-free lug along x (knuckle or ear): a round boss of radius r at (yc, zc), fused to the
// wall face at y = yw. Toward the bed (zbed, below for the base, above for the upside-down lid)
// the underside runs at 45° from the boss to the wall, or to the bed if the wall is too short.
// Away from the bed it is fused to the wall up to zfar. All exposed edges rounded by edge_r.
module lug(x, yc, zc, r, len, yw, zbed, zfar) {
    sy = sign(yc - yw);                 // +1: lug stands off a +y wall (hinge), -1: front wall
    dz = sign(zbed - zc);               // direction toward the bed
    a = abs(yc - yw);
    need = a + r*sqrt(2);               // wall depth for a 45° tangent line
    D = abs(zbed - zc);
    c = min(edge_r, len/2 - eps);
    zw = zc + dz*min(D, need);          // where the 45° line meets the wall
    translate([x, 0, 0]) difference() { hull() {
        translate([0, yc, zc]) rxcyl(2*r, len);
        translate([-len/2, sy > 0 ? yw - 1 : yw, min(zw, zfar)])
            cube([len, 1, abs(zfar - zw)]);                                       // inside the wall
        translate([0, yw + sy*c, zw - dz*c]) xrod(len);
        translate([0, yw + sy*c, zfar + dz*c]) xrod(len);
        if (D < need) {                                                            // foot on the bed
            f = need - D;
            translate([0, yw + sy*max(c, f - c), zbed - dz*c]) xrod(len);           // rounded outer edge
            translate([-len/2 + c, sy > 0 ? yw : yw - max(c, f - c), zbed - (dz > 0 ? eps : 0)])
                cube([len - 2*c, max(c, f - c), eps]);                              // bed face, 45° chamfer c
        }
        }
        // nothing inside the wall beyond zfar (keeps knuckles out of the other half's wall)
        translate([-len/2 - 1, sy > 0 ? yw - 30 : yw, dz < 0 ? zfar : zfar - 100]) cube([len + 2, 30, 100]);
    }
}

// one rib on a wall: rounded outer edges, 45° ends so it never overhangs whichever way it prints
module rib(p, n, z0, h) {   // p = [x, y] on the wall face, n = outward normal [nx, ny]
    c = min(edge_r, rib_w/2 - eps, rib_d/2);
    t = [-n[1], n[0]];       // along the wall
    // hull of 8 spheres: 4 centred on the wall face (half buried), 4 at the outer edge, 45° apart in z
    hull() for (s=[-1,1], top=[0,1]) {
        translate([p[0] + t[0]*s*(rib_w/2 - c), p[1] + t[1]*s*(rib_w/2 - c), top ? z0 + h - c : z0 + c])
            sphere(r=c, $fn=12);                                                    // root, on the wall
        translate([p[0] + n[0]*(rib_d - c) + t[0]*s*(rib_w/2 - c),
                   p[1] + n[1]*(rib_d - c) + t[1]*s*(rib_w/2 - c), top ? z0 + h - rib_d : z0 + rib_d])
            sphere(r=c, $fn=12);                                                    // outer edge
    }
}
// vertical ribs on short sides and front, skipping latch zones (and the screw heads beside them)
rib_skip = latch_span/2 + rib_w/2 + (use_screw ? SS[4] + 3 : 2);
module ribs(z0, h) {
    nx = max(1, floor(inner_w / rib_spacing));
    for (sx=[-1,1], i=[1:nx])
        rib([sx*out_l/2, -out_w/2 + i*out_w/(nx+1)], [sx, 0], z0, h);
    nf = max(1, floor(inner_l / rib_spacing));
    for (i=[1:nf]) {
        x = -out_l/2 + i*out_l/(nf+1);
        if (min([for (lx=latch_xs()) abs(x-lx)]) > rib_skip) rib([x, -out_w/2], [0, -1], z0, h);
    }
}

// rim band on front and short sides (back is reserved for the hinge).
// mate = the face at the parting line (flat, edge rounded); the far face tapers 45° into the wall.
module rim(z0, up=true) {
    c = min(edge_r, rim_d/2, rim_h/2);
    zm = up ? z0 : z0 + rim_h;          // mating face
    dz = up ? 1 : -1;                   // from the mating face into the band
    difference() {
        intersection() {
            hull() {
                for (k=[0:3]) {          // quarter-round on the mating edge
                    q = 90*k/3;
                    translate([0,0,zm + dz*c*(1 - cos(q)) - (dz < 0 ? eps : 0)])
                        rbox(out_l + 2*rim_d - 2*c*(1 - sin(q)), out_w + 2*rim_d - 2*c*(1 - sin(q)), eps, corner_r + rim_d);
                }
                translate([0,0,zm + dz*rim_h - (dz < 0 ? eps : 0)]) rbox(out_l + 2*rim_d, out_w + 2*rim_d, eps, corner_r + rim_d);
                translate([0,0,zm + dz*(rim_h + rim_d) - (dz < 0 ? eps : 0)]) rbox(out_l, out_w, eps, corner_r);
            }
            translate([-out_l, -out_w, min(zm, zm + dz*(rim_h + rim_d)) - 1])
                cube([2*out_l, out_w + (out_w/2 - corner_r), rim_h + rim_d + 2]);
        }
        // draw latches lie close to the wall: notch the rim between the guard flanges
        if (latch_style == "draw") for (lx = latch_xs())
            translate([lx - dl_W/2 - ear_gap, -out_w/2 - rim_d - 1, min(zm, zm + dz*(rim_h + rim_d)) - 1])
                cube([dl_W + 2*ear_gap, rim_d + 1.5, rim_h + rim_d + 2]);
    }
}

// knuckles: base ones print upright (bed below), lid ones upside down (bed above)
module hinge_knuckles(is_base) {
    for (gx = hinge_gx, i=[0:hinge_segs-1]) if ((i % 2 == 0) == is_base) {
        x = gx - hinge_span/2 + seg_len/2 + i*(seg_len + hinge_gap);
        lug(x, hinge_y, hinge_z, hd/2, seg_len, out_w/2,
            is_base ? 0 : base_h + lid_h, base_h);
    }
}

// screws go in from outside: head on the end farther from the box centre, nut toward the centre
function nut_side(x) = x > eps ? -1 : 1;

// lid: ears plus (pins only) the solid bar the lever head snaps over
module latch_lid_ears() for (lx = latch_xs()) {
    for (s=[-1,1]) lug(lx + s*(lw/2 + ear_gap + et/2), latch_y, latch_zl, hook_r, et, -out_w/2,
                       base_h + lid_h, base_h);
    if (!use_screw) translate([lx, latch_y, latch_zl]) xcyl(lid_pin_d, lw + 2*ear_gap + et);
}
// with screws: through-hole in both lid ears + nut recess on the inner ear (the screw is the bar)
module lid_bar_holes() if (use_screw) for (lx = latch_xs()) {
    ns = nut_side(lx);
    if (latch_style == "draw") {
        translate([lx, d_yk, d_zk]) xcyl(pin_h, dl_W + 2);
        nut_trap(lx + ns*dl_W/2, d_yk, d_zk, ns);
    } else {
        translate([lx, latch_y, latch_zl]) xcyl(pin_h, latch_span + 2);
        nut_trap(lx + ns*latch_span/2, latch_y, latch_zl, ns);
    }
}

// sleeve tube length: fits between the inner faces of the lid ears (trapped by the screw-clearance holes)
sleeve_len = sleeve ? (latch_style == "draw" ? hw : lw) + 2*ear_gap - 0.4 : 0;
module lid_sleeves() if (sleeve) for (lx = latch_xs())
    translate(latch_style == "draw" ? [lx, d_yk, d_zk] : [lx, latch_y, latch_zl])
        difference() { xcyl(sleeve_od, sleeve_len); xcyl(screw_nom, sleeve_len + 2); }

// base: ears that carry the lever pivot (1.75 mm filament pin); 45° underside, no support
module latch_base_ears() for (lx = latch_xs(), s = [-1,1])
    lug(lx + s*(lw/2 + ear_gap + et/2), latch_y, latch_zp, ear_r, et, -out_w/2, 0, latch_zp + ear_r);

// hex nut recess in the end face at x_end (side +1: the +x face, -1: the -x face); vertex up, no support
module nut_trap(x_end, y, z, side=1) if (use_screw)
    translate([x_end, y, z]) rotate([0, side > 0 ? 90 : -90, 0]) translate([0, 0, -nut_dp + eps])
        cylinder(d=nut_d, h=nut_dp + 1, $fn=6);

module pin_holes_hinge() for (gx = hinge_gx) {
    translate([gx, hinge_y, hinge_z]) xcyl(pin_h, use_screw ? hinge_span + 2 : out_l + 20);
    nut_trap(gx + nut_side(gx)*hinge_span/2, hinge_y, hinge_z, nut_side(gx));
}
module pin_holes_latch() for (lx = latch_xs()) {
    ns = nut_side(lx);
    if (latch_style == "draw") {
        translate([lx, d_yc, d_zp]) xcyl(pin_h, latch_span + 2);                      // lever pivot
        nut_trap(lx + ns*latch_span/2, d_yc, d_zp, ns);
        if (lock_d > 0) translate([lx, d_lock_y, d_lock_z]) xcyl(lock_d, latch_span + 2); // cable lock
    } else {
        translate([lx, latch_y, latch_zp]) xcyl(pin_h, latch_span + 2);
        nut_trap(lx + ns*latch_span/2, latch_y, latch_zp, ns);
    }
}

// ---------- draw latch: base guard flanges, lid ears + bar, lever, hook ----------
// Guard flanges stand off the front wall either side of the lever, recessing it.
// 45° underside so the base prints without support.
module d_guards() for (lx = latch_xs(), s = [-1,1]) {
    x = lx + s*(dl_W/2 + ear_gap + gt/2);
    yw = -out_w/2;
    reach = yw - d_yg;
    zb = max(0, d_zp - lt/2 - 1.5 - (yw - d_yc));
    hull() {
        translate([x - gt/2, yw - eps, zb]) cube([gt, 1, base_h - zb]);
        translate([x - gt/2, d_yg, min(base_h - 1, zb + reach)]) cube([gt, eps, base_h - min(base_h - 1, zb + reach)]);
    }
}

// Lid: two ears carrying the bar the hook pulls down on. 45° top (lid prints upside down).
module d_lid_ears() for (lx = latch_xs()) {
    yw = -out_w/2;
    zhi = min(base_h + lid_h, d_zk + (yw - d_yk) + d_re*1.42);
    for (s=[-1,1]) {
        x = lx + s*(hw/2 + ear_gap + et/2);
        hull() {
            translate([x, d_yk, d_zk]) xcyl(2*d_re, et);
            translate([x - et/2, yw - eps, base_h]) cube([et, 1, zhi - base_h]);
        }
    }
    if (!use_screw) translate([lx, d_yk, d_zk]) xcyl(lid_pin_d, hw + 2*ear_gap + et);
}

// Lever: pivots on a filament pin in the guard flanges; two cheeks hold the hook pin;
// finger lips on the cheek tops. Closed, the hook pin sits on the wall side of the
// pivot-to-bar line (over centre), so lid pressure holds the lever shut.
module d_lever(lx) translate([lx, 0, 0]) difference() {
    yo = d_yc - lt/2;
    union() {
        hull() {
            translate([0, d_yc, d_zp]) xcyl(lt, dl_W);
            translate([-dl_W/2, yo, d_zp]) cube([dl_W, lt, d_ztop - d_zp]);
        }
        for (s=[-1,1]) translate([s*(hw/2 + ear_gap + et/2) - et/2, yo - 3.5, d_ztop - 3]) cube([et, 3.5 + eps, 3]);
    }
    translate([-(hw/2 + ear_gap), yo - 5, d_zL - d_rs - 0.6]) cube([hw + 2*ear_gap, lt + 6, base_h]);   // hook slot
    translate([0, d_yc, d_zp]) xcyl(pin_h, dl_W + 2);
    translate([0, d_yc, d_zL]) xcyl(pin_h, dl_W + 2);
}

// Hook: eye on the lever pin, stem up the wall side of the lid bar, head curls over the bar
// with the mouth open outward-and-down. Seat sits latch_preload low = clamp squeeze.
module d_hook(lx) {
    rs = d_rb + 0.2;
    R  = rs + 2.5;
    ky = d_yk;
    kz = d_zk - latch_preload - 0.2;
    translate([lx, 0, 0]) difference() {
        union() {
            translate([0, ky, kz]) xcyl(2*R, hw);
            hull() {
                translate([0, d_yc, d_zL]) xcyl(2*d_rs, hw);
                translate([-hw/2, ky + rs, kz - 1]) cube([hw, R - rs, 1]);
            }
        }
        translate([0, ky, kz]) xcyl(2*rs, hw + 2);                                    // seat
        translate([-hw/2 - 1, ky - R - 1, kz - 9]) cube([hw + 2, R + 1 + rs, 8]);      // mouth
        translate([0, d_yc, d_zL]) xcyl(pin_h, hw + 2);                               // hook pin
    }
}

// ---------- parts (assembled coordinates) ----------
module base() {
    difference() {
        union() {
            rbox(out_l, out_w, base_h, corner_r);
            ribs(0, base_h - rim_h);
            rim(base_h - rim_h, false);
            hinge_knuckles(true);
            if (latch_style == "draw") d_guards(); else latch_base_ears();
        }
        translate([0,0,floor_t]) rbox(inner_l, inner_w, base_h, in_r);
        pin_holes_hinge();
        pin_holes_latch();
    }
    if (post_size > 0 && post_h > 0) corner_posts();
}

// square posts filling the cavity corners; the first tray rests on them
module corner_posts() intersection() {
    translate([0,0,floor_t - eps]) rbox(inner_l + eps, inner_w + eps, post_h + eps, in_r);
    for (sx=[-1,1], sy=[-1,1])
        translate([sx*(inner_l/2 - post_size/2), sy*(inner_w/2 - post_size/2), floor_t + post_h/2])
            cube([post_size + 1, post_size + 1, post_h + 2*eps], center=true);
}

tray_inset = clearance + tongue_t + 0.3;   // clears the lid tongue and lid cavity
module tray(i) {
    tl = inner_l - 2*tray_inset; tw = inner_w - 2*tray_inset;
    tr = max(0.5, in_r - tray_inset);
    z = trays[i][0]; h = trays[i][1];
    translate([0,0,floor_t + z]) difference() {
        rbox(tl, tw, h, tr);
        translate([0,0,tray_floor]) rbox(tl - 2*tray_t, tw - 2*tray_t, h, max(0.5, tr - tray_t));
        // finger slots at both short ends to lift the tray out
        for (sx=[-1,1]) translate([sx*tl/2, 0, h]) cube([4*tray_t, min(40, tw/3), 2*min(20, h - tray_floor - 2)], center=true);
    }
}

module lid() {
    difference() {
        union() {
            translate([0,0,base_h]) rbox(out_l, out_w, lid_h, corner_r);
            ribs(base_h + rim_h, lid_h - rim_h);
            rim(base_h);
            hinge_knuckles(false);
            if (latch_style == "draw") d_lid_ears(); else latch_lid_ears();
            // tongue that drops into the base opening
            translate([0,0,base_h - tongue_h]) difference() {
                rbox(inner_l - 2*clearance, inner_w - 2*clearance, tongue_h + eps, in_r);
                translate([0,0,-1]) rbox(inner_l - 2*clearance - 2*tongue_t, inner_w - 2*clearance - 2*tongue_t, tongue_h + 2, max(0.5, in_r - tongue_t));
            }
        }
        translate([0,0,base_h - tongue_h - 1]) rbox(inner_l - 2*clearance - 2*tongue_t, inner_w - 2*clearance - 2*tongue_t, tongue_h + 1 + eps, max(0.5, in_r - tongue_t));
        // lid cavity matches the tongue's inner face so the tongue is fused to the lid
        translate([0,0,base_h - eps]) rbox(inner_l - 2*clearance - 2*tongue_t, inner_w - 2*clearance - 2*tongue_t, inner_h_lid + eps, max(0.5, in_r - tongue_t));
        pin_holes_hinge();
        lid_bar_holes();
    }
}

// one lever, assembled (closed) at latch position lx.
// Pivots on a filament pin in the base ears; its head has a round seat with a
// narrowed mouth facing the wall that snaps over the lid pin when swung closed.
module latch_at(lx) {
    seat_z = latch_zl - latch_preload;
    mouth = lpd - 2*latch_snap;
    yi = latch_y + lt/2;              // inner face (toward the wall)
    yo = latch_y - lt/2;              // outer face
    translate([lx, 0, 0]) difference() {
        union() {
            // arm: pivot boss up to the head
            hull() {
                translate([0, latch_y, latch_zp]) xcyl(2*boss_r, lw);
                translate([-lw/2, yo, latch_zp]) cube([lw, lt, seat_z - latch_zp]);
            }
            // head: thicker outward so the bridge behind the seat carries the load
            translate([-lw/2, yo - 2, seat_z - hook_r]) cube([lw, lt + 2, 2*hook_r + 1]);
            // thumb tab: up and outward, to pull the latch open
            hull() {
                translate([-lw/2, yo - 2, seat_z + hook_r]) cube([lw, lt + 2, 1]);
                translate([-lw/2, yo - 6, seat_z + hook_r + 5]) cube([lw, 3, 2]);
            }
        }
        translate([0, latch_y, latch_zp]) xcyl(pin_h, lw + 2);                 // pivot pin
        translate([0, latch_y, seat_z]) xcyl(lpd + 0.3, lw + 2);                // seat
        hull() {                                                                 // mouth, flared at the entry
            translate([-lw/2 - 1, latch_y, seat_z - mouth/2]) cube([lw + 2, yi - latch_y - 1.2, mouth]);
            translate([-lw/2 - 1, yi - eps, seat_z - mouth/2 - 0.8]) cube([lw + 2, 2*eps, mouth + 1.6]);
        }
    }
}

module insert() {
    il = inner_l - 2*clearance; iw = inner_w - 2*clearance;
    translate([0,0,floor_t]) difference() {
        rbox(il, iw, insert_h, in_r);
        for (p = pockets)
            translate([p[0], p[1], insert_h - p[4]]) rbox(p[2], p[3], p[4] + 1, p[5]);
        // finger notches at the two short ends
        for (sx=[-1,1]) translate([sx*il/2, 0, insert_h]) scale([1,1.6,1]) sphere(r=min(10, insert_h*0.8));
    }
}

// ---------- print layouts ----------
// bed-contact chamfer: trims the outer edge of the face that sits on the bed by bed_chamfer
// (45°) so the first layers' squish ("elephant foot") does not stick out.
// keep-region = frustum from the shrunk outline at z0 up to the full outline at z0+c, plus everything above.
module bed_keep(L, W, r, z0, c, up=true, lugs=false) {
    big = 10000;
    zc = up ? z0 + c : z0 - c;
    hull() {
        translate([0,0,z0 - (up ? 0 : eps)]) rbox(L - 2*c, W - 2*c, eps, max(0.5, r - c));
        translate([0,0,zc - (up ? 0 : eps)]) rbox(L, W, eps, r);
    }
    translate([-big, -big, up ? zc : zc - big]) cube([2*big, 2*big, big]);
    // lugs outside the front/back walls (knuckles, latch ears) keep their feet down to the bed
    // (no chamfer under them: the zone starts a little inside the wall so no edges coincide)
    if (lugs) {
        m = 0.5;
        for (lx = latch_xs()) translate([lx - latch_span/2 - m, -W/2 - big, -big/2])
            cube([latch_span + 2*m, big + c + 0.3, big]);
        for (gx = hinge_gx) translate([gx - hinge_span/2 - m, W/2 - c - 0.3, -big/2])
            cube([hinge_span + 2*m, big, big]);
    }
}
module bed_chamfered(L, W, r, z0, up=true, lugs=false)
    if (bed_chamfer > 0) intersection() { children(); bed_keep(L, W, r, z0, bed_chamfer, up, lugs); }
    else children();

module base_print() bed_chamfered(out_l, out_w, corner_r, 0, true, true) base();
module lid_print() translate([0,0,base_h + lid_h]) rotate([180,0,0])
    bed_chamfered(out_l, out_w, corner_r, base_h + lid_h, false, true) lid();
module latch_print() {
    if (latch_style == "draw") {
        // lever: flat inner face on the bed; hook: on its side (profile on the bed)
        hook_x = dl_W/2 + 6 - (d_zL - d_rs);
        for (i=[0:latch_count-1]) translate([0, i*(d_ztop - d_zp + 14), 0]) {
            translate([0, -d_zp, d_yc + lt/2]) rotate([-90,0,0]) d_lever(0);
            translate([hook_x, -d_yc, hw/2]) rotate([0,90,0]) d_hook(0);
        }
    } else
    // printed on its side so the profile has no overhangs
    for (i=[0:latch_count-1])
        translate([0, i*(lt + 16), 0])
        rotate([0,-90,0]) translate([lw/2, -latch_y, -latch_zp]) latch_at(0);
}
module latch_assembled(lx) {
    if (latch_style == "draw") { color("Orange") d_lever(lx); color("Gold") d_hook(lx); }
    else color("Orange") latch_at(lx);
}
module insert_print() translate([0,0,-floor_t])
    bed_chamfered(inner_l - 2*clearance, inner_w - 2*clearance, in_r, floor_t) insert();

// ---------- test coupon: one latch zone + one hinge group, to check fit before the full print ----------
cp_lx = latch_xs()[0];
cp_lx0 = cp_lx - latch_span/2 - 6;  cp_lx1 = cp_lx + latch_span/2 + 6;
cp_gx = hinge_gx[0];
cp_hx0 = cp_gx - hinge_span/2 - 3;  cp_hx1 = cp_gx + hinge_span/2 + 3;
cp_in = 15;                                    // how far the strip reaches inside the wall
cp_front_out = 45;  cp_back_out = rim_d + hd + 5;
cp_zf = max(0, (latch_style == "draw" ? d_zp - lt/2 - 1.5 - (-out_w/2 - d_yc) : latch_zp - ear_r*sqrt(2) - ear_reach) - 2);
cp_zb = max(0, min(base_h - min(2*hd, base_h), hinge_z - (hinge_y - out_w/2) - hd/2*sqrt(2)) - 2);
module cp_box(x0, x1, y0, y1, z0, z1) translate([x0, y0, z0]) cube([x1 - x0, y1 - y0, z1 - z0]);
// base pieces: wall strip + a 2 mm foot inside the wall so each stands flat on the bed
module coupon_base() {
    translate([-cp_lx, out_w/2 + cp_front_out, -cp_zf]) union() {
        intersection() { base(); cp_box(cp_lx0, cp_lx1, -out_w/2 - cp_front_out, -out_w/2 + cp_in, cp_zf, base_h + 1); }
        cp_box(cp_lx0, cp_lx1, -out_w/2 + 0.5, -out_w/2 + cp_in, cp_zf, cp_zf + 2);
    }
    translate([-cp_gx, -out_w/2 - cp_back_out - 5, -cp_zb]) union() {
        intersection() { base(); cp_box(cp_hx0, cp_hx1, out_w/2 - cp_in, out_w/2 + cp_back_out, cp_zb, base_h + 1); }
        cp_box(cp_hx0, cp_hx1, out_w/2 - cp_in, out_w/2 - 0.5, cp_zb, cp_zb + 2);
    }
}
// lid pieces: full lid height (the lid top is the foot), printed upside down like the lid
module coupon_lid() translate([0, 0, base_h + lid_h]) rotate([180,0,0]) {
    translate([-cp_lx, out_w/2 + cp_front_out, 0])
        intersection() { lid(); cp_box(cp_lx0, cp_lx1, -out_w/2 - cp_front_out, -out_w/2 + cp_in, 0, base_h + lid_h + 1); }
    translate([-cp_gx, -out_w/2 - cp_back_out - 5, 0])
        intersection() { lid(); cp_box(cp_hx0, cp_hx1, out_w/2 - cp_in, out_w/2 + cp_back_out, 0, base_h + lid_h + 1); }
}

if (use_screw) {
    echo("HARDWARE", str("hinge: ", hinge_groups, " x ", screw, "x", hinge_span, " socket-head screw + nut"));
    echo("HARDWARE", str("latch pivot: ", latch_count, " x ", screw, "x", std_ceil(latch_span), " socket-head screw + nut",
         latch_style == "draw" ? str("; hook pin: ", latch_count, " x ", screw, "x", std_ceil(dl_W + SS[2] + 1), " + nut on the outside") : ""));
    echo("HARDWARE", str("lid latch bar: ", latch_count, " x ", screw, "x",
         std_ceil(latch_style == "draw" ? dl_W : latch_span), " socket-head screw + nut",
         sleeve ? " (the latch snaps over the sleeve)" : " (the latch snaps over its shank)"));
    if (sleeve) echo("HARDWARE", str("lid bar sleeve: ", latch_count, " x brass/aluminium tube ", sleeve_od, "x", screw_nom,
         " mm (OD x ID), cut to ", sleeve_len, " mm, deburred; or a ", sleeve_od, " mm shoulder screw"));
    echo("HARDWARE", str("test coupon (coupon_base + coupon_lid + one latch): 1 x ", screw, "x", hinge_span,
         ", 1 x ", screw, "x", std_ceil(latch_span), ", 1 x ", screw, "x", std_ceil(latch_style == "draw" ? dl_W : latch_span),
         sleeve ? str(" + 1 sleeve ", sleeve_len, " mm") : "", ", 3 nuts"));
    echo("HARDWARE", str("nuts: ", hinge_groups + latch_count*(latch_style == "draw" ? 3 : 2), " x ", screw,
         " (nylock if they fit the recess; tighten only until snug so the joint still turns)"));
} else echo("HARDWARE", "pins: 1.75 mm filament (hinge + latch pivots)");

if (part == "assembly") {
    color("DimGray") base();
    color("SlateGray") lid();
    for (lx = latch_xs()) latch_assembled(lx);
    color("Goldenrod") lid_sleeves();
    if (insert_h > 0) color("Gold") insert();
    for (i = [0:1:len(trays)-1]) color("SteelBlue") tray(i);
}
else if (part == "tray")   translate([0,0,-floor_t - trays[tray_index][0]])
    bed_chamfered(inner_l - 2*tray_inset, inner_w - 2*tray_inset, max(0.5, in_r - tray_inset),
                  floor_t + trays[tray_index][0]) tray(tray_index);
else if (part == "base")   base_print();
else if (part == "lid")    lid_print();
else if (part == "latch")  latch_print();
else if (part == "insert") insert_print();
else if (part == "coupon_base") coupon_base();
else if (part == "coupon_lid")  coupon_lid();
else if (part == "sleeve") lid_sleeves();   // check/visualise only — buy the tube, don't print it
else if (part == "plate") {
    base_print();
    translate([0, out_w + 25, 0]) lid_print();
    translate([out_l/2 + 25, 0, 0]) latch_print();
}
