import { load, save } from '../storage'
import { initialShellshine, sanitizeShellshine, type ShellshineProgress } from './shellshine'

const KEY = 'progression.v1'

/** `null` fallback lets us distinguish a missing record from a valid zero-valued record. */
export function loadShellshine(seedFromToday: number): ShellshineProgress {
  const raw = load<unknown | null>(KEY, null)
  const progress = raw === null ? initialShellshine(seedFromToday) : sanitizeShellshine(raw)
  save(KEY, progress)
  return progress
}

export function saveShellshine(progress: ShellshineProgress): void {
  save(KEY, progress)
}

