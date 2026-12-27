/** Pure rhythm measurements. Positions are in beats from the start of bar 1. */

/**
 * Find where each syllable starts. Looks for quick rises in loudness in the
 * range where voices are strongest, then steps back to where the rise began.
 */
export function detectOnsets(x: Float32Array, sr: number): number[] {
  // Band-limit roughly to 200-4000 Hz with two one-pole filters: removes rumble and hiss.
  const hpA = Math.exp((-2 * Math.PI * 200) / sr)
  const lpA = 1 - Math.exp((-2 * Math.PI * 4000) / sr)
  const hop = Math.round(sr * 0.005)
  const n = Math.floor(x.length / hop)
  const e = new Float32Array(n)
  let hp = 0
  let prev = 0
  let lp = 0
  for (let i = 0; i < n; i++) {
    let s = 0
    for (let k = i * hop; k < (i + 1) * hop; k++) {
      hp = hpA * (hp + x[k] - prev)
      prev = x[k]
      lp += lpA * (hp - lp)
      s += lp * lp
    }
    e[i] = s / hop
  }
  // Smooth over 15 ms, then move to decibels.
  const db = new Float32Array(n)
  let max = -120
  for (let i = 0; i < n; i++) {
    const m = (e[Math.max(0, i - 1)] + e[i] + e[Math.min(n - 1, i + 1)]) / 3
    db[i] = 10 * Math.log10(1e-12 + m)
    if (db[i] > max) max = db[i]
  }
  if (max < -60) return []
  const sorted = Float32Array.from(db).sort()
  const floor = sorted[Math.floor(n * 0.1)] ?? -120
  const gate = Math.max(max - 32, Math.min(floor + 9, max - 12))
  const look = 5 // 25 ms
  const rise = new Float32Array(n)
  // Rises from below the gate only count from the gate up, so room noise doesn't exaggerate them.
  for (let i = look; i < n; i++) rise[i] = db[i] > gate ? db[i] - Math.max(gate - 6, db[i - look]) : 0
  const out: number[] = []
  let last = -Infinity
  for (let i = look; i < n - 1; i++) {
    if (rise[i] < 4 || rise[i] < rise[i - 1] || rise[i] < rise[i + 1]) continue
    let isMax = true
    for (let k = Math.max(0, i - 8); k <= Math.min(n - 1, i + 8); k++) if (rise[k] > rise[i]) isMax = false
    if (!isMax) continue
    // The strongest rise can sit anywhere on the climb, so place the syllable
    // where the sound is a third of the way up, which is the same spot every time.
    const base = db[i] - rise[i]
    let s = Math.max(0, i - look - 2)
    while (s < i && db[s] < base + rise[i] * 0.35) s++
    const t = (s * hop) / sr
    if (t - last < 0.075) continue
    out.push(t)
    last = t
  }
  return out
}

export const nearestSlot = (beat: number, div = 4): number => Math.round(beat * div) / div

export interface Pocket {
  /** ms from the nearest slot for each syllable. Minus = ahead of the beat, plus = behind. */
  offsets: number[]
  /** Middle value: the overall lean. */
  lean: number
  /** Typical distance from that lean: how consistent the timing is. */
  spread: number
}

export const median = (xs: number[]): number => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

export function pocket(onsets: number[], bpm: number, div = 4): Pocket {
  const ms = 60000 / bpm
  const offsets = onsets.map((b) => (b - nearestSlot(b, div)) * ms)
  const lean = median(offsets)
  return { offsets, lean, spread: median(offsets.map((o) => Math.abs(o - lean))) }
}

export interface PatternMatch {
  hits: { target: number; offsetMs: number | null }[]
  hit: number
  extras: number
  /** Share of target slots hit (0-1), less a little for extra syllables. */
  score: number
}

/** Pair each target with the closest unused syllable inside the tolerance. */
export function matchPattern(onsets: number[], targets: number[], bpm: number, tolMs = 75): PatternMatch {
  const ms = 60000 / bpm
  const pairs: { t: number; o: number; d: number }[] = []
  targets.forEach((t, ti) =>
    onsets.forEach((o, oi) => {
      const d = (o - t) * ms
      if (Math.abs(d) <= tolMs) pairs.push({ t: ti, o: oi, d })
    }),
  )
  pairs.sort((a, b) => Math.abs(a.d) - Math.abs(b.d))
  const usedT = new Map<number, number>()
  const usedO = new Set<number>()
  for (const p of pairs) {
    if (usedT.has(p.t) || usedO.has(p.o)) continue
    usedT.set(p.t, p.d)
    usedO.add(p.o)
  }
  const lo = Math.min(...targets) - 0.5
  const hi = Math.max(...targets) + 0.5
  const extras = onsets.filter((o, i) => !usedO.has(i) && o > lo && o < hi).length
  const hit = usedT.size
  return {
    hits: targets.map((target, i) => ({ target, offsetMs: usedT.get(i) ?? null })),
    hit,
    extras,
    score: targets.length ? Math.max(0, (hit - extras * 0.5) / targets.length) : 0,
  }
}

