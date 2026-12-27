import { useEffect, useRef, useState } from 'react'
import { getBlob } from '../../../db/db'

/** Loudness of a recording, 100 times a second, for drawing. Worked out once and kept. */
export const PEAK_RATE = 100
const cache = new Map<number, Float32Array>()
let queue: Promise<unknown> = Promise.resolve()

function work(id: number): Promise<void> {
  const job = queue.then(async () => {
    if (cache.has(id)) return
    const blob = await getBlob(id)
    // Decoding at a low rate uses far less memory, and is plenty for a picture.
    const c = new OfflineAudioContext(1, 1, 8000)
    const buf = blob ? await c.decodeAudioData(await blob.arrayBuffer()).catch(() => null) : null
    const d = buf?.getChannelData(0) ?? new Float32Array(0)
    const out = new Float32Array(Math.ceil(d.length / 80))
    for (let i = 0; i < d.length; i++) out[Math.floor(i / 80)] = Math.max(out[Math.floor(i / 80)], Math.abs(d[i]))
    cache.set(id, out)
  })
  queue = job.catch(() => {})
  return job
}
export function usePeaks(ids: number[]): Map<number, Float32Array> {
  const [, redraw] = useState(0)
  const key = ids.join()
  useEffect(() => {
    let on = true
    for (const id of key.split(',').filter(Boolean).map(Number)) if (!cache.has(id)) void work(id).then(() => on && redraw((n) => n + 1))
    return () => {
      on = false
    }
  }, [key])
  return cache
}

export interface WavePart {
  audioId: number
  /** Seconds along the picture. */
  from: number
  to: number
  /** Place in the recording at `from`. */
  offset: number
}
/** Draws waveforms on one canvas. It only redraws when what's in it changes. */
export function Waves({ parts, seconds, height, color, boost = 1 }: { parts: WavePart[]; seconds: number; height: number; color: string; boost?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const peaks = usePeaks([...new Set(parts.map((x) => x.audioId))])
  const ready = parts.filter((x) => peaks.has(x.audioId)).length
  const key = JSON.stringify(parts)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(Math.min(6000, Math.round(el.clientWidth))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    const el = ref.current
    const g = el?.getContext('2d')
    if (!el || !g || !width) return
    el.width = width
    el.height = height
    g.fillStyle = color
    for (const x of JSON.parse(key) as WavePart[]) {
      const p = peaks.get(x.audioId)
      if (!p) continue
      const scale = width / seconds
      for (let px = Math.max(0, Math.floor(x.from * scale)); px < Math.min(width, x.to * scale); px++) {
        const a = Math.floor((px / scale - x.from + x.offset) * PEAK_RATE)
        const b = Math.max(a + 1, Math.floor(((px + 1) / scale - x.from + x.offset) * PEAK_RATE))
        let v = 0
        for (let i = Math.max(0, a); i < Math.min(p.length, b); i++) v = Math.max(v, p[i])
        const h = Math.max(1, Math.min(1, v * boost) ** 0.7 * height * 0.94)
        g.fillRect(px, (height - h) / 2, 1, h)
      }
    }
  }, [key, ready, width, height, seconds, color, boost, peaks])
  return <canvas ref={ref} className="waves" style={{ height }} />
}
