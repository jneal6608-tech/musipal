import { midiToFreq } from './notes'

export interface Voice {
  stop: (when?: number) => void
}

/** A soft, clear practice tone. Plain sounds are easiest to match. */
export function playTone(c: AudioContext, midi: number, when: number, dur: number, gain = 0.25, out: AudioNode = c.destination): Voice {
  const f = midiToFreq(midi)
  const env = c.createGain()
  env.gain.setValueAtTime(0, when)
  env.gain.linearRampToValueAtTime(gain, when + 0.02)
  env.gain.setValueAtTime(gain, Math.max(when + 0.02, when + dur - 0.08))
  env.gain.linearRampToValueAtTime(0, when + dur)
  env.connect(out)
  const oscs = [
    [1, 0.7, 'triangle'],
    [2, 0.25, 'sine'],
    [3, 0.08, 'sine'],
  ].map(([mult, level, type]) => {
    const o = c.createOscillator()
    o.type = type as OscillatorType
    o.frequency.value = f * (mult as number)
    const g = c.createGain()
    g.gain.value = level as number
    o.connect(g).connect(env)
    o.start(when)
    o.stop(when + dur + 0.05)
    return o
  })
  return {
    stop: (t = c.currentTime) => {
      env.gain.cancelAndHoldAtTime(Math.max(t, when))
      env.gain.setTargetAtTime(0, Math.max(t, when), 0.02)
      oscs.forEach((o) => o.stop(t + 0.15))
    },
  }
}

export function playChord(c: AudioContext, midis: number[], when: number, dur: number, gain = 0.12, out?: AudioNode): Voice {
  const vs = midis.map((m) => playTone(c, m, when, dur, gain, out))
  return { stop: (t) => vs.forEach((v) => v.stop(t)) }
}

/** A steady tone that keeps going until stopped. Detune (cents) lets lessons show "beating". */
export function startDrone(c: AudioContext, midi: number, gain = 0.12, detune = 0): Voice {
  const master = c.createGain()
  master.gain.setValueAtTime(0, c.currentTime)
  master.gain.linearRampToValueAtTime(gain, c.currentTime + 0.3)
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 1800
  lp.connect(master).connect(c.destination)
  const oscs = [0, 12].map((oct, i) => {
    const o = c.createOscillator()
    o.type = i === 0 ? 'triangle' : 'sine'
    o.frequency.value = midiToFreq(midi + oct)
    o.detune.value = detune
    const g = c.createGain()
    g.gain.value = i === 0 ? 1 : 0.35
    o.connect(g).connect(lp)
    o.start()
    return o
  })
  return {
    stop: (t = c.currentTime) => {
      master.gain.cancelAndHoldAtTime(t)
      master.gain.setTargetAtTime(0, t, 0.08)
      oscs.forEach((o) => o.stop(t + 0.6))
    },
  }
}

/** Play notes one after another. Returns the start time of each note. */
export function playSequence(c: AudioContext, midis: number[], noteDur: number, gap = 0.05, startIn = 0.15): number[] {
  const t0 = c.currentTime + startIn
  return midis.map((m, i) => {
    const t = t0 + i * (noteDur + gap)
    playTone(c, m, t, noteDur)
    return t
  })
}

/** Play a slice of recorded samples. */
export function playSamples(c: AudioContext, samples: Float32Array, sampleRate: number, when = c.currentTime + 0.05, gain = 1): AudioBufferSourceNode {
  const buf = c.createBuffer(1, Math.max(1, samples.length), sampleRate)
  buf.copyToChannel(new Float32Array(samples), 0)
  const src = c.createBufferSource()
  src.buffer = buf
  const g = c.createGain()
  g.gain.value = gain
  src.connect(g).connect(c.destination)
  src.start(when)
  return src
}
