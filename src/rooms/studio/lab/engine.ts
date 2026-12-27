import { playDrum } from '../../../audio/drums'
import { resumeAudio, scheduleClick } from '../../../audio/engine'
import { playNote } from '../../../audio/instruments'
import { midiToFreq } from '../../../audio/notes'
import { playSynth } from '../../../audio/voice'
import { getBlob } from '../../../db/db'
import { loadFx, ringOut } from './fx'
import { isWide, Mixer, type Channel } from './mixer'
import { audible, clipOf, LANE, PLAIN, secondsOf, slotsOf, timeline, totalSlots, type Clip, type Hit, type Pattern, type Project, type Region, type Sample, type Section, type Track } from './project'
import { blockStarts, hasLine, points, segments, songSlots, startOf, stepOf } from './regions'

export type Buffers = Map<number, AudioBuffer>
type What = { pattern: string } | 'song'

/** The browser's limiter delays sound by this much. Exports trim it off, and recording allows for it. */
export const LOOKAHEAD = 0.006

/** Every recording that will be heard. Takes that aren't picked stay on disk, to save memory. */
function needed(p: Project, what: What, only?: Set<string>): Set<number> {
  const out = new Set<number>()
  const want = (id: string) => !only || only.has(id)
  for (const t of p.tracks) {
    if (t.sample && want(t.id)) out.add(t.sample.audioId)
    if (what === 'song' && !only && isFrozen(p, t)) out.add(t.frozen!.audioId)
  }
  if (what === 'song') {
    const starts = blockStarts(p)
    const frozen = new Set(only ? [] : p.tracks.filter((t) => isFrozen(p, t)).map((t) => t.id))
    for (const r of p.regions) if (want(r.track) && !frozen.has(r.track) && !r.mute && startOf(p, r, starts) !== null) for (const g of segments(r)) out.add(g.take.audioId)
  }
  return out
}
/** Decode what's needed and forget the rest. Missing or broken files are skipped. */
async function loadBuffers(c: BaseAudioContext, ids: Set<number>, have: Buffers = new Map()): Promise<Buffers> {
  for (const id of have.keys()) if (!ids.has(id)) have.delete(id)
  await Promise.all(
    [...ids].map(async (id) => {
      if (have.has(id)) return
      const blob = await getBlob(id)
      if (blob) have.set(id, await c.decodeAudioData(await blob.arrayBuffer()).catch(() => new AudioBuffer({ length: 1, sampleRate: c.sampleRate })))
    }),
  )
  return have
}

const backwards = new WeakMap<AudioBuffer, AudioBuffer>()
function reversed(b: AudioBuffer): AudioBuffer {
  let r = backwards.get(b)
  if (!r) {
    r = new AudioBuffer({ length: b.length, numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate })
    for (let k = 0; k < b.numberOfChannels; k++) r.copyToChannel(new Float32Array(b.getChannelData(k)).reverse(), k)
    backwards.set(b, r)
  }
  return r
}

export const sampleRate = (s: Sample, bpm: number): number => 2 ** (s.pitch / 12) * (s.bpm ? bpm / s.bpm : 1)

/** Play part of a sample. `hold` is for notes: how long the key is down, in seconds. */
function playCut(c: BaseAudioContext, out: AudioNode, whole: AudioBuffer, cut: { start: number; end: number; reverse?: boolean }, rate: number, v: number, at: number, hold?: number, loop?: { start: number; end: number } | null) {
  const src = c.createBufferSource()
  src.buffer = cut.reverse ? reversed(whole) : whole
  src.playbackRate.value = rate
  const g = c.createGain()
  g.gain.setValueAtTime(v, at)
  src.connect(g).connect(out)
  const flip = (a: number, b: number) => (cut.reverse ? [whole.duration - b, whole.duration - a] : [a, b])
  const [from, to] = flip(cut.start, Math.min(cut.end, whole.duration))
  if (loop && hold !== undefined) {
    const [a, b] = flip(loop.start, loop.end)
    src.loop = true
    src.loopStart = a
    src.loopEnd = b
    src.start(at, from)
  } else src.start(at, from, Math.max(0.01, to - from))
  const stop = (x: number) => {
    g.gain.setTargetAtTime(0, x, 0.004)
    src.stop(x + 0.04)
  }
  if (hold !== undefined) stop(at + hold)
  return { stop }
}

