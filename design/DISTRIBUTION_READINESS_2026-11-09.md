# OneWall distribution readiness

Inspection date: 2026-11-09. This is an inspection record, not a release or publication.

## Conclusion
Correction after direct platform verification: MakerWorld is already live at https://makerworld.com/en/models/2948815-onewall-vase-mode-bin-container-customizer#profileId-3303662 (listed release 2026-06-18). GitHub Pages is also live. Printables remains unverified because its account tab hit ERR_TOO_MANY_REDIRECTS. The original task is reconciliation and release-bundle readiness, not a new MakerWorld launch.

## Verified evidence
- Live https://amitkuzi.github.io/OneWall/ displays v0.3-1026-090826. Local index.html has the same stamp and data-date 2026-10-26. package.json is 0.3.0. This is existing release evidence, not a new release.
- publish/published-urls.md was reconciled with direct evidence. MakerWorld profile label: vase on, bottom 3, 1.6 hours, PLA 35 g, one plate. Its description says CC BY 4.0 but platform license says CC BY-NC-SA 4.0; flag for owner decision, do not alter licenses.
- npm test ran all nine declared suites: 138 + 51 + 50 + 36 + 33 + 109 + 137 + 26 + 100 = 680 passed, zero failed. Tray geometry was skipped without MANIFOLD_JS; this was not full geometry coverage. Geometry/integration tests do not replace slicer preview, browser testing or physical print verification.
- publish/bbstusioFile.3mf exists (442197 bytes). ZIP inspection finds model geometry and Bambu project settings: A1 mini 0.4 nozzle, PLA, spiral mode 1, wall loops 1, bottom layers 6, top layers 0, layer height 0.28 mm. No G-code entry; slice_info contains header only. Do not describe this as a validated sliced release profile.
- The intended publish/bundle/onewall-default.3mf and a standalone STL are absent from the publish bundle. Existing 3MF differs from documented 3 bottom layers / 0.2 mm, so review instead of renaming it as a ready default.
- One existing hero image: publish/photos/hero-kitchen-bin-vase.png (3082571 bytes). Additional photos are optional in the local checklist.
- Local publish listings and phase plan describe the original vase-mode product. README and current application also include newer modes, including Trays v0.3. Existing vase-mode profile must not be advertised as covering trays or normal-sliced bins.
- README specifies Apache-2.0 for code and CC BY 4.0 for generated models. Preserve that distinction when revising the older generic CC BY checklist.

## Smallest next steps
1. Confirm whether the goal is the original vase-bin model listing or a broader introduction to the current multi-mode application. Recommended smallest scope: original vase-bin listing linked to the already-live application.
2. Check MakerWorld and Printables account listings or obtain their URLs; reconcile published-urls.md without duplicating listings.
3. Choose a representative model and review existing 3MF in Bambu Studio, confirm printer/settings and inspect sliced layers. Export the matching standalone STL and final named profile only after validation; verify print/photo correspondence.
4. Refresh listing copy and checklist for actual scope, license split and verified live URL. Recheck current platform upload requirements rather than relying on the June plan.
5. Before a new release, choose canonical version/date metadata and synchronize release artifacts, visible UI and notes. Do not stamp a new release merely for this inspection.
6. Request explicit user approval for the final upload/publication content and destinations. No publication, upload, push, external communication or new release was performed during this inspection.

## Limitations
Public search is not account-level publication verification. Live-page text retrieval verifies availability/version, not interactive rendering or download behavior. Physical printing and slicer layer inspection were not performed. Read-only git history was available, but worktree status returned filesystem errors, so no clean-tree claim is made.


## Local candidate preparation follow-up

Created private repair candidates on 2026-11-09, not a release:
- publish/bundle/onewall-vase-candidate.stl
- publish/bundle/onewall-vase-candidate.3mf
- publish/bundle/onewall-vase-candidate-validation.json

Original publish/bbstusioFile.3mf preserved. The candidate 3MF preserves its mesh and changes project settings to the documented 0.2 mm / 3 bottom layers / vase mode profile. STL is the same original geometry with its original build transform. Dimensions: 129.5855866 x 106.0245666 x 120 mm, within the A1 mini bed. These are NOT generated from the current SCAD defaults (265 x 135 x 130 mm).

BLOCKER: topology validation fails. 33,117 triangles, 18,090 vertices; 2,826 indexed edges do not have exactly two incident triangles and 4 triangles have zero area. Welding coordinates at 0.000001 mm still leaves 2,790 boundary edges, 29 edges with three incident triangles and 2 edges with four. A slicer may repair some defects but this has not been verified. Do not publish these candidates or rename them as the final default profile.

Bambu Studio is installed. CLI --help returned exit 0 without output, so no actual slicing or layer inspection was achieved. OpenSCAD was absent from PATH and the standard installation folder. No existing user slicer scene was modified. Next step: repair or regenerate manifold geometry, then slice in an isolated project and verify bottom/signature layers and continuous vase wall. Physical testing and photo/model match remain unverified. Automated application tests do not validate this pre-existing model file.

Further verification: Printables normal refresh succeeded and existing listing https://www.printables.com/model/1785076-onewall-vase-mode-bins-gridfinity-creator-parametr is live (updated July19, four files). Prior authentication blocker resolved. Platform GPLv3 differs from description CC BY4; neither changed. Both publication targets already exist. New user authorization now requests geometry repair followed by updating releases; repair is in progress.

