import test from "node:test"
import assert from "node:assert/strict"

function computeBiomeColor({ y, ny }) {
  // 1. Base valley grass & subalpine meadow
  const elevNorm = Math.min(1, Math.max(0, y / 500))
  let r = 0.16 + elevNorm * 0.06
  let g = 0.27 + elevNorm * 0.03
  let b = 0.11 + elevNorm * 0.04

  // 2. Steep slope rock factor (slate & basalt cliffs on slopes normal.y < 0.75)
  const rockSlope = 1 - Math.min(1, Math.max(0, (ny - 0.55) / 0.20))
  const altRock = Math.min(1, Math.max(0, (y - 400) / 450))
  const totalRock = Math.min(1, rockSlope + altRock * 0.7)

  const rockR = 0.23 + (1 - ny) * 0.05
  const rockG = 0.23 + (1 - ny) * 0.04
  const rockB = 0.24 + (1 - ny) * 0.04

  r = r * (1 - totalRock) + rockR * totalRock
  g = g * (1 - totalRock) + rockG * totalRock
  b = b * (1 - totalRock) + rockB * totalRock

  // 3. Snow caps on high summits and ridgelines (above 750m)
  if (y > 750) {
    const snowElev = Math.min(1, (y - 750) / 250)
    const snowSlope = Math.min(1, Math.max(0, (ny - 0.50) / 0.20))
    const snow = snowElev * snowSlope
    r = r * (1 - snow) + 0.88 * snow
    g = g * (1 - snow) + 0.90 * snow
    b = b * (1 - snow) + 0.94 * snow
  }

  // 4. Shoreline sand at water margin
  if (y < -30) {
    const shore = Math.min(1, (-30 - y) / 12)
    r = r * (1 - shore) + 0.26 * shore
    g = g * (1 - shore) + 0.24 * shore
    b = b * (1 - shore) + 0.18 * shore
  }

  return { r, g, b }
}

test("valley flat grass has rich green tones (ny >= 0.75, low altitude)", () => {
  const color = computeBiomeColor({ y: 50, ny: 0.95 })
  assert.ok(color.g > color.r && color.g > color.b, "green should dominate in valley grass")
  assert.ok(color.r < 0.20, "red component should be low for grass")
})

test("steep cliffs (ny < 0.75) blend slate and basalt rock tones", () => {
  const gentle = computeBiomeColor({ y: 150, ny: 0.90 })
  const cliff = computeBiomeColor({ y: 150, ny: 0.50 })

  // Rock should have balanced slate/gray colors where r and g are close
  assert.ok(Math.abs(cliff.r - cliff.g) < 0.02, "rock slate should have neutral grey tones")
  assert.ok(cliff.r > gentle.r, "steep rock cliff should be higher in slate red/gray than grass")
})

test("high altitude summits (y > 750m) exhibit bright snow caps", () => {
  const summit = computeBiomeColor({ y: 950, ny: 0.85 })
  assert.ok(summit.r > 0.70, "snow cap should have high reflectance")
  assert.ok(summit.g > 0.70, "snow cap should have high reflectance")
  assert.ok(summit.b > 0.75, "snow cap should have cool blue/white tint")

  const fullSummit = computeBiomeColor({ y: 1050, ny: 0.85 })
  assert.ok(fullSummit.b >= 0.90, "full snow peak should reach high snow reflectance")
})

test("water margin shoreline (y < -30m) displays warm sand tones", () => {
  const shore = computeBiomeColor({ y: -40, ny: 0.95 })
  assert.ok(shore.r > 0.22, "sand should have warm golden/tan tone")
  assert.ok(shore.r > shore.b, "sand red should exceed blue")
})