export function playHit(c: BaseAudioContext, ch: Channel, t: Track, h: Hit, at: number, step: number, bpm: number, buffers: Buffers): void {
  const n = h.r ?? 1
  for (let k = 0; k < n; k++) {
    const when = at + (k * step) / n
    if (t.kind === 'drums' && h.d) {
      const lane = t.lanes?.[h.d] ?? LANE
      if (lane.volume > 0) playDrum(c, h.d, when, h.v * lane.volume, ch.input, lane)
    } else if (t.sample) {
      const buf = buffers.get(t.sample.audioId)
      const cut = h.p === undefined ? t.sample : t.sample.pads?.[h.p]
      if (!buf || !cut) return
      ch.last?.stop(when)
      const rate = sampleRate(t.sample, bpm) * (h.p === undefined ? 1 : 2 ** ((t.sample.pads![h.p].pitch ?? 0) / 12))
      ch.last = playCut(c, ch.input, buf, cut, rate, h.v, when)
    }
  }
}
export function playPitch(c: BaseAudioContext, ch: Channel, t: Track, m: number, v: number, at: number, dur: number, bpm: number, buffers: Buffers): { stop: (at: number) => void } {
  if (t.sample) {
    const buf = buffers.get(t.sample.audioId)
    // Middle C plays the sample at its own pitch.
    return buf ? playCut(c, ch.input, buf, t.sample, sampleRate(t.sample, bpm) * 2 ** ((m - 60) / 12), v, at, dur, t.sample.loop) : { stop: () => {} }
  }
  if (t.inst === 'synth') {
    const s = t.synth ?? PLAIN
    const voice = playSynth(c, s, m, at, dur, v, ch.input, s.glide > 0 ? ch.lastFreq : null)
    ch.lastFreq = midiToFreq(m)
    return voice
  }
  // Bass notes cut each other off, so low notes never pile up into mud.
  if (t.inst === 'sub') ch.last?.stop(at)
  const voice = playNote(c, t.inst ?? 'keys', m, at, dur, v, ch.input)
  if (t.inst === 'sub') ch.last = voice
  return voice
}

/** Play what one track starts inside one 16th. */
function playClip(c: BaseAudioContext, ch: Channel, p: Project, t: Track, clip: Clip, local: number, at: number, buffers: Buffers): void {
  const step = stepOf(p)
  const when = (s: number) => at + (s - local) * step + (local % 2 ? p.swing * step : 0)
  const keys = t.kind === 'notes' || t.sample?.mode === 'keys'
  if (!keys) for (const h of clip.hits) if (Math.floor(h.s) === local && (h.p !== undefined) === (t.sample?.mode === 'pads')) playHit(c, ch, t, h, when(h.s), step, p.bpm, buffers)
  if (keys) for (const n of clip.notes) if (Math.floor(n.s) === local) playPitch(c, ch, t, n.m, n.v, when(n.s), n.l * step * 0.98, p.bpm, buffers)
}
/** The kick's own hits decide the dips, even in a file the kick isn't in. */
function duckSlot(mix: Mixer, p: Project, sec: Section, local: number, at: number): void {
  if (!p.tracks.some((t) => t.duck?.amount)) return
  const step = stepOf(p)
  for (const t of p.tracks) {
    if (t.kind !== 'drums' || !audible(p, t, sec.muted)) continue
    for (const h of clipOf(sec.pattern, t.id).hits)
      if (h.d === 'kick' && Math.floor(h.s) === local) for (let k = 0; k < (h.r ?? 1); k++) mix.kick(p, at + (h.s - local) * step + (local % 2 ? p.swing * step : 0) + (k * step) / (h.r ?? 1))
  }
}

