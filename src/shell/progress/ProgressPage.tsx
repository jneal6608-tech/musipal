import { useLiveQuery } from 'dexie-react-hooks'
import { getRoom, roomLabel, type RoomId, type RoomTag } from '../../app/rooms'
import { db } from '../../db/db'
import { Term } from '../lessons/Term'
import { Why } from '../lessons/Why'
import { statsBySkill } from './progress'
import { SKILL_TREE } from './skillTree'
import './progress.css'

export function ProgressPage() {
  const events = useLiveQuery(() => db.progress.toArray(), [], [])
  const takes = useLiveQuery(() => db.takes.toArray(), [], [])
  const lessonsDone = useLiveQuery(() => db.lessons.count(), [], 0)
  const stats = statsBySkill(events)

  const takesByRoom = takes.reduce<Record<string, number>>((m, t) => ({ ...m, [t.room]: (m[t.room] ?? 0) + 1 }), {})
  const practiceMinutes = Math.round(takes.reduce((n, t) => n + t.durationMs, 0) / 60000)

  return (
    <div>
      <div className="page-head">
        <h1>🌳 Progress</h1>
        <p>
          Your <Term id="skill-tree">skill tree</Term>. Branches fill in from practice and{' '}
          <Term id="objective">objective</Term> drill results only — timing, pitch, correct answers. Never from anyone
          judging your style.
        </p>
      </div>

      <div className="grid" style={{ marginBottom: '1rem' }}>
        <div className="card stat">
          <span className="stat-num">{takes.length}</span>
          <span className="muted">takes recorded</span>
        </div>
        <div className="card stat">
          <span className="stat-num">{practiceMinutes}</span>
          <span className="muted">minutes recorded</span>
        </div>
        <div className="card stat">
          <span className="stat-num">{lessonsDone}</span>
          <span className="muted">lessons finished</span>
        </div>
      </div>

      {takes.length > 0 && (
        <p className="muted small-text">
          Takes by room:{' '}
          {Object.entries(takesByRoom)
            .map(([r, n]) => `${roomLabel(r as RoomTag)} ${n}`)
            .join(' · ')}
        </p>
      )}

      <div className="tree">
        {SKILL_TREE.map((branch) => {
          const open = branch.rooms.some((r) => isRoomOpen(r))
          return (
            <section key={branch.id} className={`branch ${open ? '' : 'locked'}`}>
              <header>
                <span className="branch-emoji">{branch.emoji}</span>
                <div>
                  <h3>{branch.name}</h3>
                  <span className="muted small-text">
                    {branch.rooms.map((r) => `${getRoom(r)?.emoji} ${getRoom(r)?.name}`).join(' + ')}
                    {!open && ` · opens in ${branch.milestone}`}
                  </span>
                </div>
              </header>
              <ul>
                {branch.skills.map((s) => {
                  const st = stats[`${branch.id}/${s.id}`]
                  const level = st?.level ?? 0
                  return (
                    <li key={s.id}>
                      <div className="skill-row">
                        <span>{s.name}</span>
                        <span className="pips" aria-label={`Level ${level} of 5`}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <span key={n} className={n <= level ? 'on' : ''} />
                          ))}
                        </span>
                      </div>
                      <span className="muted small-text">{s.measuredBy}</span>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>

      <Why>
        Levels go up each time you meet a drill's measurable target (1, 5, 15, 40 and 100 times). That keeps progress honest:
        it only moves when you actually practised and hit something a stopwatch or tuner could confirm.
      </Why>
    </div>
  )
}

/** Rooms become "open" as their milestone ships. None have yet (M1). */
const OPEN_ROOMS = new Set<RoomId>([])
function isRoomOpen(id: RoomId): boolean {
  return OPEN_ROOMS.has(id)
}
