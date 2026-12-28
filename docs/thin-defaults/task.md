# Thin defaults — task
**TL;DR:** New models start with 0.8 mm walls and floors and 0.6 mm dividers, to save filament. Thicker values stay only where a part needs them for strength, and those are listed below. Every thickness can still be changed, and saved sessions keep theirs.

Parent: user request of 2026-12-28 (translated): "Also fix OneWall so that the defaults for wall, divider and floor thickness are the minimum strength needed, to save print material, unless strength is required. 0.8 mm for walls and floor and 0.6 for dividers."

## PRD
| ID | Requirement | Priority |
|---|---|---|
| THIN-REQ-1 | A new tray, Gridfinity bin or box starts with a 0.8 mm floor and 0.6 mm dividers; a new tray or bin starts with 0.8 mm walls. | Must |
| THIN-REQ-2 | Where a part needs more to hold (rim, hinge, latch and slot walls, soft material) or to stay airtight, it keeps a thicker default, no thicker than a written reason asks for (table in Design). The user is told about each of them on delivery. | Must |
| THIN-REQ-3 | Every default can be changed by the user, thinner and thicker, within the geometry's limits. | Must |
| THIN-REQ-4 | Saved sessions, also from earlier versions, load with the thicknesses they were made with. | Must |
| THIN-REQ-5 | Every default model is still a closed solid without warnings, and no other choice of hinge, closure or tub gets a weak-point warning or more warnings than before (at the default chamfer; with a big one a new warning may name a magnet that reaches into it). | Must |

Non-goals: lid plates of trays and jars, magnet surrounds, hinges, latches, the bayonet, baseplates and the OneWall vase itself (already one wall). Physical strength tests.

## Design
| Tab | Wall | Floor | Dividers | Why, where it is thicker |
|---|---|---|---|---|
| Trays, built-in dividers | 2 → **0.8** | 1.6 → **0.8** | 1.6 → **0.6** | |
| Trays, removable dividers | 2 | 1.8 | 1.6 | The slot is cut into the wall (wall − 1 mm) and the track into the floor (1 mm deep, 0.8 mm left); with 0.8 mm walls there is no slot and the plates fall over |
| Gridfinity bin | 1.2 → **0.8** | 1.0 → **0.8** | 1.2 (same as wall) → **0.6** | Feet and stacking lip keep their standard shape |
| Box | 3 → **2** | 3 (same as wall) → **0.8**, also the lid's top | 1.6 → **0.6** | Wall: the alignment rim is half the wall less the 0.15 mm rim clearance. The app's own check asks for 0.8 mm there, which needs 1.9 mm, rounded to 2. Hinge, latch and magnets are rooted in this wall; where a magnet needs more, the app already thickens the wall behind it. Floor and lid top carry no hardware, so the user's 0.8 mm applies |
| Box, tub of the box's material | 1.2 → **0.8** | 1.2 → **0.8** | **0.6** | |
| Box, TPU or PEBA tub | 1.6 | **0.8** | 1.6 | Soft walls and dividers flop when thinner (the app warns under 1.2 mm) |
| Container (jar) | 2.4 → **2** | 3 → **1.2** | – | Airtight (it has an O-ring seal by default): two lines easily leave pores, so wall and floor get 1.2 mm of solid plastic, three lines or six layers; the wall adds the 0.8 mm pattern |
| OneWall vase bin with 45° fins | 1.2 → **0.8** | – | – | |

