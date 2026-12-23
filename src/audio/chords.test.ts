import { describe, expect, it } from 'vitest'
import { chordInKey, chordMidis, nameChord, parseChord } from './chords'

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
  it('explains a chord inside a key', () => {
    expect(chordInKey(parseChord('G')!, 0, false)).toMatchObject({ inKey: true })
    const fm = chordInKey(parseChord('Fm')!, 0, false)
    expect(fm.inKey).toBe(false)
    expect(fm.text).toContain('Borrowed from the minor')
    expect(fm.text).toContain('G#')
    expect(chordInKey(parseChord('E')!, 9, true).text).toContain('stronger')
  })
})
