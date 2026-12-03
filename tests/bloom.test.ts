import { describe, expect, it } from 'vitest'
import { bloomAt, bloomTargets, collectBloom } from '../src/game/bloom'
import { GAME } from '../src/config/game'

describe('bloom interaction', () => {
  it('places both banks targets in the water outside the island', () => {
    for (const side of ['front', 'back'] as const) {
      bloomTargets(side).forEach((p, index) => {
        expect(bloomAt(p.x, p.y)).toBe(index)
        expect(Math.hypot(p.x - GAME.scene.island.x, p.y - GAME.scene.island.y))
          .toBeGreaterThan(GAME.scene.island.radius + GAME.bloom.targetRadius)
        expect(p.y).toBeGreaterThan(GAME.toss.water.minY)
        expect(p.y).toBeLessThan(GAME.toss.water.maxY)
      })
    }
    expect(bloomAt(12, -1)).toBe(-1)
  })

  it('requires three distinct pads; repeat hits never double-count', () => {
    const first = collectBloom(0, 1)
    expect(first).toEqual({ mask: 2, count: 1, complete: false })
    expect(collectBloom(first.mask, 1)).toEqual(first)
    expect(collectBloom(collectBloom(first.mask, 0).mask, 2))
      .toEqual({ mask: 7, count: 3, complete: true })
  })
})
