import test from 'node:test'
import assert from 'node:assert/strict'
import { FlightController } from '../src/generated/flightController.js'
import { terrainHeight, terrainNormal, isRunwaySurface } from '../src/generated/terrainField.js'
import { createFlightBridge } from '../src/flight/flightBridge.js'
import { createFlightPose } from '../src/contracts.js'

function createController() {
  return new FlightController({ terrain: {
    heightAt: terrainHeight,
    normalAt: terrainNormal,
    surfaceAt: (x, z) => isRunwaySurface(x, z) ? 'runway' : 'rough'
  } })
}

test('original controller settles on runway and bridge follows a scripted takeoff', () => {
  const controller = createController()
  const bridge = createFlightBridge(controller)
  const keys = new Set()
  const pose = createFlightPose()
  for (let i = 0; i < 300; i++) bridge.update(1 / 60, keys)
  assert.equal(controller.state.crashed, false)
  assert.equal(controller.state.onGround, true)
  assert.ok(Math.abs(controller.state.position.y - 2.356) < .02)
  keys.add('ShiftLeft')
  keys.add('Space')
  for (let i = 0; i < 720; i++) {
    if (controller.state.airspeed > 85) keys.add('KeyS')
    bridge.update(1 / 60, keys)
  }
  bridge.readPose(pose)
  assert.equal(pose.state, 'airborne')
  assert.ok(pose.clearance > 20)
  assert.ok(pose.speed > 80)
  assert.equal(pose.position.z, -controller.getPresentationPose().position.z)
  bridge.reset()
  bridge.readPose(pose)
  assert.equal(pose.state, 'grounded')
  assert.ok(Math.abs(pose.position.z - 620) < 1e-8)
})
