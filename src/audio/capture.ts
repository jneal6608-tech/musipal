import { loadCaptureWorklet } from './engine'

export interface Capture {
  samples: Float32Array
  sampleRate: number
  /** AudioContext time (seconds) of the first sample. */
  startTime: number
}

/**
 * Record raw mic samples, time-stamped against the AudioContext clock.
 * With `onChunk`, each piece is handed over as it arrives instead of being kept in memory.
 * Used where exact timing matters (latency calibration, and later pocket
 * and pitch analysis). For ordinary takes we use MediaRecorder instead,
 * which saves compressed audio and takes far less space.
 */
export async function startCapture(c: AudioContext, stream: MediaStream, onChunk?: (frame: number, data: Float32Array) => void): Promise<{ stop: () => Promise<Capture> }> {
  await loadCaptureWorklet(c)
  const source = c.createMediaStreamSource(stream)
  const node = new AudioWorkletNode(c, 'capture-processor', { numberOfInputs: 1, numberOfOutputs: 1 })
  const silent = c.createGain()
  silent.gain.value = 0
  source.connect(node).connect(silent).connect(c.destination)

  const chunks: { frame: number; data: Float32Array }[] = []
  let resolveDone: () => void = () => {}
  const done = new Promise<void>((r) => (resolveDone = r))
  node.port.onmessage = (e) => {
    if (e.data.done) resolveDone()
    else if (onChunk) onChunk(e.data.frame, e.data.data)
    else chunks.push(e.data)
  }

  return {
    async stop() {
      node.port.postMessage('stop')
      await Promise.race([done, new Promise((r) => setTimeout(r, 500))])
      source.disconnect()
      node.disconnect()
      silent.disconnect()
      const total = chunks.reduce((n, ch) => n + ch.data.length, 0)
      const samples = new Float32Array(total)
      let o = 0
      for (const ch of chunks) {
        samples.set(ch.data, o)
        o += ch.data.length
      }
      const firstFrame = chunks[0]?.frame ?? 0
      return { samples, sampleRate: c.sampleRate, startTime: firstFrame / c.sampleRate }
    },
  }
}
