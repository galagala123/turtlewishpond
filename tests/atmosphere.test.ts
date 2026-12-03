import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Atmosphere } from '../src/game/atmosphere'
import { THEME_IDS } from '../src/themes/ids'

describe('map ambience', () => {
  it.each(THEME_IDS)('%s uses bounded geometry without extra dynamic lights', (theme) => {
    const atmosphere = new Atmosphere(theme)
    let lights = 0
    atmosphere.root.traverse((node) => { if (node instanceof THREE.Light) lights++ })
    expect(lights).toBe(0)
    expect(atmosphere.root.children.length).toBeLessThan(40)
    atmosphere.update(1000)
    atmosphere.celebrate()
    atmosphere.update(100)
  })

  it.each(THEME_IDS)('%s freezes ambient motion and hides motes under reduced motion', (theme) => {
    const atmosphere = new Atmosphere(theme)
    atmosphere.update(1000)
    atmosphere.setReducedMotion(true)
    const motes = atmosphere.root.children.find((node) => node instanceof THREE.Points) as THREE.Points
    const before = Array.from(motes.geometry.getAttribute('position').array)
    atmosphere.update(5000)
    expect(Array.from(motes.geometry.getAttribute('position').array)).toEqual(before)
    expect(motes.visible).toBe(false)
  })
})
