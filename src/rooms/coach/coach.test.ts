import { describe, expect, it } from 'vitest'
import type { ProgressEvent } from '../../db/db'
import { makeBar, repeatBars } from '../booth/rhythm'
import { judgeSwitches, LOG_BOSSES } from './boss'
import { buildSession, finishedSteps, rankSkills } from './plan'
import { CARDS, choices, nextRound, review, startCard } from './spaced'

const DAY = 86400_000
const now = 1_800_000_000_000
const ev = (drill: string, branch: ProgressEvent['branch'], skill: string, met: boolean, at: number, value = 1): ProgressEvent => ({ drill, branch, skill, met, at, value, unit: '' })

describe('daily session', () => {
  const events = [
    ...Array.from({ length: 8 }, (_, i) => ev('steadiness', 'pitch', 'steadiness', i > 5, now - i * 1000)),
    ...Array.from({ length: 8 }, (_, i) => ev('simon', 'ear', 'melody-memory', true, now - i * 1000)),
  ]
  const drills = [
    { id: 'steadiness', level: 0, attempts: 8, successes: 2, lastAt: now },
    { id: 'simon', level: 6, attempts: 8, successes: 8, lastAt: now },
  ]
  it('puts the weakest measured skill first and strong ones last', () => {
    const r = rankSkills(events, drills, now, ['voice'])
    expect(r[0].id).toBe('steadiness')
    expect(r[r.length - 1].id).toBe('simon')
  })
  it('always adds up to the chosen time, in the right order, in the chosen rooms', () => {
    for (const minutes of [20, 30] as const)
      for (const dueCards of [0, 5])
        for (let d = 0; d < 60; d++) {
          const s = buildSession({ day: `d${d}`, now, minutes, events, drills, rooms: ['voice', 'studio'], dueCards })
          expect(s.steps.reduce((a, x) => a + x.minutes, 0)).toBe(minutes)
          expect(s.steps.every((x) => x.minutes > 0)).toBe(true)
          expect(s.steps.map((x) => x.stage)).toEqual(dueCards ? ['warm-up', 'comeback', 'focus', 'game', 'create'] : ['warm-up', 'focus', 'game', 'create'])
          expect(s.steps.every((x) => ['voice', 'studio', 'coach'].includes(x.room))).toBe(true)
          expect(new Set(s.steps.map((x) => x.id)).size).toBe(s.steps.length)
        }
  })
  it('is stable for one day and works with only the notebook', () => {
    const o = { day: 'x', now, minutes: 20 as const, events: [], drills: [], rooms: ['voice' as const], dueCards: 0 }
    expect(buildSession(o)).toEqual(buildSession(o))
    const n = buildSession({ ...o, rooms: ['notebook'] })
    expect(n.steps.map((s) => s.stage)).toEqual(['create'])
    expect(n.steps[0].minutes).toBe(20)
  })
  it('ticks a step when its drill reports a result afterwards', () => {
    const s = buildSession({ day: 'x', now, minutes: 20, events: [], drills: [], rooms: ['voice'], dueCards: 0 })
    expect(finishedSteps(s, [], []).some(Boolean)).toBe(false)
    expect(finishedSteps(s, [], [{ id: s.steps[1].id, lastAt: now + 5 }])[1]).toBe(true)
    expect(finishedSteps(s, [], [{ id: s.steps[1].id, lastAt: now - 5 }])[1]).toBe(false)
  })
})

describe('spaced comeback', () => {
  it('spreads out after correct answers and returns tomorrow after a miss', () => {
    let i = startCard(CARDS[0], now)
    const gaps: number[] = []
    for (let k = 0; k < 5; k++) {
      i = review(i, true, i.due)
      gaps.push(Math.round((i.due - i.lastAt) / DAY))
    }
    expect(gaps).toEqual([1, 3, 7, 16, 35])
    expect(Math.round((review(i, false, now).due - now) / DAY)).toBe(1)
  })
  it('brings back due cards before new ones, and limits new ones', () => {
    const items = CARDS.slice(0, 6).map((c, k) => ({ ...startCard(c, now), due: k < 3 ? now - k * DAY : now + DAY }))
    const r = nextRound(items, now)
    expect(r.due.map((c) => c.id)).toEqual([CARDS[2].id, CARDS[1].id, CARDS[0].id])
    expect(r.fresh).toHaveLength(4)
    expect(nextRound([], now).due).toHaveLength(0)
  })
  it('offers four different answers from one group, with the right one in', () => {
    for (const c of CARDS) {
      const x = choices(c, new Set())
      expect(new Set(x.map((y) => y.label)).size).toBe(4)
      expect(x).toContain(c)
      expect(x.every((y) => y.group === c.group)).toBe(true)
    }
  })
})

describe('boss challenges', () => {
  const three = [...repeatBars(makeBar('straight'), 5, 0), ...repeatBars(makeBar('offbeat'), 5, 5), ...repeatBars([0, 0.75, 1.75, 2.25, 3.25], 6, 10)]
  it('passes 16 bars with two real switches in time', () => expect(judgeSwitches(three, 90, [5, 10]).passed).toBe(true))
  it('fails when the flow never changes', () => {
    const r = judgeSwitches(repeatBars(makeBar('straight'), 16), 90, [5, 10])
    expect(r.switches.some((s) => s.ok)).toBe(false)
    expect(r.passed).toBe(false)
  })
  it('natural variation inside one flow is not a switch', () => {
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    let fooled = 0
    for (let n = 0; n < 200; n++) {
      const x = Array.from({ length: 16 }, (_, b) => [...[0, 0.75, 1.5, 2, 2.75, 3.5].filter(() => rnd() > 0.15), Math.floor(rnd() * 16) / 4].map((p) => p + b * 4)).flat()
      if (judgeSwitches(x, 90, [5, 10]).switches.every((s) => s.ok)) fooled++
    }
    expect(fooled).toBeLessThan(4)
  })
  it('fails random timing at any tempo', () => {
    for (const bpm of [70, 90, 140, 170]) {
      let seed = 1
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      const r = judgeSwitches(Array.from({ length: 200 }, () => rnd() * 64), bpm, [5, 10])
      expect(r.inPocket).toBeLessThan(0.7)
    }
  })
  it('reads the logbook', () => {
    const boss = (id: string) => LOG_BOSSES.find((b) => b.id === id)!
    expect(boss('elephant').check([ev('simon', 'ear', 'melody-memory', false, 1, 8), ev('simon', 'ear', 'melody-memory', true, 2, 6)])).toMatchObject({ now: 6, beaten: false })
    expect(boss('ears').check(Array.from({ length: 13 }, (_, i) => ev('chord-quality', 'ear', 'chord-quality', i !== 4, i))).now).toBe(8)
    expect(boss('statue').check([]).beaten).toBe(false)
  })
})
