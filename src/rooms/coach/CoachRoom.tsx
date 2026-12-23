import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router'
import { getRoom } from '../../app/rooms'
import { db } from '../../db/db'
import { Term } from '../../shell/lessons/Term'
import { Why } from '../../shell/lessons/Why'
import { DrillPage, type DrillLesson } from '../../ui/DrillPage'
import { RoomShell, type DrillInfo } from '../../ui/RoomShell'
import { Ask } from './Ask'
import { Bosses } from './Bosses'
import { Comeback } from './Comeback'
import { rankSkills } from './plan'
import { ThenNow } from './ThenNow'
import { Today } from './Today'
import { useMonthly } from './useMonthly'
import './coach.css'

function Strengths() {
  const [now] = useState(() => Date.now())
  const ranked = useLiveQuery(async () => rankSkills(await db.progress.toArray(), await db.drills.toArray(), now), [now], [])
  const tried = ranked.filter((r) => r.tries > 0)
  return (
    <DrillPage room="coach" title="🧭 Where to focus" intro="Your measured skills, with the most room to grow at the top.">
      <div className="card">
        {tried.length === 0 && <p className="muted">No drill results yet. Play a few drills in any room and they'll be ranked here.</p>}
        {tried.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Skill</th>
                <th>Recent targets hit</th>
                <th>Tries</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tried.map((r) => (
                <tr key={r.id}>
                  <td>
                    {getRoom(r.room)!.emoji} {r.skillName}
                  </td>
                  <td>{Math.round(r.hitRate! * 100)}%</td>
                  <td>{r.tries}</td>
                  <td>
                    <Link to={`/room/${r.room}/${r.id}`}>{r.name}</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {tried.length < ranked.length && (
          <p className="small-text muted">
            Not tried yet:{' '}
            {ranked
              .filter((r) => !r.tries)
              .map((r) => r.skillName.toLowerCase())
              .join(', ')}
            .
          </p>
        )}
      </div>
      <Why>
        Drills get harder as you improve, so around 80% is where you want to be: hard enough to learn, easy enough to enjoy. This list also looks at which level you've
        reached.
      </Why>
    </DrillPage>
  )
}

const DRILLS: DrillInfo[] = [
  { id: 'comeback', name: 'Comeback cards', emoji: '🔁', blurb: 'Keep what you learned.', group: 'Practice', Component: Comeback },
  { id: 'bosses', name: 'Boss challenges', emoji: '👾', blurb: 'Bigger tests, clear rules.', group: 'Practice', Component: Bosses },
  { id: 'ask', name: 'Ask the Coach', emoji: '💬', blurb: 'How does it work?', group: 'Understand', Component: Ask },
  { id: 'focus', name: 'Where to focus', emoji: '🧭', blurb: 'Your weakest measured skills.', group: 'Understand', Component: Strengths },
  { id: 'then-now', name: 'Then vs now', emoji: '📼', blurb: 'Your first take and your latest.', group: 'Understand', Component: ThenNow },
]
const LESSONS: DrillLesson[] = [
  {
    id: 'coach.practice',
    title: 'How to practise so it sticks',
    steps: [
      { heading: 'Little and often', body: <p>Twenty minutes a day beats three hours on Sunday. Brushing your teeth works the same way.</p> },
      {
        heading: 'Hard enough, not too hard',
        body: (
          <p>
            Every scored drill has <Term id="auto-difficulty">auto difficulty</Term>: it gets a bit harder when you succeed and easier when you miss, aiming for about 8 out of
            10. If you never miss, you're not learning. If you always miss, you're not either.
          </p>
        ),
      },
      { heading: 'End with your own thing', body: <p>Every session finishes with something you make. A footballer who only does drills and never plays a match gets very good at drills.</p> },
    ],
  },
]

function Top() {
  const { due } = useMonthly()
  return (
    <>
      <Today />
      {due && (
        <div className="card">
          📼 It's been a while since your first takes. <Link to="/room/coach/then-now">Listen to then vs now →</Link>
        </div>
      )}
    </>
  )
}

export default function CoachRoom({ drillId }: { drillId?: string }) {
  return <RoomShell room="coach" drills={DRILLS} lessons={LESSONS} top={<Top />} drillId={drillId} />
}
