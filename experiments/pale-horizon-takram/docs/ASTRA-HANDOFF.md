# Note to Astra — Pale Horizon Takram Continuity & Handoff

Welcome Astra! This document provides full continuity for the **Pale Horizon Takram** experimental flight overhaul inside Rajveer's **Sansara** project.

---

## 1. Environment & Git State

* **Repository**: `/Users/pegasus/sikh-avatar` (`SpaceMan619/Sansara` on GitHub).
* **Experimental Branch**: `codex/pale-horizon-takram-experimental`.
* **Active Worktree**: `/private/tmp/pale-horizon-takram-phase0`.
* **Remote Tracking**: Fully synced with `origin/codex/pale-horizon-takram-experimental`.
* **Local HTTP Server**: Python 3.13 server (PID 2430) is running on port **4181** rooted at `/private/tmp/pale-horizon-takram-phase0`.
* **Preview URLs**:
  * **Instant Air Flight**: http://127.0.0.1:4181/experiments/pale-horizon-takram/dist/index.html?flight=1&air=1&bench=1
  * **Runway Flight**: http://127.0.0.1:4181/experiments/pale-horizon-takram/dist/index.html?flight=1&bench=1
  * **Sky & Cloud Tour**: http://127.0.0.1:4181/experiments/pale-horizon-takram/dist/index.html?tour=1&bench=1

---

## 2. What Was Accomplished (Changelog)

1. **Commit `bd217d4`**:
   * Isolated Takram volumetric cloud preview (`@takram/three-clouds`, `three-atmosphere`, `three-geospatial`) running on plain Three.js WebGL2 + `postprocessing`.
   * Pinned Three.js to `0.181.2` (to maintain compatibility with `postprocessing@6.38.0`).
   * Pinned Takram packages (`atmosphere 0.19.1`, `clouds 0.7.6`, `geospatial 0.9.1`).
   * Scripted 120-second camera tour (`?tour=1`) traversing from 300m to 3500m through cloud decks.
   * Fixed wind units: `shapeVelocity` was causing 10,000 m/s "boiling" due to raw coordinate interpretation; corrected to physical 2 m/s E, 0.5 m/s S converted via noise volume repeats.

2. **Commit `b46c02b`** (*Pushed to origin*):
   * Connected the actual fixed-step flight controller from `experiments/pale-horizon` via `src/flight/flightBridge.js` without instantiating Babylon's engine or scene.
   * Coordinate reflection: R_render = S * R_phys * S where S = diag(1, 1, -1).
   * Loaded F-22 model (`f22-low.glb`), fixed backward nose orientation, calibrated wheel contact clearance.
   * Procedural terrain heightfield generated off-thread in `src/flight/terrain.worker.js`.
   * Directional sun shadow map (1024x1024) following the aircraft and runway.
   * AgX tonemapping exposure 2.5 + saturation/contrast boosts.
   * Cloud decks brought closer (650m and 1300m above local ground, 900m thickness) for depth.
   * Patched cloud resolve shader to bypass history when `temporalAlpha >= 0.999` to solve black ghosting on high-altitude resets.

3. **Commit `380e66a` (Quick Air Start & Testing)**:
   * Added `bridge.airStart({ altitude: 1350, speed: 190 })` to spawn immediately in mid-air at 684 km/h approaching the 1300m cloud deck.
   * UI button `Air start (Cloud deck)`, query `?air=1`, hotkey `T`. 16 tests passing.

