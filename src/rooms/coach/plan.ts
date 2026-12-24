import type { RoomId } from '../../app/rooms'
import type { BranchId, DrillState, ProgressEvent } from '../../db/db'

export type Stage = 'warm-up' | 'comeback' | 'focus' | 'game' | 'create'

interface DrillRef {
  room: RoomId
  id: string
  name: string
}
interface SkillDrill extends DrillRef {
  branch: BranchId
  skill: string
  skillName: string
}

/** Drills whose results are measured, so the Coach can see which skill needs work. */
export const SKILL_DRILLS: SkillDrill[] = [
  { room: 'booth', id: 'vanish', name: 'Vanishing metronome', branch: 'pocket', skill: 'hold-tempo', skillName: 'Holding tempo alone' },
  { room: 'booth', id: 'ladder', name: 'Tempo ladder', branch: 'pocket', skill: 'on-grid', skillName: 'Landing where you aim' },
  { room: 'booth', id: 'flow-fill', name: 'Flow-fill', branch: 'flow', skill: 'flow-fill', skillName: 'Filling a rhythm' },
  { room: 'booth', id: 'transplant', name: 'Flow transplant', branch: 'flow', skill: 'transplant', skillName: 'Moving words to a new rhythm' },
  { room: 'booth', id: 'switch-up', name: 'Switch-up trainer', branch: 'flow', skill: 'switch-up', skillName: 'Switching flow' },
  { room: 'booth', id: 'transcribe', name: 'Flow transcription', branch: 'flow', skill: 'transcribe', skillName: 'Hearing rhythms' },
  { room: 'booth', id: 'clarity', name: 'Clarity test', branch: 'wordplay', skill: 'clarity', skillName: 'Clear words' },
  { room: 'booth', id: 'rhyme-sprint', name: 'Rhyme sprint', branch: 'wordplay', skill: 'rhyme-sprint', skillName: 'Finding rhymes fast' },
  { room: 'voice', id: 'hear-sing', name: 'Hear it, sing it', branch: 'pitch', skill: 'accuracy', skillName: 'Hitting the note' },
  { room: 'voice', id: 'steadiness', name: 'Steadiness meter', branch: 'pitch', skill: 'steadiness', skillName: 'Holding a note steady' },
  { room: 'voice', id: 'runs', name: 'Run builder', branch: 'pitch', skill: 'runs', skillName: 'Quick runs' },
  { room: 'voice', id: 'harmony', name: 'Harmony trainer', branch: 'pitch', skill: 'harmony', skillName: 'Harmony' },
  { room: 'voice', id: 'simon', name: 'Echo chain', branch: 'ear', skill: 'melody-memory', skillName: 'Melody memory' },
  { room: 'studio', id: 'chord-quality', name: 'Chord quality', branch: 'ear', skill: 'chord-quality', skillName: 'Hearing chord types' },
  { room: 'studio', id: 'freq', name: 'Frequency guess', branch: 'ear', skill: 'frequency', skillName: 'Hearing frequencies' },
  { room: 'studio', id: 'bpm-guess', name: 'BPM guess', branch: 'ear', skill: 'bpm-guess', skillName: 'Judging tempo' },
  { room: 'studio', id: 'spot', name: 'Spot the difference', branch: 'production', skill: 'spot-difference', skillName: 'Hearing changes' },
  { room: 'studio', id: 'beat-puzzle', name: 'Beat puzzles', branch: 'production', skill: 'beat-puzzles', skillName: 'Taking beats apart' },
]

const WARMUPS: (DrillRef & { how: string })[] = [
  { room: 'voice', id: 'drone', name: 'Drone room', how: 'Hum gently against one steady tone. No pushing.' },
  { room: 'voice', id: 'tuner', name: 'Live tuner', how: 'Slide slowly up and down in the middle of your range.' },
  { room: 'booth', id: 'vanish', name: 'Vanishing metronome', how: 'Clap along at an easy tempo to wake up your timing.' },
  { room: 'studio', id: 'bpm-guess', name: 'BPM guess', how: 'Three quick loops to open your ears.' },
  { room: 'studio', id: 'spot', name: 'Spot the difference', how: 'Three easy rounds, just listening.' },
]
const GAMES: DrillRef[] = [
  { room: 'voice', id: 'kite', name: 'Cloud kite' },
  { room: 'voice', id: 'simon', name: 'Echo chain' },
  { room: 'booth', id: 'rhyme-sprint', name: 'Rhyme sprint' },
  { room: 'booth', id: 'drops', name: 'Word drops' },
  { room: 'booth', id: 'transcribe', name: 'Flow transcription' },
  { room: 'studio', id: 'freq', name: 'Frequency guess' },
  { room: 'studio', id: 'beat-puzzle', name: 'Beat puzzles' },
]
const CREATE: (DrillRef & { how: string })[] = [
  { room: 'booth', id: 'verse', name: 'Record over a beat', how: 'Rap or say anything of yours over a beat, and save the take.' },
  { room: 'booth', id: 'constraints', name: 'Constraint cards', how: 'Draw one rule and write around it.' },
  { room: 'notebook', id: 'drafts', name: 'Drafts', how: 'Open a draft and add to it. One line counts.' },
  { room: 'notebook', id: 'scenes', name: 'One feeling, five scenes', how: 'Pick a feeling and write scenes that carry it.' },
  { room: 'notebook', id: 'object', name: 'The object rule', how: 'One feeling, one object.' },
  { room: 'studio', id: 'lab', name: 'Production lab', how: 'Open a beat and add one layer, or start a new one.' },
  { room: 'studio', id: 'prompts', name: 'Feeling prompts', how: 'Make a loop that sounds like the prompt.' },
  { room: 'voice', id: 'chords', name: 'Sing over your chords', how: 'Improvise your own melody. Record it if you like it.' },
]
export const PRACTICE_ROOMS: RoomId[] = ['booth', 'voice', 'studio', 'notebook']

