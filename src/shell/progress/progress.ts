import { db, type ProgressEvent } from '../../db/db'

/**
 * Drills call this to log one objective result.
 * Example: recordResult({ branch: 'pitch', skill: 'accuracy', drill: 'hear-it-sing-it', value: 12, unit: 'cents', met: true })
 */
export async function recordResult(e: Omit<ProgressEvent, 'id' | 'at'>): Promise<void> {
  await db.progress.add({ ...e, at: Date.now() })
}

export interface SkillStats {
  attempts: number
  met: number
  /** 0–5, from how many times the objective target has been met. */
  level: number
  lastAt?: number
}

/** Level thresholds: targets met 1, 5, 15, 40, 100 times. */
const LEVELS = [1, 5, 15, 40, 100]

export function levelFor(metCount: number): number {
  return LEVELS.filter((n) => metCount >= n).length
}

export function statsBySkill(events: ProgressEvent[]): Record<string, SkillStats> {
  const out: Record<string, SkillStats> = {}
  for (const e of events) {
    const key = `${e.branch}/${e.skill}`
    const s = (out[key] ??= { attempts: 0, met: 0, level: 0 })
    s.attempts++
    if (e.met) s.met++
    s.lastAt = Math.max(s.lastAt ?? 0, e.at)
  }
  for (const s of Object.values(out)) s.level = levelFor(s.met)
  return out
}
