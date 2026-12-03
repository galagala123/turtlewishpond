import type { ThemeId } from './ids'

export interface ThemeAtmosphere {
  subtitle: string
  accent: number
  skyFill: number
  groundFill: number
  sunColor: number
  sunIntensity: number
  ambientIntensity: number
  fillColor: number
  fillIntensity: number
  propTint: number
  waterReflection: number
  waterGlow: number
  exposure: number
  particleCount: number
}

export const ATMOSPHERES: Record<ThemeId, ThemeAtmosphere> = {
  garden: {
    subtitle: 'Cherryblossom Dawn', accent: 0xffc9a4,
    skyFill: 0xffe9e0, groundFill: 0x85977b, sunColor: 0xffd2a2,
    sunIntensity: 2.05, ambientIntensity: 1.45, fillColor: 0xffeaf2, fillIntensity: 0.8,
    propTint: 0xffe5de, waterReflection: 0xffd2bc, waterGlow: 0.03,
    exposure: 0.96, particleCount: 72,
  },
  fountain: {
    subtitle: 'Golden Hour Festival', accent: 0xffcf75,
    skyFill: 0xf0d9ef, groundFill: 0x9c7486, sunColor: 0xffb266,
    sunIntensity: 1.9, ambientIntensity: 1.3, fillColor: 0xe4e3ff, fillIntensity: 0.85,
    propTint: 0xffdacb, waterReflection: 0xffb888, waterGlow: 0.05,
    exposure: 0.97, particleCount: 64,
  },
  tropical: {
    subtitle: 'Moonlit Cascade', accent: 0x8effe3,
    skyFill: 0x8db9ee, groundFill: 0x285b67, sunColor: 0xb9dcff,
    sunIntensity: 1.0, ambientIntensity: 1.15, fillColor: 0x81dace, fillIntensity: 0.65,
    propTint: 0xa3c6dc, waterReflection: 0x6dbaf5, waterGlow: 0.25,
    exposure: 0.9, particleCount: 140,
  },
}
