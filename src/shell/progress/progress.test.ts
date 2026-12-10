import { describe, expect, it } from 'vitest'
import type { ProgressEvent } from '../../db/db'
import { levelFor, statsBySkill } from './progress'

describe('progress', () => {
  it('levels from targets met', () => {
    expect(levelFor(0)).toBe(0)
    expect(levelFor(1)).toBe(1)
    expect(levelFor(5)).toBe(2)
    expect(levelFor(100)).toBe(5)
  })

  it('groups events by skill', () => {
    const ev = (met: boolean, at: number): ProgressEvent => ({ at, branch: 'pitch', skill: 'accuracy', drill: 'x', value: 10, unit: 'cents', met })
    const s = statsBySkill([ev(true, 1), ev(false, 5), ev(true, 3)])['pitch/accuracy']
    expect(s).toEqual({ attempts: 3, met: 2, level: 1, lastAt: 5 })
  })
})
