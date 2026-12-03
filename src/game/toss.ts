import { GAME } from '../config/game'
import { tossSide } from './terrain'

const T = GAME.toss
const ISLAND = GAME.scene.island

/** 瞄准点：赑屃朝向投币者一侧的水面 */
export function aimFor(side: 'front' | 'back'): { x: number; y: number } {
  return { x: ISLAND.x, y: ISLAND.y + (side === 'front' ? T.aimGap : -T.aimGap) }
}

function gaussian(rand: () => number): number {
  // Box–Muller
  const u = Math.max(rand(), 1e-9)
  const v = rand()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

/** 落在任一侧瞄准点附近的椭圆内即为投中 */
export function isHit(x: number, y: number): boolean {
  return (['front', 'back'] as const).some((side) => {
    const a = aimFor(side)
    return Math.hypot(x - a.x, (y - a.y) / T.ySquash) <= T.hitRadius
  })
}

/** 根据出手位置随机一个落点，并判定是否投中。落点总在水面上，不会落到小岛上 */
export function rollLanding(fromX: number, fromY: number, rand: () => number = Math.random) {
  const aim = aimFor(tossSide(fromX, fromY) ?? 'front')
  const bias = (fromX - aim.x) * T.sideBias
  let x = aim.x + bias + gaussian(rand) * T.spread.x
  let y = aim.y + gaussian(rand) * T.spread.y
  // 落在岛上的推到岸边水面
  const dx = x - ISLAND.x
  const dy = y - ISLAND.y
  const d = Math.hypot(dx, dy)
  const edge = ISLAND.radius + 0.35
  if (d < edge) {
    if (d < 1e-6) y = ISLAND.y + Math.sign(aim.y - ISLAND.y) * edge
    else {
      x = ISLAND.x + (dx / d) * edge
      y = ISLAND.y + (dy / d) * edge
    }
  }
  x = Math.min(T.water.maxX, Math.max(T.water.minX, x))
  y = Math.min(T.water.maxY, Math.max(T.water.minY, y))
  return { x, y, hit: isHit(x, y) }
}

export function canTossAt(x: number, y: number): boolean {
  return tossSide(x, y) !== null
}
