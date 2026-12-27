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
  /** Which pad, on a chopped sample. */
  p?: number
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
  /** How it is played: one hit, chopped into pads, or across the keys. Missing = one hit. */
  mode?: 'hit' | 'pads' | 'keys'
  reverse?: boolean
  pads?: Pad[]
  /** Across the keys: the part that repeats while a note is held. */
  loop?: { start: number; end: number } | null
}
export interface Pad {
  start: number
  end: number
  reverse?: boolean
  pitch?: number
}
export type FxType = 'gate' | 'comp' | 'drive' | 'filter' | 'chorus' | 'delay'
export interface Fx {
  id: string
  type: FxType
  on: boolean
  /** Slider values by name. What each one means is in fx.ts. */
  v: Record<string, number>
}
export type Wave = 'sine' | 'triangle' | 'sawtooth' | 'square'
export interface Osc {
  wave: Wave
  /** Semitones above or below the note. */
  tune: number
  /** Hundredths of a semitone. */
  fine: number
  level: number
}
export interface Synth {
  a: Osc
  b: Osc
  noise: number
  /** Low-pass filter in Hz. 20000 = fully open. */
  cutoff: number
  res: number
  /** How far the filter opens at the start of each note, in octaves. */
  sweep: number
  attack: number
  decay: number
  sustain: number
  release: number
  lfo: { to: 'pitch' | 'filter' | 'volume'; rate: number; depth: number }
  /** Seconds to slide from the last note to this one. */
  glide: number
}
/** One pass at the mic. The recording itself is never changed. */
export interface Take {
  id: string
  audioId: number
  name: string
  /** Where in the recording the region's first moment is, in seconds. Below 0 if the take starts later than the region. */
  offset: number
  /** Length of the whole recording, in seconds. */
  dur: number
}
/** From this moment of the region (seconds), play this take. */
export interface Pick {
  from: number
  take: string
}
/** A stretch of vocals at one place in the song. */
export interface Region {
  id: string
  track: string
  /** The song block it belongs to. If that block is gone, the region is unplaced and silent. */
  block: string | null
  /** 16ths from the start of the block. */
  at: number
  /** Seconds. */
  length: number
  takes: Take[]
  picks: Pick[]
  gain: number
  fadeIn: number
  fadeOut: number
  mute: boolean
}
export type AutoParam = 'volume' | 'pan' | 'filter' | 'reverb' | 'delay'
/** A line drawn along the song that moves one control. Points belong to a block, so they move with it. */
export interface Auto {
  id: string
  track: string
  param: AutoParam
  points: AutoPoint[]
}
export interface AutoPoint {
  block: string
  at: number
  /** 0-1, from the bottom of the control to the top. */
  v: number
}
export interface Track {
  id: string
  name: string
  kind: 'drums' | 'notes' | 'sample' | 'vocal'
  inst?: InstrumentId | 'synth'
  synth?: Synth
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
  fx?: Fx[]
  /** Dip this track each time the kick hits: by this many dB, coming back over this many milliseconds. */
  duck?: { amount: number; release: number }
  /** The track as finished audio, to save power. Only used while `key` still matches the track. */
  frozen?: { audioId: number; key: string }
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
  regions: Region[]
  auto: Auto[]
  /** Group volumes. 1 = as mixed. */
  beat: number
  vocal: number
  /** Frozen audio, which can always be made again. */
  temp: number[]
}

