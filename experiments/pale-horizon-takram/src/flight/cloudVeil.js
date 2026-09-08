import { noise2 } from "../generated/terrainField.js"

function clamp01(v) {
  return Math.min(1, Math.max(0, v))
}

function smooth01(v) {
  const t = clamp01(v)
  return t * t * (3 - 2 * t)
}

/**
 * Computes cockpit fog / veiling opacity based on camera penetration
 * through cloud layer 0 (650m–1550m) and layer 1 (1300m–2200m),
 * modulated by 3D spatial position inside the cloud volume.
 *
 * @param {number} x - Camera local X coordinate (m)
 * @param {number} y - Camera local altitude Y coordinate (m)
 * @param {number} z - Camera local Z coordinate (m)
 * @returns {number} Veil opacity in range [0, 0.90]
 */
export function computeCloudVeilOpacity(x, y, z) {
  // Layer 0: 650m – 1550m (900m thickness, 180m entry/exit boundary blend)
  const p0 = smooth01((y - 650) / 180) * smooth01((1550 - y) / 180)

  // Layer 1: 1300m – 2200m (900m thickness, 180m entry/exit boundary blend)
  const p1 = smooth01((y - 1300) / 180) * smooth01((2200 - y) / 180)

  const altitudePen = Math.max(p0, p1)
  if (altitudePen <= 0.001) return 0

  // Spatial volume modulation (cumulus billows and pockets)
  const billow = 0.70 + 0.22 * noise2(x * 0.0006, z * 0.0006) + 0.08 * noise2(x * 0.0018, z * 0.0018)
  const density = clamp01(billow)

  return Math.min(0.90, altitudePen * (0.35 + 0.65 * density))
}
