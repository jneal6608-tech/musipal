import { Link } from 'react-router'
import type { Focus } from './focus'
import './focus.css'

/** One focus point after a take, from measurements only. */
export function FocusPoint({ f }: { f: Focus | null }) {
  if (!f) return null
  return (
    <div className="focus-point">
      <strong>🧠 One thing to work on</strong>
      <p>{f.text}</p>
      <p className="small-text">
        {f.tip} {f.link && <Link to={f.link.to}>Open {f.link.label} →</Link>}{' '}
        <Link to={`/room/coach/ask?q=${encodeURIComponent(`${f.text} Why does that happen, and how do I practise it?`)}`}>Ask the Coach about this →</Link>
      </p>
    </div>
  )
}