/**
 * For steady claps: follow them beat by beat, so slow drift is measured
 * even when it grows past half a beat. Returns offset in ms per clap.
 */
export function followBeat(onsets: number[], bpm: number): { beat: number; offsetMs: number }[] {
  const ms = 60000 / bpm
  let off = 0
  let seen = 0
  return onsets.map((o) => {
    const beat = Math.round(o - off)
    const d = o - beat
    off = seen++ < 2 ? d : off * 0.4 + d * 0.6
    return { beat, offsetMs: d * ms }
  })
}

export interface BarStats {
  syllables: number
  loudnessDb: number
}

export function perBar(onsets: number[], bars: number): number[] {
  return Array.from({ length: bars }, (_, b) => onsets.filter((o) => o >= b * 4 - 0.125 && o < (b + 1) * 4 - 0.125).length)
}

/** Silent stretches long enough to breathe (in beats), from the loudness curve. */
export function breathGaps(x: Float32Array, sr: number, startBeat: number, bpm: number, minMs = 220): { from: number; to: number }[] {
  const hop = Math.round(sr * 0.02)
  const n = Math.floor(x.length / hop)
  const db: number[] = []
  for (let i = 0; i < n; i++) {
    let s = 0
    for (let k = i * hop; k < (i + 1) * hop; k++) s += x[k] * x[k]
    db.push(10 * Math.log10(1e-12 + s / hop))
  }
  const loud = [...db].sort((a, b) => a - b)[Math.floor(n * 0.9)] ?? -120
  const gate = loud - 22
  const out: { from: number; to: number }[] = []
  const perHop = (hop / sr) * (bpm / 60)
  let from = -1
  for (let i = 0; i <= n; i++) {
    const quiet = i < n && db[i] < gate
    if (quiet && from < 0) from = i
    if (!quiet && from >= 0) {
      if (((i - from) * hop * 1000) / sr >= minMs) out.push({ from: startBeat + from * perHop, to: startBeat + i * perHop })
      from = -1
    }
  }
  return out
}

/** Bars in a row with no breath gap, flagged once a run is longer than `maxBars`. */
export function longRuns(gaps: { from: number; to: number }[], firstBeat: number, lastBeat: number, maxBars = 2): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = []
  let at = firstBeat
  for (const g of [...gaps.filter((k) => k.to > firstBeat && k.from < lastBeat), { from: lastBeat, to: lastBeat }]) {
    if (g.from - at > maxBars * 4) out.push({ from: at, to: g.from })
    at = Math.max(at, g.to)
  }
  return out
}

export type GridKind = 'straight' | 'triplet' | 'halftime' | 'offbeat' | 'syncopated'

export const GRIDS: Record<GridKind, { name: string; plain: string; div: number }> = {
  straight: { name: 'Straight eighths', plain: 'Two even syllables per beat: "one-and-two-and".', div: 4 },
  triplet: { name: 'Triplets', plain: 'Three even syllables per beat: "trip-uh-let".', div: 3 },
  halftime: { name: 'Half-time', plain: 'Slow and roomy: one syllable per beat, with a pickup.', div: 4 },
  offbeat: { name: 'Off-beat', plain: 'Every syllable lands between the beats, on the "and".', div: 4 },
  syncopated: { name: 'Syncopated', plain: 'Some hits land where you least expect.', div: 4 },
}

/** One bar of a rhythm pattern, as positions in beats (0-4). Practice material only. */
export function makeBar(kind: GridKind, density = 6, rnd: () => number = Math.random): number[] {
  switch (kind) {
    case 'straight':
      return Array.from({ length: 8 }, (_, i) => i / 2)
    case 'triplet':
      return Array.from({ length: 12 }, (_, i) => i / 3)
    case 'halftime':
      return [0, 1, 2, 3, 3.5]
    case 'offbeat':
      return [0.5, 1.5, 2.5, 3.5]
    case 'syncopated': {
      const slots = new Set<number>([0])
      while (slots.size < Math.min(density, 12)) slots.add(Math.floor(rnd() * 16))
      return [...slots].sort((a, b) => a - b).map((s) => s / 4)
    }
  }
}

export const repeatBars = (bar: number[], bars: number, from = 0): number[] => Array.from({ length: bars }, (_, b) => bar.map((p) => p + (from + b) * 4)).flat()

/** How far off a syllable may land, in ms. Never wider than just under half a slot, or a neighbouring slot would count as a hit. */
export const tolerance = (bpm: number, level = 0): number => Math.min(80 - level * 4, (15000 / bpm) * 0.48)
