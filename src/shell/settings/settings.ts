import { useLiveQuery } from 'dexie-react-hooks'
import type { RoomId } from '../../app/rooms'
import { db } from '../../db/db'

export interface LensInfo {
  id: string
  room: RoomId
  name: string
  termId?: string
  description: string
  milestone: string
  defaultOn: boolean
}

/** Every analysis lens. All OFF by default except Notebook crutch words (CLAUDE.md Rule 5). */
export const LENSES: LensInfo[] = [
  {
    id: 'booth.pocket',
    room: 'booth',
    name: 'Pocket',
    termId: 'pocket',
    description: 'How far ahead of or behind the beat each syllable lands, in ms.',
    milestone: 'M3',
    defaultOn: false,
  },
  {
    id: 'booth.rhythm',
    room: 'booth',
    name: 'Rhythm',
    termId: 'flow',
    description: 'Syllables per bar, how busy each part of the verse is, and where the rests are.',
    milestone: 'M3',
    defaultOn: false,
  },
  {
    id: 'booth.delivery',
    room: 'booth',
    name: 'Delivery',
    description: 'How your loudness and pitch rise and fall across the verse.',
    milestone: 'M3',
    defaultOn: false,
  },
  {
    id: 'booth.breath',
    room: 'booth',
    name: 'Breath',
    description: 'Where the gaps fall, and lines that run with no room to breathe.',
    milestone: 'M3',
    defaultOn: false,
  },
  {
    id: 'booth.rhymeScheme',
    room: 'booth',
    name: 'Rhyme scheme',
    termId: 'rhyme-scheme',
    description: 'Colour-codes words by vowel sound to show end, internal and multi-syllable rhymes.',
    milestone: 'M4',
    defaultOn: false,
  },
  {
    id: 'notebook.crutchWords',
    room: 'notebook',
    name: 'Crutch words',
    termId: 'crutch-word',
    description: 'The words and images you reuse most across all your drafts, over time.',
    milestone: 'M5',
    defaultOn: true,
  },
  {
    id: 'notebook.makeThemFeelIt',
    room: 'notebook',
    name: '"Make them feel it"',
    description: 'Highlights lines that name a feeling directly vs lines built from images and actions.',
    milestone: 'M5',
    defaultOn: false,
  },
  {
    id: 'notebook.senses',
    room: 'notebook',
    name: 'Senses tracker',
    description: 'Shows which of the five senses a draft uses.',
    milestone: 'M5',
    defaultOn: false,
  },
]

export type Listening = 'wired' | 'bluetooth' | 'speakers'

export interface Settings {
  lenses: Record<string, boolean>
  defaultBpm: number
  /** Daily limit for loud/high singing, in minutes (voice care timer). */
  voiceCareMinutes: number
  listening: Listening
}

export const DEFAULT_SETTINGS: Settings = {
  lenses: Object.fromEntries(LENSES.map((l) => [l.id, l.defaultOn])),
  defaultBpm: 90,
  voiceCareMinutes: 30,
  listening: 'wired',
}

function merge(stored: Partial<Settings> | undefined): Settings {
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    lenses: { ...DEFAULT_SETTINGS.lenses, ...stored?.lenses },
  }
}

export async function getSettings(): Promise<Settings> {
  const row = await db.kv.get('settings')
  return merge(row?.value as Partial<Settings> | undefined)
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const current = await getSettings()
  await db.kv.put({ key: 'settings', value: { ...current, ...patch } })
}

export async function setLens(id: string, on: boolean): Promise<void> {
  const current = await getSettings()
  await updateSettings({ lenses: { ...current.lenses, [id]: on } })
}

export async function resetSettings(): Promise<void> {
  await db.kv.delete('settings')
}

/** Live settings for React components (updates instantly when changed anywhere). */
export function useSettings(): Settings {
  return useLiveQuery(getSettings, [], DEFAULT_SETTINGS)
}

export function useLens(id: string): boolean {
  return useSettings().lenses[id] ?? false
}
