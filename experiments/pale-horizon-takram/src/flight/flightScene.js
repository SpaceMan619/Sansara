import { Box3, BoxGeometry, BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Scene, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { FlightController } from '../generated/flightController.js'
import { FlightSound } from '../generated/flightSound.js'
import { terrainHeight, terrainNormal, isRunwaySurface, WATER_LEVEL } from '../generated/terrainField.js'
import { createFlightBridge } from './flightBridge.js'
import { createFlightPose } from '../contracts.js'

const base = `${import.meta.env.BASE_URL}legacy/`

export async function createFlightScene(canvas, camera, status, takeoffButton, airButton) {
  const scene = new Scene()
  const keys = new Set()
  const aircraft = new Group()
  scene.add(aircraft)
  const sound = new FlightSound({ assetBase: `${base}audio/`, volume: .45 })
  let disposed = false
  let paused = false
  let hudAt = -Infinity
  let notice = ''
  let demoSeconds = null
  const demoKeys = new Set(['ShiftLeft', 'Space'])
  const controller = new FlightController({
    terrain: { heightAt: terrainHeight, normalAt: terrainNormal, surfaceAt: (x, z) => isRunwaySurface(x, z) ? 'runway' : 'rough' },
    onEvent(type) { notice = type === 'crash' ? 'Aircraft lost; resetting…' : '' }
  })
  const bridge = createFlightBridge(controller)
  const pose = createFlightPose()
  const chase = new Vector3()
  const target = new Vector3()
  const center = new Vector3()
  const size = new Vector3()
  let worker = new Worker(new URL('./terrain.worker.js', import.meta.url), { type: 'module' })

  function dispose() {
    if (disposed) return
    disposed = true
    worker?.terminate()
    worker = null
    window.removeEventListener('keydown', keyDown)
    window.removeEventListener('keyup', keyUp)
    window.removeEventListener('blur', clearKeys)
    canvas.removeEventListener('pointerdown', startSound)
    takeoffButton.removeEventListener('click', demoTakeoff)
    airButton?.removeEventListener('click', quickAirStart)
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
    // Finish worker ownership before starting the next async asset stage.
    const data = await new Promise((resolve, reject) => {
      worker.onmessage = event => resolve(event.data)
      worker.onerror = event => reject(new Error(event.message || 'Terrain worker failed'))
      worker.postMessage({})
    })
    worker.terminate()
    worker = null
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(data.positions, 3))
    geometry.setAttribute('color', new BufferAttribute(data.colors, 3))
    geometry.setIndex(new BufferAttribute(data.indices, 1))
    geometry.computeVertexNormals()
    const terrain = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: .95 }))
    terrain.receiveShadow = true
    scene.add(terrain)
    const water = new Mesh(new PlaneGeometry(12000, 12000), new MeshStandardMaterial({ color: '#244f59', roughness: .32, metalness: .15 }))
    water.rotation.x = -Math.PI / 2
    water.position.y = WATER_LEVEL
    scene.add(water)
    const runway = new Mesh(new BoxGeometry(72, .12, 1920), new MeshStandardMaterial({ color: '#414749', roughness: .85 }))
    runway.position.set(0, -.045, -180)
    runway.receiveShadow = true
    scene.add(runway)
    const stripes = new InstancedMesh(new BoxGeometry(1.8, .025, 26), new MeshStandardMaterial({ color: '#e5e0cf' }), 30)
    const matrix = new Matrix4()
    for (let i = 0; i < 30; i++) stripes.setMatrixAt(i, matrix.makeTranslation(0, .03, -1060 + i * 60))
    scene.add(stripes)
    stripes.receiveShadow = true
    const gltf = await new GLTFLoader().loadAsync(`${base}f22-low.glb`)
    const model = gltf.scene
    model.traverse(object => { if (object.isMesh) { object.castShadow = true; object.receiveShadow = true } })
    aircraft.add(model)
    const ladder = model.getObjectByName('Object_89')
    if (ladder) {
      ladder.visible = false
      scene.add(ladder) // Exclude it from airframe bounds, retain disposal ownership.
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
    // Imported glTF nose points +Z after long-axis alignment; flight uses -Z.
    normalize.rotation.y = (size.x > size.z ? Math.PI / 2 : 0) + Math.PI
    model.position.y = -bounds.min.y - controller.tuning.gearClearance / scale
  } catch (error) {
    dispose()
    throw error
  }

  function startSound() { sound.start().catch(() => {}) }
  function demoTakeoff() {
    bridge.reset()
    sound.resetState({ onGround: true })
    clearKeys()
    frameCamera(camera)
    demoKeys.delete('KeyS')
    demoSeconds = 0
    notice = 'Takeoff demo · press a flight key to take control'
    startSound()
    canvas.focus()
  }
  function quickAirStart() {
    clearKeys()
    demoSeconds = null
    bridge.airStart({ altitude: 1350, speed: 190 })
    sound.resetState({ onGround: false })
    frameCamera(camera)
    notice = 'Air start active · W/S pitch · A/D roll · Q/E rudder · Shift/Ctrl throttle · Space boost'
    startSound()
    canvas.focus()
  }
  function clearKeys() { keys.clear() }
  function keyDown(event) {
    if (event.target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(event.target.tagName)) return
    demoSeconds = null
    notice = ''
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(event.code)) event.preventDefault()
    if (event.code === 'Tab') {
      if (!event.repeat) location.href = `${import.meta.env.BASE_URL}../../../rooms.html?travel=1&current=paleHorizon`
      return
    }
    if (event.code === 'KeyR') {
      if (!event.repeat) { bridge.reset(); sound.resetState({ onGround: true }); frameCamera(camera) }
      return
    }
    if (event.code === 'KeyT') {
      if (!event.repeat) quickAirStart()
      return
    }
    if (event.code === 'KeyG') {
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
  function update(elapsed, delta = 0) {
    if (disposed || paused) return
    if (demoSeconds != null) {
      demoSeconds += delta
      if (controller.state.airspeed > 85) demoKeys.add('KeyS')
      if (demoSeconds >= 12) { demoSeconds = null; notice = 'Your controls · W/S pitch, A/D roll' }
    }
    bridge.update(delta, demoSeconds == null ? keys : demoKeys)
    const p = controller.state.position
    if (Math.abs(p.x) > 5000 || Math.abs(p.z) > 5000) {
      bridge.reset()
      sound.resetState({ onGround: true })
      demoSeconds = null
      frameCamera(camera)
      notice = 'End of preview region; returned to runway'
    }
    moveAircraft()
    chase.set(0, 7, 30).applyQuaternion(aircraft.quaternion).add(aircraft.position)
    camera.position.lerp(chase, 1 - Math.exp(-6 * delta))
    camera.position.y = Math.max(camera.position.y, terrainHeight(camera.position.x, -camera.position.z) + 2)
    target.set(0, 2, -12).applyQuaternion(aircraft.quaternion).add(aircraft.position)
    camera.lookAt(target)
    camera.updateMatrixWorld()
    const s = controller.state
    sound.update({ dt: delta, throttle: s.throttle, rpm: s.enginePower, airspeed: s.airspeed, groundSpeed: s.forwardSpeed, afterburner: s.afterburner, onGround: s.onGround, verticalSpeed: s.verticalSpeed, crashed: s.crashed })
    if (elapsed - hudAt > .2) {
      status.textContent = `${Math.round(s.airspeed * 3.6)} km/h · ${Math.round(s.terrainClearance)} m clearance · throttle ${Math.round(s.throttle * 100)}% · gear ${s.gear ? 'down' : 'up'}${notice ? ` · ${notice}` : ''}`
      hudAt = elapsed
    }
  }
  window.addEventListener('keydown', keyDown)
  window.addEventListener('keyup', keyUp)
  window.addEventListener('blur', clearKeys)
  canvas.addEventListener('pointerdown', startSound)
  takeoffButton.hidden = false
  takeoffButton.addEventListener('click', demoTakeoff)
  if (airButton) {
    airButton.hidden = false
    airButton.addEventListener('click', quickAirStart)
  }
  const searchParams = new URLSearchParams(location.search)
  if (searchParams.get('air') === '1' || searchParams.get('quick') === '1') {
    quickAirStart()
  }
  return { scene, frameCamera, update, dispose, pause(value) { paused = value; clearKeys(); sound.setEnabled(!value) } }
}
