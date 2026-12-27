import { expect, it } from 'vitest'
import { cutPad, evenPads, removePad } from './chop'
import { clipOf, editClip, newProject, newTrack, type Project } from './project'

const start = (): Project => {
  const p = newProject('x')
  return { ...p, tracks: [newTrack('sample', 's', { id: 's', sample: { audioId: 1, name: 's', start: 1, end: 5, pitch: 0, bpm: null, mode: 'pads', pads: [{ start: 1, end: 5 }] } })] }
}
const pads = (p: Project) => p.tracks[0].sample!.pads!.map((x) => [x.start, x.end])

it('cuts in order while nothing is written', () => {
  expect(pads(cutPad(cutPad(start(), 's', 3), 's', 2))).toEqual([[1, 2], [2, 3], [3, 5]])
  expect(pads(evenPads(start(), 's', 4))).toEqual([[1, 2], [2, 3], [3, 4], [4, 5]])
  const p = start()
  expect(cutPad(p, 's', 1)).toBe(p)
  expect(cutPad(p, 's', 9)).toBe(p)
})
it('cutting later never changes which sound a written hit plays', () => {
  let p = cutPad(start(), 's', 3)
  p = editClip(p, p.patterns[0].id, 's', () => ({ hits: [{ s: 0, v: 1, p: 1 }], notes: [] }))
  expect(pads(cutPad(p, 's', 2))).toEqual([[1, 2], [3, 5], [2, 3]])
})
it('removing a pad removes its hits and renumbers the rest', () => {
  let p = evenPads(start(), 's', 4)
  p = editClip(p, p.patterns[0].id, 's', () => ({ hits: [0, 1, 3].map((n) => ({ s: n, v: 1, p: n })), notes: [] }))
  p = removePad(p, 's', 1)
  expect(clipOf(p.patterns[0], 's').hits.map((h) => h.p)).toEqual([0, 2])
  expect(pads(p)[2]).toEqual([4, 5])
})
