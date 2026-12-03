/**
 * 联机服务：WebSocket（/ws）+ 生产环境下托管 dist/ 静态页面。
 *
 * 服务端只处理：临时 ID、昵称、坐标、朝向、动作、投币、预设表情。
 * 愿望文字从不经过这里。日志只记启动信息和计数，不记 IP、昵称或消息内容。
 *
 * 用法：tsx server/index.ts          环境变量 PORT、DATA_DIR、MAX_PLAYERS 可覆盖默认值
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { extname, join, normalize, resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { WebSocket, WebSocketServer } from 'ws'
import { GAME } from '../src/config/game'
import { isEmoteId } from '../src/content/emotes'
import { sanitizeRemoteNickname } from '../src/moderation/filter'
import {
  sanitizeShellshineTier,
  sanitizeTossFlourish,
  type Action,
  type ClientMessage,
  type Facing,
  type PlayerState,
  type ServerMessage,
  type TossEvent,
} from '../src/net/protocol'
import { nearestWalkable } from '../src/game/terrain'
import { canTossAt, isHit } from '../src/game/toss'
import { isThemeId, type ThemeId } from '../src/themes/ids'
import { RoomManager } from './rooms'
import { DailyCoins } from './stats'

const ACTIONS: Action[] = ['idle', 'walk', 'toss', 'wish', 'sit']

interface Client {
  id: string
  ws: WebSocket
  state: PlayerState | null
  lastToss: number
  lastFlourish: number
  flourishCharge: number
  lastEmote: number
  windowStart: number
  windowCount: number
  alive: boolean
}

export interface ServerOptions {
  host: string
  port: number
  /** 投币计数存放目录；null 时不落盘（测试用） */
  dataDir: string | null
  /** 静态页面目录；null 时不托管 */
  staticDir: string | null
  maxPlayers?: number
  emptyRoomTtlMs?: number
}

export interface RunningServer {
  port: number
  rooms: RoomManager
  close(): Promise<void>
}

