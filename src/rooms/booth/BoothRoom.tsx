import { Link } from 'react-router'
import { playDrum } from '../../audio/drums'
import { useCalibration } from '../../shell/latency/latencyStore'
import { Term } from '../../shell/lessons/Term'
import type { DrillLesson } from '../../ui/DrillPage'
import { RoomShell, type DrillInfo } from '../../ui/RoomShell'
import { FlowFill, FlowTransplant, SwitchUp } from './drills/Patterns'
import { TempoLadder, VanishingMetronome } from './drills/Pocket'
import { Transcribe } from './drills/Transcribe'
import { TwoVoice } from './drills/TwoVoice'
import { GhostTakes, Verse } from './drills/Verse'
import { Clarity, RhymeScheme } from './words/Clarity'
import { ConstraintCards, RhymeSprint, SoundAlikes, WordDrops } from './words/Sprint'
import { Forge, SetupPayoff, WORDPLAY_LESSONS, WordplayMap } from './words/Wordplay'

const DRILLS: DrillInfo[] = [
  { id: 'verse', name: 'Record over a beat', emoji: '🎙️', blurb: 'Your verse on the flow map, with optional lenses.', group: 'Record', Component: Verse },
  { id: 'ghost', name: 'Ghost takes', emoji: '👻', blurb: 'Race your own best take.', group: 'Record', Component: GhostTakes },
  { id: 'two-voice', name: 'Two-voice meter', emoji: '🎭', blurb: 'Same bar, two voices, measured side by side.', group: 'Record', Component: TwoVoice },
  { id: 'vanish', name: 'Vanishing metronome', emoji: '🫥', blurb: 'Hold the tempo when the click disappears.', group: 'Pocket', Component: VanishingMetronome },
  { id: 'ladder', name: 'Tempo ladder', emoji: '🪜', blurb: 'Same verse, a bit faster each clean round.', group: 'Pocket', Component: TempoLadder },
  { id: 'flow-fill', name: 'Flow-fill', emoji: '🧱', blurb: 'Fill a rhythm with your own words.', group: 'Flow', Component: FlowFill },
  { id: 'transplant', name: 'Flow transplant', emoji: '🌱', blurb: 'Your bars, a different rhythm.', group: 'Flow', Component: FlowTransplant },
  { id: 'switch-up', name: 'Switch-up trainer', emoji: '🔀', blurb: 'A new pattern every 4 bars.', group: 'Flow', Component: SwitchUp },
  { id: 'transcribe', name: 'Flow transcription', emoji: '📝', blurb: 'Tap a rhythm by ear.', group: 'Flow', Component: Transcribe },
  { id: 'clarity', name: 'Clarity test', emoji: '🔎', blurb: 'Which words come through?', group: 'Words and rhyme', Component: Clarity },
  { id: 'scheme', name: 'Rhyme scheme', emoji: '🌈', blurb: 'Your bars, coloured by sound.', group: 'Words and rhyme', Component: RhymeScheme },
  { id: 'rhyme-sprint', name: 'Rhyme sprint', emoji: '🏁', blurb: 'One word, 30 seconds.', group: 'Words and rhyme', Component: RhymeSprint },
  { id: 'drops', name: 'Word drops', emoji: '🪂', blurb: 'Freestyle with surprise words.', group: 'Words and rhyme', Component: WordDrops },
  { id: 'constraints', name: 'Constraint cards', emoji: '🃏', blurb: 'Draw a rule, write around it.', group: 'Words and rhyme', Component: ConstraintCards },
  { id: 'forge', name: 'Double-meaning forge', emoji: '⚒️', blurb: 'Give both meanings support.', group: 'Wordplay', Component: Forge },
  { id: 'setup-payoff', name: 'Setup and payoff', emoji: '🎯', blurb: 'Mark what plants and what lands.', group: 'Wordplay', Component: SetupPayoff },
  { id: 'alikes', name: 'Sound-alike finder', emoji: '👯‍♂️', blurb: 'Words that sound the same.', group: 'Wordplay', Component: SoundAlikes },
  { id: 'play-map', name: 'Wordplay map', emoji: '🗺️', blurb: 'What you use most, and never.', group: 'Wordplay', Component: WordplayMap },
]

const beat = (c: AudioContext, spb: number, extra?: (t: number) => void) => {
  const t = c.currentTime + 0.1
  for (let i = 0; i < 8; i++) playDrum(c, i % 2 ? 'snare' : 'kick', t + i * spb, i === 0 || i === 4 ? 1 : 0.7)
  extra?.(t)
}

const LESSONS: DrillLesson[] = [
  {
    id: 'booth.beatsbars',
    title: 'Beats and bars',
    steps: [
      {
        heading: 'Nod your head',
        body: (
          <p>
            Each nod is a <Term id="beat">beat</Term>. Four nods make a <Term id="bar">bar</Term>. Count "1, 2, 3, 4" along with the drums. It's like steps and
            metres: small units that add up to a distance.
          </p>
        ),
        examples: [{ label: 'Two bars of drums', play: (c) => beat(c, 0.65) }],
      },
      {
        heading: 'BPM is the speed',
        body: (
          <p>
            <Term id="bpm">BPM</Term> is how many beats fit in a minute. A resting heart is around 70.
          </p>
        ),
        examples: [
          { label: '70 BPM', play: (c) => beat(c, 60 / 70) },
          { label: '120 BPM', play: (c) => beat(c, 60 / 120) },
        ],
      },
    ],
  },
  {
    id: 'booth.pocket',
    title: 'What “the pocket” means',
    steps: [
      {
        heading: 'The spot where it feels good',
        body: (
          <p>
            The <Term id="pocket">pocket</Term> is a steady spot in relation to the beat. Someone jumping rope doesn't have to jump at one exact instant, but they
            do have to jump at the same point of every swing.
          </p>
        ),
        examples: [
          { label: 'Taps on the beat', play: (c) => beat(c, 0.65, (t) => [0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => playDrum(c, 'rim', t + (i + 0.5) * 0.65))) },
          { label: 'Same taps, laid back', play: (c) => beat(c, 0.65, (t) => [0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => playDrum(c, 'rim', t + (i + 0.5) * 0.65 + 0.045))) },
          { label: 'Taps all over', play: (c) => beat(c, 0.65, (t) => [40, -60, 10, 80, -30, 60, -70, 20].forEach((ms, i) => playDrum(c, 'rim', t + (i + 0.5) * 0.65 + ms / 1000))) },
        ],
      },
    ],
  },
  {
    id: 'booth.breath',
    title: 'Planning your breaths',
    steps: [
      { heading: 'Breathe before you need to', body: <p>Swimmers breathe on a planned stroke, not when they run out of air. Mark a spot every bar or two where there is a gap, and take a quick sip of air there every time.</p> },
      { heading: 'Quick and quiet', body: <p>Open your mouth and let your belly drop. It takes about a quarter of a second, the time it takes to blink twice.</p> },
    ],
  },
  ...WORDPLAY_LESSONS,
]

export default function BoothRoom({ drillId }: { drillId?: string }) {
  const cal = useCalibration()
  return (
    <RoomShell
      room="booth"
      drills={DRILLS}
      lessons={LESSONS}
      drillId={drillId}
      top={
        cal === null && (
          <div className="banner warn">
            <strong>One-time setup:</strong> the Booth measures timing, so it needs to know your Chromebook's delay first. <Link to="/setup/calibrate">Calibrate (about a minute) →</Link>
          </div>
        )
      }
    />
  )
}
