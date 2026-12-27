import { startCapture } from '../../../audio/capture'
import { loadCaptureWorklet, openMic, resumeAudio, sleep, stopStream } from '../../../audio/engine'
import { toInt24, wav24 } from '../../../audio/wav'
import { db, requestPersistentStorage, type Recording } from '../../../db/db'
import { correctTime } from '../../../shell/latency/analysis'
import { getLatencyOffsetMs } from '../../../shell/latency/latencyStore'
import { LOOKAHEAD, type LabPlayer } from './engine'
import { newTrack, type Project } from './project'
import { addRecording, stepOf, type Pass } from './regions'

/** Audio is written to disk this often, so a crash loses no more than this. */
const SAVE_EVERY = 2
/** Extra sound kept either side of a looped take, so its edges can be moved later. */
const SPARE = 0.5

/** The part of a recording that holds one pass, in seconds from the first sample. */
export function passes(r: Recording, total: number): { from: number; to: number; pass: Omit<Pass, 'audioId'>; length: number }[] {
  const want = r.slots === null ? Infinity : (r.slots * 15) / r.bpm
  return r.passes.flatMap((t, i) => {
    // The voice lands in the recording this much after the music it goes with.
    const at = t - correctTime(r.started, r.delay * 1000)
    const length = Math.min(want, total - at)
    // A last pass that was barely started isn't a take.
    if (length < (i > 0 ? Math.min(1, want / 4) : 0.05)) return []
    const looped = r.passes.length > 1
    const from = looped ? Math.max(0, at - SPARE) : 0
    const to = looped ? Math.min(total, at + length + SPARE) : total
    return [{ from, to, pass: { offset: at - from, dur: to - from }, length }]
  })
}

/** Join a recording's saved pieces into finished takes and add them to the project. */
export async function finishRecording(id: number, commit: (f: (p: Project) => Project) => Promise<void>): Promise<string | null> {
  const r = await db.recordings.get(id)
  if (!r) return null
  const data = (await db.pieces.where({ rec: id }).sortBy('id')).map((x) => x.data)
  const whole = new Blob(data)
  const frames = Math.floor(whole.size / 3)
  const found = passes(r, frames / r.rate)
  let region: string | null = null
  if (found.length) {
    const cut = (s: number) => Math.round(s * r.rate) * 3
    const ids = (await db.blobs.bulkAdd(
      found.map((x) => ({ blob: wav24([whole.slice(cut(x.from), Math.min(whole.size, cut(x.to)))], 1, r.rate) })),
      { allKeys: true },
    )) as number[]
    await commit((p) => {
      // The track may have been removed since a crash. The voice still needs somewhere to go.
      const home = p.tracks.some((t) => t.id === r.track) ? p : { ...p, tracks: [...p.tracks, newTrack('vocal', 'Recovered vocals', { id: r.track })] }
      const done = addRecording(home, r.track, r.from * stepOf(p), Math.max(...found.map((x) => x.length)), found.map((x, i) => ({ ...x.pass, audioId: ids[i] })))
      region = done?.region ?? null
      return done?.project ?? p
    })
    requestPersistentStorage().catch(() => {})
  }
  // Only now that the project holds the finished takes are the pieces let go.
  await discardRecording(id)
  return region
}
export async function discardRecording(id: number): Promise<void> {
  await db.transaction('rw', db.recordings, db.pieces, async () => {
    await db.pieces.where({ rec: id }).delete()
    await db.recordings.delete(id)
  })
}

export interface RecordPlan {
  project: Project
  track: string
  from: number
  /** Stop here by itself (punch in), or come back round to `from` (loop). */
  to: number | null
  loop: boolean
  /** Play the song for a bar first instead of clicks. */
  leadIn: boolean
}

export class VocalRecorder {
  private peak = 0
  clipped = false
  id = 0
  /** Set when the recording ends by itself. */
  onDone: (() => void) | null = null
  private player: LabPlayer
  private stream: MediaStream | null = null
  private capture: { stop: () => Promise<unknown> } | null = null
  private waiting: Float32Array[] = []
  private held = 0
  private rate = 48000
  private writes: Promise<unknown> = Promise.resolve()
  private stopped: Promise<void> | null = null
  private delay = 0
  /** Stop was pressed, perhaps before the mic had even opened. */
  private over = false

