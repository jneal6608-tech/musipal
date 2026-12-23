import { readPitch } from '../voice/singer'
import type { Reading } from '../voice/scoring'
import { median } from './rhythm'

/** Loudness (dB) and pitch every 50 ms through a recording. Times are in seconds. */
export function contour(x: Float32Array, sr: number): { t: number; db: number; midi: number | null }[] {
  const win = 2048
  const hop = Math.round(sr * 0.05)
  const buf = new Float32Array(win)
  const out: { t: number; db: number; midi: number | null }[] = []
  for (let i = 0; i + win <= x.length; i += hop) {
    buf.set(x.subarray(i, i + win))
    const r = readPitch(buf, sr)
    out.push({ t: i / sr, db: 20 * Math.log10(1e-6 + r.rms), midi: r.midi })
  }
  return out
}

export interface VoiceStats {
  /** Average loudness while the voice is sounding, in dB (closer to 0 = louder). */
  loudness: number
  /** Gap between the quietest and loudest parts of the voice, in dB. */
  dynamics: number
  pitch: number | null
  /** How far the pitch moves around, in semitones. */
  movement: number
}

export function voiceStats(c: { db: number; midi: number | null }[]): VoiceStats {
  const dbs = c.map((p) => p.db).sort((a, b) => a - b)
  const top = dbs[Math.floor(dbs.length * 0.95)] ?? -120
  const on = c.filter((p) => p.db > top - 25)
  const q = (xs: number[], f: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * f))] ?? 0
  const ds = on.map((p) => p.db)
  const ms = on.filter((p): p is { db: number; midi: number } => p.midi !== null).map((p) => p.midi)
  return {
    loudness: median(ds),
    dynamics: q(ds, 0.9) - q(ds, 0.1),
    pitch: ms.length > 3 ? median(ms) : null,
    movement: ms.length > 3 ? q(ms, 0.9) - q(ms, 0.1) : 0,
  }
}

export type { Reading }
