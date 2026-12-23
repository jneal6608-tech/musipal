import { expect, it } from 'vitest'
import { balance, bandPower, BANDS, clipping, loudness } from './mix'

const sine = (f: number, amp: number, secs: number, sr = 48000) => Float32Array.from({ length: secs * sr }, (_, i) => amp * Math.sin((2 * Math.PI * f * i) / sr))

it('matches the loudness standard reference (997 Hz at full scale = -3.01 LUFS)', () => {
  expect(loudness([sine(997, 1, 3)], 48000)).toBeCloseTo(-3.01, 1)
  expect(loudness([sine(997, 0.1, 3, 44100)], 44100)).toBeCloseTo(-23.01, 1)
  expect(loudness([sine(997, 0.1, 3), sine(997, 0.1, 3)], 48000)).toBeCloseTo(-20, 1)
  expect(loudness([new Float32Array(48000)], 48000)).toBe(-Infinity)
})
it('tells real clipping from a clean loud peak', () => {
  expect(clipping([sine(220, 0.98, 1)], 48000).spots).toEqual([])
  expect(clipping([sine(220, 1.6, 1).map((v) => Math.max(-1, Math.min(1, v)))], 48000).spots.length).toBeGreaterThan(0)
  expect(clipping([sine(3000, 1, 1)], 48000).spots).toEqual([])
})
it('puts energy in the right band', () => {
  for (const [f, id] of [[50, 'sub'], [150, 'bass'], [1200, 'mid'], [9000, 'air']] as const) {
    const b = balance(bandPower(sine(f, 0.5, 1), 48000))
    expect(BANDS[b.indexOf(Math.max(...b))].id).toBe(id)
  }
})
