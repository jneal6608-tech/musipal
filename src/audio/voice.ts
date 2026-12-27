import { midiToFreq } from './notes'
import { noise } from './drums'
import type { Synth } from '../rooms/studio/lab/project'

/** One note of the user's own synth sound. `from` is the pitch to slide from, in Hz. */
export function playSynth(c: BaseAudioContext, s: Synth, midi: number, t: number, dur: number, vel: number, out: AudioNode, from: number | null): { stop: (at: number) => void } {
  const f = midiToFreq(midi)
  const amp = c.createGain()
  const g = amp.gain
  const peak = vel * 0.3
  const off = t + dur
  // By now the note is over 60 dB down, so nobody hears it stop.
  const end = off + s.release * 2.4 + 0.05
  g.setValueAtTime(0, t)
  g.linearRampToValueAtTime(peak, t + s.attack)
  g.setTargetAtTime(peak * s.sustain, t + s.attack, Math.max(0.005, s.decay / 3))
  // A note let go before it has fully risen fades from wherever it got to.
  if (dur < s.attack) {
    g.cancelScheduledValues(t)
    g.setValueAtTime(0, t)
    g.linearRampToValueAtTime((peak * dur) / s.attack, off)
  }
  g.setTargetAtTime(0, off, Math.max(0.005, s.release / 3))

  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  // Moving in 3 ms steps sounds the same as moving on every sample, and is much less work.
  for (const x of [lp.frequency, lp.detune, lp.Q]) x.automationRate = 'k-rate'
  const top = c.sampleRate / 2
  const open = s.cutoff >= 20000 ? top : s.cutoff
  lp.frequency.setValueAtTime(Math.min(top, open * 2 ** s.sweep), t)
  if (s.sweep > 0) lp.frequency.setTargetAtTime(open, t + s.attack, Math.max(0.01, s.decay / 3))
  lp.Q.value = s.res
  lp.connect(amp)
  const made: AudioScheduledSourceNode[] = []

  let tail: AudioNode = amp
  const lfo = s.lfo.depth > 0 ? c.createOscillator() : null
  const wobble = c.createGain()
  if (lfo) {
    lfo.frequency.value = s.lfo.rate
    lfo.connect(wobble)
    made.push(lfo)
    if (s.lfo.to === 'filter') {
      wobble.gain.value = s.lfo.depth * 3600
      wobble.connect(lp.detune)
    } else if (s.lfo.to === 'volume') {
      // Swings between full volume and quieter, never louder.
      const trem = c.createGain()
      trem.gain.value = 1 - s.lfo.depth / 2
      wobble.gain.value = s.lfo.depth / 2
      wobble.connect(trem.gain)
      amp.connect(trem)
      tail = trem
    } else wobble.gain.value = s.lfo.depth * 200
  }
  tail.connect(out)

  for (const o of [s.a, s.b]) {
    if (o.level <= 0) continue
    const n = c.createOscillator()
    const l = c.createGain()
    const ratio = 2 ** (o.tune / 12)
    n.type = o.wave
    n.frequency.automationRate = n.detune.automationRate = 'k-rate'
    n.detune.value = o.fine
    n.frequency.setValueAtTime((from ?? f) * ratio, t)
    if (from !== null && s.glide > 0) n.frequency.exponentialRampToValueAtTime(f * ratio, t + s.glide)
    l.gain.value = o.level
    if (lfo && s.lfo.to === 'pitch') wobble.connect(n.detune)
    n.connect(l).connect(lp)
    made.push(n)
  }
  if (s.noise > 0) {
    const n = c.createBufferSource()
    const l = c.createGain()
    n.buffer = noise(c)
    n.loop = true
    l.gain.value = s.noise * 0.6
    n.connect(l).connect(lp)
    made.push(n)
  }
  for (const n of made) {
    n.start(t)
    n.stop(end)
  }
  return {
    stop: (when) => {
      const at = Math.max(when, t)
      g.cancelAndHoldAtTime(at)
      g.setTargetAtTime(0, at, Math.max(0.01, s.release / 3))
      for (const n of made) n.stop(at + s.release * 2 + 0.1)
    },
  }
}
