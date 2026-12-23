import { playDrum } from '../../audio/drums'
import { renderLoop, type Fx, type Loop } from '../../audio/loop'
import { bufferSound } from '../../audio/player'
import { Term } from '../../shell/lessons/Term'
import type { DrillLesson } from '../../ui/DrillPage'
import { RoomShell, type DrillInfo } from '../../ui/RoomShell'
import { ChordLab } from './ChordLab'
import { BpmGuess, ChordQuality, FrequencyGuess, SpotDifference } from './EarGym'
import { FeelingPrompts, FinishTimer } from './Making'
import { MixDoctor } from './MixDoctor'
import { Lab } from './lab/Lab'
import { BeatPuzzles } from './Puzzles'
import './studio.css'

const DRILLS: DrillInfo[] = [
  { id: 'lab', name: 'Production lab', emoji: '🧪', blurb: 'Make your own beats, start to finish.', group: 'Make something', Component: Lab },
  { id: 'freq', name: 'Frequency guess', emoji: '🎚️', blurb: 'Which part was turned up?', group: 'Ear gym', Component: FrequencyGuess },
  { id: 'chord-quality', name: 'Chord quality', emoji: '🎹', blurb: 'Major, minor or other?', group: 'Ear gym', Component: ChordQuality },
  { id: 'bpm-guess', name: 'BPM guess', emoji: '⏱️', blurb: 'How fast is it?', group: 'Ear gym', Component: BpmGuess },
  { id: 'spot', name: 'Spot the difference', emoji: '🕵️', blurb: 'What changed?', group: 'Ear gym', Component: SpotDifference },
  { id: 'beat-puzzle', name: 'Beat puzzles', emoji: '🧩', blurb: 'Rebuild a mystery loop by ear.', group: 'Beats', Component: BeatPuzzles },
  { id: 'chords', name: 'Chord feelings lab', emoji: '💜', blurb: 'Why chords feel like that.', group: 'Beats', Component: ChordLab },
  { id: 'mix-doctor', name: 'Mix doctor', emoji: '🩺', blurb: 'Measure a beat you made.', group: 'Beats', Component: MixDoctor },
  { id: 'finish', name: 'Finish timer', emoji: '⏳', blurb: '15 minutes, one loop, done.', group: 'Make something', Component: FinishTimer },
  { id: 'prompts', name: 'Feeling prompts', emoji: '🎨', blurb: 'A feeling to aim for.', group: 'Make something', Component: FeelingPrompts },
]

const h = (slots: number[], vel = 0.9) => slots.map((slot) => ({ slot, vel }))
/** One plain loop, used only to demonstrate effects before and after. */
const DEMO: Loop = {
  bpm: 88,
  bars: 1,
  swing: 0,
  drums: { kick: h([0, 7, 10]), snare: h([4, 12]), hat: h(Array.from({ length: 16 }, (_, i) => i), 0.55) },
  notes: [
    { inst: 'sub', slot: 0, len: 7, midi: 36, vel: 0.8 },
    { inst: 'sub', slot: 10, len: 5, midi: 36, vel: 0.8 },
    ...[60, 63, 67].map((midi) => ({ inst: 'keys' as const, slot: 0, len: 14, midi, vel: 0.7 })),
  ],
}
const demo = (l: Partial<Loop> = {}, fx: Fx = {}) => (c: AudioContext) => void renderLoop({ ...DEMO, ...l }, fx).then((b) => bufferSound(b, false)(c))

const LESSONS: DrillLesson[] = [
  {
    id: 'studio.drums',
    title: 'The drum kit and what each part does',
    steps: [
      {
        heading: 'Three jobs',
        body: (
          <p>
            The <Term id="kick">kick</Term> is the footstep. The <Term id="snare">snare</Term> is the clap back. The <Term id="hihat">hi-hat</Term> is the ticking clock
            between them.
          </p>
        ),
        examples: [
          { label: 'Kick', play: (c) => playDrum(c, 'kick', c.currentTime + 0.05) },
          { label: 'Snare', play: (c) => playDrum(c, 'snare', c.currentTime + 0.05) },
          { label: 'Hi-hat', play: (c) => playDrum(c, 'hat', c.currentTime + 0.05) },
          { label: 'Together', play: demo({ notes: [] }) },
        ],
      },
    ],
  },
  {
    id: 'studio.swing',
    title: 'Swing',
    steps: [
      {
        heading: 'Straight or bouncy',
        body: (
          <p>
            With <Term id="swing">swing</Term>, every second small hit arrives a little late: long, short, long, short. Walking is straight. Skipping is swung.
          </p>
        ),
        examples: [
          { label: 'Straight', play: demo({ notes: [] }) },
          { label: 'Swung', play: demo({ notes: [], swing: 0.33 }) },
        ],
      },
    ],
  },
  {
    id: 'studio.eq',
    title: 'EQ: shaping a sound',
    steps: [
      {
        heading: 'Hear each floor move',
        body: (
          <p>
            <Term id="eq">EQ</Term> turns one range up or down. Same loop, three changes.
          </p>
        ),
        examples: [
          { label: 'Before', play: demo() },
          { label: 'More bass', play: demo({}, { eq: { freq: 90, gain: 9, q: 0.9 } }) },
          { label: 'Muddy low mids', play: demo({}, { eq: { freq: 320, gain: 11, q: 0.9 } }) },
          { label: 'Highs removed', play: demo({}, { lowpass: 900 }) },
        ],
      },
    ],
  },
  {
    id: 'studio.reverb',
    title: 'Reverb: choosing the room',
    steps: [
      {
        heading: 'How far away is it?',
        body: (
          <p>
            Clap in a wardrobe, then in a car park. <Term id="reverb">Reverb</Term> is that difference. More of it pushes a sound back. Less brings it close.
          </p>
        ),
        examples: [
          { label: 'Dry (no room)', play: demo() },
          { label: 'A little', play: demo({}, { reverb: 0.15 }) },
          { label: 'A lot', play: demo({}, { reverb: 0.6 }) },
        ],
      },
    ],
  },
  {
    id: 'studio.space',
    title: 'Leaving room for each other',
    steps: [
      {
        heading: 'Balance first, effects later',
        body: <p>Before any effect, set volumes. In a conversation, turning one person down is often better than asking everyone else to shout.</p>,
        examples: [
          { label: 'Balanced', play: demo() },
          { label: 'Bass too loud', play: demo({}, { bass: 2.4 }) },
          { label: 'Drums buried', play: demo({}, { drums: 0.25 }) },
        ],
      },
    ],
  },
]

export default function StudioRoom({ drillId }: { drillId?: string }) {
  return <RoomShell room="studio" drills={DRILLS} lessons={LESSONS} drillId={drillId} />
}
