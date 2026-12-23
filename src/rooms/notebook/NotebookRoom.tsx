import { Term } from '../../shell/lessons/Term'
import type { DrillLesson } from '../../ui/DrillPage'
import { RoomShell, type DrillInfo } from '../../ui/RoomShell'
import { FeelingLibrary, FiveScenes, ObjectRule, RewriteLadder, ZoomLadder } from './Drills'
import { CrutchTracker, Drafts, ReRead } from './Editor'

const DRILLS: DrillInfo[] = [
  { id: 'drafts', name: 'Drafts', emoji: '✍️', blurb: 'Write. It saves as you type.', group: 'Write', Component: Drafts },
  { id: 'crutch', name: 'Crutch-word tracker', emoji: '🩼', blurb: 'The words you reuse most.', group: 'Write', Component: CrutchTracker },
  { id: 're-read', name: 'Re-read a week later', emoji: '🕰️', blurb: 'Rate your own work twice.', group: 'Write', Component: ReRead },
  { id: 'scenes', name: 'One feeling, five scenes', emoji: '🎭', blurb: 'Carry a feeling without naming it.', group: 'Drills', Component: FiveScenes },
  { id: 'object', name: 'The object rule', emoji: '🔑', blurb: 'A whole feeling in one thing.', group: 'Drills', Component: ObjectRule },
  { id: 'zoom', name: 'Zoom ladder', emoji: '🔭', blurb: 'Wide, medium, close-up.', group: 'Drills', Component: ZoomLadder },
  { id: 'rewrite', name: 'Rewrite ladder', emoji: '🪜', blurb: 'One line, five versions.', group: 'Drills', Component: RewriteLadder },
  { id: 'library', name: 'Feeling Library', emoji: '📚', blurb: 'Your feelings and their scenes.', group: 'Drills', Component: FeelingLibrary },
]

const LESSONS: DrillLesson[] = [
  {
    id: 'notebook.imagery',
    title: 'Imagery: write for the senses',
    steps: [
      {
        heading: 'Could you film it?',
        body: (
          <>
            <p>
              An <Term id="imagery">image</Term> is anything a camera, a nose or a fingertip could pick up. "The office was awful" can't be filmed. This can:
            </p>
            <blockquote className="nb-example">Forty desks, one working light, and a fern someone had finished their coffee in.</blockquote>
          </>
        ),
      },
      {
        heading: 'Specific beats fancy',
        body: <p>"A bird" is fog. "A pigeon with one foot" is a photograph. You don't need rare words, only exact ones.</p>,
      },
    ],
  },
  {
    id: 'notebook.editing',
    title: 'Writing and editing are two jobs',
    steps: [
      { heading: 'Do them on different days', body: <p>Making a mess and cleaning it up use different muscles. Doing both at once is like braking and accelerating together. First get it down. Fix it later.</p> },
      { heading: 'Cut before you add', body: <p>Read it aloud and remove one word at a time. If nothing is lost, leave it out. Sculptors work the same way: the shape shows up as the stone comes off.</p> },
    ],
  },
]

export default function NotebookRoom({ drillId }: { drillId?: string }) {
  return <RoomShell room="notebook" drills={DRILLS} lessons={LESSONS} drillId={drillId} />
}
