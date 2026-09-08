# Pale Horizon Takram status

Latest work: first playable flight mode is implemented with instant air-start testing; see `FLIGHT-CHECKPOINT.md` and `ASTRA-HANDOFF.md` for setup, changes, continuity notes, and limits. `?flight=1` connects the existing controller, low-detail aircraft, audio and worker-generated bounded terrain. `?air=1` (or clicking "Air start" / pressing `T`) spawns the aircraft airborne at 1350m entering the cloud deck at cruise speed. Sixteen tests pass, including actual-controller takeoff and air-start tests. Sky contrast/cloud-distance tuning, history reset bypass, and test controls are part of this checkpoint. Sections below record earlier checkpoints and may describe superseded settings.

Accepted phase: Phase 0 foundation. Atmosphere and initial volumetric cloud preview implemented; full Phase 2 flight/thermal acceptance remains pending.

Base: `021e0684a61437ea1613c76bcf13b7b5a93f5d51`. On September 8 the user explicitly authorized committing and pushing this experiment to a separate branch for later review and merge. This supersedes the earlier no-commit restriction. Use Git for the current checkpoint SHA.

Delivery branch: `codex/pale-horizon-takram-experimental`, worktree `/private/tmp/pale-horizon-takram-phase0`.

September 8 next-phase preparation: `src/flight/flightBridge.js` adapts the existing controller's interpolated pose to the rendering frame without adding a second engine dependency. Quaternion conversion is checked against S*R*S matrices for separate and combined attitudes. The terrain adapter reflects query coordinates and normals and rejects missing collision coverage. Fourteen tests pass; production build passes. The adapter is tested but not yet wired into the preview. Next implementation: instantiate the existing controller through its math-only dependency, supply a bounded procedural terrain provider, and apply the bridge pose to the approved aircraft model. Then verify actual pitch/roll/yaw, gear, braking, reset, audio, and terrain contact. Complete the remaining cloud sustained-performance checks before promoting the combined build. Main and selector routes remain unchanged.

Next task: finish Phase 2 sustained quality and lifecycle validation before flight integration. The scripted cloud traversal and return-to-runway control are now implemented. Work directly; the Phase 1 Luna attempt produced no files and was closed.

Cloud traversal checkpoint: `?tour=1&bench=1` runs a repeatable 120-second closed camera path from 300m to 3500m above the local origin. The button restores the prior orbit view and resets cloud history. Simulation time pauses with hidden rendering; path updates reuse vectors without frame allocations. The camera far plane is now 20km for elevated views. `npm test`: 11/11 pass, including 7200 path samples checking continuity and look direction. `npm run build`: passes (924.42kB JS / 239.45kB gzip; existing chunk-size advisory remains). Browser observations below, crossing, and above clouds at 1280x720: 4203 samples, 59.97 FPS, p95 17.60ms, p99 17.70ms; no console warnings/errors, return restored the runway view. This is approximately 70 seconds, not a ten-minute thermal result. No claim of flight-physics parity or GPU memory acceptance. React Doctor rerun was unavailable: offline npm returned ENOTCACHED. Files added: `src/bench/cloudTour.js`, `tests/cloud-tour.test.js`; integration changes: `src/main.js`, `index.html`. Existing aircraft, terrain, selector, and production routing are unchanged. All work remains uncommitted.

Exact owned files: `package.json`, `package-lock.json`, `vite.config.js`, `index.html`, `.gitignore`, `.env.example`, `src/main.js`, `src/contracts.js`, `src/geo/geoFrame.js`, `src/bench/benchmark.js`, `tests/contracts.test.js`, and the five files in `docs/`.

Dependency lock and upstream SHA: Takram atmosphere `0.19.1`, clouds `0.7.6`, and geospatial `0.9.1` at upstream commit `2edc360409d64e4bc0559e2f29170bcb15db495f`; Three.js `0.181.2`; postprocessing `6.38.0`; Vite `8.1.5`.

Commands verified:

- `node tests/selector.test.cjs`: 35 selector assertions passed.
- `npm --prefix experiments/pale-horizon test`: 12 tests passed.
- `npm --prefix experiments/pale-horizon-takram test`: 9 tests passed.
- `npm --prefix experiments/pale-horizon-takram run build`: Vite production build completed with `./assets/` URLs.
- `npm ci --omit=peer` in a clean temporary directory: 28 packages installed; React, R3F, and Babylon were absent.
- `npx react-doctor@latest --verbose`: 100/100 after the benchmark snapshot correction.
- `git diff --check`: no whitespace errors.

