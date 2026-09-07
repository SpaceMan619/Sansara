import { Matrix4, Vector3 } from 'three'

export const WGS84_SEMI_MAJOR_AXIS_M = 6378137
export const WGS84_INVERSE_FLATTENING = 298.257223563

const flattening = 1 / WGS84_INVERSE_FLATTENING
const eccentricitySquared = flattening * (2 - flattening)

function assertFinite(value, label) {
  if (!Number.isFinite(value)) {
    throw new TypeError(`${label} must be finite`)
  }
}

function writeVector(out, x, y, z) {
  if (typeof out.set === 'function') {
    return out.set(x, y, z)
  }
  out.x = x
  out.y = y
  out.z = z
  return out
}

export function geodeticToECEF(origin, out = new Vector3()) {
  const { latitudeDeg, longitudeDeg, ellipsoidHeightM } = origin
  assertFinite(latitudeDeg, 'latitudeDeg')
  assertFinite(longitudeDeg, 'longitudeDeg')
  assertFinite(ellipsoidHeightM, 'ellipsoidHeightM')

  if (latitudeDeg < -90 || latitudeDeg > 90) {
    throw new RangeError('latitudeDeg must be between -90 and 90')
  }
  if (longitudeDeg < -180 || longitudeDeg > 180) {
    throw new RangeError('longitudeDeg must be between -180 and 180')
  }

  const latitude = (latitudeDeg * Math.PI) / 180
  const longitude = (longitudeDeg * Math.PI) / 180
  const sinLatitude = Math.sin(latitude)
  const cosLatitude = Math.cos(latitude)
  const sinLongitude = Math.sin(longitude)
  const cosLongitude = Math.cos(longitude)
  const primeVerticalRadius =
    WGS84_SEMI_MAJOR_AXIS_M /
    Math.sqrt(1 - eccentricitySquared * sinLatitude * sinLatitude)

  return writeVector(
    out,
    (primeVerticalRadius + ellipsoidHeightM) * cosLatitude * cosLongitude,
    (primeVerticalRadius + ellipsoidHeightM) * cosLatitude * sinLongitude,
    (primeVerticalRadius * (1 - eccentricitySquared) + ellipsoidHeightM) *
      sinLatitude
  )
}

export class GeoFrame {
  constructor(origin) {
    this.origin = {
      latitudeDeg: 0,
      longitudeDeg: 0,
      ellipsoidHeightM: 0
    }
    this.worldToECEFMatrix = new Matrix4()
    this.revision = 0

    this._ecefOrigin = new Vector3()
    this._east = new Vector3()
    this._up = new Vector3()
    this._south = new Vector3()

    this.setOrigin(origin)
  }

  setOrigin(origin) {
    const { latitudeDeg, longitudeDeg, ellipsoidHeightM } = origin
    geodeticToECEF(origin, this._ecefOrigin)

    const latitude = (latitudeDeg * Math.PI) / 180
    const longitude = (longitudeDeg * Math.PI) / 180
    const sinLatitude = Math.sin(latitude)
    const cosLatitude = Math.cos(latitude)
    const sinLongitude = Math.sin(longitude)
    const cosLongitude = Math.cos(longitude)

    this.origin.latitudeDeg = latitudeDeg
    this.origin.longitudeDeg = longitudeDeg
    this.origin.ellipsoidHeightM = ellipsoidHeightM

    this._east.set(-sinLongitude, cosLongitude, 0)
    this._up.set(
      cosLatitude * cosLongitude,
      cosLatitude * sinLongitude,
      sinLatitude
    )
    this._south.set(
      sinLatitude * cosLongitude,
      sinLatitude * sinLongitude,
      -cosLatitude
    )

    const east = this._east
    const up = this._up
    const south = this._south
    const ecef = this._ecefOrigin
    this.worldToECEFMatrix.set(
      east.x,
      up.x,
      south.x,
      ecef.x,
      east.y,
      up.y,
      south.y,
      ecef.y,
      east.z,
      up.z,
      south.z,
      ecef.z,
      0,
      0,
      0,
      1
    )

    this.revision += 1
    return this
  }

  localToECEF(localPosition, out = new Vector3()) {
    assertFinite(localPosition.x, 'localPosition.x')
    assertFinite(localPosition.y, 'localPosition.y')
    assertFinite(localPosition.z, 'localPosition.z')

    const { x, y, z } = localPosition
    return writeVector(
      out,
      this._ecefOrigin.x +
        this._east.x * x +
        this._up.x * y +
        this._south.x * z,
      this._ecefOrigin.y +
        this._east.y * x +
        this._up.y * y +
        this._south.y * z,
      this._ecefOrigin.z +
        this._east.z * x +
        this._up.z * y +
        this._south.z * z
    )
  }

  ecefToLocal(ecefPosition, out = new Vector3()) {
    assertFinite(ecefPosition.x, 'ecefPosition.x')
    assertFinite(ecefPosition.y, 'ecefPosition.y')
    assertFinite(ecefPosition.z, 'ecefPosition.z')

    const dx = ecefPosition.x - this._ecefOrigin.x
    const dy = ecefPosition.y - this._ecefOrigin.y
    const dz = ecefPosition.z - this._ecefOrigin.z

    return writeVector(
      out,
      dx * this._east.x + dy * this._east.y + dz * this._east.z,
      dx * this._up.x + dy * this._up.y + dz * this._up.z,
      dx * this._south.x + dy * this._south.y + dz * this._south.z
    )
  }
}
