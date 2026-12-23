/** Pure measurements for the Voice room. All of these are objective (cents, ms, seconds). */

export interface Reading {
  /** Seconds, on the AudioContext clock. */
  t: number
  /** Sung pitch as a fractional note number, or null for silence/noise. */
  midi: number | null
  rms: number
}

const voiced = (r: Reading): r is Reading & { midi: number } => r.midi !== null

/** Share (0-1) of singing time spent within the tolerance of the target. */
export function inTuneRatio(rs: Reading[], target: number, tolCents: number): number {
  const v = rs.filter(voiced)
  if (v.length < 5) return 0
  return v.filter((r) => Math.abs(r.midi - target) * 100 <= tolCents).length / v.length
}

export function medianMidi(rs: Reading[]): number | null {
  const v = rs.filter(voiced).map((r) => r.midi)
  if (!v.length) return null
  v.sort((a, b) => a - b)
  return v[Math.floor(v.length / 2)]
}

/** Time from `start` until the pitch settles within tolerance and stays there for holdMs. */
export function lockTimeMs(rs: Reading[], target: number, tolCents: number, start: number, holdMs = 250): number | null {
  let from: number | null = null
  for (const r of rs) {
    if (r.t < start) continue
    const ok = r.midi !== null && Math.abs(r.midi - target) * 100 <= tolCents
    if (!ok) from = null
    else {
      from ??= r.t
      if ((r.t - from) * 1000 >= holdMs) return Math.max(0, (from - start) * 1000)
    }
  }
  return null
}

export interface Steadiness {
  /** Cents per second the note slides (+ = rising). */
  drift: number
  /** Typical size of wobble around that slide, in cents. */
  wobble: number
  seconds: number
}

export function steadiness(rs: Reading[]): Steadiness | null {
  const v = rs.filter(voiced)
  if (v.length < 10) return null
  const t0 = v[0].t
  const xs = v.map((r) => r.t - t0)
  const ys = v.map((r) => r.midi * 100)
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length
  const my = ys.reduce((a, b) => a + b, 0) / ys.length
  let sxy = 0
  let sxx = 0
  xs.forEach((x, i) => {
    sxy += (x - mx) * (ys[i] - my)
    sxx += (x - mx) ** 2
  })
  const slope = sxx ? sxy / sxx : 0
  const sd = Math.sqrt(ys.reduce((s, y, i) => s + (y - my - slope * (xs[i] - mx)) ** 2, 0) / ys.length)
  return { drift: slope, wobble: sd, seconds: v[v.length - 1].t - t0 }
}

export interface SungNote {
  start: number
  end: number
  midi: number
}

/** Split singing into separate notes: a new note starts after a gap or a jump in pitch. */
export function segmentNotes(rs: Reading[], minMs = 120, maxGapMs = 120): SungNote[] {
  const out: SungNote[] = []
  let cur: { t: number; midi: number }[] = []
  let last = -Infinity
  const flush = () => {
    if (cur.length >= 3 && (cur[cur.length - 1].t - cur[0].t) * 1000 >= minMs) {
      const s = cur.map((r) => r.midi).sort((a, b) => a - b)
      out.push({ start: cur[0].t, end: cur[cur.length - 1].t, midi: s[Math.floor(s.length / 2)] })
    }
    cur = []
  }
  for (const r of rs) {
    if (r.midi === null) continue
    if ((r.t - last) * 1000 > maxGapMs) flush()
    if (cur.length >= 3) {
      const recent = cur.slice(-5).map((x) => x.midi)
      const mean = recent.reduce((a, b) => a + b, 0) / recent.length
      if (Math.abs(r.midi - mean) > 0.7) flush()
    }
    cur.push({ t: r.t, midi: r.midi })
    last = r.t
  }
  flush()
  return out
}

export interface Match {
  /** Cents off for each target note, null if that note wasn't sung. */
  cents: (number | null)[]
  correct: number
}

/** Compare sung notes to targets in order. Octave shifts count as matches (many voices sit an octave apart). */
export function matchNotes(sung: SungNote[], targets: number[], tolCents = 50): Match {
  let best: Match = { cents: targets.map(() => null), correct: -1 }
  // Try each starting point: an extra scoop before the first note is common.
  for (let off = 0; off <= Math.max(0, sung.length - targets.length); off++) {
    const cents = targets.map((t, i) => {
      const s = sung[off + i]
      if (!s) return null
      const d = (s.midi - t) * 100
      return d - Math.round(d / 1200) * 1200
    })
    const correct = cents.filter((c) => c !== null && Math.abs(c) <= tolCents).length
    if (correct > best.correct) best = { cents, correct }
  }
  return best
}

export const meanAbs = (xs: (number | null)[]): number | null => {
  const v = xs.filter((x): x is number => x !== null)
  return v.length ? v.reduce((a, b) => a + Math.abs(b), 0) / v.length : null
}
