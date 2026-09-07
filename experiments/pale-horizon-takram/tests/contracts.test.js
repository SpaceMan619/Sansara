import assert from 'node:assert/strict'
import test from 'node:test'

import { Matrix4, Vector3 } from 'three'

import {
  LOCAL_AXES,
  assertContract,
  createFlightPose,
  createFrameContext,
  createGroundSample,
  isFiniteMatrix4,
  isFiniteVector3
} from '../src/contracts.js'
import { FrameBenchmark, isBenchmarkEnabled } from '../src/bench/benchmark.js'
import {
  GeoFrame,
  WGS84_SEMI_MAJOR_AXIS_M,
  geodeticToECEF
} from '../src/geo/geoFrame.js'
import {
  PHASE_ONE_ASSET_MANIFEST,
  assertPhaseOneAssetsAreLocal
} from '../src/render/assetManifest.js'

const origins = [
  { latitudeDeg: 0, longitudeDeg: 0, ellipsoidHeightM: 0 },
  { latitudeDeg: -1.9441, longitudeDeg: 30.0619, ellipsoidHeightM: 1500 },
  { latitudeDeg: -33.9715, longitudeDeg: 18.6021, ellipsoidHeightM: 46 },
  { latitudeDeg: 89.9, longitudeDeg: -45, ellipsoidHeightM: 120 }
]

function assertVectorClose(actual, expected, tolerance = 1e-7) {
  assert.ok(Math.abs(actual.x - expected.x) <= tolerance, `${actual.x} != ${expected.x}`)
  assert.ok(Math.abs(actual.y - expected.y) <= tolerance, `${actual.y} != ${expected.y}`)
  assert.ok(Math.abs(actual.z - expected.z) <= tolerance, `${actual.z} != ${expected.z}`)
}

test('local render axes are right-handed X east, Y up, Z south', () => {
  assert.deepEqual(LOCAL_AXES, {
    x: 'east',
    y: 'up',
    z: 'south',
    handedness: 'right'
  })

  const frame = new GeoFrame(origins[1])
  const elements = frame.worldToECEFMatrix.elements
  const east = new Vector3(elements[0], elements[1], elements[2])
  const up = new Vector3(elements[4], elements[5], elements[6])
  const south = new Vector3(elements[8], elements[9], elements[10])

  assertVectorClose(new Vector3().crossVectors(east, up), south)
  assert.equal(east.length(), 1)
  assert.equal(up.length(), 1)
  assert.equal(south.length(), 1)
})

test('GeoFrame preserves metre scale in all local axes', () => {
  for (const origin of origins) {
    const frame = new GeoFrame(origin)
    const ecefOrigin = frame.localToECEF({ x: 0, y: 0, z: 0 }, new Vector3())
    for (const point of [
      { x: 1, y: 0, z: 0 },
      { x: 0, y: 1, z: 0 },
      { x: 0, y: 0, z: 1 },
      { x: 1200, y: -35, z: 840 }
    ]) {
      const ecef = frame.localToECEF(point, new Vector3())
      const expectedDistance = Math.hypot(point.x, point.y, point.z)
      assert.ok(Math.abs(ecef.distanceTo(ecefOrigin) - expectedDistance) < 1e-8)
    }
  }
})

test('GeoFrame round-trips local and ECEF coordinates at multiple origins', () => {
  const localPoints = [
    { x: 0, y: 0, z: 0 },
    { x: 125.25, y: 43.5, z: -987.75 },
    { x: -12000, y: 850, z: 24000 }
  ]

  for (const origin of origins) {
    const frame = new GeoFrame(origin)
    const ecefOut = new Vector3()
    const localOut = new Vector3()
    for (const point of localPoints) {
      assert.strictEqual(frame.localToECEF(point, ecefOut), ecefOut)
      assert.strictEqual(frame.ecefToLocal(ecefOut, localOut), localOut)
      assertVectorClose(localOut, point, 1e-7)
    }
  }
})

test('GeoFrame matrices stay finite and revisions track origin changes', () => {
  const frame = new GeoFrame(origins[0])
  assert.equal(frame.revision, 1)
  assert.ok(isFiniteMatrix4(frame.worldToECEFMatrix))
  assertContract('GeoFrame', frame)

  frame.setOrigin(origins[2])
  assert.equal(frame.revision, 2)
  assert.ok(isFiniteMatrix4(frame.worldToECEFMatrix))
  assert.ok(frame.worldToECEFMatrix instanceof Matrix4)

  const equator = geodeticToECEF(origins[0], new Vector3())
  assertVectorClose(equator, { x: WGS84_SEMI_MAJOR_AXIS_M, y: 0, z: 0 })
  assert.throws(
    () => frame.setOrigin({ latitudeDeg: 91, longitudeDeg: 0, ellipsoidHeightM: 0 }),
    /latitudeDeg/
  )
})