  constructor(player: LabPlayer) {
    this.player = player
  }

  async start(plan: RecordPlan): Promise<void> {
    const { project: p, from, to, loop } = plan
    const c = await resumeAudio()
    // Loading this restarts Chrome's sound output the first time, so it comes before the mic opens.
    await loadCaptureWorklet(c)
    if (this.over) return
    this.stream = await openMic()
    if (this.over) return stopStream(this.stream)
    this.rate = c.sampleRate
    this.delay = (await getLatencyOffsetMs()) / 1000 + (p.limiter ? LOOKAHEAD : 0)
    const row: Recording = { project: p.id!, track: plan.track, at: Date.now(), rate: this.rate, started: 0, delay: this.delay, from, slots: to === null ? null : to - from, bpm: p.bpm, passes: [] }
    this.id = (await db.recordings.add(row)) as number
    if (this.over) return this.abandon()
    const update = (part: Partial<Recording>) => (this.writes = this.writes.then(() => db.recordings.update(this.id, part)))
    let first = true
    this.capture = await startCapture(c, this.stream, (frame, data) => {
      if (first) {
        first = false
        void update({ started: frame / this.rate })
      }
      for (let i = 0; i < data.length; i++) this.peak = Math.max(this.peak, Math.abs(data[i]))
      if (this.peak >= 0.99) this.clipped = true
      this.waiting.push(data)
      this.held += data.length
      if (this.held >= SAVE_EVERY * this.rate) this.write()
    })
    if (this.over) return this.abandon()
    // Unplugging the mic ends the recording and keeps what there is.
    this.stream.getAudioTracks()[0]?.addEventListener('ended', () => this.onDone?.())

    const lead = plan.leadIn ? Math.min(16, from) : 0
    const starts: number[] = []
    this.player.onSlot = (slot, at) => {
      if (slot === from) {
        starts.push(at)
        void update({ passes: [...starts] })
      }
      if (to !== null && !loop && slot === to) {
        // Wait until the end has reached the mic too.
        const left = at - c.currentTime + this.delay + 0.3
        this.player.onSlot = null
        window.setTimeout(() => this.onDone?.(), Math.max(0, left * 1000))
      }
    }
    await this.player.play('song', {
      at: from - lead,
      loop: loop && to !== null ? [from, to] : null,
      countIn: Math.round((16 - lead) / 4),
      hush: { track: plan.track, from: from * stepOf(p), to: loop || to === null ? Infinity : to * stepOf(p) },
    })
  }

  private async abandon(): Promise<void> {
    await this.capture?.stop()
    stopStream(this.stream)
    await this.writes.catch(() => {})
    await discardRecording(this.id)
  }

  /** Loudest moment since the last time this was asked, for the meter. */
  takePeak(): number {
    const p = this.peak
    this.peak = 0
    return p
  }

  private write(): void {
    if (!this.held) return
    const all = new Float32Array(this.held)
    let at = 0
    for (const d of this.waiting) {
      all.set(d, at)
      at += d.length
    }
    this.waiting = []
    this.held = 0
    const data = toInt24(all).buffer
    this.writes = this.writes.then(() => db.pieces.add({ rec: this.id, data }))
    // Out of space, most likely. Stop now, while what was saved so far is still safe.
    this.writes.catch(() => this.onDone?.())
  }

  /** Stop the mic and make sure everything is on disk. Safe to call twice. */
  stop(): Promise<void> {
    this.over = true
    this.stopped ??= (async () => {
      this.player.onSlot = null
      this.player.stop()
      // The last thing that was sung is still on its way in.
      await sleep(Math.max(0, this.delay) * 1000 + 60)
      await this.capture?.stop()
      stopStream(this.stream)
      this.write()
      await this.writes
    })()
    return this.stopped
  }
}
