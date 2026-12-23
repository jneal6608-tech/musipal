/** Objective measurements of a finished audio file. */

/** In-place FFT, length must be a power of two. */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(ang * k)
      const wi = Math.sin(ang * k)
      for (let i = k; i < n; i += len) {
        const j = i + len / 2
        const xr = re[j] * wr - im[j] * wi
        const xi = re[j] * wi + im[j] * wr
        re[j] = re[i] - xr
        im[j] = im[i] - xi
        re[i] += xr
        im[i] += xi
      }
    }
  }
}

type Coef = [b0: number, b1: number, b2: number, a1: number, a2: number]
/** The two filters of the broadcast loudness standard (ITU-R BS.1770), for any sample rate. */
function kWeights(sr: number): Coef[] {
  const shelf = (() => {
    const K = Math.tan((Math.PI * 1681.974450955533) / sr)
    const Vh = 10 ** (3.999843853973347 / 20)
    const Vb = Vh ** 0.4996667741545416
    const Q = 0.7071752369554196
    const a0 = 1 + K / Q + K * K
    return [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0] as Coef
  })()
  const K = Math.tan((Math.PI * 38.13547087602444) / sr)
  const Q = 0.5003270373238773
  const a0 = 1 + K / Q + K * K
  return [shelf, [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]]
}

/** Integrated loudness in LUFS: how loud it sounds on average. -Infinity for silence. */
export function loudness(channels: Float32Array[], sr: number): number {
  const hop = Math.round(sr * 0.1)
  const steps = Math.floor(channels[0].length / hop)
  const power = new Float64Array(steps)
  for (const x of channels) {
    const st = kWeights(sr).map((c) => ({ c, x1: 0, x2: 0, y1: 0, y2: 0 }))
    for (let s = 0; s < steps; s++) {
      let sum = 0
      for (let i = s * hop; i < (s + 1) * hop; i++) {
        let v = x[i]
        for (const f of st) {
          const [b0, b1, b2, a1, a2] = f.c
          const y = b0 * v + b1 * f.x1 + b2 * f.x2 - a1 * f.y1 - a2 * f.y2
          f.x2 = f.x1
          f.x1 = v
          f.y2 = f.y1
          f.y1 = y
          v = y
        }
        sum += v * v
      }
      power[s] += sum / hop
    }
  }
  const blocks: number[] = []
  for (let s = 0; s + 4 <= steps; s++) blocks.push((power[s] + power[s + 1] + power[s + 2] + power[s + 3]) / 4)
  const lufs = (p: number) => -0.691 + 10 * Math.log10(p)
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  const loud = blocks.filter((p) => lufs(p) > -70)
  if (!loud.length) return -Infinity
  const gate = lufs(mean(loud)) - 10
  return lufs(mean(loud.filter((p) => lufs(p) > gate)))
}

export interface Clipping {
  /** Highest sample, in dB below the maximum (0 = the ceiling). */
  peakDb: number
  /** Places where several samples in a row are squashed flat against the ceiling. */
  spots: number[]
}
export function clipping(channels: Float32Array[], sr: number): Clipping {
  let peak = 0
  for (const x of channels) for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]))
  const spots: number[] = []
  if (peak >= 0.985)
    for (const x of channels) {
      let run = 0
      for (let i = 0; i < x.length; i++) {
        run = Math.abs(x[i]) >= peak * 0.9995 ? run + 1 : 0
        // Three identical samples at the very top is a cut-off wave, not a natural peak.
        if (run === 3) {
          const t = i / sr
          if (!spots.some((s) => Math.abs(s - t) < 0.25)) spots.push(t)
        }
      }
    }
  return { peakDb: 20 * Math.log10(peak || 1e-6), spots: spots.sort((a, b) => a - b) }
}

export const BANDS = [
  { id: 'sub', name: 'Deep bass', from: 20, to: 80 },
  { id: 'bass', name: 'Bass', from: 80, to: 250 },
  { id: 'lowmid', name: 'Low mids', from: 250, to: 800 },
  { id: 'mid', name: 'Mids', from: 800, to: 2500 },
  { id: 'high', name: 'Upper mids', from: 2500, to: 6000 },
  { id: 'air', name: 'Highs', from: 6000, to: 16000 },
] as const

/** Energy in each band for every slice of the file. slices[time][band], as plain power. */
export function bandPower(x: Float32Array, sr: number, sliceSec = 0.25): number[][] {
  const N = 4096
  const win = new Float32Array(N)
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)
  const hop = Math.round(sr * sliceSec)
  const out: number[][] = []
  const re = new Float32Array(N)
  const im = new Float32Array(N)
  for (let s = 0; s + N <= x.length; s += hop) {
    for (let i = 0; i < N; i++) re[i] = x[s + i] * win[i]
    im.fill(0)
    fft(re, im)
    const p: number[] = BANDS.map(() => 0)
    for (let k = 1; k < N / 2; k++) {
      const f = (k * sr) / N
      const b = BANDS.findIndex((q) => f >= q.from && f < q.to)
      if (b >= 0) p[b] += re[k] * re[k] + im[k] * im[k]
    }
    out.push(p)
  }
  return out
}

/** Average share of energy per band in dB relative to the whole mix. */
export function balance(slices: number[][]): number[] {
  const sum = BANDS.map((_, b) => slices.reduce((a, s) => a + s[b], 0))
  const all = sum.reduce((a, b) => a + b, 0) || 1
  return sum.map((p) => 10 * Math.log10(p / all + 1e-9))
}
