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
ear_t = 4;           // ear plate thickness
ear_gap = 0.5;       // side gap between lever and ears
latch_snap = 0.35;   // mouth interference per side (+ = harder snap)
latch_preload = 0.2; // hook seat sits this much low: pulls the lid down (+ = tighter)
guard_t = 4;         // draw: guard flange thickness
lock_d = 5;          // draw: cable-lock hole through both guard flanges (0 = none; fits a cable up to ~4 mm)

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

$fn = 48;
eps = 0.01;

// ---------- derived ----------
out_l = inner_l + 2*wall;
out_w = inner_w + 2*wall;
base_h = floor_t + inner_h_base;
lid_h  = floor_t + inner_h_lid;
in_r   = max(0.5, corner_r - wall);
hinge_y = out_w/2 + rim_d + hinge_d/2 + 0.5;
hinge_z = base_h;
hinge_len = out_l * hinge_len_ratio;
seg_len = (hinge_len - (hinge_segments-1)*hinge_gap) / hinge_segments;
lw = latch_w > 0 ? latch_w : min(22, max(12, out_l*0.07));    // snap lever width
// --- draw latch (all in assembled coordinates; y < 0 is the front) ---
hw   = latch_w > 0 ? latch_w : min(16, max(8, out_l*0.05));    // hook width = slot between the lever cheeks
dl_W = hw + 2*(ear_gap + ear_t);                                // lever full width (cheeks are ear_t thick)
d_yc = -(out_w/2 + 0.8 + latch_t/2);                            // lever centre line (rim is notched here)
d_rb = lid_pin_d/2;                                             // lid bar radius
d_re = d_rb + 2.5;                                              // lid ear boss radius
d_yk = d_yc - (d_rb + 2.3);                                     // lid bar sits outward of the lever pivots
d_zk = base_h + (latch_pin_up > 0 ? latch_pin_up : d_re + 0.5); // lid bar height
d_ztop = base_h - 0.5;                                          // lever top
d_zp = base_h - (latch_drop > 0 ? latch_drop
       : min(40, base_h - latch_t/2 - 2, max(20, base_h*0.3))); // lever pivot
d_zL = d_zp + 0.33*(d_zk - d_zp);                               // hook pivot on the lever (over-centre ~0.33*bar offset)
d_rs = 3;                                                       // hook eye radius
d_lock_y = d_yc - latch_t/2 - 0.6 - lock_d/2;
d_lock_z = d_ztop - 3.6 - lock_d/2;                             // just under the finger lips
d_yg = lock_d > 0 ? min(d_lock_y - lock_d/2 - 2.5, d_yc - latch_t/2 - 5)
                  : d_yc - latch_t/2 - 5;                       // guard flange front edge
latch_span = latch_style == "draw" ? dl_W + 2*ear_gap + 2*guard_t
                                   : lw + 2*ear_gap + 2*ear_t;  // latch + its flanking ears/guards
boss_r = hinge_d/2;                                             // pivot boss / base ear radius
hook_r = lid_pin_d/2 + 2.5;                                     // lid ear radius / lever head half-height
latch_y = -(out_w/2 + rim_d + 0.5 + latch_t/2);                 // lever centre line (clears the rim)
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

// vertical ribs on short sides and front, skipping latch zones
module ribs(z0, h) {
    nx = max(1, floor(inner_w / rib_spacing));
    for (sx=[-1,1], i=[1:nx]) {
        y = -out_w/2 + i*out_w/(nx+1);
        translate([sx*(out_l/2 + rib_d/2 - eps), y, z0 + h/2]) cube([rib_d+2*eps, rib_w, h], center=true);
    }
    nf = max(1, floor(inner_l / rib_spacing));
    for (i=[1:nf]) {
        x = -out_l/2 + i*out_l/(nf+1);
        if (min([for (lx=latch_xs()) abs(x-lx)]) > latch_span/2 + rib_w + 2)
            translate([x, -(out_w/2 + rib_d/2 - eps), z0 + h/2]) cube([rib_w, rib_d+2*eps, h], center=true);
    }
}

// rim band on front and short sides (back is reserved for the hinge)
module rim(z0) {
    difference() {
        intersection() {
            translate([0,0,z0]) rbox(out_l + 2*rim_d, out_w + 2*rim_d, rim_h, corner_r + rim_d);
            translate([-out_l, -out_w, z0 - 1]) cube([2*out_l, out_w + (out_w/2 - corner_r), rim_h + 2]);
        }
        // draw latches lie close to the wall: notch the rim between the guard flanges
        if (latch_style == "draw") for (lx = latch_xs())
            translate([lx - dl_W/2 - ear_gap, -out_w/2 - rim_d - 1, z0 - 1]) cube([dl_W + 2*ear_gap, rim_d + 1.5, rim_h + 2]);
    }
}

