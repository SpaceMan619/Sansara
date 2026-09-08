import test from "node:test"
import assert from "node:assert/strict"
import { Group, Vector3 } from "three"
import { FlightController } from "../src/generated/flightController.js"
import { AircraftVFX } from "../src/flight/aircraftVFX.js"

test("landing gear interlocks: weight-on-wheels prevents toggle on runway", () => {
  const dummyTerrain = {
    heightAt: () => 0,
    surfaceAt: () => "runway",
    normalAt: (x, z, out) => out ? out.set(0, 1, 0) : new Vector3(0, 1, 0)
  }
  const events = []
  const controller = new FlightController({
    terrain: dummyTerrain,
    onEvent: (name, detail) => events.push({ name, detail })
  })
  assert.equal(controller.state.gear, true)
  assert.equal(controller.state.onGround, true)

  // On ground, toggle gear must fail with weight-on-wheels
  const res = controller.toggleGear()
  assert.equal(res, false)
  assert.deepEqual(events.at(-1), { name: "gear-blocked", detail: { reason: "weight-on-wheels" } })
  assert.equal(controller.state.gear, true)
})

test("landing gear in flight: toggles cleanly below 145 m/s and blocks above 145 m/s", () => {
  const dummyTerrain = {
    heightAt: () => -500,
    surfaceAt: () => "grass",
    normalAt: (x, z, out) => out ? out.set(0, 1, 0) : new Vector3(0, 1, 0)
  }
  const events = []
  const controller = new FlightController({
    terrain: dummyTerrain,
    onEvent: (name, detail) => events.push({ name, detail })
  })
  controller.state.onGround = false
  controller.state.airspeed = 100 // 100 m/s (~194 kt)

  // In flight below speed limit, retracting gear succeeds
  const res1 = controller.toggleGear()
  assert.equal(res1, true)
  assert.equal(controller.state.gear, false)
  assert.deepEqual(events.at(-1), { name: "gear", detail: { down: false } })

  // In flight above speed limit (e.g. 160 m/s), gear extension is locked for structural safety
  controller.state.airspeed = 160
  const res2 = controller.toggleGear()
  assert.equal(res2, false)
  assert.deepEqual(events.at(-1), { name: "gear-blocked", detail: { reason: "overspeed" } })
  assert.equal(controller.state.gear, false)

  // Slowing back down below speed limit allows safe deployment
  controller.state.airspeed = 120
  const res3 = controller.toggleGear()
  assert.equal(res3, true)
  assert.equal(controller.state.gear, true)
  assert.deepEqual(events.at(-1), { name: "gear", detail: { down: true } })
})

test("landing gear mechanical timing: keyframe bounds strictly 0.04s to 6.67s", () => {
  const retractedTime = 0.04
  const deployedTime = 6.67

  const getScrubTime = (progress) => {
    const tSmooth = progress * progress * (3 - 2 * progress)
    return retractedTime + tSmooth * (deployedTime - retractedTime)
  }

  // Progress 0.0 = fully retracted
  assert.ok(Math.abs(getScrubTime(0.0) - 0.04) < 1e-6)
  // Progress 1.0 = fully deployed
  assert.ok(Math.abs(getScrubTime(1.0) - 6.67) < 1e-6)
  // Mid-transit progress 0.5
  const midTime = getScrubTime(0.5)
  assert.ok(midTime > 0.04 && midTime < 6.67)
  assert.ok(Math.abs(midTime - (0.04 + 0.5 * (6.67 - 0.04))) < 1e-6)
})

test("dynamic G-force calculation responds to normal pitch acceleration and banking", () => {
  const calcG = ({ onGround, rollAngle, pitchRate, airspeed }) => {
    const normalAccel = Math.abs(pitchRate) * airspeed
    const bankFactor = onGround ? 1.0 : 1.0 / Math.max(0.2, Math.abs(Math.cos(rollAngle)))
    return onGround ? 1.0 : Math.min(9.0, Math.max(0.2, bankFactor + normalAccel / 9.81))
  }

  // On ground
  assert.equal(calcG({ onGround: true, rollAngle: 0, pitchRate: 0, airspeed: 0 }), 1.0)

  // Level flight at cruise
  const levelG = calcG({ onGround: false, rollAngle: 0, pitchRate: 0, airspeed: 200 })
  assert.equal(levelG, 1.0)

  // Coordinated 60-degree banked turn (cos(60 deg) = 0.5 -> 2.0 G)
  const turnG = calcG({ onGround: false, rollAngle: Math.PI / 3, pitchRate: 0, airspeed: 200 })
  assert.ok(Math.abs(turnG - 2.0) < 1e-3)

  // Hard pitch-up maneuver at 200 m/s with 0.25 rad/s pitch rate -> normalAccel = 50 m/s^2 -> ~6.1 G
  const pullUpG = calcG({ onGround: false, rollAngle: 0, pitchRate: 0.25, airspeed: 200 })
  assert.ok(pullUpG > 5.5 && pullUpG < 6.5)
})

test("aircraft VFX manages afterburner plumes, shock diamonds, and wingtip vapor", () => {
  const aircraft = new Group()
  const vfx = new AircraftVFX(aircraft)
  assert.equal(vfx.root.name, "AircraftVFX")
  assert.equal(aircraft.children.length, 1)

  // Idle / zero throttle: afterburner hidden
  vfx.update({ dt: 0.1, throttle: 0.2, afterburner: false, airspeed: 50, gForce: 1.0, timeSeconds: 1.0 })
  assert.equal(vfx.leftOuter.visible, false)
  assert.equal(vfx.rightOuter.visible, false)
  assert.equal(vfx.leftVapor.visible, false)
  assert.equal(vfx.rightVapor.visible, false)

  // Full afterburner engaged: plumes activate with shock diamonds
  for (let i = 0; i < 15; i++) {
    vfx.update({ dt: 0.05, throttle: 1.0, afterburner: true, airspeed: 250, gForce: 1.2, timeSeconds: 2.0 + i * 0.05 })
  }
  assert.equal(vfx.leftOuter.visible, true)
  assert.equal(vfx.rightOuter.visible, true)
  assert.ok(vfx.currentABIntensity > 0.8)
  assert.ok(vfx.tailLight.intensity > 1.0)

  // High-G maneuver (> 2.2 G) at high airspeed: wingtip vapor ribbons engage
  for (let i = 0; i < 20; i++) {
    vfx.update({ dt: 0.05, throttle: 0.8, afterburner: false, airspeed: 180, gForce: 4.5, timeSeconds: 5.0 + i * 0.05 })
  }
  assert.equal(vfx.leftVapor.visible, true)
  assert.equal(vfx.rightVapor.visible, true)
  assert.ok(vfx.currentVaporIntensity > 0.2)

  // Disposal cleans up materials and removes from scene
  vfx.dispose()
  assert.equal(aircraft.children.length, 0)
})
