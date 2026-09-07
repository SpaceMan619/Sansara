export const PHASE_ONE_ASSET_MANIFEST = Object.freeze({
  generatedAtRuntime: Object.freeze([
    'transmittance LUT',
    'multiple-scattering LUT',
    'irradiance LUT'
  ]),
  localUrls: Object.freeze([]),
  remoteUrls: Object.freeze([])
})

export function assertPhaseOneAssetsAreLocal(
  manifest = PHASE_ONE_ASSET_MANIFEST
) {
  if (manifest.remoteUrls.length !== 0) {
    throw new Error('Phase 1 must not request remote atmosphere assets')
  }
  return manifest
}
