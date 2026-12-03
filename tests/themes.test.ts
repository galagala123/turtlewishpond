import { describe, expect, it } from 'vitest'
import { REGIONS } from '../src/config/region'
import { defaultThemeFor, isThemeReady, THEMES, themeOfRoom } from '../src/themes'

describe('themes', () => {
  it('房间名前缀决定主题，未知前缀按 garden', () => {
    expect(themeOfRoom('fountain-3')).toBe('fountain')
    expect(themeOfRoom('tropical-1')).toBe('tropical')
    expect(themeOfRoom('garden-2')).toBe('garden')
    expect(themeOfRoom('1')).toBe('garden')
    expect(themeOfRoom('fountain-0')).toBe('garden')
    expect(themeOfRoom('maru-1')).toBe('garden')
  })

  it('每个地区都有默认主题', () => {
    // fountain、tropical 的素材还没到，先退回 garden
    expect(defaultThemeFor('EU')).toBe(isThemeReady('fountain') ? 'fountain' : 'garden')
    expect(defaultThemeFor('SG')).toBe(isThemeReady('tropical') ? 'tropical' : 'garden')
    expect(defaultThemeFor('CN')).toBe('garden')
    for (const r of Object.keys(REGIONS)) expect(THEMES[defaultThemeFor(r as never)]).toBeTruthy()
  })

  it('garden 主题素材齐全', () => {
    expect(isThemeReady('garden')).toBe(true)
  })

  it('光晕位置在画面内', () => {
    for (const t of Object.values(THEMES)) for (const [u, v] of t.glowSpots) expect(u >= 0 && u <= 1 && v >= 0 && v <= 1).toBe(true)
  })
})
