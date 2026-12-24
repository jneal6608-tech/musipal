import Dexie, { type EntityTable } from 'dexie'
import type { RoomTag } from '../app/rooms'
import type { Project } from '../rooms/studio/lab/project'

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

/** One range-finder result. Lowest/highest notes the user called comfortable. */
export interface RangeTest {
  id?: number
  at: number
  low: number
  high: number
}

/** Adaptive difficulty per drill (see shell/difficulty.ts). */
export interface DrillState {
  id: string
  level: number
  attempts: number
  successes: number
  best?: number
  lastAt: number
}

export interface VoiceCareDay {
  day: string
  ms: number
}

export interface Draft {
  id?: number
  title: string
  text: string
  createdAt: number
  updatedAt: number
  versions: { at: number; text: string }[]
  bannedWords: string[]
  /** The user's own rating (1-5). Only the user ever rates a draft. */
  rating?: number
  ratedAt?: number
  rerating?: number
  reratedAt?: number
}

/** Notebook drills: feeling scenes, object rule, zoom ladder, rewrite ladder. */
export interface NotebookEntry {
  id?: number
  at: number
  kind: 'scenes' | 'object' | 'zoom' | 'rewrite'
  feeling?: string
  prompt?: string
  texts: string[]
  favorite?: number
}

/** Wordplay work: forge bars, setup/payoff marks, tagged lines, friend tests. */
export interface WordplayEntry {
  id?: number
  at: number
  kind: 'forge' | 'setup' | 'tagged'
  text: string
  type?: string
  data?: Record<string, unknown>
  friends?: { at: number; heard: 'one' | 'both' | 'none'; note?: string }[]
  ownCall?: string
  ownCallAt?: number
  recheck?: string
  recheckAt?: number
}

/** Spaced comeback: items return right before they'd be forgotten. */
export interface SpacedItem {
  id: string
  group: string
  label: string
  box: number
  due: number
  lastAt: number
}

/** A beat the user loaded (e.g. a BandLab export) to rap or practise over. */
export interface UserBeat {
  id?: number
  at: number
  name: string
  audioId: number
  bpm: number
  /** Where bar 1, beat 1 falls in the file, in seconds. */
  downbeat: number
}

class MusicPalDB extends Dexie {
  blobs!: EntityTable<StoredBlob, 'id'>
  takes!: EntityTable<Take, 'id'>
  vault!: EntityTable<VaultItem, 'id'>
  progress!: EntityTable<ProgressEvent, 'id'>
  kv!: EntityTable<KV, 'key'>
  lessons!: EntityTable<LessonDone, 'id'>
  rangeTests!: EntityTable<RangeTest, 'id'>
  drills!: EntityTable<DrillState, 'id'>
  voiceCare!: EntityTable<VoiceCareDay, 'day'>
  drafts!: EntityTable<Draft, 'id'>
  notebook!: EntityTable<NotebookEntry, 'id'>
  wordplay!: EntityTable<WordplayEntry, 'id'>
  spaced!: EntityTable<SpacedItem, 'id'>
  beats!: EntityTable<UserBeat, 'id'>
  projects!: EntityTable<Project, 'id'>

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
    this.version(2).stores({
      rangeTests: '++id, at',
      drills: 'id',
      voiceCare: 'day',
      drafts: '++id, updatedAt',
      notebook: '++id, at, kind, feeling',
      wordplay: '++id, at, kind, type',
      spaced: 'id, group, due',
      beats: '++id, at',
    })
    // Production lab projects.
    this.version(3).stores({ projects: '++id, updatedAt' })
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
