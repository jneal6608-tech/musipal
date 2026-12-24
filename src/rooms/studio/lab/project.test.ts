import { describe, expect, it } from 'vitest'
import { addPattern, audible, clipOf, editBlock, editClip, editPattern, editTrack, isEmpty, newProject, removePattern, removeTrack, secondsOf, timeline, toggleHit, totalSlots } from './project'

describe('lab project', () => {
  it('starts empty: no notes, no hits, nothing filled in', () => {
    const p = newProject('x')
    expect(isEmpty(p)).toBe(true)
    expect(isEmpty(addPattern(p).project)).toBe(true)
    expect(isEmpty(editPattern(p, p.patterns[0].id, { bars: 4 }))).toBe(true)
  })
  it('puts hits in, changes loudness, and takes them out', () => {
    let c = toggleHit({ hits: [], notes: [] }, { s: 4, v: 0.8, d: 'snare' })
    expect(c.hits).toHaveLength(1)
    c = toggleHit(c, { s: 4, v: 0.8, d: 'kick' })
    c = toggleHit(c, { s: 4, v: 0.4, d: 'snare' })
    expect(c.hits).toHaveLength(2)
    expect(c.hits.find((h) => h.d === 'snare')!.v).toBe(0.4)
    expect(toggleHit(c, { s: 4, v: 0.4, d: 'snare' }).hits.map((h) => h.d)).toEqual(['kick'])
  })
  it('editing a copied pattern leaves the first one alone', () => {
    let p = newProject('x')
    const [a, drums] = [p.patterns[0].id, p.tracks[0].id]
    p = editClip(p, a, drums, (c) => toggleHit(c, { s: 0, v: 1, d: 'kick' }))
    const { project, id } = addPattern(p, a)
    const q = editClip(project, id, drums, (c) => toggleHit(c, { s: 8, v: 1, d: 'kick' }))
    expect(clipOf(q.patterns[0], drums).hits).toHaveLength(1)
    expect(clipOf(q.patterns[1], drums).hits).toHaveLength(2)
    expect(q.patterns.map((x) => x.name)).toEqual(['A', 'B'])
  })
  it('writes out the song with repeats and different lengths', () => {
    const { project, id } = addPattern(newProject('x', 120))
    let p = editPattern(project, id, { bars: 2 })
    p = { ...p, song: [{ id: '1', pattern: p.patterns[0].id, times: 3, muted: [] }, { id: '2', pattern: id, times: 1, muted: ['z'] }] }
    const t = timeline(p, 'song')
    expect(t.map((s) => [s.from, s.slots])).toEqual([[0, 16], [16, 16], [32, 16], [48, 32]])
    expect(totalSlots(t)).toBe(80)
    expect(secondsOf(p, t)).toBe(10)
    expect(timeline(removePattern(p, id), 'song')).toHaveLength(3)
    expect(removePattern(newProject('x'), 'any').patterns).toHaveLength(1)
  })
  it('mute, solo and sitting out a block', () => {
    let p = newProject('x')
    const [d, b] = p.tracks
    expect(audible(p, d)).toBe(true)
    expect(audible(p, d, [d.id])).toBe(false)
    p = editTrack(p, b.id, { solo: true })
    expect(p.tracks.map((t) => audible(p, t))).toEqual([false, true, false])
    p = editTrack(p, b.id, { mute: true })
    expect(audible(p, p.tracks[1])).toBe(false)
  })
  it('removing a track cleans up everywhere', () => {
    let p = newProject('x')
    const d = p.tracks[0].id
    p = editClip(p, p.patterns[0].id, d, (c) => toggleHit(c, { s: 0, v: 1, d: 'kick' }))
    p = editBlock(p, p.song[0].id, { muted: [d] })
    const q = removeTrack(p, d)
    expect(q.tracks).toHaveLength(2)
    expect(q.patterns[0].clips[d]).toBeUndefined()
    expect(q.song[0].muted).toEqual([])
  })
})
