import Dexie, { type EntityTable } from 'dexie'
import type { RoomTag } from '../app/rooms'

/**
 * Everything MusicPal saves lives in this database, inside Chrome on this
 * device (IndexedDB). Nothing is uploaded anywhere.
 *
 * Audio is kept in its own `blobs` table so that lists of takes or vault
 * items stay light: the audio only loads when you press play.
 */

export interface StoredBlob {
  id?: number
  blob: Blob
}

export interface Take {
  id?: number
  createdAt: number
  room: RoomTag
  drill: string
  bpm?: number
  durationMs: number
  mimeType: string
  sizeBytes: number
  audioId: number
  /** The latency offset that was in force when this take was recorded. */
  latencyMs: number | null
  settings?: Record<string, unknown>
  /** Objective measurements only (cents, ms, counts). Never a grade. */
  results?: Record<string, number | string | boolean>
}

export type VaultKind = 'line' | 'melody' | 'flow' | 'loop'

export interface FlowPattern {
  bpm: number
  /** One array per bar, 16 slots each (16th notes). true = a syllable lands here. */
  bars: boolean[][]
}

export interface VaultItem {
  id?: number
  createdAt: number
  kind: VaultKind
  title: string
  text?: string
  audioId?: number
  mimeType?: string
  fileName?: string
  flow?: FlowPattern
  feelings: string[]
  source?: string
}

export type BranchId = 'pocket' | 'flow' | 'wordplay' | 'pitch' | 'ear' | 'production' | 'writing'

export interface ProgressEvent {
  id?: number
  at: number
  branch: BranchId
  skill: string
  drill: string
  /** An objective measurement, e.g. 18 (ms), 12 (cents), 5 (notes in a row). */
  value: number
  unit: string
  /** Whether the drill's objective target was met. */
  met: boolean
}

export interface KV {
  key: string
  value: unknown
}

export interface LessonDone {
  id: string
  doneAt: number
}

class MusicPalDB extends Dexie {
  blobs!: EntityTable<StoredBlob, 'id'>
  takes!: EntityTable<Take, 'id'>
  vault!: EntityTable<VaultItem, 'id'>
  progress!: EntityTable<ProgressEvent, 'id'>
  kv!: EntityTable<KV, 'key'>
  lessons!: EntityTable<LessonDone, 'id'>

  constructor() {
    super('musicpal')
    this.version(1).stores({
      blobs: '++id',
      takes: '++id, createdAt, room, drill',
      vault: '++id, createdAt, kind, *feelings',
      progress: '++id, at, branch, skill',
      kv: 'key',
      lessons: 'id',
    })
  }
}

export const db = new MusicPalDB()

export async function getBlob(id: number): Promise<Blob | undefined> {
  return (await db.blobs.get(id))?.blob
}

/** Ask Chrome to keep MusicPal's data even when disk space runs low. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}
