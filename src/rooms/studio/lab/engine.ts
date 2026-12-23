import { playDrum } from '../../../audio/drums'
import { resumeAudio, scheduleClick } from '../../../audio/engine'
import { playNote, roomSound } from '../../../audio/instruments'
import { getBlob } from '../../../db/db'
import { audible, clipOf, LANE, secondsOf, slotsOf, timeline, totalSlots, type Clip, type Hit, type Pattern, type Project, type Sample, type Section, type Track } from './project'

export type Buffers = Map<number, AudioBuffer>

/** Decode every sample a project uses. Missing or broken files are skipped. */
export async function loadBuffers(c: BaseAudioContext, p: Project, have: Buffers = new Map()): Promise<Buffers> {
  await Promise.all(
    p.tracks.map(async (t) => {
      const id = t.sample?.audioId
      if (id === undefined || have.has(id)) return
      const blob = await getBlob(id)
      if (blob) have.set(id, await c.decodeAudioData(await blob.arrayBuffer()).catch(() => c.createBuffer(1, 1, c.sampleRate)))
    }),
  )
  return have
}

interface Channel {
  input: GainNode
  set: (t: Track, on: boolean, now: boolean) => void
  /** The last bass note or sample, so a new one can cut it off. */
  last: { stop: (at: number) => void } | null
}

/** Volume, pan, EQ and reverb for every track, then the master volume and limiter. */
export class Mixer {
  private channels = new Map<string, Channel>()
  private master: GainNode
  private limiter: DynamicsCompressorNode
  private trim: GainNode
  private room: ConvolverNode | null = null
  private limited: boolean | null = null
  private c: BaseAudioContext
  private out: AudioNode

