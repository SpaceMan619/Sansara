import test from "node:test"
import assert from "node:assert/strict"
import { PerspectiveCamera, Vector3 } from "three"
import { CLOUD_RESOLUTION_PRESETS, createCloudEffect } from "../src/render/clouds.js"

test("CLOUD_RESOLUTION_PRESETS exports standard resolution scales including flight 0.65x", () => {
  assert.equal(CLOUD_RESOLUTION_PRESETS.performance, 0.5)
  assert.equal(CLOUD_RESOLUTION_PRESETS.flight, 0.65)
  assert.equal(CLOUD_RESOLUTION_PRESETS.balanced, 0.75)
  assert.equal(CLOUD_RESOLUTION_PRESETS.high, 1.0)
})

function createTestFixtures() {
  const camera = new PerspectiveCamera(50, 1, 0.1, 1000)
  const geoFrame = {
    origin: { ellipsoidHeightM: 1500 },
    worldToECEFMatrix: { elements: new Float32Array(16) }
  }
  const sunDirection = new Vector3(0, 1, 0)
  const textures = {}
  const assets = {}
  return { camera, geoFrame, sunDirection, textures, assets }
}

test("createCloudEffect defaults to 0.65 resolution scale when flightMode is true", () => {
  const { camera, geoFrame, sunDirection, textures, assets } = createTestFixtures()
  const effect = createCloudEffect(camera, geoFrame, sunDirection, textures, assets, {
    flightMode: true
  })
  assert.equal(effect.resolutionScale, 0.65)
})

test("createCloudEffect defaults to balanced 0.75 resolution scale when flightMode is false or omitted", () => {
  const { camera, geoFrame, sunDirection, textures, assets } = createTestFixtures()
  const effect = createCloudEffect(camera, geoFrame, sunDirection, textures, assets)
  assert.equal(effect.resolutionScale, 0.75)
})

test("createCloudEffect respects explicit resolutionScale overrides", () => {
  const { camera, geoFrame, sunDirection, textures, assets } = createTestFixtures()
  const effect = createCloudEffect(camera, geoFrame, sunDirection, textures, assets, {
    flightMode: true,
    resolutionScale: 0.5
  })
  assert.equal(effect.resolutionScale, 0.5)
})