export async function startServer(opts: ServerOptions): Promise<RunningServer> {
  const rooms = new RoomManager({ max: opts.maxPlayers ?? GAME.room.maxPlayers, ttlMs: opts.emptyRoomTtlMs ?? GAME.room.emptyRoomTtlMs })
  const coins = new DailyCoins(opts.dataDir ? join(opts.dataDir, 'coins.json') : null, GAME.stats.resetTimeZone)
  const clients = new Map<string, Client>()
  let roomsDirty = true

  const http = createHttpServer((req, res) => serveStatic(opts.staticDir, req, res))
  const allowedOrigins = process.env.ALLOWED_ORIGINS
    ? new Set(process.env.ALLOWED_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean))
    : null
  const wss = new WebSocketServer({
    server: http,
    path: GAME.net.wsPath,
    maxPayload: GAME.net.maxMsgBytes,
    verifyClient: ({ origin }: { origin: string }) => !allowedOrigins || allowedOrigins.has(origin),
  })

  const send = (c: Client, msg: ServerMessage) => {
    if (c.ws.readyState === WebSocket.OPEN) c.ws.send(JSON.stringify(msg))
  }
  const toRoom = (roomId: string, msg: ServerMessage, except?: string) => {
    const data = JSON.stringify(msg)
    for (const id of rooms.members(roomId)) {
      if (id === except) continue
      const c = clients.get(id)
      if (c && c.ws.readyState === WebSocket.OPEN) c.ws.send(data)
    }
  }
  const statsFor = (roomId: string): ServerMessage => ({
    t: 'stats',
    stats: { online: rooms.online(roomId), onlineTotal: rooms.total, todayCoins: coins.value },
  })

  /** 把客户端发来的状态清洗成可信的版本 */
  const sanitizeState = (c: Client, raw: unknown): PlayerState => {
    const s = (raw ?? {}) as Partial<PlayerState>
    const p = nearestWalkable(Number.isFinite(s.x) ? s.x! : 0, Number.isFinite(s.y) ? s.y! : GAME.walkway.plazaMinY + 2)
    return {
      id: c.id,
      nickname: sanitizeRemoteNickname(s.nickname, c.id),
      x: Math.round(p.x * 100) / 100,
      y: Math.round(p.y * 100) / 100,
      facing: (s.facing === -1 ? -1 : 1) as Facing,
      action: ACTIONS.includes(s.action as Action) ? (s.action as Action) : 'idle',
      shellshineTier: sanitizeShellshineTier(s.shellshineTier),
    }
  }

  const enter = (c: Client, roomId: string) => {
    const prev = rooms.join(roomId, c.id)
    if (prev && prev !== roomId) {
      toRoom(prev, { t: 'leave', playerId: c.id })
      toRoom(prev, statsFor(prev))
    }
    const theme = rooms.themeOf(roomId) as ThemeId
    const players = rooms
      .members(roomId)
      .filter((id) => id !== c.id)
      .map((id) => clients.get(id)?.state)
      .filter((s): s is PlayerState => !!s)
    send(c, { t: 'welcome', roomId, theme, selfId: c.id, players })
    if (c.state) toRoom(roomId, { t: 'join', state: c.state }, c.id)
    toRoom(roomId, statsFor(roomId))
    send(c, { t: 'rooms', rooms: rooms.list() })
    roomsDirty = true
  }

  const leave = (c: Client) => {
    const prev = rooms.leave(c.id)
    clients.delete(c.id)
    if (prev) {
      toRoom(prev, { t: 'leave', playerId: c.id })
      toRoom(prev, statsFor(prev))
      roomsDirty = true
    }
  }

  const handle = (c: Client, msg: ClientMessage) => {
    const roomId = rooms.roomOf(c.id)
    switch (msg.t) {
      case 'hello': {
        if (roomId) return
        c.state = sanitizeState(c, msg.state)
        const theme: ThemeId = typeof msg.theme === 'string' && isThemeId(msg.theme) ? msg.theme : 'garden'
        enter(c, rooms.assign(theme, typeof msg.roomId === 'string' ? msg.roomId : undefined))
        return
      }
      case 'switch': {
        if (!roomId || typeof msg.roomId !== 'string' || msg.roomId === roomId) return
        // 只能在同一个主题内切换；跨主题由前端重新加载页面后用 hello 进入
        if (rooms.themeOf(msg.roomId) !== rooms.themeOf(roomId)) return send(c, { t: 'notice', code: 'room_missing' })
        const ok = rooms.canJoin(msg.roomId)
        if (ok !== 'ok') return send(c, { t: 'notice', code: ok })
        enter(c, msg.roomId)
        return
      }
      case 'state': {
        if (!roomId) return
        c.state = sanitizeState(c, msg.state)
        toRoom(roomId, { t: 'state', state: c.state }, c.id)
        return
      }
      case 'toss': {
        if (!roomId || !c.state) return
        const now = Date.now()
        if (now - c.lastToss < GAME.toss.cooldownMs - 300) return
        const t = (msg.toss ?? {}) as Partial<TossEvent>
        const nums = [t.fromX, t.fromY, t.toX, t.toY]
        if (!nums.every((v) => typeof v === 'number' && Number.isFinite(v))) return
        // 出手点必须在投币区，且离这个玩家最近上报的位置不远
        if (!canTossAt(t.fromX!, t.fromY!) || Math.hypot(t.fromX! - c.state.x, t.fromY! - c.state.y) > 3) return
        const W = GAME.toss.water
        const toX = Math.min(W.maxX, Math.max(W.minX, t.toX!))
        const toY = Math.min(W.maxY, Math.max(W.minY, t.toY!))
        c.lastToss = now
        coins.add()
        const requestedFlourish = sanitizeTossFlourish(t.flourish)
        const flourish = requestedFlourish
          && c.flourishCharge >= GAME.shellshine.skillChargeTosses
          && now - c.lastFlourish >= GAME.shellshine.remoteFlourishMinIntervalMs
          ? requestedFlourish
          : undefined
        if (flourish) {
          c.flourishCharge = 0
          c.lastFlourish = now
        } else {
          c.flourishCharge = Math.min(GAME.shellshine.skillChargeTosses, c.flourishCharge + 1)
        }
        // 是否投中由服务端按落点重新判定，不信任客户端
        const toss: TossEvent = {
          playerId: c.id,
          fromX: t.fromX!,
          fromY: t.fromY!,
          toX,
          toY,
          hit: isHit(toX, toY),
          ...(flourish ? { flourish } : {}),
        }
        toRoom(roomId, { t: 'toss', toss }, c.id)
        toRoom(roomId, statsFor(roomId))
        return
      }
      case 'emote': {
        if (!roomId || !isEmoteId(msg.emote)) return
        const now = Date.now()
        if (now - c.lastEmote < GAME.emote.cooldownMs - 300) return
        c.lastEmote = now
        toRoom(roomId, { t: 'emote', playerId: c.id, emote: msg.emote }, c.id)
        return
      }
      case 'bye':
        c.ws.close()
        return
    }
  }

  wss.on('connection', (ws) => {
    const c: Client = {
      id: randomBytes(8).toString('hex'),
      ws,
      state: null,
      lastToss: 0,
      lastFlourish: -Infinity,
      flourishCharge: GAME.shellshine.skillChargeTosses,
      lastEmote: 0,
      windowStart: Date.now(),
      windowCount: 0,
      alive: true,
    }
    clients.set(c.id, c)
    ws.on('pong', () => (c.alive = true))
    ws.on('message', (data) => {
      // 简单限流：超过每秒上限的消息直接丢弃，严重超限断开
      const now = Date.now()
      if (now - c.windowStart > 1000) {
        c.windowStart = now
        c.windowCount = 0
      }
      if (++c.windowCount > GAME.net.maxMsgPerSec) {
        if (c.windowCount > GAME.net.maxMsgPerSec * 3) ws.close(1008, 'rate limit')
        return
      }
      let msg: ClientMessage
      try {
        msg = JSON.parse(String(data))
      } catch {
        return
      }
      if (msg && typeof msg === 'object' && typeof msg.t === 'string') handle(c, msg)
    })
    ws.on('close', () => leave(c))
    ws.on('error', () => ws.close())
  })

  // 心跳：15 秒没回应的连接断开
  const heartbeat = setInterval(() => {
    for (const c of clients.values()) {
      if (!c.alive) {
        c.ws.terminate()
        continue
      }
      c.alive = false
      c.ws.ping()
    }
  }, 15_000)

  // 房间列表和全局统计定时推送给所有人
  const pusher = setInterval(() => {
    if (rooms.sweep()) roomsDirty = true
    if (!roomsDirty) return
    roomsDirty = false
    const list: ServerMessage = { t: 'rooms', rooms: rooms.list() }
    const data = JSON.stringify(list)
    for (const c of clients.values()) {
      if (c.ws.readyState !== WebSocket.OPEN) continue
      c.ws.send(data)
      const r = rooms.roomOf(c.id)
      if (r) send(c, statsFor(r))
    }
  }, GAME.net.roomsPushMs)

  const flusher = setInterval(() => coins.flush(), 5000)

  await new Promise<void>((ok) => http.listen(opts.port, opts.host, ok))
  const port = (http.address() as { port: number }).port

  return {
    port,
    rooms,
    close: async () => {
      clearInterval(heartbeat)
      clearInterval(pusher)
      clearInterval(flusher)
      coins.flush()
      for (const c of clients.values()) c.ws.terminate()
      await new Promise<void>((ok) => wss.close(() => ok()))
      await new Promise<void>((ok) => (http as Server).close(() => ok()))
    },
  }
}

