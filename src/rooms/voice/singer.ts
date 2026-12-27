import { useLiveQuery } from 'dexie-react-hooks'
import { PitchDetector } from 'pitchy'
import { useCallback, useEffect, useRef, useState } from 'react'
import { startCapture, type Capture } from '../../audio/capture'
import { openMic, resumeAudio, stopStream } from '../../audio/engine'
import { freqToMidi } from '../../audio/notes'
import { db } from '../../db/db'
import { correctTime } from '../../shell/latency/analysis'
import { getLatencyOffsetMs } from '../../shell/latency/latencyStore'
import type { Reading } from './scoring'

const WINDOW = 2048
const EVERY_MS = 25 // about 40 readings a second
const MIN_RMS = 0.008 // quieter than this is treated as silence
const MIN_CLARITY = 0.88 // less clear than this is breath or noise, not a note
const LOUD_RMS = 0.15

let detector: PitchDetector<Float32Array<ArrayBuffer>> | null = null

export function readPitch(buf: Float32Array<ArrayBuffer>, sampleRate: number): { midi: number | null; rms: number } {
  detector ??= PitchDetector.forFloat32Array(WINDOW) as PitchDetector<Float32Array<ArrayBuffer>>
  let sum = 0
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
  const rms = Math.sqrt(sum / buf.length)
  if (rms < MIN_RMS) return { midi: null, rms }
  const [hz, clarity] = detector.findPitch(buf, sampleRate)
  if (clarity < MIN_CLARITY || hz < 55 || hz > 1400) return { midi: null, rms }
  return { midi: freqToMidi(hz), rms }
}

export interface Range {
  low: number
  high: number
  tested: boolean
  lastAt?: number
}

/** Until the range finder has been used, drills stay in a safe middle area. */
export const DEFAULT_RANGE: Range = { low: 50, high: 64, tested: false }

export async function getRange(): Promise<Range> {
  const last = await db.rangeTests.orderBy('at').last()
  return last ? { low: last.low, high: last.high, tested: true, lastAt: last.at } : DEFAULT_RANGE
}
export const useRange = (): Range => useLiveQuery(getRange, [], DEFAULT_RANGE)

export const today = (): string => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** Today's date, which moves on by itself if the app is left open overnight. */
export function useDay(): string {
  const [day, setDay] = useState(today)
  useEffect(() => {
    const check = () => setDay(today())
    const timer = window.setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return day
}
export const useVoiceCareMinutes = (): number => {
  const day = useDay()
  return useLiveQuery(async () => ((await db.voiceCare.get(day))?.ms ?? 0) / 60000, [day], 0)
}

async function addVoiceCare(ms: number): Promise<void> {
  if (ms < 100) return
  await db.transaction('rw', db.voiceCare, async () => {
    const day = today()
    const cur = await db.voiceCare.get(day)
    await db.voiceCare.put({ day, ms: (cur?.ms ?? 0) + ms })
  })
}

/** Listens to the mic and reports the sung pitch about 40 times a second. */
export class PitchTracker {
  readings: Reading[] = []
  latest: Reading | null = null
  onReading: ((r: Reading) => void) | null = null
  private stream: MediaStream | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private timer = 0
  private cap: { stop: () => Promise<Capture> } | null = null
  private careMs = 0
  private closed = false

  async open(record: boolean): Promise<AudioContext> {
    const c = await resumeAudio()
    const [stream, offset, range] = await Promise.all([openMic(), getLatencyOffsetMs(), getRange()])
    if (this.closed) {
      stopStream(stream)
      throw new Error('closed')
    }
    this.stream = stream
    this.source = c.createMediaStreamSource(stream)
    const an = c.createAnalyser()
    an.fftSize = WINDOW
    this.source.connect(an)
    if (record) {
      const cap = await startCapture(c, stream)
      if (this.closed) {
        void cap.stop()
        this.source.disconnect()
        stopStream(stream)
        throw new Error('closed')
      }
      this.cap = cap
    }
    const buf = new Float32Array(WINDOW)
    const half = WINDOW / c.sampleRate / 2
    this.timer = window.setInterval(() => {
      an.getFloatTimeDomainData(buf)
      const { midi, rms } = readPitch(buf, c.sampleRate)
      const r: Reading = { t: correctTime(c.currentTime - half, offset), midi, rms }
      this.latest = r
      this.readings.push(r)
      if (rms > LOUD_RMS || (range.tested && midi !== null && midi > range.high - 2)) this.careMs += EVERY_MS
      if (this.careMs > 5000) this.flushCare()
      this.onReading?.(r)
    }, EVERY_MS)
    return c
  }

  private flushCare() {
    const ms = this.careMs
    this.careMs = 0
    addVoiceCare(ms).catch(() => {})
  }

  async close(): Promise<Capture | null> {
    this.closed = true
    window.clearInterval(this.timer)
    this.flushCare()
    const cap = this.cap ? await this.cap.stop() : null
    this.cap = null
    this.source?.disconnect()
    stopStream(this.stream)
    this.stream = null
    return cap
  }
}

/** React wrapper: start/stop listening, and a smoothed live reading for display. */
export function useSinger() {
  const tracker = useRef<PitchTracker | null>(null)
  const [live, setLive] = useState<Reading | null>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const stop = useCallback(async () => {
    const t = tracker.current
    tracker.current = null
    setRunning(false)
    setLive(null)
    return t ? { readings: t.readings, capture: await t.close() } : { readings: [] as Reading[], capture: null }
  }, [])

  const start = useCallback(
    async (opts: { record?: boolean; onReading?: (r: Reading) => void } = {}) => {
      if (tracker.current) await stop()
      setError(null)
      const t = new PitchTracker()
      tracker.current = t
      let n = 0
      t.onReading = (r) => {
        opts.onReading?.(r)
        if (n++ % 3 === 0) {
          const last = t.readings.slice(-5).map((x) => x.midi).filter((m): m is number => m !== null).sort((a, b) => a - b)
          setLive({ ...r, midi: r.midi === null || !last.length ? r.midi : last[Math.floor(last.length / 2)] })
        }
      }
      try {
        const c = await t.open(!!opts.record)
        setRunning(true)
        return { c, tracker: t }
      } catch (e) {
        if (tracker.current === t) {
          tracker.current = null
          setError(e instanceof Error ? e.message : String(e))
        }
        throw e
      }
    },
    [stop],
  )

  useEffect(
    () => () => {
      tracker.current?.close()
      tracker.current = null
    },
    [],
  )

  return { start, stop, running, live, error }
}

/** Cut the piece of a recording between two corrected times. */
export function sliceCapture(cap: Capture, from: number, to: number, offsetMs: number): Float32Array {
  const idx = (t: number) => Math.round((t + offsetMs / 1000 - cap.startTime) * cap.sampleRate)
  return cap.samples.slice(Math.max(0, idx(from)), Math.max(0, idx(to)))
}
