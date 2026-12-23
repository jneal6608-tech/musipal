import { nearestSlot } from '../booth/rhythm'
import type { ProgressEvent } from '../../db/db'

/** How often each of the 16 slots is used across some bars. */
export function shape(onsets: number[], fromBar: number, toBar: number): number[] {
  const n = Array.from({ length: 16 }, () => 0)
  for (const o of onsets) {
    const s = Math.round(o * 4)
    if (s >= fromBar * 16 && s < toBar * 16) n[s % 16]++
  }
  return n.map((v) => v / Math.max(1, toBar - fromBar))
}

/** 1 = the same rhythm, 0 = nothing in common. */
export function alike(a: number[], b: number[]): number {
  const dot = a.reduce((s, v, i) => s + v * b[i], 0)
  const len = (x: number[]) => Math.sqrt(x.reduce((s, v) => s + v * v, 0))
  const d = len(a) * len(b)
  return d ? dot / d : 0
}

export interface SwitchResult {
  /** Similarity across each planned switch, 0-1. */
  switches: { bar: number; alike: number; ok: boolean }[]
  /** Share of syllables inside the window. */
  inPocket: number
  windowMs: number
  /** Bars with at least two syllables. */
  filled: number
  passed: boolean
}

export const SWITCH_LIMIT = 0.8
export const POCKET_SHARE = 0.8
/** ±40 ms, but never more than a quarter of a slot: at quick tempos random timing would pass otherwise. */
export const pocketWindow = (bpm: number): number => Math.min(40, (15000 / bpm) * 0.25)

/** 16 bars, two planned changes of rhythm, timing inside the window. */
export function judgeSwitches(onsets: number[], bpm: number, planned: [number, number]): SwitchResult {
  const edges = [0, planned[0], planned[1], 16]
  const parts = [0, 1, 2].map((i) => shape(onsets, edges[i], edges[i + 1]))
  const switches = planned.map((bar, i) => {
    const a = alike(parts[i], parts[i + 1])
    const enough = [parts[i], parts[i + 1]].every((p) => p.reduce((x, y) => x + y, 0) >= 2)
    return { bar, alike: a, ok: enough && a <= SWITCH_LIMIT }
  })
  const windowMs = pocketWindow(bpm)
  const near = onsets.filter((o) => (Math.abs(o - nearestSlot(o)) * 60000) / bpm <= windowMs).length
  const inPocket = onsets.length ? near / onsets.length : 0
  const filled = Array.from({ length: 16 }, (_, b) => onsets.filter((o) => Math.floor(o / 4 + 0.03) === b).length >= 2).filter(Boolean).length
  return { switches, inPocket, windowMs, filled, passed: switches.every((s) => s.ok) && inPocket >= POCKET_SHARE && filled >= 14 }
}

/** Challenges that read the logbook: beaten by normal drills, no extra recording. */
export interface LogBoss {
  id: string
  emoji: string
  name: string
  goal: string
  room: 'booth' | 'voice' | 'studio'
  drill: string
  /** Progress so far and the target, both plain numbers. */
  check: (events: ProgressEvent[]) => { now: number; target: number; unit: string; beaten: boolean }
}

const best = (ev: ProgressEvent[], drill: string, met = true) => ev.filter((e) => e.drill === drill && (!met || e.met)).reduce((m, e) => Math.max(m, e.value), 0)
const least = (ev: ProgressEvent[], drill: string) => ev.filter((e) => e.drill === drill).reduce<number | null>((m, e) => (m === null ? e.value : Math.min(m, e.value)), null)
const streak = (ev: ProgressEvent[], drill: string) => {
  let run = 0
  let top = 0
  for (const e of ev.filter((x) => x.drill === drill).sort((a, b) => a.at - b.at)) top = Math.max(top, (run = e.met ? run + 1 : 0))
  return top
}

export const LOG_BOSSES: LogBoss[] = [
  { id: 'elephant', emoji: '🐘', name: 'The elephant', goal: 'Repeat a chain of 7 notes in Echo chain.', room: 'voice', drill: 'simon', check: (ev) => ((now) => ({ now, target: 7, unit: 'notes', beaten: now >= 7 }))(best(ev, 'simon')) },
  {
    id: 'clock',
    emoji: '🕰️',
    name: 'The clockmaker',
    goal: 'Come back within 20 ms after the metronome vanishes, three times.',
    room: 'booth',
    drill: 'vanish',
    check: (ev) => ((now) => ({ now, target: 3, unit: 'times', beaten: now >= 3 }))(ev.filter((e) => e.drill === 'vanish' && e.value <= 20).length),
  },
  {
    id: 'statue',
    emoji: '🗿',
    name: 'The statue',
    goal: 'Meet a steadiness target with 10 cents of wobble or less.',
    room: 'voice',
    drill: 'steadiness',
    check: (ev) => ((now) => ({ now: now ?? 0, target: 10, unit: 'cents, lower is better', beaten: now !== null && now <= 10 }))(least(ev.filter((e) => e.met), 'steadiness')),
  },
  { id: 'ears', emoji: '🦇', name: 'Bat ears', goal: 'Name 12 chords in a row in Chord quality.', room: 'studio', drill: 'chord-quality', check: (ev) => ((now) => ({ now, target: 12, unit: 'in a row', beaten: now >= 12 }))(streak(ev, 'chord-quality')) },
  { id: 'mechanic', emoji: '🔧', name: 'The mechanic', goal: 'Get every setting right in a beat puzzle.', room: 'studio', drill: 'beat-puzzle', check: (ev) => ((now) => ({ now, target: 100, unit: '% best so far', beaten: now >= 100 }))(best(ev, 'beat-puzzle', false)) },
]