module hinge_knuckles(is_base) {
    for (i=[0:hinge_segments-1]) if ((i % 2 == 0) == is_base) {
        x = -hinge_len/2 + seg_len/2 + i*(seg_len + hinge_gap);
        hull() {
            translate([x, hinge_y, hinge_z]) xcyl(hinge_d, seg_len);
            // web onto the wall: down for base, up for lid
            web = is_base ? min(2*hinge_d, base_h) : min(2*hinge_d, lid_h);
            translate([x - seg_len/2, out_w/2 - eps, is_base ? hinge_z - web : hinge_z])
                cube([seg_len, eps, web]);
        }
    }
}

// a pair of ear plates either side of a lever at lx: round boss at z, fused to the wall from zlo to zhi
module ear_pair(lx, z, r, zlo, zhi) {
    for (s=[-1,1]) {
        x = lx + s*(lw/2 + ear_gap + ear_t/2);
        hull() {
            translate([x, latch_y, z]) xcyl(2*r, ear_t);
            translate([x - ear_t/2, -out_w/2, zlo]) cube([ear_t, 1, zhi - zlo]);
        }
    }
}

// lid: ears plus the solid pin the lever hook snaps over
module latch_lid_ears() for (lx = latch_xs()) {
    // 45° top so the ear needs no support when the lid prints upside down
    ear_pair(lx, latch_zl, hook_r, base_h, min(base_h + lid_h, latch_zl + hook_r + ear_reach));
    translate([lx, latch_y, latch_zl]) xcyl(lid_pin_d, lw + 2*ear_gap + ear_t);
}

// base: ears that carry the lever pivot (1.75 mm filament pin); 45° underside, no support
module latch_base_ears() for (lx = latch_xs())
    ear_pair(lx, latch_zp, boss_r, max(0, latch_zp - boss_r - ear_reach), latch_zp + boss_r);

module pin_holes_hinge() translate([0, hinge_y, hinge_z]) xcyl(pin_d, out_l + 20);
module pin_holes_latch() for (lx = latch_xs()) {
    if (latch_style == "draw") {
        translate([lx, d_yc, d_zp]) xcyl(pin_d, latch_span + 2);                      // lever pivot
        if (lock_d > 0) translate([lx, d_lock_y, d_lock_z]) xcyl(lock_d, latch_span + 2); // cable lock
    } else translate([lx, latch_y, latch_zp]) xcyl(pin_d, latch_span + 2);
}

// ---------- draw latch: base guard flanges, lid ears + bar, lever, hook ----------
// Guard flanges stand off the front wall either side of the lever, recessing it.
// 45° underside so the base prints without support.
module d_guards() for (lx = latch_xs(), s = [-1,1]) {
    x = lx + s*(dl_W/2 + ear_gap + guard_t/2);
    yw = -out_w/2;
    reach = yw - d_yg;
    zb = max(0, d_zp - latch_t/2 - 1.5 - (yw - d_yc));
    hull() {
        translate([x - guard_t/2, yw - eps, zb]) cube([guard_t, 1, base_h - zb]);
        translate([x - guard_t/2, d_yg, min(base_h - 1, zb + reach)]) cube([guard_t, eps, base_h - min(base_h - 1, zb + reach)]);
    }
}

// Lid: two ears carrying the bar the hook pulls down on. 45° top (lid prints upside down).
module d_lid_ears() for (lx = latch_xs()) {
    yw = -out_w/2;
    zhi = min(base_h + lid_h, d_zk + (yw - d_yk) + d_re*1.42);
    for (s=[-1,1]) {
        x = lx + s*(hw/2 + ear_gap + ear_t/2);
        hull() {
            translate([x, d_yk, d_zk]) xcyl(2*d_re, ear_t);
            translate([x - ear_t/2, yw - eps, base_h]) cube([ear_t, 1, zhi - base_h]);
        }
    }
    translate([lx, d_yk, d_zk]) xcyl(lid_pin_d, hw + 2*ear_gap + ear_t);
}

