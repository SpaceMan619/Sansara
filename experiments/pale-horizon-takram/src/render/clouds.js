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
  if (options.flightMode) {
    // Cut secondary raymarching iterations in flight mode for locked 60 FPS
    effect.clouds.maxIterationCountToGround = 0
    effect.clouds.maxIterationCountToSun = 1
  }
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

  // Guard resolve against NaN and pitch-black alpha cutouts contaminating temporal history
  const targetResolveEnd = '#endif // TEMPORAL_UPSCALE'
  if (!resolve.fragmentShader.includes(targetResolveEnd)) throw new Error('Clouds resolve shader changed; review resolve adapter')
  resolve.fragmentShader = resolve.fragmentShader.replace(targetResolveEnd, `${targetResolveEnd}
    if (any(isnan(outputColor)) || any(isinf(outputColor))) {
      outputColor = vec4(0.0);
    } else if (outputColor.a > 0.0 && max(outputColor.r, max(outputColor.g, outputColor.b)) < 1e-4) {
      outputColor.a = 0.0;
    }
  `)
  resolve.needsUpdate = true

  // Guard CloudsMaterial against NaN and zero-division:
  // 1. In sampleWeather, inactive layers with height=0 produce minLayerHeights == maxLayerHeights,
  //    causing (height - min) / (max - min) to divide by zero and produce NaN.
  const cloudsMat = effect.cloudsPass.currentMaterial
  const targetRemap = 'weather.heightFraction = remapClamped(vec4(height), minLayerHeights, maxLayerHeights);'
  if (!cloudsMat.fragmentShader.includes(targetRemap)) throw new Error('Clouds fragment shader changed; review remap adapter')
  cloudsMat.fragmentShader = cloudsMat.fragmentShader.replace(targetRemap, `
    vec4 layerDelta = max(maxLayerHeights - minLayerHeights, vec4(1e-3));
    weather.heightFraction = saturate((vec4(height) - minLayerHeights) / layerDelta);
  `)

  // 2. In sampleMedia, guard density / densitySum against division by zero.
  const targetWeight = 'media.weight = density / densitySum;'
  if (!cloudsMat.fragmentShader.includes(targetWeight)) throw new Error('Clouds fragment shader changed; review media.weight adapter')
  cloudsMat.fragmentShader = cloudsMat.fragmentShader.replace(targetWeight, `
    media.weight = densitySum > 1e-6 ? density / densitySum : vec4(0.0);
  `)

  // 3. In applyAerialPerspective, guard against NaN in inscatter/transmittance and prevent
  //    zero-radiance (pure black) clouds from retaining positive alpha.
  const targetAerial = 'color.rgb = color.rgb * transmittance + inscatter * color.a;'
  if (!cloudsMat.fragmentShader.includes(targetAerial)) throw new Error('Clouds fragment shader changed; review applyAerialPerspective adapter')
  cloudsMat.fragmentShader = cloudsMat.fragmentShader.replace(targetAerial, `
    if (any(isnan(inscatter)) || any(isinf(inscatter))) inscatter = vec3(0.0);
    if (any(isnan(transmittance)) || any(isinf(transmittance))) transmittance = vec3(1.0);
    color.rgb = color.rgb * transmittance + inscatter * color.a;
    if (any(isnan(color.rgb)) || any(isinf(color.rgb))) color = vec4(0.0);
    if (color.a > 0.0 && max(color.r, max(color.g, color.b)) < 1e-4) color.a = 0.0;
  `)
  cloudsMat.needsUpdate = true

  // Guard CloudsEffect compositing:
  // Clouds composite via: outputColor.rgb = inputColor.rgb * (1.0 - clouds.a) + clouds.rgb;
  // If clouds has NaN or near-zero radiance with positive alpha, it acts as a pitch-black hole
  // obliterating the aircraft and sky behind it. Guard against NaN and zero-radiance cutouts.
  const targetCloudsComposite = 'vec4 clouds = texture(cloudsBuffer, uv);'
  if (!effect.fragmentShader.includes(targetCloudsComposite)) throw new Error('CloudsEffect shader changed; review compositing adapter')
  effect.fragmentShader = effect.fragmentShader.replace(targetCloudsComposite, `${targetCloudsComposite}
    if (any(isnan(clouds)) || any(isinf(clouds))) {
      clouds = vec4(0.0);
    }
    float cloudLum = max(clouds.r, max(clouds.g, clouds.b));
    if (cloudLum < 1e-4) {
      clouds.a = 0.0;
    } else if (cloudLum < 0.01) {
      clouds.a *= smoothstep(1e-4, 0.01, cloudLum);
    }
  `)

  effect.cloudsPass.resolveMaterial.uniforms.temporalAlpha.value = 0.06
  effect.shadow.temporalPass = false
  effect.shadow.temporalJitter = false
  effect.coverage = 0.4
  Object.assign(effect, atmosphereTextures, assets)
  effect.worldToECEFMatrix.copy(geoFrame.worldToECEFMatrix)
  effect.sunDirection.copy(sunDirection)
  // These heights are ellipsoid-relative; Kigali's ground is already at 1500m.
  // Layer 0: lower cumulus deck (2150m - 2800m ellipsoid / 650m - 1300m AGL)
  effect.cloudLayers[0].altitude = geoFrame.origin.ellipsoidHeightM + 650
  effect.cloudLayers[0].height = 650
  // Layer 1: upper stratocumulus deck (2800m - 3700m ellipsoid / 1300m - 2200m AGL)
  effect.cloudLayers[1].altitude = geoFrame.origin.ellipsoidHeightM + 1300
  effect.cloudLayers[1].height = 900
  // Zero out inactive layers 2 and 3 so uniforms.maxHeight accurately reflects
  // the true cloud ceiling (3700m) without leaving a phantom 8000m layer or
  // phantom [3700, 7500] interval that destabilizes raymarching near cloud tops.
  effect.cloudLayers[2].altitude = 0
  effect.cloudLayers[2].height = 0
  effect.cloudLayers[2].densityScale = 0
  effect.cloudLayers[3].altitude = 0
  effect.cloudLayers[3].height = 0
  effect.cloudLayers[3].densityScale = 0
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
