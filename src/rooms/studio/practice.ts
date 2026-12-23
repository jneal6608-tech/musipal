import { chordMidis, parseChord, QUALITIES, type Quality } from '../../audio/chords'
import type { Loop } from '../../audio/loop'
import { className } from '../../audio/notes'

type Rnd = () => number
const int = (r: Rnd, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))
const one = <T,>(r: Rnd, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]
const hits = (slots: number[], vel = 0.9) => slots.map((slot) => ({ slot, vel }))
const twice = (slots: number[]) => [...slots, ...slots.map((s) => s + 16)]

/** A plain practice loop for listening drills. */
export function randomLoop(r: Rnd = Math.random, bpm = int(r, 78, 118)): Loop {
  const root = int(r, 33, 41)
  const minor = r() < 0.6
  const kick = one(r, [[0, 7, 10], [0, 6, 10], [0, 8, 10], [0, 3, 10]])
  const third = minor ? 3 : 4
  const second = one(r, minor ? [5, 8, 10] : [5, 7])
  return {
    bpm,
    bars: 2,
    swing: 0,
    drums: { kick: hits(twice(kick)), snare: hits(twice([4, 12])), hat: hits(twice([0, 2, 4, 6, 8, 10, 12, 14]), 0.7) },
    notes: [
      ...[0, second].flatMap((d, bar) => [0, 10].map((s) => ({ inst: 'sub' as const, slot: bar * 16 + s, len: s ? 5 : 8, midi: root + d, vel: 0.8 }))),
      ...[0, second].flatMap((d, bar) => [0, third, 7].map((n) => ({ inst: 'keys' as const, slot: bar * 16, len: 14, midi: root + 24 + d + (bar && n === 3 && [8, 10].includes(d) ? 4 : n), vel: 0.7 }))),
    ],
  }
}

/** Bands for the frequency game: three broad ones first, then finer. */
export const FREQ_STEPS: { freq: number; name: string }[][] = [
  [
    { freq: 100, name: 'Bass' },
    { freq: 1000, name: 'Mids' },
    { freq: 8000, name: 'Highs' },
  ],
  [
    { freq: 80, name: 'Deep bass (80 Hz)' },
    { freq: 250, name: 'Low mids (250 Hz)' },
    { freq: 1000, name: 'Mids (1,000 Hz)' },
    { freq: 3000, name: 'Upper mids (3,000 Hz)' },
    { freq: 9000, name: 'Highs (9,000 Hz)' },
  ],
  [60, 120, 250, 500, 1000, 2500, 5000, 10000].map((freq) => ({ freq, name: `${freq.toLocaleString('en-US')} Hz` })),
]
export const FREQ_HINT: Record<number, string> = {
  60: 'the rumble you feel in your chest',
  80: 'the thump of a big drum',
  100: 'the weight of the kick and bass',
  120: 'the body of the bass',
  250: 'warmth, or mud when there’s too much',
  500: 'a boxy sound, like talking inside a cardboard box',
  1000: 'a nasal sound, like an old telephone',
  2500: 'the edge that makes voices clear',
  3000: 'bite and presence, where ears are most sensitive',
  5000: 'the crack of a snare',
  8000: 'the sizzle of hi-hats',
  9000: 'sparkle and breath',
  10000: 'air and shimmer',
}

export const chordPool = (level: number): Quality[] => {
  const ids = level < 2 ? ['', 'm'] : level < 4 ? ['', 'm', 'dim'] : level < 6 ? ['', 'm', 'dim', 'sus4', 'aug'] : ['', 'm', '7', 'maj7', 'm7', 'dim']
  return ids.map((s) => QUALITIES.find((q) => q.suffix === s)!)
}

export type Change = 'drums' | 'bass' | 'highs' | 'reverb' | 'tempo' | 'hats' | 'kick'
export const CHANGES: Record<Change, string> = {
  drums: 'The drums got quieter',
  bass: 'The bass got louder',
  highs: 'The high end was cut (EQ)',
  reverb: 'Reverb was added',
  tempo: 'The tempo changed',
  hats: 'The hi-hats disappeared',
  kick: 'One kick drum moved',
}
export const changePool = (level: number): Change[] =>
  level < 2 ? ['hats', 'reverb', 'highs'] : level < 4 ? ['hats', 'reverb', 'highs', 'drums', 'bass'] : ['reverb', 'highs', 'drums', 'bass', 'tempo', 'kick']

