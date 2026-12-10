import { describe, expect, it } from 'vitest'
import { checkSummary, correctTime, detectOffsets, median, summarize } from './analysis'

const SR = 48000

/** Build a fake recording: low noise, plus a sharp burst at each given time. */
function fakeRecording(durationS: number, bursts: number[], noise = 0.002): Float32Array {
  const s = new Float32Array(Math.round(durationS * SR))
  let seed = 1
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  for (let i = 0; i < s.length; i++) s[i] = rand() * noise
  for (const t of bursts) {
    const start = Math.round(t * SR)
    for (let k = 0; k < 400 && start + k < s.length; k++) {
      s[start + k] = 0.6 * Math.exp(-k / 80) * (k % 2 ? 1 : -1)
    }
  }
  return s
}

describe('detectOffsets', () => {
  it('finds a fixed loopback delay', () => {
    const clicks = Array.from({ length: 12 }, (_, i) => 1 + i * 0.5)
    const rec = fakeRecording(8, clicks.map((t) => t + 0.137))
    const offsets = detectOffsets(rec, SR, 0, clicks, { beforeMs: 20, afterMs: 450 })
    const s = summarize(offsets)
    expect(s.hits).toBe(12)
    expect(s.offsetMs).toBeCloseTo(137, 0)
    expect(s.spreadMs).toBeLessThan(1)
    expect(checkSummary(s, 'loopback').ok).toBe(true)
  })

  it('respects the recording start time', () => {
    const clicks = [10.5, 11, 11.5]
    const rec = fakeRecording(3, clicks.map((t) => t - 10 + 0.08))
    const offsets = detectOffsets(rec, SR, 10, clicks, { beforeMs: 20, afterMs: 400 })
    offsets.forEach((o) => expect(o).toBeCloseTo(80, 0))
  })

  it('handles early claps and misses', () => {
    const clicks = Array.from({ length: 16 }, (_, i) => 1 + i * 0.667)
    const jitter = [-30, 10, 0, 20, -10, 15, 5, -5, 0, 25, -20, 10, 0, 5, -15, 0]
    const claps = clicks.map((t, i) => t + 0.12 + jitter[i] / 1000).filter((_, i) => i !== 3)
    const offsets = detectOffsets(fakeRecording(13, claps), SR, 0, clicks, { beforeMs: 250, afterMs: 400 })
    expect(offsets[3]).toBeNull()
    const s = summarize(offsets)
    expect(s.hits).toBe(15)
    expect(Math.abs(s.offsetMs - 120)).toBeLessThan(10)
    expect(checkSummary(s, 'clap').ok).toBe(true)
  })

  it('ignores loud count-in clicks when measuring background noise', () => {
    const countIn = [1, 1.667, 2.333, 3]
    const clicks = Array.from({ length: 16 }, (_, i) => 3.667 + i * 0.667)
    const rec = fakeRecording(15, [...countIn, ...clicks].map((t) => t + 0.11))
    const offsets = detectOffsets(rec, SR, 0, clicks, { beforeMs: 250, afterMs: 400, noiseUntil: countIn[0] - 0.05 })
    const s = summarize(offsets)
    expect(s.hits).toBe(16)
    expect(s.offsetMs).toBeCloseTo(110, 0)
  })

  it('reports silence as no hits', () => {
    const clicks = [1, 1.5, 2]
    const s = summarize(detectOffsets(fakeRecording(3, []), SR, 0, clicks, { beforeMs: 20, afterMs: 400 }))
    expect(s.hits).toBe(0)
    expect(checkSummary(s, 'loopback').ok).toBe(false)
  })
})

describe('helpers', () => {
  it('median', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 2, 3])).toBe(2.5)
  })

  it('correctTime subtracts the latency', () => {
    expect(correctTime(2.15, 150)).toBeCloseTo(2.0)
  })
})