test('reusable contract outputs preserve nested object identity', () => {
  const pose = createFlightPose()
  const position = pose.position
  const quaternion = pose.quaternion
  pose.position.x = 7
  pose.quaternion.w = 0
  assert.strictEqual(createFlightPose(pose), pose)
  assert.strictEqual(pose.position, position)
  assert.strictEqual(pose.quaternion, quaternion)
  assert.ok(isFiniteVector3(pose.position))

  const sample = createGroundSample()
  const normal = sample.normal
  sample.valid = true
  sample.normal.y = 0
  assert.strictEqual(createGroundSample(sample), sample)
  assert.strictEqual(sample.normal, normal)
  assert.equal(sample.valid, false)
  assert.deepEqual(sample.normal, { x: 0, y: 1, z: 0 })

  const frameContext = createFrameContext()
  frameContext.frame = 99
  assert.strictEqual(createFrameContext(frameContext), frameContext)
  assert.equal(frameContext.frame, 0)
})

test('runtime contract checks accept complete systems and reject missing methods', async () => {
  const renderSystem = {
    ready: Promise.resolve(),
    update() {},
    resize() {},
    setQuality() {},
    resetHistory() {},
    dispose() {}
  }
  assert.strictEqual(assertContract('AtmosphereSystem', renderSystem), renderSystem)
  assert.strictEqual(assertContract('CloudSystem', renderSystem), renderSystem)
  await renderSystem.ready

  const terrain = {
    ready: Promise.resolve(),
    update() {},
    sampleGround(x, z, out) {
      return out
    },
    getAttributions() {
      return []
    },
    dispose() {}
  }
  assert.strictEqual(assertContract('TerrainProvider', terrain), terrain)
  assert.throws(
    () => assertContract('CloudSystem', { ready: Promise.resolve(), update() {} }),
    /resize/
  )
})

test('benchmark instrumentation is opt-in and reports observed frame intervals', () => {
  assert.equal(isBenchmarkEnabled('?bench=1'), true)
  assert.equal(isBenchmarkEnabled('?bench=0'), false)
  assert.equal(isBenchmarkEnabled(''), false)

  const recorder = new FrameBenchmark({ enabled: true, now: () => 60 })
  for (const time of [0, 16, 33, 50, 90]) recorder.recordFrame(time)
  const snapshot = recorder.snapshot(90)
  assert.equal(snapshot.sampleCount, 4)
  assert.equal(snapshot.longFramesOver33Ms, 1)
  assert.ok(snapshot.p50FrameMs >= 16)
  assert.ok(snapshot.p99FrameMs <= 40)

  const disabled = new FrameBenchmark()
  disabled.recordFrame(0)
  assert.deepEqual(disabled.snapshot(10), { enabled: false })
})

test('benchmark circular buffer retains only the newest samples after rollover', () => {
  const recorder = new FrameBenchmark({ enabled: true, maxSamples: 3 })
  for (const time of [0, 10, 30, 60, 100, 150]) recorder.recordFrame(time)

  assert.deepEqual(recorder.samples, [30, 40, 50])
  const snapshot = recorder.snapshot(150)
  assert.equal(snapshot.sampleCount, 3)
  assert.equal(snapshot.meanFrameMs, 40)
  assert.equal(snapshot.p50FrameMs, 40)
  assert.equal(snapshot.p95FrameMs, 49)
  assert.equal(snapshot.p99FrameMs, 49.8)
  assert.equal(snapshot.longFramesOver33Ms, 2)
})

test('Phase 1 atmosphere has no local payload or remote runtime dependency', () => {
  assert.deepEqual(PHASE_ONE_ASSET_MANIFEST.localUrls, [])
  assert.deepEqual(PHASE_ONE_ASSET_MANIFEST.remoteUrls, [])
  assert.strictEqual(
    assertPhaseOneAssetsAreLocal(),
    PHASE_ONE_ASSET_MANIFEST
  )
  assert.throws(
    () => assertPhaseOneAssetsAreLocal({ remoteUrls: ['https://example.test/lut.bin'] }),
    /must not request remote/
  )
})
