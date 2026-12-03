import heroUrl from '../assets/reference/turtle_hero.png'
import { sfx } from './audio/sfx'
import { GAME } from './config/game'
import { detectRegion, type RegionCode } from './config/region'
import { randomNickname } from './content/nicknames'
import { loadTextures } from './game/assets'
import { Stage } from './game/stage'
import { World } from './game/world'
import { checkNickname } from './moderation/filter'
import { createConnection } from './net/connection'
import type { RoomInfo } from './net/protocol'
import {
  completeShellshineToss,
  rankFor,
  rippleReady,
  spendRippleCharge,
  type ShellshineProgress,
} from './progression/shellshine'
import { loadShellshine, saveShellshine } from './progression/shellshine-storage'
import { load, randomId, save, todayKey } from './storage'
import { banner, h, isModalOpen, toast, ui } from './ui/dom'
import { defaultThemeFor, resolveTheme, THEMES } from './themes'
import { parseRoomId, roomIdOf } from './themes/ids'
import { RoomPanel } from './ui/rooms'
import { Hud } from './ui/hud'
import {
  showAbout,
  showBlessingCard,
  showNicknameEdit,
  showPlayerMenu,
  showPrivacy,
  showSupport,
  showWishInput,
} from './ui/pages'
import './ui/styles.css'

/**
 * 房间路径 /pond/:id，id 形如 garden-1、fountain-2，前缀决定场景主题。
 * 地址栏里的房间只是"想进的房间"：服务端在它有空位时让你进去，否则分配同主题的其他房间。
 * 没有房间或不合法时，按地区的默认主题进入。
 */
function resolveRoom(region: RegionCode): string {
  const m = location.pathname.match(/^\/pond\/([A-Za-z0-9_-]{1,32})\/?$/)
  if (m && parseRoomId(m[1])) return m[1]
  const id = roomIdOf(defaultThemeFor(region), 1)
  history.replaceState(null, '', `/pond/${id}${location.search}`)
  return id
}

function setRoomUrl(roomId: string): void {
  if (location.pathname !== `/pond/${roomId}`) history.replaceState(null, '', `/pond/${roomId}${location.search}`)
}

function showLoading(): HTMLElement {
  const el = h('div', { class: 'loading' }, h('img', { src: heroUrl, alt: '' }), h('p', {}, 'Your little turtle is on its way…'))
  ui().append(el)
  return el
}

