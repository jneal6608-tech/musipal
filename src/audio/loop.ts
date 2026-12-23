import { playDrum, type DrumId } from './drums'
import { playNote, roomSound, type InstrumentId } from './instruments'

/** A short practice loop described as data, so it can be drawn, checked and rendered. */
export interface Loop {
  bpm: number
  bars: number
  /** 0 = straight. 0.33 = full triplet swing: every second 16th is pushed later. */
  swing: number
  drums: Partial<Record<DrumId, { slot: number; vel: number }[]>>
  notes: { inst: InstrumentId; slot: number; len: number; midi: number; vel: number }[]
}

export interface Fx {
  drums?: number
  bass?: number
  chords?: number
  eq?: { freq: number; gain: number; q: number }
  lowpass?: number
  reverb?: number
}

export const slotTime = (slot: number, bpm: number, swing: number): number => {
  const step = 15 / bpm
  const whole = Math.floor(slot)
  return slot * step + (whole % 2 === 1 ? swing * step : 0)
}
export const loopSeconds = (l: Loop): number => (l.bars * 240) / l.bpm

/** Turn a loop into audio, much faster than real time. The tail wraps round so it repeats without a gap. */
export async function renderLoop(l: Loop, fx: Fx = {}, rate = 44100): Promise<AudioBuffer> {
  const secs = loopSeconds(l)
  const c = new OfflineAudioContext(2, Math.ceil((secs + 1.5) * rate), rate)
  const master = c.createGain()
  master.gain.value = 0.75
  let end: AudioNode = master
  if (fx.eq) {
    const f = c.createBiquadFilter()
    f.type = 'peaking'
    f.frequency.value = fx.eq.freq
    f.Q.value = fx.eq.q
    f.gain.value = fx.eq.gain
    end = end.connect(f)
  }
  if (fx.lowpass) {
    const f = c.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = fx.lowpass
    end = end.connect(f)
  }
  end.connect(c.destination)
  if (fx.reverb) {
    const v = c.createConvolver()
    v.buffer = roomSound(c)
    const g = c.createGain()
    g.gain.value = fx.reverb
    end.connect(v).connect(g).connect(c.destination)
  }
  const bus = (gain = 1) => {
    const g = c.createGain()
    g.gain.value = gain
    g.connect(master)
    return g
  }
  const [drums, bass, chords] = [bus(fx.drums), bus(fx.bass), bus(fx.chords)]
  for (const [id, hits] of Object.entries(l.drums)) for (const h of hits) playDrum(c, id as DrumId, slotTime(h.slot, l.bpm, l.swing), h.vel, drums)
  for (const n of l.notes) playNote(c, n.inst, n.midi, slotTime(n.slot, l.bpm, l.swing), (n.len * 15) / l.bpm, n.vel, n.inst === 'sub' ? bass : chords)
  const full = await c.startRendering()
  const n = Math.round(secs * rate)
  const out = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: rate })
  for (let ch = 0; ch < 2; ch++) {
    const src = full.getChannelData(ch)
    const d = out.getChannelData(ch)
    d.set(src.subarray(0, n))
    for (let i = n; i < src.length; i++) d[(i - n) % n] += src[i]
  }
  return out
}

/** Same level for everything, so "louder" never gives an answer away. */
export function matchLevel(b: AudioBuffer, target = 0.12): AudioBuffer {
  let sum = 0
  let peak = 0
  for (let ch = 0; ch < b.numberOfChannels; ch++)
    for (const v of b.getChannelData(ch)) {
      sum += v * v
      peak = Math.max(peak, Math.abs(v))
    }
  const rms = Math.sqrt(sum / (b.length * b.numberOfChannels))
  const g = Math.min(target / (rms || 1), 0.98 / (peak || 1))
  for (let ch = 0; ch < b.numberOfChannels; ch++) {
    const d = b.getChannelData(ch)
    for (let i = 0; i < d.length; i++) d[i] *= g
  }
  return b
}
