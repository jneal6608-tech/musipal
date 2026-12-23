import { describe, expect, it } from 'vitest'
import { chordMidis, nameChord, parseChord } from './chords'

describe('chords', () => {
  it('reads chord names', () => {
    expect(chordMidis(parseChord('Am')!)).toEqual([57, 60, 64])
    expect(parseChord('Bbmaj7')!.root).toBe(10)
    expect(parseChord('F#m7')!.quality.name).toBe('minor 7th')
    expect(parseChord('H')).toBeNull()
    expect(parseChord('Cxyz')).toBeNull()
  })
  it('names played notes, including inversions', () => {
    expect(nameChord([60, 64, 67])!.chord.label).toBe('C')
    const inv = nameChord([64, 67, 72])!
    expect(inv.chord.label).toBe('C')
    expect(inv.inversion).toBe(true)
    expect(nameChord([60, 61])).toBeNull()
  })
})
