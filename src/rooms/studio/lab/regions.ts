import { timeline, totalSlots, uid, type Auto, type Pick, type Project, type Region, type Take, type AutoParam } from './project'

/**
 * Where recordings sit in the song, and how they are cut and joined. Nothing in here
 * touches a recording: moving, trimming and choosing takes only changes numbers.
 */
export const stepOf = (p: Project): number => 15 / p.bpm
/** The shortest piece worth keeping. */
const MIN = 0.03

export function blockStarts(p: Project): Map<string, number> {
  const m = new Map<string, number>()
  for (const s of timeline(p, 'song')) if (s.block && !m.has(s.block)) m.set(s.block, s.from)
  return m
}
/** Start of a region in seconds from the top of the song, or null if it has no place. */
export function startOf(p: Project, r: Region, starts = blockStarts(p)): number | null {
  const b = r.block === null ? undefined : starts.get(r.block)
  return b === undefined ? null : Math.max(0, (b + r.at) * stepOf(p))
}
export const unplaced = (p: Project): Region[] => {
  const starts = blockStarts(p)
  return p.regions.filter((r) => startOf(p, r, starts) === null)
}
/** Which block a moment belongs to. Anything after the end belongs to the last block. */
export function anchor(p: Project, slot: number): { block: string; at: number } | null {
  let best: { block: string; at: number } | null = null
  for (const [block, from] of blockStarts(p)) if (!best || from <= slot + 1e-6) best = { block, at: slot - from }
  return best
}
/** The song ends at the last block or the last recording, whichever is later. In 16ths. */
export function songSlots(p: Project): number {
  const starts = blockStarts(p)
  const voices = p.regions.map((r) => {
    const s = startOf(p, r, starts)
    return s === null || !p.tracks.some((t) => t.id === r.track) ? 0 : (s + r.length) / stepOf(p)
  })
  return Math.ceil(Math.max(totalSlots(timeline(p, 'song')), ...voices) - 1e-6)
}

const editRegion = (p: Project, id: string, f: (r: Region) => Region): Project => ({ ...p, regions: p.regions.map((r) => (r.id === id ? f(r) : r)) })
export const setRegion = (p: Project, id: string, part: Partial<Region>): Project => editRegion(p, id, (r) => ({ ...r, ...part }))
export const moveRegion = (p: Project, id: string, slot: number, track?: string): Project => editRegion(p, id, (r) => ({ ...r, ...anchor(p, Math.max(0, slot)), track: track ?? r.track }))

/** Tidy up: in order, nothing past the end, no two in a row the same. */
function tidy(picks: Pick[], length: number): Pick[] {
  const sorted = [...picks].sort((a, b) => a.from - b.from).filter((k) => k.from < length - 1e-6)
  const out: Pick[] = []
  for (const k of sorted) if (out[out.length - 1]?.take !== k.take) out.push(k)
  if (out[0]) out[0] = { ...out[0], from: 0 }
  return out
}
export interface Segment {
  from: number
  to: number
  take: Take
}
/** The region written out as pieces of takes, in seconds from its start. */
export function segments(r: Region): Segment[] {
  return r.picks.flatMap((k, i) => {
    const take = r.takes.find((t) => t.id === k.take)
    const to = Math.min(r.length, r.picks[i + 1]?.from ?? r.length)
    return take && to > k.from ? [{ from: k.from, to, take }] : []
  })
}
/** Use one take between two moments. The other takes keep the rest. */
export function pickTake(r: Region, take: string, from: number, to: number): Region {
  const a = Math.max(0, Math.min(from, to))
  const b = Math.min(r.length, Math.max(from, to))
  if (b - a < MIN) return r
  // Whatever was playing at the end of the range carries on from there.
  const after = [...r.picks].reverse().find((k) => k.from <= b)
  const picks = [...r.picks.filter((k) => k.from < a || k.from > b), { from: a, take }]
  if (after && b < r.length - 1e-6) picks.push({ from: b, take: after.take })
  return { ...r, picks: tidy(picks, r.length) }
}
export function removeTake(r: Region, id: string): Region {
  const takes = r.takes.filter((t) => t.id !== id)
  if (!takes.length) return r
  const last = takes[takes.length - 1].id
  return { ...r, takes, picks: tidy(r.picks.map((k) => (k.take === id ? { ...k, take: last } : k)), r.length) }
}