/* ---- Vocals and frozen tracks: long sounds with a fixed place in the song ---- */
/** Joins overlap by this much, one fading out while the next fades in, so they never click. */
const JOIN = 0.008
interface Long {
  key: string
  track: string
  audioId: number
  /** Seconds from the top of the song. */
  from: number
  to: number
  /** Place in the recording that lines up with `from`. */
  offset: number
  region: Region | null
  /** Where the region starts and ends, for its fades. */
  span: [number, number]
}
export interface Hush {
  track: string
  from: number
  to: number
}
function longSounds(p: Project, frozen: boolean, hush: Hush | null = null): Long[] {
  const starts = blockStarts(p)
  const out: Long[] = []
  const ice = new Set(frozen ? p.tracks.filter((t) => isFrozen(p, t)).map((t) => t.id) : [])
  for (const r of p.regions) {
    const s = startOf(p, r, starts)
    // A frozen track's recordings are already inside its frozen audio.
    if (s === null || r.mute || ice.has(r.track)) continue
    segments(r).forEach((g, i) => out.push({ key: `${r.id}/${i}`, track: r.track, audioId: g.take.audioId, from: s + g.from, to: s + g.to, offset: g.take.offset + g.from, region: r, span: [s, s + r.length] }))
  }
  if (frozen) for (const t of p.tracks) if (isFrozen(p, t)) out.push({ key: `frozen/${t.id}`, track: t.id, audioId: t.frozen!.audioId, from: 0, to: Infinity, offset: 0, region: null, span: [0, Infinity] })
  if (!hush) return out
  // While recording, whatever is being replaced stays quiet.
  return out.flatMap((x) => {
    if (x.track !== hush.track || x.to <= hush.from || x.from >= hush.to) return [x]
    const cuts: Long[] = []
    if (x.from < hush.from) cuts.push({ ...x, key: `${x.key}a`, to: hush.from })
    if (x.to > hush.to) cuts.push({ ...x, key: `${x.key}b`, from: hush.to, offset: x.offset + hush.to - x.from })
    return cuts
  })
}
interface Voice {
  stop: (at: number) => void
  /** Where it plays from. If this changes, it has to be restarted. */
  place: string
  /** Its volume and fades, which can change while it plays. */
  shape: string
  reshape: (x: Long, now: number) => void
}
const placeOf = (x: Long, bpm: number) => [bpm, x.track, x.audioId, x.from, x.to, x.offset].join()
const shapeOf = (x: Long) => (x.region ? [x.region.gain, x.region.fadeIn, x.region.fadeOut, ...x.span].join() : '')
/** Start one long sound. `zero` is when the top of the song would have been. Starting late starts part-way in. */
function playLong(c: BaseAudioContext, mix: Mixer, x: Long, zero: number, now: number, buffers: Buffers, bpm = 0): Voice | null {
  const ch = mix.channel(x.track)
  const buf = buffers.get(x.audioId)
  if (!ch || !buf) return null
  // A take that began recording later than the region has nothing to play before that.
  const begin = Math.max(x.from, x.from - x.offset, now - zero)
  const last = Math.min(x.to + (x.region ? JOIN : 0), x.from - x.offset + buf.duration)
  if (last <= begin) return null
  const src = c.createBufferSource()
  src.buffer = buf
  const g = c.createGain()
  const at = zero + begin
  let node: AudioNode = src.connect(g)
  let reshape: Voice['reshape'] = () => {}
  if (x.region) {
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(1, at + JOIN)
    if (x.to > begin + JOIN) {
      g.gain.setValueAtTime(1, zero + x.to)
      g.gain.linearRampToValueAtTime(0, zero + x.to + JOIN)
    }
    const shape = c.createGain()
    const lay = ({ region: r, span: [a, b] }: Long, t0: number) => {
      const squeeze = Math.min(1, r!.length / Math.max(1e-6, r!.fadeIn + r!.fadeOut))
      const [fi, fo] = [r!.fadeIn * squeeze, r!.fadeOut * squeeze]
      const height = (t: number) => r!.gain * Math.min(1, fi ? Math.max(0, (t - a) / fi) : 1, fo ? Math.max(0, (b - t) / fo) : 1)
      if (t0 === begin) shape.gain.setValueAtTime(height(t0), at)
      else shape.gain.linearRampToValueAtTime(height(t0), zero + t0)
      for (const t of [a + fi, b - fo, b]) if (t > t0 && t <= last) shape.gain.linearRampToValueAtTime(height(t), zero + t)
    }
    lay(x, begin)
    reshape = (y, t) => {
      // Not heard yet: start over. Already playing: glide to the new volume, so it doesn't click.
      if (t <= at) {
        shape.gain.cancelScheduledValues(0)
        lay(y, begin)
      } else {
        shape.gain.cancelAndHoldAtTime(t)
        lay(y, t - zero + 0.02)
      }
    }
    node = node.connect(shape)
  }
  node.connect(x.region ? ch.input : ch.after)
  src.start(at, begin - x.from + x.offset, last - begin)
  return {
    place: placeOf(x, bpm),
    shape: shapeOf(x),
    reshape,
    stop: (t) => {
      g.gain.cancelAndHoldAtTime(t)
      g.gain.setTargetAtTime(0, t, 0.003)
      src.stop(t + 0.03)
    },
  }
}

