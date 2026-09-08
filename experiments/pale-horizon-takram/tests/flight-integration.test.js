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

test('bridge airStart launches the aircraft in mid-air at cruise speed', () => {
  const controller = createController()
  const bridge = createFlightBridge(controller)
  const pose = createFlightPose()
  bridge.airStart({ altitude: 1350, speed: 190 })
  bridge.readPose(pose)
  assert.equal(pose.state, 'airborne')
  assert.equal(controller.state.onGround, false)
  assert.equal(controller.state.gear, false)
  assert.ok(pose.speed >= 190)
  assert.ok(pose.position.y >= 1350)
  assert.equal(controller.state.crashed, false)
})
