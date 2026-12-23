export type RoomId = 'booth' | 'voice' | 'studio' | 'notebook' | 'coach'

export interface RoomInfo {
  id: RoomId
  name: string
  emoji: string
  trains: string
  milestone: string
  /** True once the room has been built. */
  open: boolean
  coming: string[]
}

export const ROOMS: RoomInfo[] = [
  {
    id: 'booth',
    name: 'Booth',
    emoji: '🎤',
    trains: 'Rapping: pocket, flow, rhythm, breath, clarity, rhyme, wordplay',
    milestone: 'M3 (rhythm) and M4 (words)',
    open: false,
    coming: [
      'Beat player and recording over your BandLab beats',
      'Flow map: every syllable shown on a 16-slot grid',
      'Vanishing metronome, ghost takes, tempo ladder',
      'Flow-fill, flow transplant and switch-up drills',
      'Rhyme scheme lens, rhyme sprints, wordplay lessons',
    ],
  },
  {
    id: 'voice',
    name: 'Voice',
    emoji: '🎶',
    trains: 'Singing: pitch, ear, range, steadiness, runs, harmony',
    milestone: 'M2',
    open: true,
    coming: [
      'Live pitch detection (note name + how many cents off)',
      'Range finder and range map',
      'Pitch lane with blind mode',
      'Hear it, sing it · Melody Simon · Drone room',
      'Harmony trainer and voice care timer',
    ],
  },
  {
    id: 'studio',
    name: 'Studio',
    emoji: '🎛️',
    trains: 'Producing (teaching only): ear training, beat puzzles, chords, mixing concepts',
    milestone: 'M6',
    open: false,
    coming: [
      'Ear gym: frequency, chord quality, BPM, spot the difference',
      'Beat puzzles to rebuild in BandLab',
      'Chord feelings lab',
      'Mix doctor for your exported beats',
    ],
  },
  {
    id: 'notebook',
    name: 'Notebook',
    emoji: '📓',
    trains: 'Songwriting: feeling-to-scene drills, crutch words, editing instincts',
    milestone: 'M5',
    open: false,
    coming: [
      'Draft editor, saved on this device',
      'Crutch-word tracker',
      'One feeling, five scenes · Feeling Library',
      'Object rule, zoom ladder, rewrite ladder',
    ],
  },
  {
    id: 'coach',
    name: 'Coach',
    emoji: '🧠',
    trains: 'Daily sessions, auto difficulty, spaced comeback, explanations',
    milestone: 'M7',
    open: false,
    coming: [
      'Daily 20–30 minute session builder',
      'Drills that adjust to keep you at about 80% success',
      'Skills that come back right before you would forget them',
      'Ask the Coach (explanations only — never writes for you)',
    ],
  },
]

export function getRoom(id: string | undefined): RoomInfo | undefined {
  return ROOMS.find((r) => r.id === id)
}

/** Rooms plus "general" for takes recorded outside a room. */
export type RoomTag = RoomId | 'general'

export function roomLabel(tag: RoomTag): string {
  if (tag === 'general') return '🎙️ General'
  const r = getRoom(tag)
  return r ? `${r.emoji} ${r.name}` : tag
}
