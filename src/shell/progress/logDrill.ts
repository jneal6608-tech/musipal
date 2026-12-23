import type { BranchId } from '../../db/db'
import { recordAttempt } from '../difficulty'
import { recordResult } from './progress'

/** One call at the end of any objective drill: updates difficulty and the skill tree together. */
export async function logDrill(o: {
  drill: string
  branch: BranchId
  skill: string
  value: number
  unit: string
  met: boolean
  maxLevel?: number
  /** Higher-is-better score, kept as the drill's personal best. */
  score?: number
}): Promise<void> {
  await recordAttempt(o.drill, o.met, o.maxLevel ?? 8, o.score)
  await recordResult({ branch: o.branch, skill: o.skill, drill: o.drill, value: Math.round(o.value * 10) / 10, unit: o.unit, met: o.met })
}