/** Everything that decides how a frozen track sounds. If any of it changes, the frozen audio is out of date. */
export function freezeKey(p: Project, id: string): string {
  const t = p.tracks.find((x) => x.id === id)
  if (!t) return ''
  const { inst, synth, lanes, sample, fx } = t
  const used = new Set(p.song.map((b) => b.pattern))
  const starts = blockStarts(p)
  return JSON.stringify([
    [inst, synth, lanes, sample, fx],
    p.bpm,
    p.swing,
    p.song.map((b) => [b.pattern, b.times, b.muted.includes(id)]),
    p.patterns.filter((x) => used.has(x.id)).map((x) => [x.id, x.bars, clipOf(x, id)]),
    // With the place each one ends up at, because swapping two blocks that look the same moves them.
    p.regions.filter((r) => r.track === id).map((r) => [r, startOf(p, r, starts)]),
    p.auto.filter((a) => a.track === id && (a.param === 'filter' || a.param === 'delay')).map((a) => [a.param, points(p, a, starts)]),
  ])
}
const checked = new WeakMap<Project, Map<string, boolean>>()
export function isFrozen(p: Project, t: Track): boolean {
  if (!t.frozen) return false
  let m = checked.get(p)
  if (!m) checked.set(p, (m = new Map()))
  let ok = m.get(t.id)
  if (ok === undefined) m.set(t.id, (ok = t.frozen.key === freezeKey(p, t.id)))
  return ok
}

export interface Position {
  time: number
  /** 16th inside the pattern being played. */
  local: number
  pattern: string
  block: string | null
  /** 16th from the top of the song. */
  slot: number
}
export interface PlayOptions {
  /** Start here, in 16ths from the top of the song. */
  at?: number
  /** Repeat this part of the song, in 16ths. */
  loop?: [number, number] | null
  /** Clicks to hear before anything plays, one per beat. */
  countIn?: number
  hush?: Hush | null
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
  private what: What = 'song'
  private long = new Map<string, Voice>()
  private hush: Hush | null = null
  private clicks: GainNode | null = null
  click = false
  playing = false
  onEnd: (() => void) | null = null
  /** Called as each 16th of the song is lined up, with the exact time it will sound. */
  onSlot: ((slot: number, at: number) => void) | null = null

  constructor(p: Project) {
    this.project = p
  }

