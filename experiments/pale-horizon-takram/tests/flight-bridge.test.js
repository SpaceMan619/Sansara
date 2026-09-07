import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Quaternion, Vector3, Euler } from 'three'
import { createFlightPose } from '../src/contracts.js'
import { createFlightBridge, createPhysicsTerrain, reflectRotation } from '../src/flight/flightBridge.js'

test('flight rotation matches matrix basis conversion for pitch, yaw, roll and mixed attitudes', () => {
  const reflection = new Matrix4().makeScale(1, 1, -1)
  for (const angles of [[0,0,0], [.4,0,0], [0,.8,0], [0,0,-.6], [.5,-.7,1.2]]) {
    const physics = new Quaternion().setFromEuler(new Euler(...angles))
    const expected = reflection.clone().multiply(new Matrix4().makeRotationFromQuaternion(physics)).multiply(reflection)
    const actual = new Matrix4().makeRotationFromQuaternion(reflectRotation(physics, new Quaternion()))
    for (let i = 0; i < 16; i++) assert.ok(Math.abs(actual.elements[i] - expected.elements[i]) < 1e-12)
  }
})

test('bridge preserves controller inputs and interpolated pose, then stops updates on disposal', () => {
  const calls = []
  const input = { pitch: 1 }
  const controller = {
    state: { airspeed: 70, terrainClearance: 100, onGround: false, crashed: false },
    update: (...args) => calls.push(args),
    reset: () => calls.push('reset'),
    getPresentationPose: () => ({ position: { x: 2, y: 50, z: 90 }, rotation: { x: 0, y: 0, z: 0, w: 1 } })
  }
  const bridge = createFlightBridge(controller)
  bridge.update(.02, input)
  assert.equal(calls[0][1], input)
  const out = createFlightPose()
  assert.equal(bridge.readPose(out), out)
  assert.deepEqual(out.position, { x: 2, y: 50, z: -90 })
  assert.equal(out.speed, 70)
  assert.equal(out.state, 'airborne')
  bridge.reset()
  bridge.dispose()
  bridge.update(.02, input)
  assert.equal(calls.length, 2)
})

test('terrain queries reflect coordinates and normals and reject missing coverage', () => {
  let available = true
  const terrain = createPhysicsTerrain({ sampleGround(x, z, out) {
    assert.equal(x, 2)
    assert.equal(z, -8)
    out.valid = available
    out.heightM = 25
    out.surface = 'runway'
    out.normal.x = 0
    out.normal.y = .8
    out.normal.z = .6
  } })
  assert.equal(terrain.heightAt(2, 8), 25)
  assert.equal(terrain.surfaceAt(2, 8), 'runway')
  assert.deepEqual(terrain.normalAt(2, 8, new Vector3()).toArray(), [0, .8, -.6])
  available = false
  assert.throws(() => terrain.heightAt(2, 8), /coverage unavailable/)
})
