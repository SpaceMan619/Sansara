import {
  Color,
  PerspectiveCamera,
  PCFShadowMap,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import { FrameBenchmark, formatBenchmarkSnapshot, isBenchmarkEnabled } from './bench/benchmark.js'
import { createAtmosphereSystem } from './render/atmosphere.js'
import { PROVIDER_MODE_NONE } from './contracts.js'
import { GeoFrame } from './geo/geoFrame.js'
import { createPhaseOneTestScene } from './render/testScene.js'
import { sampleCloudTour } from './bench/cloudTour.js'

const canvas = document.querySelector('#viewport')
const runtime = document.querySelector('#runtime')
const benchmarkOutput = document.querySelector('#benchmark')
const tourButton = document.querySelector('#tour')
const tourStatus = document.querySelector('#tour-status')

function createRenderer() {
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    depth: true,
    powerPreference: 'high-performance'
  })
  if (context == null) throw new Error('WebGL2 is required for this experiment.')

  const renderer = new WebGLRenderer({
    canvas,
    context,
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance'
  })
  renderer.outputColorSpace = SRGBColorSpace
  renderer.setClearColor(new Color('#dbe8e6'))
  return { renderer, context }
}

async function boot() {
  const { renderer, context } = createRenderer()
  const flightMode = new URLSearchParams(location.search).get('flight') === '1'
  renderer.shadowMap.enabled = flightMode
  renderer.shadowMap.type = PCFShadowMap
  const camera = new PerspectiveCamera(52, 1, 0.1, 20000)
  let testScene
  try {
    if (flightMode) {
      runtime.textContent = 'Loading aircraft and landscape…'
      const { createFlightScene } = await import('./flight/flightScene.js')
      testScene = await createFlightScene(canvas, camera, document.querySelector('#flight-status'), document.querySelector('#takeoff'), document.querySelector('#air-start'))
    } else testScene = createPhaseOneTestScene()
  } catch (error) {
    renderer.dispose()
    throw error
  }
  const { scene } = testScene
  testScene.frameCamera(camera)
  const controls = new OrbitControls(camera, canvas)
  controls.target.set(0, 10, -13)
  controls.minDistance = 6
  controls.maxDistance = 250
  controls.maxPolarAngle = Math.PI * 0.49
  if (!flightMode) controls.update()
  let touring = !flightMode && new URLSearchParams(location.search).get('tour') === '1'
  tourButton.hidden = flightMode
  document.querySelector('#flight-status').hidden = !flightMode
  document.querySelector('#controls-help').textContent = flightMode
    ? 'Click scene · Shift/Ctrl throttle · W/S pitch · A/D roll · Q/E rudder · Space boost · B brake · G gear · R reset · T air start · Tab worlds'
    : 'Drag to orbit · scroll to zoom.'
  const modeLink = document.querySelector('#mode-link')
  modeLink.href = flightMode ? '?' : '?flight=1'
  modeLink.textContent = flightMode ? 'Sky preview' : 'Pilot the F-22'
  document.querySelector('#credits').hidden = !flightMode
  let tourSeconds = 0
  const tourTarget = new Vector3()
  const savedPosition = camera.position.clone()
  const savedTarget = controls.target.clone()
  function syncTourUI() {
    controls.enabled = !touring && !flightMode
    tourButton.textContent = touring ? 'Return to runway' : 'Fly through clouds'
    tourButton.setAttribute('aria-pressed', String(touring))
    tourStatus.hidden = !touring
  }
  function toggleTour() {
    touring = !touring
    tourSeconds = 0
    if (touring) {
      savedPosition.copy(camera.position)
      savedTarget.copy(controls.target)
    } else {
      camera.position.copy(savedPosition)
      controls.target.copy(savedTarget)
      controls.update()
    }
    atmosphere.resetHistory()
    syncTourUI()
  }
  syncTourUI()
  const geoFrame = new GeoFrame({
    latitudeDeg: -1.9441,
    longitudeDeg: 30.0619,
    ellipsoidHeightM: 1500
  })
  const benchmark = new FrameBenchmark({ enabled: isBenchmarkEnabled() })
  const framebufferSize = new Vector2()
  const frameContext = {
    frame: 0,
    elapsedSeconds: 0,
    deltaSeconds: 0,
    widthPx: 1,
    heightPx: 1,
    pixelRatio: 1,
    geoRevision: geoFrame.revision
  }
  const atmosphere = createAtmosphereSystem({ renderer, scene, camera, geoFrame })
  let lastBenchmarkUpdateMs = -Infinity
  let lastFrameMs = null
  let disposed = false
  let ready = false

  if (benchmark.enabled) benchmarkOutput.hidden = false

  function handleResize() {
    const width = Math.max(1, canvas.clientWidth)
    const height = Math.max(1, canvas.clientHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    atmosphere.resize(width, height)

    renderer.getDrawingBufferSize(framebufferSize)
    frameContext.widthPx = framebufferSize.x
    frameContext.heightPx = framebufferSize.y
    frameContext.pixelRatio = renderer.getPixelRatio()
    runtime.textContent = [
      `WebGL2 · provider ${PROVIDER_MODE_NONE}`,
      `framebuffer ${framebufferSize.x}×${framebufferSize.y}`,
      'axes X east / Y up / Z south'
    ].join(' · ')
  }

  function render(timeMs) {
    benchmark.recordFrame(timeMs)
    const deltaSeconds =
      lastFrameMs == null ? 0 : Math.min(0.1, Math.max(0, (timeMs - lastFrameMs) / 1000))
    lastFrameMs = timeMs
    frameContext.frame += 1
    frameContext.elapsedSeconds = timeMs / 1000
    frameContext.deltaSeconds = deltaSeconds
    frameContext.geoRevision = geoFrame.revision

    testScene.update(frameContext.elapsedSeconds, deltaSeconds)
    if (touring) {
      tourSeconds += deltaSeconds
      const stage = sampleCloudTour(tourSeconds, camera.position, tourTarget)
      camera.lookAt(tourTarget)
      camera.updateMatrixWorld()
      // Status updates once per second, not once per rendered frame.
      if (Math.floor(tourSeconds) !== Math.floor(tourSeconds - deltaSeconds)) {
        tourStatus.textContent = `${stage} · ${Math.round(camera.position.y)} m above origin · ${Math.floor(tourSeconds)} s`
      }
    }
    atmosphere.update(frameContext)
    atmosphere.render(deltaSeconds)

    if (benchmark.enabled && timeMs - lastBenchmarkUpdateMs >= 5000) {
      benchmarkOutput.textContent = formatBenchmarkSnapshot(benchmark.snapshot(timeMs))
      lastBenchmarkUpdateMs = timeMs
    }
  }

  function handlePageHide(event) {
    if (event.persisted) renderer.setAnimationLoop(null)
    else dispose()
  }

  function handleResume() {
    if (disposed || !ready) return
    lastFrameMs = null
    benchmark.lastFrameAtMs = null
    atmosphere.resetHistory()
    testScene.pause?.(document.hidden)
    renderer.setAnimationLoop(document.hidden ? null : render)
  }

  function dispose() {
    if (disposed) return
    disposed = true
    renderer.setAnimationLoop(null)
    window.removeEventListener('resize', handleResize)
    window.removeEventListener('pagehide', handlePageHide)
    window.removeEventListener('pageshow', handleResume)
    document.removeEventListener('visibilitychange', handleResume)
    atmosphere.dispose()
    controls.dispose()
    tourButton.removeEventListener('click', toggleTour)
    testScene.dispose()
    // The asynchronous LUT generator must finish before its GL context is released.
    atmosphere.ready.then(() => renderer.dispose(), () => renderer.dispose())
  }

  handleResize()
  window.addEventListener('resize', handleResize)
  window.addEventListener('pagehide', handlePageHide)
  window.addEventListener('pageshow', handleResume)
  document.addEventListener('visibilitychange', handleResume)
  runtime.textContent = 'Generating Takram atmosphere LUTs locally…'

  try {
    await atmosphere.ready
  } catch (error) {
    dispose()
    throw error
  }
  if (disposed) return

  handleResize()
  ready = true
  if (flightMode) {
    document.querySelector('#takeoff').disabled = false
    document.querySelector('#air-start').disabled = false
  }
  tourButton.disabled = false
  tourButton.addEventListener('click', toggleTour)
  runtime.hidden = !benchmark.enabled
  handleResume()

  const debugInfo = context.getExtension('WEBGL_debug_renderer_info')
  const device = {
    contextVersion: context.getParameter(context.VERSION),
    shadingLanguageVersion: context.getParameter(context.SHADING_LANGUAGE_VERSION),
    vendor: debugInfo
      ? context.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL)
      : context.getParameter(context.VENDOR),
    renderer: debugInfo
      ? context.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
      : context.getParameter(context.RENDERER)
  }

  window.__PALE_HORIZON_TAKRAM__ = {
    benchmark,
    camera,
    device,
    dispose,
    atmosphere,
    geoFrame,
    get framebuffer() {
      renderer.getDrawingBufferSize(framebufferSize)
      return { width: framebufferSize.x, height: framebufferSize.y }
    },
    providerMode: PROVIDER_MODE_NONE,
    renderer,
    scene
  }
}

boot().catch(error => {
  runtime.hidden = false
  runtime.classList.add('fatal')
  runtime.textContent = error instanceof Error ? error.message : String(error)
  document.body.dataset.runtimeError = runtime.textContent
})
