import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { getRoom, type RoomId } from '../app/rooms'
import { Lesson, type LessonStep } from '../shell/lessons/Lesson'
import { MicGate } from '../shell/mic/MicGate'

export interface DrillLesson {
  id: string
  title: string
  steps: LessonStep[]
}

/** Shared frame for every drill: back link, title, short lesson, then the drill itself. */
export function DrillPage({
  room,
  title,
  intro,
  lesson,
  mic = false,
  headphones = false,
  children,
}: {
  room: RoomId
  title: string
  intro: ReactNode
  lesson?: DrillLesson
  mic?: boolean
  headphones?: boolean
  children: ReactNode
}) {
  const r = getRoom(room)!
  return (
    <div>
      <div className="row">
        <Link to={`/room/${room}`} className="small-text">
          ← {r.emoji} {r.name}
        </Link>
        {room !== 'coach' && (
          <Link to={`/room/coach/ask?about=${encodeURIComponent(title.replace(/^\P{L}+/u, ''))}`} className="small-text" style={{ marginLeft: 'auto' }}>
            💬 Ask the Coach
          </Link>
        )}
      </div>
      <div className="page-head" style={{ marginTop: '0.5rem' }}>
        <h1>{title}</h1>
        <p>{intro}</p>
      </div>
      {lesson && <Lesson id={lesson.id} title={lesson.title} steps={lesson.steps} />}
      {headphones && <p className="muted small-text">🎧 Use headphones, so the mic only hears you.</p>}
      {mic ? <MicGate>{children}</MicGate> : children}
    </div>
  )
}
