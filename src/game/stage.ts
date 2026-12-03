import * as THREE from 'three'
import { GAME } from '../config/game'
import type { Theme } from '../themes'
import type { GameTextures } from './assets'
import { faceCamera } from './billboard'
import { buildEnvironment, type Environment } from './environment'
import { ATMOSPHERES } from '../themes/atmosphere'

/** 渲染器、场景、镜头和主循环。游戏逻辑（World）之后再挂上来 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly env: Environment
  private tickers: ((dtMs: number) => void)[] = []
  private idle = true
  private idleT = 0
  private last = performance.now()

  constructor(
    private container: HTMLElement,
    tex: GameTextures,
    readonly theme: Theme,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = ATMOSPHERES[theme.id].exposure
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    container.append(this.renderer.domElement)

    this.camera = new THREE.PerspectiveCamera(GAME.camera.fov, 1, 0.1, 300)
    this.env = buildEnvironment(this.scene, tex, theme)
    this.resize()
    addEventListener('resize', () => this.resize())
    this.renderer.setAnimationLoop(() => this.frame())
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement
  }

  get aspect(): number {
    return this.camera.aspect
  }

  /** 游戏开始后由 World 接管镜头 */
  takeCamera(): void {
    this.idle = false
  }

  onTick(fn: (dtMs: number) => void): void {
    this.tickers.push(fn)
  }

  private resize(): void {
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  private frame(): void {
    const now = performance.now()
    const dtMs = Math.min(now - this.last, 100)
    this.last = now
    this.env.update(dtMs)
    if (this.idle) {
      // 未进入游戏时，镜头缓慢横移欣赏场景
      this.idleT += dtMs / 1000
      const x = Math.sin(this.idleT * 0.15) * 6
      this.camera.position.set(x, 4.5, 12)
      this.camera.lookAt(x * 0.3, 2, -8)
    }
    for (const fn of this.tickers) fn(dtMs)
    faceCamera(this.camera)
    this.renderer.render(this.scene, this.camera)
  }
}
