import { clipOf, editTrack, type Pad, type Project, type Sample } from './project'

/** Cutting a sound into pads. The recording stays whole; a pad is only a start and an end. */
export const MAX_PADS = 16
const SHORTEST = 0.02

const usesPads = (p: Project, track: string) => p.patterns.some((x) => clipOf(x, track).hits.some((h) => h.p !== undefined))
const setSample = (p: Project, track: string, part: Partial<Sample>): Project => editTrack(p, track, { sample: { ...p.tracks.find((t) => t.id === track)!.sample!, ...part } })
const padsOf = (p: Project, track: string): Pad[] => p.tracks.find((t) => t.id === track)?.sample?.pads ?? []

/**
 * Cut whichever pad covers this moment into two. Pads are numbered left to right until
 * some are used in a pattern. After that, new ones go to the end, so nothing already written changes.
 */
export function cutPad(p: Project, track: string, at: number): Project {
  const pads = padsOf(p, track)
  const i = pads.findIndex((x) => at > x.start + SHORTEST && at < x.end - SHORTEST)
  if (i < 0 || pads.length >= MAX_PADS) return p
  const old = pads[i]
  const [left, right] = [{ ...old, end: at }, { ...old, start: at }]
  const next = usesPads(p, track) ? [...pads.map((x, k) => (k === i ? left : x)), right] : [...pads.slice(0, i), left, right, ...pads.slice(i + 1)].sort((a, b) => a.start - b.start)
  return setSample(p, track, { pads: next })
}
export function evenPads(p: Project, track: string, n: number): Project {
  const s = p.tracks.find((t) => t.id === track)!.sample!
  const each = (s.end - s.start) / n
  return setSample(p, track, { pads: Array.from({ length: n }, (_, i) => ({ start: s.start + i * each, end: s.start + (i + 1) * each })) })
}
export const setPad = (p: Project, track: string, i: number, part: Partial<Pad>): Project => setSample(p, track, { pads: padsOf(p, track).map((x, k) => (k === i ? { ...x, ...part } : x)) })
/** Remove a pad and the hits that played it. Hits on later pads keep playing the same sound. */
export function removePad(p: Project, track: string, i: number): Project {
  const q = setSample(p, track, { pads: padsOf(p, track).filter((_, k) => k !== i) })
  return {
    ...q,
    patterns: q.patterns.map((x) => {
      const c = clipOf(x, track)
      if (!c.hits.some((h) => h.p !== undefined && h.p >= i)) return x
      return { ...x, clips: { ...x.clips, [track]: { ...c, hits: c.hits.filter((h) => h.p !== i).map((h) => (h.p !== undefined && h.p > i ? { ...h, p: h.p - 1 } : h)) } } }
    }),
  }
}