// ---------------- 静态页面（生产环境） ----------------

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
}

function serveStatic(dir: string | null, req: IncomingMessage, res: ServerResponse): void {
  if (!dir) {
    res.writeHead(404).end()
    return
  }
  const url = new URL(req.url ?? '/', 'http://x')
  const root = resolve(dir)
  let file = resolve(join(root, normalize(decodeURIComponent(url.pathname))))
  // 防目录穿越
  if (!file.startsWith(root)) {
    res.writeHead(403).end()
    return
  }
  // /pond/<id> 等页面路由都返回 index.html
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html')
  const type = MIME[extname(file)] ?? 'application/octet-stream'
  const cache = file.includes(`${join(root, 'assets')}`) ? 'public, max-age=31536000, immutable' : 'no-cache'
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' })
  res.end(readFileSync(file))
}

// ---------------- 直接运行 ----------------

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(import.meta.url), '../..')
  const host = process.env.HOST ?? '0.0.0.0'
  const staticDir = process.env.STATIC_DIR ?? join(root, 'dist')
  const port = Number(process.env.PORT ?? GAME.net.serverPort)
  const dataDir = process.env.DATA_DIR ?? join(root, 'data')
  const maxPlayers = process.env.MAX_PLAYERS ? Number(process.env.MAX_PLAYERS) : undefined
  const s = await startServer({ host, port, dataDir, staticDir: existsSync(staticDir) ? staticDir : null, maxPlayers })
  console.log(`Turtle Wish Pond server on http://${host}:${s.port}${existsSync(staticDir) ? '' : ' (WebSocket only; run npm run build to serve pages)'}`)
  const stop = () => void s.close().then(() => process.exit(0))
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
}
