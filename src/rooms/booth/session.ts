import { useCallback, useEffect, useRef, useState } from 'react'
import { loadUserBeat, startBeat, type BeatKind, type BeatOptions } from '../../audio/beat'
import { startCapture } from '../../audio/capture'
import { loadCaptureWorklet, openMic, resumeAudio, sleep, stopStream } from '../../audio/engine'
import { playSamples } from '../../audio/synth'
import { encodeWav } from '../../audio/wav'
import type { RoomTag } from '../../app/rooms'
import type { Take } from '../../db/db'
import { correctTime } from '../../shell/latency/analysis'
import { getLatencyOffsetMs } from '../../shell/latency/latencyStore'
import { saveTake } from '../../shell/recorder/takes'
import { detectOnsets } from './rhythm'

export interface SessionResult {
  /** Your voice only, lined up so sample 0 is bar 1, beat 1. */
  voice: Float32Array
  sampleRate: number
  /** Syllable starts, in beats, corrected for latency. */
  onsets: number[]
  bpm: number
  bars: number
  beat: BeatKind
}

export interface RunOptions {
  bpm: number
  bars: number
  beat: BeatKind
  muted?: BeatOptions['muted']
  cues?: number[]
  countInBeats?: number
}

export type Phase = 'idle' | 'countin' | 'rec'

/** Records you over a beat, then measures where every syllable landed. */
export function useSession() {
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState<string | null>(null)
  const clock = useRef<{ c: AudioContext; t0: number; spb: number } | null>(null)
  const cancel = useRef<(() => void) | null>(null)

  /** Current position in beats (negative during the count-in), or null when idle. */
  const getBeat = useCallback(() => {
    const k = clock.current
    return k ? (k.c.currentTime - k.t0) / k.spb : null
  }, [])

  /** `false` = finish now and keep what was recorded; unmounting throws it away. */
  const finish = useRef(false)

  const run = useCallback(async (o: RunOptions): Promise<SessionResult | null> => {
    cancel.current?.()
    setError(null)
    finish.current = false
    let dead = false
    let stream: MediaStream | null = null
    let beat: { stop: () => void } | null = null
    let cap: Awaited<ReturnType<typeof startCapture>> | null = null
    const end = () => {
      dead = true
      beat?.stop()
      stopStream(stream)
      // Otherwise it goes on storing silence until the app is reloaded.
      void cap?.stop()
      cap = null
      clock.current = null
    }
    cancel.current = end
    try {
      const c = await resumeAudio()
      if (dead) return null
      const [user, offset] = await Promise.all([loadUserBeat(o.beat), getLatencyOffsetMs()])
      // Loading this restarts Chrome's sound output the first time, so it comes before the mic opens.
      await loadCaptureWorklet(c)
      if (dead) return null
      stream = await openMic()
      if (!dead) cap = await startCapture(c, stream)
      if (dead) {
        end()
        return null
      }
      // A loaded beat that has been removed since: keep time with drums instead of silence.
      const kind: BeatKind = o.beat.startsWith('user:') && !user ? 'boombap' : o.beat
      const spb = 60 / o.bpm
      const countInBeats = o.countInBeats ?? 4
      const t0 = c.currentTime + 0.3 + countInBeats * spb
      beat = startBeat(c, { ...o, kind, t0, user, countInBeats })
      clock.current = { c, t0, spb }
      setPhase('countin')
      while (!dead && c.currentTime < t0) await sleep(30)
      if (dead) return null
      setPhase('rec')
      const stopAt = t0 + o.bars * 4 * spb
      while (!dead && !finish.current && c.currentTime < stopAt) await sleep(50)
      if (dead) return null
      const endAt = Math.min(stopAt, c.currentTime)
      if (finish.current) beat.stop()
      await sleep(250 + Math.max(0, offset))
      if (dead || !cap) return null
      const rec = await cap.stop()
      cap = null
      if (dead) return null
      end()
      cancel.current = null
      setPhase('idle')
      const from = Math.round((t0 + offset / 1000 - rec.startTime) * rec.sampleRate)
      const to = Math.round((endAt + 0.15 + offset / 1000 - rec.startTime) * rec.sampleRate)
      const voice = rec.samples.slice(Math.max(0, from), Math.max(0, to))
      // Include a little before bar 1, so a syllable that comes in early still counts.
      const lead = Math.max(0, from - Math.round(0.25 * rec.sampleRate))
      const onsets = detectOnsets(rec.samples.subarray(lead, to), rec.sampleRate)
        .map((t) => (correctTime(rec.startTime + lead / rec.sampleRate + t, offset) - t0) / spb)
        .filter((b) => b > -0.4)
      const bars = Math.max(1, Math.ceil((endAt - t0) / (4 * spb) - 0.05))
      return { voice, sampleRate: rec.sampleRate, onsets, bpm: o.bpm, bars: Math.min(bars, o.bars), beat: kind }
    } catch (e) {
      end()
      setPhase('idle')
      setError(e instanceof Error ? e.message : String(e))
      return null
    }
  }, [])

  useEffect(() => () => cancel.current?.(), [])

  return { run, phase, error, getBeat, finish: () => (finish.current = true) }
}

/** Hear a result again, with or without its beat. */
export async function playBack(r: SessionResult, withBeat: boolean): Promise<() => void> {
  const c = await resumeAudio()
  const user = withBeat ? await loadUserBeat(r.beat) : null
  const t0 = c.currentTime + 0.15
  const v = playSamples(c, r.voice, r.sampleRate, t0, 1.3)
  const b = withBeat ? startBeat(c, { kind: r.beat, bpm: r.bpm, t0, bars: r.bars, countInBeats: 0, user, volume: 0.5 }) : null
  return () => {
    try {
      v.stop()
    } catch {
      /* already finished */
    }
    b?.stop()
  }
}

export interface FlowSettings {
  onsets: number[]
  bars: number
  spread?: number
}

/** Save a session as a take. The syllable positions are kept, so it can be a ghost later. */
export async function saveSession(r: SessionResult, drill: string, results?: Take['results'], room: RoomTag = 'booth', spread?: number): Promise<number> {
  const blob = encodeWav(r.voice, r.sampleRate)
  const flow: FlowSettings = { onsets: r.onsets.map((o) => Math.round(o * 1000) / 1000), bars: r.bars, spread }
  return saveTake({ blob, mimeType: 'audio/wav', durationMs: (r.voice.length / r.sampleRate) * 1000 }, { room, drill, bpm: r.bpm, results, settings: { flow } })
}

export const flowOf = (t: Take): FlowSettings | null => (t.settings?.flow as FlowSettings | undefined) ?? null
