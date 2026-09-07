# Pale Horizon implementation handoff

Read `PALE-HORIZON-PLAN.md` in this folder first. The plan was prepared on 2026-09-06 against main commit `021e0684a61437ea1613c76bcf13b7b5a93f5d51`. Verify present state instead of resetting to that revision.

## Paste this after switching to Sol

```text
Continue Pale Horizon using the adjacent PALE-HORIZON-PLAN.md and this handoff.
The goal is Takram's actual volumetric clouds and atmospheric lighting, then
regional flight over real terrain. Begin with Phase 0 only, in a new branch
from the latest accepted main of /Users/pegasus/sikh-avatar.

Use a parallel experiments/pale-horizon-takram/ package with plain Three.js,
WebGL2, and Takram's existing GLSL cloud pipeline. Preserve the Babylon build.
Do not port Takram to Babylon, mix WebGPU atmosphere with WebGL clouds,
rewrite flight physics, or implement Google streaming in Phase 0.

Inspect actual upstream examples and resolve exact compatible package versions.
Source-manifest versions in the plan are candidates, not a verified lockfile.
Create the harness, coordinate contracts, asset inventory, COMPATIBILITY.md,
and STATUS.md. Copy these two planning documents into the new package's docs
so later phases can find them. Finish the Phase 0 verification and report its
accepted or blocked gate, with a concrete next task. Leave production routing
unchanged. Do not activate paid services or push a release as part of this phase.

Use Luna Max only for a bounded task with verified interfaces and exact owned
files. Default to working directly if delegation is unavailable. Record the
actual model/effort when observable; never claim an agent was launched if it
wasn't. User's requested Sol/Luna workflow takes precedence over an installed
orchestration skill's conflicting routing defaults.
```

## Common execution rules

The coordinator reads the code before assigning files and fills missing details from `COMPATIBILITY.md`. Never dispatch all packets at once. Each worker must preserve concurrent changes and return a blocker for required edits outside ownership. A task's report is evidence to inspect, not automatic acceptance.

Proposed package prefix below: `experiments/pale-horizon-takram/`. All filenames are planned until Phase 0 creates them. Child tasks also own their exact report file under `docs/reports/`; the coordinator alone updates `STATUS.md`, dependency files, and the entry point unless explicitly assigned.

Run existing regression commands from the repository root when touching a shared interface:

```sh
node tests/selector.test.cjs
npm --prefix experiments/pale-horizon test
```

Once Phase 0 defines the new scripts:

```sh
npm --prefix experiments/pale-horizon-takram ci
npm --prefix experiments/pale-horizon-takram test
npm --prefix experiments/pale-horizon-takram run build
git diff --check
```

Use the browser tools available in the execution environment for visual verification. A Node mock cannot verify volumetric appearance, shaders, GPU cost, or a real device's heat. Measure those separately and label what wasn't observed. Run expensive builds/scans once per meaningful checkpoint; repeat only after a change or failed check.

Every return uses this schema:

```text
STATUS: complete | partial | blocked
PHASE:
BASE AND HEAD:
OBJECTIVE:
CHANGES: actual files and behaviour
VERIFIED: exact commands, outputs, browser/device/profile, artifact paths
JUDGMENT CALLS:
GAPS:
NEXT TASK:
```

## Packet 0: baseline, compatibility, and shell (Sol)

OBJECTIVE
Produce a reproducible starting point so later workers don't guess package APIs or coordinate conventions.

FILES AND OWNERSHIP
Create only the new package's `package.json`, lockfile, `vite.config.js`, `index.html`, `.gitignore`, `.env.example` with no real values, `src/main.js`, `src/contracts.js`, `src/geo/geoFrame.js`, `src/bench/benchmark.js`, `tests/contracts.test.js`, and `docs/` files. Existing Pale Horizon and rooms.html are read-only. If a repository-level config change is necessary, return it as a proposed scoped edit before widening ownership.

INTERFACES
Use the application contracts in the plan. Provide `dev`, `test`, `build`, and `preview` scripts. `?bench=1` is opt-in instrumentation. Provider is `none` by default. New static build uses a relative base and a module worker-compatible setup.

CONSTRAINTS
Reinspect main/worktrees first. Never use the old detached selector worktree as the base. Record the exact upstream revision and installed versions; preserve the lockfile. No paid APIs, no flight-physics edits, no full monorepo install, and no fake performance numbers. Verify optional React peers instead of installing a React application by habit.

VERIFICATION
Existing regressions pass. A minimal Three.js scene builds and renders from the production build on one local origin. Coordinate tests prove handedness, metre scale, Earth/local round trips at multiple origins, and finite matrices. Verify that source asset files are real data rather than LFS pointers. Record device and framebuffer dimensions. Write the precise upstream initialization recipe for atmosphere/cloud integration, including buffers, transforms, and asset-loading calls, into COMPATIBILITY.md.