  constructor(c: BaseAudioContext, out: AudioNode) {
    this.c = c
    this.out = out
    this.master = c.createGain()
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

  private reverb(): ConvolverNode {
    if (!this.room) {
      this.room = this.c.createConvolver()
      this.room.buffer = roomSound(this.c, 1.8)
      this.room.connect(this.master)
    }
    return this.room
  }

  private make(): Channel {
    const { c } = this
    const input = c.createGain()
    const eq = (type: BiquadFilterType, f: number) => {
      const b = c.createBiquadFilter()
      b.type = type
      b.frequency.value = f
      if (type === 'peaking') b.Q.value = 0.8
      return b
    }
    const [low, mid, high] = [eq('lowshelf', 150), eq('peaking', 1000), eq('highshelf', 5000)]
    const pan = c.createStereoPanner()
    const vol = c.createGain()
    input.connect(low).connect(mid).connect(high).connect(pan).connect(vol).connect(this.master)
    let send: GainNode | null = null
    const go = (a: AudioParam, v: number, now: boolean) => (now ? (a.value = v) : a.setTargetAtTime(v, c.currentTime, 0.015))
    return {
      input,
      last: null,
      set: (t, on, now) => {
        go(low.gain, t.low, now)
        go(mid.gain, t.mid, now)
        go(high.gain, t.high, now)
        go(pan.pan, t.pan, now)
        // Squared, so the slider feels even from quiet to loud.
        go(vol.gain, on ? t.volume ** 2 * 1.2 : 0, now)
        if (t.reverb > 0 && !send) {
          send = c.createGain()
          send.gain.value = 0
          vol.connect(send).connect(this.reverb())
        }
        if (send) go(send.gain, t.reverb ** 2 * 1.5, now)
      },
    }
  }

  sync(p: Project, now = false): void {
    if (this.limited !== p.limiter) {
      this.master.disconnect()
      this.trim.disconnect()
      if (p.limiter) {
        this.master.connect(this.limiter)
        this.trim.connect(this.out)
      } else this.master.connect(this.out)
      this.limited = p.limiter
    }
    if (now) this.master.gain.value = p.volume
    else this.master.gain.setTargetAtTime(p.volume, this.c.currentTime, 0.015)
    for (const t of p.tracks) {
      let ch = this.channels.get(t.id)
      const fresh = !ch
      if (!ch) this.channels.set(t.id, (ch = this.make()))
      ch.set(t, audible(p, t), now || fresh)
    }
    for (const [id, ch] of this.channels)
      if (!p.tracks.some((t) => t.id === id)) {
        ch.input.disconnect()
        this.channels.delete(id)
      }
  }
  channel(id: string): Channel | undefined {
    return this.channels.get(id)
  }
  close(): void {
    this.master.disconnect()
    this.trim.disconnect()
  }
}

export const sampleRate = (s: Sample, bpm: number): number => 2 ** (s.pitch / 12) * (s.bpm ? bpm / s.bpm : 1)

export function playHit(c: BaseAudioContext, ch: Channel, t: Track, h: Hit, at: number, step: number, bpm: number, buffers: Buffers): void {
  const n = h.r ?? 1
  for (let k = 0; k < n; k++) {
    const when = at + (k * step) / n
    if (t.kind === 'drums' && h.d) {
      const lane = t.lanes?.[h.d] ?? LANE
      if (lane.volume > 0) playDrum(c, h.d, when, h.v * lane.volume, ch.input, lane)
    } else if (t.sample) {
      const buf = buffers.get(t.sample.audioId)
      if (!buf) return
      ch.last?.stop(when)
      const src = c.createBufferSource()
      src.buffer = buf
      src.playbackRate.value = sampleRate(t.sample, bpm)
      const g = c.createGain()
      g.gain.setValueAtTime(h.v, when)
      src.connect(g).connect(ch.input)
      src.start(when, t.sample.start, Math.max(0.01, t.sample.end - t.sample.start))
      ch.last = { stop: (x) => (g.gain.setTargetAtTime(0, x, 0.004), src.stop(x + 0.04)) }
    }
  }
}
export function playPitch(c: BaseAudioContext, ch: Channel, t: Track, m: number, v: number, at: number, dur: number): { stop: (at: number) => void } {
  // Bass notes cut each other off, so low notes never pile up into mud.
  if (t.inst === 'sub') ch.last?.stop(at)
  const voice = playNote(c, t.inst ?? 'keys', m, at, dur, v, ch.input)
  if (t.inst === 'sub') ch.last = voice
  return voice
}

/** Play what one track starts inside one 16th. */
function playClip(c: BaseAudioContext, ch: Channel, p: Project, t: Track, clip: Clip, local: number, at: number, buffers: Buffers): void {
  const step = 15 / p.bpm
  const when = (s: number) => at + (s - local) * step + (local % 2 ? p.swing * step : 0)
  for (const h of clip.hits) if (Math.floor(h.s) === local) playHit(c, ch, t, h, when(h.s), step, p.bpm, buffers)
  for (const n of clip.notes) if (Math.floor(n.s) === local) playPitch(c, ch, t, n.m, n.v, when(n.s), n.l * step * 0.98)
}
function playSlot(c: BaseAudioContext, mix: Mixer, p: Project, sec: Section, local: number, at: number, buffers: Buffers): void {
  for (const t of p.tracks) {
    const ch = mix.channel(t.id)
    if (ch && audible(p, t, sec.muted)) playClip(c, ch, p, t, clipOf(sec.pattern, t.id), local, at, buffers)
  }
}

export interface Position {
  time: number
  /** 16th inside the pattern being played. */
  local: number
  pattern: string
  block: string | null
}

/** Plays a project live. Edits are heard straight away because it reads the project at every step. */
export class LabPlayer {
  private mix: Mixer | null = null
  private buffers: Buffers = new Map()
  private timer = 0
  /** Goes up on every play and stop, so a slow start can tell it was overtaken. */
  private run = 0
  private queue: Position[] = []
  private c: AudioContext | null = null
  private project: Project
  private what: { pattern: string } | 'song' = 'song'
  click = false
  playing = false
  onEnd: (() => void) | null = null

  constructor(p: Project) {
    this.project = p
  }

