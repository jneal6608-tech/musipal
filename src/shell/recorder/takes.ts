import type { RoomTag } from '../../app/rooms'
import { db, getBlob, requestPersistentStorage, type Take } from '../../db/db'
import { getLatencyOffsetMs } from '../latency/latencyStore'
import type { Recording } from './useRecorder'

export interface NewTake {
  room: RoomTag
  drill: string
  bpm?: number
  settings?: Record<string, unknown>
  results?: Take['results']
}

/** Save a recording as a dated, tagged take. Any drill can call this. */
export async function saveTake(rec: Recording, meta: NewTake): Promise<number> {
  const latencyMs = (await db.kv.get('latency')) ? await getLatencyOffsetMs() : null
  const id = await db.transaction('rw', db.blobs, db.takes, async () => {
    const audioId = (await db.blobs.add({ blob: rec.blob })) as number
    return (await db.takes.add({
      createdAt: Date.now(),
      room: meta.room,
      drill: meta.drill.trim() || 'free practice',
      bpm: meta.bpm,
      durationMs: rec.durationMs,
      mimeType: rec.mimeType,
      sizeBytes: rec.blob.size,
      audioId,
      latencyMs,
      settings: meta.settings,
      results: meta.results,
    })) as number
  })
  // Ask Chrome not to clear MusicPal's data if the disk gets full.
  requestPersistentStorage().catch(() => {})
  return id
}

export async function deleteTake(take: Take): Promise<void> {
  await db.transaction('rw', db.blobs, db.takes, async () => {
    await db.blobs.delete(take.audioId)
    await db.takes.delete(take.id!)
  })
}

export function extFor(mime: string): string {
  if (mime.includes('webm')) return 'webm'
  if (mime.includes('ogg')) return 'ogg'
  if (mime.includes('mp4')) return 'm4a'
  if (mime.includes('mpeg')) return 'mp3'
  if (mime.includes('wav')) return 'wav'
  return 'audio'
}

export function takeFileName(t: Take): string {
  const d = new Date(t.createdAt)
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`
  const drill = t.drill.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()
  return `musicpal_${stamp}_${t.room}_${drill}.${extFor(t.mimeType)}`
}

/** Download a take's audio file to the Chromebook's Downloads folder. */
export async function exportTake(t: Take): Promise<void> {
  const blob = await getBlob(t.audioId)
  if (!blob) return
  downloadBlob(blob, takeFileName(t))
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${(n / 1024 ** 3).toFixed(1)} GB`
}
