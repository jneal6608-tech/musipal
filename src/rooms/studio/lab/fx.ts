import type { Fx, FxType } from './project'

/**
 * Every effect: its sliders, and how it is built. Effects start neutral, which means
 * they change nothing until the user moves a slider. None of them delays the direct sound.
 */
export interface Slider {
  key: string
  label: string
  /** Glossary entry, if the label is a technical word. */
  term?: string
  min: number
  max: number
  step: number
  /** The value that changes nothing (or, for timing sliders, a middle one). */
  start: number
  show: (v: number) => string
}
const dB = (v: number) => `${v > 0 ? '+' : ''}${v} dB`
const ms = (v: number) => `${v} ms`
const pct = (v: number) => `${Math.round(v * 100)}%`
export const hz = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`)
/** A 0-1 slider turned into 20 Hz to 20 kHz, evenly spaced to the ear. */
export const toHz = (v: number) => 20 * 1000 ** v
/** Delay times in 16ths. */
export const DELAY_STEPS = [1, 2, 3, 4, 6, 8, 12, 16]
const stepName = (v: number) => (v % 4 ? `${v} ${v === 1 ? 'step' : 'steps'}` : `${v / 4} ${v === 4 ? 'beat' : 'beats'}`)
const SHAPES = ['Cut highs', 'Cut lows', 'Only a band']

export const FX: Record<FxType, { name: string; term: string; hint: string; sliders: Slider[] }> = {
  gate: {
    name: 'Noise gate',
    term: 'noise-gate',
    hint: 'Shuts the track off when it is quieter than the threshold.',
    sliders: [
      { key: 'threshold', label: 'Threshold', term: 'threshold', min: -80, max: -10, step: 1, start: -80, show: (v) => (v <= -80 ? 'off' : dB(v)) },
      { key: 'release', label: 'Close in', min: 20, max: 600, step: 10, start: 120, show: ms },
    ],
  },
  comp: {
    name: 'Compressor',
    term: 'compressor',
    hint: 'Turns down whatever goes above the threshold. Turn Gain up afterwards to bring the whole track up.',
    sliders: [
      { key: 'threshold', label: 'Threshold', term: 'threshold', min: -50, max: 0, step: 1, start: 0, show: dB },
      { key: 'ratio', label: 'Ratio', term: 'ratio', min: 1, max: 20, step: 0.5, start: 1, show: (v) => (v === 1 ? 'off' : `${v} to 1`) },
      { key: 'attack', label: 'Reacts in', min: 1, max: 100, step: 1, start: 10, show: ms },
      { key: 'release', label: 'Lets go in', min: 20, max: 800, step: 10, start: 150, show: ms },
      { key: 'makeup', label: 'Gain', min: 0, max: 24, step: 0.5, start: 0, show: dB },
    ],
  },
  drive: {
    name: 'Saturation',
    term: 'saturation',
    hint: 'Adds warmth at first, then grit.',
    sliders: [
      { key: 'amount', label: 'Drive', min: 0, max: 1, step: 0.01, start: 0, show: pct },
      { key: 'level', label: 'Level', min: -18, max: 6, step: 0.5, start: 0, show: dB },
    ],
  },
  filter: {
    name: 'Filter',
    term: 'filter',
    hint: 'Removes everything on one side of the frequency.',
    sliders: [
      { key: 'shape', label: 'Shape', min: 0, max: 2, step: 1, start: 0, show: (v) => SHAPES[v] },
      { key: 'freq', label: 'Frequency', min: 0, max: 1, step: 0.005, start: 1, show: (v) => hz(toHz(v)) },
      { key: 'res', label: 'Peak', min: 0, max: 18, step: 0.5, start: 0, show: dB },
    ],
  },
  chorus: {
    name: 'Chorus',
    term: 'chorus-fx',
    hint: 'Adds two wavering copies, one on each side.',
    sliders: [
      { key: 'mix', label: 'Amount', min: 0, max: 1, step: 0.01, start: 0, show: pct },
      { key: 'rate', label: 'Speed', min: 0.1, max: 4, step: 0.1, start: 0.8, show: (v) => `${v.toFixed(1)} a second` },
      { key: 'depth', label: 'Waver', min: 0.5, max: 8, step: 0.5, start: 2.5, show: ms },
    ],
  },
  delay: {
    name: 'Delay',
    term: 'delay-fx',
    hint: 'Repeats the sound in time with the beat.',
    sliders: [
      { key: 'mix', label: 'Amount', min: 0, max: 1, step: 0.01, start: 0, show: pct },
      { key: 'time', label: 'Repeat every', min: 0, max: DELAY_STEPS.length - 1, step: 1, start: 3, show: (v) => stepName(DELAY_STEPS[v]) },
      { key: 'feedback', label: 'Repeats', min: 0, max: 0.8, step: 0.01, start: 0.3, show: pct },
    ],
  },
}
export const neutral = (type: FxType): Record<string, number> => Object.fromEntries(FX[type].sliders.map((s) => [s.key, s.start]))
export const val = (f: Fx, key: string): number => f.v[key] ?? FX[f.type].sliders.find((s) => s.key === key)!.start

const loaded = new WeakMap<BaseAudioContext, Promise<void>>()
/** The compressor and gate have to be fetched once for every audio context. */
export function loadFx(c: BaseAudioContext): Promise<void> {
  let p = loaded.get(c)
  if (!p) {
    loaded.set(c, (p = c.audioWorklet.addModule(`${import.meta.env.BASE_URL}worklets/dynamics-processor.js`)))
    // If it couldn't be fetched, the next try starts over.
    p.catch(() => loaded.delete(c))
  }
  return p
}

export interface FxNode {
  type: FxType
  input: AudioNode
  output: AudioNode
  set: (f: Fx, bpm: number, now: boolean, automated: boolean) => void
  /** The control a drawn line can move, and what a 0-1 height means for it. */
  line?: { param: AudioParam; map: (v: number) => number }
  close: () => void
}

/** tanh curve: quiet sound gets louder, loud sound rounds off. */
function curve(amount: number): Float32Array<ArrayBuffer> | null {
  if (amount <= 0) return null
  const k = 0.5 + amount * 14
  const out = new Float32Array(2049)
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(((i / 1024 - 1) * k)) / Math.tanh(k)
  return out
}

/** `wide` is true when the sound coming in is already stereo. */
export function buildFx(c: BaseAudioContext, type: FxType, wide: boolean): FxNode {
  const go = (a: AudioParam, v: number, now: boolean) => (now ? (a.value = v) : a.setTargetAtTime(v, c.currentTime, 0.015))
  if (type === 'gate' || type === 'comp') {
    const n = new AudioWorkletNode(c, 'dynamics-processor', { processorOptions: { gate: type === 'gate' } })
    const p = (k: string) => n.parameters.get(k)!
    return {
      type,
      input: n,
      output: n,
      set: (f) => {
        p('threshold').value = val(f, 'threshold')
        p('release').value = val(f, 'release') / 1000
        p('attack').value = type === 'gate' ? 0.001 : val(f, 'attack') / 1000
        if (type === 'comp') {
          p('ratio').value = val(f, 'ratio')
          p('makeup').value = val(f, 'makeup')
        }
      },
      close: () => {
        // Chrome keeps running these until they are told to finish.
        n.port.postMessage('close')
        n.disconnect()
      },
    }
  }
  if (type === 'drive') {
    // Chrome's oversampling would delay the track, so it stays off.
    const n = c.createWaveShaper()
    const g = c.createGain()
    n.connect(g)
    let last = -1
    return {
      type,
      input: n,
      output: g,
      set: (f, _b, now) => {
        const a = val(f, 'amount')
        if (a !== last) n.curve = curve((last = a))
        go(g.gain, 10 ** (val(f, 'level') / 20), now)
      },
      close: () => g.disconnect(),
    }
  }
  if (type === 'filter') {
    const n = c.createBiquadFilter()
    n.frequency.automationRate = n.Q.automationRate = 'k-rate'
    let shape = 0
    // At either end the filter opens completely, so "neutral" really is untouched.
    const map = (v: number) => (shape === 0 && v >= 1 ? c.sampleRate / 2 : shape === 1 && v <= 0 ? 0 : Math.min(c.sampleRate / 2, toHz(v)))
    return {
      type,
      input: n,
      output: n,
      set: (f, _b, now, automated) => {
        shape = val(f, 'shape')
        n.type = (['lowpass', 'highpass', 'bandpass'] as const)[shape]
        const res = val(f, 'res')
        go(n.Q, shape === 2 ? 0.7 + res / 3 : res, now)
        if (!automated) go(n.frequency, map(val(f, 'freq')), now)
      },
      line: { param: n.frequency, map },
      close: () => n.disconnect(),
    }
  }
  const input = c.createGain()
  const out = c.createGain()
  if (type === 'chorus') {
    // Always stereo from here on. A mono sound turned stereo is louder in the middle, so it is evened out.
    out.channelCount = 2
    out.channelCountMode = 'explicit'
    out.gain.value = wide ? 1 : Math.SQRT1_2
    input.connect(out)
    const lfo = c.createOscillator()
    const sides = [-1, 1].map((side) => {
      const d = c.createDelay(0.05)
      const depth = c.createGain()
      const wet = c.createGain()
      const pan = c.createStereoPanner()
      pan.pan.value = side
      wet.gain.value = 0
      lfo.connect(depth).connect(d.delayTime)
      input.connect(d).connect(wet).connect(pan).connect(out)
      return { d, depth, wet, side }
    })
    lfo.start()
    return {
      type,
      input,
      output: out,
      set: (f, _b, now) => {
        go(lfo.frequency, val(f, 'rate'), now)
        for (const s of sides) {
          const w = val(f, 'depth') / 1000
          go(s.depth.gain, w * s.side, now)
          go(s.d.delayTime, 0.012 + w + (s.side > 0 ? 0.003 : 0), now)
          go(s.wet.gain, val(f, 'mix'), now)
        }
      },
      close: () => {
        lfo.stop()
        out.disconnect()
      },
    }
  }
  const d = c.createDelay(6)
  const back = c.createGain()
  const wet = c.createGain()
  wet.gain.value = 0
  input.connect(out)
  input.connect(d).connect(wet).connect(out)
  d.connect(back).connect(d)
  return {
    type,
    input,
    output: out,
    set: (f, bpm, now, automated) => {
      go(d.delayTime, Math.min(6, (DELAY_STEPS[val(f, 'time')] * 15) / bpm), now)
      go(back.gain, val(f, 'feedback'), now)
      if (!automated) go(wet.gain, val(f, 'mix'), now)
    },
    line: { param: wet.gain, map: (v) => v },
    close: () => {
      back.disconnect()
      out.disconnect()
    },
  }
}

/** How long a track keeps ringing after its last sound, in seconds. */
export function ringOut(fx: Fx[] | undefined, bpm: number, delayLine: boolean): number {
  const d = fx?.filter((f) => f.on && f.type === 'delay' && (delayLine || val(f, 'mix') > 0)) ?? []
  return d.reduce((a, f) => {
    const fb = val(f, 'feedback')
    const every = (DELAY_STEPS[val(f, 'time')] * 15) / bpm
    return a + every * (1 + (fb > 0 ? Math.log(0.002) / Math.log(fb) : 0))
  }, 0)
}
