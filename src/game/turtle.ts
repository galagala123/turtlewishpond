import * as THREE from 'three'
import { GAME } from '../config/game'
import type { Action, Facing } from '../net/protocol'
import type { ShellshineTier } from '../progression/shellshine'
import type { AnimName, GameTextures } from './assets'
import { releaseBillboard, yBillboard } from './billboard'
import { Label } from './label'
import { AwakeningForm, ShellshineAura } from './shellshine-visuals'
import { groundY } from './terrain'

interface Seq {
  frames: number[]
  /** 每帧毫秒数 */
  ms: number[]
  loop: boolean
}

function even(n: number, fps: number): Seq {
  return { frames: [...Array(n).keys()], ms: Array(n).fill(1000 / fps), loop: true }
}

const SEQS: Record<AnimName, Seq> = {
  idle: { frames: [0, 1, 0, 3, 4, 2, 0, 5], ms: [700, 400, 500, 300, 600, 220, 600, 220], loop: true },
  walk: even(8, GAME.turtle.fps.walk),
  toss: { frames: [0, 1, 2, 3, 4, 5, 6], ms: [110, 110, 120, 90, 110, 130, 220], loop: false },
  wish: { frames: [0, 1, 2, 3, 4], ms: [150, 200, 450, 1200, 350], loop: false },
  sit: { frames: [0, 1, 0, 4, 2, 3], ms: [1100, 500, 900, 600, 350, 450], loop: true },
}

interface Emote {
  label: Label
  life: number
}

/**
 * 小金龟：用现有序列帧做成始终朝向镜头的立牌（billboard），放在 3D 场景里。
 * 正式骨骼动画模型到位后，替换 body 即可，动作状态机不用改。
 */
export class Turtle {
  readonly view = new THREE.Group()
  /** 用于点击拾取 */
  readonly body: THREE.Mesh
  private bodyMat: THREE.MeshBasicMaterial
  private shadow: THREE.Mesh
  private plate: Label
  private aura = new ShellshineAura()
  private form = new AwakeningForm()
  private tier: ShellshineTier = 0
  private reducedMotion = false
  private delightLeft = 0
  private formTime = 0
  private emotes: Emote[] = []

  action: Action = 'idle'
  facing: Facing = 1
  x: number
  y: number

  private anim: AnimName = 'idle'
  private frameIdx = 0
  private frameTime = 0
  private onFrame: ((frame: number) => void) | null = null
  private onDone: (() => void) | null = null
  private nick: string

