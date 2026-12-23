import { PitchDetector } from 'pitchy'
import { describe, expect, it } from 'vitest'
import { freqToMidi, midiToFreq, noteName } from '../../audio/notes'
import { nextLevel } from '../../shell/difficulty'
import { inTuneRatio, lockTimeMs, matchNotes, segmentNotes, steadiness, type Reading } from './scoring'

const rs = (fn: (t: number) => number | null, secs = 2): Reading[] =>
  Array.from({ length: secs * 40 }, (_, i) => ({ t: i / 40, midi: fn(i / 40), rms: 0.1 }))

describe('pitch engine', () => {
  it('reads computer-made notes within 5 cents from E2 to C6', () => {
    const sr = 48000
    const d = PitchDetector.forFloat32Array(2048)
    for (let m = 40; m <= 84; m += 4) {
      const f = midiToFreq(m)
      const buf = Float32Array.from({ length: 2048 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * f * i) / sr) + 0.15 * Math.sin((4 * Math.PI * f * i) / sr))
      const [hz, clarity] = d.findPitch(buf, sr)
      expect(clarity).toBeGreaterThan(0.9)
      expect(Math.abs(freqToMidi(hz) - m) * 100).toBeLessThan(5)
    }
  })
  it('names notes', () => {
    expect(noteName(60)).toBe('C4')
    expect(noteName(57)).toBe('A3')
  })
})

describe('voice scoring', () => {
  it('measures time in tune', () => {
    expect(inTuneRatio(rs((t) => (t < 1 ? 60.1 : 60.5)), 60, 25)).toBeCloseTo(0.5, 1)
  })
  it('measures lock-in time', () => {
    const ms = lockTimeMs(rs((t) => (t < 0.5 ? 59 : 60)), 60, 25, 0)
    expect(ms).toBeGreaterThan(450)
    expect(ms).toBeLessThan(550)
  })
  it('separates drift from wobble', () => {
    const s = steadiness(rs((t) => 60 + t * 0.1))!
    expect(s.drift).toBeCloseTo(10, 0)
    expect(s.wobble).toBeLessThan(1)
    expect(steadiness(rs((t) => 60 + 0.2 * Math.sin(t * 30)))!.wobble).toBeGreaterThan(10)
  })
  it('splits and matches notes, allowing octave shifts', () => {
    const r = rs((t) => (t < 0.6 ? 48.1 : t < 0.7 ? null : t < 1.3 ? 51.9 : 55.2), 2)
    const notes = segmentNotes(r)
    expect(notes).toHaveLength(3)
    expect(matchNotes(notes, [60, 64, 67], 50).correct).toBe(3)
  })
  it('difficulty settles at 80% success', () => {
    let l = 5
    for (let i = 0; i < 1000; i++) l = nextLevel(l, i % 5 !== 0, 10)
    expect(Math.abs(l - 5)).toBeLessThanOrEqual(1)
  })
})
