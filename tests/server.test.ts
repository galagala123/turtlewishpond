import { afterEach, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { GAME } from '../src/config/game'
import type { ClientMessage, PlayerState, ServerMessage } from '../src/net/protocol'
import { startServer, type RunningServer } from '../server/index'

let server: RunningServer | null = null
afterEach(async () => {
  await server?.close()
  server = null
})

class TestClient {
  ws: WebSocket
  inbox: ServerMessage[] = []
  private waiters: { pred: (m: ServerMessage) => boolean; ok: (m: ServerMessage) => void }[] = []

  constructor(port: number) {
    this.ws = new WebSocket(`ws://localhost:${port}${GAME.net.wsPath}`)
    this.ws.on('message', (d) => {
      const m = JSON.parse(String(d)) as ServerMessage
      this.inbox.push(m)
      for (const w of [...this.waiters]) if (w.pred(m)) {
        this.waiters.splice(this.waiters.indexOf(w), 1)
        w.ok(m)
      }
    })
  }

  open() {
    return new Promise<void>((ok) => this.ws.once('open', () => ok()))
  }

  send(m: ClientMessage) {
    this.ws.send(JSON.stringify(m))
  }

  next<T extends ServerMessage['t']>(t: T, pred: (m: Extract<ServerMessage, { t: T }>) => boolean = () => true) {
    const hit = this.inbox.find((m) => m.t === t && pred(m as never))
    if (hit) {
      this.inbox.splice(this.inbox.indexOf(hit), 1)
      return Promise.resolve(hit as Extract<ServerMessage, { t: T }>)
    }
    return new Promise<Extract<ServerMessage, { t: T }>>((ok, fail) => {
      const timer = setTimeout(() => fail(new Error(`timeout waiting for ${t}`)), 3000)
      this.waiters.push({
        pred: (m) => m.t === t && pred(m as never),
        ok: (m) => {
          clearTimeout(timer)
          const i = this.inbox.indexOf(m)
          if (i >= 0) this.inbox.splice(i, 1)
          ok(m as never)
        },
      })
    })
  }

  close() {
    this.ws.close()
  }
}

const state = (nickname = 'Sunny Turtle', x = 0, y = 3): PlayerState => ({ id: 'ignored', nickname, x, y, facing: 1, action: 'idle' })

async function join(port: number, nickname = 'Sunny Turtle', roomId?: string) {
  const c = new TestClient(port)
  await c.open()
  c.send({ t: 'hello', state: state(nickname), theme: 'garden', roomId })
  const w = await c.next('welcome')
  return { c, w }
}

describe('server', () => {
  it('分配房间、互相可见、满员自动开新房间', async () => {
    server = await startServer({ host: '127.0.0.1', port: 0, dataDir: null, staticDir: null, maxPlayers: 2 })
    const a = await join(server.port, 'Alice')
    expect(a.w.roomId).toBe('garden-1')
    const b = await join(server.port, 'Bob')
    expect(b.w.roomId).toBe('garden-1')
    expect(b.w.players.map((p) => p.nickname)).toEqual(['Alice'])
    expect((await a.c.next('join')).state.nickname).toBe('Bob')
    const c = await join(server.port, 'Carol')
    expect(c.w.roomId).toBe('garden-2')
    const rooms = await c.c.next('rooms')
    expect(rooms.rooms.filter((r) => r.theme === 'garden').map((r) => [r.id, r.online])).toEqual([
      ['garden-1', 2],
      ['garden-2', 1],
    ])
    for (const x of [a, b, c]) x.c.close()
  })

  it('切换房间：满员拒绝，有空位成功，旧房间收到离开', async () => {
    server = await startServer({ host: '127.0.0.1', port: 0, dataDir: null, staticDir: null, maxPlayers: 1 })
    const a = await join(server.port, 'Alice')
    const b = await join(server.port, 'Bob')
    expect(b.w.roomId).toBe('garden-2')
    b.c.send({ t: 'switch', roomId: 'garden-1' })
    expect((await b.c.next('notice')).code).toBe('room_full')
    a.c.close()
    await new Promise((r) => setTimeout(r, 100))
    b.c.send({ t: 'switch', roomId: 'garden-1' })
    expect((await b.c.next('welcome')).roomId).toBe('garden-1')
    b.c.close()
  })

  it('过滤不当昵称，投中由服务端判定，投币计入今日总数', async () => {
    server = await startServer({ host: '127.0.0.1', port: 0, dataDir: null, staticDir: null })
    const a = await join(server.port, 'Alice')
    const b = await join(server.port, 'fuck you')
    expect((await a.c.next('join')).state.nickname).toMatch(/^Turtle /)
    // 站到栏杆边再投；客户端谎称 hit=true，落点却离雕像很远
    b.c.send({ t: 'state', state: state('Bob', -12, GAME.walkway.plazaMinY) })
    await a.c.next('state')
    b.c.send({ t: 'toss', toss: { playerId: 'x', fromX: -12, fromY: GAME.walkway.plazaMinY, toX: -14, toY: -1, hit: true } })
    const toss = await a.c.next('toss')
    expect(toss.toss.hit).toBe(false)
    const stats = await a.c.next('stats', (m) => m.stats.todayCoins > 0)
    expect(stats.stats.todayCoins).toBe(1)
    expect(stats.stats.online).toBe(2)
    a.c.close()
    b.c.close()
  })

  it('不在投币区的投币被丢弃', async () => {
    server = await startServer({ host: '127.0.0.1', port: 0, dataDir: null, staticDir: null })
    const a = await join(server.port, 'Alice')
    const b = await join(server.port, 'Bob')
    b.c.send({ t: 'toss', toss: { playerId: 'x', fromX: 0, fromY: 9, toX: 0, toY: -3, hit: true } })
    await new Promise((r) => setTimeout(r, 200))
    expect(a.c.inbox.some((m) => m.t === 'toss')).toBe(false)
    a.c.close()
    b.c.close()
  })

  it('清洗龟龟阶位，只转发白名单范围', async () => {
    server = await startServer({ host: '127.0.0.1', port: 0, dataDir: null, staticDir: null })
    const a = await join(server.port, 'Alice')
    const b = await join(server.port, 'Bob')
    b.c.send({ t: 'state', state: { ...state('Bob'), shellshineTier: 4 } })
    expect((await a.c.next('state')).state.shellshineTier).toBe(4)
    b.c.send({ t: 'state', state: { ...state('Bob'), shellshineTier: 99 as never } })
    expect((await a.c.next('state')).state.shellshineTier).toBe(0)
    a.c.close()
    b.c.close()
  })

  it('Ripple Burst 仍只算一次投币，并要求五次普通投币后才再次转发', async () => {
    server = await startServer({ host: '127.0.0.1', port: 0, dataDir: null, staticDir: null })
    const a = await join(server.port, 'Alice')
    const b = await join(server.port, 'Bob')
    b.c.send({ t: 'state', state: { ...state('Bob', 0, GAME.walkway.plazaMinY), shellshineTier: 5 } })
    await a.c.next('state')

    const sendToss = async (flourish?: 'ripple_burst') => {
      b.c.send({
        t: 'toss',
        toss: {
          playerId: 'ignored',
          fromX: 0,
          fromY: GAME.walkway.plazaMinY,
          toX: 0,
          toY: -3.4,
          hit: false,
          ...(flourish ? { flourish } : {}),
        },
      })
      return a.c.next('toss')
    }

    const first = await sendToss('ripple_burst')
    expect(first.toss.flourish).toBe('ripple_burst')
    expect((await a.c.next('stats', (m) => m.stats.todayCoins === 1)).stats.todayCoins).toBe(1)

    await new Promise((r) => setTimeout(r, GAME.toss.cooldownMs - 200))
    expect((await sendToss('ripple_burst')).toss.flourish).toBeUndefined()
    for (let i = 0; i < 4; i++) {
      await new Promise((r) => setTimeout(r, GAME.toss.cooldownMs - 200))
      expect((await sendToss()).toss.flourish).toBeUndefined()
    }
    await new Promise((r) => setTimeout(r, 2400))
    expect((await sendToss('ripple_burst')).toss.flourish).toBe('ripple_burst')
    expect((await a.c.next('stats', (m) => m.stats.todayCoins === 7)).stats.todayCoins).toBe(7)
    a.c.close()
    b.c.close()
  }, 15_000)
})
