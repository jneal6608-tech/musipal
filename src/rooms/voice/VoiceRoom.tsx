import { Link } from 'react-router'
import { noteName } from '../../audio/notes'
import { playChord, playTone, startDrone } from '../../audio/synth'
import { Term } from '../../shell/lessons/Term'
import { useSettings } from '../../shell/settings/settings'
import type { DrillLesson } from '../../ui/DrillPage'
import { RoomShell, type DrillInfo } from '../../ui/RoomShell'
import { DroneRoom, Harmony } from './drills/Harmony'
import { HearSing } from './drills/HearSing'
import { KiteGame } from './drills/KiteGame'
import { PitchLane } from './drills/PitchLane'
import { RangeFinder } from './drills/RangeFinder'
import { Runs } from './drills/Runs'
import { Simon } from './drills/Simon'
import { SingChords } from './drills/SingChords'
import { Steadiness } from './drills/Steadiness'
import { Tuner } from './drills/Tuner'
import { useRange, useVoiceCareMinutes } from './singer'

const DRILLS: DrillInfo[] = [
  { id: 'tuner', name: 'Live tuner', emoji: '🎯', blurb: 'See any note you sing.', group: 'Get started', Component: Tuner },
  { id: 'range', name: 'Range finder', emoji: '📏', blurb: 'Map your comfortable notes. Do this first.', group: 'Get started', Component: RangeFinder },
  { id: 'lane', name: 'Pitch lane', emoji: '🛣️', blurb: 'Keep your voice in the lane.', group: 'Pitch', Component: PitchLane },
  { id: 'hear-sing', name: 'Hear it, sing it', emoji: '🔊', blurb: 'Copy notes by ear, then hear the mirror.', group: 'Pitch', Component: HearSing },
  { id: 'steadiness', name: 'Steadiness meter', emoji: '📐', blurb: 'Hold a note without drifting.', group: 'Pitch', Component: Steadiness },
  { id: 'kite', name: 'Cloud kite', emoji: '🪁', blurb: 'A game you steer with your voice.', group: 'Pitch', Component: KiteGame },
  { id: 'runs', name: 'Run builder', emoji: '🎢', blurb: 'Quick notes, slow to fast.', group: 'Pitch', Component: Runs },
  { id: 'simon', name: 'Echo chain', emoji: '🔁', blurb: 'Melody memory: 2 notes, then 3, then 4…', group: 'Ear and harmony', Component: Simon },
  { id: 'drone', name: 'Drone room', emoji: '🧘', blurb: 'Tune against one steady tone.', group: 'Ear and harmony', Component: DroneRoom },
  { id: 'harmony', name: 'Harmony trainer', emoji: '👯', blurb: 'Hold your note against another.', group: 'Ear and harmony', Component: Harmony },
  { id: 'chords', name: 'Sing over your chords', emoji: '🎹', blurb: 'See which notes fit the chords in your beat.', group: 'Ear and harmony', Component: SingChords },
]

