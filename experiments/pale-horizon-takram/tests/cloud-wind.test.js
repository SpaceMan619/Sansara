import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { GeoFrame } from '../src/geo/geoFrame.js'
import { setCloudWind } from '../src/render/clouds.js'

test('shape and detail preserve the same gently advected physical cloud feature', () => {
  const frame = new GeoFrame({ latitudeDeg: -1.9441, longitudeDeg: 30.0619, ellipsoidHeightM: 1500 })
  const effect = {
    shapeRepeat: new Vector3().setScalar(0.0003),
    shapeDetailRepeat: new Vector3().setScalar(0.006),
    shapeVelocity: new Vector3(), shapeDetailVelocity: new Vector3()
  }
  setCloudWind(effect, frame)
  const start = frame.localToECEF({ x: 0, y: 1200, z: 0 })
  // Ten seconds of 2m/s east and 0.5m/s south; the moving feature must retain
  // its original texture coordinate, in both coarse and fine noise volumes.
  const end = frame.localToECEF({ x: 20, y: 1200, z: 5 })
  for (const [repeat, velocity] of [[effect.shapeRepeat, effect.shapeVelocity],
    [effect.shapeDetailRepeat, effect.shapeDetailVelocity]]) {
    const before = start.clone().multiply(repeat)
    const after = end.clone().multiply(repeat).addScaledVector(velocity, 10)
    assert.ok(before.distanceTo(after) < 1e-10)
    assert.ok(Math.abs(velocity.clone().divide(repeat).length() - Math.hypot(2, 0.5)) < 1e-10)
  }
})