  /** Call after every change. */
  sync(p: Project): void {
    this.project = p
    this.mix?.sync(p)
    if (this.c) void loadBuffers(this.c, p, this.buffers)
  }
  select(what: { pattern: string } | 'song'): void {
    this.what = what
  }

  private async ready(): Promise<{ c: AudioContext; mix: Mixer }> {
    const c = (this.c = await resumeAudio())
    await loadBuffers(c, this.project, this.buffers)
    if (!this.mix) {
      this.mix = new Mixer(c, c.destination)
      this.mix.sync(this.project, true)
    }
    return { c, mix: this.mix }
  }

  async play(what: { pattern: string } | 'song', fromBlock?: string): Promise<void> {
    this.stop()
    this.what = what
    this.playing = true
    const run = ++this.run
    const { c } = await this.ready()
    if (run !== this.run) return
    let slot = what === 'song' && fromBlock ? (timeline(this.project, 'song').find((s) => s.block === fromBlock)?.from ?? 0) : 0
    let at = c.currentTime + 0.08
    const tick = () => {
      while (this.playing && at < c.currentTime + 0.18) {
        const t = timeline(this.project, this.what)
        const total = totalSlots(t)
        if (this.what === 'song' && slot >= total) {
          // Let the last sounds ring out before stopping.
          if (c.currentTime > at + 0.6) {
            this.stop()
            this.onEnd?.()
          }
          return
        }
        const s = this.what === 'song' ? slot : slot % total
        const sec = t.find((x) => s >= x.from && s < x.from + x.slots)!
        const local = s - sec.from
        playSlot(c, this.mix!, this.project, sec, local, at, this.buffers)
        if (this.click && local % 4 === 0) scheduleClick(c, at, { accent: local % 16 === 0, gain: 0.35 })
        this.queue.push({ time: at, local, pattern: sec.pattern.id, block: sec.block })
        if (this.queue.length > 64) this.queue.splice(0, 32)
        at += 15 / this.project.bpm
        slot++
      }
    }
    tick()
    this.timer = window.setInterval(tick, 40)
  }

  stop(): void {
    this.run++
    window.clearInterval(this.timer)
    this.playing = false
    this.queue = []
    // Throwing the mixer away silences everything already scheduled.
    this.mix?.close()
    this.mix = null
  }

  /** Where the ear is right now, allowing for the delay to the headphones. */
  position(): (Position & { exact: number }) | null {
    if (!this.c || !this.playing) return null
    const now = this.c.currentTime - (this.c.outputLatency || 0)
    let hit: Position | null = null
    for (const q of this.queue) if (q.time <= now) hit = q
    return hit && { ...hit, exact: hit.local + ((now - hit.time) * this.project.bpm) / 15 }
  }

