import { roomSound } from '../../../audio/instruments'
import { buildFx, type FxNode } from './fx'
import { audible, type AutoParam, type Project, type Track } from './project'
import { blockStarts, lineAt, points } from './regions'

export const loudness = (v: number) => v ** 2 * 1.2
const wetness = (v: number) => v ** 2 * 1.5
const MAPS: Record<AutoParam, (v: number) => number> = { volume: loudness, pan: (v) => v * 2 - 1, reverb: wetness, filter: (v) => v, delay: (v) => v }

export interface Channel {
  /** Sounds go in here, before the effects. */
  input: AudioNode
  /** Frozen audio goes in here, after the effects. */
  after: AudioNode
  /** The last bass note, sample or slide, so a new one can cut it off. */
  last: { stop: (at: number) => void } | null
  /** Pitch of the last synth note, for sliding. */
  lastFreq: number | null
}
interface Strip extends Channel {
  first: GainNode
  chain: FxNode[]
  shape: string
  duck: GainNode
  low: BiquadFilterNode
  mid: BiquadFilterNode
  high: BiquadFilterNode
  pan: StereoPannerNode
  vol: GainNode
  /** Mute, solo and "leave this out of the export". */
  on: GainNode
  send: GainNode | null
  meter: AnalyserNode | null
  group: 'beat' | 'vocal'
}

/** Is the sound two channels wide by the end of its effects? */
export const isWide = (t: Track): boolean => t.kind === 'sample' || !!t.fx?.some((f) => f.on && f.type === 'chorus')

export interface MixOptions {
  meters?: boolean
  /** Only let these tracks through. Everything else stays silent but keeps its place. */
  only?: Set<string>
  /** Overrides the project's limiter switch. */
  limiter?: boolean
  /** Send just this track, straight after its effects, to the output. Used for freezing. */
  tap?: string
}

/** Effects, EQ, pan, volume and reverb for every track, then the two groups, the master volume and the limiter. */
export class Mixer {
  private strips = new Map<string, Strip>()
  private groups: Record<'beat' | 'vocal', { gain: GainNode; room: ConvolverNode | null }>
  private master: GainNode
  private limiter: DynamicsCompressorNode
  private trim: GainNode
  private limited: boolean | null = null
  readonly meter: AnalyserNode | null = null
  /** Lines only move controls while the whole song plays. */
  lines = false
  private drawn = new Map<string, number>()
  private c: BaseAudioContext
  private out: AudioNode
  private opts: MixOptions

  constructor(c: BaseAudioContext, out: AudioNode, opts: MixOptions = {}) {
    this.c = c
    this.opts = opts
    this.out = out
    if (opts.meters) {
      this.meter = c.createAnalyser()
      this.meter.fftSize = 2048
      this.meter.connect(out)
      this.out = this.meter
    }
    this.master = c.createGain()
    const group = () => {
      const gain = c.createGain()
      gain.connect(this.master)
      return { gain, room: null }
    }
    this.groups = { beat: group(), vocal: group() }
    this.limiter = c.createDynamicsCompressor()
    this.limiter.threshold.value = -4
    this.limiter.knee.value = 0
    this.limiter.ratio.value = 20
    this.limiter.attack.value = 0.002
    this.limiter.release.value = 0.12
    this.trim = c.createGain()
    // The browser's compressor turns its output up a little. This takes that back.
    this.trim.gain.value = 0.76
    this.limiter.connect(this.trim)
  }

  /** Each group has its own reverb, so its slider and its separate files include it. */
  private room(g: 'beat' | 'vocal'): ConvolverNode {
    const x = this.groups[g]
    if (!x.room) {
      x.room = this.c.createConvolver()
      x.room.buffer = roomSound(this.c, 1.8)
      x.room.connect(x.gain)
    }
    return x.room
  }

  private make(t: Track): Strip {
    const { c } = this
    const eq = (type: BiquadFilterType, f: number) => {
      const b = c.createBiquadFilter()
      b.type = type
      b.frequency.value = f
      b.gain.automationRate = 'k-rate'
      if (type === 'peaking') b.Q.value = 0.8
      return b
    }
    const first = c.createGain()
    if (t.kind === 'sample') {
      first.channelCount = 2
      first.channelCountMode = 'explicit'
    }
    const [duck, vol, on] = [c.createGain(), c.createGain(), c.createGain()]
    const [low, mid, high] = [eq('lowshelf', 150), eq('peaking', 1000), eq('highshelf', 5000)]
    const pan = c.createStereoPanner()
    const group = t.kind === 'vocal' ? 'vocal' : 'beat'
    if (this.opts.tap === t.id) duck.connect(this.out)
    else duck.connect(low).connect(mid).connect(high).connect(pan).connect(vol).connect(on).connect(this.groups[group].gain)
    let meter: AnalyserNode | null = null
    if (this.opts.meters) {
      meter = c.createAnalyser()
      meter.fftSize = 2048
      on.connect(meter)
    }
    return { input: first, after: duck, last: null, lastFreq: null, first, chain: [], shape: '?', duck, low, mid, high, pan, vol, on, send: null, meter, group }
  }

