import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
  SphereGeometry
} from 'three'

function createMesh(geometry, material, position) {
  const mesh = new Mesh(geometry, material)
  mesh.position.set(...position)
  mesh.castShadow = false
  mesh.receiveShadow = false
  return mesh
}

export function createPhaseOneTestScene() {
  const scene = new Scene()
  scene.background = null

  const ground = createMesh(
    new PlaneGeometry(1800, 1800),
    new MeshStandardMaterial({
      color: new Color('#728777'),
      metalness: 0,
      roughness: 0.92
    }),
    [0, -0.05, 0]
  )
  ground.rotation.x = -Math.PI / 2
  scene.add(ground)

  const runway = createMesh(
    new BoxGeometry(9, 0.12, 120),
    new MeshStandardMaterial({
      color: new Color('#2f393c'),
      metalness: 0.05,
      roughness: 0.78
    }),
    [0, 0.02, -28]
  )
  scene.add(runway)

  const diffuse = createMesh(
    new SphereGeometry(2.1, 48, 24),
    new MeshStandardMaterial({
      color: new Color('#d98455'),
      metalness: 0,
      roughness: 0.66
    }),
    [-5.2, 2.1, -8]
  )
  scene.add(diffuse)

  const metallic = createMesh(
    new SphereGeometry(2.1, 48, 24),
    new MeshPhysicalMaterial({
      color: new Color('#d7e1df'),
      metalness: 0.72,
      roughness: 0.24,
      clearcoat: 0.35,
      clearcoatRoughness: 0.2
    }),
    [5.2, 2.1, -8]
  )
  scene.add(metallic)

  const runwayMarker = createMesh(
    new CylinderGeometry(0.42, 0.62, 5.2, 28),
    new MeshStandardMaterial({
      color: new Color('#e8ddbd'),
      metalness: 0.08,
      roughness: 0.5
    }),
    [0, 2.6, -24]
  )
  scene.add(runwayMarker)

  function frameCamera(camera) {
    camera.position.set(18, 8.5, 25)
    camera.lookAt(0, 10, -13)
    camera.updateMatrixWorld()
  }

  function update(elapsedSeconds) {
    runwayMarker.rotation.y = elapsedSeconds * 0.18
  }

  function dispose() {
    scene.traverse(object => {
      object.geometry?.dispose?.()
      if (Array.isArray(object.material)) {
        for (const material of object.material) material.dispose()
      } else {
        object.material?.dispose?.()
      }
    })
    scene.clear()
  }

  return {
    diffuse,
    dispose,
    frameCamera,
    metallic,
    runway,
    runwayMarker,
    scene,
    update
  }
}
