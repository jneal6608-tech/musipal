import type { StoredBlob } from '../db/db'
import { crc32, unzip, zip } from './zip'

/**
 * A .musicpal file: one ZIP holding `musicpal.json` (everything that isn't sound)
 * and an `audio` folder. Used for single projects and for full backups.
 */
type Kind = 'project' | 'backup'
/** Raise this only if an older MusicPal could no longer read the file properly. */
const FORMAT = 1

interface Manifest<T> {
  app: 'musicpal'
  format: number
  kind: Kind
  savedAt: number
  audio: { id: number; type: string; file: string }[]
  data: T
}
export type Progress = (share: number) => void

const ext = (type: string) => /(webm|ogg|wav|mpeg|mp4|flac|aac)/.exec(type)?.[1].replace('mpeg', 'mp3').replace('mp4', 'm4a') ?? 'audio'
const counter = (total: number, onProgress?: Progress) => {
  let done = 0
  return (n: number) => onProgress?.(Math.min(1, (done += n) / Math.max(1, total)))
}

/** `lost` counts sounds that could not be read, so the rest can still be saved and the user can be told. */
export async function pack<T>(kind: Kind, data: T, blobs: StoredBlob[], onProgress?: Progress): Promise<{ file: Blob; lost: number }> {
  const readable: StoredBlob[] = []
  for (const b of blobs) {
    // A sound that Chrome has lost from disk fails as soon as any of it is read.
    const ok = await b.blob.slice(0, 1).arrayBuffer().then(() => true, () => false)
    if (ok) readable.push(b)
  }
  const audio = readable.map((b) => ({ id: b.id!, type: b.blob.type, file: `audio/${b.id}.${ext(b.blob.type)}` }))
  const manifest: Manifest<T> = { app: 'musicpal', format: FORMAT, kind, savedAt: Date.now(), audio, data }
  const json = new Blob([JSON.stringify(manifest)])
  const total = readable.reduce((a, b) => a + b.blob.size, json.size)
  const file = await zip([{ name: 'musicpal.json', data: json }, ...readable.map((b, i) => ({ name: audio[i].file, data: b.blob }))], counter(total, onProgress))
  return { file, lost: blobs.length - readable.length }
}

export interface Unpacked<T> {
  savedAt: number
  data: T
  audio: { id: number; blob: Blob }[]
  /** Reads every byte and throws if anything was damaged. Do this before saving any of it. */
  verify: (onProgress?: Progress) => Promise<void>
}

export async function unpack<T>(file: Blob, kind: Kind): Promise<Unpacked<T>> {
  const inside = await unzip(file).catch((e: Error) => {
    throw file.size < 22 || e.message.includes('damaged') ? new Error("That isn't a MusicPal file, or it's damaged or incomplete.") : e
  })
  const main = inside.get('musicpal.json')
  if (!main || (await crc32(main.data)) !== main.crc) throw new Error("That isn't a MusicPal file, or it's damaged or incomplete.")
  const m = JSON.parse(await main.data.text()) as Manifest<T>
  if (m.app !== 'musicpal' || !Array.isArray(m.audio)) throw new Error("That isn't a MusicPal file.")
  if (m.format > FORMAT) throw new Error('That file was made by a newer MusicPal. Update this one first, then try again.')
  if (m.kind !== kind)
    throw new Error(m.kind === 'backup' ? 'That is a full backup, not one project. Restore it in Settings.' : 'That is one project, not a full backup. Open it in the Production lab.')
  const entries = m.audio.map((a) => {
    const e = inside.get(a.file)
    if (!e) throw new Error('This file is incomplete: a sound is missing from it.')
    return { ...a, entry: e }
  })
  return {
    savedAt: m.savedAt,
    data: m.data,
    audio: entries.map((a) => ({ id: a.id, blob: a.entry.data.slice(0, a.entry.data.size, a.type) })),
    verify: async (onProgress) => {
      const tick = counter(entries.reduce((n, a) => n + a.entry.data.size, 0), onProgress)
      for (const a of entries) if ((await crc32(a.entry.data, tick)) !== a.entry.crc) throw new Error('A sound in this file is damaged. Nothing was changed. Try another copy of the file.')
    },
  }
}

/** A name that is safe to use for a file on any computer. */
export const safeName = (name: string, fallback: string): string => name.replace(/[^\p{L}\p{N}() _-]+/gu, '').trim() || fallback
