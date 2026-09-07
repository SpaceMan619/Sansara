# Phase 0 compatibility record

Checked on 2026-09-07 in `/private/tmp/pale-horizon-takram-phase0` at base `021e0684a61437ea1613c76bcf13b7b5a93f5d51`. The host used Node.js `25.4.0`, npm `11.8.0`, and macOS 27.0 build `26A5425a` on arm64.

## Accepted package set

All direct versions are exact in `package.json`, and npm lockfile version 3 records the transitive tree.

| Package | Installed version | Purpose |
|---|---:|---|
| `three` | `0.181.2` | WebGL2 renderer and math |
| `postprocessing` | `6.38.0` | Composer used by Takram's GLSL effects |
| `@takram/three-atmosphere` | `0.19.1` | GLSL atmosphere, sky, lights, and LUT generation |
| `@takram/three-clouds` | `0.7.6` | GLSL cloud effect |
| `@takram/three-geospatial` | `0.9.1` | Earth math and Takram texture loaders |
| `vite` | `8.1.5` | Development and static production build |

The three Takram tags peel to upstream commit `2edc360409d64e4bc0559e2f29170bcb15db495f`: `atmosphere@0.19.1`, `clouds@0.7.6`, and `core@0.9.1`.

`three@0.182.0` was rejected because `postprocessing@6.38.0` declares `three >=0.157.0 <0.182.0`; npm returned `ERESOLVE`. The accepted `three@0.181.2` is the newest patch inside that range. No force or legacy-peer resolver option was used.

## Vanilla peer installation

Takram's atmosphere and clouds manifests mark React peers optional. The geospatial `0.9.1` manifest does not mark its `react` and `@react-three/fiber` peers optional, although its vanilla entry imports successfully without either package. npm 11 therefore installs React peers by default.

For this package, use:

```sh
npm ci --omit=peer
```

After `npm prune --omit=peer`, direct vanilla imports of all three Takram packages, `three`, and `postprocessing` succeeded. React, R3F, React postprocessing, and Babylon are absent from the installed runtime. A full `npm ls --depth=1` reports the omitted geospatial peers as unmet; this is package metadata, not a runtime import failure. The production bundle must remain the final check that `/r3f` code was not included.

## Phase 1 atmosphere recipe

The pinned vanilla example uses light-source lighting for ordinary Three.js materials. Follow this order:

1. Create `SkyMaterial`, apply it to a `Mesh(new PlaneGeometry(2, 2), skyMaterial)`, set `frustumCulled = false`, and add it to the scene.
2. Create `SunDirectionalLight({ distance: 300 })`, add both the light and its target, then create and add `SkyLightProbe`.
3. Create `AerialPerspectiveEffect(camera)` without `sunLight` or `skyLight` post-process flags. This avoids applying Lambertian post-process lighting over already lit `MeshStandardMaterial` or `MeshPhysicalMaterial` objects.
4. Set `renderer.toneMapping = NoToneMapping`. Build a `postprocessing` composer with `HalfFloatType`, `RenderPass(scene, camera)`, `EffectPass(camera, aerialPerspective)`, and one final `ToneMappingEffect`. Lens flare and Takram geospatial effects are omitted; that package is not installed.
5. Generate LUTs locally with `const generator = new PrecomputedTexturesGenerator(renderer)` and `await generator.update()`. Assign `generator.textures` to `skyMaterial` and `aerialPerspective`, assign `textures.transmittanceTexture` to `sunLight.transmittanceTexture`, and assign `textures.irradianceTexture` to `skyLight.irradianceTexture`. Call `generator.dispose({ textures: false })` only after the texture owner is established.
6. Copy `geoFrame.worldToECEFMatrix` into `skyMaterial.worldToECEFMatrix`, `sunLight.worldToECEFMatrix`, `skyLight.worldToECEFMatrix`, and `aerialPerspective.worldToECEFMatrix`. The application matrix maps local X east, Y up, Z south into ECEF metres.
7. Get the sun direction with `getSunDirectionECEF(date, sunDirection)`, copy it to the four atmosphere objects, then call `sunLight.update()` and `skyLight.update()` before rendering.
8. On resize, update the camera projection, renderer, and composer from the same CSS dimensions and pixel ratio. `AtmosphereSystem.ready` resolves only after LUT generation succeeds. Its Phase 1 `resetHistory()` is a documented no-op because no temporal effect exists yet.

The installed `SunDirectionalLight` source accepts a `transmittanceTexture` parameter type but assigns the texture property after construction in the official vanilla example. Phase 1 must keep that verified property assignment.

## Phase 2 cloud wiring record

The pinned vanilla example constructs `CloudsEffect(camera)`, sets `coverage`, sun direction, and texture properties, then places `new EffectPass(camera, clouds, aerialPerspective)` after a `NormalPass` when post-process lighting needs normals. With the Phase 1 light-source approach, retain ordinary material lights and use the same clouds-before-aerial effect order.

Copy the same GeoFrame matrix to `clouds.worldToECEFMatrix` and `aerialPerspective.worldToECEFMatrix`. Assign the atmosphere LUT object to both effects. Route cloud change events exactly:

```js
switch (event.property) {
  case 'atmosphereOverlay':
    aerialPerspective.overlay = clouds.atmosphereOverlay
    break
  case 'atmosphereShadow':
    aerialPerspective.shadow = clouds.atmosphereShadow
    break
  case 'atmosphereShadowLength':
    aerialPerspective.shadowLength = clouds.atmosphereShadowLength
    break
}
```

Load local weather and turbulence with `TextureLoader`; use `DataTextureLoader(Data3DTexture, parseUint8Array, size)` for the 128³ shape and 32³ detail data, and `STBNLoader` for the 128×128×64 blue-noise data. Set the filtering, wrapping, `RedFormat` for 3D shape textures, and `NoColorSpace` exactly as the pinned vanilla example does.

`CloudsEffect` exposes `setSize`, `setDepthTexture`, `qualityPreset`, `temporalUpscale`, and atmosphere composition outputs. It does not expose a public history-reset method. Phase 2 must settle effect reconstruction and disposal with a repeated-create browser test before claiming that `resetHistory(reason)` is implemented. No default GitHub asset URL may be used while that point remains open.

## Phase 1 packet

Create only `src/render/atmosphere.js`, `src/render/testScene.js`, `src/render/assetManifest.js`, approved files under `public/atmosphere/`, and `docs/reports/phase-1.md`. Implement the application `AtmosphereSystem` with the recipe above, one deterministic runway/test-object scene, local LUT generation, a single tone-mapping pass, resize/disposal handling, and no clouds or provider requests. Verify a failed LUT initialization, diffuse and metallic response, horizon and sun direction, resize, and repeated create/dispose cycles before the coordinator wires `src/main.js`.