  /** Call after every change. */
  sync(p: Project): void {
    const old = this.project
    this.project = p
    this.mix?.sync(p)
    if (this.playing && this.what === 'song' && this.c && (old.regions !== p.regions || old.song !== p.song || old.patterns !== p.patterns || old.bpm !== p.bpm || old.tracks !== p.tracks || old.auto !== p.auto)) {
      // Recordings that moved are stopped here, and start again where they should be now. The rest play on.
      const now = new Map(longSounds(p, true, this.hush).map((x) => [x.key, x]))
      for (const [key, v] of this.long) {
        const x = now.get(key)
        if (!x || placeOf(x, p.bpm) !== v.place) {
          v.stop(this.c.currentTime)
          this.long.delete(key)
        } else if (shapeOf(x) !== v.shape) {
          v.reshape(x, this.c.currentTime)
          v.shape = shapeOf(x)
        }
      }
    }
    if (this.c) void loadBuffers(this.c, needed(p, this.what), this.buffers)
  }
  private cutLong(at: number): void {
    for (const v of this.long.values()) v.stop(at)
    this.long.clear()
  }
  select(what: What): void {
    this.what = what
  }

  private async ready(): Promise<{ c: AudioContext; mix: Mixer }> {
    const c = (this.c = await resumeAudio())
    await Promise.all([loadBuffers(c, needed(this.project, this.what), this.buffers), loadFx(c)])
    if (!this.mix) {
      this.mix = new Mixer(c, c.destination, { meters: true })
      this.mix.lines = this.what === 'song' && this.playing
      this.mix.sync(this.project, true)
    }
    return { c, mix: this.mix }
  }

  async play(what: What, opts: PlayOptions = {}): Promise<void> {
    this.stop()
    this.what = what
    this.playing = true
    this.hush = opts.hush ?? null
    const run = ++this.run
    const { c, mix } = await this.ready()
    if (run !== this.run) return
    const clicks = (this.clicks = c.createGain())
    clicks.connect(c.destination)
    let slot = what === 'song' ? (opts.at ?? 0) : 0
    let at = c.currentTime + 0.1
    // The limiter holds the music back a touch, so the click waits with it.
    const late = () => (this.project.limiter ? LOOKAHEAD : 0)
    for (let k = 0; k < (opts.countIn ?? 0); k++) {
      scheduleClick(c, at + late(), { accent: k % 4 === 0, gain: 0.5, out: clicks })
      at += 4 * stepOf(this.project)
    }
    const tick = () => {
      while (this.playing && at < c.currentTime + 0.18) {
        const p = this.project
        const step = stepOf(p)
        const song = this.what === 'song'
        const t = timeline(p, this.what)
        if (song && opts.loop && slot >= opts.loop[1]) {
          slot = opts.loop[0]
          this.cutLong(at)
        }
        const total = song ? songSlots(p) : totalSlots(t)
        if (song && !opts.loop && slot >= total && !this.onSlot) {
          // Let the last sounds ring out before stopping.
          if (c.currentTime > at + tailOf(p)) {
            this.stop()
            this.onEnd?.()
          }
          return
        }
        const s = song ? slot : slot % total
        const sec = t.find((x) => s >= x.from && s < x.from + x.slots)
        const local = sec ? s - sec.from : s
        if (song) {
          mix.draw(p, s, at, step)
          const zero = at - s * step
          for (const x of longSounds(p, true, this.hush)) {
            if (this.long.has(x.key) || x.from >= (s + 1) * step || x.to <= s * step) continue
            const v = playLong(c, mix, x, zero, Math.max(at, c.currentTime + 0.005), this.buffers, p.bpm)
            if (v) this.long.set(x.key, v)
          }
        }
        if (sec) {
          duckSlot(mix, p, sec, local, at)
          for (const tr of p.tracks) {
            const ch = mix.channel(tr.id)
            if (ch && audible(p, tr, sec.muted) && !(song && isFrozen(p, tr))) playClip(c, ch, p, tr, clipOf(sec.pattern, tr.id), local, at, this.buffers)
          }
        }
        if (this.click && s % 4 === 0) scheduleClick(c, at + late(), { accent: local % 16 === 0, gain: 0.35, out: clicks })
        this.queue.push({ time: at, local, pattern: sec?.pattern.id ?? '', block: sec?.block ?? null, slot: s })
        if (this.queue.length > 64) this.queue.splice(0, 32)
        if (song) this.onSlot?.(s, at)
        at += step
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
    this.long.clear()
    this.hush = null
    this.clicks?.disconnect()
    this.clicks = null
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
    // It stays at the end while the last sounds ring out.
    return hit && { ...hit, exact: hit.local + Math.min(1, (now - hit.time) / stepOf(this.project)) }
  }
  /** The loudest moment just now, for a track or (without an id) the whole song. 1 = the ceiling. */
  level(track?: string): number {
    const m = track === undefined ? this.mix?.meter : this.mix?.channel(track)?.meter
    if (!m) return 0
    const d = new Float32Array(m.fftSize)
    m.getFloatTimeDomainData(d)
    let peak = 0
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]))
    return peak
  }

  /** Hear one drum or sample without the beat running. */
  async tap(track: string, h: Hit): Promise<void> {
    const { c, mix } = await this.ready()
    const t = this.project.tracks.find((x) => x.id === track)
    const ch = mix.channel(track)
    if (t && ch) playHit(c, ch, t, h, c.currentTime + 0.005, stepOf(this.project), this.project.bpm, this.buffers)
  }
  async press(track: string, m: number, v: number, dur: number): Promise<{ stop: () => void } | null> {
    const { c, mix } = await this.ready()
    const t = this.project.tracks.find((x) => x.id === track)
    const ch = mix.channel(track)
    if (!t || !ch) return null
    const voice = playPitch(c, ch, t, m, v, c.currentTime + 0.005, dur, this.project.bpm, this.buffers)
    return { stop: () => voice.stop(c.currentTime) }
  }
  buffer(id: number): AudioBuffer | undefined {
    return this.buffers.get(id)
  }
  async load(): Promise<void> {
    await this.ready()
  }
}