  /** Hear one drum or sample without the beat running. */
  async tap(track: string, h: Hit): Promise<void> {
    const { c, mix } = await this.ready()
    const t = this.project.tracks.find((x) => x.id === track)
    const ch = mix.channel(track)
    if (t && ch) playHit(c, ch, t, h, c.currentTime + 0.005, 15 / this.project.bpm, this.project.bpm, this.buffers)
  }
  async press(track: string, m: number, v: number, dur: number): Promise<{ stop: () => void } | null> {
    const { c, mix } = await this.ready()
    const t = this.project.tracks.find((x) => x.id === track)
    const ch = mix.channel(track)
    if (!t || !ch) return null
    const voice = playPitch(c, ch, t, m, v, c.currentTime + 0.005, dur)
    return { stop: () => voice.stop(c.currentTime) }
  }
  buffer(id: number): AudioBuffer | undefined {
    return this.buffers.get(id)
  }
  async load(): Promise<void> {
    await this.ready()
  }
}

/** The browser's limiter delays sound by this much, so exports skip it. */
const LOOKAHEAD = 0.006
/** A moment of silence before bar 1: the limiter swallows anything at time zero. Trimmed off afterwards. */
const LEAD = 0.1
const RATE = 44100

/**
 * One track's part of one pattern, before the mixer. Drums and chords use a lot of
 * small sound generators, so a repeated part is built once and then replayed.
 */
async function renderPart(p: Project, track: Track, pattern: Pattern): Promise<AudioBuffer> {
  const step = 15 / p.bpm
  const slots = slotsOf(pattern)
  const c = new OfflineAudioContext(1, Math.ceil((slots * step + TAIL) * RATE), RATE)
  const input = c.createGain()
  input.connect(c.destination)
  const ch: Channel = { input, set: () => {}, last: null }
  for (let s = 0; s < slots; s++) playClip(c, ch, p, track, clipOf(pattern, track.id), s, s * step, new Map())
  return c.startRendering()
}
const TAIL = 2.5
/** Bass and samples cut off their own previous sound, even across patterns, so they are always played directly. */
const reusable = (t: Track) => t.kind === 'drums' || (t.kind === 'notes' && t.inst !== 'sub')

/** Render to audio, faster than real time. `loop` folds the tail back to the start so it repeats cleanly. */
export async function renderProject(p: Project, what: { pattern: string } | 'song', loop = false, onProgress?: (share: number) => void): Promise<AudioBuffer> {
  const t = timeline(p, what)
  const secs = secondsOf(p, t)
  const step = 15 / p.bpm
  const skip = Math.round((LEAD + (p.limiter ? LOOKAHEAD : 0)) * RATE)

  const parts = new Map<string, AudioBuffer>()
  const jobs = new Map<string, () => Promise<AudioBuffer>>()
  for (const sec of t)
    for (const tr of p.tracks) {
      const clip = clipOf(sec.pattern, tr.id)
      if (reusable(tr) && audible(p, tr, sec.muted) && (clip.hits.length || clip.notes.length)) jobs.set(`${sec.pattern.id}/${tr.id}`, () => renderPart(p, tr, sec.pattern))
    }
  let done = 0
  for (const [key, job] of jobs) {
    parts.set(key, await job())
    onProgress?.((++done / jobs.size) * 0.4)
  }

  const c = new OfflineAudioContext(2, Math.ceil((secs + TAIL) * RATE) + skip, RATE)
  const buffers = await loadBuffers(c, p)
  const mix = new Mixer(c, c.destination)
  mix.sync(p, true)
  for (const sec of t)
    for (const tr of p.tracks) {
      const ch = mix.channel(tr.id)
      if (!ch || !audible(p, tr, sec.muted)) continue
      if (reusable(tr)) {
        const part = parts.get(`${sec.pattern.id}/${tr.id}`)
        if (!part) continue
        const src = c.createBufferSource()
        src.buffer = part
        src.connect(ch.input)
        src.start(LEAD + sec.from * step)
      } else for (let s = 0; s < sec.slots; s++) playClip(c, ch, p, tr, clipOf(sec.pattern, tr.id), s, LEAD + (sec.from + s) * step, buffers)
    }
  for (let q = 1; q < 6; q++) {
    const at = (secs * q) / 6
    if (at > 1) void c.suspend(at).then(() => (onProgress?.(0.4 + q * 0.1), c.resume()))
  }
  const full = await c.startRendering()
  const n = Math.round((secs + (loop ? 0 : TAIL)) * RATE)
  const out = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: RATE })
  let peak = 0
  for (let k = 0; k < 2; k++) {
    const src = full.getChannelData(k).subarray(skip)
    const d = out.getChannelData(k)
    d.set(src.subarray(0, n))
    if (loop) for (let i = n; i < src.length; i++) d[i % n] += src[i]
    for (const v of d) peak = Math.max(peak, Math.abs(v))
  }
  // Only ever turned down, and only if it would clip.
  if (peak > 0.985) for (let k = 0; k < 2; k++) out.getChannelData(k).forEach((v, i, d) => (d[i] = (v * 0.98) / peak))
  return out
}
