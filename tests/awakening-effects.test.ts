import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { Effects } from '../src/game/effects'
import type { GameTextures } from '../src/game/assets'
import { GAME } from '../src/config/game'

const textures = { scene: { ripple: { tex: new THREE.Texture() } } } as unknown as GameTextures

describe('awakening effects', () => {
  it('keeps enhanced afterimages on a single landing callback and releases the flight', () => {
    const effects = new Effects(textures)
    const landed = vi.fn()
    effects.throwCoin(new THREE.Vector3(0, 1, 1), new THREE.Vector3(0, 0, -3), {
      tier: 5, flourish: 'ripple_burst', reducedMotion: false,
    }, landed)
    expect(effects.root.children.length).toBeGreaterThan(1)
    effects.update(GAME.toss.flightMs)
    effects.update(GAME.toss.flightMs)
    expect(landed).toHaveBeenCalledTimes(1)
    expect(effects.root.children).toHaveLength(0)
  })

  it('bounds the flower tide to one scene and clears it after its duration', () => {
    const effects = new Effects(textures)
    effects.awakenPond(false)
    effects.awakenPond(false)
    expect(effects.root.children).toHaveLength(1)
    expect(effects.root.children[0].children).toHaveLength(GAME.bloom.finaleFlowers)
    effects.update(GAME.bloom.finaleDurationMs + 1)
    expect(effects.root.children).toHaveLength(0)
  })

  it('shows a static, fully visible flower tide with reduced effects', () => {
    const effects = new Effects(textures)
    effects.awakenPond(true)
    effects.update(1)
    const flowers = effects.root.children[0].children
    expect(flowers.every((f) => f.visible)).toBe(true)
    expect(new Set(flowers.map((f) => f.scale.x)).size).toBe(1)
  })

  it('removes moving trails and afterimages immediately when reduced effects is enabled', () => {
    const effects = new Effects(textures)
    const landed = vi.fn()
    effects.throwCoin(new THREE.Vector3(), new THREE.Vector3(0, 0, -3), {
      tier: 5, flourish: 'ripple_burst', reducedMotion: false,
    }, landed)
    effects.setReducedMotion(true)
    expect(effects.root.children).toHaveLength(1)
    effects.update(GAME.toss.flightMs)
    expect(landed).toHaveBeenCalledTimes(1)
  })
})
