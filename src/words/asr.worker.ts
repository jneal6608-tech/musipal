/// <reference lib="webworker" />
import { pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'

/** Turns speech into words, on this device. Runs in the background so the app stays smooth. */
export interface AsrRequest {
  id: number
  model: string
  audio?: Float32Array
}
export type AsrMessage =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready'; id: number }
  | { type: 'done'; id: number; text: string; words: { text: string; start: number; end: number }[] }
  | { type: 'error'; id: number; message: string }

const post = (m: AsrMessage) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m)
let loaded: { model: string; pipe: Promise<AutomaticSpeechRecognitionPipeline> } | null = null

function load(model: string) {
  if (loaded?.model === model) return loaded.pipe
  const files = new Map<string, { loaded: number; total: number }>()
  const pipe = pipeline('automatic-speech-recognition', model, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (p) => {
      if (p.status !== 'progress') return
      files.set(p.file, { loaded: p.loaded, total: p.total })
      const all = [...files.values()]
      post({ type: 'progress', loaded: all.reduce((a, f) => a + f.loaded, 0), total: all.reduce((a, f) => a + f.total, 0) })
    },
  }) as Promise<AutomaticSpeechRecognitionPipeline>
  loaded = { model, pipe }
  pipe.catch(() => (loaded = null))
  return pipe
}

self.onmessage = async (e: MessageEvent<AsrRequest>) => {
  const { id, model, audio } = e.data
  try {
    const pipe = await load(model)
    if (!audio) return post({ type: 'ready', id })
    const out = await pipe(audio, { return_timestamps: 'word', chunk_length_s: 30, stride_length_s: 5 })
    const r = Array.isArray(out) ? out[0] : out
    const words = ((r.chunks ?? []) as { text: string; timestamp: [number | null, number | null] }[]).map((c) => ({ text: c.text.trim(), start: c.timestamp[0] ?? 0, end: c.timestamp[1] ?? c.timestamp[0] ?? 0 }))
    post({ type: 'done', id, text: r.text.trim(), words })
  } catch (err) {
    post({ type: 'error', id, message: err instanceof Error ? err.message : String(err) })
  }
}
