import { Link, useParams } from 'react-router'
import { getRoom } from './rooms'

/** Placeholder for each room until its milestone is built. */
export function RoomPage() {
  const { roomId } = useParams()
  const room = getRoom(roomId)
  if (!room) return <NotFound />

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
