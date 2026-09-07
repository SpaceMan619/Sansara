// Closed, allocation-free camera path. Heights are metres above the local origin,
// not ellipsoid heights. One lap crosses both cloud layers and returns below them.
export const CLOUD_TOUR_SECONDS = 120

export function sampleCloudTour(seconds, position, target) {
  const phase = ((seconds % CLOUD_TOUR_SECONDS) / CLOUD_TOUR_SECONDS) * Math.PI * 2
  position.set(600 * Math.sin(phase), 300 + 1600 * (1 - Math.cos(phase)), 600 * Math.cos(phase))
  target.set(position.x + 1000 * Math.cos(phase), position.y, position.z - 1000 * Math.sin(phase))
  return position.y < 1000 ? 'Below clouds' : position.y > 2800 ? 'Above clouds' : 'Cloud-layer crossing'
}
