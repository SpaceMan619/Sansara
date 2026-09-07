# Takram asset inventory

Inventory date: 2026-09-07. Takram atmosphere `0.19.1`, clouds `0.7.6`, and geospatial `0.9.1` use the MIT license and map to source commit `2edc360409d64e4bc0559e2f29170bcb15db495f`.

Upstream `.gitattributes` routes `*.bin`, `*.png`, and `*.exr` through Git LFS. Every payload listed below from the atmosphere/cloud npm packages was inspected as extracted data; none begins with Git LFS pointer text. Phase 0 localizes no runtime asset because its owned paths exclude `public/`. Phase 1 and Phase 2 must copy approved payloads from the pinned npm packages into package-local public paths or generate them locally. They must not use Takram's default `media.githubusercontent.com` URLs.

## Atmosphere data

Phase 1 will generate atmosphere LUTs with `PrecomputedTexturesGenerator`, so no atmosphere data file is required at startup. The package supplies these alternatives:

| File | Bytes | Shape/use | SHA-256 | Decision |
|---|---:|---|---|---|
| `transmittance.exr` | 27,977 | 256×64 LUT | `aef6aba1a70ac159e92495feed1dfb62755f3acd918d954f28638c95f999af1b` | Deferred; generator chosen |
| `scattering.exr` | 4,094,331 | 256×128×32 LUT flattened to 256×4096 | `6e6331c196f3d6c524543062bfe9d5fcf52201ac3d62cd443dfedfe58a53b2ce` | Deferred; generator chosen |
| `irradiance.exr` | 2,253 | 64×16 LUT | `ca1cbc65648055b496389a08aa60fc7e529f59290dd36f4ee0a3aecda4085d87` | Deferred; generator chosen |
| `higher_order_scattering.exr` | 3,583,044 | 256×128×32 higher-order LUT | `ba8a7e76db3f3f2f2bfc655a9bb986e85b1ef2e001085adc9db686ac368a4f5e` | Deferred; generator chosen |
| `single_mie_scattering.exr` | 1,949,394 | Optional when combined scattering is disabled | `ece93d6c6aca2ed6b30c61c63eeba6294bd872c635ccca53e0359af790e727fe` | Not needed for the chosen defaults |
| `transmittance.bin` | 131,072 | Half-float binary alternative | `a2a0dd1464048d92e7bfdf385a9108e8d9c3e2748684f1f64523587d5894180a` | Deferred |
| `scattering.bin` | 8,388,608 | Half-float binary alternative | `82c505fe6e3b7f1995c650cc8a1478f42bd510029bf63845e9485c078aef6617` | Deferred |
| `irradiance.bin` | 8,192 | Half-float binary alternative | `126bd4ff0419e04c877639caf9e3cd64a139ae511cf315a23a0c989fc47b51a5` | Deferred |
| `higher_order_scattering.bin` | 8,388,608 | Half-float higher-order alternative | `857847f34fc9c856866506015a3d3fc4bd60c18eaf961bde8d6e567df503d6bc` | Deferred |
| `single_mie_scattering.bin` | 8,388,608 | Optional binary Mie data | `0d40b0f08cc8cc14ced4f3ea8a83ff9a3a0ee75d8c90665ff456dba176a958ee` | Not needed for the chosen defaults |
| `stars.bin` | 90,960 | Optional star catalogue | `2fa0fd8318c85e9b0c8e318d84278d00e0610784e57a20e06b5715763bf4d5d6` | Defer until stars enter scope |

Installed source path: `node_modules/@takram/three-atmosphere/assets/`. The package's default URL uses asset revision `eac103980f20c0956f2d3215833e73514be08462`; it is recorded for provenance only and must not become a production request.

## Cloud data

Preview implementation update: all five payloads below have now been copied into `public/clouds/`. The STBN payload matches its recorded SHA-256. The upstream MIT license from commit `2edc360409d64e4bc0559e2f29170bcb15db495f` is included beside them. Runtime URLs are relative to the Vite base; no upstream media URL is fetched by the app.

These payloads are required when Phase 2 enables the default cloud path:

| File | Bytes | Shape/use | SHA-256 | Decision |
|---|---:|---|---|---|
| `local_weather.png` | 679,653 | 512×512 RGBA weather | `b84daef855dc5eebcc9b174fe832ba75a98e44b846dde201bce354417cc08031` | Copy package payload locally in Phase 2 |
| `shape.bin` | 2,097,152 | 128³ unsigned-byte shape noise | `ef65cf6156894720c00bf572c49e3e254f8899c4b5158246e5a35a1922e2519c` | Copy package payload locally in Phase 2 |
| `shape_detail.bin` | 32,768 | 32³ unsigned-byte detail noise | `c09112199c6e0281b74ff5283c11c2943ae082650b9b67978cf5d59ed2956e4f` | Copy package payload locally in Phase 2 |
| `turbulence.png` | 49,691 | 128×128 RGBA turbulence | `ec2b1b0af4a6a6104102b21e58beb300b0a3d334c0281d84fde8c91d322910f9` | Copy package payload locally in Phase 2 |
| `stbn.bin` | 1,048,576 | 128×128×64 unsigned-byte blue noise | `51f52f21e5578384585050390821a0a486dcb81e11a716fa7b92fbb6515ba852` | Not shipped in geospatial npm package; fetch once from the pinned upstream asset revision, verify hash, then localize in Phase 2 |

The first four files come from `node_modules/@takram/three-clouds/assets/`; their upstream default URL revision is `45a1c6c1bb9fd38b3680fd120795ff4c32df68ff`. `stbn.bin` was downloaded to a temporary directory from `packages/core/assets/stbn.bin` at asset revision `9627216cc50057994c98a2118f3c4a23765d43b9`; the inspected payload is real binary data, not a pointer. That URL is provenance, not a runtime fallback.

## Shaders

GLSL sources ship inside the npm packages and their compiled JavaScript entries. Vite bundles the imported shader strings, so production must make no separate shader request and must not copy these files to `public/`.

Atmosphere shader sources, with extracted byte sizes:

```text
aerialPerspectiveEffect.frag 12376  aerialPerspectiveEffect.vert 2258
bruneton/common.glsl 12827         bruneton/definitions.glsl 5069
bruneton/precompute.glsl 29188     bruneton/runtime.glsl 21469
lightingMask.frag 2146             precompute/directIrradiance.frag 508
precompute/indirectIrradiance.frag 802
precompute/multipleScattering.frag 822
precompute/scatteringDensity.frag 843
precompute/singleScattering.frag 878
precompute/transmittance.frag 386  sky.frag 2903
sky.glsl 2395                      sky.vert 1679
stars.frag 1440                    stars.vert 1492
```

Cloud shader sources:

```text
catmullRomSampling.glsl 4990       cloudShape.frag 2636
cloudShapeDetail.frag 1962         clouds.frag 31688
clouds.glsl 6075                   clouds.vert 2422
cloudsEffect.frag 390              cloudsResolve.frag 5478
cloudsResolve.vert 173             localWeather.frag 1612
parameters.glsl 1674               perlin.glsl 8173
shadow.frag 6151                   shadow.vert 173
shadowResolve.frag 1897            shadowResolve.vert 173
structuredSampling.glsl 3127       tileableNoise.glsl 3001
turbulence.frag 1277               types.glsl 253
varianceClipping.glsl 3504
```

The extracted atmosphere and cloud shader trees total 186,310 bytes. Shared GLSL helpers under `@takram/three-geospatial/src/shaders/` are also package code and follow the same bundle-only decision. All shader provenance is the package version and source commit named at the top of this file.
