import type { DrumId } from '../../../audio/drums'
import type { InstrumentId } from '../../../audio/instruments'

/**
 * A production lab project. The lab is an instrument: every hit and note in
 * here was put in by the user. Nothing is ever filled in for them.
 */
export interface Hit {
  /** 16th-note position from the start of the pattern. */
  s: number
  /** Loudness, 0-1. */
  v: number
  /** Which drum. Unused on sample tracks. */
  d?: DrumId
  /** Split one step into several quick hits (a roll). */
  r?: number
}
export interface Note {
  s: number
  /** Length in 16ths. */
  l: number
  /** Pitch as a MIDI number (60 = middle C). */
  m: number
  v: number
}
export interface Clip {
  hits: Hit[]
  notes: Note[]
}
export interface Pattern {
  id: string
  name: string
  bars: number
  /** One clip per track id. A missing clip is an empty one. */
  clips: Record<string, Clip>
}
export interface Lane {
  volume: number
  tune: number
  length: number
}
export interface Sample {
  audioId: number
  name: string
  /** Part of the file to play, in seconds. */
  start: number
  end: number
  /** Semitones up or down. Also changes the speed, like a record player. */
  pitch: number
  /** The sample's own tempo, if it should follow the project's tempo. */
  bpm: number | null
}
export interface Track {
  id: string
  name: string
  kind: 'drums' | 'notes' | 'sample'
  inst?: InstrumentId
  lanes?: Partial<Record<DrumId, Lane>>
  sample?: Sample
  volume: number
  pan: number
  /** EQ in decibels. */
  low: number
  mid: number
  high: number
  reverb: number
  mute: boolean
  solo: boolean
}
export interface Block {
  id: string
  pattern: string
  times: number
  /** Tracks that sit out during this block. */
  muted: string[]
}
export interface Project {
  id?: number
  name: string
  createdAt: number
  updatedAt: number
  bpm: number
  swing: number
  /** Only highlights rows in the note editor. It never restricts or adds notes. */
  key: { root: number; minor: boolean } | null
  tracks: Track[]
  patterns: Pattern[]
  song: Block[]
  volume: number
  limiter: boolean
  /** Sounds this project brought in, so deleting it can clean up. */
  audio: number[]
}

export const DRUMS: { id: DrumId; name: string }[] = [
  { id: 'kick', name: 'Kick' },
  { id: 'snare', name: 'Snare' },
  { id: 'clap', name: 'Clap' },
  { id: 'hat', name: 'Hi-hat' },
  { id: 'openhat', name: 'Open hat' },
  { id: 'rim', name: 'Rim' },
  { id: 'tom', name: 'Tom' },
  { id: 'perc', name: 'Perc' },
]
export const LANE: Lane = { volume: 1, tune: 1, length: 1 }
export const EMPTY: Clip = { hits: [], notes: [] }

let n = 0
export const uid = (): string => `${Date.now().toString(36)}${(n++).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`

export const newTrack = (kind: Track['kind'], name: string, extra: Partial<Track> = {}): Track => ({ id: uid(), name, kind, volume: 0.8, pan: 0, low: 0, mid: 0, high: 0, reverb: 0, mute: false, solo: false, ...extra })
const newPattern = (name: string, bars = 1): Pattern => ({ id: uid(), name, bars, clips: {} })

/** An empty project: instruments ready, no notes. */
export function newProject(name: string, bpm = 90): Project {
  const now = Date.now()
  const a = newPattern('A')
  return {
    name,
    createdAt: now,
    updatedAt: now,
    bpm,
    swing: 0,
    key: null,
    tracks: [newTrack('drums', 'Drums'), newTrack('notes', '808 bass', { inst: 'sub' }), newTrack('notes', 'Keys', { inst: 'keys' })],
    patterns: [a],
    song: [{ id: uid(), pattern: a.id, times: 4, muted: [] }],
    volume: 0.8,
    limiter: true,
    audio: [],
  }
}

export const clipOf = (p: Pattern, track: string): Clip => p.clips[track] ?? EMPTY
export const slotsOf = (p: Pattern): number => p.bars * 16
const swap = <T extends { id: string }>(xs: T[], id: string, f: (x: T) => T): T[] => xs.map((x) => (x.id === id ? f(x) : x))

export const editTrack = (p: Project, id: string, part: Partial<Track>): Project => ({ ...p, tracks: swap(p.tracks, id, (t) => ({ ...t, ...part })) })
export const editPattern = (p: Project, id: string, part: Partial<Pattern>): Project => ({ ...p, patterns: swap(p.patterns, id, (x) => ({ ...x, ...part })) })
export const editClip = (p: Project, pattern: string, track: string, f: (c: Clip) => Clip): Project => ({
  ...p,
  patterns: swap(p.patterns, pattern, (x) => ({ ...x, clips: { ...x.clips, [track]: f(clipOf(x, track)) } })),
})
export const editBlock = (p: Project, id: string, part: Partial<Block>): Project => ({ ...p, song: swap(p.song, id, (b) => ({ ...b, ...part })) })

