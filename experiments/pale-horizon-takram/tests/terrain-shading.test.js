import test from "node:test"
import assert from "node:assert/strict"
import { computeTerrainBiomeColor } from "../src/flight/terrainColor.js"

test("valley flat grass has rich green tones (ny >= 0.75, low altitude)", () => {
  const color = computeTerrainBiomeColor({ y: 50, ny: 0.95 })
  assert.ok(color.g > color.r && color.g > color.b, "green should dominate in valley grass")
  assert.ok(color.r < 0.20, "red component should be low for grass")
})

test("high altitude plateaus maintain lush alpine grass on flat terrain (ny >= 0.75)", () => {
  const plateau = computeTerrainBiomeColor({ y: 650, ny: 0.95 })
  assert.ok(plateau.g > plateau.r && plateau.g > plateau.b, "green should dominate on plateaus")
  assert.ok(plateau.g > 0.28, "alpine plateau meadow should be lush and vibrant")
  assert.ok(plateau.b < 0.20, "blue component should stay subdued on grass")
})

test("steep cliffs (ny < 0.75) blend slate and basalt rock tones", () => {
  const gentle = computeTerrainBiomeColor({ y: 150, ny: 0.90 })
  const cliff = computeTerrainBiomeColor({ y: 150, ny: 0.50 })

  // Rock should have balanced slate/gray colors where r and g are close
  assert.ok(Math.abs(cliff.r - cliff.g) < 0.02, "rock slate should have neutral grey tones")
  assert.ok(cliff.r > gentle.r, "steep rock cliff should be higher in slate red/gray than grass")
})

test("high altitude summits (y > 750m) exhibit bright snow caps on ridges and peaks", () => {
  const summit = computeTerrainBiomeColor({ y: 950, ny: 0.85 })
  assert.ok(summit.r > 0.70, "snow cap should have high reflectance")
  assert.ok(summit.g > 0.70, "snow cap should have high reflectance")
  assert.ok(summit.b > 0.75, "snow cap should have cool blue/white tint")

  const fullSummit = computeTerrainBiomeColor({ y: 1050, ny: 0.85 })
  assert.ok(fullSummit.b >= 0.90, "full snow peak should reach high snow reflectance")
})

test("sheer vertical cliffs on summits shed snow (ny <= 0.50) exposing dark rock faces", () => {
  const cliffSummit = computeTerrainBiomeColor({ y: 950, ny: 0.40 })
  assert.ok(cliffSummit.r < 0.35, "sheer cliff face should shed snow and expose rock")
  assert.ok(Math.abs(cliffSummit.r - cliffSummit.g) < 0.02, "cliff face should retain slate/basalt tone")
})

test("water margin shoreline (y < -30m) displays warm sand tones", () => {
  const shore = computeTerrainBiomeColor({ y: -40, ny: 0.95 })
  assert.ok(shore.r > 0.22, "sand should have warm golden/tan tone")
  assert.ok(shore.r > shore.b, "sand red should exceed blue")
})

test("computeTerrainBiomeColor supports reusable scratch buffer to eliminate allocations", () => {
  const scratch = [0, 0, 0]
  const result = computeTerrainBiomeColor(100, 0.9, scratch)
  assert.equal(result, scratch)
  assert.ok(scratch[1] > scratch[0] && scratch[1] > scratch[2])
})