| ID | Decision | Satisfies (REQ) |
|---|---|---|
| THIN-DES-1 | The table above is the set of defaults in `TRAY_DEFAULTS`, `buildBin`, `BOX_DEFAULTS`, `TUB_MATERIALS`, `CONTAINER_DEFAULTS` and the page's own state. | 1, 2 |
| THIN-DES-2 | Gridfinity dividers get their own thickness `div_t` (slider "Divider thickness"); today they use the wall's. | 1, 3 |
| THIN-DES-3 | Boxes get `floor` (slider "Floor and lid top"); today it is the wall's. Inside height, the stretch of straight wall next to the chamfers, and the photo-fit sizes use it. The smallest inside height of 8 mm stays. The bevelled bottom edge stays at least 0.8 mm thick: it is (floor + wall/2)/√2, at least 0.99 mm at the lowest settings (floor 0.6, wall 1.6). | 1, 3, 5 |
| THIN-DES-4 | Trays: choosing removable dividers swaps in that row's thicknesses, and choosing built-in swaps back; only values that still equal the other type's defaults are replaced. `planTray` uses the same row for keys that are not given. | 2, 3 |
| THIN-DES-5 | Boxes: choosing a tub material sets wall, play and divider thickness from its row; the divider thickness is replaced only if it still equals a default. | 2, 3 |
| THIN-DES-6 | Slider limits: dividers from 0.4 mm in all three tabs, box floor from 0.6 mm. Others stay. | 3 |
| THIN-DES-7 | Loading: a session without `gridfinity.div_t` uses its `wall_t`; a session without `box.floor` uses its `wall`. No other key needs this: a session stores every key of the bin, tray, box, jar and fin settings (`{ ...XP }` and so on), the tub's and the jar's thicknesses included, and loading never reads `TUB_MATERIALS`. A key that an older session lacks belongs to a tab or feature it did not have. | 4 |
| THIN-DES-9 | Boxes with a wall under 3 mm or a chamfer over 3 mm: the 45° feet of hinge, latch and finger tab reach through the whole bevelled wall, cut flush with the inside; the seat of a rim magnet and the pad of a wall magnet are kept inside the outer shape; a wall magnet that reaches into the chamfer gets a warning. In 0.5.0 some of these started in mid-air (15 of 114 combinations tried, with chamfers of 5 mm and more), and 2 mm walls made it more common. | 5 |
| THIN-DES-10 | Relief on the outside needs wall behind it: rib depth + 0.8 mm in a bin, pattern depth + 1.2 mm in a jar with a seal (0.8 without). When the user changes the relief, the wall slider moves up to that value, and back down with it as long as the user has not set another wall. The user can then set the wall thinner: it is built as asked, with a warning. Nothing is changed on loading. | 2, 3, 4, 5 |
| THIN-DES-8 | With the earlier thicknesses given explicitly, every mesh is identical to that of 0.5.0, except where DES-9 repairs a part that floated or came out of the box: boxes with a chamfer over 3 mm or a wall under 3 mm. Their thicknesses stay as given. | 4, 5 |

Photo fit (docs/photo-fit) is unchanged apart from its AC-14: "default settings" there now means the thicknesses of 0.5.0 given explicitly.