/** A moment of silence before bar 1: the limiter swallows anything at time zero. Trimmed off afterwards. */
const LEAD = 0.1
const RATE = 44100
const TAIL = 2.5
/** How long the song rings on after its last 16th. */
const tailOf = (p: Project) => Math.min(12, Math.max(TAIL, ...p.tracks.map((x) => TAIL * 0.6 + ringOut(x.fx, p.bpm, hasLine(p, x.id, 'delay')))))

/**
 * One track's part of one pattern, before the mixer. Drums and chords use a lot of
 * small sound generators, so a repeated part is built once and then replayed.
 */
async function renderPart(p: Project, track: Track, pattern: Pattern): Promise<AudioBuffer> {
  const step = stepOf(p)
  const slots = slotsOf(pattern)
  const c = new OfflineAudioContext(1, Math.ceil((slots * step + TAIL) * RATE), RATE)
  const ch: Channel = { input: c.destination, after: c.destination, last: null, lastFreq: null }
  for (let s = 0; s < slots; s++) playClip(c, ch, p, track, clipOf(pattern, track.id), s, s * step, new Map())
  return c.startRendering()
}
/** Bass, samples and slides depend on the note before, even across patterns, so they are always played directly. */
const reusable = (t: Track) => t.kind === 'drums' || (t.kind === 'notes' && t.inst !== 'sub' && !(t.inst === 'synth' && ((t.synth?.glide ?? 0) > 0 || (t.synth?.release ?? 0) > 0.4)))

export interface RenderOptions {
  /** Fold the tail back to the start so it repeats cleanly. */
  loop?: boolean
  /** Only these tracks. Unless `finish` is set, the limiter is off and nothing is turned down. */
  only?: string[]
  finish?: boolean
  /** Only this track, straight after its effects. */
  freeze?: string
  onProgress?: (share: number) => void
  /** Built parts to reuse between renders of the same project. */
  parts?: Map<string, AudioBuffer>
}

