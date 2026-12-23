# Independent OneWall validation — 2026-11-09

Result: geometry repair and local slicing PASS. Publication and release metadata are separate gates.

- Repaired mesh: 32,700 faces; watertight, winding-consistent, one connected solid; manifold3d Error.NoError; minimum triangle area 0.000002497883 mm2, no degenerate faces.
- Independently compared original and repaired triangle coordinates: all 31,305 non-cap faces match after only the intended 521 signature-floor vertex Z corrections. All 521 signature-floor XY coordinates preserved. Corrected recess 24.9500008 mm to 0.2 mm. Exterior dimensions unchanged: 129.5855866 x 106.0245666 x 120 mm.
- STL is watertight, consistently oriented and one component; bounds match the 3MF mesh with original (90,90,60) placement within float32 tolerance.
- Project and sliced archive both have Bambu A1 mini, 0.4 mm nozzle, PLA, vase mode, 1 wall, 3 bottom layers, 0 top layers, 0.2 mm layer height. This leaves 0.4 mm nominal floor over the recess.
- Bambu result.json return_code 0 and empty warning_message. Sliced archive contains 32,700 model triangles; embedded G-code is byte-identical to plate_1.gcode. Layer preview inspected: first-layer mirrored underside signature, bridging layer 2, solid floor layer 3, spiral perimeter from layer 4. No physical print was performed.
- Independently reran npm test with MANIFOLD_JS pointing to isolated official manifold-3d 3.5.4. Suite counts: 138,51,50,36,33,109,137,38,100,19 = 711 passed, zero failed, exit 0. Actual tray geometry and boolean subtraction tests ran. Expected error messages test fail-closed behavior; they are not suite failures.
- Reviewed source: TextGeometry uses r160 height instead of ignored depth; requested signature refuses missing font/engine, invalid geometry or no material removal; STL/STEP/3MF share guarded export. Tests include real manifold subtraction plus malformed/missing-engine/no-overlap cases.

SHA256:
- Original publish/bbstusioFile.3mf: 40ddf15befed7e7c688cd38921fee105acee5cf4354a095b2b276e8eef12f747
- publish/bundle/onewall-vase-repaired.stl: 5f32a9def3b44785742feaa96640ec1fd6e8ea8465b811f2f482011090ee67e3
- publish/bundle/onewall-vase-repaired.3mf: c90c464e9b7ea5eaed72aaaefbfdf60d856d5e329eb807ef33394c84bd16a198
- publish/bundle/sliced-final/onewall-vase-0.3.1-sliced.3mf: 5a531f9b01a9b3c4c8adb7112cb381b9a84b2c8763adf286aad722fdb51b5af4

Limits: no physical print or live browser export exercised by this validator. Candidate 0.3.1 filenames are not publication evidence. At inspection package.json remains 0.3.0; release owner must synchronize version/date metadata before shipping. Existing obsolete fallback comment should be refreshed, but actual code fails closed.
