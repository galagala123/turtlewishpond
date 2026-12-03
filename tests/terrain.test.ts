import { describe, expect, it } from 'vitest'
import { GAME } from '../src/config/game'
import { groundY, isWalkable, nearestWalkable, route, tossSide } from '../src/game/terrain'

const W = GAME.walkway
const B = GAME.scene.bridge
const D = GAME.scene.pondDepth

describe('terrain', () => {
  it('广场、桥、对岸可走，水面不可走', () => {
    expect(isWalkable(0, 5)).toBe(true)
    expect(isWalkable(0, -15)).toBe(true)
    expect(isWalkable(B.x, -D / 2)).toBe(true)
    expect(isWalkable(0, -D / 2)).toBe(false)
    expect(isWalkable(B.x + B.width, -D / 2)).toBe(false)
  })

  it('桥面中间最高，两端与地面齐平', () => {
    expect(groundY(B.x, -D / 2)).toBeCloseTo(B.rise, 5)
    expect(groundY(B.x, 0)).toBeCloseTo(0, 5)
    expect(groundY(B.x, -D)).toBeCloseTo(0, 5)
    expect(groundY(0, 5)).toBe(0)
  })

  it('点水面时落到最近的可走位置', () => {
    const p = nearestWalkable(-6, -1)
    expect(p.y).toBeCloseTo(W.plazaMinY, 5)
    const q = nearestWalkable(-6, -12.9)
    expect(q.y).toBeCloseTo(W.farMaxY, 5)
    const r = nearestWalkable(B.x + 0.2, -6)
    expect(isWalkable(r.x, r.y)).toBe(true)
    expect(Math.abs(r.x - B.x)).toBeLessThan(B.width / 2)
  })

  it('从广场去对岸要经过桥', () => {
    const path = route({ x: -10, y: 5 }, { x: -10, y: -15 })
    expect(path.length).toBe(3)
    expect(path[0].x).toBeCloseTo(B.x)
    expect(path[1].x).toBeCloseTo(B.x)
    expect(path[2]).toEqual({ x: -10, y: -15 })
    // 每一段的中点都可走（直线段不穿过水面）
    const pts = [{ x: -10, y: 5 }, ...path]
    for (let i = 0; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2
      const my = (pts[i].y + pts[i + 1].y) / 2
      expect(isWalkable(mx, my)).toBe(true)
    }
  })

  it('同一岸直接走过去', () => {
    expect(route({ x: -10, y: 5 }, { x: 10, y: 8 })).toEqual([{ x: 10, y: 8 }])
  })

  it('投币区：两岸栏杆边和桥上', () => {
    expect(tossSide(0, W.plazaMinY)).toBe('front')
    expect(tossSide(0, W.plazaMinY + GAME.toss.zoneDepth + 0.1)).toBe(null)
    expect(tossSide(0, W.farMaxY)).toBe('back')
    expect(tossSide(B.x, -2)).toBe('front')
    expect(tossSide(B.x, -11)).toBe('back')
  })
})

describe('桥口辅助', () => {
  it('在桥口附近往池塘走会被引向桥中线', async () => {
    const { steerToBridge } = await import('../src/game/terrain')
    const p = steerToBridge(B.x - 2, W.plazaMinY, -1, 0.1)
    expect(p && p.x).toBeCloseTo(B.x - 1.9)
    expect(steerToBridge(B.x - GAME.scene.bridgeAssist - 1, W.plazaMinY, -1, 0.1)).toBe(null)
    expect(steerToBridge(B.x - 2, W.plazaMinY, 1, 0.1)).toBe(null)
    const q = steerToBridge(B.x + 1, W.farMaxY, 1, 0.1)
    expect(q && q.x).toBeCloseTo(B.x + 0.9)
  })
})