4. **Latest Work (Full HUD & Instrument Port)**:
   * Ported the complete visual UI and stylesheet (`src/style.css`) from legacy Pale Horizon:
     * **Header**: Topline bar with `← Sansara`, `PALE HORIZON PH-01`, action buttons (`Air start`, `Takeoff demo`, `Cloud tour`, `Pilot the F-22`), and `F1 / settings`.
     * **Flight Instruments (`#hud`)**:
       * `AIRSPEED`: calibrated in Knots (`KT`).
       * `RAD ALT`: radar altimeter / terrain clearance in Feet (`FT`).
       * `VERT`: vertical speed rate in Feet/min (`FPM`).
       * `THROTTLE`: percent with dynamic amber fill bar (`%`).
       * `STATE`: `GROUND` / `AIR` / `STALL` / `CRASHED` and `GEAR DOWN` / `GEAR UP`.
     * **Artificial Horizon Reticle (`#horizon`)**: Animated pitch & roll crosshairs banking and tilting with the F-22 airframe orientation in real time.
     * **Center Notice Popup (`#notice`)**: Glowing telemetry alerts for stalls, air starts, gear changes, touchdowns, and crashes.
     * **Bottom Controls Bar (`#controls`)**: Clean key legend pill matching the original aesthetic.
     * **Settings Drawer (`#settings`)**: Flyout menu (F1 / button) with real-time controls for Cloud Quality resolution scale, Exposure, Sun hour angle, Cloud density, Audio toggle, and Flight reset.
     * **Loading Screen**: Elegant Bodoni / Didot branded splash overlay with progress indicator that fades out smoothly once WebGL assets are generated.

5. **Commit (Steep Climb Black Artifact Fix & Lighting Balance)**:
   * **The Bug**: During steep climbs (`VERT: +7600+ FPM` at ~2200 FT altitude), a massive solid pitch-black region with blocky jagged edges swallowed the aircraft and lower terrain.
   * **Root Cause**:
     1. In `src/render/atmosphere.js`, `this.aerialPerspective.overlay` was bound to `this.cloudEffect.atmosphereOverlay`. In Takram's `aerialPerspectiveEffect.frag`, `if (overlay.a == 1.0) { outputColor = overlay; return; }` triggered on dense cloud boundaries / ground-intersection rays, dumping `vec4(0.0, 0.0, 0.0, 1.0)` straight into the output buffer and killing both scene geometry and the F-22.
     2. `SkyMaterial` had `ground: true`, which forced rays intersecting the bottom atmosphere ellipsoid to clamp to a pitch-black void.
     3. Scene lighting had zero ambient fill light (`skyLight.intensity = 0`), causing non-direct-sunlit terrain faces to plunge into absolute zero RGB.
   * **The Solution**:
     1. Unbound `overlay` from `aerialPerspective` and set `this.cloudEffect.skipRendering = false`. Clouds now composite via clean native alpha blending (`outputColor.rgb = inputColor.rgb * (1.0 - clouds.a) + clouds.rgb`) with no early-out blackouts.
     2. Reordered `EffectPass(camera, aerialPerspective, cloudEffect, toneMapping, saturation, contrast)` so aerial perspective correctly hazes the scene first, then clouds composite on top.
     3. Changed `skyMaterial` to `ground: false` for continuous atmospheric scattering below the horizon.
     4. Added a `HemisphereLight('#b5ccdf', '#405240', 0.65)` in `flightScene.js` for natural sky-ground ambient fill on the F-22 airframe and shadowed valley slopes.
     5. Exposed `controller` and `bridge` on `flightScene` and `testScene` on `window.__PALE_HORIZON_TAKRAM__` for automated headless testing.