export interface Step extends DrillRef {
  stage: Stage
  minutes: number
  why: string
}
export interface Session {
  day: string
  at: number
  minutes: number
  steps: Step[]
  /** Ticked by hand. Steps also tick themselves when a drill reports a result. */
  done: number[]
}

export interface SkillNeed extends SkillDrill {
  /** 0 = needs the most work. */
  strength: number
  tries: number
  hitRate: number | null
}

/** Rank measured skills, weakest first, from recent results and the level reached. */
export function rankSkills(events: ProgressEvent[], drills: DrillState[], now: number, rooms: RoomId[] = PRACTICE_ROOMS): SkillNeed[] {
  return SKILL_DRILLS.filter((d) => rooms.includes(d.room))
    .map((d) => {
      const mine = events.filter((e) => e.branch === d.branch && e.skill === d.skill).sort((a, b) => b.at - a.at)
      const recent = mine.slice(0, 10)
      const met = recent.filter((e) => e.met).length
      const level = drills.find((x) => x.id === d.id)?.level ?? 0
      if (!mine.length) return { ...d, tries: 0, hitRate: null, strength: 0.45 }
      // Blend with the 80% that difficulty aims for, so one bad round doesn't decide everything.
      const rate = (met + 0.8 * 3) / (recent.length + 3)
      const stale = Math.min(0.15, ((now - mine[0].at) / 86400_000) * 0.01)
      return { ...d, tries: mine.length, hitRate: met / recent.length, strength: rate * 0.6 + Math.min(1, level / 8) * 0.4 - stale }
    })
    .sort((a, b) => a.strength - b.strength)
}

/** The same day always gives the same session, so it doesn't change under you. */
export function seeded(text: string): () => number {
  let h = 2166136261
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}

export function buildSession(o: { day: string; now: number; minutes: 20 | 30; events: ProgressEvent[]; drills: DrillState[]; rooms: RoomId[]; dueCards: number; lastFocus?: string; salt?: number }): Session {
  const rnd = seeded(`${o.day}/${o.salt ?? 0}`)
  const rooms = o.rooms.length ? o.rooms : PRACTICE_ROOMS
  const from = <T extends DrillRef>(xs: T[], skip: string[] = []): T | undefined => {
    const ok = xs.filter((x) => rooms.includes(x.room) && !skip.includes(x.id))
    return ok[Math.floor(rnd() * ok.length)]
  }
  const ranked = rankSkills(o.events, o.drills, o.now, rooms)
  // Not the same focus two days running, unless there is nothing else.
  const need = ranked.find((s) => s.id !== o.lastFocus) ?? ranked[0]
  const long = o.minutes === 30
  const steps: Step[] = []
  const add = (stage: Stage, minutes: number, d: DrillRef | undefined, why: string) => d && steps.push({ stage, minutes, room: d.room, id: d.id, name: d.name, why })

  const warm = from(WARMUPS, need ? [need.id] : [])
  add('warm-up', long ? 4 : 3, warm, warm?.how ?? '')
  if (o.dueCards > 0) add('comeback', 3, { room: 'coach', id: 'comeback', name: 'Comeback cards' }, `${o.dueCards} ${o.dueCards === 1 ? 'thing is' : 'things are'} about to slip your mind. A quick look now keeps ${o.dueCards === 1 ? 'it' : 'them'}.`)
  if (need)
    add(
      'focus',
      (long ? 11 : 7) - (o.dueCards > 0 ? 3 : 0),
      need,
      need.hitRate === null ? `New ground: you haven't tried “${need.skillName.toLowerCase()}” yet.` : `“${need.skillName}” has the most room to grow: you hit ${Math.round(need.hitRate * Math.min(10, need.tries))} of your last ${Math.min(10, need.tries)} targets.`,
    )
  add('game', long ? 6 : 4, from(GAMES, [need?.id ?? '', warm?.id ?? '']), 'Something playful that still counts as practice.')
  const make = from(CREATE)
  add('create', 0, make, make?.how ?? '')
  // Whatever time is left belongs to your own work.
  const last = steps[steps.length - 1]
  if (last?.stage === 'create') last.minutes = o.minutes - steps.reduce((a, s) => a + s.minutes, 0)
  return { day: o.day, at: o.now, minutes: o.minutes, steps, done: [] }
}

/** Steps finished so far: ticked by hand, or a drill reported a result since the session was made. */
export function finishedSteps(s: Session, events: Pick<ProgressEvent, 'at' | 'drill'>[], drills: Pick<DrillState, 'id' | 'lastAt'>[]): boolean[] {
  return s.steps.map((st, i) => s.done.includes(i) || drills.some((d) => d.id === st.id && d.lastAt > s.at) || events.some((e) => e.drill === st.id && e.at > s.at))
}