RETURN
Shared schema, with exact package versions and a Phase 1 packet that no longer contains unknown upstream calls.

## Packet 1: atmosphere (Luna after Sol fixes compatibility)

OBJECTIVE
Render Takram sky and atmospheric lighting over a small deterministic test scene with correct depth and exposure.

FILES AND OWNERSHIP
`src/render/atmosphere.js`, `src/render/testScene.js`, `src/render/assetManifest.js`, approved files under `public/atmosphere/`, `docs/reports/phase-1.md`. The coordinator wires `src/main.js`; do not edit packages or contracts.

INTERFACES
Implement AtmosphereSystem from the plan using the exact COMPATIBILITY.md recipe. Share one renderer, camera, composer, GeoFrame, and sun direction. Expose initialization failure and disposal.

CONSTRAINTS
No clouds yet. One tone-mapping stage. Preserve the selected material-lighting approach. Do not leave GitHub/CDN defaults as unnoticed production dependencies. Keep asset provenance and notices. Do not fabricate lunar/solar helper signatures.

VERIFICATION
New tests/build pass. Inspect diffuse and metallic test objects, horizon, sun direction, camera movement, resize, and a failed atmospheric asset. No doubled lighting, black initial canvas, missing specular environment, or growing resources over repeated dispose/recreate cycles.

RETURN
Shared schema plus fixed-view capture and actual network asset list.

## Packet 2: clouds and temporal state (Sol owns integration)

OBJECTIVE
Reproduce Takram volumetric clouds and keep them stable during a scripted flight-like camera path.

FILES AND OWNERSHIP
`src/render/clouds.js`, `src/render/composer.js`, `src/render/quality.js`, `src/bench/cameraPaths.js`, required cloud assets and their manifest, `tests/quality.test.js`, `docs/reports/phase-2.md`. Coordinator owns entry point wiring. Assign asset collection or a quality control to Luna only with a smaller exact subset.

INTERFACES
CloudSystem consumes the established GeoFrame, camera, atmosphere resources, drawing-buffer dimensions, and quality profile. Follow actual upstream buffer ordering and lighting integration. Populate benchmark fields only when measured.

CONSTRAINTS
Pinned WebGL cloud API. No Google requests. Start with one coherent cloud bank. Do not increase all quality settings to make a still frame look good. Use supported history reset APIs, or recreate the necessary effect if the pinned version exposes no safe reset.

VERIFICATION
Below/inside/above paths, fast banking, sparse clouds over a foreground object, camera teleport, resize, profile switching, background pause/resume, and repeated disposal. Measure ten minutes on the selected device. Record ghosting and failed profiles honestly. Attribute upstream benchmark numbers only as upstream measurements, never as ours.

RETURN
Shared schema plus the first user-facing cloud preview. If the device cannot meet the target, deliver the measured best profile and cheaper fallback; do not silently relax acceptance.

## Packet 3A: flight bridge (Sol)

OBJECTIVE
Drive the Three.js aircraft with the current FlightController and preserve handling.

FILES AND OWNERSHIP
`src/flight/flightBridge.js`, `src/flight/input.js`, `src/render/aircraft.js`, `src/render/chaseCamera.js`, `src/audio/flightAudioBridge.js`, `tests/flightBridge.test.js`, `tools/copy-approved-assets.mjs`, `docs/reports/phase-3a.md`. The legacy controller, audio, assets, and tuning are read-only.

INTERFACES
Existing synchronous terrain height/normal/surface contract, fixed-step integrator, reusable pose conversion, same key mapping and audio inputs. Read production legacy source by relative module import; make the build resolve it and retain attribution.

CONSTRAINTS
Import Babylon math/controller only; no Babylon scene/engine on the new page. Keep model-authoring rotation separate from handedness conversion. Never copy quaternions without basis conversion. Use low/balanced compressed GLBs.

VERIFICATION
Axis fixtures, roll/pitch/yaw signs, forward thrust, interpolation, runway rest, departure, landing/reset, gear/brakes, audio gesture unlock, and background resume. Inspect an aircraft with asymmetric markings or fixtures to detect mirroring. Inspect bundled imports and production asset URLs.

RETURN
Shared schema and any parity delta against the recorded legacy trajectory.

## Packet 3B: procedural scene adapter (Luna)

OBJECTIVE
Display the existing procedural terrain under Takram's sky with matching collision and bounded streaming.

