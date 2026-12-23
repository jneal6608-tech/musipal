import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react'
import { Link, useParams } from 'react-router'
import { getRoom, type RoomId } from './rooms'

/** Each room loads only when you open it, which keeps the app quick to start. */
const ROOM_VIEWS: Partial<Record<RoomId, LazyExoticComponent<ComponentType<{ drillId?: string }>>>> = {
  booth: lazy(() => import('../rooms/booth/BoothRoom')),
  notebook: lazy(() => import('../rooms/notebook/NotebookRoom')),
  studio: lazy(() => import('../rooms/studio/StudioRoom')),
  coach: lazy(() => import('../rooms/coach/CoachRoom')),
  voice: lazy(() => import('../rooms/voice/VoiceRoom')),
}

/** Shows a room, or a placeholder until its milestone is built. */
export function RoomPage() {
  const { roomId, drillId } = useParams()
  const room = getRoom(roomId)
  if (!room) return <NotFound />
  const View = ROOM_VIEWS[room.id]
  if (View)
    return (
      <Suspense fallback={<p className="muted">Loading…</p>}>
        <View key={drillId ?? 'home'} drillId={drillId} />
      </Suspense>
    )

  return (
    <div>
      <div className="page-head">
        <h1>
          {room.emoji} {room.name}
        </h1>
        <p>{room.trains}</p>
      </div>
      <div className="card today">
        <h2>Under construction</h2>
        <p>
          This room is built in <strong>{room.milestone}</strong>. Here's what's coming:
        </p>
        <ul>
          {room.coming.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <p className="muted small-text" style={{ margin: 0 }}>
          Meanwhile you can record practice takes on the <Link to="/takes">Takes</Link> page and tag them with this room.
        </p>
      </div>
    </div>
  )
}

export function NotFound() {
  return (
    <div className="empty">
      <h2>Page not found</h2>
      <Link to="/">Back home</Link>
    </div>
  )
}
