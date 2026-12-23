import { expect, it } from 'vitest'
import { crutchWords, feelLens, findWords, sensesUsed, stem } from './text'

it('groups simple word variants', () => {
  expect(stem('lights')).toBe('light')
  expect(stem('running')).toBe('run')
  expect(stem('stories')).toBe('story')
  expect(stem('bus')).toBe('bus')
  expect(stem('ring')).toBe('ring')
})
it('finds words reused across drafts and ignores small words', () => {
  const t = Date.UTC(2026, 5, 15)
  const c = crutchWords([
    { text: 'the kettle and the kettles, the bus', createdAt: t },
    { text: 'a kettle on the bus', createdAt: t },
    { text: 'spoon spoon spoon spoon', createdAt: t },
  ])
  expect(c.map((x) => [x.word, x.total, x.drafts])).toEqual([
    ['kettle', 3, 2],
    ['spoon', 4, 1],
  ])
})
it('separates lines that name a feeling from lines that show something', () => {
  const v = feelLens('The clerk was angry\nThe clerk slammed the red stapler\nIt was Tuesday')
  expect(v.map((l) => l.kind)).toEqual(['names', 'shows', 'plain'])
})
it('lists the senses used', () => {
  const s = sensesUsed('Cold gravel, a humming fridge, sour milk')
  expect(s.touch).toEqual(['cold', 'gravel'])
  expect(s.sound).toEqual(['humming'])
  expect(s.taste).toEqual(['sour'])
  expect(s.smell).toEqual([])
})
it('finds banned words and their variants', () => {
  expect(findWords('Pizzas on the table, pizza in the box', ['pizza', 'chair'])).toEqual([{ word: 'pizza', count: 2 }])
})
