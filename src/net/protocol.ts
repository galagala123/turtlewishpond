/**
 * 多人同步协议。只同步：临时 ID、昵称、坐标、朝向、当前动作、投币事件、预设表情。
 * 愿望文字永远不进入协议。
 */
import type { EmoteId } from '../content/emotes'
import type { ShellshineTier } from '../progression/shellshine'
import type { ThemeId } from '../themes/ids'

export type Action = 'idle' | 'walk' | 'toss' | 'wish' | 'sit'
export type Facing = 1 | -1
export type TossFlourish = 'ripple_burst'

export interface PlayerState {
  id: string
  nickname: string
  x: number
  y: number
  facing: Facing
  action: Action
  /** 只同步粗粒度装饰阶位，不同步本地累计次数 */
  shellshineTier?: ShellshineTier
}

export interface TossEvent {
  playerId: string
  /** 出手点与落点（场景坐标），由投币方计算，所有人播放同一条轨迹；服务端会重新判定 hit */
  fromX: number
  fromY: number
  toX: number
  toY: number
  hit: boolean
  /** 可选的纯表现特技；仍然只代表一个真实投币 */
  flourish?: TossFlourish
}

export function sanitizeShellshineTier(value: unknown): ShellshineTier {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 5
    ? value as ShellshineTier
    : 0
}

export function sanitizeTossFlourish(value: unknown): TossFlourish | undefined {
  return value === 'ripple_burst' ? value : undefined
}

export interface ServerStats {
  /** 当前房间在线人数 */
  online: number
  /** 所有房间合计在线人数 */
  onlineTotal: number
  /** 今日（按配置时区的自然日）所有房间的投币总数 */
  todayCoins: number
}

export interface RoomInfo {
  id: string
  theme: ThemeId
  online: number
  max: number
}

export type ClientMessage =
  /** 进入：theme 是想进的主题；roomId 是地址栏里的房间，有空位就进，否则由服务端分配 */
  | { t: 'hello'; state: PlayerState; theme?: ThemeId; roomId?: string }
  | { t: 'state'; state: PlayerState }
  | { t: 'toss'; toss: TossEvent }
  | { t: 'emote'; playerId: string; emote: EmoteId }
  /** 切换到同主题的另一个房间 */
  | { t: 'switch'; roomId: string }
  | { t: 'bye'; playerId: string }

export type ServerMessage =
  /** 进入或切换成功：实际所在房间、服务端确认的自己的 ID、房间里其他人 */
  | { t: 'welcome'; roomId: string; theme: ThemeId; selfId?: string; players: PlayerState[] }
  | { t: 'join'; state: PlayerState }
  | { t: 'state'; state: PlayerState }
  | { t: 'leave'; playerId: string }
  | { t: 'toss'; toss: TossEvent }
  | { t: 'emote'; playerId: string; emote: EmoteId }
  | { t: 'stats'; stats: ServerStats }
  | { t: 'rooms'; rooms: RoomInfo[] }
  /** 切换失败等提示，code 由前端翻译成文案 */
  | { t: 'notice'; code: 'room_full' | 'room_missing' }
