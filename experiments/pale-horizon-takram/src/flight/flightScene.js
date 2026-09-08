import { AnimationMixer, Box3, BoxGeometry, BufferAttribute, BufferGeometry, Euler, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Scene, Vector3 } from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { FlightController } from "../generated/flightController.js"
import { FlightSound } from "../generated/flightSound.js"
import { terrainHeight, terrainNormal, isRunwaySurface, WATER_LEVEL } from "../generated/terrainField.js"
import { createFlightBridge } from "./flightBridge.js"
import { createFlightPose } from "../contracts.js"
import { computeCloudVeilOpacity } from "./cloudVeil.js"
import { AircraftVFX } from "./aircraftVFX.js"

const base = `${import.meta.env?.BASE_URL ?? "./"}legacy/`

export async function createFlightScene(canvas, camera, status, takeoffButton, airButton) {
  const scene = new Scene()
  const hemiLight = new HemisphereLight('#b5ccdf', '#405240', 0.65)
  scene.add(hemiLight)
  const keys = new Set()
  const aircraft = new Group()
  scene.add(aircraft)
  const sound = new FlightSound({ assetBase: `${base}audio/`, volume: .45 })
  let disposed = false
  let paused = false
  let demoSeconds = null
  const demoKeys = new Set(["ShiftLeft", "Space"])
  let currentVeilOpacity = 0
  let mixer = null
  let gearAction = null
  let gearProgress = 1.0 // 1.0 = deployed, 0.0 = retracted
  let vfx = null

  // Query full instrument and HUD elements
  const ui = {
    hud: document.querySelector("#hud"),
    veil: document.querySelector("#cloud-veil"),
    speed: document.querySelector("#speed"),
    mach: document.querySelector("#mach"),
    altitude: document.querySelector("#altitude"),
    gforce: document.querySelector("#gforce"),
    vertical: document.querySelector("#vertical"),
    throttle: document.querySelector("#throttle"),
    throttleBar: document.querySelector("#throttleBar"),
    abState: document.querySelector("#abState"),
    state: document.querySelector("#state"),
    gearState: document.querySelector("#gearState"),
    horizon: document.querySelector("#horizon"),
    pitchLadder: document.querySelector("#pitchLadder"),
    notice: document.querySelector("#notice"),
    controls: document.querySelector("#controls"),
    settings: document.querySelector("#settings"),
    settingsButton: document.querySelector("#settingsButton"),
    closeSettings: document.querySelector("#closeSettings"),
    resetFlight: document.querySelector("#resetFlight"),
    quickAirBtn: document.querySelector("#quickAirBtn"),
    takeoff: takeoffButton || document.querySelector("#takeoff"),
    airStart: airButton || document.querySelector("#air-start"),
    loading: document.querySelector("#loading"),
    loadPhase: document.querySelector("#loadPhase")
  }

  if (ui.hud) ui.hud.hidden = false
  if (ui.horizon) ui.horizon.hidden = false
  if (ui.controls) ui.controls.hidden = false
  if (ui.takeoff) ui.takeoff.hidden = false
  if (ui.airStart) ui.airStart.hidden = false

  let noticeTimer = null
  function showNotice(text, ms = 1800) {
    if (!ui.notice) return
    ui.notice.textContent = text
    ui.notice.classList.add("show")
    clearTimeout(noticeTimer)
    noticeTimer = setTimeout(() => ui.notice.classList.remove("show"), ms)
  }

  const controller = new FlightController({
    terrain: { heightAt: terrainHeight, normalAt: terrainNormal, surfaceAt: (x, z) => isRunwaySurface(x, z) ? "runway" : "rough" },
    onEvent(type, detail) {
      if (type === "crash") showNotice(`AIRFRAME LOST · ${detail?.reason?.toUpperCase() || "CRASH"} · RESETTING`, 3000)
      if (type === "reset") {
        sound.resetState({ onGround: true })
        resetVeil()
        showNotice("FLIGHT RESET")
      }
      if (type === "landed") {
        sound.touchdown?.(detail?.sinkRate)
        showNotice(detail?.runway ? "RUNWAY CONTACT" : "FIELD LANDING")
      }
      if (type === "gear") showNotice(detail?.down ? "GEAR DOWN" : "GEAR UP")
      if (type === "gear-blocked") {
        showNotice(detail?.reason === "overspeed" ? "GEAR LOCKED · SLOW DOWN" : "GEAR LOCKED · WEIGHT ON WHEELS")
      }
    }
  })

  const bridge = createFlightBridge(controller)
  const pose = createFlightPose()
  const chase = new Vector3()
  const target = new Vector3()
  const center = new Vector3()
  const size = new Vector3()
  const euler = new Euler()
  let worker = new Worker(new URL("./terrain.worker.js", import.meta.url), { type: "module" })

  function toggleSettings(force) {
    if (!ui.settings) return
    const open = force !== undefined ? force : !ui.settings.classList.contains("open")
    ui.settings.classList.toggle("open", open)
    ui.settings.setAttribute("aria-hidden", String(!open))
  }

  function resetVeil() {
    if (ui.veil) {
      ui.veil.style.opacity = "0"
      currentVeilOpacity = 0
    }
  }

  function syncGearInstant(isDeployed) {
    gearProgress = isDeployed ? 1.0 : 0.0
    if (gearAction && mixer) {
      gearAction.time = isDeployed ? 6.67 : 0.04
      mixer.update(0)
    }
    if (ui.gearState) {
      ui.gearState.textContent = isDeployed ? "GEAR DOWN" : "GEAR UP"
      ui.gearState.classList.remove("transit")
    }
  }

  function startSound() { sound.start().catch(() => {}) }

  function demoTakeoff() {
    bridge.reset()
    sound.resetState({ onGround: true })
    resetVeil()
    clearKeys()
    syncGearInstant(true)
    frameCamera(camera)
    demoKeys.delete("KeyS")
    demoSeconds = 0
    showNotice("TAKEOFF DEMO · PRESS ANY FLIGHT KEY FOR MANUAL CONTROL", 2400)
    startSound()
    canvas.focus()
  }

  function quickAirStart() {
    clearKeys()
    demoSeconds = null
    bridge.airStart({ altitude: 1350, speed: 190 })
    sound.resetState({ onGround: false })
    syncGearInstant(false)
    frameCamera(camera)
    showNotice("AIR START ACTIVE · 1,350M CLOUD DECK", 2400)
    startSound()
    canvas.focus()
  }

  function clearKeys() { keys.clear() }

  function keyDown(event) {
    if (event.target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(event.target.tagName)) return
    demoSeconds = null
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"].includes(event.code)) event.preventDefault()
    if (event.code === "Tab") {
      if (!event.repeat) location.href = `${import.meta.env.BASE_URL}../../../rooms.html?travel=1&current=paleHorizon`
      return
    }
    if (event.code === "F1") {
      event.preventDefault()
      toggleSettings()
      return
    }
    if (event.code === "KeyR") {
      if (!event.repeat) {
        bridge.reset()
        sound.resetState({ onGround: true })
        resetVeil()
        syncGearInstant(true)
        frameCamera(camera)
        showNotice("FLIGHT RESET")
      }
      return
    }
    if (event.code === "KeyT") {
      if (!event.repeat) quickAirStart()
      return
    }
    if (event.code === "KeyG") {
      if (!event.repeat) controller.toggleGear()
      return
    }
    keys.add(event.code)
    startSound()
  }

  function keyUp(event) { keys.delete(event.code) }

  function moveAircraft() {
    bridge.readPose(pose)
    aircraft.position.copy(pose.position)
    aircraft.quaternion.copy(pose.quaternion)
  }

  function frameCamera(view) {
    moveAircraft()
    chase.set(0, 7, 30).applyQuaternion(aircraft.quaternion).add(aircraft.position)
    view.position.copy(chase)
    target.set(0, 2, -12).applyQuaternion(aircraft.quaternion).add(aircraft.position)
    view.lookAt(target)
    view.updateMatrixWorld()
  }

  function dispose() {
    if (disposed) return
    disposed = true
    worker?.terminate()
    worker = null
    window.removeEventListener("keydown", keyDown)
    window.removeEventListener("keyup", keyUp)
    window.removeEventListener("blur", clearKeys)
    canvas.removeEventListener("pointerdown", startSound)
    ui.takeoff?.removeEventListener("click", demoTakeoff)
    ui.airStart?.removeEventListener("click", quickAirStart)
    ui.settingsButton?.removeEventListener("click", toggleSettings)
    ui.closeSettings?.removeEventListener("click", toggleSettings)
    resetVeil()
    vfx?.dispose()
    vfx = null
    mixer?.stopAllAction()
    mixer = null
    gearAction = null
    sound.dispose()
    bridge.dispose()
    const textures = new Set()
    scene.traverse(object => {
      object.geometry?.dispose()
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      for (const material of materials) {
        if (!material) continue
        for (const value of Object.values(material)) if (value?.isTexture) textures.add(value)
        material.dispose()
      }
    })
    for (const texture of textures) texture.dispose()
    scene.clear()
  }

  try {
    if (ui.loadPhase) ui.loadPhase.textContent = "generating terrain heightfield…"
    const data = await new Promise((resolve, reject) => {
      worker.onmessage = event => resolve(event.data)
      worker.onerror = event => reject(new Error(event.message || "Terrain worker failed"))
      worker.postMessage({})
    })
    worker.terminate()
    worker = null

    const geometry = new BufferGeometry()
    geometry.setAttribute("position", new BufferAttribute(data.positions, 3))
    geometry.setAttribute("color", new BufferAttribute(data.colors, 3))
    geometry.setIndex(new BufferAttribute(data.indices, 1))
    geometry.computeVertexNormals()
    const terrain = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: .95 }))
    terrain.receiveShadow = true
    scene.add(terrain)

    const water = new Mesh(new PlaneGeometry(12000, 12000), new MeshStandardMaterial({ color: "#244f59", roughness: .32, metalness: .15 }))
    water.rotation.x = -Math.PI / 2
    water.position.y = WATER_LEVEL
    scene.add(water)

    const runway = new Mesh(new BoxGeometry(72, .12, 1920), new MeshStandardMaterial({ color: "#414749", roughness: .85 }))
    runway.position.set(0, -.045, -180)
    runway.receiveShadow = true
    scene.add(runway)

    const stripes = new InstancedMesh(new BoxGeometry(1.8, .025, 26), new MeshStandardMaterial({ color: "#e5e0cf" }), 30)
    const matrix = new Matrix4()
    for (let i = 0; i < 30; i++) stripes.setMatrixAt(i, matrix.makeTranslation(0, .03, -1060 + i * 60))
    scene.add(stripes)
    stripes.receiveShadow = true

    if (ui.loadPhase) ui.loadPhase.textContent = "loading F-22 airframe…"
    const gltf = await new GLTFLoader().loadAsync(`${base}f22-low.glb`)
    const model = gltf.scene
    model.traverse(object => { if (object.isMesh) { object.castShadow = true; object.receiveShadow = true } })
    aircraft.add(model)
    const ladder = model.getObjectByName("Object_89")
    if (ladder) {
      ladder.visible = false
      scene.add(ladder)
    }
    const bounds = new Box3().setFromObject(model)
    bounds.getCenter(center)
    bounds.getSize(size)
    model.position.sub(center)
    const normalize = new Group()
    aircraft.add(normalize)
    normalize.add(model)
    const scale = 19 / Math.max(size.x, size.z)
    normalize.scale.setScalar(scale)
    normalize.rotation.y = (size.x > size.z ? Math.PI / 2 : 0) + Math.PI
    model.position.y = -bounds.min.y - controller.tuning.gearClearance / scale

    // Landing gear animation mixer setup
    if (gltf.animations?.length > 0) {
      mixer = new AnimationMixer(model)
      gearAction = mixer.clipAction(gltf.animations[0])
      gearAction.play()
      gearAction.paused = true
      syncGearInstant(controller.state.gear)
    }

    // Aircraft VFX (twin afterburner plumes, shock diamonds, wingtip vapor)
    vfx = new AircraftVFX(aircraft)

    // Hide loading screen when scene assets are built
    if (ui.loading) {
      ui.loading.classList.add("hide")
      setTimeout(() => { if (ui.loading) ui.loading.hidden = true }, 850)
    }
  } catch (error) {
    dispose()
    throw error
  }

  function update(elapsed, delta = 0) {
    if (disposed || paused) return
    if (demoSeconds != null) {
      demoSeconds += delta
      if (controller.state.airspeed > 85) demoKeys.add("KeyS")
      if (demoSeconds >= 12) {
        demoSeconds = null
        showNotice("YOUR CONTROLS · W/S PITCH · A/D ROLL · Q/E YAW", 2400)
      }
    }
    bridge.update(delta, demoSeconds == null ? keys : demoKeys)
    const p = controller.state.position
    if (Math.abs(p.x) > 5500 || Math.abs(p.z) > 5500) {
      bridge.reset()
      sound.resetState({ onGround: true })
      resetVeil()
      syncGearInstant(true)
      demoSeconds = null
      frameCamera(camera)
      showNotice("REGION BOUNDARY · RETURNED TO RUNWAY", 2600)
    }
    moveAircraft()
    chase.set(0, 7, 30).applyQuaternion(aircraft.quaternion).add(aircraft.position)
    camera.position.lerp(chase, 1 - Math.exp(-6 * delta))
    camera.position.y = Math.max(camera.position.y, terrainHeight(camera.position.x, -camera.position.z) + 2)
    target.set(0, 2, -12).applyQuaternion(aircraft.quaternion).add(aircraft.position)
    camera.lookAt(target)
    camera.updateMatrixWorld()

    const s = controller.state

    // Landing gear mechanical transit interpolation
    const targetGear = s.gear ? 1.0 : 0.0
    if (gearProgress !== targetGear) {
      const step = delta / 1.8
      if (gearProgress < targetGear) {
        gearProgress = Math.min(targetGear, gearProgress + step)
      } else {
        gearProgress = Math.max(targetGear, gearProgress - step)
      }
      if (gearAction && mixer) {
        // Cubic smoothstep interpolation for mechanical hydraulic easing
        const tSmooth = gearProgress * gearProgress * (3 - 2 * gearProgress)
        gearAction.time = 0.04 + tSmooth * (6.67 - 0.04)
        mixer.update(0)
      }
    }

    // Dynamic G-force calculation
    euler.setFromQuaternion(aircraft.quaternion, "YXZ")
    const rollDeg = (-euler.z * 180 / Math.PI).toFixed(2)
    const pitchDeg = euler.x * 180 / Math.PI
    const pitchPx = Math.min(50, Math.max(-50, pitchDeg * 3.5)).toFixed(1)
    const normalAccel = Math.abs(s.angularVelocity?.x ?? 0) * s.airspeed
    const bankFactor = s.onGround ? 1.0 : 1.0 / Math.max(0.2, Math.abs(Math.cos(euler.z)))
    const dynamicG = s.onGround ? 1.0 : Math.min(9.0, Math.max(0.2, bankFactor + normalAccel / 9.81))

    // Update supersonic afterburner plumes & wingtip vapor ribbons
    if (vfx) {
      vfx.update({
        dt: delta,
        throttle: s.throttle,
        afterburner: s.afterburner,
        airspeed: s.airspeed,
        gForce: dynamicG,
        timeSeconds: elapsed
      })
    }

    sound.update({ dt: delta, throttle: s.throttle, rpm: s.enginePower, airspeed: s.airspeed, groundSpeed: s.forwardSpeed, afterburner: s.afterburner, onGround: s.onGround, verticalSpeed: s.verticalSpeed, crashed: s.crashed })

    // Full instruments update
    const knots = s.airspeed * 1.94384
    const feet = s.terrainClearance * 3.28084
    const fpm = s.verticalSpeed * 196.85
    const mach = s.airspeed / 340.29
    if (ui.speed) ui.speed.textContent = String(Math.round(knots)).padStart(3, "0")
    if (ui.mach) ui.mach.textContent = `M ${mach.toFixed(2)}`
    if (ui.altitude) ui.altitude.textContent = String(Math.round(feet)).padStart(4, "0")
    if (ui.gforce) ui.gforce.textContent = `${dynamicG.toFixed(1)} G`
    if (ui.vertical) ui.vertical.textContent = `${fpm >= 0 ? "+" : "−"}${String(Math.round(Math.abs(fpm))).padStart(3, "0")}`
    if (ui.throttle) ui.throttle.textContent = String(Math.round(s.throttle * 100)).padStart(2, "0")
    if (ui.throttleBar) ui.throttleBar.style.width = `${s.throttle * 100}%`
    if (ui.abState) {
      ui.abState.classList.toggle("active", Boolean(s.afterburner))
      ui.abState.textContent = s.afterburner ? "STAGE 2" : "MIL"
    }
    const stateStr = s.crashed ? "CRASHED" : s.stall ? "STALL" : s.onGround ? "GROUND" : "AIR"
    if (ui.state) {
      ui.state.textContent = stateStr
      ui.state.parentElement.classList.toggle("stall", s.stall)
      ui.state.parentElement.classList.toggle("crashed", s.crashed)
    }
    if (ui.gearState) {
      const transit = gearProgress > 0.01 && gearProgress < 0.99
      ui.gearState.textContent = transit ? "GEAR TRANSIT" : s.gear ? "GEAR DOWN" : "GEAR UP"
      ui.gearState.classList.toggle("transit", transit)
    }

    // Artificial horizon & collimated pitch ladder update
    if (ui.pitchLadder) {
      ui.pitchLadder.style.transform = `rotate(${rollDeg}deg) translateY(${pitchPx}px)`
    } else if (ui.horizon) {
      ui.horizon.style.transform = `translate(-50%,-50%) rotate(${rollDeg}deg) translateY(${pitchPx}px)`
    }

    // Cloud cockpit fog / veil update
    if (ui.veil) {
      const targetOpacity = computeCloudVeilOpacity(camera.position.x, camera.position.y, camera.position.z)
      if (Math.abs(targetOpacity - currentVeilOpacity) > 0.008 || (targetOpacity === 0 && currentVeilOpacity !== 0)) {
        currentVeilOpacity = targetOpacity
        ui.veil.style.opacity = currentVeilOpacity > 0.005 ? currentVeilOpacity.toFixed(2) : "0"
      }
    }
  }

  window.addEventListener("keydown", keyDown)
  window.addEventListener("keyup", keyUp)
  window.addEventListener("blur", clearKeys)
  canvas.addEventListener("pointerdown", startSound)

  ui.takeoff?.addEventListener("click", demoTakeoff)
  ui.airStart?.addEventListener("click", quickAirStart)
  ui.settingsButton?.addEventListener("click", () => toggleSettings())
  ui.closeSettings?.addEventListener("click", () => toggleSettings(false))
  ui.resetFlight?.addEventListener("click", () => {
    bridge.reset()
    sound.resetState({ onGround: true })
    resetVeil()
    syncGearInstant(true)
    frameCamera(camera)
    showNotice("FLIGHT RESET")
    toggleSettings(false)
    canvas.focus()
  })
  ui.quickAirBtn?.addEventListener("click", () => {
    quickAirStart()
    toggleSettings(false)
  })

  const searchParams = new URLSearchParams(location.search)
  if (searchParams.get("air") === "1" || searchParams.get("quick") === "1") {
    quickAirStart()
  }

  return {
    scene,
    sound,
    frameCamera,
    update,
    dispose,
    showNotice,
    toggleSettings,
    pause(value) { paused = value; clearKeys(); sound.setEnabled(!value) },
    controller,
    bridge
  }
}

export { computeCloudVeilOpacity } from "./cloudVeil.js"
