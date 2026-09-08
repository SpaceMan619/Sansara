import { terrainHeight } from '../generated/terrainField.js'

self.onmessage = () => {
  const segments = 256
  const size = 12000
  const positions = new Float32Array((segments + 1) ** 2 * 3)
  const colors = new Float32Array(positions.length)
  const indices = new Uint32Array(segments * segments * 6)
  for (let row = 0; row <= segments; row++) {
    for (let col = 0; col <= segments; col++) {
      const x = size * (col / segments - .5)
      const z = size * (row / segments - .5)
      const y = terrainHeight(x, -z)
      const i = (row * (segments + 1) + col) * 3
      positions.set([x, y, z], i)
    }
  }

  // Slope-based organic coloring: steep rock cliffs, lush valleys, and snow-capped peaks
  const step = size / segments
  for (let row = 0; row <= segments; row++) {
    for (let col = 0; col <= segments; col++) {
      const idx = row * (segments + 1) + col
      const i = idx * 3
      const y = positions[i + 1]

      // Height of 4-way neighbors
      const yL = positions[(row * (segments + 1) + Math.max(0, col - 1)) * 3 + 1]
      const yR = positions[(row * (segments + 1) + Math.min(segments, col + 1)) * 3 + 1]
      const yD = positions[(Math.max(0, row - 1) * (segments + 1) + col) * 3 + 1]
      const yU = positions[(Math.min(segments, row + 1) * (segments + 1) + col) * 3 + 1]

      const dx = (yR - yL) / ((col < segments ? 1 : 0) + (col > 0 ? 1 : 0))
      const dz = (yU - yD) / ((row < segments ? 1 : 0) + (row > 0 ? 1 : 0))
      const ny = step / Math.hypot(dx, dz, step)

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

      colors.set([r, g, b], i)
    }
  }
  let i = 0
  for (let row = 0; row < segments; row++) {
    for (let col = 0; col < segments; col++) {
      const a = row * (segments + 1) + col
      const b = a + segments + 1
      indices.set([a, b, a + 1, b, b + 1, a + 1], i)
      i += 6
    }
  }
  self.postMessage({ positions, colors, indices }, [positions.buffer, colors.buffer, indices.buffer])
}