  private set(s: Strip, t: Track, p: Project, now: boolean, has: (x: AutoParam) => boolean): void {
    const go = (a: AudioParam, v: number) => (now ? (a.value = v) : a.setTargetAtTime(v, this.c.currentTime, 0.015))
    const fx = (t.fx ?? []).filter((f) => f.on)
    const shape = fx.map((f) => `${f.id}${f.type}`).join()
    const fresh = shape !== s.shape
    if (fresh) {
      s.first.disconnect()
      s.chain.forEach((n) => n.close())
      let wide = t.kind === 'sample'
      s.chain = fx.map((f) => {
        const n = buildFx(this.c, f.type, wide)
        wide ||= f.type === 'chorus'
        return n
      })
      let at: AudioNode = s.first
      for (const n of s.chain) {
        at.connect(n.input)
        at = n.output
      }
      at.connect(s.duck)
      s.shape = shape
    }
    s.chain.forEach((n, i) => n.set(fx[i], p.bpm, now || fresh, has(n.type as AutoParam) && this.lineNode(s, n.type as AutoParam) === n))
    go(s.low.gain, t.low)
    go(s.mid.gain, t.mid)
    go(s.high.gain, t.high)
    if (!has('pan')) go(s.pan.pan, t.pan)
    // Squared, so the slider feels even from quiet to loud.
    if (!has('volume')) go(s.vol.gain, loudness(t.volume))
    go(s.on.gain, audible(p, t) && (!this.opts.only || this.opts.only.has(t.id)) ? 1 : 0)
    if (!s.send && (t.reverb > 0 || has('reverb'))) {
      s.send = this.c.createGain()
      s.send.gain.value = 0
      s.on.connect(s.send).connect(this.room(s.group))
    }
    if (s.send && !has('reverb')) go(s.send.gain, wetness(t.reverb))
    if (!t.duck) go(s.duck.gain, 1)
  }

  sync(p: Project, now = false): void {
    const limit = this.opts.limiter ?? p.limiter
    if (this.limited !== limit) {
      this.master.disconnect()
      this.trim.disconnect()
      if (limit) {
        this.master.connect(this.limiter)
        this.trim.connect(this.out)
      } else this.master.connect(this.out)
      this.limited = limit
    }
    const go = (a: AudioParam, v: number) => (now ? (a.value = v) : a.setTargetAtTime(v, this.c.currentTime, 0.015))
    go(this.master.gain, p.volume)
    go(this.groups.beat.gain.gain, p.beat ** 2)
    go(this.groups.vocal.gain.gain, p.vocal ** 2)
    for (const t of p.tracks) {
      let s = this.strips.get(t.id)
      const fresh = !s
      if (!s) this.strips.set(t.id, (s = this.make(t)))
      const strip = s
      const has = (x: AutoParam) => this.lines && p.auto.some((a) => a.track === t.id && a.param === x && a.points.length > 0)
      // A line that was just removed: let go of the control before the slider takes over.
      for (const x of Object.keys(MAPS) as AutoParam[]) {
        const key = `${t.id}/${x}`
        if (this.drawn.has(key) && !has(x)) {
          this.param(strip, x)?.param.cancelScheduledValues(this.c.currentTime)
          this.drawn.delete(key)
        }
      }
      this.set(strip, t, p, now || fresh, has)
    }
    for (const [id, s] of this.strips)
      if (!p.tracks.some((t) => t.id === id)) {
        s.chain.forEach((n) => n.close())
        s.first.disconnect()
        s.on.disconnect()
        this.strips.delete(id)
      }
  }

  private lineNode = (s: Strip, x: AutoParam): FxNode | undefined => s.chain.find((n) => n.type === x && n.line)
  private param(s: Strip, x: AutoParam): { param: AudioParam; map: (v: number) => number } | null {
    if (x === 'volume') return { param: s.vol.gain, map: MAPS.volume }
    if (x === 'pan') return { param: s.pan.pan, map: MAPS.pan }
    if (x === 'reverb') return s.send && { param: s.send.gain, map: MAPS.reverb }
    return this.lineNode(s, x)?.line ?? null
  }
  /** Move every drawn control through one 16th of the song. */
  draw(p: Project, slot: number, at: number, step: number): void {
    if (!this.lines || !p.auto.length) return
    const starts = blockStarts(p)
    for (const a of p.auto) {
      const s = this.strips.get(a.track)
      const to = s && this.param(s, a.param)
      const pts = points(p, a, starts)
      if (!s || !to || !pts.length) continue
      const key = `${a.track}/${a.param}`
      // Coming from somewhere else in the song: jump to the right height first.
      if (this.drawn.get(key) !== slot - 1) {
        to.param.cancelScheduledValues(at)
        to.param.setValueAtTime(to.map(lineAt(pts, slot)!), at)
      }
      to.param.linearRampToValueAtTime(to.map(lineAt(pts, slot + 1)!), at + step)
      this.drawn.set(key, slot)
    }
  }
  /** Dip every ducked track for a kick at this moment. */
  kick(p: Project, at: number): void {
    for (const t of p.tracks) {
      const s = t.duck && t.duck.amount > 0 && t.id !== this.opts.tap ? this.strips.get(t.id) : null
      if (!s || !t.duck) continue
      s.duck.gain.setTargetAtTime(10 ** (-t.duck.amount / 20), at, 0.004)
      s.duck.gain.setTargetAtTime(1, at + 0.03, t.duck.release / 3000)
    }
  }

  channel(id: string): Strip | undefined {
    return this.strips.get(id)
  }
  close(): void {
    for (const s of this.strips.values()) s.chain.forEach((n) => n.close())
    this.master.disconnect()
    this.trim.disconnect()
    this.meter?.disconnect()
  }
}
