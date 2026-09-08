import {
  Color,
  PerspectiveCamera,
  PCFShadowMap,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer
} from "three"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"
import { getSunDirectionECEF } from "@takram/three-atmosphere"

import { FrameBenchmark, formatBenchmarkSnapshot, isBenchmarkEnabled } from "./bench/benchmark.js"
import { createAtmosphereSystem } from "./render/atmosphere.js"
import { PROVIDER_MODE_NONE } from "./contracts.js"
import { GeoFrame } from "./geo/geoFrame.js"
import { createPhaseOneTestScene } from "./render/testScene.js"
import { sampleCloudTour } from "./bench/cloudTour.js"

const canvas = document.querySelector("#viewport")
const benchmarkOutput = document.querySelector("#benchmark-panel")
const tourButton = document.querySelector("#tour")
const modeLink = document.querySelector("#mode-link")
const loadingEl = document.querySelector("#loading")
const loadPhase = document.querySelector("#loadPhase")

function createRenderer() {
  const context = canvas.getContext("webgl2", {
    alpha: false,
    antialias: true,
    depth: true,
    powerPreference: "high-performance"
  })
  if (context == null) throw new Error("WebGL2 is required for this experiment.")

  const renderer = new WebGLRenderer({
    canvas,
    context,
    alpha: false,
    antialias: true,
    powerPreference: "high-performance"
  })
  renderer.outputColorSpace = SRGBColorSpace
  renderer.setClearColor(new Color("#10191d"))
  return { renderer, context }
}