export function removeTrack(p: Project, id: string): Project {
  return {
    ...p,
    tracks: p.tracks.filter((t) => t.id !== id),
    patterns: p.patterns.map((x) => ({ ...x, clips: Object.fromEntries(Object.entries(x.clips).filter(([k]) => k !== id)) })),
    song: p.song.map((b) => ({ ...b, muted: b.muted.filter((m) => m !== id) })),
  }
}
const nextName = (p: Project): string => {
  const used = new Set(p.patterns.map((x) => x.name))
  return [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((c) => !used.has(c)) ?? `${p.patterns.length + 1}`
}
export function addPattern(p: Project, copyOf?: string): { project: Project; id: string } {
  const src = p.patterns.find((x) => x.id === copyOf)
  const x: Pattern = src ? { ...src, id: uid(), name: nextName(p), clips: { ...src.clips } } : newPattern(nextName(p), p.patterns[0]?.bars ?? 1)
  return { project: { ...p, patterns: [...p.patterns, x] }, id: x.id }
}
export const removePattern = (p: Project, id: string): Project => (p.patterns.length < 2 ? p : { ...p, patterns: p.patterns.filter((x) => x.id !== id), song: p.song.filter((b) => b.pattern !== id) })

/** Put a hit in, change its loudness or roll, or take it out if it is already exactly like that. */
export function toggleHit(c: Clip, h: Hit): Clip {
  const same = (x: Hit) => x.s === h.s && x.d === h.d
  const old = c.hits.find(same)
  const rest = c.hits.filter((x) => !same(x))
  return { ...c, hits: old && old.v === h.v && (old.r ?? 1) === (h.r ?? 1) ? rest : [...rest, h] }
}

export interface Section {
  pattern: Pattern
  /** First 16th of this section in the whole timeline. */
  from: number
  slots: number
  muted: string[]
  block: string | null
}
/** What plays, in order: one pattern on its own, or the whole song with repeats written out. */
export function timeline(p: Project, what: { pattern: string } | 'song'): Section[] {
  if (what !== 'song') {
    const x = p.patterns.find((y) => y.id === what.pattern) ?? p.patterns[0]
    return [{ pattern: x, from: 0, slots: slotsOf(x), muted: [], block: null }]
  }
  let from = 0
  return p.song.flatMap((b) => {
    const x = p.patterns.find((y) => y.id === b.pattern)
    if (!x) return []
    return Array.from({ length: b.times }, () => {
      const s = { pattern: x, from, slots: slotsOf(x), muted: b.muted, block: b.id }
      from += s.slots
      return s
    })
  })
}
export const totalSlots = (t: Section[]): number => t.reduce((a, s) => a + s.slots, 0)
export const secondsOf = (p: Project, t: Section[]): number => (totalSlots(t) * 15) / p.bpm

export function audible(p: Project, t: Track, muted: string[] = []): boolean {
  return !t.mute && !muted.includes(t.id) && (!p.tracks.some((x) => x.solo) || t.solo)
}

export const isEmpty = (p: Project): boolean => p.patterns.every((x) => Object.values(x.clips).every((c) => !c.hits.length && !c.notes.length))

/** Every sound the project plays. */
export const audioOf = (p: Project): number[] => [...new Set(p.tracks.flatMap((t) => (t.sample ? [t.sample.audioId] : [])))]
/** Point the project at the same sounds under new numbers. */
export const mapAudio = (p: Project, f: (id: number) => number): Project => ({
  ...p,
  tracks: p.tracks.map((t) => (t.sample ? { ...t, sample: { ...t.sample, audioId: f(t.sample.audioId) } } : t)),
  audio: p.audio.map(f),
})

/**
 * Fill in anything a project from an older MusicPal doesn't have yet. New fields get
 * their neutral value here, so an old project looks and sounds the way it was left.
 */
export function upgrade(p: Project): Project {
  const { tracks: _t, patterns: _p, song: _s, ...rest } = newProject(p.name, p.bpm)
  return {
    ...rest,
    ...p,
    tracks: p.tracks.map((t) => ({ ...newTrack(t.kind, t.name), ...t })),
    song: p.song.map((b) => ({ ...b, muted: b.muted ?? [] })),
  }
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const num = (x: unknown, min: number, max: number): x is number => typeof x === 'number' && x >= min && x <= max
const all = (x: unknown, ok: (o: Record<string, unknown>) => boolean): boolean => Array.isArray(x) && x.every((y) => isObject(y) && ok(y))

/** Check a project that came from a file. Returns null if it could not have been made by the lab. */
export function readProject(x: unknown): Project | null {
  const clip = (c: unknown) =>
    isObject(c) && all(c.hits, (h) => num(h.s, 0, 1024) && num(h.v, 0, 1) && (h.r === undefined || num(h.r, 1, 16))) && all(c.notes, (n) => num(n.s, 0, 1024) && num(n.l, 0, 1024) && num(n.m, 0, 127) && num(n.v, 0, 1))
  const ok =
    isObject(x) &&
    typeof x.name === 'string' &&
    num(x.bpm, 20, 400) &&
    all(x.tracks, (t) => typeof t.id === 'string' && typeof t.name === 'string' && ['drums', 'notes', 'sample'].includes(t.kind as string) && (t.kind !== 'sample' || (isObject(t.sample) && num(t.sample.audioId, 1, Infinity)))) &&
    all(x.patterns, (p) => typeof p.id === 'string' && typeof p.name === 'string' && num(p.bars, 1, 64) && isObject(p.clips) && Object.values(p.clips).every(clip)) &&
    (x.patterns as unknown[]).length > 0 &&
    all(x.song, (b) => typeof b.id === 'string' && typeof b.pattern === 'string' && num(b.times, 1, 256)) &&
    Array.isArray(x.audio)
  if (!ok) return null
  const { id: _id, ...p } = x as unknown as Project
  return upgrade(p)
}
