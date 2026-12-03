import { GAME } from '../config/game'
import { parseRoomId, type ThemeId } from '../themes/ids'
import {
  sanitizeShellshineTier,
  sanitizeTossFlourish,
  type ClientMessage,
  type PlayerState,
  type ServerMessage,
} from './protocol'

export type ConnStatus = 'connecting' | 'online' | 'offline'

export interface Connection {
  readonly kind: 'offline' | 'local' | 'ws'
  /** 能否在房间之间切换（只有连上服务端才行） */
  readonly canSwitchRooms: boolean
  /** 连接状态变化时回调（可选） */
  onStatus?: ((s: ConnStatus) => void) | null
  /** 有新玩家加入、需要立即广播自己状态时回调（可选） */
  onPeerHello?: (() => void) | null
  send(msg: ClientMessage): void
  onMessage(cb: (msg: ServerMessage) => void): void
  close(): void
}

/** 单机：没有其他玩家，也没有服务端统计 */
export class OfflineConnection implements Connection {
  readonly kind = 'offline'
  readonly canSwitchRooms = false
  send(): void {}
  onMessage(): void {}
  close(): void {}
}

type Envelope = { from: string; msg: ClientMessage }

/**
 * 本机调试：同一浏览器的多个标签页通过 BroadcastChannel 互相可见。
 * 不发出任何网络请求，也不产生"服务端统计"，HUD 不会把它当作真实在线人数。
 */
export class LocalTabConnection implements Connection {
  readonly kind = 'local'
  readonly canSwitchRooms = false
  private channel: BroadcastChannel
  private listeners: ((msg: ServerMessage) => void)[] = []
  private peers = new Map<string, number>()
  private sweepTimer: number
  /** 由游戏层注册：有新标签页加入时立即广播自己的状态 */
  onPeerHello: (() => void) | null = null

  constructor(
    roomId: string,
    private selfId: string,
  ) {
    this.channel = new BroadcastChannel(`turtle-pond:room:${roomId}`)
    this.channel.onmessage = (e: MessageEvent<Envelope>) => this.receive(e.data)
    this.sweepTimer = window.setInterval(() => this.sweep(), 1000)
    queueMicrotask(() => this.emit({ t: 'welcome', roomId, theme: parseRoomId(roomId)?.theme ?? 'garden', players: [] }))
  }

  send(msg: ClientMessage): void {
    this.channel.postMessage({ from: this.selfId, msg } satisfies Envelope)
  }

  onMessage(cb: (msg: ServerMessage) => void): void {
    this.listeners.push(cb)
  }

  close(): void {
    this.send({ t: 'bye', playerId: this.selfId })
    window.clearInterval(this.sweepTimer)
    this.channel.close()
  }

  private emit(msg: ServerMessage): void {
    for (const cb of this.listeners) cb(msg)
  }

  private receive(env: Envelope): void {
    if (!env || typeof env.from !== 'string' || env.from === this.selfId) return
    const { msg } = env
    const known = this.peers.has(env.from)
    this.peers.set(env.from, performance.now())

    switch (msg.t) {
      case 'hello':
      case 'state': {
        const state: PlayerState = {
          ...msg.state,
          id: env.from,
          shellshineTier: sanitizeShellshineTier(msg.state.shellshineTier),
        }
        this.emit(known ? { t: 'state', state } : { t: 'join', state })
        // 新来的标签页需要知道我在哪，回一条状态
        if (msg.t === 'hello') this.onPeerHello?.()
        break
      }
      case 'toss':
        this.emit({
          t: 'toss',
          toss: {
            ...msg.toss,
            playerId: env.from,
            ...(sanitizeTossFlourish(msg.toss.flourish) ? { flourish: sanitizeTossFlourish(msg.toss.flourish) } : {}),
          },
        })
        break
      case 'emote':
        this.emit({ t: 'emote', playerId: env.from, emote: msg.emote })
        break
      case 'bye':
        this.peers.delete(env.from)
        this.emit({ t: 'leave', playerId: env.from })
        break
    }
  }

  private sweep(): void {
    const now = performance.now()
    for (const [id, seen] of this.peers) {
      if (now - seen > GAME.net.peerTimeoutMs) {
        this.peers.delete(id)
        this.emit({ t: 'leave', playerId: id })
      }
    }
  }
}

/**
 * 连接联机服务（server/）。断线后按 GAME.net.reconnectMs 递增间隔自动重连，
 * 重连时用最后一次 hello 重新进入原来的房间。连接没打开时，除 hello 外的消息直接丢弃
 * （状态每 2 秒会重发一次心跳，不需要补发）。
 */
export class WsConnection implements Connection {
  readonly kind = 'ws'
  readonly canSwitchRooms = true
  onStatus: ((s: ConnStatus) => void) | null = null
  private ws: WebSocket | null = null
  private listeners: ((msg: ServerMessage) => void)[] = []
  private hello: Extract<ClientMessage, { t: 'hello' }> | null = null
  private room: string
  private attempts = 0
  private closed = false

  constructor(
    private theme: ThemeId,
    requestedRoom: string,
  ) {
    this.room = requestedRoom
    this.connect()
  }

  private connect(): void {
    this.onStatus?.('connecting')
    const proto = location.protocol === 'https:' ? 'wss' : 'ws'
    const ws = new WebSocket(`${proto}://${location.host}${GAME.net.wsPath}`)
    this.ws = ws
    ws.onopen = () => {
      this.attempts = 0
      if (this.hello) ws.send(JSON.stringify({ ...this.hello, theme: this.theme, roomId: this.room }))
    }
    ws.onmessage = (e) => {
      let msg: ServerMessage
      try {
        msg = JSON.parse(String(e.data))
      } catch {
        return
      }
      if (msg.t === 'welcome') {
        this.room = msg.roomId
        this.onStatus?.('online')
      }
      for (const cb of this.listeners) cb(msg)
    }
    ws.onclose = () => {
      this.ws = null
      if (this.closed) return
      this.onStatus?.('offline')
      const delays = GAME.net.reconnectMs
      const delay = delays[Math.min(this.attempts++, delays.length - 1)]
      setTimeout(() => this.connect(), delay)
    }
  }

  send(msg: ClientMessage): void {
    if (msg.t === 'hello') this.hello = msg
    const ws = this.ws
    if (!ws || ws.readyState !== WebSocket.OPEN) return
    ws.send(JSON.stringify(msg.t === 'hello' ? { ...msg, theme: this.theme, roomId: this.room } : msg))
  }

  onMessage(cb: (msg: ServerMessage) => void): void {
    this.listeners.push(cb)
  }

  close(): void {
    this.closed = true
    this.ws?.close()
  }
}

export function createConnection(theme: ThemeId, roomId: string, selfId: string): Connection {
  const forced = new URLSearchParams(location.search).get('net')
  const mode = forced === 'offline' || forced === 'local' ? forced : GAME.net.mode
  if (mode === 'local' && typeof BroadcastChannel !== 'undefined') return new LocalTabConnection(roomId, selfId)
  if (mode === 'ws' && typeof WebSocket !== 'undefined') return new WsConnection(theme, roomId)
  return new OfflineConnection()
}
