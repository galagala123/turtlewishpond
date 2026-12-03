import { GAME } from '../config/game'

export type ShellshineTier = 0 | 1 | 2 | 3 | 4 | 5

export interface ShellshineRank {
  tier: ShellshineTier
  id: 'plain' | 'glimmer' | 'streak' | 'ripple' | 'radiant' | 'star'
  label: string
  threshold: number
}

export interface ShellshineProgress {
  schema: 1
  lifetimeShine: number
  rippleCharge: number
}

const ids = ['plain', 'glimmer', 'streak', 'ripple', 'radiant', 'star'] as const
const labels = ['Plain Shell', 'Glimmer', 'Streak', 'Ripple', 'Radiant', 'Star Shell'] as const

export const SHELLSHINE_RANKS: readonly ShellshineRank[] = GAME.shellshine.ranks.map((threshold, tier) => ({
  tier: tier as ShellshineTier,
  id: ids[tier],
  label: labels[tier],
  threshold,
}))

function safeInt(value: unknown, fallback: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(0, Math.floor(value)))
    : fallback
}

export function initialShellshine(seed = 0): ShellshineProgress {
  const lifetimeShine = safeInt(seed, 0, GAME.shellshine.maxStoredShine)
  return {
    schema: GAME.shellshine.storageSchema,
    lifetimeShine,
    rippleCharge: lifetimeShine >= GAME.shellshine.skillUnlock ? GAME.shellshine.skillChargeTosses : 0,
  }
}

/** 读取不可信的 localStorage 数据；错误 schema 回退到一次性迁移种子。 */
export function sanitizeShellshine(raw: unknown, seed = 0): ShellshineProgress {
  if (!raw || typeof raw !== 'object' || (raw as { schema?: unknown }).schema !== GAME.shellshine.storageSchema) {
    return initialShellshine(seed)
  }
  const value = raw as { lifetimeShine?: unknown; rippleCharge?: unknown }
  const lifetimeShine = safeInt(value.lifetimeShine, 0, GAME.shellshine.maxStoredShine)
  const rippleCharge = lifetimeShine < GAME.shellshine.skillUnlock
    ? 0
    : safeInt(value.rippleCharge, GAME.shellshine.skillChargeTosses, GAME.shellshine.skillChargeTosses)
  return { schema: GAME.shellshine.storageSchema, lifetimeShine, rippleCharge }
}

export function rankFor(total: number): ShellshineRank {
  const safe = safeInt(total, 0, GAME.shellshine.maxStoredShine)
  for (let i = SHELLSHINE_RANKS.length - 1; i >= 0; i--) {
    if (safe >= SHELLSHINE_RANKS[i].threshold) return SHELLSHINE_RANKS[i]
  }
  return SHELLSHINE_RANKS[0]
}

export function progressToNext(total: number): {
  rank: ShellshineRank
  next: ShellshineRank | null
  current: number
  target: number
  remaining: number
} {
  const safe = safeInt(total, 0, GAME.shellshine.maxStoredShine)
  const rank = rankFor(safe)
  const next = SHELLSHINE_RANKS[rank.tier + 1] ?? null
  if (!next) return { rank, next: null, current: 1, target: 1, remaining: 0 }
  return {
    rank,
    next,
    current: safe - rank.threshold,
    target: next.threshold - rank.threshold,
    remaining: next.threshold - safe,
  }
}

/** 硬币落水后唯一的成长入口。增强投币本身不会给技能充能。 */
export function completeShellshineToss(progress: ShellshineProgress, enhanced: boolean): ShellshineProgress {
  const before = progress.lifetimeShine
  const lifetimeShine = Math.min(GAME.shellshine.maxStoredShine, before + 1)
  let rippleCharge = progress.rippleCharge
  if (before < GAME.shellshine.skillUnlock && lifetimeShine >= GAME.shellshine.skillUnlock) {
    rippleCharge = GAME.shellshine.skillChargeTosses
  } else if (lifetimeShine >= GAME.shellshine.skillUnlock && !enhanced) {
    rippleCharge = Math.min(GAME.shellshine.skillChargeTosses, rippleCharge + 1)
  }
  return { schema: GAME.shellshine.storageSchema, lifetimeShine, rippleCharge }
}

export function rippleReady(progress: ShellshineProgress): boolean {
  return progress.lifetimeShine >= GAME.shellshine.skillUnlock
    && progress.rippleCharge >= GAME.shellshine.skillChargeTosses
}

export function spendRippleCharge(progress: ShellshineProgress): ShellshineProgress {
  return rippleReady(progress) ? { ...progress, rippleCharge: 0 } : progress
}

