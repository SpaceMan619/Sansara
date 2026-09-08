import { createGroundSample } from '../contracts.js'

// S = diag(1, 1, -1). Both conversions are their own inverse.
export function reflectPosition(source, out) {
  out.x = source.x
  out.y = source.y
  out.z = -source.z
  return out
}

// Quaternion equivalent of Rrender = S * Rphysics * S.
export function reflectRotation(source, out) {
  out.x = -source.x
  out.y = -source.y
  out.z = source.z
  out.w = source.w
  return out
}

// The caller owns the existing controller; this bridge adds no renderer or
// Babylon dependency and preserves its timestep, input mapping, and tuning.
export function createFlightBridge(controller) {
  let disposed = false
  return {
    update(deltaSeconds, input, options) {
      if (!disposed) controller.update(deltaSeconds, input, options)
    },
    readPose(out) {
      const pose = controller.getPresentationPose()
      reflectPosition(pose.position, out.position)
      reflectRotation(pose.rotation, out.quaternion)
      out.speed = controller.state.airspeed
      out.clearance = controller.state.terrainClearance
      out.state = controller.state.crashed ? 'crashed' : controller.state.onGround ? 'grounded' : 'airborne'
      return out
    },
    reset() {
      if (!disposed) controller.reset()
    },
    airStart({ altitude = 1350, speed = 190, z = 600 } = {}) {
      if (disposed) return
      controller.reset({ silent: true })
      const s = controller.state
      s.position.set(0, altitude, -z)
      s.rotation.set(0, 0, 0, 1)
      s.velocity.set(0, 0, speed)
      s.angularVelocity.setAll(0)
      s.throttle = 0.75
      s.enginePower = 0.75
      s.afterburner = false
      s.brake = false
      s.gear = false
      s.onGround = false
      s.contactCount = 0
      s.crashed = false
      s.stall = false
      s.airspeed = speed
      s.forwardSpeed = speed
      s.verticalSpeed = 0
      s.airborneTime = 10
      controller.previousPosition.copyFrom(s.position)
      controller.previousRotation.copyFrom(s.rotation)
    },
    dispose() {
      disposed = true
    }
  }
}

// Adapt synchronous rendering-frame collision data to the physics frame.
// Missing coverage must halt flight; returning a made-up zero height is unsafe.
export function createPhysicsTerrain(provider) {
  const sample = createGroundSample()
  function read(x, z) {
    provider.sampleGround(x, -z, sample)
    if (!sample.valid || !Number.isFinite(sample.heightM)) {
      throw new Error('Flight terrain coverage unavailable')
    }
    return sample
  }
  return {
    heightAt(x, z) { return read(x, z).heightM },
    surfaceAt(x, z) { return read(x, z).surface },
    normalAt(x, z, out) { return reflectPosition(read(x, z).normal, out) }
  }
}