/** Drag the left edge. Positive cuts into the recording, negative brings hidden sound back. */
export function trimStart(p: Project, id: string, by: number): Project {
  const r = p.regions.find((x) => x.id === id)
  const start = r && startOf(p, r)
  if (!r || start === null || start === undefined) return p
  const first = segments(r)[0]?.take
  const d = Math.min(r.length - MIN, Math.max(by, -start, first ? Math.min(0, -first.offset) : 0))
  const at = anchor(p, (start + d) / stepOf(p))
  return editRegion(p, id, () => ({
    ...r,
    ...at,
    length: r.length - d,
    takes: r.takes.map((t) => ({ ...t, offset: t.offset + d })),
    picks: tidy(keepFrom(r.picks, d), r.length - d),
  }))
}
/** Shift picks so that `d` becomes the new start, keeping whichever take was playing there. */
function keepFrom(picks: Pick[], d: number): Pick[] {
  const live = [...picks].reverse().find((k) => k.from <= Math.max(0, d)) ?? picks[0]
  return [{ ...live, from: 0 }, ...picks.filter((k) => k.from > d && k !== live).map((k) => ({ ...k, from: k.from - d }))]
}
export function trimEnd(p: Project, id: string, length: number): Project {
  return editRegion(p, id, (r) => {
    const last = r.takes.find((t) => t.id === r.picks[r.picks.length - 1].take)
    const n = Math.max(MIN, Math.min(length, last ? last.dur - last.offset : length))
    return { ...r, length: n, picks: tidy(r.picks, n) }
  })
}
export function splitRegion(p: Project, id: string, sec: number): Project {
  const r = p.regions.find((x) => x.id === id)
  const start = r && startOf(p, r)
  if (!r || start === null || start === undefined || sec < MIN || sec > r.length - MIN) return p
  const right: Region = {
    ...r,
    ...anchor(p, (start + sec) / stepOf(p)),
    id: uid(),
    length: r.length - sec,
    takes: r.takes.map((t) => ({ ...t, offset: t.offset + sec })),
    picks: tidy(keepFrom(r.picks, sec), r.length - sec),
    fadeIn: 0,
  }
  const left: Region = { ...r, length: sec, picks: tidy(r.picks, sec), fadeOut: 0 }
  return { ...p, regions: p.regions.flatMap((x) => (x.id === id ? [left, right] : [x])) }
}

/**
 * Make room on a track for a new recording, so two never play over each other.
 * A region that is covered completely goes to the Unplaced tray. Nothing is deleted.
 */
export function clearSpace(p: Project, track: string, from: number, to: number, except: string): Project {
  let q = p
  for (const old of p.regions) {
    if (old.track !== track || old.id === except) continue
    const start = startOf(q, old)
    if (start === null || start >= to - 1e-3 || start + old.length <= from + 1e-3) continue
    const end = start + old.length
    const before = from - start > MIN
    const after = end - to > MIN
    if (before && after) {
      // Cut the middle out: split at both ends and put the middle in the tray.
      q = splitRegion(q, old.id, to - start)
      q = splitRegion(q, old.id, from - start)
      const i = q.regions.findIndex((r) => r.id === old.id)
      q = setRegion(q, q.regions[i + 1].id, { block: null })
    } else if (before) q = setRegion(q, old.id, { length: from - start, picks: tidy(old.picks, from - start) })
    else if (after) q = trimStart(q, old.id, to - start)
    else q = setRegion(q, old.id, { block: null })
  }
  return q
}

