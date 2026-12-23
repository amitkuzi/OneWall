# OneWall vase model 0.3.1 - release bundle

Release date prepared for publication: 2026-11-09. Publication is not yet verified; this is not a claim of a live release.

## Changes
- Rebuilt defective top and bottom cap triangulation as one closed, manifold solid.
- Corrected bottom signature recess from the erroneous 24.95 mm to 0.2 mm. Preserved the exact letter outlines and textured exterior, with unchanged 129.586 x 106.025 x 120 mm dimensions.
- Bambu A1 mini 0.4 mm nozzle, PLA: spiral vase enabled, one wall, three bottom layers at 0.2 mm, no top layers, no supports. There is 0.4 mm solid floor above the signature.

## Files
- onewall-vase-0.3.1.stl: repaired geometry, millimetres, original build placement.
- onewall-vase-0.3.1.3mf: editable Bambu project and print settings, recommended profile upload.
- onewall-vase-0.3.1-sliced.3mf: sliced validation artifact specifically for the configured A1 mini setup; not a universal printer file.
- geometry-validation.json, slice-validation.json and bambu-result.json: validation evidence.
- layer-preview.png: actual extrusion-path preview for the first four layers.

## Verification and limits
Manifold mesh and one connected component verified. Bambu Studio 02.08.02.61 sliced successfully without warnings. Estimated PLA 26.735 g and 1 h 41 min total. First layer contains the signature, the following floor layers cover it, and continuous spiral wall begins at layer four. No physical print or printer transmission was performed. Local application source fix passed 720 tests across 11 suites with actual Three.js 0.160 Helvetiker and Manifold3D 3.5.4, no integration skips. Independent final review is recorded separately. The GitHub Pages generator source fix is deployed as version 0.3.1, release date 2026-11-09. Independent live verification confirmed the visible version/date and rendered application. A live downloaded STL could not be obtained after a timed-out tool operation and one bounded no-file check; no live-download topology claim is made. Local export and geometry tests remain the verification evidence for export correctness.

## Existing destinations
Update the existing MakerWorld model 2948815/profile3303662 and existing Printables model1785076; do not create duplicates. Preserve their existing license selections. MakerWorld currently shows CC BY-NC-SA 4.0, Printables GPLv3, while descriptions say CC BY4.0; no licensing decision is made by this bundle.

## Website deployment
- Site: https://amitkuzi.github.io/OneWall/
- Commit: ced941c970a0622adffa52f1cd87ef1b170d8223
- Deployment run: https://github.com/amitkuzi/OneWall/actions/runs/42674968416
- These website findings do not change MakerWorld or Printables publication status.
