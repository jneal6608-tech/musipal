/**
 * Pure maths for latency calibration (no audio, no browser) so it can be
 * tested automatically.
 *
 * The idea: the app schedules clicks at known times. The mic recording is
 * stamped with the same clock. For each click we look in a window around
 * the click time for the moment the recorded sound starts (its onset).
 * Onset time − click time = latency for that click.
 */

export interface DetectOptions {
  /** How long before each click to start looking (ms). Claps can be early. */
  beforeMs: number
  /** How long after each click to keep looking (ms). */
  afterMs: number
  /**
   * Measure background noise only before this time (seconds). Set it to
   * the first count-in click so loud count-in clicks aren't mistaken for
   * background noise. Defaults to the start of the first click's window.
   */
  noiseUntil?: number
}

export function detectOffsets(
  samples: Float32Array,
  sampleRate: number,
  startTime: number,
  clickTimes: number[],
  opts: DetectOptions,
): (number | null)[] {
  if (clickTimes.length === 0) return []
  const idx = (t: number) => Math.round((t - startTime) * sampleRate)

  // Background noise: the quiet part before the first click.
  const noiseUntil = Math.min(opts.noiseUntil ?? Infinity, clickTimes[0] - opts.beforeMs / 1000)
  const noiseEnd = Math.max(0, Math.min(samples.length, idx(noiseUntil)))
  let noise = 0
  for (let i = 0; i < noiseEnd; i++) noise = Math.max(noise, Math.abs(samples[i]))

  return clickTimes.map((t) => {
    const from = Math.max(0, idx(t - opts.beforeMs / 1000))
    const to = Math.min(samples.length, idx(t + opts.afterMs / 1000))
    if (to <= from) return null
    let peak = 0
    for (let i = from; i < to; i++) peak = Math.max(peak, Math.abs(samples[i]))
    // Must stand clearly above the background noise to count.
    if (peak < 0.01 || peak < noise * 3) return null
    const threshold = Math.max(peak * 0.3, noise * 1.5)
    for (let i = from; i < to; i++) {
      if (Math.abs(samples[i]) >= threshold) {
        return (startTime + i / sampleRate - t) * 1000
      }
    }
    return null
  })
}

export function median(xs: number[]): number {
  if (xs.length === 0) return NaN
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export interface LatencySummary {
  offsetMs: number
  /** Typical distance of a single hit from the middle value (ms). Smaller = more consistent. */
  spreadMs: number
  hits: number
  total: number
}

export function summarize(offsets: (number | null)[]): LatencySummary {
  const hits = offsets.filter((o): o is number => o !== null)
  const mid = median(hits)
  const spread = median(hits.map((h) => Math.abs(h - mid)))
  return { offsetMs: mid, spreadMs: spread, hits: hits.length, total: offsets.length }
}

export type Method = 'loopback' | 'clap'

export interface Verdict {
  ok: boolean
  message: string
}

/**
 * Is this measurement trustworthy? (A check on the measurement itself, not
 * on you.) Loopback should be very consistent; claps naturally vary more.
 */
export function checkSummary(s: LatencySummary, method: Method): Verdict {
  const minHits = method === 'loopback' ? 8 : 10
  const maxSpread = method === 'loopback' ? 6 : 35
  if (s.hits < minHits) {
    return {
      ok: false,
      message:
        method === 'loopback'
          ? `Only heard ${s.hits} of ${s.total} clicks. Turn the volume up and hold the earbud right against the mic.`
          : `Only heard ${s.hits} of ${s.total} claps. Clap a bit louder and closer to the Chromebook.`,
    }
  }
  if (s.offsetMs < -30 || s.offsetMs > 600) {
    return { ok: false, message: `The result (${Math.round(s.offsetMs)} ms) doesn't look right. Please try again.` }
  }
  if (s.spreadMs > maxSpread) {
    return {
      ok: false,
      message:
        method === 'loopback'
          ? 'The clicks came back at uneven times. Keep the earbud still against the mic and try again.'
          : 'The claps were spread out quite a lot. Try again, keeping each clap exactly with the click you hear.',
    }
  }
  return { ok: true, message: 'Consistent measurement.' }
}

/**
 * Line a recorded moment up with the beat. Every timing measurement in
 * MusicPal goes through this.
 *
 * @param recordedTime when a sound appears in the recording (seconds)
 * @param offsetMs your calibrated latency
 * @returns when you actually made the sound, on the beat's clock (seconds)
 */
export function correctTime(recordedTime: number, offsetMs: number): number {
  return recordedTime - offsetMs / 1000
}
