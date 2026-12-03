import * as THREE from 'three'
import { GAME } from '../config/game'
import type { TossFlourish } from '../net/protocol'
import type { ShellshineTier } from '../progression/shellshine'
import type { GameTextures } from './assets'
import { COIN_GEOMETRY } from './environment'
import { makeFlower } from './pond-bloom'

export interface CoinStyle {
  tier: ShellshineTier
  flourish?: TossFlourish
  reducedMotion: boolean
}

interface Trail {
  line: THREE.Line
  positions: Float32Array
  count: number
  max: number
}

interface Flight {
  mesh: THREE.Mesh
  afterimages: THREE.Mesh[]
  trail: Trail | null
  style: CoinStyle
  t: number
  from: THREE.Vector3
  to: THREE.Vector3
  onLand: () => void
}

interface Ripple {
  mesh: THREE.Mesh
  t: number
  strong: boolean
  flourish: boolean
  reduced: boolean
}

interface SparkCloud {
  points: THREE.Points
  positions: Float32Array
  velocities: Float32Array
  t: number
  life: number
}

const coinMat = new THREE.MeshStandardMaterial({
  color: 0xf2c14e,
  metalness: 0.8,
  roughness: 0.25,
  emissive: 0x5a3a00,
  emissiveIntensity: 0.6,
})
const burstCoinMat = new THREE.MeshStandardMaterial({
  color: 0xffed9b,
  metalness: 0.75,
  roughness: 0.18,
  emissive: 0x8d5e00,
  emissiveIntensity: 1.5,
})
const afterimageMat = new THREE.MeshBasicMaterial({
  color: 0x9fffe7,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
})
const shortTrailMat = new THREE.LineBasicMaterial({ color: 0xf8d66d, transparent: true, opacity: 0.72 })
const burstTrailMat = new THREE.LineBasicMaterial({ color: 0x8fffe2, transparent: true, opacity: 0.9 })
const rippleGeo = new THREE.PlaneGeometry(1, 1)

/** 硬币飞行、尾迹、落水涟漪与纯表现技能。 */
export class Effects {
  readonly root = new THREE.Group()
  private flights: Flight[] = []
  private ripples: Ripple[] = []
  private sparks: SparkCloud[] = []
  private garden: { root: THREE.Group; flowers: THREE.Group[]; t: number; reduced: boolean } | null = null

  constructor(private tex: GameTextures) {}

  setReducedMotion(reduced: boolean): void {
    if (this.garden) this.garden.reduced = reduced
    for (const r of this.ripples) r.reduced = reduced
    for (const flight of this.flights) {
      flight.style.reducedMotion = reduced
      if (!reduced) continue
      for (const ghost of flight.afterimages) ghost.removeFromParent()
      flight.afterimages = []
      if (flight.trail) {
        flight.trail.line.removeFromParent()
        flight.trail.line.geometry.dispose()
        flight.trail = null
      }
    }
    if (reduced) {
      for (const s of this.sparks) {
        s.points.removeFromParent()
        s.points.geometry.dispose()
        ;(s.points.material as THREE.Material).dispose()
      }
      this.sparks = []
    }
  }

  awakenPond(reduced: boolean): void {
    this.garden?.root.removeFromParent()
    const root = new THREE.Group()
    const flowers: THREE.Group[] = []
    for (let i = 0; i < GAME.bloom.finaleFlowers; i++) {
      const flower = makeFlower()
      const side = i % 2 === 0 ? -1 : 1
      const xs = [-10, -7.5, -5, -2.5, 0, 2.5, 5, 11, 13]
      flower.position.set(xs[Math.floor(i / 2) % xs.length], GAME.scene.waterY + 0.06, GAME.scene.island.y + side * 4.3)
      flower.visible = reduced
      root.add(flower)
      flowers.push(flower)
    }
    this.root.add(root)
    this.garden = { root, flowers, t: 0, reduced }
  }