export interface Pass {
  audioId: number
  /** Where in this recording the first wanted moment is, in seconds. */
  offset: number
  dur: number
}
/**
 * Put a finished recording into the song. Recorded over an existing region it becomes
 * another take of it, and the new take plays where it was sung. Otherwise it's a new region.
 */
export function addRecording(p: Project, track: string, from: number, length: number, passes: Pass[]): { project: Project; region: string } | null {
  if (!passes.length || length < MIN) return null
  const starts = blockStarts(p)
  const under = p.regions.find((r) => {
    const s = startOf(p, r, starts)
    return r.track === track && !r.mute && s !== null && from >= s - 0.02 && from < s + r.length - 0.02
  })
  // The newest take plays, unless it was cut short and there's a complete one before it.
  const whole = passes.findLastIndex((x) => x.dur - x.offset >= length - 0.1)
  const best = whole < 0 ? passes.length - 1 : whole
  const audio = [...p.audio, ...passes.map((x) => x.audioId)]
  if (under) {
    const rel = Math.max(0, from - startOf(p, under, starts)!)
    const takes = passes.map((x, i): Take => ({ id: uid(), audioId: x.audioId, name: `Take ${under.takes.length + i + 1}`, offset: x.offset - rel, dur: x.dur }))
    const grown = { ...under, takes: [...under.takes, ...takes], length: Math.max(under.length, rel + length) }
    const q = editRegion({ ...p, audio }, under.id, () => pickTake(grown, takes[best].id, rel, rel + length))
    return { project: clearSpace(q, track, from, from + length, under.id), region: under.id }
  }
  const at = anchor(p, from / stepOf(p))
  const takes = passes.map((x, i): Take => ({ id: uid(), name: `Take ${i + 1}`, ...x }))
  const r: Region = { id: uid(), track, block: at?.block ?? null, at: at?.at ?? 0, length, takes, picks: [{ from: 0, take: takes[best].id }], gain: 1, fadeIn: 0, fadeOut: 0, mute: false }
  const room = clearSpace(p, track, from, from + length, r.id)
  return { project: { ...room, audio, regions: [...room.regions, r] }, region: r.id }
}

/* ---- Lines drawn along the song ---- */
/** The points in song order, in 16ths. Points on a removed block are left out. */
export function points(p: Project, a: Auto, starts = blockStarts(p)): { slot: number; v: number }[] {
  return a.points
    .flatMap((q) => {
      const b = starts.get(q.block)
      return b === undefined ? [] : [{ slot: b + q.at, v: q.v }]
    })
    .sort((x, y) => x.slot - y.slot)
}
/** True when a drawn line really moves this control. Points whose block was removed don't count. */
export const hasLine = (p: Project, track: string, param: AutoParam): boolean => p.auto.some((a) => a.track === track && a.param === param && points(p, a).length > 0)
/** Height of the line at one moment. Flat before the first point and after the last. */
export function lineAt(pts: { slot: number; v: number }[], slot: number): number | null {
  if (!pts.length) return null
  const i = pts.findIndex((q) => q.slot > slot)
  if (i === 0) return pts[0].v
  if (i < 0) return pts[pts.length - 1].v
  const [a, b] = [pts[i - 1], pts[i]]
  return a.v + ((b.v - a.v) * (slot - a.slot)) / (b.slot - a.slot)
}
export const setPoint = (p: Project, id: string, old: number | null, slot: number, v: number): Project => {
  const at = anchor(p, slot)
  if (!at) return p
  return {
    ...p,
    auto: p.auto.map((a) => (a.id === id ? { ...a, points: [...a.points.filter((_, i) => i !== old), { ...at, v: Math.max(0, Math.min(1, v)) }] } : a)),
  }
}
export const dropPoint = (p: Project, id: string, i: number): Project => ({ ...p, auto: p.auto.map((a) => (a.id === id ? { ...a, points: a.points.filter((_, k) => k !== i) } : a)) })
