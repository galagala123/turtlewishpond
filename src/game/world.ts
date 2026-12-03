import * as THREE from 'three'
import { GAME } from '../config/game'
import { EMOTES, type EmoteId, isEmoteId } from '../content/emotes'
import { sanitizeRemoteNickname } from '../moderation/filter'
import type { Connection } from '../net/connection'
import {
  sanitizeShellshineTier,
  sanitizeTossFlourish,
  type Action,
  type Facing,
  type PlayerState,
  type RoomInfo,
  type ServerMessage,
  type ServerStats,
  type TossEvent,
  type TossFlourish,
} from '../net/protocol'
import type { ShellshineTier } from '../progression/shellshine'
import { sfx } from '../audio/sfx'
import type { GameTextures } from './assets'
import { Effects, type CoinStyle } from './effects'
import type { Stage } from './stage'
import { groundY, isWalkable, nearestWalkable, type Point, route, steerToBridge } from './terrain'
import { canTossAt, rollLanding } from './toss'
import { Turtle } from './turtle'
import { bloomAt, bloomTargets, collectBloom } from './bloom'
import { PondBloom } from './pond-bloom'
import { isHit } from './toss'

const ACTIONS: Action[] = ['idle', 'walk', 'toss', 'wish', 'sit']

export interface WorldEvents {
  onStats(stats: ServerStats): void
  onPeersChanged(count: number): void
  onSelfToss(result: { hit: boolean; flourish?: TossFlourish }): void
  onRippleReleased(): void
  onBloom(count: number, complete: boolean, mask: number): void
  onAwakening(): void
  onRemoteTap(id: string, nickname: string, screen: { x: number; y: number }): void
  onStateChanged(): void
  /** 进入或切换到某个房间（服务端确认后） */
  onWelcome(roomId: string): void
  onRooms(rooms: RoomInfo[]): void
  onNotice(code: 'room_full' | 'room_missing'): void
}

interface Remote {
  turtle: Turtle
  targetX: number
  targetY: number
  nickname: string
  action: Action
  shellshineTier: ShellshineTier
}

export class World {
  private players = new THREE.Group()
  private effects: Effects
  private self: Turtle
  private remotes = new Map<string, Remote>()

  private keys = { left: false, right: false, up: false, down: false }
  /** 摇杆输入，-1..1（y 向下为正，即走向镜头） */
  private stick = { x: 0, y: 0 }
  /** 点击移动的路点（跨岸时会先经过桥头），moveTarget 是当前要去的那个 */
  private path: Point[] = []
  private get moveTarget(): Point | null {
    return this.path[0] ?? null
  }
  private set moveTarget(p: Point | null) {
    this.path = p ? [p] : []
  }
  private marker: THREE.Mesh
  private markerT = 0
  private lastTossAt = -Infinity
  private lastEmoteAt = -Infinity
  private lastSent = 0
  private dirty = true
  /** 镜头绕玩家的水平角：0 在前岸一侧朝池塘看，π 在对岸一侧回头看 */
  private camYaw = 0
  /** 方向输入开始时锁定的镜头角，按住期间不变，避免镜头转向时方向跟着反过来 */
  private inputYaw: number | null = null
  private camPos = new THREE.Vector3()
  private camLook = new THREE.Vector3()
  private raycaster = new THREE.Raycaster()
  private selfShellshineTier: ShellshineTier
  private rippleCharged: boolean
  private reducedMotion: boolean
  private bloom = new PondBloom()
  private bloomMask = 0
  private bloomResetAt = 0

