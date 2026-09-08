import {
  AdditiveBlending,
  ConeGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PointLight,
  Vector3
} from "three"

/**
 * Aircraft VFX manager for F-22 Raptor:
 * - Twin Pratt & Whitney F119 supersonic afterburner flame plumes with shock diamonds
 * - Tail-rudder heat illumination point light
 * - Aerodynamic wingtip vortex ribbons triggered during high-G maneuvers
 */
export class AircraftVFX {
  constructor(aircraftGroup) {
    this.root = new Group()
    this.root.name = "AircraftVFX"
    aircraftGroup.add(this.root)

    // Twin afterburner exhaust nozzles
    // In normalized aircraft coordinates:
    // Left nozzle: x = -0.745, y = 0.36, z = 5.75
    // Right nozzle: x = +0.745, y = 0.36, z = 5.75
    this.nozzleLeftPos = new Vector3(-0.745, 0.36, 5.75)
    this.nozzleRightPos = new Vector3(0.745, 0.36, 5.75)

    // Outer flame cone geometry (points backward along +Z)
    const flameGeo = new ConeGeometry(0.38, 3.4, 16, 1, true)
    flameGeo.rotateX(-Math.PI / 2)
    flameGeo.translate(0, 0, 1.7)

    // Inner shock diamond core geometry
    const innerGeo = new ConeGeometry(0.22, 2.2, 12, 1, true)
    innerGeo.rotateX(-Math.PI / 2)
    innerGeo.translate(0, 0, 1.1)

    const outerMat = new MeshBasicMaterial({
      color: 0x3388ff,
      transparent: true,
      opacity: 0.0,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide
    })

    const innerMat = new MeshBasicMaterial({
      color: 0xfff0dd,
      transparent: true,
      opacity: 0.0,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide
    })

    // Left plume
    this.leftOuter = new Mesh(flameGeo, outerMat)
    this.leftInner = new Mesh(innerGeo, innerMat)
    this.leftOuter.position.copy(this.nozzleLeftPos)
    this.leftInner.position.copy(this.nozzleLeftPos)
    this.root.add(this.leftOuter, this.leftInner)

    // Right plume
    this.rightOuter = new Mesh(flameGeo, outerMat)
    this.rightInner = new Mesh(innerGeo, innerMat)
    this.rightOuter.position.copy(this.nozzleRightPos)
    this.rightInner.position.copy(this.nozzleRightPos)
    this.root.add(this.rightOuter, this.rightInner)

    // Tail heat glow light illuminating vertical stabilizers during AB
    this.tailLight = new PointLight(0xff9944, 0, 12, 2)
    this.tailLight.position.set(0, 0.6, 6.2)
    this.root.add(this.tailLight)

    // Wingtip vortex emitters (left and right wingtips)
    this.wingtipLeftPos = new Vector3(-6.95, 0.35, 3.5)
    this.wingtipRightPos = new Vector3(6.95, 0.35, 3.5)

    // Wingtip vapor trails
    const vaporGeo = new ConeGeometry(0.12, 4.5, 8, 1, true)
    vaporGeo.rotateX(-Math.PI / 2)
    vaporGeo.translate(0, 0, 2.25)

    this.vaporMat = new MeshBasicMaterial({
      color: 0xddeeff,
      transparent: true,
      opacity: 0.0,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide
    })

    this.leftVapor = new Mesh(vaporGeo, this.vaporMat)
    this.rightVapor = new Mesh(vaporGeo, this.vaporMat)
    this.leftVapor.position.copy(this.wingtipLeftPos)
    this.rightVapor.position.copy(this.wingtipRightPos)
    this.root.add(this.leftVapor, this.rightVapor)

    this.outerMat = outerMat
    this.innerMat = innerMat
    this.currentABIntensity = 0
    this.currentVaporIntensity = 0
  }

  update({ dt, throttle, afterburner, airspeed, gForce, timeSeconds }) {
    // Target afterburner intensity: 1.0 on afterburner, or partial ramp at throttle > 85%
    let targetAB = 0
    if (afterburner) {
      targetAB = 1.0
    } else if (throttle > 0.85) {
      targetAB = ((throttle - 0.85) / 0.15) * 0.45
    }

    // Smooth response
    this.currentABIntensity += (targetAB - this.currentABIntensity) * Math.min(1, dt * 14)

    if (this.currentABIntensity > 0.01) {
      this.leftOuter.visible = true
      this.rightOuter.visible = true
      this.leftInner.visible = true
      this.rightInner.visible = true

      // Supersonic shock-diamond flicker
      const flicker = 1.0 + 0.08 * Math.sin(timeSeconds * 55) + 0.05 * Math.cos(timeSeconds * 83)
      const scaleZ = (0.8 + 0.6 * this.currentABIntensity) * flicker
      const scaleXY = (0.7 + 0.4 * this.currentABIntensity) * (1 + 0.04 * Math.sin(timeSeconds * 65))

      this.leftOuter.scale.set(scaleXY, scaleXY, scaleZ)
      this.rightOuter.scale.set(scaleXY, scaleXY, scaleZ)
      this.leftInner.scale.set(scaleXY * 0.85, scaleXY * 0.85, scaleZ * 0.9)
      this.rightInner.scale.set(scaleXY * 0.85, scaleXY * 0.85, scaleZ * 0.9)

      // Color temperature shift: deep blue-violet core at high power
      const boost = afterburner ? 1.0 : 0.6
      this.outerMat.opacity = Math.min(0.85, this.currentABIntensity * 0.85 * boost)
      this.innerMat.opacity = Math.min(0.95, this.currentABIntensity * 0.95 * boost)
      this.tailLight.intensity = this.currentABIntensity * (afterburner ? 3.5 : 1.2)
    } else {
      this.leftOuter.visible = false
      this.rightOuter.visible = false
      this.leftInner.visible = false
      this.rightInner.visible = false
      this.tailLight.intensity = 0
    }

    // Wingtip vortex vapor: triggers at high G (gForce > 2.2) when airspeed > 90 kt (46 m/s)
    let targetVapor = 0
    if (gForce > 2.2 && airspeed > 46) {
      targetVapor = Math.min(0.65, (gForce - 2.2) * 0.22)
    }
    this.currentVaporIntensity += (targetVapor - this.currentVaporIntensity) * Math.min(1, dt * 8)

    if (this.currentVaporIntensity > 0.02) {
      this.leftVapor.visible = true
      this.rightVapor.visible = true
      this.vaporMat.opacity = this.currentVaporIntensity
      const vScale = 1.0 + this.currentVaporIntensity * 1.5
      this.leftVapor.scale.set(1, 1, vScale)
      this.rightVapor.scale.set(1, 1, vScale)
    } else {
      this.leftVapor.visible = false
      this.rightVapor.visible = false
    }
  }

  dispose() {
    this.outerMat.dispose()
    this.innerMat.dispose()
    this.vaporMat.dispose()
    this.root.removeFromParent()
  }
}