export const FX_TYPES: FxType[] = ['gate', 'comp', 'drive', 'filter', 'chorus', 'delay']
export const AUTO_PARAMS: AutoParam[] = ['volume', 'pan', 'filter', 'reverb', 'delay']
/** The plainest possible tone. Everything else is up to the user. */
export const PLAIN: Synth = {
  a: { wave: 'sine', tune: 0, fine: 0, level: 1 },
  b: { wave: 'sine', tune: 0, fine: 0, level: 0 },
  noise: 0,
  cutoff: 20000,
  res: 0,
  sweep: 0,
  attack: 0.005,
  decay: 0.2,
  sustain: 1,
  release: 0.05,
  lfo: { to: 'pitch', rate: 5, depth: 0 },
  glide: 0,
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
    regions: [],
    auto: [],
    beat: 1,
    vocal: 1,
    temp: [],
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
    regions: p.regions.filter((r) => r.track !== id),
    auto: p.auto.filter((a) => a.track !== id),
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
  const same = (x: Hit) => x.s === h.s && x.d === h.d && x.p === h.p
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

/** Tracks written in the note editor, not on the step grid. */
export const usesNotes = (t: Track): boolean => t.kind === 'notes' || t.sample?.mode === 'keys'
export const isEmpty = (p: Project): boolean => !p.regions.length && p.patterns.every((x) => Object.values(x.clips).every((c) => !c.hits.length && !c.notes.length))

/** Every sound the project plays. */
export const audioOf = (p: Project): number[] => [...new Set([...p.tracks.flatMap((t) => (t.sample ? [t.sample.audioId] : [])), ...p.regions.flatMap((r) => r.takes.map((t) => t.audioId))])]
/** Point the project at the same sounds under new numbers. Frozen tracks thaw, because that audio stays behind. */
export const mapAudio = (p: Project, f: (id: number) => number): Project => ({
  ...p,
  tracks: p.tracks.map(({ frozen: _f, ...t }) => (t.sample ? { ...t, sample: { ...t.sample, audioId: f(t.sample.audioId) } } : t)),
  regions: p.regions.map((r) => ({ ...r, takes: r.takes.map((t) => ({ ...t, audioId: f(t.audioId) })) })),
  audio: p.audio.map(f),
  temp: [],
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
    isObject(c) && all(c.hits, (h) => num(h.s, 0, 1024) && num(h.v, 0, 1) && (h.p === undefined || num(h.p, 0, 15)) && (h.r === undefined || num(h.r, 1, 16))) && all(c.notes, (n) => num(n.s, 0, 1024) && num(n.l, 0, 1024) && num(n.m, 0, 127) && num(n.v, 0, 1))
  const ok =
    isObject(x) &&
    typeof x.name === 'string' &&
    num(x.bpm, 20, 400) &&
    all(x.tracks, (t) => typeof t.id === 'string' && typeof t.name === 'string' && ['drums', 'notes', 'sample', 'vocal'].includes(t.kind as string) && (t.fx === undefined || all(t.fx, (f) => FX_TYPES.includes(f.type as FxType) && isObject(f.v) && Object.values(f.v).every((v) => num(v, -1e5, 1e5)))) && (t.kind !== 'sample' || (isObject(t.sample) && num(t.sample.audioId, -1, Infinity)))) &&
    all(x.patterns, (p) => typeof p.id === 'string' && typeof p.name === 'string' && num(p.bars, 1, 64) && isObject(p.clips) && Object.values(p.clips).every(clip)) &&
    (x.patterns as unknown[]).length > 0 &&
    all(x.song, (b) => typeof b.id === 'string' && typeof b.pattern === 'string' && num(b.times, 1, 256)) &&
    Array.isArray(x.audio) &&
    (x.regions === undefined ||
      all(
        x.regions,
        (r) =>
          typeof r.id === 'string' &&
          typeof r.track === 'string' &&
          num(r.at, -1e5, 1e5) &&
          num(r.length, 0, 36000) &&
          num(r.gain, 0, 8) &&
          all(r.takes, (t) => typeof t.id === 'string' && num(t.audioId, -1, Infinity) && num(t.offset, -36000, 36000) && num(t.dur, 0, 36000)) &&
          all(r.picks, (k) => num(k.from, 0, 36000) && typeof k.take === 'string') &&
          (r.picks as unknown[]).length > 0,
      )) &&
    (x.auto === undefined || all(x.auto, (a) => typeof a.track === 'string' && AUTO_PARAMS.includes(a.param as AutoParam) && all(a.points, (q) => typeof q.block === 'string' && num(q.at, 0, 1e5) && num(q.v, 0, 1))))
  if (!ok) return null
  const { id: _id, ...p } = x as unknown as Project
  return upgrade(p)
}
