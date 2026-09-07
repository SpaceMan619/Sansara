# Pale Horizon: Takram atmosphere, clouds, and real places

Prepared 2026-09-06. This is an implementation plan, not a record of completed integration.

User objective: fly through convincing volumetric clouds and atmospheric lighting on an ordinary device, then explore real terrain near an airport. Kigali is the preferred personal setting; Cape Town is a candidate for photogrammetry. Keep work small enough for GPT-5.6 Sol and Luna to implement and verify without reopening the architecture each time.

## Start here

Build a parallel Three.js/WebGL2 version of Pale Horizon using Takram's existing cloud pipeline. Begin with the atmosphere and clouds on a small test scene. Bring across flight and procedural terrain only after that scene works and meets a device budget. Add geographical data afterward.

Keep the current Babylon version reachable until the new version passes flight, visual, loading, and sustained-performance checks. Run one renderer per page. Treat WebGPU as a later evaluation, not a prerequisite for this implementation.

This choice follows the specific implementation the user likes. A Babylon port of Takram's complete cloud renderer would require maintaining a separate shader and post-processing system. Compositing a second engine over Babylon would require sharing depth, camera transforms, HDR colour, and temporal history across rendering contexts. Neither is the proposed route.

Use plain Three.js and the `postprocessing` package. React/R3F is optional upstream and isn't required for this project. Do not import Three.js's examples EffectComposer in place of the one Takram uses.

## Evidence and current state

The saved checkout is `/Users/pegasus/sikh-avatar`, currently clean on `main` at `021e0684a61437ea1613c76bcf13b7b5a93f5d51`. Reinspect before implementation; this observation can become stale. The detached `9f34` worktree contains an older selector edit and is not the implementation base.

Current Pale Horizon uses Babylon, with flight physics in `experiments/pale-horizon/src/flight/flightController.js`, procedural field and geometry in `src/world/terrainField.js` and `terrainGeometry.js`, and browser Web Audio in `src/audio/flightSound.js`. The field and geometry are independent of Babylon; the controller imports Babylon math. Its default fixed physics step is 1/120 second. Preserve tuning during the renderer migration.

Prior work recorded 12 passing landscape/flight tests and 35 selector assertions. These establish the legacy behaviour, not the correctness of a new renderer. Earlier short FPS observations do not establish thermal or battery performance.

There is an ignored local `experiments/pale-horizon/rwanda-flight/` folder. Its inspected preset identifies a procedural Terrain Studio archipelago. Its name does not establish real Rwanda terrain. Preserve it; do not import its large aircraft asset or treat it as a source of georeferenced data.

Upstream findings:

- Takram's main README marks WebGPU atmosphere complete and WebGPU clouds in progress. The existing clouds package uses GLSL/WebGL. It offers quality presets and temporal reconstruction, with documented ghosting risks. Default noise assets can load from GitHub. These facts support a pinned WebGL prototype with explicit local assets. [Takram status](https://github.com/takram-design-engineering/three-geospatial), [cloud docs](https://github.com/takram-design-engineering/three-geospatial/tree/main/packages/clouds).
- The inspected clouds manifest says `0.7.6`, depending on atmosphere `0.19.1` and geospatial `0.9.1`. These are source-manifest observations, not a tested npm compatibility set. Phase 0 must resolve and pin the actual working versions. [Manifest](https://github.com/takram-design-engineering/three-geospatial/blob/main/packages/clouds/package.json).
- Takram exposes vanilla APIs and reference examples. Its lighting approaches differ; avoid applying post-process lighting again to already lit materials. [Atmosphere docs](https://github.com/takram-design-engineering/three-geospatial/tree/main/packages/atmosphere), [vanilla source](https://github.com/takram-design-engineering/three-geospatial/blob/main/storybook/src/atmosphere/Atmosphere-Vanilla.tsx).
- `3d-tiles-renderer` supports both Three.js and Babylon. Real maps alone do not require an engine change. The reason for choosing Three.js here is Takram's clouds. [Repository](https://github.com/NASA-AMMOS/3DTilesRendererJS).

## Settled architecture

Proposed implementation root: `experiments/pale-horizon-takram/`. This folder does not exist yet. It gets its own package/lockfile and relative Vite build. Other worlds keep their packages.

```text
Pale Horizon experimental page: one Three.js WebGL renderer
  flightBridge -> existing FlightController (math only; no Babylon Engine)
  proceduralWorld -> existing pure field/geometry + Three.js meshes
  geoFrame -> local metres <-> Earth coordinates
  atmosphere -> Takram sky and atmospheric lighting
  clouds -> Takram volumetric pass, history, quality presets
  terrain provider -> procedural initially; geographical source later
  benchmark -> repeatable route, frame timings, memory/load observations
```

Only the adapter reads Babylon math objects. It writes a reusable pose snapshot for the renderer and reads terrain queries through the existing controller contract. Do not rewrite the integrator or swap its vector implementation merely to remove a dependency. Inspect the built bundle to ensure the bridge does not instantiate or pull in a Babylon rendering engine. Replacing math is a separate decision if measured bundle cost later warrants it.

Keep terrain appearance, collision, and geography distinct. Provider changes must not quietly substitute a guessed flat plane for unavailable ground.

### Contracts to settle in Phase 0

Write JSDoc interfaces in `src/contracts.js`; names below are the proposed application APIs, not upstream APIs:

```js
// Coordinates: degrees externally, metres internally. No allocations required per frame.
// GeoFrame methods take an output object to reuse.
GeoFrame: {
  origin: { latitudeDeg, longitudeDeg, ellipsoidHeightM },
  worldToECEFMatrix,
  localToECEF(localPosition, out),
  ecefToLocal(ecefPosition, out),
  revision
}

FlightBridge: {
  update(realDeltaSeconds, input), // existing fixed-step integrator inside
  readPose(out),                  // position, quaternion, speed, clearance, state
  reset(),
  dispose()
}

TerrainProvider: {
  ready,                         // promise for initial usable area
  update(camera, frameContext),
  sampleGround(x, z, out),        // valid, heightM, normal, surface, sourceRevision
  getAttributions(),
  dispose()
}

AtmosphereSystem / CloudSystem: {
  ready,
  update(frameContext),
  resize(widthPx, heightPx),
  setQuality(profile),
  resetHistory(reason),          // implemented or documented as not needed
  dispose()
}
```

The controller expects synchronous `heightAt(x,z)` and optional `normalAt`/`surfaceAt`. Its adapter must never return a Promise. Geographic terrain must load an independent collision region before flight there. When that region is missing, pause with a recovery choice or enforce the known region boundary; do not fabricate heights. Photogrammetry streaming can refine independently.

### Coordinates and flight

Use a right-handed local rendering frame: X east, Y up, Z south. Existing flight physics uses X right, Y up, Z forward. Initially map position and velocity through `(x, y, -z)`; convert orientation through the equivalent matrix basis change `Rrender = S * Rphysics * S`, `S = diag(1,1,-1)`. Test the result rather than copying quaternion fields. Model authoring orientation is another transform and must be calibrated independently.

Reflecting existing terrain positions reverses triangle winding. Transform normals and correct winding as part of the geometry adapter. Verify worker tile origins, water geometry, forest instance transforms, and collision queries in the same frame.

Use one GeoFrame transform for Takram, terrain, sun direction, and aircraft. Pass the pinned package's supported local/ECEF transform to every effect that needs it. Do not scale Earth's radius to the old procedural-world size or send million-metre ECEF positions straight to camera-relative GPU geometry.

Start with a bounded airport region. Use a render origin and stable simulation coordinates; an origin shift must move all rendered objects consistently and reset cloud history. Test repeated shifts before extending the flight radius. Global flight and curvature-aware gravity are outside this plan's first release.

Airport elevations can use mean sea level while Earth transforms use ellipsoid height. Store the datum and its conversion source explicitly. Define desired cloud base as height above local ground, then convert to the atmosphere's expected absolute height. Copying a demo's low absolute cloud altitude can put the layer below Kigali's ground.

## Phases and acceptance gates

| Phase | Observable result | Suggested owner | Gate before continuing |
|---|---|---|---|
| 0. Baseline and package proof | Reproducible isolated harness and version lock | Sol | Static build, asset provenance, coordinate contract, baseline report |
| 1. Sky and light | Takram sky lights a small runway and test objects | Luna after Phase 0 | Correct exposure/depth/resize, no map key or hidden asset hotlinks |
| 2. Clouds | Fly a scripted camera below, through, and above a cloud bank | Sol for compositor wiring; Luna for bounded controls/assets | Occlusion, history, recovery, sustained performance |
| 3. Pale Horizon flight | Existing aircraft controls and procedural world under the new sky | Sol for bridge; Luna for adapters after contract tests | Flight parity, terrain seams, audio, selector return |
| 4. Location proof | Compare candidate geographical data near an airport | Luna for provider harness; Sol assesses coverage and alignment | Real coverage and source rights recorded; no pretend city geometry |
| 5. Regional flight | Take off and explore one verified airport region | Sol | Independent runway/collision, streaming failure handling, altitude agreement |
| 6. Release | Experimental version can safely replace the selector destination | Sol integration review | Production subpath, all routes, old fallback, device test report |

Only one implementation phase runs at a time. The owner in this table describes work assignment, not a claim that an agent has launched.

### Phase 0: make subsequent tasks cheap

Record the checkout, accepted base, target device, browser, OS, and framebuffer size. Run the existing tests once. Capture the legacy valley view and a fixed departure path; measure a ten-minute session with an explicit FPS cap.

Create the isolated Vite harness with no selector changes. Resolve a minimal plain Three.js dependency set against a specific upstream revision; pin every direct dependency and retain the lockfile. An upstream `>=` peer range does not guarantee compatibility with any future Three.js release. Do not use `--force` to conceal incompatible peers.

Use an upstream example only as a renderer reference. Inventory noise, blue-noise, LUT, and shader assets, including resolution, byte size, source SHA, and licensing. Check whether the package includes the necessary assets before duplicating them. Account for Git LFS pointers. Do not copy sample API tokens. Use tiny fixtures for initial smoke tests.

Write `COMPATIBILITY.md`, `STATUS.md`, and the application contracts. At this checkpoint the exact Three.js version, postprocessing version, asset URLs, upstream adapter calls, and tested commands must be concrete. Later workers should not have to research them again.

### Phase 1: atmosphere before cloud complexity

Use Takram's vanilla example and a test scene with a runway, matte object, and metallic object. Choose ordinary Three.js material lighting with Takram's sun and sky-light helpers plus aerial perspective. Use one deliberate tone-mapping stage. Add an environment/specular-lighting strategy if required by the chosen material; a diffuse light probe alone is not a specular environment map.

Generate or load atmospheric textures once and update only when their physical inputs require it. Set one fixed location and time for comparisons. Match actual framebuffer dimensions in the composer. Test scene depth and exposure, resize, re-entry, and a failed asset request.

### Phase 2: the first milestone the user should see

Add Takram's actual cloud effect using the exact sample/version proven in Phase 0. Put it in the correct composer order and connect its atmospheric buffers through the supported API. Reproduce one upstream cloud composition before inventing weather presets.

Start with medium and low profiles, bounded layers, and temporal reconstruction. Pin camera paths below the cloud base, through the layer, and above it. Include quick banking, a thin cloud in front of the aircraft-sized test object, horizon views, and a camera reset. Each tests an artifact that a still screenshot can hide.

Reset/recreate temporal state after a teleport, origin shift, resize, or quality change according to the verified package API. Make teardown release textures, render targets, and subscriptions. Implement cloud shadows only through a lighting approach known to support them; treat light shafts as an optional measured step after basic clouds pass.

Deliver a local preview with before/after views, fixed camera motion, selected profile, frame time report, and known visual limitations. No Google account is needed for this milestone.

### Phase 3: preserve the flight experience

Adapt the existing controller through a math-only import and transfer the rendered aircraft pose. Retain fixed timestep, tuning, key mapping, gear, brakes, reset, and audio input values. Verify roll/pitch/yaw signs using fixtures and observed motion.

Use existing pure terrain-generation functions in a module worker, with explicit ownership of transferred buffers. Convert geometry once when it arrives. Keep mesh updates out of the physics loop. Build local adapters for water and vegetation before attempting a new water simulation.

Use the existing low/balanced GLBs, their attribution, and their intended scale. Copy approved assets into this build through an explicit build script or establish tested relative URLs; do not rely on Vite development filesystem access surviving a static production build. Do not reuse the uncompressed scratch aircraft.

Pass the same settled-on-runway and scripted departure checks as the old version, plus handedness and visible contact checks. Benchmark the combined scene; an empty sky benchmark is not evidence for full-flight performance. Keep `current=paleHorizon` and the single-origin `/Sansara/` return route.

### Phase 4: validate real places before building airports

Google Photorealistic 3D Tiles is a streamed, licensed data service, separate from Takram's open-source rendering code. The `3d-tiles-renderer` provider handles tile selection and loading; Takram handles atmosphere. Avoid installing Takram's entire monorepo into the application.

Google's current country table shows South Africa with 3D availability and Rwanda without a 3D marker. This is not a city-level guarantee. Verify both the exact airport and a short route around Cape Town before choosing it as the first photogrammetry destination. [Coverage](https://developers.google.com/maps/coverage).

For Kigali, assess a bounded elevation dataset such as SRTM/NASADEM, licensed imagery, and separately sourced airport/building data. An elevation grid supplies hills, not photorealistic buildings. A procedural or OSM-derived city should be described accurately. Confirm each dataset's redistribution terms and vertical datum before packaging it. [Elevation candidates](https://opentopography.org/developers).

Build a camera-only provider preview first. Record airport and route coordinates with source, date, height datum, visible detail, gaps, and request volume. Do not declare photogrammetry available merely because a root tileset request succeeded.

Google setup requires a billing-enabled project and credentials. Initial local work should use provider-off mode until the user configures a project and an acceptable quota. The global pricing table currently lists 1,000 free monthly billable events and $6 per 1,000 in the first paid band. Its usage guide describes root requests and timed tile sessions; validate actual billable events in the account before estimating public traffic costs. Budget alerts are not a spending cap. [Pricing](https://developers.google.com/maps/billing-and-pricing/pricing), [usage](https://developers.google.com/maps/documentation/tile/usage-and-billing).

Use applicable API/application restrictions, separate development and production credentials, and conservative quotas. A browser-visible Vite variable is not secret storage. Do not commit credentials or print token-bearing request URLs in reports. [Key guidance](https://developers.google.com/maps/api-security-best-practices).

Preserve Google Maps and changing provider attributions. Respect response cache headers; do not package or prefetch a city's tiles for offline use. The policies constrain nonvisual extraction, so the plan does not derive a persistent collision dataset from Google meshes. Review the intended application against the current agreement before public release. [Policies](https://developers.google.com/maps/documentation/tile/policies).

### Phase 5: one airport, a bounded region

Create the runway from independently licensed airport information, with verified coordinates, heading, dimensions, and height datum. Use an independent terrain/collision source with predictable resolution. Rendering tiles change level of detail and are not a reliable runway collision plane.

Initially support takeoff and landing on the authored runway; do not imply building collisions or accurate off-airport landings. Handle missing collision coverage explicitly. Inspect runway/imagery alignment from the cockpit and above; if independent sources disagree beyond the chosen tolerance, stop promotion and record it rather than hiding a large positional offset.

Keep loaded tiles bounded with the pinned renderer's supported screen-space error, queue, and cache controls. Prioritise visible data, cancel stale location loads, and reuse the active provider/session when appropriate. On 403/429/offline, stop uncontrolled retries and offer recovery. The procedural region remains a separate destination option, not fake terrain under an active real-city flight.

Photogrammetry often contains baked daylight and shadows. It cannot behave like clean PBR city assets at every sun angle. Choose a fixed daytime look first and preserve tile appearance; evaluate haze and cloud shading carefully. Night and full day/night relighting are later research.

### Phase 6: release checkpoint

Build to the final relative deployment path. Serve the repository under a `/Sansara/` prefix and verify page, workers, noise/LUT assets, GLBs, and provider attribution. Test all existing selector routes and inherited Tab release. Never treat Vite dev success as static-hosting success.

Promote the new destination only after acceptance. Retain a documented URL for the prior Babylon build, and ensure optional provider failures do not take away access to the procedural version. Record exact base/head and complete changed-file list. Deployment permission must match the current request; this planning request does not instruct an automatic production migration.

## Performance policy

These are proposed acceptance targets, not measured promises:

| Profile | First target | Quality policy |
|---|---|---|
| Balanced laptop | 60 FPS target, at most 1920x1080 drawing buffer | Medium clouds initially; reduce cost when measurements demand it |
| Low power | 30 FPS cap, at most 1280x720 drawing buffer | Low clouds or an attractive sky fallback; pause hidden rendering |
| Reference | Manual opt-in | Higher quality for comparisons, never an automatic default |

Record p50/p95/p99 frame intervals, long frames, GPU timer results where valid, JS heap and renderer resource counts, transferred bytes, startup time, and ten-minute stability. FPS capped at 60 does not reveal how much GPU headroom remains. Browser memory counters do not measure all GPU memory; label unsupported readings.

Start with a provisional combined frame-work goal below 14 ms for the 60 FPS profile and investigate recurring >33 ms frames. Refine against the measured baseline before acceptance. Never sum unlike CPU/GPU measurements as if they were one serial cost.

Use slow quality adjustments with hysteresis and a cooldown; reset cloud history when required. Prefer reducing cloud resolution/detail and drawing-buffer size before sacrificing terrain/collision correctness. Inspect sparse clouds, silhouettes, and aircraft motion after every quality change. Record OS energy/thermal evidence when available; otherwise report that limitation.

## Working cheaply with Sol and Luna

Keep Sol on architecture-sensitive checkpoints: renderer/composer setup, coordinate conversion, controller adapter, data-provider boundaries, and final acceptance. Assign Luna small tasks only after interfaces and dependency versions are fixed. The user requested Sol or Luna; do not substitute another model or create an agent swarm.

One writer owns a file at a time. Worktrees do not make overlapping changes merge-safe. Keep each phase on a branch from the last accepted commit and save a working checkpoint before changing dependencies again. Inspect the diff before broad staging, especially because `rwanda-flight` contains ignored local assets.

After every phase, update `STATUS.md` with current phase, accepted commit, exact next task, tests and screenshots, device/profile, unresolved issues, and commands. A new model reads this plan, the status file, and its worker packet; it should not reread the entire conversation or rerun repository research without a specific need.

The adjacent `PALE-HORIZON-HANDOFF.md` contains the resume prompt and bounded worker packets. Only Phase 0 is ready to dispatch now. Later packets become executable after Phase 0 fills in verified dependency and API details.

## Current completion state

Planning and source inspection complete. Chat renamed. No Takram packages installed, no renderer code changed, no Google project configured, and no implementation phase accepted. Next action: Phase 0 on a fresh branch from the current accepted main.
