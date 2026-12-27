import { midiToFreq } from './notes'
import { noise } from './drums'

/** Simple instruments built from oscillators. They work live and in offline rendering. */
export type InstrumentId = 'sub' | 'keys' | 'pad' | 'pluck'

export const INSTRUMENTS: { id: InstrumentId; name: string; plain: string; low: number }[] = [
  { id: 'sub', name: '808 bass', plain: 'A deep, round bass that rings out.', low: 24 },
  { id: 'keys', name: 'Keys', plain: 'A soft electric piano.', low: 48 },
  { id: 'pad', name: 'Pad', plain: 'A slow, airy background sound.', low: 48 },
  { id: 'pluck', name: 'Pluck', plain: 'A short, bright, string-like sound.', low: 60 },
]

function osc(c: BaseAudioContext, type: OscillatorType, freq: number, t: number, end: number, gain: number, out: AudioNode, detune = 0): OscillatorNode {
  const o = c.createOscillator()
  o.type = type
  o.frequency.value = freq
  o.detune.value = detune
  const g = c.createGain()
  g.gain.value = gain
  o.connect(g).connect(out)
  o.start(t)
  o.stop(end)
  return o
}

export function playNote(c: BaseAudioContext, id: InstrumentId, midi: number, t: number, dur: number, vel: number, out: AudioNode): { stop: (at: number) => void } {
  const f = midiToFreq(midi)
  const env = c.createGain()
  env.connect(out)
  const g = env.gain
  g.setValueAtTime(0.0001, t)
  let end = t + dur
  const oscs: OscillatorNode[] = []
  if (id === 'sub') {
    const v = vel * 0.75
    g.exponentialRampToValueAtTime(v, t + 0.006)
    g.setTargetAtTime(v * 0.55, t + 0.05, 0.4)
    g.setTargetAtTime(0.0001, t + dur, 0.04)
    end += 0.3
    const o = osc(c, 'sine', f, t, end, 1, env)
    // A quick drop in pitch gives the note a punchy start.
    o.frequency.setValueAtTime(f * 1.9, t)
    o.frequency.exponentialRampToValueAtTime(f, t + 0.045)
    // A little octave above, so it can still be heard on small speakers.
    oscs.push(o, osc(c, 'triangle', f * 2, t, end, 0.16, env))
  } else if (id === 'keys') {
    const v = vel * 0.32
    g.exponentialRampToValueAtTime(v, t + 0.008)
    g.setTargetAtTime(v * 0.35, t + 0.02, 0.45)
    g.setTargetAtTime(0.0001, t + dur, 0.07)
    end += 0.5
    oscs.push(osc(c, 'triangle', f, t, end, 0.8, env), osc(c, 'sine', f * 2, t, end, 0.28, env), osc(c, 'sine', f * 4, t, Math.min(end, t + 0.25), 0.1, env))
  } else if (id === 'pad') {
    const v = vel * 0.2
    const attack = Math.min(0.25, dur * 0.4)
    g.linearRampToValueAtTime(v, t + attack)
    g.setTargetAtTime(0.0001, t + dur, 0.2)
    end += 1.1
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = Math.min(6000, 700 + f * 2)
    lp.connect(env)
    for (const d of [-9, 0, 8]) oscs.push(osc(c, 'sawtooth', f, t, end, 0.4, lp, d))
  } else {
    const v = vel * 0.38
    g.exponentialRampToValueAtTime(v, t + 0.003)
    g.exponentialRampToValueAtTime(0.0001, t + 0.55)
    end = t + 0.6
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(Math.min(12000, f * 9), t)
    lp.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.5), t + 0.3)
    lp.connect(env)
    oscs.push(osc(c, 'sawtooth', f, t, end, 0.5, lp), osc(c, 'square', f, t, end, 0.25, lp, 5))
  }
  return {
    stop: (when) => {
      const at = Math.max(when, t)
      // Fade from wherever the note has got to, so letting go early doesn't click.
      g.cancelAndHoldAtTime(at)
      g.setTargetAtTime(0.0001, at, 0.02)
      for (const o of oscs) o.stop(at + 0.15)
    },
  }
}

const rooms = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>()
/** A made-up room: noise that fades away. Longer = bigger space. */
export function roomSound(c: BaseAudioContext, seconds = 1.6): AudioBuffer {
  let m = rooms.get(c)
  if (!m) rooms.set(c, (m = new Map()))
  let b = m.get(seconds)
  if (!b) {
    const n = Math.floor(c.sampleRate * seconds)
    b = c.createBuffer(2, n, c.sampleRate)
    const src = noise(c).getChannelData(0)
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch)
      for (let i = 0; i < n; i++) d[i] = src[(i + ch * 7919) % src.length] * (1 - i / n) ** 2.6
    }
    m.set(seconds, b)
  }
  return b
}
