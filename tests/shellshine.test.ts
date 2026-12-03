import { describe, expect, it } from 'vitest'
import { GAME } from '../src/config/game'
import {
  completeShellshineToss,
  initialShellshine,
  progressToNext,
  rankFor,
  rippleReady,
  sanitizeShellshine,
  spendRippleCharge,
} from '../src/progression/shellshine'

describe('Shellshine progression', () => {
  it.each([
    [0, 0], [4, 0], [5, 1], [14, 1], [15, 2], [29, 2],
    [30, 3], [59, 3], [60, 4], [99, 4], [100, 5], [9999, 5],
  ])('maps %i shine to tier %i', (shine, tier) => {
    expect(rankFor(shine).tier).toBe(tier)
  })

  it('reports progress relative to the current rank', () => {
    expect(progressToNext(12)).toMatchObject({ current: 7, target: 10, remaining: 3 })
    expect(progressToNext(100)).toMatchObject({ current: 1, target: 1, remaining: 0, next: null })
  })

  it('sanitizes invalid records and migrates missing schemas from the same-day seed', () => {
    expect(sanitizeShellshine(null, 8)).toEqual(initialShellshine(8))
    expect(sanitizeShellshine({ schema: 99, lifetimeShine: 80 }, 3)).toEqual(initialShellshine(3))
    expect(sanitizeShellshine({ schema: 1, lifetimeShine: -5, rippleCharge: 99 })).toEqual({
      schema: 1,
      lifetimeShine: 0,
      rippleCharge: 0,
    })
    expect(sanitizeShellshine({ schema: 1, lifetimeShine: 31, rippleCharge: 99 }).rippleCharge)
      .toBe(GAME.shellshine.skillChargeTosses)
  })

  it('unlocks ready, spends once, and recharges with five normal tosses', () => {
    let p = initialShellshine(29)
    p = completeShellshineToss(p, false)
    expect(rippleReady(p)).toBe(true)
    p = spendRippleCharge(p)
    expect(p.rippleCharge).toBe(0)
    p = completeShellshineToss(p, true)
    expect(p.rippleCharge).toBe(0)
    for (let i = 0; i < 4; i++) p = completeShellshineToss(p, false)
    expect(rippleReady(p)).toBe(false)
    p = completeShellshineToss(p, false)
    expect(rippleReady(p)).toBe(true)
  })
})

