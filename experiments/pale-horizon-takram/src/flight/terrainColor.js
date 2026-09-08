/**
 * Computes organic biome RGB colors based on elevation (y) and slope (ny = normal.y).
 *
 * Requirements:
 * - Steep rock/slate cliffs on slopes (ny < 0.75)
 * - Lush alpine grass in valleys and plateaus (ny >= 0.75)
 * - Snow caps on high summits (y > 750m) with slope-sensitive retention
 * - Shoreline sand at water margins (y < -30m)
 *
 * @param {number|{y: number, ny: number}} arg1 - Altitude in meters or object with { y, ny }
 * @param {number} [arg2] - Normal dot Up (ny) if arg1 is numeric
 * @param {Float32Array|number[]} [target] - Optional 3-element buffer for [r, g, b] to avoid GC allocations
 * @returns {{r: number, g: number, b: number}|Float32Array|number[]} Color in [0, 1] range
 */
export function computeTerrainBiomeColor(arg1, arg2, target) {
  const y = typeof arg1 === "object" && arg1 !== null ? arg1.y : arg1
  const ny = typeof arg1 === "object" && arg1 !== null ? arg1.ny : arg2

  // 1. Base valley grass & subalpine/alpine meadow (valleys and high plateaus)
  const elevNorm = Math.min(1, Math.max(0, y / 500))
  let r = 0.16 + elevNorm * 0.06
  let g = 0.27 + elevNorm * 0.03
  let b = 0.11 + elevNorm * 0.04

  // 2. Steep slope rock factor (slate & basalt cliffs on slopes normal.y < 0.75)
  // When ny >= 0.75, rockSlope is 0, preserving lush grass in valleys and flat plateaus.
  const rockSlope = 1 - Math.min(1, Math.max(0, (ny - 0.55) / 0.20))
  const altExposure = Math.min(1, Math.max(0, (y - 400) / 450))
  const totalRock = Math.min(1, rockSlope * (1 + altExposure * 0.5))

  const rockR = 0.23 + (1 - ny) * 0.05
  const rockG = 0.23 + (1 - ny) * 0.04
  const rockB = 0.24 + (1 - ny) * 0.04

  r = r * (1 - totalRock) + rockR * totalRock
  g = g * (1 - totalRock) + rockG * totalRock
  b = b * (1 - totalRock) + rockB * totalRock

  // 3. Snow caps on high summits and ridgelines (above 750m)
  // Snow sticks to ridges and peaks (ny > 0.50) but sheds on sheer cliffs
  if (y > 750) {
    const snowElev = Math.min(1, (y - 750) / 250)
    const snowSlope = Math.min(1, Math.max(0, (ny - 0.50) / 0.20))
    const snow = snowElev * snowSlope
    r = r * (1 - snow) + 0.88 * snow
    g = g * (1 - snow) + 0.90 * snow
    b = b * (1 - snow) + 0.94 * snow
  }

  // 4. Shoreline sand at water margin (y < -30m approaching water level -42m)
  if (y < -30) {
    const shore = Math.min(1, (-30 - y) / 12)
    r = r * (1 - shore) + 0.26 * shore
    g = g * (1 - shore) + 0.24 * shore
    b = b * (1 - shore) + 0.18 * shore
  }

  if (target) {
    target[0] = r
    target[1] = g
    target[2] = b
    return target
  }
  return { r, g, b }
}
