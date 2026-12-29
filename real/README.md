# Skylot in real light

A second picture of the same game, behind `?real`. The rules and controls are those of `index.html` and `play.js`; only the drawing is here.

- `city.js` is the scene: sun and sky, bounced light, streets, water, cars, falling blocks and the seasons.
- `build.js` turns a lot's blocks into walls, windows, sills and parapets; also cars.
- `look.js` holds the materials. `scan.js` loads scanned trees, benches, lamps and so on from `scan/`, and draws far trees as pictures of themselves. `people.js` makes and moves the people.
- `tools/` holds the scripts that packed the scans, textures and people (they expect the original downloads beside them).
- `?q=high|mid|low` sets the quality, `?perf` shows the speed, `?webgl` uses the older graphics. A phone starts at `mid`, a browser without WebGPU at `low`.
- `REAL=1` before any page test plays it in this picture.

three.js r188 (MIT) is in `vendor/`. Textures and scanned models are from Poly Haven (CC0). The people and their movements are from Microsoft Rocketbox (MIT, `people/LICENSE`).
