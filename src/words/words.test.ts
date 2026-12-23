import { expect, it } from 'vitest'
import text from '../../public/data/words.txt?raw'
import { compareLyrics } from './clarity'
import { bestRhyme, parseWords, soundAlikes, soundsOf, syllables } from './phones'
import { analyseScheme } from './scheme'

const book = parseWords(text)

it('knows exact, near and multi-syllable rhymes', () => {
  expect(bestRhyme(book, 'light', 'kite')).toEqual({ kind: 'exact', syllables: 1 })
  expect(bestRhyme(book, 'cat', 'bad')).toEqual({ kind: 'near', syllables: 1 })
  expect(bestRhyme(book, 'kitchen', 'pigeon')).toMatchObject({ syllables: 2 })
  expect(bestRhyme(book, 'station', 'vacation')).toMatchObject({ kind: 'exact', syllables: 2 })
  expect(bestRhyme(book, 'table', 'window')).toBeNull()
  expect(bestRhyme(book, 'happy', 'city')).toBeNull()
  expect(bestRhyme(book, 'there', 'their')).toBeNull()
})
it('copes with slang and made-up words', () => {
  expect(bestRhyme(book, "runnin'", "gunnin'")).toMatchObject({ kind: 'exact' })
  expect(syllables(soundsOf(book, 'skrrt')[0])).toBeLessThan(2)
  expect(bestRhyme(book, 'blorp', 'snorp')).toMatchObject({ kind: 'exact' })
})
it('finds sound-alikes', () => {
  const r = soundAlikes(book, 'night')
  expect(r.same).toContain('knight')
  expect(r.near).toEqual(expect.arrayContaining(['light', 'nice']))
})
it('colours a rhyme scheme', () => {
  const s = analyseScheme(book, 'The kettle starts to whistle and the steam is in the air\nThe toaster pops a slice and there is butter on the chair\nA spider in the corner weaves a net\nThe neighbour keeps a parrot as a pet')
  expect(s.letters).toEqual(['A', 'A', 'B', 'B'])
  expect(s.lines[0].at(-1)).toMatchObject({ role: 'end' })
  expect(s.multis).toEqual([])
  expect(s.lines[0].at(-2)!.role).toBeUndefined()
  const i = analyseScheme(book, 'The baker is a maker of a loaf')
  expect(i.lines[0].filter((w) => w.role === 'internal').map((w) => w.text)).toEqual(['baker', 'maker'])
  const m = analyseScheme(book, 'We parked beside the train station\nThe tourists found the rain patient')
  expect(m.multis[0].syllables).toBeGreaterThanOrEqual(3)
})
it('compares lyrics with what was heard', () => {
  const r = compareLyrics(book, "They're walkin' to the bakery at 9", 'there walking to a bakery at nine')
  expect(r.words.filter((w) => !w.ok)).toEqual([{ word: 'the', ok: false, heard: 'a' }])
  expect(compareLyrics(book, 'one two three', '').ratio).toBe(0)
})
