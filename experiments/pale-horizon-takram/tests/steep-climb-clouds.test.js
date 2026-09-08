import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3, Matrix4 } from 'three'
import { createCloudEffect } from '../src/render/clouds.js'

test('createCloudEffect configures layers with exact 3700m ceiling and zero phantom intervals', () => {
  const camera = new PerspectiveCamera(52, 1, 0.1, 20000)
  const geoFrame = {
    origin: { ellipsoidHeightM: 1500 },
    worldToECEFMatrix: new Matrix4()
  }
  const sunDirection = new Vector3(0.8, 0.5, 0.3).normalize()

  const effect = createCloudEffect(camera, geoFrame, sunDirection, {}, {})

  // Layer 0: lower cumulus deck (2150m - 2800m ellipsoid / 650m - 1300m AGL)
  assert.equal(effect.cloudLayers[0].altitude, 2150)
  assert.equal(effect.cloudLayers[0].height, 650)
  assert.equal(effect.cloudLayers[0].altitude + effect.cloudLayers[0].height, 2800)

  // Layer 1: upper stratocumulus deck (2800m - 3700m ellipsoid / 1300m - 2200m AGL)
  assert.equal(effect.cloudLayers[1].altitude, 2800)
  assert.equal(effect.cloudLayers[1].height, 900)
  assert.equal(effect.cloudLayers[1].altitude + effect.cloudLayers[1].height, 3700)

  // Inactive layers 2 and 3 must be completely zeroed out
  assert.equal(effect.cloudLayers[2].altitude, 0)
  assert.equal(effect.cloudLayers[2].height, 0)
  assert.equal(effect.cloudLayers[2].densityScale, 0)

  assert.equal(effect.cloudLayers[3].altitude, 0)
  assert.equal(effect.cloudLayers[3].height, 0)
  assert.equal(effect.cloudLayers[3].densityScale, 0)

  // Trigger uniform calculation
  effect['updateSharedUniforms'](0.016)
  const uniforms = effect.cloudsPass.currentMaterial.uniforms

  // Total layer bounds must reflect the true 3700m ceiling, NOT a phantom 8000m ceiling
  assert.equal(uniforms.minHeight.value, 2150)
  assert.equal(uniforms.maxHeight.value, 3700)
  assert.equal(uniforms.shadowTopHeight.value, 3700)
  assert.equal(uniforms.shadowBottomHeight.value, 2150)

  // Interval heights must only contain the below-clouds gap (0 to 2150m)
  // and NO phantom interval between 3700m and 7500m
  assert.equal(uniforms.minIntervalHeights.value.x, 0)
  assert.equal(uniforms.maxIntervalHeights.value.x, 2150)
  assert.equal(uniforms.minIntervalHeights.value.y, 0)
  assert.equal(uniforms.maxIntervalHeights.value.y, 0)
  assert.equal(uniforms.minIntervalHeights.value.z, 0)
  assert.equal(uniforms.maxIntervalHeights.value.z, 0)
})

test('createCloudEffect injects robust NaN and black-hole silhouette guards into shaders', () => {
  const camera = new PerspectiveCamera(52, 1, 0.1, 20000)
  const geoFrame = {
    origin: { ellipsoidHeightM: 1500 },
    worldToECEFMatrix: new Matrix4()
  }
  const sunDirection = new Vector3(0.8, 0.5, 0.3).normalize()

  const effect = createCloudEffect(camera, geoFrame, sunDirection, {}, {})

  // 1. CloudsEffect compositing shader guard: rejects NaN and zero-radiance black cutouts
  assert.ok(effect.fragmentShader.includes('if (any(isnan(clouds)) || any(isinf(clouds)))'))
  assert.ok(effect.fragmentShader.includes('if (cloudLum < 1e-4)'))

  // 2. CloudsMaterial raymarching shader guards
  const cloudsMat = effect.cloudsPass.currentMaterial
  assert.ok(cloudsMat.fragmentShader.includes('layerDelta = max(maxLayerHeights - minLayerHeights, vec4(1e-3))'))
  assert.ok(cloudsMat.fragmentShader.includes('media.weight = densitySum > 1e-6 ? density / densitySum : vec4(0.0)'))
  assert.ok(cloudsMat.fragmentShader.includes('if (color.a > 0.0 && max(color.r, max(color.g, color.b)) < 1e-4) color.a = 0.0'))

  // 3. CloudsResolveMaterial temporal history guards
  const resolve = effect.cloudsPass.resolveMaterial
  assert.ok(resolve.fragmentShader.includes('if (any(isnan(outputColor)) || any(isinf(outputColor)))'))
  assert.ok(resolve.fragmentShader.includes('else if (outputColor.a > 0.0 && max(outputColor.r, max(outputColor.g, outputColor.b)) < 1e-4)'))
})
