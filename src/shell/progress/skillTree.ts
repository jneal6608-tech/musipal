import type { RoomId } from '../../app/rooms'
import type { BranchId } from '../../db/db'

export interface Skill {
  id: string
  name: string
  /** What objective result moves this skill forward. */
  measuredBy: string
}

export interface Branch {
  id: BranchId
  name: string
  emoji: string
  rooms: RoomId[]
  milestone: string
  skills: Skill[]
}

/**
 * The skill tree. Branches only fill from practice and objective drill
 * results — never from judgements of style or taste (CLAUDE.md Rule 2).
 */
export const SKILL_TREE: Branch[] = [
  {
    id: 'pocket',
    name: 'Pocket',
    emoji: '🎯',
    rooms: ['booth'],
    milestone: 'M3',
    skills: [
      { id: 'on-grid', name: 'Landing where you aim', measuredBy: 'Syllable timing vs the beat, in ms' },
      { id: 'hold-tempo', name: 'Holding tempo alone', measuredBy: 'Drift when the vanishing metronome returns' },
      { id: 'tempo-ladder', name: 'Tempo ladder', measuredBy: 'Highest BPM with timing inside your target window' },
    ],
  },
  {
    id: 'flow',
    name: 'Flow',
    emoji: '🌊',
    rooms: ['booth'],
    milestone: 'M3',
    skills: [
      { id: 'flow-fill', name: 'Flow fill', measuredBy: 'How closely your syllables match the played pattern' },
      { id: 'transplant', name: 'Flow transplant', measuredBy: 'Pattern match on new rhythm grids' },
      { id: 'switch-up', name: 'Switch-ups', measuredBy: 'Pattern match through forced changes' },
      { id: 'transcribe', name: 'Flow transcription', measuredBy: 'Rhythms tapped in by ear' },
    ],
  },
  {
    id: 'wordplay',
    name: 'Rhyme & Wordplay',
    emoji: '🧩',
    rooms: ['booth'],
    milestone: 'M4',
    skills: [
      { id: 'rhyme-sprint', name: 'Rhyme sprint', measuredBy: 'Rhymes said in 30 seconds' },
      { id: 'clarity', name: 'Clarity', measuredBy: 'Words the transcriber could make out' },
      { id: 'double-meaning', name: 'Double-meaning structure', measuredBy: 'Both meanings supported + pivot marked (structure only)' },
    ],
  },
  {
    id: 'pitch',
    name: 'Pitch',
    emoji: '🎚️',
    rooms: ['voice'],
    milestone: 'M2',
    skills: [
      { id: 'accuracy', name: 'Hitting the note', measuredBy: 'Cents off target' },
      { id: 'steadiness', name: 'Steadiness', measuredBy: 'Drift and wobble while holding a note' },
      { id: 'range', name: 'Range', measuredBy: 'Lowest to highest comfortable note' },
      { id: 'runs', name: 'Runs', measuredBy: 'Speed with accuracy held' },
      { id: 'harmony', name: 'Harmony', measuredBy: 'Holding an interval against a held note' },
    ],
  },
  {
    id: 'ear',
    name: 'Ear',
    emoji: '👂',
    rooms: ['voice', 'studio'],
    milestone: 'M2 / M6',
    skills: [
      { id: 'melody-memory', name: 'Melody memory', measuredBy: 'Longest Melody Simon sequence' },
      { id: 'intervals', name: 'Intervals', measuredBy: 'Correct answers' },
      { id: 'chord-quality', name: 'Chord quality', measuredBy: 'Correct answers (major/minor, later more)' },
      { id: 'frequency', name: 'Frequency guess', measuredBy: 'Correct answers' },
      { id: 'bpm-guess', name: 'BPM guess', measuredBy: 'How close the guess was' },
    ],
  },
  {
    id: 'production',
    name: 'Production',
    emoji: '🎛️',
    rooms: ['studio'],
    milestone: 'M6',
    skills: [
      { id: 'beat-puzzles', name: 'Beat puzzles', measuredBy: 'Puzzle settings rebuilt correctly' },
      { id: 'spot-difference', name: 'Spot the difference', measuredBy: 'Correct answers' },
      { id: 'finishing', name: 'Finishing', measuredBy: 'Loops finished inside the 15-minute timer' },
    ],
  },
  {
    id: 'writing',
    name: 'Writing',
    emoji: '📓',
    rooms: ['notebook'],
    milestone: 'M5',
    skills: [
      { id: 'reps', name: 'Writing reps', measuredBy: 'Drills completed (practice, not quality)' },
      { id: 'feeling-library', name: 'Feeling Library', measuredBy: 'Feelings mapped to scenes' },
      { id: 're-read', name: 'Re-read check-ins', measuredBy: 'Week-later re-reads done' },
    ],
  },
]
