import * as THREE from 'three'
import { GAME } from '../config/game'
import { ATMOSPHERES } from '../themes/atmosphere'
import type { ThemeId } from '../themes/ids'
import { seeded } from './assets'

/** Decorative only: no colliders, extra point lights, networking or per-frame allocations. */
export class Atmosphere {
  readonly root = new THREE.Group()
  private time = 0
  private reduced = false
  private motes: THREE.Points
  private points: Float32Array
  private seeds: Float32Array
  private particlesMat: THREE.ShaderMaterial
  private lanterns: THREE.InstancedMesh | null = null
  private caps: THREE.InstancedMesh | null = null
  private jets: THREE.Mesh[] = []
  private streams: THREE.Vector3[][] = []
  private drops: THREE.InstancedMesh | null = null
  private matrix = new THREE.Matrix4()
  private quaternion = new THREE.Quaternion()
  private position = new THREE.Vector3()
  private scale = new THREE.Vector3(1, 1, 1)
  private burst = 0

  constructor(id: ThemeId) {
    const look = ATMOSPHERES[id]
    const rand = seeded(id === 'garden' ? 304 : id === 'fountain' ? 705 : 903)
    this.points = new Float32Array(look.particleCount * 3)
    this.seeds = new Float32Array(look.particleCount * 4)
    for (let i = 0; i < look.particleCount; i++) {
      const j = i * 4
      this.seeds[j] = (rand() - 0.5) * 30
      this.seeds[j + 1] = 0.2 + rand() * 5
      this.seeds[j + 2] = -2 - rand() * 13
      this.seeds[j + 3] = rand() * Math.PI * 2
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(this.points, 3))
    this.particlesMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(look.accent) }, uSize: { value: id === 'tropical' ? 30 : 22 }, uOpacity: { value: 0.75 } },
      vertexShader: `uniform float uSize; void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(uSize/max(1.0,-mv.z),1.0,7.0);}`,
      fragmentShader: `uniform vec3 uColor;uniform float uOpacity;void main(){float d=length(gl_PointCoord-0.5)*2.0;float a=pow(max(0.0,1.0-d),1.6);gl_FragColor=vec4(uColor,a*uOpacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
    })
    this.motes = new THREE.Points(geometry, this.particlesMat)
    this.motes.frustumCulled = false
    this.root.add(this.motes)
    if (id === 'garden') this.makeLanterns()
    if (id === 'fountain') this.makeFountain()
    if (id === 'tropical') this.makeLuminousShore()
    this.update(0)
  }

  setReducedMotion(reduced: boolean): void {
    this.reduced = reduced
    this.motes.visible = !reduced
    if (this.drops) this.drops.visible = !reduced
    this.update(0)
  }

  celebrate(): void {
    this.burst = 1800
  }

  private makeLanterns(): void {
    const paper = new THREE.MeshStandardMaterial({ color: 0xffd694, emissive: 0xff9b42, emissiveIntensity: 0.85, roughness: 0.8 })
    const rim = new THREE.MeshStandardMaterial({ color: 0x7c4831, roughness: 0.8 })
    this.lanterns = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.14, 0.42, 6, 1), paper, 7)
    this.caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.19, 0.19, 0.035, 6), rim, 14)
    this.lanterns.frustumCulled = this.caps.frustumCulled = false
    this.root.add(this.lanterns, this.caps)
  }

  private makeFountain(): void {
    const waterMat = new THREE.MeshBasicMaterial({ color: 0xa9f4fa, transparent: true, opacity: 0.52, depthWrite: false })
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.045, 6, 72), new THREE.MeshBasicMaterial({ color: 0xffce83, transparent: true, opacity: 0.65 }))
    ring.rotation.x = -Math.PI / 2
    ring.position.set(0, GAME.scene.waterY + 0.06, GAME.scene.island.y)
    this.root.add(ring)
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5
      const points: THREE.Vector3[] = []
      for (let j = 0; j <= 32; j++) {
        const k = j / 32
        const r = 3.6 - k * 0.9
        points.push(new THREE.Vector3(Math.cos(a) * r, GAME.scene.waterY + 0.08 + 2.5 * 4 * k * (1 - k), GAME.scene.island.y + Math.sin(a) * r))
      }
      const stream = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 40, 0.025, 4, false), waterMat)
      this.root.add(stream)
      this.jets.push(stream)
      this.streams.push(points)
    }
    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 6, 4), new THREE.MeshBasicMaterial({ color: 0xe4ffff }), 60)
    this.drops.frustumCulled = false
    this.root.add(this.drops)

    const cableMat = new THREE.LineBasicMaterial({ color: 0x6b544b })
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe5a0 })
    const bulbGeo = new THREE.SphereGeometry(0.075, 7, 5)
    for (const side of [-1, 1]) {
      const line: THREE.Vector3[] = []
      for (let i = 0; i <= 20; i++) {
        const x = side * (2 + i * 0.6)
        const y = 4.5 - Math.sin(i / 20 * Math.PI) * 0.8
        const z = -15.3
        line.push(new THREE.Vector3(x, y, z))
        if (i % 2 === 0) {
          const bulb = new THREE.Mesh(bulbGeo, bulbMat)
          bulb.position.set(x, y - 0.08, z)
          this.root.add(bulb)
        }
      }
      this.root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(line), cableMat))
    }
  }

  private makeLuminousShore(): void {
    const material = new THREE.MeshBasicMaterial({ color: 0x58e5d0, transparent: true, opacity: 0.42, depthWrite: false })
    const geometry = new THREE.TorusGeometry(0.34, 0.018, 5, 24)
    for (let i = 0; i < 12; i++) {
      const ring = new THREE.Mesh(geometry, material)
      const side = i % 2 === 0 ? -1 : 1
      ring.rotation.x = -Math.PI / 2
      ring.position.set(-12 + Math.floor(i / 2) * 3.7, GAME.scene.waterY + 0.045, GAME.scene.island.y + side * 4.5)
      this.root.add(ring)
    }
  }

  update(dtMs: number): void {
    if (!this.reduced) this.time += dtMs / 1000
    this.burst = Math.max(0, this.burst - dtMs)
    const t = this.time
    const boost = this.reduced ? 0 : this.burst / 1800
    this.particlesMat.uniforms.uOpacity.value = 0.72 + boost * 0.28
    for (let i = 0; i < this.points.length / 3; i++) {
      const j = i * 4
      const o = i * 3
      const phase = this.seeds[j + 3]
      this.points[o] = this.seeds[j] + Math.sin(t * 0.28 + phase) * 0.7
      this.points[o + 1] = this.seeds[j + 1] + Math.sin(t * 0.43 + phase * 2) * 0.35
      this.points[o + 2] = this.seeds[j + 2] + Math.cos(t * 0.25 + phase) * 0.45
    }
    ;(this.motes.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
    if (this.lanterns && this.caps) {
      for (let i = 0; i < 7; i++) {
        const x = -12 + i * 2.6
        const y = 2.4 + (i % 3) * 0.8 + (this.reduced ? 0 : Math.sin(t * 0.45 + i) * 0.22)
        const z = -9.5 - (i % 2) * 1.6
        this.position.set(x, y, z)
        this.matrix.compose(this.position, this.quaternion, this.scale)
        this.lanterns.setMatrixAt(i, this.matrix)
        for (let cap = 0; cap < 2; cap++) {
          this.position.y = y + (cap === 0 ? -0.22 : 0.22)
          this.matrix.compose(this.position, this.quaternion, this.scale)
          this.caps.setMatrixAt(i * 2 + cap, this.matrix)
        }
      }
      this.lanterns.instanceMatrix.needsUpdate = this.caps.instanceMatrix.needsUpdate = true
    }
    if (this.drops) {
      for (let i = 0; i < 60; i++) {
        const points = this.streams[Math.floor(i / 6)]
        const k = ((i % 6) / 6 + t * 0.38) % 1
        const offset = k * (points.length - 1)
        const index = Math.floor(offset)
        this.position.lerpVectors(points[index], points[Math.min(index + 1, points.length - 1)], offset - index)
        this.matrix.compose(this.position, this.quaternion, this.scale)
        this.drops.setMatrixAt(i, this.matrix)
      }
      this.drops.instanceMatrix.needsUpdate = true
      for (let i = 0; i < this.jets.length; i++) {
        this.jets[i].scale.y = this.reduced ? 1 : 0.95 + Math.sin(t * 0.8 + i * 0.5) * 0.05
      }
    }
  }
}
