import { describe, expect, it } from 'vitest'
import { GAME } from '../src/config/game'
import { aimFor, canTossAt, isHit, rollLanding } from '../src/game/toss'

const W = GAME.walkway
const I = GAME.scene.island

describe('toss', () => {
  it('两侧瞄准点必中，远处不中', () => {
    for (const side of ['front', 'back'] as const) {
      const a = aimFor(side)
      expect(isHit(a.x, a.y)).toBe(true)
    }
    expect(isHit(GAME.toss.hitRadius + 1, aimFor('front').y)).toBe(false)
  })

  it('落点始终在水面范围内，且不落在小岛上', () => {
    const T = GAME.toss.water
    for (let i = 0; i < 3000; i++) {
      const fromX = W.minX + Math.random() * (W.maxX - W.minX)
      const fromY = Math.random() < 0.5 ? W.plazaMinY : W.farMaxY
      const l = rollLanding(fromX, fromY)
      expect(l.x).toBeGreaterThanOrEqual(T.minX)
      expect(l.x).toBeLessThanOrEqual(T.maxX)
      expect(l.y).toBeGreaterThanOrEqual(T.minY)
      expect(l.y).toBeLessThanOrEqual(T.maxY)
      expect(Math.hypot(l.x - I.x, l.y - I.y)).toBeGreaterThan(I.radius)
    }
  })

  it('从对岸投币，落点在赑屃后方', () => {
    let behind = 0
    for (let i = 0; i < 500; i++) if (rollLanding(0, W.farMaxY).y < I.y) behind++
    expect(behind / 500).toBeGreaterThan(0.9)
  })

  it('站在正前方的投中率在合理区间', () => {
    let hits = 0
    const n = 5000
    for (let i = 0; i < n; i++) if (rollLanding(0, W.plazaMinY).hit) hits++
    expect(hits / n).toBeGreaterThan(0.25)
    expect(hits / n).toBeLessThan(0.75)
  })

  it('只有栏杆边和桥上能投币，广场深处不行', () => {
    expect(canTossAt(0, W.plazaMinY)).toBe(true)
    expect(canTossAt(0, W.plazaMaxY)).toBe(false)
    expect(canTossAt(0, W.farMaxY)).toBe(true)
    expect(canTossAt(0, W.farMinY)).toBe(false)
  })
})
