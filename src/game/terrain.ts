/**
 * 可行走区域：前岸广场、拱桥、对岸平台三个矩形的并集。
 * 坐标见 config/game.ts：x 向右，y 向镜头；前岸栏杆在 y = 0，对岸栏杆在 y = -pondDepth。
 */
import { GAME } from '../config/game'

const S = GAME.scene
const W = GAME.walkway
const B = S.bridge

export interface Point {
  x: number
  y: number
}

interface Rect {
  x0: number
  x1: number
  y0: number
  y1: number
}

/** 桥面可走的半宽（比桥面略窄，留出护栏） */
const BRIDGE_HALF = B.width / 2 - 0.35

const PLAZA: Rect = { x0: W.minX, x1: W.maxX, y0: W.plazaMinY, y1: W.plazaMaxY }
const FAR: Rect = { x0: W.minX, x1: W.maxX, y0: W.farMinY, y1: W.farMaxY }
// 桥两端各伸进岸上一点，与广场、平台重叠，保证连通
const BRIDGE: Rect = { x0: B.x - BRIDGE_HALF, x1: B.x + BRIDGE_HALF, y0: W.farMaxY - 0.3, y1: W.plazaMinY + 0.3 }
const RECTS = [PLAZA, BRIDGE, FAR]

/** 两端桥头：从岸上走上桥时先到这里 */
const NEAR_END: Point = { x: B.x, y: W.plazaMinY + 0.15 }
const FAR_END: Point = { x: B.x, y: W.farMaxY - 0.15 }

const inRect = (r: Rect, x: number, y: number) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function isWalkable(x: number, y: number): boolean {
  return RECTS.some((r) => inRect(r, x, y))
}

/** 地面高度：桥面是一段正弦拱，其余为 0 */
export function groundY(x: number, y: number): number {
  if (Math.abs(x - B.x) > B.width / 2 || y >= 0 || y <= -S.pondDepth) return 0
  return B.rise * Math.sin((Math.PI * -y) / S.pondDepth)
}

/**
 * 键盘/摇杆移动被栏杆挡住时调用：如果在桥口附近、正朝池塘方向走，
 * 返回往桥中线靠拢后的位置，让玩家自然"滑"进桥口。
 */
export function steerToBridge(x: number, y: number, vy: number, step: number): Point | null {
  const towardPond = (y >= W.plazaMinY - 0.01 && vy < 0) || (y <= W.farMaxY + 0.01 && vy > 0)
  if (!towardPond || Math.abs(x - B.x) > S.bridgeAssist) return null
  const dx = B.x - x
  const nx = Math.abs(dx) <= step ? B.x : x + Math.sign(dx) * step
  return { x: nx, y }
}

/** 点到水面等不可走位置时，取最近的可走点 */
export function nearestWalkable(x: number, y: number): Point {
  let best: Point = { x, y }
  let bestD = Infinity
  for (const r of RECTS) {
    const p = { x: clamp(x, r.x0, r.x1), y: clamp(y, r.y0, r.y1) }
    const d = Math.hypot(p.x - x, p.y - y)
    if (d < bestD) {
      bestD = d
      best = p
    }
  }
  return best
}

type Side = 'near' | 'bridge' | 'far'

function sideOf(p: Point): Side {
  if (p.y >= W.plazaMinY) return 'near'
  if (p.y <= W.farMaxY) return 'far'
  return 'bridge'
}

/**
 * 从 from 走到 to 的路点（不含起点）。两岸之间必须经过拱桥。
 * 三个区域都是矩形，所以每段直线都在同一个矩形内，不会穿过水面。
 */
export function route(from: Point, to: Point): Point[] {
  const a = sideOf(from)
  const b = sideOf(to)
  if (a === b) return [to]
  if (a === 'near' && b === 'far') return [NEAR_END, FAR_END, to]
  if (a === 'far' && b === 'near') return [FAR_END, NEAR_END, to]
  if (a === 'near') return [NEAR_END, to]
  if (a === 'far') return [FAR_END, to]
  // 从桥上下来
  return [b === 'near' ? NEAR_END : FAR_END, to]
}

/** 能否投币、朝哪一侧投：前岸栏杆边 / 对岸栏杆边 / 桥上（按在小岛哪一侧判断） */
export function tossSide(x: number, y: number): 'front' | 'back' | null {
  if (!isWalkable(x, y)) return null
  const d = GAME.toss.zoneDepth
  if (y >= W.plazaMinY) return y <= W.plazaMinY + d ? 'front' : null
  if (y <= W.farMaxY) return y >= W.farMaxY - d ? 'back' : null
  return y > S.island.y ? 'front' : 'back'
}
