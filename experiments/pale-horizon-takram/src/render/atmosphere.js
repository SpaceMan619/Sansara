import {
  AerialPerspectiveEffect,
  PrecomputedTexturesGenerator,
  SkyLightProbe,
  SkyMaterial,
  SunDirectionalLight,
  getSunDirectionECEF
} from '@takram/three-atmosphere'
import {
  EffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  HueSaturationEffect,
  BrightnessContrastEffect
} from 'postprocessing'
import {
  HalfFloatType,
  CubeCamera,
  Mesh,
  NoToneMapping,
  PMREMGenerator,
  PlaneGeometry,
  Scene,
  WebGLCubeRenderTarget,
  Vector3
} from 'three'

import { assertPhaseOneAssetsAreLocal } from './assetManifest.js'
import { createCloudEffect, loadCloudAssets } from './clouds.js'

const DEFAULT_DATE = new Date('2026-09-07T10:00:00+02:00')

function disposeTextures(textures) {
  if (textures == null) return
  const unique = new Set(Object.values(textures).filter(Boolean))
  for (const texture of unique) texture.dispose()
}

function assignAtmosphereTextures(target, textures) {
  target.irradianceTexture = textures.irradianceTexture
  target.scatteringTexture = textures.scatteringTexture
  target.transmittanceTexture = textures.transmittanceTexture
  target.singleMieScatteringTexture = textures.singleMieScatteringTexture ?? null
  target.higherOrderScatteringTexture =
    textures.higherOrderScatteringTexture ?? null
}

export class AtmosphereSystem {
  constructor({ renderer, scene, camera, geoFrame, date = DEFAULT_DATE, resolutionScale, flightMode = false }) {
    assertPhaseOneAssetsAreLocal()

    this.renderer = renderer
    this.scene = scene
    this.camera = camera
    this.geoFrame = geoFrame
    this.date = date
    this.flightMode = flightMode
    this.resolutionScale = resolutionScale ?? (flightMode ? 0.65 : 0.75)
    this.disposed = false
    this.textures = null
    this.generator = null
    this.historyInvalid = true
    this.previousCameraPosition = camera.position.clone()
    this.previousCameraQuaternion = camera.quaternion.clone()

    renderer.toneMapping = NoToneMapping
    renderer.toneMappingExposure = 2.5

    this.skyMaterial = new SkyMaterial({ ground: false, moon: false })
    this.sky = new Mesh(new PlaneGeometry(2, 2), this.skyMaterial)
    this.sky.frustumCulled = false
    this.sky.renderOrder = -1000

    this.sunLight = new SunDirectionalLight({ distance: 300 })
    if (renderer.shadowMap.enabled) {
      this.sunLight.castShadow = true
      this.sunLight.shadow.mapSize.set(1024, 1024)
      Object.assign(this.sunLight.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 700 })
      this.sunLight.shadow.camera.updateProjectionMatrix()
      this.sunLight.shadow.bias = -0.00015
      this.sunLight.shadow.normalBias = .08
    }
    this.sunTarget = this.sunLight.target
    this.skyLight = new SkyLightProbe()
    this.aerialPerspective = new AerialPerspectiveEffect(camera, {
      sunLight: false,
      skyLight: false
    })
    this.toneMapping = new ToneMappingEffect({ mode: ToneMappingMode.AGX })
    this.saturation = new HueSaturationEffect({ saturation: .12 })
    this.contrast = new BrightnessContrastEffect({ contrast: .12 })
    this.renderPass = new RenderPass(scene, camera)
    this.composer = new EffectComposer(renderer, {
      frameBufferType: HalfFloatType,
      multisampling: 0
    })
    this.composer.addPass(this.renderPass)

    scene.add(this.sky, this.sunLight, this.sunTarget, this.skyLight)

