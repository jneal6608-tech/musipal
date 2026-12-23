import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { getRoom } from '../../app/rooms'
import { PRACTICE_ROOMS, type Stage } from './plan'
import { makeSession, markDay, toggleStep, useToday, type SessionPrefs } from './useSession'
import './coach.css'

const STAGES: Record<Stage, string> = { 'warm-up': 'Warm-up', comeback: 'Comeback', focus: 'Focus', game: 'Game', create: 'Your own work' }

/** Today's practice plan. Shown on the home page and at the top of the Coach. */
export function Today() {
  const t = useToday()
  const [edit, setEdit] = useState<SessionPrefs | null>(null)
  const [salt, setSalt] = useState(1)
  const s = t?.session
  const all = !!s && s.steps.length > 0 && t.finished.every(Boolean)
  const day = s?.day
  useEffect(() => {
    if (all && day) void markDay(day)
  }, [all, day])
  if (!t) return null
  const prefs = edit ?? t.prefs

  if (!s || edit)
    return (
      <div className="card today">
        <h2>Today's session</h2>
        <p>Warm up, work on your weakest measured skill, play a game, then make something of your own.</p>
        <div className="row">
          {([20, 30] as const).map((m) => (
            <button key={m} type="button" className={`small ${prefs.minutes === m ? 'primary' : ''}`} onClick={() => setEdit({ ...prefs, minutes: m })}>
              {m} minutes
            </button>
          ))}
          {PRACTICE_ROOMS.map((r) => (
            <label key={r}>
              <input
                type="checkbox"
                checked={prefs.rooms.includes(r)}
                onChange={(e) => setEdit({ ...prefs, rooms: PRACTICE_ROOMS.filter((x) => (x === r ? e.target.checked : prefs.rooms.includes(x))) })}
              />{' '}
              {getRoom(r)!.name}
            </label>
          ))}
        </div>
        <button
          type="button"
          className="primary"
          style={{ marginTop: '0.75rem' }}
          disabled={!prefs.rooms.length}
          onClick={async () => {
            await makeSession(prefs)
            setEdit(null)
          }}
        >
          Build my session
        </button>
      </div>
    )

  const next = t.finished.indexOf(false)
  return (
    <div className="card today">
      <h2>{all ? 'Session done 🎉' : "Today's session"}</h2>
      <ol className="session">
        {s.steps.map((st, i) => (
          <li key={i} className={`${t.finished[i] ? 'done' : ''} ${i === next ? 'next' : ''}`}>
            <input type="checkbox" checked={t.finished[i]} aria-label={`${st.name} done`} onChange={() => toggleStep(s, i)} />
            <span className="muted small-text">
              {STAGES[st.stage]}
              <br />
              {st.minutes} min
            </span>
            <span>
              <Link to={`/room/${st.room}/${st.id}`}>
                {getRoom(st.room)!.emoji} {st.name}
              </Link>
              <br />
              <span className="small-text muted">{st.why}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="row">
        <span className="small-text muted">
          {t.days.length > 0 && `${t.days.length} ${t.days.length === 1 ? 'session' : 'sessions'} finished so far. `}Drills tick themselves when you finish a round. Tick the rest yourself.
        </span>
        <button
          type="button"
          className="small"
          onClick={() => {
            void makeSession(t.prefs, salt)
            setSalt(salt + 1)
          }}
        >
          Different mix
        </button>
        <button type="button" className="small" onClick={() => setEdit(t.prefs)}>
          Change length or rooms
        </button>
      </div>
    </div>
  )
}
