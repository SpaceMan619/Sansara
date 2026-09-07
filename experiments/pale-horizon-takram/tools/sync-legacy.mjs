import { copyFile, mkdir } from 'node:fs/promises'

// Derived copies are build inputs, never a second editable source of truth.
const root = new URL('../', import.meta.url)
const legacy = new URL('../../pale-horizon/', import.meta.url)
const files = [
  ['src/flight/flightController.js', 'src/generated/flightController.js'],
  ['src/world/terrainField.js', 'src/generated/terrainField.js'],
  ['src/audio/flightSound.js', 'src/generated/flightSound.js'],
  ['public/models/f22-low.glb', 'public/legacy/f22-low.glb'],
  ['ATTRIBUTION.md', 'public/legacy/ATTRIBUTION.md'],
  ...['engine-core-loop.mp3', 'airflow-loop.mp3', 'afterburner-loop.mp3', 'runway-roll-loop.mp3', 'touchdown.mp3', 'CREDITS.md']
    .map(name => [`public/audio/flight/${name}`, `public/legacy/audio/${name}`])
]
for (const [source, destination] of files) {
  const target = new URL(destination, root)
  await mkdir(new URL('./', target), { recursive: true })
  await copyFile(new URL(source, legacy), target)
}
