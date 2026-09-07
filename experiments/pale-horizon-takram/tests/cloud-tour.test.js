import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { sampleCloudTour, CLOUD_TOUR_SECONDS } from '../src/bench/cloudTour.js'

test('cloud tour traverses below, within, and above layers without a loop jump', () => {
  const position = new Vector3()
  const target = new Vector3()
  assert.equal(sampleCloudTour(0, position, target), 'Below clouds')
  const start = position.clone()
  assert.equal(sampleCloudTour(30, position, target), 'Cloud-layer crossing')
  assert.equal(sampleCloudTour(60, position, target), 'Above clouds')
  sampleCloudTour(CLOUD_TOUR_SECONDS, position, target)
  assert.ok(position.distanceTo(start) < 1e-8)
  const previous = position.clone()
  for (let frame = 1; frame <= 7200; frame++) {
    sampleCloudTour(frame / 60, position, target)
    assert.ok(position.distanceTo(previous) < 2)
    assert.ok(Math.abs(position.distanceTo(target) - 1000) < 1e-8)
    previous.copy(position)
  }
})
