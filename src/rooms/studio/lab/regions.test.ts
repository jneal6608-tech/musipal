import { describe, expect, it } from 'vitest'
import { addPattern, audioOf, mapAudio, newProject, newTrack, readProject, removeTrack, upgrade, type Project, type Region } from './project'
import { freezeKey } from './engine'
import { addRecording, anchor, clearSpace, hasLine, lineAt, moveRegion, pickTake, points, removeTake, segments, setPoint, songSlots, splitRegion, startOf, trimEnd, trimStart, unplaced } from './regions'

/** 120 BPM, so a 16th is 0.125 s and a bar is 2 s. Blocks: X = 2 bars, Y = 2 bars. */
function song(): Project {
  const p = newProject('x', 120)
  const a = p.patterns[0].id
  return { ...p, tracks: [...p.tracks, newTrack('vocal', 'Lead', { id: 'v' })], song: [{ id: 'X', pattern: a, times: 2, muted: [] }, { id: 'Y', pattern: a, times: 2, muted: [] }] }
}
const rec = (p: Project, from: number, length: number, ...ids: number[]) => addRecording(p, 'v', from, length, ids.map((audioId) => ({ audioId, offset: 2, dur: length + 3 })))!
/** What plays, as [take's sound, start in song, end in song, place in the recording]. */
const heard = (p: Project) =>
  p.regions
    .flatMap((r) => {
      const s = startOf(p, r)
      return s === null ? [] : segments(r).map((g) => [g.take.audioId, s + g.from, s + g.to, g.take.offset + g.from].map((n) => Math.round(n * 1000) / 1000))
    })
    .sort((a, b) => a[1] - b[1])

describe('frozen tracks and lines know where things really are', () => {
  it('swapping two blocks that look the same makes a frozen vocal out of date', () => {
    const p = rec(song(), 5, 2, 7).project
    expect(freezeKey({ ...p, song: [p.song[1], p.song[0]] }, 'v')).not.toBe(freezeKey(p, 'v'))
    expect(freezeKey({ ...p, volume: 0.1 }, 'v')).toBe(freezeKey(p, 'v'))
  })
  it('a line whose block is gone no longer controls anything', () => {
    const p: Project = { ...song(), auto: [{ id: 'l', track: 'v', param: 'filter', points: [{ block: 'Y', at: 0, v: 0.5 }] }] }
    expect(hasLine(p, 'v', 'filter')).toBe(true)
    expect(hasLine(p, 'v', 'volume')).toBe(false)
    expect(hasLine({ ...p, song: [p.song[0]] }, 'v', 'filter')).toBe(false)
  })
})

describe('regions follow the song', () => {
  it('belongs to the block it starts in, and moves with it', () => {
    let p = rec(song(), 5, 2, 7).project
    expect(p.regions[0]).toMatchObject({ block: 'Y', at: 8 })
    expect(heard(p)).toEqual([[7, 5, 7, 2]])
    p = { ...p, song: [p.song[1], p.song[0]] }
    expect(heard(p)).toEqual([[7, 1, 3, 2]])
  })
  it('moves along when an earlier block repeats more', () => {
    const p = rec(song(), 5, 2, 7).project
    expect(heard({ ...p, song: [{ ...p.song[0], times: 4 }, p.song[1]] })[0][1]).toBe(9)
  })
  it('goes to the tray when its block is deleted, and comes back if the block does', () => {
    const p = rec(song(), 5, 2, 7).project
    const q = { ...p, song: [p.song[0]] }
    expect(unplaced(q)).toHaveLength(1)
    expect(heard(q)).toEqual([])
    expect(unplaced({ ...q, song: p.song })).toHaveLength(0)
    expect(heard(moveRegion(q, q.regions[0].id, 4))).toEqual([[7, 0.5, 2.5, 2]])
  })
  it('the song lasts as long as the last recording', () => {
    expect(songSlots(song())).toBe(64)
    expect(songSlots(rec(song(), 7, 4, 1).project)).toBe(88)
    expect(anchor(song(), 80)).toEqual({ block: 'Y', at: 48 })
  })
  it('a new BPM moves the start with the beat but never stretches the voice', () => {
    const p = { ...rec(song(), 4, 2, 7).project, bpm: 60 }
    expect(heard(p)).toEqual([[7, 8, 10, 2]])
  })
})

