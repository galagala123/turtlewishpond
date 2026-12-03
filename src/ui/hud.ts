import { EMOTES, type EmoteId } from '../content/emotes'
import { GAME } from '../config/game'
import type { ServerStats } from '../net/protocol'
import { progressToNext, SHELLSHINE_RANKS, type ShellshineProgress } from '../progression/shellshine'
import { h, icon, ICONS, ui } from './dom'
import heroUrl from '../../assets/reference/turtle_hero.png'

export interface HudActions {
  /** 摇杆方向，-1..1；松开时为 0,0 */
  stick(x: number, y: number): void
  toss(): void
  ripple(): void
  aimBloom(index: number): void
  /** 不在栏杆边时点投币：自动走到栏杆边 */
  goToRail(): void
  wish(): void
  sit(): void
  emote(id: EmoteId): void
  toggleMute(): boolean
  toggleReduceEffects(): boolean
  editNickname(): void
  privacy(): void
  about(): void
  /** 点左上角房间名 */
  rooms(): void
  /** 页脚"Feed the turtle" */
  support(): void
}

export class Hud {
  private online = h('b', {}, '--')
  private today = h('b', {}, '--')
  private mine = h('b', {}, '0')
  private peers = h('span', { class: 'badge' })
  private roomLabel = h('span', {})
  /** 左上角房间按钮，房间列表挂在它下面 */
  readonly roomBtn: HTMLButtonElement
  private tossBtn: HTMLButtonElement
  private rippleBtn: HTMLButtonElement
  private wishBtn: HTMLButtonElement
  private sitBtn: HTMLButtonElement
  private muteBtn: HTMLButtonElement
  private emotePop: HTMLElement | null = null
  private emoteWrap: HTMLElement
  /** 右上角"⋯"菜单：改昵称、隐私政策、关于（原来在页脚） */
  private menuWrap: HTMLElement
  private menuPop: HTMLElement | null = null
  private reduceBtn: HTMLButtonElement
  private shellshineWrap: HTMLElement
  private shellshineBtn: HTMLButtonElement
  private shellshineText = h('span', { class: 'shellshine-text' }, 'Shellshine 0')
  private shellshineFill = h('i')
  private shellshinePop: HTMLElement | null = null
  private shellshine: ShellshineProgress = { schema: 1, lifetimeShine: 0, rippleCharge: 0 }
  private tossLabel = h('span', { class: 'action-name' }, 'Toss coin')
  private rippleLabel = h('span', { class: 'action-name' }, 'Ripple Burst')
  private sitLabel = h('span', { class: 'action-name' }, 'Sit')
  private chargePips = h('span', { class: 'charge-pips', 'aria-hidden': 'true' },
    ...Array.from({ length: GAME.shellshine.skillChargeTosses }, () => h('i')),
  )
  private aimButtons: HTMLButtonElement[] = []
  private awakeningName = h('strong', {}, 'A little shell. A big journey.')
  private awakeningNext = h('span', { class: 'awakening-next' }, '5 tosses to grow your crystal crest')
  private bloomText = h('span', { class: 'bloom-task' }, 'Bloom the pond · 0/3')
  private preview = h('div', { class: 'form-preview winged', 'aria-hidden': 'true' },
    h('i', { class: 'preview-wing left' }), h('i', { class: 'preview-wing right' }),
    h('img', { src: heroUrl, alt: '' }), h('span', { class: 'preview-gem' }, '◆'),
  )