async function boot() {
  const regionCode = detectRegion()
  let roomId = resolveRoom(regionCode)
  const theme = resolveTheme(roomId)
  const loading = showLoading()

  const [textures] = await Promise.all([
    (async () => {
      // 等自托管字体就绪再画牌匾与名牌，避免回退字体闪一下
      await document.fonts.load('20px "Pond Kai"').catch(() => undefined)
      return loadTextures(theme.id)
    })(),
    new Promise((r) => setTimeout(r, 400)),
  ])
  // 场景先渲染起来；玩家、联机在同意之后才创建
  const stage = new Stage(document.getElementById('game')!, textures, theme)
  loading.style.opacity = '0'
  setTimeout(() => loading.remove(), 500)


  // 昵称：本地保存；读出来也要再过一遍过滤
  let nickname = load<string>('nickname', '')
  if (!checkNickname(nickname).ok) {
    nickname = randomNickname()
    save('nickname', nickname)
  }

  const selfId = randomId()
  const blocked = new Set<string>()
  const conn = createConnection(theme.id, roomId, selfId)

  const day = () => todayKey(GAME.stats.resetTimeZone)
  const myCoins = () => {
    const c = load<{ day: string; n: number }>('myCoins', { day: '', n: 0 })
    return c.day === day() ? c.n : 0
  }

  let shellshine: ShellshineProgress = loadShellshine(myCoins())
  let userReducedEffects = load<boolean>('reduceEffects', false) === true
  const reducedMotionMedia = matchMedia('(prefers-reduced-motion: reduce)')
  const reducedMotion = () => userReducedEffects || reducedMotionMedia.matches
  document.documentElement.classList.toggle('reduce-effects', reducedMotion())

  let hud: Hud
  const world = new World(
    stage,
    textures,
    conn,
    selfId,
    nickname,
    { tier: rankFor(shellshine.lifetimeShine).tier, rippleCharged: rippleReady(shellshine), reducedMotion: reducedMotion() },
    blocked,
    {
    onStats: (s) => hud.setStats(s),
    onPeersChanged: (n) => hud.setPeers(n),
    onSelfToss: ({ hit, flourish }) => {
      save('myCoins', { day: day(), n: myCoins() + 1 })
      hud.setMine(myCoins())
      const before = rankFor(shellshine.lifetimeShine)
      shellshine = completeShellshineToss(shellshine, flourish === 'ripple_burst')
      saveShellshine(shellshine)
      const after = rankFor(shellshine.lifetimeShine)
      const unlocked = after.tier > before.tier
      world.setSelfShellshine(after.tier, rippleReady(shellshine), unlocked)
      hud.setShellshine(shellshine)
      if (unlocked) banner(`${after.label} unlocked!`)
      else if (hit) banner('Lucky hit!')
      refresh()
    },
    onRippleReleased: () => {
      shellshine = spendRippleCharge(shellshine)
      saveShellshine(shellshine)
      world.setSelfShellshine(rankFor(shellshine.lifetimeShine).tier, rippleReady(shellshine))
      hud.setShellshine(shellshine)
      refresh()
    },
    onBloom: (count, complete, mask) => hud.setBloom(count, complete, mask),
    onAwakening: () => {
      banner('Flower tide!')
      document.documentElement.classList.add('pond-awake')
      setTimeout(() => document.documentElement.classList.remove('pond-awake'), GAME.bloom.finaleDurationMs)
    },
    onRemoteTap: (id, name, at) =>
      showPlayerMenu(name, at, {
        block: () => {
          world.block(id)
          toast(`Blocked "${name}". You won't see their turtle, coins or emotes.`)
        },
      }),
    onStateChanged: () => refresh(),
    onWelcome: (id) => {
      roomId = id
      setRoomUrl(id)
      hud.setRoom(THEMES[parseRoomId(id)?.theme ?? theme.id].name, id)
      rooms.update(lastRooms)
    },
    onRooms: (list) => {
      lastRooms = list
      rooms.update(list)
    },
    onNotice: (code) =>
      toast(
        code === 'room_full' ? 'That pond just filled up. Try another one.' : 'That pond is no longer open.',
      ),
    },
  )
  let lastRooms: RoomInfo[] = []

  // 开发调试用，生产构建中会被移除
  if (import.meta.env.DEV) Object.assign(window, { __pond: world })

  let wishing = false
  const canWish = () => !wishing && !world.busy && (!GAME.wish.requireCoinFirst || myCoins() > 0)
  // 走路时每帧都会触发，只在按钮状态真正变化时才改 DOM
  let lastButtons = ''
  const refresh = () => {
    const s = {
      canToss: world.canToss && !wishing,
      inZone: world.inTossZone,
      canWish: canWish(),
      sitting: world.isSitting,
      busy: world.busy,
      rippleUnlocked: shellshine.lifetimeShine >= GAME.shellshine.skillUnlock,
      rippleCharge: shellshine.rippleCharge,
      canRipple: world.canRipple && !wishing,
    }
    const key = JSON.stringify(s)
    if (key === lastButtons) return
    lastButtons = key
    hud.setButtons(s)
  }

  const doToss = () => {
    if (wishing) return
    if (!world.inTossZone) {
      toast('Walk up to the railing to toss a coin.')
      return
    }
    if (!world.toss()) return
    refresh()
    // 冷却结束后刷新按钮
    setTimeout(refresh, GAME.toss.cooldownMs + 50)
  }

  const doRipple = () => {
    if (wishing) return
    if (!world.inTossZone) {
      toast('Walk up to the railing before using Ripple Burst.')
      return
    }
    if (!world.rippleBurst()) return
    refresh()
    setTimeout(refresh, GAME.toss.cooldownMs + 50)
  }

  const doWish = async () => {
    if (!canWish()) return
    wishing = true
    refresh()
    // 愿望文字只存在这个局部变量里，交给祝福卡显示后即丢弃，不经过网络层
    const text = await showWishInput()
    if (text === null) {
      wishing = false
      refresh()
      return
    }
    world.wish(() => {
      sfx.wish()
      showBlessingCard(text, theme)
      wishing = false
      refresh()
    })
  }

  hud = new Hud(roomId, theme.name, conn.kind, sfx.isMuted(), userReducedEffects, {
    stick: (x, y) => world.setStick(x, y),
    toss: doToss,
    ripple: doRipple,
    aimBloom: (index) => { if (!wishing) world.aimBloom(index) },
    goToRail: () => world.goToRail(),
    wish: doWish,
    sit: () => world.toggleSit(),
    emote: (id) => world.emote(id),
    toggleMute: () => {
      sfx.setMuted(!sfx.isMuted())
      return sfx.isMuted()
    },
    toggleReduceEffects: () => {
      userReducedEffects = !userReducedEffects
      save('reduceEffects', userReducedEffects)
      const reduced = reducedMotion()
      document.documentElement.classList.toggle('reduce-effects', reduced)
      world.setReducedMotion(reduced)
      return userReducedEffects
    },
    editNickname: async () => {
      const name = await showNicknameEdit(world.nickname)
      if (name) {
        save('nickname', name)
        world.setNickname(name)
      }
    },
    privacy: showPrivacy,
    about: () => showAbout(theme),
    rooms: () => rooms.toggle(),
    support: showSupport,
  })
  conn.onStatus = (s) => hud.setStatus(s)
  if (conn.kind === 'ws') hud.setStatus('connecting')

  const onReducedMotionChanged = () => {
    const reduced = reducedMotion()
    document.documentElement.classList.toggle('reduce-effects', reduced)
    world.setReducedMotion(reduced)
  }
  reducedMotionMedia.addEventListener('change', onReducedMotionChanged)

  // 左上角房间列表：同主题的房间直接切换；其他主题的房间要换场景，重新加载页面进入
  const rooms = new RoomPanel(
    hud.roomBtn,
    () => roomId,
    () => conn.canSwitchRooms,
    (target) => {
      if (parseRoomId(target)?.theme === parseRoomId(roomId)?.theme) world.switchRoom(target)
      else location.href = `/pond/${target}${location.search}`
    },
  )
  hud.setMine(myCoins())
  hud.setShellshine(shellshine)
  refresh()

  // 键盘
  type Dir = 'left' | 'right' | 'up' | 'down'
  const keyDir: Record<string, Dir> = {
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
  }
  addEventListener('keydown', (e) => {
    if (isModalOpen() || e.repeat && !(e.code in keyDir)) return
    if (e.code in keyDir) world.setKey(keyDir[e.code], true)
    else if (e.code === 'Space') doToss()
    else if (e.code === 'KeyR') doRipple()
    else if (['Digit1', 'Digit2', 'Digit3'].includes(e.code)) { if (!wishing) world.aimBloom(Number(e.code.slice(-1)) - 1) }
    else if (e.code === 'KeyE') void doWish()
    else if (e.code === 'KeyC') world.toggleSit()
    else return
    e.preventDefault()
  })
  addEventListener('keyup', (e) => e.code in keyDir && world.setKey(keyDir[e.code], false))
  addEventListener('blur', () => (['left', 'right', 'up', 'down'] as Dir[]).forEach((d) => world.setKey(d, false)))

  // 浏览器要求用户手势后才能出声
  addEventListener('pointerdown', () => sfx.startAmbient(), { once: true })
  addEventListener('keydown', () => sfx.startAmbient(), { once: true })

  addEventListener('pagehide', () => {
    reducedMotionMedia.removeEventListener('change', onReducedMotionChanged)
    conn.close()
  })
}

boot().catch((err) => {
  console.error(err)
  ui().append(h('div', { class: 'toast' }, 'Failed to load. Please refresh.'))
})
