import { CloudsEffect } from '@takram/three-clouds'
import { STBNLoader } from '@takram/three-geospatial'
import { Data3DTexture, LinearFilter, NoColorSpace, RedFormat,
  RepeatWrapping, TextureLoader, Matrix3, Vector3 } from 'three'

const base = `${import.meta.env?.BASE_URL ?? './'}clouds/`

async function volume(name, size) {
  const response = await fetch(base + name)
  if (!response.ok) throw new Error(`Cloud asset ${name}: HTTP ${response.status}`)
  const data = new Uint8Array(await response.arrayBuffer())
  if (data.length !== size ** 3) throw new Error(`Invalid cloud volume: ${name}`)
  const texture = new Data3DTexture(data, size, size, size)
  texture.format = RedFormat
  texture.minFilter = texture.magFilter = LinearFilter
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  return texture
}

export async function loadCloudAssets() {
  const results = await Promise.allSettled([
    new TextureLoader().loadAsync(base + 'local_weather.png'),
    volume('shape.bin', 128), volume('shape_detail.bin', 32),
    new TextureLoader().loadAsync(base + 'turbulence.png'),
    new STBNLoader().loadAsync(base + 'stbn.bin')
  ])
  const failed = results.find(result => result.status === 'rejected')
  if (failed) {
    for (const result of results) if (result.status === 'fulfilled') result.value.dispose()
    throw failed.reason
  }
  const textures = results.map(result => result.value)
  for (const texture of textures) {
    texture.colorSpace = NoColorSpace
    texture.wrapS = texture.wrapT = RepeatWrapping
  }
  return Object.fromEntries(['localWeatherTexture', 'shapeTexture',
    'shapeDetailTexture', 'turbulenceTexture', 'stbnTexture'].map((key, i) => [key, textures[i]]))
}

export const CLOUD_RESOLUTION_PRESETS = {
  performance: 0.5,
  flight: 0.65,
  balanced: 0.75,
  high: 1.0
}

export function createCloudEffect(camera, geoFrame, sunDirection, atmosphereTextures, assets, options = {}) {
  const effect = new CloudsEffect(camera)
  effect.qualityPreset = 'medium'
  effect.resolutionScale = options.resolutionScale ?? (options.flightMode ? CLOUD_RESOLUTION_PRESETS.flight : CLOUD_RESOLUTION_PRESETS.balanced)
  // Render every low-resolution pixel, then reproject and accumulate samples.
  // Upscaling is separate from temporal antialiasing; disabling both causes shimmer.
  effect.temporalUpscale = false
  effect.skipRendering = false
  // Pinned 0.7.6 still reads/clips history when temporalAlpha is 1. A reset
  // needs an actual history bypass: multiplying invalid history by zero does
  // not remove NaNs, and a distant old silhouette must not survive a teleport.
  const resolve = effect.cloudsPass.resolveMaterial
  const main = 'void main() {'
  if (!resolve.fragmentShader.includes(main)) throw new Error('Cloud resolve shader changed; review reset adapter')
  resolve.fragmentShader = resolve.fragmentShader.replace(main, `${main}
    #ifndef TEMPORAL_UPSCALE
    if (temporalAlpha >= 0.999) {
      ivec2 resetCoord = ivec2(gl_FragCoord.xy);
      outputColor = texelFetch(colorBuffer, resetCoord, 0);
      #ifdef SHADOW_LENGTH
      outputShadowLength = texelFetch(shadowLengthBuffer, resetCoord, 0).r;
      #endif
      return;
    }
    #endif
  `)
  effect.cloudsPass.resolveMaterial.uniforms.temporalAlpha.value = 0.06
  effect.shadow.temporalPass = false
  effect.shadow.temporalJitter = false
  effect.coverage = 0.4
  Object.assign(effect, atmosphereTextures, assets)
  effect.worldToECEFMatrix.copy(geoFrame.worldToECEFMatrix)
  effect.sunDirection.copy(sunDirection)
  // These heights are ellipsoid-relative; Kigali's ground is already at 1500m.
  effect.cloudLayers[0].altitude = geoFrame.origin.ellipsoidHeightM + 650
  effect.cloudLayers[1].altitude = geoFrame.origin.ellipsoidHeightM + 1300
  effect.cloudLayers[1].height = 900
  effect.cloudLayers[2].densityScale = 0
  setCloudWind(effect, geoFrame)
  return effect
}

export function setCloudWind(effect, geoFrame) {
  // Takram velocities are texture-offset units/second, NOT metres/second.
  // shader: samplePosition = positionECEF * repeat + offset.
  // Convert a gentle local wind to ECEF, then negate and scale by texture repeat
  // so the visible features drift with the wind rather than against it.
  const windECEF = new Vector3(2, 0, 0.5).applyMatrix3(
    new Matrix3().setFromMatrix4(geoFrame.worldToECEFMatrix)
  )
  effect.shapeVelocity.copy(windECEF).multiply(effect.shapeRepeat).negate()
  effect.shapeDetailVelocity.copy(windECEF).multiply(effect.shapeDetailRepeat).negate()
}
