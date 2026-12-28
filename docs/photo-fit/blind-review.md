# Photo fit — Blind review
## Reviews
| Review | Date | Reviewer (agent / model) | Mode (BLIND / NOT BLIND) | Inputs seen | Verdict (PASS / BLOCKED) |
|---|---|---|---|---|---|
| 0 | 2026-12-28 | Separate Claude agent (Sonnet); Codex / Astra not installed in this environment | BLIND | documents 1–4, request, fractal-docs | BLOCKED |
| 1 | 2026-12-28 | Separate Claude agent (Sonnet), fresh context | BLIND | same, then findings and diff | PASS |
| 2 | 2026-12-28 | Separate Claude agent (Sonnet), fresh context | BLIND | same, then findings and diff | PASS |

## Findings
| ID | Raised in | Severity | Target (doc + ID) | Finding | Status | Reworks (NEW / total) | Resolution log | Reviewer note |
|---|---|---|---|---|---|---|---|---|
| PHOTO-BR-1 | 0 | BLOCKER | acceptance AC-5, design DES-4 | One scale factor cannot measure a flat-topped tool within 5 % away from the point under the camera (+15–19 % at 150 mm) | CLOSED | 1 / 1 | R1: design DES-4, DES-5; prd REQ-4; acceptance AC-5 | R1 NEW: flat-top model with per-edge correction, exact for a box |
| PHOTO-BR-2 | 0 | BLOCKER | design DES-11, acceptance AC-7 | Boxes always raised the height, contradicting "keep size" | CLOSED | 1 / 1 | R1: prd REQ-6; design DES-11; acceptance AC-7, AC-8 | R1 NEW: keep size treats height as fixed and refuses too-tall tools |
| PHOTO-BR-3 | 0 | SHOULD | design DES-9 | Lite bins ignore the dividers silently | CLOSED | – | R1: prd REQ-8; design DES-9; acceptance AC-10 | |
| PHOTO-BR-4 | 0 | SHOULD | design DES-3 | How the tool height is entered and its default are undefined | CLOSED | – | R1: prd REQ-3; design DES-3; acceptance AC-4 | |
| PHOTO-BR-5 | 0 | SHOULD | design DES-12 | Clear depth of a bin with a lip undefined | CLOSED | – | R1: design DES-12; acceptance AC-13 | |
| PHOTO-BR-6 | 0 | SHOULD | test-plan TP-10 | Tilts tested lie outside AC-5's range | CLOSED | – | R1: test-plan TP-10, TP-11 | |
| PHOTO-BR-7 | 0 | SHOULD | acceptance AC-15 | Hand estimate used as if it proved accuracy | CLOSED | – | R1: acceptance AC-15 | |
| PHOTO-BR-8 | 0 | SHOULD | design DES-7 | Size-by-size search is unbounded | CLOSED | – | R1: design DES-6, DES-7; acceptance AC-7 | |
| PHOTO-BR-9 | 0 | SHOULD | prd REQ-6, acceptance AC-8 | A heuristic cannot prove that no size works | CLOSED | – | R1: prd REQ-6; design DES-7; acceptance AC-8 | |
| PHOTO-BR-10 | 0 | SHOULD | design DES-13 | No criterion for going back to equal dividers | CLOSED | – | R1: prd REQ-12; acceptance AC-16 | |
| PHOTO-BR-11 | 0 | SHOULD | test-plan | No row for "geometry engine not loaded" | CLOSED | – | R1: design error paths | |
| PHOTO-BR-12 | 0 | NIT | test-plan | No rows for keyboard editing | CLOSED | – | R1: acceptance AC-4; test-plan TP-8 | |
| PHOTO-BR-13 | 1 | SHOULD | design DES-9 | The lip reaches in past the wall; a tool may not go in | CLOSED | – | R2: design DES-5; acceptance AC-18 | |
| PHOTO-BR-14 | 1 | SHOULD | design DES-13 | A size change after applying can leave tools without room, silently | CLOSED | – | R2: prd REQ-13; design DES-15; acceptance AC-17 | |
| PHOTO-BR-15 | 1 | SHOULD | design DES-14 | Loading another photo over existing outlines undefined | CLOSED | – | R2: design DES-14; acceptance AC-4 | |
| PHOTO-BR-16 | 1 | SHOULD | test-plan TP-8 | Expected size ignores the height correction | CLOSED | – | R2: test-plan TP-8 | |
| PHOTO-BR-17 | 1 | SHOULD | design contracts, AC-8 | "always succeeds" unsupported for a heuristic | CLOSED | – | R2: design DES-7, contracts (expand) | |
| PHOTO-BR-18 | 1 | SHOULD | design DES-7 | Named box size: inside or outside? | CLOSED | – | R2: design DES-7 | |
| PHOTO-BR-19 | 1 | SHOULD | design DES-4 | "Errs to the large side" false for a tall narrow handle | CLOSED | – | R2: design DES-4 | |
| PHOTO-BR-20 | 1 | SHOULD | acceptance AC-12 | A 0.5.0 Trays layout must be kept | CLOSED | – | R2: acceptance AC-12 | |
| PHOTO-BR-21 | 1 | SHOULD | acceptance AC-15 | Settings of the check not fixed | CLOSED | – | R2: acceptance AC-15 | |
| PHOTO-BR-22 | 1 | NIT | design DES-2 | Swapped width and height accepted silently | CLOSED | – | R2: design DES-2 (grid overlay) | |
| PHOTO-BR-23 | 1 | NIT | prd Constraints | No row checks the two languages | CLOSED | – | R2: test-plan | |
| PHOTO-BR-24 | 2 | SHOULD | design DES-14 | Another photo with the same pixel size keeps old corners after a session load | CLOSED | – | REJECTED: corners, grid and outlines are drawn on the photo, so a mismatch is seen; the dialog asks to check them | |
| PHOTO-BR-25 | 2 | SHOULD | acceptance AC-17 | Tests only a smaller size | CLOSED | – | REJECTED: one matching covers every cause; the box height case is in TP-45 | |
| PHOTO-BR-26 | 2 | SHOULD | acceptance AC-7 | "Tools that fit" not defined for a heuristic | CLOSED | – | REJECTED: TP-17 fixes the tools and TP-43 uses a size found by the search | |
| PHOTO-BR-27 | 2 | SHOULD | test-plan | No row applies a layout with a tool left out | CLOSED | – | REJECTED as a row: checked inside TP-16 | |
| PHOTO-BR-28 | 2 | NIT | test-plan TP-50 | Cites AC-1 for the two languages | CLOSED | – | REJECTED: covers the PRD constraint | |
| PHOTO-BR-29 | 2 | NIT | design DES-5 | Raised clearance in lip bins is not shown | CLOSED | – | REJECTED as a document change: the result message shows it | |

## Notes (pass-A findings not opened because they restate a settled finding)
