# Release notes

## Unreleased — thin defaults

- New models use less plastic: walls and floors start at 0.8 mm and dividers at 0.6 mm. A default tray needs 56 % less, a default box 45 % less.
- Thicker where it has to hold: removable tray dividers (2 mm walls for their slots), box walls (2 mm: rim, hinge, latch and magnets), TPU and PEBA tubs (1.6 mm), airtight jars (1.2 mm solid).
- New sliders: divider thickness for Gridfinity bins, floor and lid top for boxes.
- Saved sessions keep the thicknesses they were made with.
- Fixed: with big chamfers, feet of hinges and latches could start in mid-air, and magnet seats could come out of the box.
- Ribs on a bin and patterns on a sealed jar raise the wall slider with them, so they do not eat the wall. You can still set it thinner; a warning says what is needed.

## Unreleased — photo fit

- **From photo** in Trays, Gridfinity bins and Boxes: photograph tools on a cutting mat or next to an A4 sheet, outline them, and get one compartment per tool. The photo stays in the browser.
- Photos taken at an angle are straightened from one rectangle of known size. Sizes are corrected for the height of each tool above the mat.
- Keep the current size, or resize to fit. Bins grow in half units; boxes grow until they close over the tallest tool.
- Gridfinity bins and boxes can now have dividers at free positions. "Equal dividers" goes back to the sliders.
- The status line names a tool that loses its compartment after a later change.
- Sessions keep the outlines and layouts, never the photo.

## 0.5.0 — 2026-12-23

- The six modes share a light work surface, an illustrated mode selector and an ink parameter panel that folds away on phones.
- Check the model against the build plate as you orbit it. Directional lighting and a blue finish bring out the wall texture.
- Updated the menus, dialogs, tray editor and documentation with local fonts and a ribbed container icon.
- Run the same 14 test files in parallel with `npm test`.

## 0.4.0 — 2026-12-22

- **Boxes tab**: a parametric hinged box. Screw, pin, print-in-place or lift-off lid; sloped or flat parting line; dividers; five outside patterns; optional gridfinity feet.
- Reinforced hinge: thick knuckles on 45° roots, short M2.5–M5 screws with a nut pocket or self-tapping hole.
- Self-tapping holes have ribs for the screw to cut its thread into.
- Magnets go in from inside after printing: free channel, then a snap past two ridges (adjustable). Or sealed in with a print pause.
- Lift-off lid: always flat, with its own closure type and count on each of the four sides.
- Edge fillet, 0.2–1 mm (0.4 by default): rounds the outer edges of the body, lid, latches and tub. Holes, magnet seats, snap beads, the latch hook and gridfinity feet keep their exact shape.
- Inner tub, plain or with dividers, in the box material, TPU or PEBA; box and tub can be exported separately.
- Latch held shut by a magnet: the hook carries the load, the magnet only stops the latch swinging open.
- **45° side fins in every tab**: tilts the parts onto one edge and adds breakaway fins that touch only through one-layer tines. OneWall bins get a real wall, because spiral vase cannot print them tilted.
- Sessions save the box and the fins. Older sessions load with fins off.

Validation: geometry and moving-part clearances are tested with Manifold3D 3.5.4; the default box at 45° was sliced in Bambu Studio with supports off and no warnings. No physical test print has been made.

## 0.3.1 — 2026-11-09

- Correct vase signature extrusion for the pinned Three.js r160 API: the intended recess is 0.2 mm rather than the old unintended 24.95 mm cavity.
- Use exact manifold subtraction for engraved vase exports. Reject invalid, empty, open, or unchanged results instead of silently downloading an unengraved fallback.
- Share the validated engraving path across STL, STEP and 3MF exports.
- Add topology, failure-path and actual Three.js/Helvetiker/Manifold regression coverage.
- Keep version and release date in release.json; tools/stamp.ps1 synchronizes package and visible app metadata.

Validation: 720 tests passed with Three.js 0.160.0 and Manifold3D 3.5.4 available through THREE_ROOT and MANIFOLD_JS. Geometry and slicer verification do not imply a new physical test print.