describe('cutting', () => {
  it('trims without touching the recording, and brings sound back', () => {
    const p = rec(song(), 4, 4, 7).project
    const id = p.regions[0].id
    const cut = trimEnd(trimStart(p, id, 1), id, 2)
    expect(heard(cut)).toEqual([[7, 5, 7, 3]])
    expect(heard(trimEnd(trimStart(cut, id, -1), id, 4))).toEqual(heard(p))
    // There are 2 s recorded before the start, and 1 s after the end.
    expect(heard(trimStart(p, id, -9))).toEqual([[7, 2, 8, 0]])
    expect(heard(trimEnd(p, id, 99))).toEqual([[7, 4, 9, 2]])
  })
  it('never starts before the song does', () => {
    const p = rec(song(), 1, 4, 7).project
    expect(heard(trimStart(p, p.regions[0].id, -9))).toEqual([[7, 0, 5, 1]])
  })
  it('a split plays exactly the same as before', () => {
    let p = rec(song(), 0, 4, 1, 2).project
    const id = p.regions[0].id
    p = { ...p, regions: [pickTake(p.regions[0], p.regions[0].takes[0].id, 0, 1)] }
    expect(heard(p)).toEqual([[1, 0, 1, 2], [2, 1, 4, 3]])
    expect(heard(splitRegion(p, id, 3))).toEqual([[1, 0, 1, 2], [2, 1, 3, 3], [2, 3, 4, 5]])
    expect(heard(splitRegion(p, id, 0.5))).toEqual([[1, 0, 0.5, 2], [1, 0.5, 1, 2.5], [2, 1, 4, 3]])
    expect(splitRegion(p, id, 0)).toBe(p)
  })
})

describe('takes', () => {
  const r = (): Region => rec(song(), 0, 6, 1, 2, 3).project.regions[0]
  const ids = (x: Region) => segments(x).map((g) => [g.take.audioId, g.from, g.to])
  it('starts on the newest take, and dragging picks others', () => {
    const [a, b] = r().takes
    let x = r()
    const id = (n: number) => x.takes[n].id
    expect(ids(x)).toEqual([[3, 0, 6]])
    expect([a.name, b.name]).toEqual(['Take 1', 'Take 2'])
    x = pickTake(x, id(0), 1, 2)
    expect(ids(x)).toEqual([[3, 0, 1], [1, 1, 2], [3, 2, 6]])
    x = pickTake(x, id(1), 1.5, 4)
    expect(ids(x)).toEqual([[3, 0, 1], [1, 1, 1.5], [2, 1.5, 4], [3, 4, 6]])
    expect(ids(pickTake(x, id(2), 6, 0))).toEqual([[3, 0, 6]])
    expect(ids(pickTake(x, id(0), 5, 99)).at(-1)).toEqual([1, 5, 6])
  })
  it('a last round that was cut short is kept, but not chosen', () => {
    const pass = (audioId: number, dur: number) => ({ audioId, offset: 0.5, dur })
    const { project } = addRecording(song(), 'v', 0, 2, [pass(1, 3), pass(2, 3), pass(3, 1.2)])!
    expect(ids(project.regions[0])).toEqual([[2, 0, 2]])
    expect(project.regions[0].takes).toHaveLength(3)
  })
  it('removing a take leaves no gap, and the last one stays', () => {
    let x = r()
    x = pickTake(x, x.takes[0].id, 1, 2)
    expect(ids(removeTake(x, x.takes[0].id))).toEqual([[3, 0, 6]])
    const one = { ...x, takes: [x.takes[2]], picks: [{ from: 0, take: x.takes[2].id }] }
    expect(removeTake(one, one.takes[0].id)).toBe(one)
  })
  it('punching in replaces only that part, with the new recording lined up', () => {
    const p = rec(song(), 4, 4, 1).project
    const { project } = rec(p, 5, 1, 2)
    expect(project.regions).toHaveLength(1)
    expect(heard(project)).toEqual([[1, 4, 5, 2], [2, 5, 6, 2], [1, 6, 8, 4]])
  })
  it('recording on past the end makes the region longer', () => {
    expect(heard(rec(rec(song(), 0, 4, 1).project, 3, 3, 2).project)).toEqual([[1, 0, 3, 2], [2, 3, 6, 2]])
  })
  it('recording across other regions never plays two at once, and loses nothing', () => {
    let p = rec(rec(rec(song(), 1, 1, 1).project, 3, 1, 2).project, 5, 2, 3).project
    p = rec(p, 0, 6, 4).project
    expect(heard(p)).toEqual([[4, 0, 6, 2], [3, 6, 7, 3]])
    expect(unplaced(p).map((x) => x.takes[0].audioId)).toEqual([1, 2])
  })
  it('clears the middle of a long region', () => {
    const p = clearSpace(rec(song(), 0, 6, 1).project, 'v', 2, 3, '')
    expect(heard(p)).toEqual([[1, 0, 2, 2], [1, 3, 6, 5]])
    expect(unplaced(p)).toHaveLength(1)
  })
  it('an empty recording changes nothing', () => {
    expect(addRecording(song(), 'v', 0, 0, [])).toBeNull()
  })
})

