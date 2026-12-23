import { describe, expect, it } from 'vitest'
import { detectBpm, firstHit } from '../../audio/tempo'
import { breathGaps, detectOnsets, followBeat, longRuns, makeBar, matchPattern, pocket, repeatBars } from './rhythm'

const SR = 16000
/** Fake syllables: buzzy vowels with a soft attack, over quiet noise. */
function speech(times: number[], len: number, secs: number, f0 = 130, attack = 0.012): Float32Array {
  const x = new Float32Array(secs * SR)
  let seed = 7
  for (let i = 0; i < x.length; i++) x[i] = (((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1) * 0.002
  for (const t of times) {
    const s = Math.round(t * SR)
    for (let k = 0; k < len * SR && s + k < x.length; k++) {
      const a = Math.min(1, k / (attack * SR)) * Math.min(1, (len * SR - k) / (0.05 * SR))
      let v = 0
      for (let h = 1; h < 12; h++) v += Math.sin((2 * Math.PI * f0 * h * k) / SR) / h
      x[s + k] += v * a * 0.2
    }
  }
  return x
}

describe('syllable onsets', () => {
  it('finds each syllable within 15 ms, even with short gaps', () => {
    const times = [0.5, 0.72, 0.95, 1.3, 1.5, 1.95, 2.2, 2.6]
    const got = detectOnsets(speech(times, 0.17, 3.2), SR)
    expect(got).toHaveLength(times.length)
    got.forEach((g, i) => expect(Math.abs(g - times[i])).toBeLessThan(0.015))
  })
  it('is consistent: no stray late readings that would look like loose timing', () => {
    for (const attack of [0.004, 0.012, 0.03]) {
      const times = Array.from({ length: 60 }, (_, i) => 0.3 + i * 0.2137 + (i % 7) * 0.0011)
      const got = detectOnsets(speech(times, 0.15, 14, 130, attack), SR)
      expect(got).toHaveLength(times.length)
      const err = got.map((g, i) => (g - times[i]) * 1000)
      expect(Math.max(...err) - Math.min(...err)).toBeLessThanOrEqual(12)
      expect(Math.max(...err.map(Math.abs))).toBeLessThan(18)
    }
  })
  it('hears nothing in silence', () => expect(detectOnsets(speech([], 0.1, 2), SR)).toHaveLength(0))
})

describe('timing', () => {
  it('measures lean and spread', () => {
    const p = pocket([0.05, 1.05, 2.05, 3.05], 60)
    expect(p.lean).toBeCloseTo(50)
    expect(p.spread).toBeCloseTo(0)
  })
  it('matches a pattern and counts extras', () => {
    const m = matchPattern([0.02, 1.01, 1.5, 2.02], [0, 1, 2, 3], 60)
    expect(m.hit).toBe(3)
    expect(m.extras).toBe(1)
    expect(m.hits[3].offsetMs).toBeNull()
  })
  it('follows slow drift past half a beat', () => {
    const claps = Array.from({ length: 16 }, (_, i) => i * 1.05)
    const f = followBeat(claps, 60)
    expect(f[15].beat).toBe(15)
    expect(f[15].offsetMs).toBeCloseTo(750, 0)
  })
  it('finds breaths and long runs without one', () => {
    const x = speech([0.1, 0.35, 0.6, 1.6, 1.85], 0.24, 2.4)
    const gaps = breathGaps(x, SR, 0, 60)
    expect(gaps.some((g) => g.from < 1.1 && g.to > 1.4)).toBe(true)
    expect(longRuns([{ from: 12, to: 13 }], 0, 16)).toEqual([{ from: 0, to: 12 }])
  })
  it('builds patterns', () => {
    expect(makeBar('triplet')).toHaveLength(12)
    expect(makeBar('syncopated', 7)).toHaveLength(7)
    expect(repeatBars([0, 2], 2)).toEqual([0, 2, 4, 6])
  })
})

describe('tempo', () => {
  it.each([72, 88, 93, 120, 140])('detects %i BPM', (bpm) => {
    const x = new Float32Array(SR * 20)
    const spb = 60 / bpm
    const hit = (t: number, amp: number, len: number) => {
      const s = Math.round(t * SR)
      for (let k = 0; k < len * SR && s + k < x.length; k++) x[s + k] += amp * Math.exp(-k / (len * SR * 0.25)) * Math.sin(k * 0.7 + k * k * 0.0001)
    }
    for (let b = 0; (b + 0.5) * spb + 0.3 < 20; b++) {
      hit(0.25 + b * spb, b % 2 ? 0.7 : 0.9, 0.15)
      hit(0.25 + (b + 0.5) * spb, 0.2, 0.04)
    }
    const d = detectBpm(x, SR)
    expect([d.bpm, ...d.alternatives].some((b) => Math.abs(b - bpm) < 0.6)).toBe(true)
    expect(firstHit(x, SR)).toBeCloseTo(0.25, 1)
  })
})