// Lever: pivots on a filament pin in the guard flanges; two cheeks hold the hook pin;
// finger lips on the cheek tops. Closed, the hook pin sits on the wall side of the
// pivot-to-bar line (over centre), so lid pressure holds the lever shut.
module d_lever(lx) translate([lx, 0, 0]) difference() {
    yo = d_yc - latch_t/2;
    union() {
        hull() {
            translate([0, d_yc, d_zp]) xcyl(latch_t, dl_W);
            translate([-dl_W/2, yo, d_zp]) cube([dl_W, latch_t, d_ztop - d_zp]);
        }
        for (s=[-1,1]) translate([s*(hw/2 + ear_gap + ear_t/2) - ear_t/2, yo - 3.5, d_ztop - 3]) cube([ear_t, 3.5 + eps, 3]);
    }
    translate([-(hw/2 + ear_gap), yo - 5, d_zL - d_rs - 0.6]) cube([hw + 2*ear_gap, latch_t + 6, base_h]);   // hook slot
    translate([0, d_yc, d_zp]) xcyl(pin_d, dl_W + 2);
    translate([0, d_yc, d_zL]) xcyl(pin_d, dl_W + 2);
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
        translate([0, d_yc, d_zL]) xcyl(pin_d, hw + 2);                               // hook pin
    }
}

// ---------- parts (assembled coordinates) ----------
module base() {
    difference() {
        union() {
            rbox(out_l, out_w, base_h, corner_r);
            ribs(0, base_h - rim_h);
            rim(base_h - rim_h);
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
    }
}

// one lever, assembled (closed) at latch position lx.
// Pivots on a filament pin in the base ears; its head has a round seat with a
// narrowed mouth facing the wall that snaps over the lid pin when swung closed.
module latch_at(lx) {
    seat_z = latch_zl - latch_preload;
    mouth = lid_pin_d - 2*latch_snap;
    yi = latch_y + latch_t/2;              // inner face (toward the wall)
    yo = latch_y - latch_t/2;              // outer face
    translate([lx, 0, 0]) difference() {
        union() {
            // arm: pivot boss up to the head
            hull() {
                translate([0, latch_y, latch_zp]) xcyl(2*boss_r, lw);
                translate([-lw/2, yo, latch_zp]) cube([lw, latch_t, seat_z - latch_zp]);
            }
            // head: thicker outward so the bridge behind the seat carries the load
            translate([-lw/2, yo - 2, seat_z - hook_r]) cube([lw, latch_t + 2, 2*hook_r + 1]);
            // thumb tab: up and outward, to pull the latch open
            hull() {
                translate([-lw/2, yo - 2, seat_z + hook_r]) cube([lw, latch_t + 2, 1]);
                translate([-lw/2, yo - 6, seat_z + hook_r + 5]) cube([lw, 3, 2]);
            }
        }
        translate([0, latch_y, latch_zp]) xcyl(pin_d, lw + 2);                 // pivot pin
        translate([0, latch_y, seat_z]) xcyl(lid_pin_d + 0.3, lw + 2);          // seat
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
module base_print() base();
module lid_print() translate([0,0,base_h + lid_h]) rotate([180,0,0]) lid();
module latch_print() {
    if (latch_style == "draw") {
        // lever: flat inner face on the bed; hook: on its side (profile on the bed)
        hook_x = dl_W/2 + 6 - (d_zL - d_rs);
        for (i=[0:latch_count-1]) translate([0, i*(d_ztop - d_zp + 14), 0]) {
            translate([0, -d_zp, d_yc + latch_t/2]) rotate([-90,0,0]) d_lever(0);
            translate([hook_x, -d_yc, hw/2]) rotate([0,90,0]) d_hook(0);
        }
    } else
    // printed on its side so the profile has no overhangs
    for (i=[0:latch_count-1])
        translate([0, i*(latch_t + 16), 0])
        rotate([0,-90,0]) translate([lw/2, -latch_y, -latch_zp]) latch_at(0);
}
module latch_assembled(lx) {
    if (latch_style == "draw") { color("Orange") d_lever(lx); color("Gold") d_hook(lx); }
    else color("Orange") latch_at(lx);
}
module insert_print() translate([0,0,-floor_t]) insert();

if (part == "assembly") {
    color("DimGray") base();
    color("SlateGray") lid();
    for (lx = latch_xs()) latch_assembled(lx);
    if (insert_h > 0) color("Gold") insert();
    for (i = [0:1:len(trays)-1]) color("SteelBlue") tray(i);
}
else if (part == "tray")   translate([0,0,-floor_t - trays[tray_index][0]]) tray(tray_index);
else if (part == "base")   base_print();
else if (part == "lid")    lid_print();
else if (part == "latch")  latch_print();
else if (part == "insert") insert_print();
else if (part == "plate") {
    base_print();
    translate([0, out_w + 25, 0]) lid_print();
    translate([out_l/2 + 25, 0, 0]) latch_print();
}