## Acceptance
| ID | Criterion | Covers (REQ) |
|---|---|---|
| THIN-AC-1 | Given a fresh page, then the thickness sliders of the Trays, Gridfinity, Boxes and Container tabs show the values in the table, and the built models have them. | 1, 2 |
| THIN-AC-2 | Given a tray, when removable dividers are chosen, then wall, floor and divider become 2, 1.8 and 1.6 mm, every plate has a wall slot, and no floor warning is shown; when built-in is chosen again, then 0.8, 0.8 and 0.6. A thickness the user had changed stays. Given a box, when a TPU or PEBA tub is chosen, then its walls and dividers are 1.6 mm; when it is removed, dividers are 0.6 mm again (tub wall and play no longer matter). A divider thickness the user had changed stays. | 2, 3 |
| THIN-AC-3 | Given a session of 0.5.0 with a tray, a bin with dividers, a box with each kind of tub, and a jar, when it is loaded, then every thickness is that of the session, and every mesh equals that of 0.5.0 (a box with a chamfer over 3 mm or a wall under 3 mm may differ in the feet of its hardware, DES-9). | 4 |
| THIN-AC-4 | Given the default model of each tab, and the box with each hinge and closure and each tub, also with chamfers of 4 to 8 mm, then every part is a closed solid, no layer starts in mid-air and nothing stands into the box; the default models have no warning at all; the other choices, at the default chamfer, have no "Weak point" and no more warnings than 0.5.0 gave for the same choice. (Known change: a print-in-place hinge with a magnetic latch now says that the lid's slope was reduced, instead of that the magnet sits at floor level, because the whole box is 4.4 mm lower.) | 5 |
| THIN-AC-6 | Given any tab, when a thickness is set below or above its default within the slider's range, then the model is built with that value and stays a closed solid. One limit stays as in 0.5.0: a jar never gets less than 0.8 mm behind its pattern. | 3 |
| THIN-AC-7 | Given a bin, when ribs are switched on or made deeper, then the wall slider shows at least the rib depth + 0.8 mm; when the pattern, the knurl or the seal of a jar is changed, then its wall slider shows at least the relief's depth + 1.2 mm with a seal, 0.8 mm without. When the relief is made shallower again, a wall nobody set by hand goes back down. Given a thinner wall set afterwards, then it is built as set (a jar within the limit of AC-6) and a warning names the wall that is needed. | 2, 3 |
| THIN-AC-5 | Given the defaults, then a 150 × 100 × 30 mm tray with six compartments uses at least 40 % less material than before, and with each tab's default settings the bin (1 × 1, 3 units), the box and the jar use less than before. Measured as the sum of the closed solids' volumes. | 1 |

## Test plan
| ID | AC | Case | Kind |
|---|---|---|---|
| THIN-TP-1 | 1 | Every value of the table, also tubs and fins; wall, floor and divider measured on the plans and on the mesh cross-sections of a tray, a bin and a box; jar wall and floor from its plan | integration |
| THIN-TP-2 | 1, 2 | Browser: slider values on a fresh page; divider type to removable and back, once with a changed wall; tub to TPU, PEBA and none, once with a changed divider thickness | e2e |
| THIN-TP-3 | 1, 2 | Tray plan with no thickness given: 0.8, 0.8, 0.6 for built-in; with only `dividers: 'removable'`: 2, 1.8, 1.6, slot depth 1 mm, no warning | unit |
| THIN-TP-4 | 3 | Browser: load a session with 0.5.0 keys only (tray, bin, box with a tub, jar), save, compare every thickness; mesh hashes of 0.5.0 with explicit thicknesses for tray, bin, box, box with each tub, jar | e2e, integration |
| THIN-TP-5 | 4 | All hinge × closure × tub choices: closed solids, warnings compared with those of the 0.5.0 thicknesses | integration |
| THIN-TP-6 | 5 | Volumes before and after | integration |
| THIN-TP-8 | 4 | Box without hinge, chamfer 4, magnets at the side: no layer starts in mid-air (tests/box.test.mjs, 7d); chamfers 4, 6 and 8 with four hinge and closure pairs | integration |
| THIN-TP-9 | 7 | With the suggested wall, bin ribs of 0.4, 1 and 1.5 mm leave a closed wall over 0.7 mm, and a sealed jar keeps 1.2 mm behind patterns of 0.8, 1.2 and 1.5 mm; thinner walls are built as given, with a warning; browser: ribs on, deeper, wall set thinner, ribs off | integration, e2e |
| THIN-TP-7 | 4, 6 | Divider 0.4 mm and box floor 0.6 mm (limits), and walls, floors and dividers above the defaults in every tab, build closed solids with those values | integration, edge |

## Blind review

| Review | Date | Reviewer (agent / model) | Mode | Inputs seen | Verdict |
|---|---|---|---|---|---|
| 0 | 2026-12-28 | Separate Claude agent (Sonnet); Codex / Astra not installed in this environment | BLIND | this file, fractal-docs | BLOCKED |
| 1 | 2026-12-28 | Separate Claude agent (Sonnet), fresh context | BLIND | same, then findings and diff | PASS |
| 0 (after REQ-5, AC-4, AC-6, DES-9, TP-7, TP-8 were amended during implementation) | 2026-12-28 | Separate Claude agent (Sonnet), fresh context | BLIND | same, then findings and diff | PASS |
| 0 (after DES-8 to DES-10, AC-4, TP-8, TP-9 were amended for the code review findings) | 2026-12-28 | Separate Claude agent (Sonnet), fresh context | BLIND | same, then findings and diff | BLOCKED |
| 1 | 2026-12-28 | Separate Claude agent (Sonnet), fresh context | BLIND | same, then findings and diff | PASS |

| ID | Raised in | Severity | Target | Finding | Status | Reworks (NEW / total) | Resolution log | Reviewer note |
|---|---|---|---|---|---|---|---|---|
| THIN-BR-1 | 0 | BLOCKER | REQ-4, DES-7, AC-3 | Are tub and jar thicknesses kept when an old session is loaded? | CLOSED | 1 / 1 | R1: DES-7, AC-3, TP-4 | R1 NEW: DES-7 accounts for the tub and jar keys, AC-3 and TP-4 verify them |
| THIN-BR-2 | 0 | SHOULD | REQ-2 | Airtight and soft parts are other reasons than strength; tell the user | CLOSED | – | R1: REQ-2 | |
| THIN-BR-3 | 0 | SHOULD | Design table | Reasons for the box floor and the jar are thin | CLOSED | – | R1: Design table | |
| THIN-BR-4 | 0 | SHOULD | AC-4, REQ-5 | "No warnings" against "no new warnings" | CLOSED | – | R1: REQ-5, AC-4 | |
| THIN-BR-5 | 0 | SHOULD | AC-5 | Options and measure not stated | CLOSED | – | R1: AC-5 | |
| THIN-BR-6 | 0 | SHOULD | Test plan | Keys not given; a changed divider kept in a tub | CLOSED | – | R1: AC-2, TP-2, TP-3 | |
| THIN-BR-7 | 0 | NIT | AC-2 | Wall and play after removing the tub | CLOSED | – | R1: AC-2 | |
| THIN-BR-8 | 1 | SHOULD | AC-1, TP-1 | Fins and tub floors have no row | CLOSED | – | TP-1 and TP-2 check every value of the table | |
| THIN-BR-9 | 1 | SHOULD | REQ-3 | No criterion for changing the defaults | CLOSED | – | AC-6, TP-7 | |
| THIN-BR-10 | 1 | SHOULD | REQ-2 | No evidence that the user is told | CLOSED | – | The release notes and the delivery message list the thicker defaults | |
| THIN-BR-11 | 1 | NIT | DES-3 | The bevel depends on the wall minimum | CLOSED | – | DES-3 names it | |
| THIN-BR-12 | 0 (second) | SHOULD | DES-8, DES-9 | The magnet seat fix is an exception to "every mesh is identical" | CLOSED | – | DES-8 names it | |
| THIN-BR-13 | 0 (second) | SHOULD | AC-4, TP-8 | No criterion for layers in mid-air | CLOSED | – | AC-4 names it | |
| THIN-BR-14 | 0 (second) | SHOULD | AC-6, TP-7 | Only minimums are tested | CLOSED | – | Checks above the defaults added to TP-7 | |
| THIN-BR-15 | 0 (third) | BLOCKER | DES-10, AC-6 | Forced minimum walls contradict "can be changed thinner" | CLOSED | 1 / 1 | R1: DES-10, AC-6, AC-7 | R1 NEW: the forced minimum became a slider suggestion and a warning |
| THIN-BR-16 | 0 (third) | BLOCKER | DES-10, REQ-4 | Forced minimum walls change saved models | CLOSED | 1 / 1 | R1: DES-8, DES-10, AC-3 | R1 NEW: nothing changes on loading |
| THIN-BR-17 | 0 (third) | SHOULD | TP-9 | No criterion for the wall behind ribs and patterns | CLOSED | – | R1: AC-7 | |
| THIN-BR-18 | 0 (third) | SHOULD | DES-9, AC-4 | The new magnet warning against "no more warnings" | CLOSED | – | R1: AC-4 (at the default chamfer); wording of REQ-5 matched | |
| THIN-BR-19 | 1 | SHOULD | AC-7 | Jar limit, wording, and the slider going back down | CLOSED | – | Wording of AC-7 matched to DES-10; TP-9 already tests the way back | |
