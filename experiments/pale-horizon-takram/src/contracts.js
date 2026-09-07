/**
 * @typedef {{ x: number, y: number, z: number }} Vector3Like
 * @typedef {{ x: number, y: number, z: number, w: number }} QuaternionLike
 * @typedef {{ latitudeDeg: number, longitudeDeg: number, ellipsoidHeightM: number }} GeoOrigin
 *
 * @typedef {object} GeoFrameContract
 * @property {GeoOrigin} origin
 * @property {{ elements: ArrayLike<number> }} worldToECEFMatrix
 * @property {(localPosition: Vector3Like, out: Vector3Like) => Vector3Like} localToECEF
 * @property {(ecefPosition: Vector3Like, out: Vector3Like) => Vector3Like} ecefToLocal
 * @property {number} revision
 *
 * @typedef {object} FlightPose
 * @property {Vector3Like} position
 * @property {QuaternionLike} quaternion
 * @property {number} speed
 * @property {number} clearance
 * @property {string} state
 *
 * @typedef {object} FlightBridgeContract
 * @property {(realDeltaSeconds: number, input: object) => void} update
 * @property {(out: FlightPose) => FlightPose} readPose
 * @property {() => void} reset
 * @property {() => void} dispose
 *
 * @typedef {object} GroundSample
 * @property {boolean} valid
 * @property {number} heightM
 * @property {Vector3Like} normal
 * @property {string} surface
 * @property {number} sourceRevision
 *
 * @typedef {object} TerrainProviderContract
 * @property {Promise<void>} ready
 * @property {(camera: object, frameContext: FrameContext) => void} update
 * @property {(x: number, z: number, out: GroundSample) => GroundSample} sampleGround
 * @property {() => readonly string[]} getAttributions
 * @property {() => void} dispose
 *
 * @typedef {object} FrameContext
 * @property {number} frame
 * @property {number} elapsedSeconds
 * @property {number} deltaSeconds
 * @property {number} widthPx
 * @property {number} heightPx
 * @property {number} pixelRatio
 * @property {number} geoRevision
 *
 * @typedef {object} RenderSystemContract
 * @property {Promise<void>} ready
 * @property {(frameContext: FrameContext) => void} update
 * @property {(widthPx: number, heightPx: number) => void} resize
 * @property {(profile: string) => void} setQuality
 * @property {(reason: string) => void} resetHistory
 * @property {() => void} dispose
 *
 * @typedef {RenderSystemContract} AtmosphereSystemContract
 * @typedef {RenderSystemContract} CloudSystemContract
 */

export const PROVIDER_MODE_NONE = 'none'

export const LOCAL_AXES = Object.freeze({
  x: 'east',
  y: 'up',
  z: 'south',
  handedness: 'right'
})

export const CONTRACT_METHODS = Object.freeze({
  GeoFrame: Object.freeze(['localToECEF', 'ecefToLocal']),
  FlightBridge: Object.freeze(['update', 'readPose', 'reset', 'dispose']),
  TerrainProvider: Object.freeze([
    'update',
    'sampleGround',
    'getAttributions',
    'dispose'
  ]),
  AtmosphereSystem: Object.freeze([
    'update',
    'resize',
    'setQuality',
    'resetHistory',
    'dispose'
  ]),
  CloudSystem: Object.freeze([
    'update',
    'resize',
    'setQuality',
    'resetHistory',
    'dispose'
  ])
})

const READY_CONTRACTS = new Set([
  'TerrainProvider',
  'AtmosphereSystem',
  'CloudSystem'
])

/** @param {unknown} value */
export function isFiniteMatrix4(value) {
  const elements = value?.elements
  return (
    elements != null &&
    elements.length === 16 &&
    Array.from(elements).every(Number.isFinite)
  )
}

/** @param {unknown} value */
export function isFiniteVector3(value) {
  return (
    value != null &&
    Number.isFinite(value.x) &&
    Number.isFinite(value.y) &&
    Number.isFinite(value.z)
  )
}

/**
 * @template T
 * @param {keyof typeof CONTRACT_METHODS} name
 * @param {T} value
 * @returns {T}
 */
export function assertContract(name, value) {
  if (value == null || typeof value !== 'object') {
    throw new TypeError(`${name} must be an object`)
  }

  for (const method of CONTRACT_METHODS[name]) {
    if (typeof value[method] !== 'function') {
      throw new TypeError(`${name}.${method} must be a function`)
    }
  }

  if (READY_CONTRACTS.has(name) && typeof value.ready?.then !== 'function') {
    throw new TypeError(`${name}.ready must be a Promise`)
  }

  if (name === 'GeoFrame') {
    const { origin, revision, worldToECEFMatrix } = value
    if (
      origin == null ||
      !Number.isFinite(origin.latitudeDeg) ||
      !Number.isFinite(origin.longitudeDeg) ||
      !Number.isFinite(origin.ellipsoidHeightM)
    ) {
      throw new TypeError('GeoFrame.origin must contain finite degree/metre values')
    }
    if (!Number.isInteger(revision) || revision < 1) {
      throw new TypeError('GeoFrame.revision must be a positive integer')
    }
    if (!isFiniteMatrix4(worldToECEFMatrix)) {
      throw new TypeError('GeoFrame.worldToECEFMatrix must be finite')
    }
  }

  return value
}

/**
 * Initializes or resets a reusable flight pose object.
 * @param {Partial<FlightPose>} [out]
 * @returns {FlightPose}
 */
export function createFlightPose(out = {}) {
  const position = out.position ?? { x: 0, y: 0, z: 0 }
  position.x = 0
  position.y = 0
  position.z = 0

  const quaternion = out.quaternion ?? { x: 0, y: 0, z: 0, w: 1 }
  quaternion.x = 0
  quaternion.y = 0
  quaternion.z = 0
  quaternion.w = 1

  out.position = position
  out.quaternion = quaternion
  out.speed = 0
  out.clearance = 0
  out.state = 'idle'
  return /** @type {FlightPose} */ (out)
}

/**
 * Initializes or resets a reusable terrain sample object.
 * @param {Partial<GroundSample>} [out]
 * @returns {GroundSample}
 */
export function createGroundSample(out = {}) {
  const normal = out.normal ?? { x: 0, y: 1, z: 0 }
  normal.x = 0
  normal.y = 1
  normal.z = 0

  out.valid = false
  out.heightM = 0
  out.normal = normal
  out.surface = 'unknown'
  out.sourceRevision = 0
  return /** @type {GroundSample} */ (out)
}

/**
 * Initializes or resets a reusable render frame context.
 * @param {Partial<FrameContext>} [out]
 * @returns {FrameContext}
 */
export function createFrameContext(out = {}) {
  out.frame = 0
  out.elapsedSeconds = 0
  out.deltaSeconds = 0
  out.widthPx = 1
  out.heightPx = 1
  out.pixelRatio = 1
  out.geoRevision = 1
  return /** @type {FrameContext} */ (out)
}
