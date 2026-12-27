import { db, getBlob } from '../db/db'
import { playDrum, type DrumId } from './drums'
import { getAudioContext, scheduleClick } from './engine'

export type BeatKind = 'click' | 'boombap' | 'trap' | 'simple' | 'silent' | `user:${number}`

/** Plain practice loops for keeping time. Slots are 16ths (0-15). */
const LOOPS: Record<'boombap' | 'trap' | 'simple', Partial<Record<DrumId, number[]>>> = {
  simple: { kick: [0, 8], snare: [4, 12], hat: [0, 4, 8, 12] },
  boombap: { kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  trap: { kick: [0, 6, 10], clap: [8], hat: [0, 2, 4, 6, 8, 9, 10, 12, 14, 15] },
}

export interface LoadedBeat {
  buffer: AudioBuffer
  bpm: number
  downbeat: number
}

const cache = new Map<number, LoadedBeat>()
export async function loadUserBeat(kind: BeatKind): Promise<LoadedBeat | null> {
  if (!kind.startsWith('user:')) return null
  const id = Number(kind.slice(5))
  const row = await db.beats.get(id)
  if (!row) return null
  const hit = cache.get(id)
  if (hit) return { ...hit, bpm: row.bpm, downbeat: row.downbeat }
  const blob = await getBlob(row.audioId)
  if (!blob) return null
  const buffer = await getAudioContext().decodeAudioData(await blob.arrayBuffer())
  const b = { buffer, bpm: row.bpm, downbeat: row.downbeat }
  cache.clear() // keep only one decoded beat in memory
  cache.set(id, b)
  return b
}

export interface BeatOptions {
  kind: BeatKind
  bpm: number
  /** AudioContext time of bar 1, beat 1. */
  t0: number
  /** Bars to play. Infinity = until stopped. */
  bars: number
  countInBeats?: number
  /** Return true to silence a beat (counted from bar 1). */
  muted?: (beat: number) => boolean
  /** Extra clicks marking a rhythm to copy, in beats. */
  cues?: number[]
  /** Repeat the cues every this many bars. */
  cueBars?: number
  user?: LoadedBeat | null
  /** Loop only part of the loaded audio (used for copying a flow by ear). */
  section?: { fromBar: number; bars: number }
  volume?: number
}

/** Plays a beat, scheduling one bar at a time so long sessions stay light. */
export function startBeat(c: AudioContext, o: BeatOptions): { stop: () => void } {
  const out = c.createGain()
  out.gain.value = o.volume ?? 0.8
  out.connect(c.destination)
  const cueOut = c.createGain()
  cueOut.gain.value = 0.9
  cueOut.connect(c.destination)
  // Clicks have their own way out, so stopping silences the ones already lined up.
  const clickOut = c.createGain()
  clickOut.gain.value = (o.volume ?? 0.8) / 0.8
  clickOut.connect(c.destination)
  const spb = 60 / o.bpm
  for (let i = o.countInBeats ?? 4; i > 0; i--) scheduleClick(c, o.t0 - i * spb, { accent: i === (o.countInBeats ?? 4), gain: 0.4, out: clickOut })

  let src: AudioBufferSourceNode | null = null
  if (o.user) {
    src = c.createBufferSource()
    src.buffer = o.user.buffer
    src.playbackRate.value = o.bpm / o.user.bpm
    const barLen = 240 / o.user.bpm
    const from = o.user.downbeat + (o.section?.fromBar ?? 0) * barLen
    const loopBars = o.section?.bars ?? Math.max(1, Math.floor((o.user.buffer.duration - from + 0.05) / barLen))
    src.loop = true
    src.loopStart = from
    src.loopEnd = Math.min(o.user.buffer.duration, from + loopBars * barLen)
    src.connect(out)
    src.start(o.t0, from)
    if (Number.isFinite(o.bars)) src.stop(o.t0 + o.bars * 4 * spb)
  }

  let bar = 0
  const schedule = () => {
    while (bar < o.bars && o.t0 + (bar - 1) * 4 * spb < c.currentTime) {
      const at = (slot: number) => o.t0 + (bar * 4 + slot / 4) * spb
      const on = (slot: number) => !o.muted?.(bar * 4 + slot / 4)
      if (o.kind === 'click') for (let b = 0; b < 4; b++) on(b * 4) && scheduleClick(c, at(b * 4), { accent: b === 0, gain: 0.4, out: clickOut })
      else if (o.kind in LOOPS)
        for (const [drum, slots] of Object.entries(LOOPS[o.kind as keyof typeof LOOPS]))
          for (const s of slots) if (on(s)) playDrum(c, drum as DrumId, at(s), 0.8, out)
      const round = o.cueBars ? Math.floor(bar / o.cueBars) * o.cueBars * 4 : 0
      for (const q of o.cues ?? []) if (q + round >= bar * 4 && q + round < (bar + 1) * 4) playDrum(c, 'rim', o.t0 + (q + round) * spb, 1, cueOut)
      bar++
    }
  }
  schedule()
  const timer = window.setInterval(schedule, 200)
  return {
    stop: () => {
      window.clearInterval(timer)
      try {
        src?.stop()
      } catch {
        /* already stopped */
      }
      out.disconnect()
      cueOut.disconnect()
      clickOut.disconnect()
    },
  }
}