const LESSONS: DrillLesson[] = [
  {
    id: 'voice.pitch',
    title: 'Pitch, notes and cents',
    steps: [
      {
        heading: 'High and low',
        body: (
          <p>
            <Term id="pitch">Pitch</Term> is how high or low a sound is. Notes are named A to G, then the names repeat higher
            up. The distance from one A to the next A is an <Term id="octave">octave</Term>: the same note, just higher.
          </p>
        ),
        examples: [
          { label: 'Low note', play: (c) => playTone(c, 48, c.currentTime + 0.05, 1) },
          { label: 'High note', play: (c) => playTone(c, 72, c.currentTime + 0.05, 1) },
          { label: 'An octave', play: (c) => [57, 69].forEach((m, i) => playTone(c, m, c.currentTime + 0.05 + i * 0.7, 0.6)) },
        ],
      },
      {
        heading: 'Cents: the fine ruler',
        body: (
          <p>
            <Term id="cents">Cents</Term> measure tiny misses. <Term id="sharp-flat">Sharp</Term> is slightly too high, flat is
            slightly too low. Hear a note, then the same note 40 cents sharp.
          </p>
        ),
        examples: [{ label: 'In tune, then sharp', play: (c) => [57, 57.4].forEach((m, i) => playTone(c, m, c.currentTime + 0.05 + i, 0.9)) }],
      },
    ],
  },
  {
    id: 'voice.intervals',
    title: 'Intervals: the space between notes',
    steps: [
      {
        heading: 'Stairs, not numbers',
        body: (
          <p>
            An <Term id="interval">interval</Term> is the distance between two notes, counted in{' '}
            <Term id="semitone">semitones</Term> (one piano key each). Think of a staircase: a third is a small hop, a fifth is a
            big step, an octave is a whole floor.
          </p>
        ),
        examples: [
          { label: 'Third', play: (c) => [55, 59].forEach((m, i) => playTone(c, m, c.currentTime + 0.05 + i * 0.6, 0.55)) },
          { label: 'Fifth', play: (c) => [55, 62].forEach((m, i) => playTone(c, m, c.currentTime + 0.05 + i * 0.6, 0.55)) },
          { label: 'Octave', play: (c) => [55, 67].forEach((m, i) => playTone(c, m, c.currentTime + 0.05 + i * 0.6, 0.55)) },
        ],
      },
    ],
  },
  {
    id: 'voice.breath',
    title: 'Breath support',
    steps: [
      { heading: 'Fill from the bottom', body: <p>Put a hand on your belly and breathe so the hand moves out while your shoulders stay still. A jug fills from the bottom up, and so should you.</p> },
      { heading: 'Spend it slowly', body: <p>Hiss "sss" quietly for 15 seconds, as evenly as air leaving a slow puncture. Even air makes even notes.</p> },
    ],
  },
  {
    id: 'voice.warmup',
    title: 'A two-minute warm-up',
    steps: [
      {
        heading: 'Hum and slide',
        body: <p>Hum gently, sliding up and down like a slow siren. Keep it quiet. You're loosening up, not performing, the way a runner jogs before sprinting.</p>,
        examples: [{ label: 'Hum along to this', play: (c) => startDrone(c, 52, 0.12).stop(c.currentTime + 5) }],
      },
      { heading: 'Lip trills', body: <p>Blow air through loose lips so they flutter, like a horse, while sliding up and down. It takes pressure off your throat.</p> },
    ],
  },
  {
    id: 'voice.chesthead',
    title: 'Chest voice and head voice',
    steps: [
      {
        heading: 'Two gears',
        body: (
          <p>
            Put a hand on your chest and speak low: you feel buzzing. That is <Term id="chest-voice">chest voice</Term>. Now make a
            light, high "woo" like an owl. The buzz moves up. That is <Term id="head-voice">head voice</Term>. They're like gears on
            a bike: neither is better, and changing smoothly takes practice.
          </p>
        ),
      },
    ],
  },
  {
    id: 'voice.blind',
    title: 'Why blind mode exists',
    steps: [
      {
        heading: 'Eyes help, then get in the way',
        body: (
          <p>
            Watching the line helps at first. But there is no line on stage. Hiding it, once you're ready, moves the skill from
            your eyes to your ears.
          </p>
        ),
        examples: [{ label: 'A chord to rest your ears', play: (c) => playChord(c, [48, 52, 55, 60], c.currentTime + 0.05, 2) }],
      },
    ],
  },
]

export default function VoiceRoom({ drillId }: { drillId?: string }) {
  return (
    <>
      <CareBanner />
      <RoomShell room="voice" drills={DRILLS} lessons={LESSONS} drillId={drillId} top={<RangeCard />} />
    </>
  )
}

function CareBanner() {
  const mins = useVoiceCareMinutes()
  const limit = useSettings().voiceCareMinutes
  if (mins < limit * 0.8) return null
  return (
    <div className="banner warn">
      {mins >= limit ? (
        <>
          <strong>Time to rest your voice.</strong> You've done {Math.round(mins)} minutes of loud or high singing today, and your limit is {limit}. Sip water
          and try the Ear gym or Notebook instead.
        </>
      ) : (
        <>
          You're near today's voice limit: {Math.round(mins)} of {limit} minutes of loud or high singing.
        </>
      )}
    </div>
  )
}

function RangeCard() {
  const r = useRange()
  const mins = useVoiceCareMinutes()
  const limit = useSettings().voiceCareMinutes
  return (
    <div className="card row">
      <span>
        📏 Range:{' '}
        <strong>{r.tested ? `${noteName(r.low)} to ${noteName(r.high)}` : 'not tested'}</strong>
        {!r.tested && (
          <>
            {' '}
            <Link to="/room/voice/range">Find it first</Link>
          </>
        )}
      </span>
      <span>
        💧 <Term id="voice-care">Voice care</Term>: <strong>{mins < 1 ? 'under 1' : Math.round(mins)}</strong> of {limit} loud/high minutes today
      </span>
    </div>
  )
}
