# Release notes

## 0.3.1 — 2026-11-09

- Correct vase signature extrusion for the pinned Three.js r160 API: the intended recess is 0.2 mm rather than the old unintended 24.95 mm cavity.
- Use exact manifold subtraction for engraved vase exports. Reject invalid, empty, open, or unchanged results instead of silently downloading an unengraved fallback.
- Share the validated engraving path across STL, STEP and 3MF exports.
- Add topology, failure-path and actual Three.js/Helvetiker/Manifold regression coverage.
- Keep version and release date in release.json; tools/stamp.ps1 synchronizes package and visible app metadata.

Validation: 720 tests passed with Three.js 0.160.0 and Manifold3D 3.5.4 available through THREE_ROOT and MANIFOLD_JS. Geometry and slicer verification do not imply a new physical test print.