/** The changed version of a loop. Higher levels make smaller changes. */
export function applyChange(l: Loop, ch: Change, level: number): { loop: Loop; fx: import('../../audio/loop').Fx } {
  const ease = Math.min(1, level / 8)
  switch (ch) {
    case 'drums':
      return { loop: l, fx: { drums: 0.3 + ease * 0.25 } }
    case 'bass':
      return { loop: l, fx: { bass: 2.4 - ease * 0.7 } }
    case 'highs':
      return { loop: l, fx: { lowpass: 900 + ease * 2600 } }
    case 'reverb':
      return { loop: l, fx: { reverb: 0.45 - ease * 0.27 } }
    case 'tempo':
      return { loop: { ...l, bpm: Math.round(l.bpm * (1.12 - ease * 0.05)) }, fx: {} }
    case 'hats':
      return { loop: { ...l, drums: { ...l.drums, hat: [] } }, fx: {} }
    case 'kick':
      return { loop: { ...l, drums: { ...l.drums, kick: l.drums.kick!.map((h, i, a) => (i % (a.length / 2) === a.length / 2 - 1 ? { ...h, slot: h.slot + 3 } : h)) } }, fx: {} }
  }
}

/* ---------- Beat puzzles ---------- */

export interface Puzzle {
  level: number
  bpm: number
  swing: boolean
  kick: number[]
  snare: number[]
  /** Very quiet snare hits between the loud ones. */
  ghosts: number[]
  hats: number[]
  /** Beat (0-3) where the hi-hat rolls, if it does. */
  roll: number | null
  /** One note for each of the two bars. */
  bass: [number, number] | null
  chords: [string, string] | null
}

export const PUZZLE_STEPS = ['Boom-bap basics', 'Swing', 'Ghost notes', 'Hi-hat rolls', 'Chords and bass']
export const puzzleStep = (level: number) => Math.min(4, Math.floor(level / 2))

export function makePuzzle(level: number, r: Rnd = Math.random): Puzzle {
  const step = puzzleStep(level)
  const extra = [3, 6, 7, 9, 10, 11, 14]
  const kick = [0, ...Array.from({ length: Math.min(3, 1 + Math.floor(level / 2)) }, () => one(r, extra))]
  const ghostSpots = [2, 6, 7, 9, 14, 15]
  const root = int(r, 31, 40)
  const minor = r() < 0.6
  const move = one(r, minor ? [3, 5, 8, 10] : [5, 7, 9])
  const minorSecond = minor ? move === 5 : move === 9
  const roots = [root, root + (move > 7 ? move - 12 : move)] as [number, number]
  const roll = step >= 3 ? int(r, 0, 3) : null
  return {
    level,
    bpm: int(r, 76, 104),
    swing: step >= 1 && r() < 0.6,
    kick: [...new Set(kick)].sort((a, b) => a - b),
    snare: [4, 12],
    ghosts: step >= 2 ? [...new Set([one(r, ghostSpots), one(r, ghostSpots)])].sort((a, b) => a - b) : [],
    // Swing only shows when something lands between the 8ths, so swung puzzles use all 16 hats.
    hats: step >= 1 ? Array.from({ length: 16 }, (_, i) => i) : one(r, [[0, 2, 4, 6, 8, 10, 12, 14], [0, 4, 8, 12]]),
    roll,
    bass: step >= 4 ? roots : null,
    chords: step >= 4 ? [className(roots[0]) + (minor ? 'm' : ''), className(roots[1]) + (minorSecond ? 'm' : '')] : null,
  }
}

