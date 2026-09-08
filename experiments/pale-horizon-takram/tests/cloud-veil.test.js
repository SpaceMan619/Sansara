import test from "node:test"
import assert from "node:assert/strict"
import { computeCloudVeilOpacity } from "../src/flight/cloudVeil.js"

test("cloud veil opacity is zero below cloud layer 0 and above cloud layer 1", () => {
  // Ground level (runway altitude ~0m)
  assert.equal(computeCloudVeilOpacity(0, 0, 0), 0)
  assert.equal(computeCloudVeilOpacity(100, 200, -300), 0)
  assert.equal(computeCloudVeilOpacity(-500, 649, 1200), 0)
  assert.equal(computeCloudVeilOpacity(0, 650, 0), 0)

  // Above cloud layer 1 (> 2200m)
  assert.equal(computeCloudVeilOpacity(0, 2200, 0), 0)
  assert.equal(computeCloudVeilOpacity(500, 2201, -200), 0)
  assert.equal(computeCloudVeilOpacity(0, 3000, 0), 0)
  assert.equal(computeCloudVeilOpacity(-1000, 5000, 1000), 0)
})

test("cloud veil opacity smoothly penetrates layer 0 (650m-1550m) and layer 1 (1300m-2200m)", () => {
  // Entry into layer 0
  const op700 = computeCloudVeilOpacity(0, 700, 0)
  const op800 = computeCloudVeilOpacity(0, 800, 0)
  const op1000 = computeCloudVeilOpacity(0, 1000, 0)

  assert.ok(op700 > 0, "should be positive when penetrating layer 0")
  assert.ok(op800 > op700, "opacity should increase deeper in layer 0")
  assert.ok(op1000 >= 0.15 && op1000 <= 0.28, "core of layer 0 should have gentle atmospheric mist")

  // Overlap region around 1400m - 1425m
  const op1400 = computeCloudVeilOpacity(0, 1400, 0)
  const op1425 = computeCloudVeilOpacity(0, 1425, 0)
  assert.ok(op1400 >= 0.15 && op1400 <= 0.28, "overlap region at 1400m should maintain mist")
  assert.ok(op1425 >= 0.15 && op1425 <= 0.28, "overlap midpoint at 1425m should maintain mist without dip")

  // Core of layer 1 (around 1750m)
  const op1750 = computeCloudVeilOpacity(0, 1750, 0)
  assert.ok(op1750 >= 0.15 && op1750 <= 0.28, "core of layer 1 should maintain gentle mist")

  // Exit from layer 1 near 2150m
  const op2150 = computeCloudVeilOpacity(0, 2150, 0)
  assert.ok(op2150 > 0 && op2150 < op1750, "approaching cloud ceiling should diminish opacity")
})

test("cloud veil opacity modulates based on horizontal position within cloud volume", () => {
  // Sample multiple (x, z) coordinates at a fixed altitude inside clouds
  const samples = []
  for (let x = -2000; x <= 2000; x += 500) {
    for (let z = -2000; z <= 2000; z += 500) {
      const op = computeCloudVeilOpacity(x, 1100, z)
      samples.push(op)
      assert.ok(op >= 0.05 && op <= 0.28, `opacity ${op} should stay in subtle mist range`)
    }
  }

  // Verify that spatial variation is present (not a uniform flat constant across space)
  const min = Math.min(...samples)
  const max = Math.max(...samples)
  assert.ok(max - min > 0.02, `should exhibit spatial density variation (max ${max}, min ${min})`)
})

test("cloud veil opacity modulates 3D spatial density across vertical ascents", () => {
  // Sample multiple altitudes within the core cloud deck where envelope penetration is 1.0
  const vertSamples = []
  for (let y = 950; y <= 1150; y += 25) {
    vertSamples.push(computeCloudVeilOpacity(0, y, 0))
  }
  const min = Math.min(...vertSamples)
  const max = Math.max(...vertSamples)
  assert.ok(max - min > 0.005, `vertical climb should encounter 3D billow variation (diff ${max - min})`)
})