/** Render to audio, faster than real time. Uses the same code as live playback. */
export async function renderProject(p: Project, what: What, o: RenderOptions = {}): Promise<AudioBuffer> {
  const { loop = false, onProgress } = o
  const t = timeline(p, what)
  const step = stepOf(p)
  const song = what === 'song'
  const secs = song ? songSlots(p) * step : secondsOf(p, t)
  const only = o.freeze ? new Set([o.freeze]) : o.only ? new Set(o.only) : undefined
  // Every file has the same length, whichever tracks are in it.
  const tail = tailOf(p)
  const limited = p.limiter && (!only || !!o.finish)
  const skip = Math.round((LEAD + (limited ? LOOKAHEAD : 0)) * RATE)
  const wanted = p.tracks.filter((x) => !only || only.has(x.id))
  const heard = (tr: Track, muted?: string[]) => (o.freeze ? !muted?.includes(tr.id) : audible(p, tr, muted))

  const parts = o.parts ?? new Map<string, AudioBuffer>()
  const jobs = new Map<string, () => Promise<AudioBuffer>>()
  for (const sec of t)
    for (const tr of wanted) {
      const clip = clipOf(sec.pattern, tr.id)
      const key = `${sec.pattern.id}/${tr.id}`
      if (reusable(tr) && !parts.has(key) && heard(tr, sec.muted) && (clip.hits.length || clip.notes.length)) jobs.set(key, () => renderPart(p, tr, sec.pattern))
    }
  let done = 0
  for (const [key, job] of jobs) {
    parts.set(key, await job())
    onProgress?.((++done / jobs.size) * 0.4)
  }

  const channels = o.freeze && !isWide(wanted[0]) ? 1 : 2
  const c = new OfflineAudioContext(channels, Math.ceil((secs + tail) * RATE) + skip, RATE)
  const [buffers] = await Promise.all([loadBuffers(c, needed(p, what, only ?? new Set(p.tracks.map((x) => x.id)))), loadFx(c)])
  const mix = new Mixer(c, c.destination, { only, tap: o.freeze, limiter: limited })
  mix.lines = song
  mix.sync(p, true)
  if (song) for (const x of longSounds(p, false)) if (wanted.some((w) => w.id === x.track)) playLong(c, mix, x, LEAD, 0, buffers)
  const schedule = (from: number, to: number) => {
    for (let s = from; s < to; s++) {
      const at = LEAD + s * step
      if (song) mix.draw(p, s, at, step)
      const sec = t.find((x) => s >= x.from && s < x.from + x.slots)
      if (!sec) continue
      const local = s - sec.from
      duckSlot(mix, p, sec, local, at)
      for (const tr of wanted) {
        const ch = mix.channel(tr.id)
        if (!ch || !heard(tr, sec.muted)) continue
        if (!reusable(tr)) playClip(c, ch, p, tr, clipOf(sec.pattern, tr.id), local, at, buffers)
        else if (local === 0) {
          const part = parts.get(`${sec.pattern.id}/${tr.id}`)
          if (!part) continue
          const src = c.createBufferSource()
          src.buffer = part
          src.connect(ch.input)
          src.start(at)
        }
      }
    }
  }
  // Line notes up a couple of seconds ahead. With a whole song waiting at once, Chrome slows to a crawl.
  const total = song ? songSlots(p) : totalSlots(t)
  const ahead = Math.ceil(2 / step)
  schedule(0, Math.min(ahead, total))
  for (let s = ahead; s < total; s += ahead)
    void c.suspend(LEAD + s * step - 0.1).then(() => {
      schedule(s, Math.min(s + ahead, total))
      onProgress?.(0.4 + (0.6 * s) / total)
      return c.resume()
    })
  const full = await c.startRendering()
  const n = Math.round((secs + (loop ? 0 : tail)) * RATE)
  const out = new AudioBuffer({ length: n, numberOfChannels: channels, sampleRate: RATE })
  let peak = 0
  for (let k = 0; k < channels; k++) {
    const src = full.getChannelData(k).subarray(skip)
    const d = out.getChannelData(k)
    d.set(src.subarray(0, n))
    if (loop) for (let i = n; i < src.length; i++) d[i % n] += src[i]
    for (const v of d) peak = Math.max(peak, Math.abs(v))
  }
  // Only ever turned down, and only if it would clip. Separate files are left alone, so they still add up.
  if (peak > 0.985 && (!only || o.finish)) for (let k = 0; k < channels; k++) out.getChannelData(k).forEach((v, i, d) => (d[i] = (v * 0.98) / peak))
  return out
}
