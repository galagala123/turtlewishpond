import * as THREE from 'three'
import type { ShellshineTier } from '../progression/shellshine'

const ringGeo = new THREE.RingGeometry(0.38, 0.5, 40)

function starGeometry(): THREE.ShapeGeometry {
  const shape = new THREE.Shape()
  const points = 16
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2 + Math.PI / 2
    const radius = i % 2 === 0 ? 0.55 : 0.44
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  const hole = new THREE.Path()
  hole.absarc(0, 0, 0.34, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  return new THREE.ShapeGeometry(shape)
}

const starGeo = starGeometry()
const colors = [0x000000, 0xf4c95d, 0x72e0c1, 0x85d8ff, 0xffdf78, 0xfff1a8] as const

/** 每只龟最多一个低成本、无动态光源的地面光环。 */
export class ShellshineAura {
  readonly mesh: THREE.Mesh
  private material: THREE.MeshBasicMaterial
  private tier: ShellshineTier = 0
  private reduced = false
  private time = 0
  private burstLeft = 0

  constructor() {
    this.material = new THREE.MeshBasicMaterial({
      color: colors[1],
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
    this.mesh = new THREE.Mesh(ringGeo, this.material)
    this.mesh.rotation.x = -Math.PI / 2
    this.mesh.position.y = 0.025
    this.mesh.renderOrder = 3
    this.mesh.visible = false
  }

  set(tier: ShellshineTier, reduced: boolean, celebrate = false): void {
    this.tier = tier
    this.reduced = reduced
    this.mesh.visible = tier > 0
    this.mesh.geometry = tier === 5 ? starGeo : ringGeo
    this.material.color.setHex(colors[tier] ?? colors[1])
    if (celebrate && tier > 0) this.burstLeft = 1600
    if (reduced) {
      this.mesh.rotation.z = 0
      this.mesh.scale.setScalar(1)
    }
  }

  update(dtMs: number): void {
    if (!this.mesh.visible) return
    this.time += dtMs
    this.burstLeft = Math.max(0, this.burstLeft - dtMs)
    const base = 0.24 + this.tier * 0.055
    if (this.reduced) {
      this.material.opacity = Math.min(0.62, base + (this.burstLeft > 0 ? 0.18 : 0))
      this.mesh.scale.setScalar(this.burstLeft > 0 ? 1.18 : 1)
      return
    }
    const wave = (Math.sin(this.time * 0.0035) + 1) / 2
    const burst = this.burstLeft > 0 ? Math.sin((1 - this.burstLeft / 1600) * Math.PI) : 0
    this.material.opacity = Math.min(0.88, base + wave * 0.14 + burst * 0.34)
    this.mesh.scale.setScalar(1 + wave * 0.08 + burst * 0.65)
    this.mesh.rotation.z += dtMs * (this.tier === 5 ? 0.00065 : 0.00025)
  }

  destroy(): void {
    this.mesh.removeFromParent()
    this.material.dispose()
  }
}

const crystalGeo = new THREE.OctahedronGeometry(0.12)

/** Camera-facing appendages attached to the sprite: actual silhouette changes at each form. */
export class AwakeningForm {
  readonly root = new THREE.Group()
  private crest = new THREE.Group()
  private wings = new THREE.Group()
  private feathers: THREE.Mesh[] = []
  private jewels: THREE.Mesh[] = []
  private water = new THREE.MeshBasicMaterial({
    color: 0x64e9ef, transparent: true, opacity: 0.36,
    side: THREE.DoubleSide, depthWrite: false,
  })
  private edge = new THREE.LineBasicMaterial({ color: 0xc9ffff, transparent: true, opacity: 0.9 })
  private crystal = new THREE.MeshBasicMaterial({ color: 0xc6fff5, transparent: true, opacity: 0.95 })
  private reduced = false
  private time = 0

  constructor() {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const shape = new THREE.Shape()
        shape.moveTo(0, 0)
        shape.bezierCurveTo(0.25, 0.06, 0.75 + i * 0.06, 0.45, 1.08 - i * 0.14, 0.85 - i * 0.23)
        shape.bezierCurveTo(0.78, 0.12 - i * 0.09, 0.38, -0.25, 0, 0)
        const feather = new THREE.Mesh(new THREE.ShapeGeometry(shape), this.water)
        feather.position.set(side * 0.21, 0.38, -0.035 - i * 0.006)
        feather.scale.x = side
        feather.add(new THREE.LineSegments(new THREE.EdgesGeometry(feather.geometry), this.edge))
        this.wings.add(feather)
        this.feathers.push(feather)
      }
    }
    for (let i = 0; i < 5; i++) {
      const jewel = new THREE.Mesh(crystalGeo, this.crystal)
      jewel.position.set((i - 2) * 0.14, 1.02 + (2 - Math.abs(i - 2)) * 0.055, 0.04)
      jewel.scale.set(0.65, i === 2 ? 1.8 : 1.1, 0.45)
      this.crest.add(jewel)
      this.jewels.push(jewel)
    }
    this.root.add(this.wings, this.crest)
    this.set(0, false)
  }

  set(tier: ShellshineTier, reduced: boolean): void {
    this.reduced = reduced
    this.root.visible = tier > 0
    this.wings.visible = tier >= 2
    this.jewels.forEach((j, i) => { j.visible = tier >= 3 || i === 2 })
    this.water.color.setHex(tier >= 4 ? 0x91c2ff : 0x64e9ef)
    this.crystal.color.setHex(tier >= 5 ? 0xffe193 : 0xc6fff5)
    this.wings.scale.setScalar(tier >= 4 ? 1.2 : 1)
  }

  update(dtMs: number, excited: boolean): void {
    if (!this.root.visible) return
    this.time += dtMs
    const wave = this.reduced ? 0 : Math.sin(this.time * (excited ? 0.014 : 0.0025))
    this.feathers.forEach((feather, i) => {
      const side = i < 4 ? -1 : 1
      feather.rotation.y = side * wave * (excited ? 0.5 : 0.13)
      feather.rotation.z = side * wave * 0.07
    })
    this.crest.position.y = this.reduced ? 0 : Math.sin(this.time * 0.003) * 0.025
  }

  destroy(): void {
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry !== crystalGeo) obj.geometry.dispose()
      if (obj instanceof THREE.LineSegments) obj.geometry.dispose()
    })
    this.water.dispose()
    this.edge.dispose()
    this.crystal.dispose()
    this.root.removeFromParent()
  }
}

