import { terrainHeight } from '../generated/terrainField.js'
import { computeTerrainBiomeColor } from './terrainColor.js'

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
  const scratchRgb = [0, 0, 0]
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

      computeTerrainBiomeColor(y, ny, scratchRgb)
      colors.set(scratchRgb, i)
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