FILES AND OWNERSHIP
`src/world/proceduralWorld.js`, `src/world/terrain.worker.js`, `src/world/water.js`, `src/world/forest.js`, `tests/proceduralAdapter.test.js`, `docs/reports/phase-3b.md`.

INTERFACES
Read the existing pure terrain modules, consume TerrainProvider, and use the Phase 0 coordinate conversion. Transfer worker buffers with defined ownership; keep source terrain functions unchanged.

CONSTRAINTS
No new terrain design or ocean simulation. Account for reflected triangle winding, normals, instance transforms, and tile positions. Release resources on tile replacement and worker termination. Do not import the old Babylon rendering modules.

VERIFICATION
Mesh/collision height samples, normal orientation, seams, repeated tile shifts, worker termination, runway contact, and combined cloud/flight performance. Existing regression tests remain green.

RETURN
Shared schema. Sol integrates 3A and 3B sequentially and owns the combined-scene gate.

## Packet 4: geographic provider proof (Sol, with bounded Luna help)

OBJECTIVE
Establish what real data exists at the proposed locations and demonstrate one region independently of flight physics.

FILES AND OWNERSHIP
`src/geo/locations.js`, `src/world/tilesProvider.js`, `src/world/providerConfig.js`, `src/ui/attribution.js`, `src/ui/providerStatus.js`, `tests/providerLifecycle.test.js`, `docs/reports/phase-4.md`. Coordinator alone owns credential/dependency configuration.

INTERFACES
Use `3d-tiles-renderer` with the accepted Three.js version, GeoFrame and TerrainProvider. Provider-off must work without credentials. Clear attribution derives from loaded data through supported APIs. No paid requests without configured credentials and quota approval.

CONSTRAINTS
Recheck coverage. Rwanda currently lacks a Google 3D marker; don't label procedural buildings as Google Kigali. Ground/collision data must come from an independently licensed source. Store coordinate datum and provenance. Do not extract a collision dataset from Google tiles, bulk-download a city, or commit provider secrets.

VERIFICATION
Airport and route-level coverage, local/ECEF alignment, tile eviction, stale request cancellation, attribution, provider disposal, and 403/429/offline recovery without retry storms. Tests use synthetic local fixtures; live requests need separate observed evidence. Record billing/quota setup without exposing credentials.

RETURN
Shared schema with a concrete choice: Cape Town photogrammetry if verified, Kigali elevation/imagery path if sourced, or an explicit data blocker. A country row or a successful root request alone is insufficient.

## Packet 5: airport and regional flight (Sol)

OBJECTIVE
Allow reliable takeoff, a bounded regional flight, and return to a runway that agrees with the geography.

FILES AND OWNERSHIP
Coordinator assigns exact airport descriptor, ground-provider, frame-shift, and controller-adapter files after Phase 4 fixes the source. Do not dispatch this packet with unresolved file ownership or airport metadata.

INTERFACES
Verified coordinates, heading and datum; synchronous known-ground contract; separate visible tiles and collision; bounded flight region; coherent render-origin updates and cloud history reset.

CONSTRAINTS
No whole-Earth simulation. No implied building collision. No fabricated airport dimensions. No changing flight tuning to conceal terrain mismatch. Missing collision data pauses or limits flight explicitly.

VERIFICATION
Runway rest, takeoff, camera orbit, rebase, route traversal, source outage, return and landing. No visual/collision jump during tile refinement. Recheck altitude above ground versus absolute height. Capture exact source and permissible usage.

RETURN
Shared schema and one verified airport-region preview.

## Packet 6: promotion (Sol)

OBJECTIVE
Publish the accepted experiment through the existing Pale Horizon selector card when release is authorized.

FILES AND OWNERSHIP
Built new experiment assets, deployment configuration actually required, and the smallest rooms.html route change. Keep the card ID/order/style and old fallback URL. Never stage unrelated assets or local notes.

INTERFACES
`current=paleHorizon`, inherited Tab guard, all eight world destinations, single-origin relative routes, production `/Sansara/` path, attribution, and provider-off fallback.

VERIFICATION
Production build through a root static server and a `/Sansara/` mount, cold loading, workers/noise/LUT/models, selector round trip, all existing tests, and an actual device run. Document Google setup separately from the offline procedural experience. Check the actual deployment after a release push; do not equate git success with a live working page.

RETURN
Shared schema with exact commit, deployment result, rollback URL, device measurements, and remaining limitations.

## Status template for the coordinator

```text
Accepted phase:
Accepted base/head:
Current branch/worktree:
Next packet and owner:
Exact owned files:
Dependency lock and upstream SHA:
Commands verified:
Browser/device/resolution/profile:
Visual artifacts:
Known failures and decisions:
Credential/provider state (no secrets):
Release authorization:
```