export type Part = 'drums' | 'bass' | 'chords'
export function puzzleLoop(p: Puzzle, parts: Part[] = ['drums', 'bass', 'chords']): Loop {
  const inRoll = (s: number) => p.roll !== null && Math.floor(s / 4) === p.roll
  const bar = (b: number) => ({
    kick: hits(p.kick.map((s) => s + b * 16)),
    snare: [...hits(p.snare.map((s) => s + b * 16)), ...hits(p.ghosts.map((s) => s + b * 16), 0.18)],
    hat: [...hits(p.hats.map((s) => s + b * 16), 0.6), ...(p.roll === null ? [] : hits([0, 1, 2, 3].map((k) => p.roll! * 4 + k + 0.5 + b * 16).filter((s) => inRoll(s - b * 16)), 0.5))],
  })
  const [a, b] = [bar(0), bar(1)]
  return {
    bpm: p.bpm,
    bars: 2,
    swing: p.swing ? 0.33 : 0,
    drums: parts.includes('drums') ? { kick: [...a.kick, ...b.kick], snare: [...a.snare, ...b.snare], hat: [...a.hat, ...b.hat] } : {},
    notes: [
      ...(p.bass && parts.includes('bass') ? p.bass.flatMap((midi, i) => p.kick.map((s, k) => ({ inst: 'sub' as const, slot: i * 16 + s, len: Math.max(1, (p.kick[k + 1] ?? 16) - s - 0.5), midi, vel: 0.8 }))) : []),
      ...(p.chords && parts.includes('chords') ? p.chords.flatMap((ch, i) => chordMidis(parseChord(ch)!, 55).map((midi) => ({ inst: 'keys' as const, slot: i * 16, len: 15, midi, vel: 0.65 }))) : []),
    ],
  }
}

export interface Answer {
  bpm: number
  swing: boolean
  kick: number[]
  snare: number[]
  ghosts: number[]
  hats: number[]
  roll: number | null
  bass: [string, string]
  chords: [string, string]
}
export const emptyAnswer = (): Answer => ({ bpm: 90, swing: false, kick: [], snare: [], ghosts: [], hats: [], roll: null, bass: ['', ''], chords: ['', ''] })

export interface Checked {
  name: string
  ok: boolean
  yours: string
  real: string
}
const slotName = (s: number) => `${Math.floor(s / 4) + 1}${['', 'e', '&', 'a'][s % 4]}`
export const slotNames = (xs: number[]): string => (xs.length ? xs.map(slotName).join(' ') : 'none')

export function checkPuzzle(p: Puzzle, a: Answer): Checked[] {
  const step = puzzleStep(p.level)
  const same = (x: number[], y: number[]) => x.length === y.length && [...x].sort((m, n) => m - n).every((v, i) => v === [...y].sort((m, n) => m - n)[i])
  const grid = (name: string, yours: number[], real: number[]): Checked => ({ name, ok: same(yours, real), yours: slotNames([...yours].sort((m, n) => m - n)), real: slotNames(real) })
  const out: Checked[] = [
    { name: 'Tempo (within 3 BPM)', ok: Math.abs(p.bpm - a.bpm) <= 3, yours: `${a.bpm}`, real: `${p.bpm}` },
    grid('Kick', a.kick, p.kick),
    grid('Snare', a.snare, p.snare),
    grid('Hi-hat', a.hats, p.hats),
  ]
  if (step >= 1) out.push({ name: 'Swing', ok: a.swing === p.swing, yours: a.swing ? 'swung' : 'straight', real: p.swing ? 'swung' : 'straight' })
  if (step >= 2) out.push(grid('Ghost notes', a.ghosts, p.ghosts))
  if (step >= 3) out.push({ name: 'Hi-hat roll', ok: a.roll === p.roll, yours: a.roll === null ? 'none' : `beat ${a.roll + 1}`, real: p.roll === null ? 'none' : `beat ${p.roll + 1}` })
  if (p.bass) p.bass.forEach((m, i) => out.push({ name: `Bass note, bar ${i + 1}`, ok: a.bass[i] === className(m), yours: a.bass[i] || 'blank', real: className(m) }))
  if (p.chords) p.chords.forEach((ch, i) => out.push({ name: `Chord, bar ${i + 1}`, ok: a.chords[i] === ch, yours: a.chords[i] || 'blank', real: ch }))
  return out
}
