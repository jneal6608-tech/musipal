/**
 * The shared audio engine. There is one AudioContext for the whole app
 * (creating many is slow and wastes battery on a Chromebook).
 */

let ctx: AudioContext | null = null
let workletLoaded: Promise<void> | null = null

export function getAudioContext(): AudioContext {
  if (!ctx) ctx = new AudioContext({ latencyHint: 'interactive' })
  return ctx
}

/** Chrome only lets audio start after you click something, so call this from a click. */
export async function resumeAudio(): Promise<AudioContext> {
  const c = getAudioContext()
  if (c.state !== 'running') await c.resume()
  return c
}

export interface ClickOptions {
  accent?: boolean
  gain?: number
  /** Softer, lower tick (e.g. for a background metronome). */
  soft?: boolean
  /** Where it plays. Cutting this off silences clicks that are still to come. */
  out?: AudioNode
}

/** Schedule a short click at an exact AudioContext time (seconds). */
export function scheduleClick(c: AudioContext, when: number, opts: ClickOptions = {}): void {
  const { accent = false, gain = 0.8, soft = false, out = c.destination } = opts
  const osc = c.createOscillator()
  const env = c.createGain()
  osc.type = soft ? 'sine' : 'square'
  osc.frequency.value = soft ? 800 : accent ? 1600 : 1000
  const peak = soft ? gain * 0.35 : gain
  env.gain.setValueAtTime(peak, when)
  env.gain.exponentialRampToValueAtTime(0.001, when + (soft ? 0.05 : 0.03))
  osc.connect(env).connect(out)
  osc.start(when)
  osc.stop(when + 0.06)
}

/**
 * Open the microphone with Chrome's "phone call" processing turned off.
 * Echo cancellation, noise suppression and auto-volume would change the
 * sound and timing of your voice, which would spoil measurements.
 */
export function openMic(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  })
}

export function stopStream(stream: MediaStream | null | undefined): void {
  stream?.getTracks().forEach((t) => t.stop())
}

export function loadCaptureWorklet(c: AudioContext): Promise<void> {
  if (!workletLoaded) {
    workletLoaded = c.audioWorklet.addModule(`${import.meta.env.BASE_URL}worklets/capture-processor.js`)
    // If it couldn't be fetched, the next try starts over.
    workletLoaded.catch(() => (workletLoaded = null))
  }
  return workletLoaded
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}
