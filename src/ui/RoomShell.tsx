import { useLiveQuery } from 'dexie-react-hooks'
import type { ComponentType, ReactNode } from 'react'
import { Link } from 'react-router'
import { getRoom, type RoomId } from '../app/rooms'
import { NotFound } from '../app/RoomPage'
import { db } from '../db/db'
import { Lesson } from '../shell/lessons/Lesson'
import type { DrillLesson } from './DrillPage'

export interface DrillInfo {
  id: string
  name: string
  emoji: string
  blurb: string
  group: string
  Component: ComponentType
}

/** A room's home screen (lessons first, then drill cards), or one drill if drillId is given. */
export function RoomShell({
  room,
  drills,
  lessons,
  top,
  drillId,
}: {
  room: RoomId
  drills: DrillInfo[]
  lessons: DrillLesson[]
  top?: ReactNode
  drillId?: string
}) {
  const states = useLiveQuery(() => db.drills.toArray(), [], [])
  if (drillId) {
    const d = drills.find((x) => x.id === drillId)
    return d ? <d.Component /> : <NotFound />
  }
  const r = getRoom(room)!
  const groups = [...new Set(drills.map((d) => d.group))]
  return (
    <div>
      <div className="page-head">
        <h1>
          {r.emoji} {r.name}
        </h1>
        <p>{r.trains}</p>
      </div>
      {top}
      {lessons.length > 0 && (
        <details className="card" open>
          <summary>
            <strong>Start here: short lessons</strong>
          </summary>
          <div style={{ marginTop: '0.8rem' }}>
            {lessons.map((l) => (
              <Lesson key={l.id} id={l.id} title={l.title} steps={l.steps} tryLabel="Done" startClosed />
            ))}
          </div>
        </details>
      )}
      {groups.map((g) => (
        <section key={g}>
          <h2>{g}</h2>
          <div className="grid" style={{ marginBottom: '1.25rem' }}>
            {drills
              .filter((d) => d.group === g)
              .map((d) => {
                const s = states.find((x) => x.id === d.id)
                return (
                  <Link key={d.id} to={`/room/${room}/${d.id}`} className="room-card">
                    <span className="room-emoji">{d.emoji}</span>
                    <strong>{d.name}</strong>
                    <span className="muted small-text">{d.blurb}</span>
                    {s && (
                      <span className="pill small-text">
                        Level {Math.floor(s.level) + 1} · {s.attempts} {s.attempts === 1 ? 'try' : 'tries'}
                      </span>
                    )}
                  </Link>
                )
              })}
          </div>
        </section>
      ))}
    </div>
  )
}