  constructor(
    roomId: string,
    themeName: string,
    netKind: 'offline' | 'local' | 'ws',
    muted: boolean,
    reducedEffects: boolean,
    private actions: HudActions,
  ) {
    const serverTitle = 'Players online and coins today come only from real server counts. Shown as -- when not connected.'
    this.peers.className = netKind === 'local' ? 'badge' : 'badge off'
    this.peers.textContent = netKind === 'local' ? 'Local tabs (dev)' : netKind === 'ws' ? 'Connecting' : 'Offline'
    this.setRoom(themeName, roomId)
    this.roomBtn = h(
      'button',
      { class: 'pill room-btn', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', title: 'See all ponds', onclick: () => actions.rooms() },
      this.roomLabel,
      h('span', { class: 'caret', 'aria-hidden': 'true' }, '▾'),
      this.peers,
    )

    const item = (label: string, fn: () => void) =>
      h('button', { role: 'menuitem', onclick: () => (this.toggleMenu(), fn()) }, label)
    this.reduceBtn = item('', () => this.setReducedEffects(actions.toggleReduceEffects()))
    this.setReducedEffects(reducedEffects)
    const menuItems = [
      item('Change nickname', actions.editNickname),
      item('Sit / stand', actions.sit),
      this.reduceBtn,
      item('Feed the turtle', actions.support),
      item('Privacy Policy', actions.privacy),
      item('About', actions.about),
    ]
    this.menuWrap = h(
      'div',
      { class: 'more-wrap' },
      h('button', { class: 'icon-btn', 'aria-label': 'More', 'aria-haspopup': 'menu', title: 'Nickname, privacy and about', onclick: () => this.toggleMenu(menuItems) }, icon(ICONS.more)),
    )

    this.muteBtn = h('button', { class: 'icon-btn', onclick: () => this.setMuted(actions.toggleMute()) })
    this.setMuted(muted)

    this.shellshineBtn = h(
      'button',
      {
        class: 'pill shellshine-btn',
        'aria-haspopup': 'dialog',
        'aria-expanded': 'false',
        onclick: () => this.toggleShellshine(),
        title: 'Toss coins to grow your turtle',
      },
      h('span', { class: 'shellshine-glyph', 'aria-hidden': 'true' }, '✦'),
      h(
        'span',
        { class: 'shellshine-copy' },
        this.shellshineText,
        h(
          'span',
          {
            class: 'shellshine-progress',
            role: 'progressbar',
            'aria-label': 'Shellshine progress',
            'aria-valuemin': '0',
            'aria-valuemax': '5',
            'aria-valuenow': '0',
          },
          this.shellshineFill,
        ),
      ),
    )
    this.shellshineWrap = h('div', { class: 'shellshine-wrap' }, this.shellshineBtn)

    const hud = h(
      'div',
      { class: 'hud' },
      h(
        'div',
        { class: 'hud-left' },
        this.roomBtn,
      ),
      h(
        'div',
        { class: 'hud-right' },
        h(
          'button',
          { class: 'feed-btn', onclick: actions.support, title: 'Support the pond with a snack', 'aria-label': 'Feed the turtle' },
          h('span', { class: 'feed-glyph', 'aria-hidden': 'true' }, '🥬'),
          h('span', { class: 'feed-text' }, 'Feed the turtle'),
        ),
        h(
          'div',
          { class: 'pill pond-stats', title: serverTitle },
          h('span', { class: 'stat' }, h('span', { class: 'stat-label' }, 'Players'), this.online),
          h('span', { class: 'stat' }, h('span', { class: 'stat-label' }, 'Coins today'), this.today),
          h('span', { class: 'stat stat-mine' }, h('span', { class: 'stat-label' }, 'Your tosses'), this.mine),
        ),
        this.muteBtn,
        this.menuWrap,
      ),
    )

    // 摇杆：按住拖动，方向和力度决定行走方向
    const knob = h('span', { class: 'knob' })
    const pad = h('div', { class: 'joystick', role: 'application', 'aria-label': 'Movement joystick. You can also use the arrow keys or WASD' }, knob)
    let active: number | null = null
    const R = 26
    const moveKnob = (e: PointerEvent) => {
      const r = pad.getBoundingClientRect()
      let dx = e.clientX - (r.left + r.width / 2)
      let dy = e.clientY - (r.top + r.height / 2)
      const d = Math.hypot(dx, dy)
      if (d > R) {
        dx = (dx / d) * R
        dy = (dy / d) * R
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`
      // 中心小死区，避免手指轻微抖动就走
      const k = d < 6 ? 0 : 1 / R
      actions.stick(dx * k, dy * k)
    }
    const release = () => {
      active = null
      knob.style.transform = ''
      pad.classList.remove('pressed')
      actions.stick(0, 0)
    }
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      active = e.pointerId
      pad.setPointerCapture(e.pointerId)
      pad.classList.add('pressed')
      moveKnob(e)
    })
    pad.addEventListener('pointermove', (e) => e.pointerId === active && moveKnob(e))
    pad.addEventListener('pointerup', release)
    pad.addEventListener('pointercancel', release)
    pad.addEventListener('lostpointercapture', release)
    pad.addEventListener('contextmenu', (e) => e.preventDefault())

    this.tossBtn = h('button', { class: 'btn primary', onclick: () => (this.inZone ? actions.toss() : actions.goToRail()) },
      h('span', { class: 'action-glyph', 'aria-hidden': 'true' }, '◈'), this.tossLabel, h('kbd', {}, 'SPACE'),
    )
    this.rippleBtn = h(
      'button',
      { class: 'btn skill', hidden: true, onclick: actions.ripple, title: 'Charged by five normal tosses' },
      h('span', { class: 'action-glyph', 'aria-hidden': 'true' }, '≈'),
      h('span', { class: 'skill-copy' }, this.rippleLabel, this.chargePips), h('kbd', {}, 'R'),
    )
    this.wishBtn = h('button', { class: 'btn secondary', onclick: () => actions.wish(), title: 'Make a wish (E)' },
      h('span', { class: 'action-glyph', 'aria-hidden': 'true' }, '✧'), h('span', { class: 'action-name' }, 'Wish'),
    )
    this.sitBtn = h('button', { class: 'btn secondary sit-control', 'aria-pressed': 'false', onclick: () => actions.sit(), title: 'Sit or stand (C)' }, this.sitLabel)
    this.emoteWrap = h(
      'div',
      { class: 'emote-wrap' },
      h('button', { class: 'btn secondary', 'aria-haspopup': 'true', onclick: () => this.toggleEmotes() }, 'Emote'),
    )

    const controls = h(
      'div',
      { class: 'controls' },
      h('div', { class: 'movement-control' }, pad, h('span', { class: 'movement-hint' }, 'W A S D')),
      h('div', { class: 'action-bar' },
        h('div', { class: 'main-actions' }, this.tossBtn, this.rippleBtn),
        h('span', { class: 'action-divider', 'aria-hidden': 'true' }),
        h('div', { class: 'social-actions' }, this.wishBtn, this.sitBtn, this.emoteWrap),
      ),
    )

    const rotateTip = h('div', { class: 'rotate-tip', 'aria-hidden': 'true' }, 'Best in landscape')

    const awakeningCard = h('div', { class: 'awakening-card' },
      h('div', { class: 'companion-heading' }, this.preview,
        h('div', {}, h('span', { class: 'awakening-kicker' }, 'YOUR COMPANION'), this.awakeningName),
      ),
      this.shellshineWrap,
      this.awakeningNext,
    )
    this.aimButtons = [0, 1, 2].map((i) => h('button', {
      'aria-label': `Aim at bloom ${i + 1}`, 'aria-pressed': 'false', title: `Aim at lily ${i + 1} (${i + 1})`, onclick: () => actions.aimBloom(i),
    }, h('span', { class: 'lily-glyph', 'aria-hidden': 'true' }, '✿'), h('kbd', {}, String(i + 1))))
    const objective = h('div', { class: 'bloom-objective' },
      h('div', { class: 'bloom-copy' }, this.bloomText, h('small', {}, 'Light all three lilies for a flower tide')),
      h('div', { class: 'bloom-aim' }, ...this.aimButtons),
    )
    ui().append(hud, awakeningCard, objective, h('div', { class: 'dock' }, controls), rotateTip)
    document.addEventListener('pointerdown', (event) => {
      const target = event.target as Node
      if (this.shellshinePop && !this.shellshineWrap.contains(target)) this.toggleShellshine()
      if (this.emotePop && !this.emoteWrap.contains(target)) this.toggleEmotes()
    })
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return
      if (this.shellshinePop) { this.toggleShellshine(); this.shellshineBtn.focus() }
      if (this.emotePop) this.toggleEmotes()
      if (this.menuPop) this.toggleMenu()
    })
  }

  setMuted(muted: boolean): void {
    this.muteBtn.replaceChildren(icon(muted ? ICONS.soundOff : ICONS.soundOn))
    this.muteBtn.setAttribute('aria-label', muted ? 'Unmute' : 'Mute')
    this.muteBtn.setAttribute('aria-pressed', String(muted))
  }

  setReducedEffects(reduced: boolean): void {
    this.reduceBtn.textContent = `${reduced ? '✓ ' : ''}Reduce effects`
    this.reduceBtn.setAttribute('aria-pressed', String(reduced))
  }

  setShellshine(progress: ShellshineProgress): void {
    this.shellshine = progress
    const view = progressToNext(progress.lifetimeShine)
    const tier = view.rank.tier
    this.awakeningName.textContent = tier >= 5 ? 'Star Shell' : tier >= 4 ? 'Radiant Turtle' : tier >= 3 ? 'Crowned Waterwing' : tier >= 2 ? 'Waterwing Turtle' : tier >= 1 ? 'Crystal Turtle' : 'Little Wanderer'
    this.awakeningNext.textContent = tier >= 3
      ? 'Your wings are awake. Make the pond bloom.'
      : tier >= 2 ? `${Math.max(0, 30 - progress.lifetimeShine)} more tosses to unlock Ripple Burst`
      : tier >= 1 ? `${Math.max(0, 15 - progress.lifetimeShine)} more tosses to unfold water wings`
      : `${Math.max(0, 5 - progress.lifetimeShine)} more tosses to grow a crystal crest`
    this.preview.classList.toggle('crowned', tier >= 2)
    this.shellshineText.textContent = view.next
      ? `${progress.lifetimeShine} shine · next at ${view.next.threshold}`
      : `${progress.lifetimeShine} shine · fully awakened`
    const bar = this.shellshineBtn.querySelector<HTMLElement>('[role="progressbar"]')!
    bar.setAttribute('aria-valuemax', String(view.target))
    bar.setAttribute('aria-valuenow', String(view.current))
    bar.setAttribute('aria-valuetext', view.next ? `${view.remaining} to ${view.next.label}` : `${view.rank.label}, maximum rank`)
    this.shellshineFill.style.width = `${Math.min(100, (view.current / view.target) * 100)}%`
    if (this.shellshinePop) {
      this.shellshinePop.remove()
      this.shellshinePop = null
      this.shellshineBtn.setAttribute('aria-expanded', 'false')
    }
  }

  setBloom(count: number, complete: boolean, mask?: number): void {
    this.bloomText.textContent = complete ? 'The pond is blooming' : `Bloom the pond · ${count}/3`
    this.bloomText.classList.toggle('complete', complete)
    this.aimButtons.forEach((button, i) => {
      const lit = mask !== undefined ? !!(mask & (1 << i)) : complete
      button.classList.toggle('lit', lit)
      button.setAttribute('aria-pressed', String(lit))
    })
  }

  setStats(s: ServerStats): void {
    this.online.textContent = String(s.online)
    this.online.title = `${s.online} in this pond · ${s.onlineTotal} in all ponds`
    this.today.textContent = String(s.todayCoins)
  }

  setRoom(themeName: string, roomId: string): void {
    this.roomLabel.textContent = `${themeName} #${roomId.split('-').pop()}`
  }

  setStatus(s: 'connecting' | 'online' | 'offline'): void {
    this.peers.className = s === 'online' ? 'badge' : 'badge off'
    this.peers.textContent = s === 'online' ? 'Online' : s === 'connecting' ? 'Connecting' : 'Reconnecting'
  }

  setPeers(count: number): void {
    if (this.peers.textContent?.startsWith('Local')) this.peers.textContent = `Local tabs (dev) · ${count + 1}`
  }

  setMine(n: number): void {
    this.mine.textContent = String(n)
  }

  private inZone = true

  setButtons(s: {
    canToss: boolean
    inZone: boolean
    canWish: boolean
    sitting: boolean
    busy: boolean
    rippleUnlocked: boolean
    rippleCharge: number
    canRipple: boolean
  }): void {
    this.inZone = s.inZone
    // 不在栏杆边时按钮变成"去栏杆边"，点了自动走过去
    this.tossLabel.textContent = s.inZone ? 'Toss coin' : 'Go to water'
    this.tossBtn.disabled = s.inZone ? !s.canToss : s.busy
    this.rippleBtn.hidden = !s.rippleUnlocked
    this.rippleBtn.disabled = !s.canRipple
    this.rippleLabel.textContent = s.rippleCharge >= GAME.shellshine.skillChargeTosses
      ? 'Ripple Burst'
      : `Ripple ${s.rippleCharge}/${GAME.shellshine.skillChargeTosses}`
    this.rippleBtn.dataset.short = s.rippleCharge >= GAME.shellshine.skillChargeTosses
      ? 'Burst'
      : `${s.rippleCharge}/${GAME.shellshine.skillChargeTosses}`
    this.rippleBtn.title = s.canRipple
      ? 'Release a visual Ripple Burst (R)'
      : !s.inZone
        ? 'Move to the railing first'
        : s.rippleCharge < GAME.shellshine.skillChargeTosses
          ? `${GAME.shellshine.skillChargeTosses - s.rippleCharge} normal tosses to recharge`
          : 'Finish the current action first'
    this.rippleBtn.classList.toggle('ready', s.canRipple)
    this.chargePips.querySelectorAll('i').forEach((pip, i) => pip.classList.toggle('charged', i < s.rippleCharge))
    this.aimButtons.forEach((button) => { button.disabled = s.busy })
    this.wishBtn.disabled = !s.canWish
    this.wishBtn.title = s.canWish ? '' : 'Toss a coin first, then make a wish'
    this.sitBtn.disabled = s.busy
    this.sitLabel.textContent = s.sitting ? 'Stand' : 'Sit'
    this.sitBtn.classList.toggle('toggled', s.sitting)
    this.sitBtn.setAttribute('aria-pressed', String(s.sitting))
  }

  private toggleShellshine(): void {
    if (this.shellshinePop) {
      this.shellshinePop.remove()
      this.shellshinePop = null
      this.shellshineBtn.setAttribute('aria-expanded', 'false')
      return
    }
    const current = progressToNext(this.shellshine.lifetimeShine).rank.tier
    this.shellshinePop = h(
      'div',
      { class: 'shellshine-pop', role: 'dialog', 'aria-label': 'Shellshine ranks' },
      h('b', { class: 'shellshine-title' }, 'Shellshine ranks'),
      ...SHELLSHINE_RANKS.slice(1).map((rank) =>
        h(
          'div',
          { class: `shellshine-rank${rank.tier <= current ? ' unlocked' : ''}` },
          h('span', { 'aria-hidden': 'true' }, rank.tier <= current ? '✦' : '◇'),
          h('span', {}, `${rank.threshold} · ${rank.label}`),
        ),
      ),
      h('small', {}, 'Saved in this browser'),
    )
    this.shellshineWrap.append(this.shellshinePop)
    this.shellshineBtn.setAttribute('aria-expanded', 'true')
  }

  private toggleMenu(items?: HTMLElement[]): void {
    if (this.menuPop || !items) {
      this.menuPop?.remove()
      this.menuPop = null
      return
    }
    this.menuPop = h('div', { class: 'more-pop', role: 'menu' }, ...items)
    this.menuWrap.append(this.menuPop)
    const close = (e: Event) => {
      if (this.menuWrap.contains(e.target as Node)) return
      this.toggleMenu()
      document.removeEventListener('pointerdown', close, true)
    }
    setTimeout(() => document.addEventListener('pointerdown', close, true))
  }

  private toggleEmotes(): void {
    if (this.emotePop) {
      this.emotePop.remove()
      this.emotePop = null
      return
    }
    this.emotePop = h(
      'div',
      { class: 'emote-pop', role: 'menu' },
      ...EMOTES.map((e) =>
        h(
          'button',
          {
            'aria-label': e.label,
            title: e.label,
            onclick: () => {
              this.actions.emote(e.id)
              this.toggleEmotes()
            },
          },
          e.glyph,
        ),
      ),
    )
    this.emoteWrap.append(this.emotePop)
  }
}