async function boot() {
  const { renderer, context } = createRenderer()
  const searchParams = new URLSearchParams(location.search)
  const flightMode = searchParams.get("flight") === "1"
  const qualityParam = parseFloat(searchParams.get("quality"))
  const initialResolutionScale = !isNaN(qualityParam) ? qualityParam : (flightMode ? 0.65 : 0.75)
  renderer.shadowMap.enabled = flightMode
  renderer.shadowMap.type = PCFShadowMap
  const camera = new PerspectiveCamera(52, 1, 0.1, 20000)

  let testScene
  try {
    if (flightMode) {
      if (loadPhase) loadPhase.textContent = "initializing flight scene…"
      const { createFlightScene } = await import("./flight/flightScene.js")
      testScene = await createFlightScene(
        canvas,
        camera,
        null,
        document.querySelector("#takeoff"),
        document.querySelector("#air-start")
      )
    } else {
      testScene = createPhaseOneTestScene()
    }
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

  let touring = !flightMode && new URLSearchParams(location.search).get("tour") === "1"
  if (tourButton) tourButton.hidden = flightMode
  if (modeLink) {
    modeLink.href = flightMode ? "?" : "?flight=1"
    modeLink.textContent = flightMode ? "Sky preview" : "Pilot the F-22"
  }

  let tourSeconds = 0
  const tourTarget = new Vector3()
  const savedPosition = camera.position.clone()
  const savedTarget = controls.target.clone()

  function syncTourUI() {
    controls.enabled = !touring && !flightMode
    if (tourButton) {
      tourButton.textContent = touring ? "Stop tour" : "Cloud tour"
      tourButton.classList.toggle("active", touring)
      tourButton.setAttribute("aria-pressed", String(touring))
    }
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

  const atmosphere = createAtmosphereSystem({
    renderer,
    scene,
    camera,
    geoFrame,
    flightMode,
    resolutionScale: initialResolutionScale
  })
  let lastBenchmarkUpdateMs = -Infinity
  let lastFrameMs = null
  let disposed = false
  let ready = false

  if (benchmark.enabled && benchmarkOutput) benchmarkOutput.hidden = false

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
      sampleCloudTour(tourSeconds, camera.position, tourTarget)
      camera.lookAt(tourTarget)
      camera.updateMatrixWorld()
    }
    atmosphere.update(frameContext)
    atmosphere.render(deltaSeconds)

    if (benchmark.enabled && benchmarkOutput && timeMs - lastBenchmarkUpdateMs >= 2000) {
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
    window.removeEventListener("resize", handleResize)
    window.removeEventListener("pagehide", handlePageHide)
    window.removeEventListener("pageshow", handleResume)
    document.removeEventListener("visibilitychange", handleResume)
    atmosphere.dispose()
    controls.dispose()
    tourButton?.removeEventListener("click", toggleTour)
    testScene.dispose()
    atmosphere.ready.then(() => renderer.dispose(), () => renderer.dispose())
  }

  handleResize()
  window.addEventListener("resize", handleResize)
  window.addEventListener("pagehide", handlePageHide)
  window.addEventListener("pageshow", handleResume)
  document.addEventListener("visibilitychange", handleResume)

  if (loadPhase) loadPhase.textContent = "generating Takram atmosphere LUTs…"

  try {
    await atmosphere.ready
  } catch (error) {
    dispose()
    throw error
  }
  if (disposed) return

  handleResize()
  ready = true

  // If not flight mode, dismiss loading screen here
  if (!flightMode && loadingEl) {
    loadingEl.classList.add("hide")
    setTimeout(() => { if (loadingEl) loadingEl.hidden = true }, 850)
  }

  const takeoffBtn = document.querySelector("#takeoff")
  const airStartBtn = document.querySelector("#air-start")
  if (flightMode) {
    if (takeoffBtn) takeoffBtn.disabled = false
    if (airStartBtn) airStartBtn.disabled = false
  }
  if (tourButton) {
    tourButton.disabled = false
    tourButton.addEventListener("click", toggleTour)
  }

  // Hook up Settings Drawer Controls
  const qualitySelect = document.querySelector("#qualitySelect")
  if (qualitySelect) {
    qualitySelect.value = String(initialResolutionScale)
  }
  qualitySelect?.addEventListener("change", e => {
    const scale = parseFloat(e.target.value)
    atmosphere.resolutionScale = scale
    if (atmosphere.cloudEffect) {
      atmosphere.cloudEffect.resolutionScale = scale
      atmosphere.resetHistory()
    }
  })

  const exposureInput = document.querySelector("#exposureInput")
  const exposureOut = document.querySelector("#exposureOut")
  exposureInput?.addEventListener("input", e => {
    const val = parseFloat(e.target.value)
    renderer.toneMappingExposure = val
    if (exposureOut) exposureOut.textContent = val.toFixed(2)
  })

  const sunTimeInput = document.querySelector("#sunTimeInput")
  const sunTimeOut = document.querySelector("#sunTimeOut")
  sunTimeInput?.addEventListener("input", e => {
    const hour = parseFloat(e.target.value)
    const hStr = String(Math.floor(hour)).padStart(2, "0")
    const mStr = hour % 1 !== 0 ? "30" : "00"
    if (sunTimeOut) sunTimeOut.textContent = `${hStr}:${mStr}`
    const date = new Date(`2026-09-07T${hStr}:${mStr}:00+02:00`)
    atmosphere.date = date
    atmosphere.sunDirection = getSunDirectionECEF(date, new Vector3())
    atmosphere.applyGeoFrame()
    if (atmosphere.cloudEffect) atmosphere.cloudEffect.sunDirection.copy(atmosphere.sunDirection)
    atmosphere.updateLights()
  })

  const cloudDensityInput = document.querySelector("#cloudDensityInput")
  const cloudDensityOut = document.querySelector("#cloudDensityOut")
  cloudDensityInput?.addEventListener("input", e => {
    const val = parseFloat(e.target.value)
    if (cloudDensityOut) cloudDensityOut.textContent = val.toFixed(2)
    if (atmosphere.cloudEffect) {
      atmosphere.cloudEffect.coverage = val
      atmosphere.resetHistory()
    }
  })

  const audioSelect = document.querySelector("#audioSelect")
  audioSelect?.addEventListener("change", e => {
    const on = e.target.value === "on"
    testScene.sound?.setEnabled(on)
  })

  handleResume()

  const debugInfo = context.getExtension("WEBGL_debug_renderer_info")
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
    testScene,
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
  if (loadingEl) loadingEl.hidden = true
  const notice = document.querySelector("#notice")
  if (notice) {
    notice.textContent = `FATAL: ${error instanceof Error ? error.message : String(error)}`
    notice.classList.add("show")
  }
  console.error("Boot error:", error)
})