6. **Phase 3 Immersion Polish & Solid 60 FPS Tuning (Latest)**:
   * **In-Cloud Cockpit Fog / Veiling Immersion**:
     * Added `#cloud-veil` in `index.html` and `src/style.css` featuring a screen-blended radial mist gradient, subtle 2px backdrop blur, smooth CSS opacity transitions, and pointer-events bypass at `z-index: 2` (canopy layer between 3D scene and `#hud` instruments at `z-index: 4`).
     * Created `src/flight/cloudVeil.js` and wired into `src/flight/flightScene.js`. Computes continuous camera penetration through cloud layer 0 (650m–1550m) and layer 1 (1300m–2200m) with smooth boundary envelopes and optical transmittance union (`clamp01(p0 + p1 - p0 * p1)`) eliminating artificial opacity dips in the 1300m–1550m overlap region.
     * True 3D spatial volume modulation: integrates camera altitude `y` with horizontal coordinates `(x, z)` via tuned frequency noise, so vertical climbs and descents encounter genuine 3D cumulus billows, wisps, and pockets.
     * Automatically clears on runway/crash resets and boundary teleportations.
   * **Slope-Based Mountain Shading in `src/flight/terrain.worker.js` & `src/flight/terrainColor.js`**:
     * Off-thread computation of surface normal dot product with Up (`ny = normal.y = step / hypot(dx, dz, step)`) across the 256x256 heightfield.
     * Extracted modular pure function `computeTerrainBiomeColor` in `src/flight/terrainColor.js` with allocation-free scratch buffer support for maximum Web Worker throughput.
     * Organic biome coloring: steep slate/basalt cliffs on slopes (`normal.y < 0.75`), lush alpine grass in valleys and high plateaus (`normal.y >= 0.75`), snow caps on high summits (`y > 750m`) with slope-sensitive snow retention (sheds on sheer vertical rock faces `normal.y <= 0.50`), and warm shoreline sand at water margins (`y < -30m`).
   * **Flight Performance Tuning for Solid 60 FPS**:
     * Exported `CLOUD_RESOLUTION_PRESETS` in `src/render/clouds.js` introducing the flight-optimized preset (`0.65x`).
     * Added `Flight (0.65x)` preset to `#qualitySelect` in `index.html` and `src/main.js`. Flight mode (`?flight=1`) defaults to 0.65x resolution scale, locking solid 60 FPS on Apple Silicon while preserving crisp atmospheric raymarching.
     * Bound settings drawer `#qualitySelect` and supported `?quality=` URL parameter with real-time history buffer resets.
   * **Test Suite Expansion**:
     * Added `tests/cloud-veil.test.js`, `tests/terrain-shading.test.js`, and `tests/flight-tuning.test.js`. Full test suite now stands at 31/31 passing tests across 8 suites, testing real production modules without duplicate mock implementations.

---

## 3. Architecture & Critical Rules

* **Single Renderer Discipline**: Keep everything inside the single Three.js WebGL2 context. Never import Babylon's engine or create two renderers on the page.
* **Controller Math Import**: `FlightController` imports only Babylon vector/quaternion math modules. It runs a 1/120s fixed physics timestep.
* **Build & Deploy Model**:
  * Static Vite production builds are in `dist/`.
  * Always run `node tools/sync-legacy.mjs && ./node_modules/.bin/vite build` when editing code in `src/`.
  * When ready for promotion to `rooms.html` on `main`, remember that GitHub Pages serves static files directly, so built assets must be committed.
* **MacBook Thermal Discipline**: The testing machine is an arm64 MacBook Air that thermally throttles after continuous WebGL runs. Back-to-back comparisons must be done in the same thermal state.

---

## 4. Where We Stand & What's Next

### Performance & Immersion Status
* **Solid 60 FPS**: Flight mode runs at `0.65x` resolution scale preset by default, meeting the 60 FPS target without sacrificing cloud volume structure.
* **Canopy Fog**: Flying through cloud decks (650m–2200m) engages smooth cockpit mist and spatial billow modulation. Breaking out above 2200m transitions to clear sky.
* **Organic Terrain**: Mountain slopes now show slate rock cliffs, alpine meadows, summit snow caps, and shoreline sand.

### Remaining Immersion & Phase 4
1. **Landing Gear Retraction (Optional Visual Polish)**: When pressing `G`, the physics controller toggles `s.gear`. Hide/toggle landing gear submeshes on the F-22 GLTF model (`f22-low.glb`) if visual retraction animation is desired.
2. **Phase 4 (Real Geographic Data)**:
   * Evaluate real elevation data for Kigali (SRTM / NASADEM) vs. Cape Town photogrammetry 3D Tiles (`3d-tiles-renderer`).
   * See `PALE-HORIZON-PLAN.md` and `PALE-HORIZON-HANDOFF.md` for full phase specifications.

---

## 5. Helpful Commands for Astra

```bash
# In /private/tmp/pale-horizon-takram-phase0/experiments/pale-horizon-takram:

# Run test suite:
node --test tests/*.test.js

# Build production bundle to dist/:
node tools/sync-legacy.mjs && ./node_modules/.bin/vite build

# Check git status:
git status

# Push commits to remote experimental branch:
git push origin codex/pale-horizon-takram-experimental
```
