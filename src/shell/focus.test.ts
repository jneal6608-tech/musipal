import { describe, expect, it } from 'vitest'
import { holdFocus, pitchFocus, rapFocus } from './focus'

const BPM = 90
const at = (offset: (beat: number) => number) => Array.from({ length: 32 }, (_, i) => i / 2 + offset(i / 2) / (60000 / BPM))

describe('rapFocus', () => {
  it('needs enough syllables', () => expect(rapFocus([0, 1, 2], BPM, 4)).toBeNull())
  it('finds the bar that was rushed', () => {
    const f = rapFocus(at((b) => (b >= 8 && b < 12 ? -60 : 0)), BPM, 4)!
    expect(f.text).toContain('rushed bar 3')
    expect(f.text).toContain('60 ms')
  })
  it('finds speeding up', () => expect(rapFocus(at((b) => -b * 4.5), BPM, 4)!.text).toContain('sped up'))
  it('finds scatter', () => expect(rapFocus(at((b) => ((b * 2) % 2 ? 40 : -40)), BPM, 4)!.text).toContain('scatter'))
  it('steady but late is not a fault', () => expect(rapFocus(at(() => 40), BPM, 4)!.text).toContain('Nothing stands out'))
  it('respects triplets', () => {
    const trip = Array.from({ length: 48 }, (_, i) => i / 3)
    expect(rapFocus(trip, BPM, 4)!.text).toContain('Nothing stands out')
  })
})
it('voice focus points name the measurement', () => {
  expect(pitchFocus([-30, -25, -32], 200)!.text).toContain('30 cents under')
  expect(pitchFocus([null], null)).toBeNull()
  expect(holdFocus({ drift: -40, wobble: 8, seconds: 5 }).text).toContain('slid down by about 40 cents every second')
  expect(holdFocus({ drift: 2, wobble: 35, seconds: 5 }).text).toContain('shook')
})