describe('lines along the song', () => {
  it('is straight between points, flat outside, and follows its block', () => {
    let p: Project = { ...song(), auto: [{ id: 'l', track: 'v', param: 'volume', points: [] }] }
    expect(lineAt(points(p, p.auto[0]), 5)).toBeNull()
    p = setPoint(setPoint(p, 'l', null, 40, 1), 'l', null, 8, 0)
    const at = (q: Project, s: number) => lineAt(points(q, q.auto[0]), s)
    expect([0, 8, 24, 40, 60].map((s) => at(p, s))).toEqual([0, 0, 0.5, 1, 1])
    const swapped = { ...p, song: [p.song[1], p.song[0]] }
    expect(points(swapped, p.auto[0]).map((q) => q.slot)).toEqual([8, 40])
    expect([8, 40].map((s) => at(swapped, s))).toEqual([1, 0])
    expect(points({ ...p, song: [p.song[0]] }, p.auto[0])).toHaveLength(1)
  })
  it('two points at the same place do not break it', () => {
    expect(lineAt([{ slot: 4, v: 0 }, { slot: 4, v: 1 }], 4)).toBe(1)
  })
})

describe('project data', () => {
  it('sounds in takes are saved with the project, and frozen audio is left behind', () => {
    const base = rec(song(), 0, 4, 11, 12).project
    const p = { ...base, tracks: base.tracks.map((t) => (t.id === 'v' ? { ...t, frozen: { audioId: 99, key: '' } } : t)), temp: [99] }
    expect(audioOf(p)).toEqual([11, 12])
    const q = mapAudio(p, (n) => n + 100)
    expect(audioOf(q)).toEqual([111, 112])
    expect(q.tracks.every((t) => !('frozen' in t))).toBe(true)
  })
  it('older projects without vocals open, and new ones survive a check', () => {
    const { regions: _r, auto: _a, beat: _b, vocal: _v, temp: _t, ...old } = newProject('x')
    expect(upgrade(old as Project)).toMatchObject({ regions: [], auto: [], beat: 1, vocal: 1, temp: [] })
    const p = rec(song(), 0, 4, 1).project
    expect(readProject(p)).toEqual(p)
    expect(readProject({ ...p, regions: [{ ...p.regions[0], picks: [] }] })).toBeNull()
  })
  it('removing a track takes its recordings and lines with it', () => {
    const p = { ...rec(song(), 0, 4, 1).project, auto: [{ id: 'l', track: 'v', param: 'pan' as const, points: [] }] }
    expect(removeTrack(p, 'v')).toMatchObject({ regions: [], auto: [] })
    expect(addPattern(p).project.regions).toHaveLength(1)
  })
})