  constructor(
    private stage: Stage,
    private tex: GameTextures,
    private conn: Connection,
    selfId: string,
    nickname: string,
    initialShellshine: { tier: ShellshineTier; rippleCharged: boolean; reducedMotion: boolean },
    private blocked: Set<string>,
    private events: WorldEvents,
  ) {
    this.selfShellshineTier = initialShellshine.tier
    this.rippleCharged = initialShellshine.rippleCharged
    this.reducedMotion = initialShellshine.reducedMotion
    stage.env.setReducedMotion(this.reducedMotion)
    this.effects = new Effects(tex)
    stage.scene.add(this.players, this.effects.root, this.bloom.root)

    // 出生在广场前半部的随机位置
    const W = GAME.walkway
    const startX = (Math.random() - 0.5) * (W.maxX - W.minX) * 0.6
    const startY = W.plazaMinY + 2.5 + Math.random() * 3
    this.self = new Turtle(tex, selfId, nickname, startX, startY, true)
    this.self.setShellshine(this.selfShellshineTier, this.reducedMotion)
    this.players.add(this.self.view)

    // 点击移动的目的地标记：贴地金色光圈
    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.36, 40),
      new THREE.MeshBasicMaterial({ color: 0xffd77a, transparent: true, depthWrite: false }),
    )
    this.marker.rotation.x = -Math.PI / 2
    this.marker.visible = false
    stage.scene.add(this.marker)

    this.bindPointer()

    conn.onMessage((m) => this.onMessage(m))
    conn.onPeerHello = () => (this.dirty = true)
    conn.send({ t: 'hello', state: this.selfState() })
    // 心跳走定时器而不是渲染循环：切到后台标签页时渲染会暂停，但仍要让别人知道我在
    window.setInterval(() => this.sendState(), GAME.net.heartbeatMs)

    stage.takeCamera()
    this.updateCamera(1, true)
    stage.onTick((dt) => this.tick(dt))
  }

  // ---------- 输入 ----------

  setKey(dir: 'left' | 'right' | 'up' | 'down', down: boolean): void {
    this.keys[dir] = down
    if (down) this.moveTarget = null
  }

  setStick(x: number, y: number): void {
    this.stick = { x, y }
    if (x || y) this.moveTarget = null
  }

  /** 走到 (x, y)：点在水面等处时取最近的可走点；跨岸时自动绕桥 */
  walkTo(x: number, y: number): void {
    const to = nearestWalkable(x, y)
    this.path = route({ x: this.self.x, y: this.self.y }, to)
    this.markerT = 0
  }

  /** 走到所在这一岸的栏杆边 */
  goToRail(): void {
    const W = GAME.walkway
    const far = this.self.y < -GAME.scene.pondDepth / 2
    this.walkTo(this.self.x, far ? W.farMaxY - 0.4 : W.plazaMinY + 0.4)
  }

  /** 点画面：先看有没有点到其他玩家，否则把点击位置投到地面上走过去 */
  private bindPointer(): void {
    const canvas = this.stage.canvas
    let down: { x: number; y: number; t: number } | null = null
    canvas.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY, t: performance.now() }))
    canvas.addEventListener('pointerup', (e) => {
      if (!down) return
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y)
      const quick = performance.now() - down.t < 600
      down = null
      if (moved > 10 || !quick) return
      const r = canvas.getBoundingClientRect()
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      this.raycaster.setFromCamera(ndc, this.stage.camera)

      const target = this.raycaster.intersectObjects(this.bloom.pickMeshes.filter((m) => m.parent?.visible), false)[0]
      if (target) {
        const index = target.object.userData.bloomIndex as number
        this.aimBloom(index)
        return
      }

      const sprites = [...this.remotes.values()].filter((p) => p.turtle.view.visible).map((p) => p.turtle.body)
      const hit = this.raycaster.intersectObjects(sprites, false)[0]
      if (hit) {
        const id = hit.object.userData.playerId as string
        const p = this.remotes.get(id)
        if (p) this.events.onRemoteTap(id, p.nickname, { x: e.clientX, y: e.clientY })
        return
      }
      // 先看是否点在桥面上（桥面是拱起来的，不能按地面高度算）
      const deck = this.raycaster.intersectObject(this.stage.env.bridgeDeck, false)[0]
      if (deck) {
        this.walkTo(deck.point.x, deck.point.z)
        return
      }
      // 投到 y=0 平面；点在天空等处时，取视线方向在地面上的远点
      const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
      const pt = new THREE.Vector3()
      if (this.raycaster.ray.intersectPlane(ground, pt)) this.walkTo(pt.x, pt.z)
      else {
        const dir = this.raycaster.ray.direction
        this.walkTo(this.self.x + dir.x * 20, this.self.y + dir.z * 20)
      }
    })
  }

  /** 是否站在栏杆边的投币区 */
  get inTossZone(): boolean {
    return canTossAt(this.self.x, this.self.y)
  }

  get canToss(): boolean {
    return !this.self.busy && this.inTossZone && performance.now() - this.lastTossAt > GAME.toss.cooldownMs
  }

  get canRipple(): boolean {
    return this.selfShellshineTier >= 3 && this.rippleCharged && this.canToss
  }

  get isSitting(): boolean {
    return this.self.action === 'sit'
  }

  get busy(): boolean {
    return this.self.busy
  }

  get nickname(): string {
    return this.self.nickname
  }

  toss(): boolean {
    return this.startToss()
  }

  aimBloom(index: number): boolean {
    if (!Number.isInteger(index) || index < 0 || index > 2) return false
    if (!this.inTossZone) { this.goToRail(); return false }
    const side = this.self.y < -GAME.scene.pondDepth / 2 ? 'back' : 'front'
    return this.startToss(undefined, bloomTargets(side)[index])
  }

  rippleBurst(): boolean {
    if (!this.canRipple) return false
    return this.startToss('ripple_burst')
  }

  private startToss(flourish?: TossFlourish, aimed?: { x: number; y: number }): boolean {
    if (!this.canToss || flourish && !this.rippleCharged) return false
    this.lastTossAt = performance.now()
    this.stopMoving()
    // 面朝赑屃
    this.self.facing = this.self.x <= GAME.scene.island.x ? 1 : -1
    const landing = aimed ? { ...aimed, hit: isHit(aimed.x, aimed.y) } : rollLanding(this.self.x, this.self.y)
    const toss: TossEvent = {
      playerId: this.self.id,
      fromX: round2(this.self.x),
      fromY: round2(this.self.y),
      toX: round2(landing.x),
      toY: round2(landing.y),
      hit: landing.hit,
      ...(flourish ? { flourish } : {}),
    }
    this.self.playOnce(
      'toss',
      (f) => {
        if (f === GAME.toss.releaseFrame) {
          if (flourish) {
            this.rippleCharged = false
            this.events.onRippleReleased()
          }
          this.launch(this.self, toss, true, this.selfShellshineTier)
          this.conn.send({ t: 'toss', toss })
        }
      },
      () => this.markDirty(),
    )
    this.markDirty()
    return true
  }

  setSelfShellshine(tier: ShellshineTier, rippleCharged: boolean, celebrate = false): void {
    const changed = tier !== this.selfShellshineTier
    this.selfShellshineTier = tier
    this.rippleCharged = rippleCharged
    this.self.setShellshine(tier, this.reducedMotion, celebrate)
    if (changed) this.markDirty()
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced
    this.stage.env.setReducedMotion(reduced)
    this.effects.setReducedMotion(reduced)
    this.self.setShellshine(this.selfShellshineTier, reduced)
    for (const r of this.remotes.values()) r.turtle.setShellshine(r.shellshineTier, reduced)
  }

  wish(onDone: () => void): void {
    if (this.self.busy) return
    this.stopMoving()
    this.self.playOnce('wish', undefined, () => {
      this.markDirty()
      onDone()
    })
    this.markDirty()
  }

  toggleSit(): void {
    if (this.self.busy) return
    this.stopMoving()
    this.self.setAction(this.self.action === 'sit' ? 'idle' : 'sit')
    this.markDirty()
  }

  emote(id: EmoteId): boolean {
    if (performance.now() - this.lastEmoteAt < GAME.emote.cooldownMs) return false
    this.lastEmoteAt = performance.now()
    this.self.showEmote(EMOTES.find((e) => e.id === id)!.glyph)
    this.conn.send({ t: 'emote', playerId: this.self.id, emote: id })
    return true
  }

  setNickname(name: string): void {
    this.self.setNickname(name)
    this.markDirty()
  }

  block(id: string): void {
    this.blocked.add(id)
    const r = this.remotes.get(id)
    if (r) r.turtle.visible = false
    this.events.onPeersChanged(this.remotes.size)
  }

  // ---------- 网络 ----------

  switchRoom(roomId: string): void {
    this.conn.send({ t: 'switch', roomId })
  }

  private selfState(): PlayerState {
    return {
      id: this.self.id,
      nickname: this.self.nickname,
      x: round2(this.self.x),
      y: round2(this.self.y),
      facing: this.self.facing,
      action: this.self.action,
      shellshineTier: this.selfShellshineTier,
    }
  }

  private sendState(): void {
    this.conn.send({ t: 'state', state: this.selfState() })
    this.lastSent = performance.now()
    this.dirty = false
  }

  private markDirty(): void {
    this.dirty = true
    this.events.onStateChanged()
  }

  private onMessage(m: ServerMessage): void {
    switch (m.t) {
      case 'welcome':
        // 切换房间时，原房间的玩家全部移除
        for (const r of this.remotes.values()) r.turtle.destroy()
        this.remotes.clear()
        for (const p of m.players) this.upsertRemote(p)
        this.events.onPeersChanged(this.remotes.size)
        this.events.onWelcome(m.roomId)
        this.dirty = true
        break
      case 'rooms':
        if (Array.isArray(m.rooms)) this.events.onRooms(m.rooms)
        break
      case 'notice':
        this.events.onNotice(m.code)
        break
      case 'join':
      case 'state':
        this.upsertRemote(m.state)
        break
      case 'leave': {
        const r = this.remotes.get(m.playerId)
        if (r) {
          r.turtle.destroy()
          this.remotes.delete(m.playerId)
          this.events.onPeersChanged(this.remotes.size)
        }
        break
      }
      case 'toss': {
        const r = this.remotes.get(m.toss.playerId)
        if (!r || this.blocked.has(m.toss.playerId)) break
        const toss = this.sanitizeToss(m.toss)
        if (!toss) break
        r.turtle.x = r.targetX = toss.fromX
        r.turtle.y = r.targetY = toss.fromY
        r.turtle.facing = toss.fromX <= GAME.scene.island.x ? 1 : -1
        r.turtle.playOnce(
          'toss',
          (f) => f === GAME.toss.releaseFrame && this.launch(r.turtle, toss, false, r.shellshineTier),
        )
        break
      }
      case 'emote': {
        const r = this.remotes.get(m.playerId)
        if (r && !this.blocked.has(m.playerId) && isEmoteId(m.emote)) {
          r.turtle.showEmote(EMOTES.find((e) => e.id === m.emote)!.glyph)
        }
        break
      }
      case 'stats':
        // 只有服务端下发的统计才显示，客户端不自行编造
        if (Number.isFinite(m.stats.online) && Number.isFinite(m.stats.todayCoins)) this.events.onStats(m.stats)
        break
    }
  }

  private sanitizeToss(t: TossEvent): TossEvent | null {
    const W = GAME.toss.water
    if (![t.fromX, t.fromY, t.toX, t.toY].every(Number.isFinite)) return null
    // 只接受从投币区出手的硬币
    if (!canTossAt(t.fromX, t.fromY)) return null
    return {
      playerId: t.playerId,
      fromX: t.fromX,
      fromY: t.fromY,
      toX: clamp(t.toX, W.minX, W.maxX),
      toY: clamp(t.toY, W.minY, W.maxY),
      hit: t.hit === true,
      ...(sanitizeTossFlourish(t.flourish) ? { flourish: sanitizeTossFlourish(t.flourish) } : {}),
    }
  }

  private upsertRemote(raw: PlayerState): void {
    if (!raw || typeof raw.id !== 'string' || raw.id === this.self.id) return
    const { x, y } = nearestWalkable(Number.isFinite(raw.x) ? raw.x : 0, Number.isFinite(raw.y) ? raw.y : GAME.walkway.plazaMinY)
    const facing: Facing = raw.facing === -1 ? -1 : 1
    const action: Action = ACTIONS.includes(raw.action) ? raw.action : 'idle'
    const shellshineTier = sanitizeShellshineTier(raw.shellshineTier)
    const nickname = sanitizeRemoteNickname(raw.nickname, raw.id)

    let r = this.remotes.get(raw.id)
    if (!r) {
      const turtle = new Turtle(this.tex, raw.id, nickname, x, y, false)
      turtle.visible = !this.blocked.has(raw.id)
      this.players.add(turtle.view)
      turtle.setShellshine(shellshineTier, this.reducedMotion)
      r = { turtle, targetX: x, targetY: y, nickname, action: 'idle', shellshineTier }
      this.remotes.set(raw.id, r)
      this.events.onPeersChanged(this.remotes.size)
    }
    if (r.nickname !== nickname) {
      r.nickname = nickname
      r.turtle.setNickname(nickname)
    }
    if (r.shellshineTier !== shellshineTier) {
      r.shellshineTier = shellshineTier
      r.turtle.setShellshine(shellshineTier, this.reducedMotion)
    }
    r.targetX = x
    r.targetY = y
    if (!r.turtle.busy) r.turtle.facing = facing
    // 只在动作切换时触发；投币动画由 toss 事件驱动，走路由位移驱动
    if (action !== r.action) {
      r.action = action
      if (action === 'wish') r.turtle.playOnce('wish')
      else if ((action === 'sit' || action === 'idle') && !r.turtle.busy) r.turtle.setAction(action)
    }
  }

  // ---------- 投币 ----------

  private launch(t: Turtle, toss: TossEvent, isSelf: boolean, tier: ShellshineTier): void {
    if (isSelf) sfx.coin()
    const to = new THREE.Vector3(toss.toX, GAME.scene.waterY, toss.toY)
    const near = isSelf || this.isNear(toss.toX, toss.toY)
    const style: CoinStyle = {
      tier: near ? tier : 0,
      flourish: near ? sanitizeTossFlourish(toss.flourish) : undefined,
      reducedMotion: this.reducedMotion,
    }
    this.effects.throwCoin(t.handPosition(), to, style, () => {
      if (!isSelf && this.blocked.has(toss.playerId)) return
      this.effects.land(toss.toX, toss.toY, toss.hit, style)
      if (isSelf || this.isNear(toss.toX, toss.toY)) sfx.splash()
      if (toss.hit) {
        this.stage.env.glow()
        sfx.chime()
      }
      if (toss.hit || style.flourish) t.react()
      if (style.flourish) {
        this.effects.awakenPond(this.reducedMotion)
        this.stage.env.glow()
        if (isSelf) this.events.onAwakening()
      }
      const target = bloomAt(toss.toX, toss.toY)
      if (isSelf && target >= 0 && !this.bloomResetAt) {
        const collected = collectBloom(this.bloomMask, target)
        this.bloomMask = collected.mask
        this.bloom.setMask(this.bloomMask)
        t.react()
        this.events.onBloom(collected.count, collected.complete, this.bloomMask)
        if (collected.complete) {
          this.bloomResetAt = performance.now() + GAME.bloom.finaleDurationMs
          this.effects.awakenPond(this.reducedMotion)
          this.stage.env.glow()
          this.events.onAwakening()
        }
      }
      if (isSelf) this.events.onSelfToss({ hit: toss.hit, flourish: style.flourish })
    })
  }

  private isNear(x: number, y: number): boolean {
    return Math.hypot(x - this.self.x, y - this.self.y) < 22
  }

  // ---------- 循环 ----------

  private stopMoving(): void {
    this.moveTarget = null
    this.keys.left = this.keys.right = this.keys.up = this.keys.down = false
    this.stick = { x: 0, y: 0 }
  }

  private tick(dtMs: number): void {
    const dt = dtMs / 1000
    const me = this.self
    const W = GAME.walkway
    if (this.bloomResetAt && performance.now() >= this.bloomResetAt) {
      this.bloomResetAt = 0
      this.bloomMask = 0
      this.bloom.setMask(0)
      this.events.onBloom(0, false, 0)
    }
    this.bloom.update(dtMs, me.y < -GAME.scene.pondDepth / 2 ? 'back' : 'front', this.reducedMotion)

    // 方向：键盘 > 摇杆 > 点击目标。键盘和摇杆是屏幕方向，要按镜头朝向换算成地面方向
    let ix = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0)
    let iy = (this.keys.down ? 1 : 0) - (this.keys.up ? 1 : 0)
    if (!ix && !iy) {
      ix = this.stick.x
      iy = this.stick.y
    }
    if (ix || iy) this.inputYaw ??= this.camYaw
    else this.inputYaw = null
    const yaw = this.inputYaw ?? this.camYaw
    const rx = Math.cos(yaw)
    const rz = -Math.sin(yaw)
    // 屏幕右 = (rx, rz)，屏幕上（远离镜头）= (-sin, -cos) = (rz, -rx)
    let vx = rx * ix - rz * iy
    let vy = rz * ix + rx * iy
    if (!vx && !vy && this.moveTarget) {
      const dx = this.moveTarget.x - me.x
      const dy = this.moveTarget.y - me.y
      const d = Math.hypot(dx, dy)
      // 到了当前路点就去下一个；不能清空整条路线，否则会停在桥头
      if (d < 0.05) this.path.shift()
      else {
        vx = dx / d
        vy = dy / d
      }
    }
    const len = Math.hypot(vx, vy)
    if (len > 1) {
      vx /= len
      vy /= len
    }

    if ((vx || vy) && !me.busy) {
      const step = W.speed * dt
      let nx = me.x + vx * step
      let ny = me.y + vy * step
      // 点击移动时不要越过路点，到了就去下一个
      const target = this.moveTarget
      if (target && Math.hypot(target.x - me.x, target.y - me.y) <= step) {
        nx = target.x
        ny = target.y
        this.path.shift()
      }
      // 走不过去时沿边滑动（例如顺着栏杆走）
      if (isWalkable(nx, ny)) {
        me.x = nx
        me.y = ny
      } else if (isWalkable(me.x, ny)) me.y = ny
      else {
        // 被栏杆挡住：桥口附近自动对准桥口，否则沿栏杆横向滑动
        const steer = steerToBridge(me.x, me.y, vy, step)
        if (steer) me.x = steer.x
        else if (isWalkable(nx, me.y)) me.x = nx
      }
      // 朝向看屏幕上的左右，而不是世界 x（镜头掉头后两者相反）
      const sx = vx * rx + vy * rz
      const facing: Facing = Math.abs(sx) > 0.15 ? (sx > 0 ? 1 : -1) : me.facing
      if (me.facing !== facing || me.action !== 'walk') {
        me.facing = facing
        me.setAction('walk')
      }
      this.markDirty()
    } else if (me.action === 'walk') {
      me.setAction('idle')
      this.markDirty()
    }
    me.update(dtMs)

    for (const r of this.remotes.values()) {
      const t = r.turtle
      const dx = r.targetX - t.x
      const dy = r.targetY - t.y
      const d = Math.hypot(dx, dy)
      if (d > 0.02 && !t.busy) {
        // 平滑追赶，落后太多直接瞬移
        const k = d > 6 ? 1 : Math.min(1, (W.speed * 1.15 * dt) / d)
        t.x += dx * k
        t.y += dy * k
        if (t.action !== 'walk') t.setAction('walk')
      } else if (t.action === 'walk') {
        t.setAction('idle')
      }
      t.update(dtMs)
    }

    this.effects.update(dtMs)
    this.updateMarker(dtMs)

    if (this.dirty && performance.now() - this.lastSent > GAME.net.sendIntervalMs) this.sendState()

    this.updateCamera(dt)
  }

  private updateMarker(dtMs: number): void {
    const t = this.moveTarget
    this.marker.visible = !!t
    if (!t) return
    this.markerT += dtMs
    const k = (this.markerT % 900) / 900
    // 光圈标在最终目的地
    const end = this.path[this.path.length - 1]
    this.marker.position.set(end.x, groundY(end.x, end.y) + 0.03, end.y)
    this.marker.scale.setScalar(1 + k * 0.5)
    ;(this.marker.material as THREE.MeshBasicMaterial).opacity = 0.95 - k * 0.6
  }

  /**
   * 镜头在玩家后上方跟随。离栏杆越近越往前看，让赑屃和落水点留在画面里；
   * 竖屏时拉远一些，保证左右能看到足够的场景。
   */
  private updateCamera(dt: number, snap = false): void {
    const C = GAME.camera
    const me = this.self
    const W = GAME.walkway
    type Preset = { height: number; back: number; lookAhead: number; lookHeight: number }
    const mix = (a: Preset, b: Preset, t: number): Preset => ({
      height: a.height + (b.height - a.height) * t,
      back: a.back + (b.back - a.back) * t,
      lookAhead: a.lookAhead + (b.lookAhead - a.lookAhead) * t,
      lookHeight: a.lookHeight + (b.lookHeight - a.lookHeight) * t,
    })
    const smooth = (k: number) => k * k * (3 - 2 * k)
    // 前岸：栏杆边用 rail 机位，离栏杆越远越接近 far。
    // 桥的后半段开始，镜头绕到对岸一侧（turn 从 0 到 1），到对岸后回头看池塘。
    const turn = me.y >= W.plazaMinY ? 0 : me.y <= W.farMaxY ? 1 : smooth(clamp((-me.y / GAME.scene.pondDepth - 0.55) / 0.35, 0, 1))
    const front = mix(C.rail, C.far, clamp((me.y - W.plazaMinY) / 5, 0, 1))
    const preset = mix(front, C.farBank, turn)

    const targetYaw = turn * Math.PI
    this.camYaw = snap ? targetYaw : this.camYaw + (targetYaw - this.camYaw) * (1 - Math.exp(-C.turnLerp * dt))
    const sin = Math.sin(this.camYaw)
    const cos = Math.cos(this.camYaw)

    const portrait = this.stage.aspect < 1 ? C.portraitScale : 1
    const height = preset.height * portrait
    const back = preset.back * portrait
    // 前岸时镜头 x 只跟随 75%，让画面略偏向场景中央；对岸同理
    const gy = groundY(me.x, me.y)
    const pos = new THREE.Vector3(me.x * 0.75 + sin * back, height + gy, me.y + cos * back)
    const look = new THREE.Vector3(me.x * 0.85 - sin * preset.lookAhead, preset.lookHeight + gy * 0.5, me.y - cos * preset.lookAhead)
    if (snap) {
      this.camPos.copy(pos)
      this.camLook.copy(look)
    } else {
      const k = 1 - Math.exp(-C.followLerp * dt)
      this.camPos.lerp(pos, k)
      this.camLook.lerp(look, k)
    }
    this.stage.camera.position.copy(this.camPos)
    this.stage.camera.lookAt(this.camLook)
  }

}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v))
}

function round2(v: number): number {
  return Math.round(v * 100) / 100
}
