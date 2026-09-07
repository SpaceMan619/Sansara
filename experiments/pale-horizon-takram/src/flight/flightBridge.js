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
