import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { resample } from '../audio/wav'
import { db, getBlob } from '../db/db'
import type { AsrMessage, AsrRequest } from './asr.worker'

export interface HeardWord {
  text: string
  /** Seconds from the start of the recording. */
  start: number
  end: number
}
export interface Heard {
  text: string
  words: HeardWord[]
}

export const MODELS = {
  small: { id: 'onnx-community/whisper-tiny.en_timestamped', label: 'Quick', mb: 45 },
  better: { id: 'onnx-community/whisper-base.en_timestamped', label: 'More accurate, slower', mb: 80 },
} as const
export type ModelKey = keyof typeof MODELS
export interface AsrSetup {
  model: ModelKey
  /** Models already downloaded and saved in the browser. */
  have: ModelKey[]
}
const getSetup = async (): Promise<AsrSetup> => ({ model: 'small', have: [], ...((await db.kv.get('asr'))?.value as Partial<AsrSetup> | undefined) })
export const useAsrSetup = (): AsrSetup | undefined => useLiveQuery(getSetup, [])
export const setAsrModel = async (model: ModelKey) => db.kv.put({ key: 'asr', value: { ...(await getSetup()), model } })

let worker: Worker | null = null
let nextId = 1
const waiting = new Map<number, { ok: (h: Heard) => void; fail: (e: Error) => void }>()
let onProgress: ((ratio: number) => void) | null = null

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./asr.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent<AsrMessage>) => {
    const m = e.data
    if (m.type === 'progress') return onProgress?.(m.total ? m.loaded / m.total : 0)
    const w = waiting.get(m.id)
    waiting.delete(m.id)
    if (m.type === 'error') w?.fail(new Error(m.message))
    else w?.ok(m.type === 'done' ? { text: m.text, words: m.words } : { text: '', words: [] })
  }
  worker.onerror = () => {
    for (const w of waiting.values()) w.fail(new Error('The listener could not start.'))
    waiting.clear()
    worker = null
  }
  return worker
}

function ask(r: Omit<AsrRequest, 'id'>): Promise<Heard> {
  const id = nextId++
  return new Promise((ok, fail) => {
    waiting.set(id, { ok, fail })
    getWorker().postMessage({ id, ...r } satisfies AsrRequest, r.audio ? [r.audio.buffer] : [])
  })
}

export type AsrPhase = 'idle' | 'loading' | 'listening'

/** Turn a recording into words. The audio never leaves this device. */
export function useTranscriber() {
  const [phase, setPhase] = useState<AsrPhase>('idle')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)

  async function run(samples: Float32Array, rate: number): Promise<Heard | null> {
    const s = await getSetup()
    setError(null)
    setProgress(0)
    setPhase('loading')
    onProgress = setProgress
    try {
      const model = MODELS[s.model].id
      await ask({ model })
      if (!s.have.includes(s.model)) await db.kv.put({ key: 'asr', value: { ...s, have: [...s.have, s.model] } })
      setPhase('listening')
      // Copy, so the caller keeps its recording after this one is handed to the worker.
      const audio = new Float32Array(resample(samples, rate, 16000))
      return await ask({ model, audio })
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setError(/fetch|network|load/i.test(msg) ? 'The speech model could not be downloaded. Check your internet and try again. It only needs downloading once.' : `Listening failed: ${msg}`)
      return null
    } finally {
      onProgress = null
      setPhase('idle')
    }
  }
  return { run, phase, progress, error }
}

export async function takeSamples(audioId: number, c: AudioContext): Promise<{ samples: Float32Array; rate: number } | null> {
  const blob = await getBlob(audioId)
  if (!blob) return null
  const buf = await c.decodeAudioData(await blob.arrayBuffer())
  return { samples: buf.getChannelData(0), rate: buf.sampleRate }
}