  throwCoin(from: THREE.Vector3, to: THREE.Vector3, style: CoinStyle, onLand: () => void): void {
    const mesh = new THREE.Mesh(COIN_GEOMETRY, style.flourish ? burstCoinMat : coinMat)
    mesh.castShadow = true
    mesh.position.copy(from)
    this.root.add(mesh)

    const hasTrail = !style.reducedMotion && (style.flourish || style.tier >= 2)
    const trail = hasTrail ? this.makeTrail(style.flourish ? 24 : 12, !!style.flourish) : null
    const afterimages = !style.reducedMotion && style.flourish && style.tier >= 4
      ? Array.from({ length: style.tier >= 5 ? 3 : 2 }, (_, i) => {
          const ghost = new THREE.Mesh(COIN_GEOMETRY, afterimageMat)
          ghost.scale.setScalar(0.72 - i * 0.1)
          ghost.position.copy(from)
          this.root.add(ghost)
          return ghost
        })
      : []

    this.flights.push({ mesh, afterimages, trail, style, t: 0, from, to, onLand })
  }

  /** 一个真实落点的全部演出；无论样式如何只由同一个 landing callback 调用一次。 */
  land(x: number, z: number, strong: boolean, style: CoinStyle): void {
    this.splash(x, z, strong, style)
    if (style.reducedMotion) return
    if (style.flourish) {
      const byTier = style.tier >= 5 ? GAME.shellshine.particleCaps.burst : style.tier >= 4 ? 45 : 30
      this.addSparks(x, z, Math.min(GAME.shellshine.particleCaps.burst, byTier), true)
    } else if (style.tier >= 2) {
      this.addSparks(x, z, Math.min(GAME.shellshine.particleCaps.regular, 4 + style.tier * 2), false)
    }
  }

  private makeTrail(max: number, burst: boolean): Trail {
    const positions = new Float32Array(max * 3)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setDrawRange(0, 0)
    const line = new THREE.Line(geometry, burst ? burstTrailMat : shortTrailMat)
    line.frustumCulled = false
    this.root.add(line)
    return { line, positions, count: 0, max }
  }

  private updateTrail(trail: Trail, p: THREE.Vector3): void {
    const { positions, max } = trail
    if (trail.count < max) trail.count++
    for (let i = 0; i < (trail.count - 1) * 3; i++) positions[i] = positions[i + 3]
    const j = (trail.count - 1) * 3
    positions[j] = p.x
    positions[j + 1] = p.y
    positions[j + 2] = p.z
    const attr = trail.line.geometry.getAttribute('position') as THREE.BufferAttribute
    attr.needsUpdate = true
    trail.line.geometry.setDrawRange(0, trail.count)
  }

  private pointAt(f: Flight, k: number, out: THREE.Vector3): THREE.Vector3 {
    out.lerpVectors(f.from, f.to, k)
    out.y += GAME.toss.arcHeight * 4 * k * (1 - k)
    return out
  }

