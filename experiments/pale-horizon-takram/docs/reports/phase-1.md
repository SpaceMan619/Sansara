# Phase 1 atmosphere report

Status: implemented locally after the bounded Luna worker attempt returned no files and no API blocker.

The package now provides a plain Three.js `AtmosphereSystem`, a deterministic material-response scene, and a machine-readable empty runtime asset manifest. The system follows the pinned Takram light-source recipe: one sky material, one sun directional light, one sky light probe, aerial perspective without post-process material lighting, locally generated LUTs, and one AGX tone-mapping effect.

Runtime assets and requests: none. The transmittance, scattering, higher-order scattering, and irradiance LUTs are generated on the local GPU. There are no GitHub, CDN, map, or provider URLs in the Phase 1 modules.

Coordinator wiring: create the test scene and camera first, then construct `AtmosphereSystem` with the shared renderer, scene, camera, and `GeoFrame`. Await `ready` before starting the animation loop. On each frame call `update(frameContext)` before `render(deltaSeconds)`. Keep renderer/camera resize in the entry point and pass the same CSS dimensions to `resize`. Dispose the atmosphere before disposing the test scene and renderer.

Lifecycle: initialization failures reject `ready` with an atmosphere-specific error. Disposal is idempotent, removes owned scene nodes, disposes composer passes/effects, releases generated LUT textures, and safely queues generator disposal if initialization is still active. `resetHistory()` is an explicit Phase 1 no-op because there is no temporal effect yet.

Verified after integration: the production build renders the sky and both material fixtures. A PMREM environment is captured once from the atmospheric sky for specular response; the diffuse sky probe intensity is then zero to avoid duplicate indirect light. Orbit controls respond. Page reloads and viewport changes render without console errors. Nine tests pass and React Doctor reports 100/100. Deliberate LUT failure and same-renderer resource-count testing remain pending. The subsequent cloud preview is documented in STATUS.md.
