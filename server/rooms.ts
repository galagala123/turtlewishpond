/**
 * 房间管理（不涉及网络，便于测试）。
 *
 * - 每个主题一组房间，房间 ID 为 <主题>-<编号>；
 * - 新玩家进入该主题里编号最小、还有空位的房间，全满时新开一个（取最小的空闲编号）；
 * - 地址栏里指定的房间存在且没满时优先进它；不存在的房间号不会被凭空创建；
 * - 空房间超过 ttl 后回收，每个主题的 1 号房间永远保留。
 */
import { parseRoomId, roomIdOf, THEME_IDS, type ThemeId } from '../src/themes/ids'
import type { RoomInfo } from '../src/net/protocol'

interface Room {
  id: string
  theme: ThemeId
  n: number
  members: Set<string>
  emptySince: number | null
}

export interface RoomManagerOptions {
  max: number
  ttlMs: number
  now?: () => number
}

export class RoomManager {
  private rooms = new Map<string, Room>()
  private where = new Map<string, string>()
  private now: () => number

  constructor(private opts: RoomManagerOptions) {
    this.now = opts.now ?? Date.now
    for (const theme of THEME_IDS) this.create(theme, 1)
  }

  private create(theme: ThemeId, n: number): Room {
    const room: Room = { id: roomIdOf(theme, n), theme, n, members: new Set(), emptySince: this.now() }
    this.rooms.set(room.id, room)
    return room
  }

  private hasSpace(r: Room): boolean {
    return r.members.size < this.opts.max
  }

  /** 为新玩家挑一个房间（不会加入，需再调用 join） */
  assign(theme: ThemeId, requested?: string): string {
    if (requested) {
      const r = this.rooms.get(requested)
      if (r && r.theme === theme && this.hasSpace(r)) return r.id
    }
    const ofTheme = [...this.rooms.values()].filter((r) => r.theme === theme).sort((a, b) => a.n - b.n)
    const open = ofTheme.find((r) => this.hasSpace(r))
    if (open) return open.id
    const used = new Set(ofTheme.map((r) => r.n))
    let n = 1
    while (used.has(n)) n++
    return this.create(theme, n).id
  }

  /** 能否切换进某个房间 */
  canJoin(roomId: string): 'ok' | 'room_full' | 'room_missing' {
    const r = this.rooms.get(roomId)
    if (!r) return 'room_missing'
    return this.hasSpace(r) ? 'ok' : 'room_full'
  }

  /** 加入房间（会先离开原来的房间），返回原房间 ID */
  join(roomId: string, playerId: string): string | null {
    const prev = this.leave(playerId)
    const r = this.rooms.get(roomId)
    if (!r) throw new Error(`room ${roomId} does not exist`)
    r.members.add(playerId)
    r.emptySince = null
    this.where.set(playerId, roomId)
    return prev
  }

  /** 离开当前房间，返回离开的房间 ID */
  leave(playerId: string): string | null {
    const id = this.where.get(playerId)
    if (!id) return null
    this.where.delete(playerId)
    const r = this.rooms.get(id)
    if (r) {
      r.members.delete(playerId)
      if (r.members.size === 0) r.emptySince = this.now()
    }
    return id
  }

  roomOf(playerId: string): string | null {
    return this.where.get(playerId) ?? null
  }

  themeOf(roomId: string): ThemeId | null {
    return this.rooms.get(roomId)?.theme ?? parseRoomId(roomId)?.theme ?? null
  }

  members(roomId: string): string[] {
    return [...(this.rooms.get(roomId)?.members ?? [])]
  }

  online(roomId: string): number {
    return this.rooms.get(roomId)?.members.size ?? 0
  }

  get total(): number {
    return this.where.size
  }

  /** 回收空置超时的房间，返回是否有变化 */
  sweep(): boolean {
    let changed = false
    const now = this.now()
    for (const r of this.rooms.values()) {
      if (r.n !== 1 && r.members.size === 0 && r.emptySince !== null && now - r.emptySince >= this.opts.ttlMs) {
        this.rooms.delete(r.id)
        changed = true
      }
    }
    return changed
  }

  list(): RoomInfo[] {
    return [...this.rooms.values()]
      .sort((a, b) => (a.theme === b.theme ? a.n - b.n : THEME_IDS.indexOf(a.theme) - THEME_IDS.indexOf(b.theme)))
      .map((r) => ({ id: r.id, theme: r.theme, online: r.members.size, max: this.opts.max }))
  }
}
