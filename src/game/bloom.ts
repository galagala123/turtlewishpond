import { GAME } from '../config/game'

/** Safe water points, outside the island, mirrored for players on either bank. */
export function bloomTargets(side: 'front' | 'back'): { x: number; y: number }[] {
  return [-4.4, 0, 4.4].map((x) => ({ x, y: side === 'front' ? -2.6 : -10.4 }))
}

export function collectBloom(mask: number, index: number): { mask: number; count: number; complete: boolean } {
  if (!Number.isInteger(index) || index < 0 || index > 2) return { mask, count: 0, complete: false }
  const next = (mask | (1 << index)) & 7
  return { mask: next, count: [0, 1, 2].filter((i) => next & (1 << i)).length, complete: next === 7 }
}

export function bloomAt(x: number, y: number): number {
  for (const side of ['front', 'back'] as const) {
    const index = bloomTargets(side).findIndex((p) => Math.hypot(x - p.x, y - p.y) < GAME.bloom.targetRadius)
    if (index >= 0) return index
  }
  return -1
}