  /** 落水：几圈向外扩散的涟漪（贴在水面上，加色混合）。 */
  private splash(x: number, z: number, strong: boolean, style: CoinStyle): void {
    const y = GAME.scene.waterY + 0.02
    const ripple = this.tex.scene['ripple'].tex
    const delays = style.reducedMotion ? [0] : style.flourish ? [0, 160, 340, 560] : strong ? [0, 220, 480] : [0, 260]
    for (const delay of delays) {
      const material = new THREE.MeshBasicMaterial({
        map: ripple,
        color: style.flourish ? new THREE.Color(2.7, 2.1, 0.75) : new THREE.Color(2.2, 2.4, 2.4),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
      const mesh = new THREE.Mesh(rippleGeo, material)
      mesh.rotation.x = -Math.PI / 2
      mesh.position.set(x, y, z)
      mesh.scale.setScalar(style.reducedMotion ? 1.1 : 0.01)
      mesh.renderOrder = 2
      this.root.add(mesh)
      this.ripples.push({ mesh, t: -delay, strong, flourish: !!style.flourish, reduced: style.reducedMotion })
    }
  }

  private addSparks(x: number, z: number, count: number, burst: boolean): void {
    const positions = new Float32Array(count * 3)
    const velocities = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const j = i * 3
      const angle = Math.random() * Math.PI * 2
      const speed = (burst ? 0.8 : 0.35) + Math.random() * (burst ? 1.8 : 0.8)
      positions[j] = x
      positions[j + 1] = GAME.scene.waterY + 0.08
      positions[j + 2] = z
      velocities[j] = Math.cos(angle) * speed
      velocities[j + 1] = (burst ? 1.5 : 0.7) + Math.random() * (burst ? 2.4 : 1.2)
      velocities[j + 2] = Math.sin(angle) * speed
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const material = new THREE.PointsMaterial({
      color: burst ? 0xffe28a : 0x9fffe1,
      size: burst ? 0.11 : 0.07,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const points = new THREE.Points(geometry, material)
    points.frustumCulled = false
    this.root.add(points)
    this.sparks.push({ points, positions, velocities, t: 0, life: burst ? 1200 : 800 })
  }

  update(dtMs: number): void {
    const T = GAME.toss

    const garden = this.garden
    if (garden) {
      garden.t += dtMs
      for (let i = 0; i < garden.flowers.length; i++) {
        const flower = garden.flowers[i]
        const age = garden.t - i * 95
        flower.visible = garden.reduced || age >= 0
        const entrance = garden.reduced ? 1 : Math.min(1, Math.max(0, age / 650))
        const exit = garden.reduced ? 1 : Math.min(1, Math.max(0, (GAME.bloom.finaleDurationMs - garden.t) / 900))
        flower.scale.setScalar(Math.max(0.001, entrance * exit * 1.35))
        flower.position.y = GAME.scene.waterY + 0.06 + (garden.reduced ? 0 : Math.sin(entrance * Math.PI) * 0.55)
      }
      if (garden.t >= GAME.bloom.finaleDurationMs) {
        garden.root.removeFromParent()
        this.garden = null
      }
    }

    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i]
      f.t += dtMs / T.flightMs
      const k = Math.min(f.t, 1)
      this.pointAt(f, k, f.mesh.position)
      f.mesh.rotation.set(f.t * 9, f.t * 4, 0)
      if (f.trail) this.updateTrail(f.trail, f.mesh.position)
      for (let j = 0; j < f.afterimages.length; j++) {
        const ghostK = Math.max(0, k - (j + 1) * 0.045)
        this.pointAt(f, ghostK, f.afterimages[j].position)
        f.afterimages[j].rotation.copy(f.mesh.rotation)
      }
      if (f.t >= 1) {
        f.mesh.removeFromParent()
        for (const ghost of f.afterimages) ghost.removeFromParent()
        if (f.trail) {
          f.trail.line.removeFromParent()
          f.trail.line.geometry.dispose()
        }
        this.flights.splice(i, 1)
        f.onLand()
      }
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i]
      r.t += dtMs
      if (r.t < 0) continue
      const life = r.reduced ? 900 : r.flourish ? 2100 : r.strong ? 1800 : 1400
      const k = r.t / life
      if (k >= 1) {
        r.mesh.removeFromParent()
        ;(r.mesh.material as THREE.Material).dispose()
        this.ripples.splice(i, 1)
        continue
      }
      const end = r.flourish ? 5.2 : r.strong ? 3.7 : 2.9
      r.mesh.scale.setScalar(r.reduced ? 1.1 + k * 0.35 : 0.3 + k * end)
      ;(r.mesh.material as THREE.MeshBasicMaterial).opacity = r.reduced ? 0.5 * (1 - k) : 1 - k
    }

    const dt = dtMs / 1000
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]
      s.t += dtMs
      const k = s.t / s.life
      if (k >= 1) {
        s.points.removeFromParent()
        s.points.geometry.dispose()
        ;(s.points.material as THREE.Material).dispose()
        this.sparks.splice(i, 1)
        continue
      }
      for (let j = 0; j < s.positions.length; j += 3) {
        s.positions[j] += s.velocities[j] * dt
        s.positions[j + 1] += s.velocities[j + 1] * dt
        s.positions[j + 2] += s.velocities[j + 2] * dt
        s.velocities[j + 1] -= 3.2 * dt
      }
      const attr = s.points.geometry.getAttribute('position') as THREE.BufferAttribute
      attr.needsUpdate = true
      ;(s.points.material as THREE.PointsMaterial).opacity = 1 - k
    }
  }
}

