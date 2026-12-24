/** Drum sounds built from scratch with oscillators and noise. No samples needed, so they work offline. */
export type DrumId = 'kick' | 'snare' | 'clap' | 'hat' | 'openhat' | 'rim' | 'tom' | 'perc'

/**
 * The hiss inside snares, claps and hats. It looks random but is the same every time,
 * so exporting a project twice gives the same sound (apart from Chrome's own rounding, far too small to hear).
 */
const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>()
export function noise(c: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(c)
  if (!b) {
    b = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const d = b.getChannelData(0)
    let s = 0x2f6e2b1
    for (let i = 0; i < d.length; i++) {
      s ^= s << 13
      s ^= s >>> 17
      s ^= s << 5
      d[i] = s / 0x80000000
    }
    noiseCache.set(c, b)
  }
  return b
}

function env(c: BaseAudioContext, t: number, peak: number, decay: number, out: AudioNode): GainNode {
  const g = c.createGain()
  g.gain.setValueAtTime(Math.max(0.0001, peak), t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay)
  g.connect(out)
  return g
}
function sweep(c: BaseAudioContext, t: number, from: number, to: number, time: number, decay: number, peak: number, out: AudioNode, type: OscillatorType = 'sine') {
  const o = c.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(to, t + time)
  o.connect(env(c, t, peak, decay, out))
  o.start(t)
  o.stop(t + decay + 0.02)
}
function hiss(c: BaseAudioContext, t: number, type: BiquadFilterType, freq: number, decay: number, peak: number, out: AudioNode, q = 0.7) {
  const n = c.createBufferSource()
  n.buffer = noise(c)
  const f = c.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  n.connect(f).connect(env(c, t, peak, decay, out))
  // Long hits loop the one-second noise, so a stretched sound doesn't stop early.
  n.loop = true
  n.start(t, (t * 7.3) % 0.5)
  n.stop(t + decay + 0.05)
}

/** Change how a drum sounds. 1 = as built. */
export interface DrumShape {
  tune?: number
  length?: number
}

export function playDrum(c: BaseAudioContext, id: DrumId, t: number, vel = 1, out: AudioNode = c.destination, shape: DrumShape = {}): void {
  const p = shape.tune ?? 1
  const l = shape.length ?? 1
  switch (id) {
    case 'kick':
      sweep(c, t, 150 * p, 45 * p, 0.09, 0.38 * l, vel * 0.95, out)
      hiss(c, t, 'highpass', 3000 * p, 0.012 * l, vel * 0.25, out)
      break
    case 'snare':
      sweep(c, t, 240 * p, 170 * p, 0.05, 0.13 * l, vel * 0.5, out, 'triangle')
      hiss(c, t, 'highpass', 1500 * p, 0.19 * l, vel * 0.5, out)
      break
    case 'clap':
      for (const d of [0, 0.011, 0.023]) hiss(c, t + d, 'bandpass', 1500 * p, d === 0.023 ? 0.16 * l : 0.02, vel * 0.7, out, 1.1)
      break
    case 'hat':
      hiss(c, t, 'highpass', 8000 * p, 0.05 * l, vel * 0.32, out)
      break
    case 'openhat':
      hiss(c, t, 'highpass', 7000 * p, 0.32 * l, vel * 0.3, out)
      break
    case 'rim':
      sweep(c, t, 1700 * p, 900 * p, 0.01, 0.035 * l, vel * 0.45, out, 'triangle')
      break
    case 'tom':
      sweep(c, t, 190 * p, 85 * p, 0.15, 0.32 * l, vel * 0.7, out)
      break
    case 'perc':
      sweep(c, t, 820 * p, 560 * p, 0.04, 0.1 * l, vel * 0.4, out)
      break
  }
}
