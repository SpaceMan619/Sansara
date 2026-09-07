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
      const high = Math.min(1, Math.max(0, (y - 80) / 600))
      colors.set([.16 + high * .17, .25 + high * .08, .12 + high * .15], i)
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