Browser/device/resolution/profile: host is arm64 macOS 27.0 build `26A5425a`. The production output was served from the repository root and inspected in the Codex in-app browser at 1280 x 720 CSS pixels with a 2560 x 1440 framebuffer, then at 800 x 600 CSS pixels with an 800 x 600 framebuffer. The page reported WebGL2 and provider `none`; the browser automation surface did not expose the GPU renderer string. The Phase 0 shell has no quality profile.

Visual artifacts: the production page showed a stable Three.js ground grid, runway marker, and horizon frame. No artifact was persisted. At both tested viewport sizes the canvas and framebuffer matched the viewport and DPR, with no console warning or error.

Known failures and decisions: `three@0.182.0` failed npm resolution against postprocessing `6.38.0`, so Three.js is pinned to `0.181.2`. `npm ci --omit=peer` is required to keep React/R3F absent because geospatial declares React peers even though its vanilla entry imports without them. The production build reports one chunk above Vite's 500 kB advisory threshold. Cloud temporal history has no public reset method in the pinned API; Phase 2 must prove its reconstruction path.

Credential/provider state: provider `none`; no credential variable or external provider request exists. Browser inspection showed no console errors or credential prompt.

Release authorization: push the isolated experimental branch only. No main merge or production route change is authorized by this checkpoint.

Current preview: serve the repository root on port 4181 and open `experiments/pale-horizon-takram/dist/index.html?bench=1`. The latest build includes atmosphere, a once-generated sky reflection environment, local cloud assets, orbit controls, and a DPR cap of 1. Cloud quality now uses upstream medium at 0.75 resolution scale, temporal antialiasing (`temporalAlpha=0.06`), no temporal upscaling, and no shadow history. Resize, resume, origin changes, and abrupt camera changes seed one current-only frame before accumulating again. This corrects the earlier current-only resolve that exposed randomized sampling as continuous shimmer. `?clouds=0` runs atmosphere alone.

Grain and daylight tuning: raised cloud quality from low/0.5 to medium/0.75 and reduced the steady current-frame blend weight from 0.1 to 0.06. This costs more GPU work; it is not a free performance improvement. Changed the Kigali sun preset from 15:30 to 11:00 and exposure from 2 to 4. Gentle physical wind is unchanged. The production preview visibly renders smoother clouds with brighter lit tops and blue sky. A short 831x837 browser sample reported 58.60 FPS, p50 16.70ms, p95 17.70ms, p99 33.30ms across 587 frames. All 10 tests pass. These measurements do not establish sustained thermal performance or camera-motion ghosting acceptance.

Latest evidence: Vite build succeeds (922.51 kB JS / 238.86 kB gzip); React Doctor scans 11 files at 100/100. Browser rendered clouds at 1280x720 with a short 57.61 FPS sample, p95 17.60ms and p99 17.70ms, including startup outliers. No console errors or warnings. These are short desktop smoke measurements, not sustained thermal or flight performance results. Five cloud assets are local, with source hashes and license preserved. No Google service is active.

Remaining checks: ten-minute thermal run, below/inside/above flight paths, same-renderer repeated create/dispose resource measurements, deliberate LUT failure, and profile switching. Metallic reflections capture clear sky only; clouds are not reflected in the environment. The tiny test runway is a rendering fixture, not the completed Pale Horizon landscape.

Cloud stability fix verified: production build succeeds (923.24 kB JS / 239.02 kB gzip), nine tests pass, and browser checks show smoother cloud surfaces at rest, after orbiting, and after resizing to 800x600. No browser warnings/errors were observed. The rendering resolution and raymarch budget were not increased. The performance/scanner figures above precede this focused fix.

Wind-unit correction: the remaining boiling motion came from `shapeVelocity=(3,0,1)` being interpreted as texture-offset units per second. At shapeRepeat=0.0003, its X component represented about 10,000m/s. The corrected wind is 2m/s east and 0.5m/s south, rotated into ECEF and converted to negative texture offsets using each noise volume's repeat. Shape and detail move consistently. Takram README sections `shapeRepeat, shapeOffset` and `shapeVelocity, shapeDetailVelocity`, plus CloudsEffect.updateSharedUniforms and clouds.glsl, confirm these units. Ten tests now pass, including a regression proving a cloud feature retains its texture coordinate as it moves with the physical wind. Production build succeeds (923.44kB / 239.07kB gzip). Separated fixed-camera browser captures show the cloud formations persist with slow drift; no console warnings/errors were observed. The previous smoothing-only claim missed this independent units bug.
