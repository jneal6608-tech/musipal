import { useLiveQuery } from 'dexie-react-hooks'
import { db, type DrillState } from '../db/db'

/**
 * Auto difficulty. A success nudges the level up a little (+0.25), a miss
 * brings it down more (-1). Those two sizes balance exactly when you
 * succeed about 80% of the time, which is the sweet spot for learning.
 */
export const UP = 0.25
export const DOWN = 1

export function nextLevel(level: number, success: boolean, max: number): number {
  return Math.max(0, Math.min(max, level + (success ? UP : -DOWN)))
}

export async function recordAttempt(id: string, success: boolean, max: number, score?: number): Promise<DrillState> {
  const s = (await db.drills.get(id)) ?? { id, level: 0, attempts: 0, successes: 0, lastAt: 0 }
  const next: DrillState = {
    ...s,
    level: nextLevel(s.level, success, max),
    attempts: s.attempts + 1,
    successes: s.successes + (success ? 1 : 0),
    best: score === undefined ? s.best : Math.max(s.best ?? -Infinity, score),
    lastAt: Date.now(),
  }
  await db.drills.put(next)
  return next
}

/** Current whole-number level for a drill, 0 until it has been played. */
export function useDrill(id: string): { level: number; state: DrillState | null } {
  const state = useLiveQuery(async () => (await db.drills.get(id)) ?? null, [id], null)
  return { level: Math.floor(state?.level ?? 0), state }
}

export async function setLevel(id: string, level: number): Promise<void> {
  const s = (await db.drills.get(id)) ?? { id, level: 0, attempts: 0, successes: 0, lastAt: 0 }
  await db.drills.put({ ...s, level })
}
