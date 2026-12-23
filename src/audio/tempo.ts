/** Tempo detection for loaded beats. Always shown to the user to confirm, never assumed. */

/** How sharply loudness rises, 100 times a second. Peaks are drum hits. */
export function riseCurve(x: Float32Array, sr: number, hopS = 0.01): Float32Array {
  const hop = Math.round(sr * hopS)
  const n = Math.floor(x.length / hop)
  const e = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let s = 0
    for (let k = i * hop; k < (i + 1) * hop; k++) s += x[k] * x[k]
    e[i] = Math.log10(1e-6 + s / hop)
  }
  const out = new Float32Array(n)
  for (let i = 1; i < n; i++) out[i] = Math.max(0, e[i] - e[i - 1])
  return out
}

/** Best-guess BPM between 65 and 175, with other likely readings (half/double time). */
export function detectBpm(x: Float32Array, sr: number): { bpm: number; alternatives: number[] } {
  const secs = Math.min(40, x.length / sr)
  const rate = 200
  const c = riseCurve(x.subarray(0, Math.floor(secs * sr)), sr, 1 / rate)
  const mean = c.reduce((a, b) => a + b, 0) / (c.length || 1)
  for (let i = 0; i < c.length; i++) c[i] -= mean
  const at = (lag: number) => {
    const l = Math.floor(lag)
    const f = lag - l
    let s = 0
    for (let i = 0; i + l + 1 < c.length; i++) s += c[i] * (c[i + l] * (1 - f) + c[i + l + 1] * f)
    return s / (c.length - l)
  }
  // Real drum hits are a sample or two early or late on this grid, so look either side.
  const near = (lag: number) => Math.max(at(lag - 0.8), at(lag), at(lag + 0.8))
  let best = { bpm: 90, score: -Infinity }
  const score = (bpm: number) => {
    const lag = (60 / bpm) * rate
    // A real beat repeats after 1, 2 AND 4 beats, so the weakest of those matters most.
    // (Averaging alone would accept 3/4 of the true tempo.) Slightly favour everyday tempos.
    const [a, b, d] = [near(lag), near(lag * 2), near(lag * 4)]
    const pref = Math.exp(-((Math.log2(bpm / 105) / 1.1) ** 2))
    return (Math.min(a, b, d) * 2 + (a + b + d) / 3) * pref
  }
  for (let bpm = 65; bpm <= 175; bpm += 1) {
    const v = score(bpm)
    if (v > best.score) best = { bpm, score: v }
  }
  for (let bpm = best.bpm - 1; bpm <= best.bpm + 1; bpm += 0.1) {
    const v = score(bpm)
    if (v > best.score) best = { bpm, score: v }
  }
  const r = Math.round(best.bpm)
  const bpm = Math.abs(best.bpm - r) < 0.35 ? r : Math.round(best.bpm * 10) / 10
  return { bpm, alternatives: [bpm / 2, bpm * 2].filter((b) => b >= 50 && b <= 200) }
}

/** The first strong hit, a good guess for bar 1 beat 1. */
export function firstHit(x: Float32Array, sr: number): number {
  let peak = 0
  const n = Math.min(x.length, sr * 20)
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(x[i]))
  for (let i = 0; i < n; i++) if (Math.abs(x[i]) > peak * 0.25) return i / sr
  return 0
}

/** Mix a buffer down to one channel. */
export function mono(b: AudioBuffer): Float32Array {
  if (b.numberOfChannels === 1) return b.getChannelData(0)
  const l = b.getChannelData(0)
  const r = b.getChannelData(1)
  const out = new Float32Array(l.length)
  for (let i = 0; i < l.length; i++) out[i] = (l[i] + r[i]) / 2
  return out
}
