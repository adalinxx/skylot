# One block in real light

A trial of a realistic Skylot, beside the game and not linked from it. It reads the city this browser keeps (or `?sample`).

- `build.js` turns a lot's blocks into walls, windows, sills and parapets; also trees and cars.
- `scan.js` loads scanned trees, benches, lamps and so on from `scan/`, and draws far trees as pictures of themselves.
- `people.js` is everyone on the street: sidewalks, lights, crosswalks, doors, benches and talk. `?people=0` empties the street.
- `tools/` holds the scripts that packed the scans and tested the page (they expect the original downloads beside them).
- `main.js` is the scene: scanned materials, sun and sky, bounced light, street, cars and falling blocks.
- `?q=high|mid|low` quality, `?t=16.5` the hour, `?still` stops the clock, `?perf` shows speed, `?webgl` for older browsers.

three.js r188 (MIT) and Rapier 0.21 (Apache-2.0) are in `vendor/`. Textures and scanned models are from Poly Haven (CC0). The people and their movements are from Microsoft Rocketbox (MIT, `people/LICENSE`).