    this.sunDirection = getSunDirectionECEF(date, new Vector3())
    this.applyGeoFrame()
    this.ready = this.initialize()
  }

  applyGeoFrame() {
    const matrix = this.geoFrame.worldToECEFMatrix
    this.skyMaterial.worldToECEFMatrix.copy(matrix)
    this.sunLight.worldToECEFMatrix.copy(matrix)
    this.skyLight.worldToECEFMatrix.copy(matrix)
    this.aerialPerspective.worldToECEFMatrix.copy(matrix)

    this.skyMaterial.sunDirection.copy(this.sunDirection)
    this.sunLight.sunDirection.copy(this.sunDirection)
    this.skyLight.sunDirection.copy(this.sunDirection)
    this.aerialPerspective.sunDirection.copy(this.sunDirection)
    this.geoRevision = this.geoFrame.revision
  }

  async initialize() {
    const generator = new PrecomputedTexturesGenerator(this.renderer, {
      type: HalfFloatType,
      combinedScattering: true,
      higherOrderScattering: true
    })
    this.generator = generator

    try {
      const textures = await generator.update()
      if (this.disposed) {
        return this
      }

      this.textures = textures
      assignAtmosphereTextures(this.skyMaterial, textures)
      assignAtmosphereTextures(this.aerialPerspective, textures)
      this.sunLight.transmittanceTexture = textures.transmittanceTexture
      this.skyLight.irradianceTexture = textures.irradianceTexture
      generator.dispose({ textures: false })
      this.generator = null
      this.updateLights()
      this.createEnvironment()
      if (new URLSearchParams(location.search).get('clouds') !== '0') {
        this.cloudAssets = await loadCloudAssets()
        if (this.disposed) {
          disposeTextures(this.cloudAssets)
          this.cloudAssets = null
          return this
        }
        this.cloudEffect = createCloudEffect(this.camera, this.geoFrame,
          this.sunDirection, this.textures, this.cloudAssets, {
            resolutionScale: this.resolutionScale,
            flightMode: this.flightMode
          })
        this.onCloudChange = () => {
          this.aerialPerspective.shadow = this.cloudEffect.atmosphereShadow
          this.aerialPerspective.shadowLength = this.cloudEffect.atmosphereShadowLength
        }
        this.cloudEffect.events.addEventListener('change', this.onCloudChange)
      }
      this.effectPass = this.cloudEffect
        ? new EffectPass(this.camera, this.aerialPerspective, this.cloudEffect, this.toneMapping, this.saturation, this.contrast)
        : new EffectPass(this.camera, this.aerialPerspective, this.toneMapping, this.saturation, this.contrast)
      this.composer.addPass(this.effectPass)
      return this
    } catch (error) {
      if (this.generator) generator.dispose()
      this.generator = null
      throw new Error('Takram atmosphere LUT generation failed', { cause: error })
    }
  }

  updateLights() {
    this.sunTarget.position.copy(this.camera.position)
    this.sunLight.target.updateMatrixWorld()
    this.skyLight.position.copy(this.camera.position)
    this.skyLight.updateMatrixWorld()
    this.sunLight.update()
    this.skyLight.update()
  }

  createEnvironment() {
    // Capture only the atmospheric sky, once; never render the scene recursively.
    const environmentScene = new Scene()
    const sky = new Mesh(this.sky.geometry, this.skyMaterial)
    sky.frustumCulled = false
    environmentScene.add(sky)
    const cubeTarget = new WebGLCubeRenderTarget(128, { type: HalfFloatType })
    const cubeCamera = new CubeCamera(0.1, 1000, cubeTarget)
    cubeCamera.position.copy(this.camera.position)
    const pmrem = new PMREMGenerator(this.renderer)
    const previousAutoClear = this.renderer.autoClear
    try {
      this.renderer.autoClear = true
      cubeCamera.update(this.renderer, environmentScene)
      this.environmentTarget = pmrem.fromCubemap(cubeTarget.texture)
      this.scene.environment = this.environmentTarget.texture
      // The environment supplies diffuse irradiance as well as specular light.
      this.skyLight.intensity = 0
    } finally {
      this.renderer.autoClear = previousAutoClear
      cubeTarget.dispose()
      pmrem.dispose()
    }
  }

  update(frameContext) {
    if (this.disposed || this.textures == null) return
    if (frameContext.geoRevision !== this.geoRevision) {
      this.applyGeoFrame()
      if (this.cloudEffect) this.cloudEffect.worldToECEFMatrix.copy(this.geoFrame.worldToECEFMatrix)
      this.resetHistory()
    }
    if (this.cloudEffect) {
      // Ordinary orbit motion uses upstream velocity reprojection. Discontinuities
      // must instead seed history from the current frame, avoiding old silhouettes.
      const jumped = this.previousCameraPosition.distanceToSquared(this.camera.position) > 2500 ||
        this.previousCameraQuaternion.angleTo(this.camera.quaternion) > Math.PI / 6
      this.cloudEffect.cloudsPass.resolveMaterial.uniforms.temporalAlpha.value =
        this.historyInvalid || jumped ? 1 : 0.06
      this.historyInvalid = false
      this.previousCameraPosition.copy(this.camera.position)
      this.previousCameraQuaternion.copy(this.camera.quaternion)
    }
    this.updateLights()
  }

  render(deltaSeconds) {
    if (this.disposed || this.textures == null) return
    this.composer.render(deltaSeconds)
  }

  resize(widthPx, heightPx) {
    if (this.disposed) return
    this.composer.setSize(widthPx, heightPx, false)
    this.resetHistory()
  }

  setQuality() {
    // Phase 1 intentionally has a single atmosphere quality level.
  }

  resetHistory() {
    // One current-only resolve overwrites the ping-pong history on the next frame.
    // This also initializes newly allocated render targets after a resize.
    this.historyInvalid = true
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true

    this.scene.remove(this.sky, this.sunLight, this.sunTarget, this.skyLight)
    this.sky.geometry.dispose()
    this.skyMaterial.dispose()
    this.sunLight.shadow.dispose()
    if (this.cloudEffect) {
      this.cloudEffect.events.removeEventListener('change', this.onCloudChange)
      this.cloudEffect.cloudsPass.dispose()
      this.cloudEffect.shadowPass.dispose()
    }
    this.composer.dispose()
    if (!this.effectPass) {
      this.aerialPerspective.dispose()
      this.toneMapping.dispose()
      this.saturation.dispose()
      this.contrast.dispose()
      this.cloudEffect?.dispose()
    }
    disposeTextures(this.cloudAssets)
    if (this.scene.environment === this.environmentTarget?.texture) {
      this.scene.environment = null
    }
    this.environmentTarget?.dispose()
    disposeTextures(this.textures)
    this.textures = null
    this.generator?.dispose()
    this.generator = null
  }
}

export function createAtmosphereSystem(options) {
  return new AtmosphereSystem(options)
}