  constructor(
    private tex: GameTextures,
    readonly id: string,
    nickname: string,
    x: number,
    y: number,
    readonly isSelf: boolean,
  ) {
    this.x = x
    this.y = y
    this.nick = nickname
    const H = GAME.turtle.height

    this.body = yBillboard(tex.turtle.idle[0], tex.turtleAspect, H, {
      anchorX: tex.turtleAnchor.x,
      anchorY: tex.turtleAnchor.y,
      castShadow: true,
    })
    this.bodyMat = this.body.material as THREE.MeshBasicMaterial
    this.body.userData.playerId = id
    this.body.add(this.form.root)

    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: tex.shadow, transparent: true, depthWrite: false }),
    )
    this.shadow.rotation.x = -Math.PI / 2
    this.shadow.scale.set(0.85, 0.5, 1)
    this.shadow.position.y = 0.015

    this.plate = new Label(nickname, isSelf ? { color: '#5a3200', bg: 'rgba(255,215,122,0.95)' } : {})
    this.plate.sprite.position.y = H * 0.9

    this.view.add(this.aura.mesh, this.shadow, this.body, this.plate.sprite)
    this.view.position.set(x, groundY(x, y), y)
  }

  get nickname(): string {
    return this.nick
  }

  setNickname(name: string): void {
    this.nick = name
    this.plate.set(name)
  }

  set visible(v: boolean) {
    this.view.visible = v
  }

  /** 播放一次性动作（投币、许愿），结束后回到待机 */
  playOnce(anim: 'toss' | 'wish', onFrame?: (f: number) => void, onDone?: () => void): void {
    this.action = anim
    this.setAnim(anim, true)
    this.onFrame = onFrame ?? null
    this.onDone = onDone ?? null
  }

  setAction(action: Action): void {
    if (action === this.action && action !== 'toss' && action !== 'wish') return
    if (action === 'toss' || action === 'wish') {
      if (this.anim !== action) this.playOnce(action)
      return
    }
    this.action = action
    this.setAnim(action)
  }

  get busy(): boolean {
    return this.action === 'toss' || this.action === 'wish'
  }

  /** 出手点（世界坐标）：大约在爪子的位置 */
  handPosition(): THREE.Vector3 {
    return new THREE.Vector3(this.x + this.facing * 0.18, groundY(this.x, this.y) + GAME.turtle.height * 0.62 * this.formScale, this.y)
  }

  showEmote(glyph: string): void {
    const label = new Label(glyph, { fontSize: 64, bg: null, font: 'sans-serif', worldPerPx: 0.006 })
    label.sprite.position.y = GAME.turtle.height * 1.1
    this.view.add(label.sprite)
    this.emotes.push({ label, life: 0 })
  }

  setShellshine(tier: ShellshineTier, reducedMotion: boolean, celebrate = false): void {
    this.tier = tier
    this.reducedMotion = reducedMotion
    this.aura.set(tier, reducedMotion, celebrate)
    this.form.set(tier, reducedMotion)
    this.bodyMat.color.setHex(tier >= 2 ? 0xc1fff1 : 0xffffff)
    this.plate.sprite.position.y = tier > 0 ? GAME.turtle.height * 1.32 * this.formScale : GAME.turtle.height * 0.9
    if (celebrate) this.react()
  }

  react(): void {
    this.delightLeft = 1250
    this.aura.set(this.tier, this.reducedMotion, true)
  }

  private get formScale(): number {
    return this.tier >= 3 ? 1.24 : this.tier >= 1 ? 1.1 : 1
  }

  update(dtMs: number): void {
    this.view.position.set(this.x, groundY(this.x, this.y), this.y)
    const H = GAME.turtle.height
    // 立牌朝向镜头，scale.x 负值即水平翻转，向左走时朝左
    this.formTime += dtMs
    this.delightLeft = Math.max(0, this.delightLeft - dtMs)
    const excited = this.delightLeft > 0
    const hop = !this.reducedMotion && excited ? Math.abs(Math.sin((1250 - this.delightLeft) * 0.008)) * 0.3 : 0
    const hover = !this.reducedMotion && this.tier >= 2 && this.action === 'idle'
      ? (1 + Math.sin(this.formTime * 0.003)) * 0.035 : 0
    this.body.position.y = hop + hover
    this.body.scale.set(this.facing * this.formScale, this.formScale, this.formScale)
    this.shadow.scale.set(0.85 + hop * 0.6, 0.5 + hop * 0.25, 1)
    this.form.update(dtMs, excited || this.action === 'toss')

    const seq = SEQS[this.anim]
    this.frameTime += dtMs
    while (this.frameTime >= seq.ms[this.frameIdx]) {
      this.frameTime -= seq.ms[this.frameIdx]
      if (this.frameIdx + 1 < seq.frames.length) {
        this.frameIdx++
        this.onFrame?.(this.frameIdx)
      } else if (seq.loop) {
        this.frameIdx = 0
      } else {
        const done = this.onDone
        this.onFrame = this.onDone = null
        this.action = 'idle'
        this.setAnim('idle')
        done?.()
        break
      }
    }
    this.bodyMat.map = this.tex.turtle[this.anim][SEQS[this.anim].frames[this.frameIdx]]
    this.aura.update(dtMs)

    for (let i = this.emotes.length - 1; i >= 0; i--) {
      const e = this.emotes[i]
      e.life += dtMs
      const k = e.life / GAME.emote.durationMs
      e.label.sprite.position.y = H * 1.1 + k * 0.5
      const mat = e.label.sprite.material as THREE.SpriteMaterial
      mat.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3
      if (k >= 1) {
        this.view.remove(e.label.sprite)
        e.label.dispose()
        this.emotes.splice(i, 1)
      }
    }
  }

  private setAnim(anim: AnimName, restart = false): void {
    if (this.anim === anim && !restart) return
    this.anim = anim
    this.frameIdx = 0
    this.frameTime = 0
  }

  destroy(): void {
    this.view.removeFromParent()
    releaseBillboard(this.body)
    this.plate.dispose()
    this.aura.destroy()
    this.form.destroy()
    this.bodyMat.dispose()
    for (const e of this.emotes) e.label.dispose()
  }
}
