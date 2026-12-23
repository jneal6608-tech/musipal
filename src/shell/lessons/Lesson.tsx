import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { resumeAudio } from '../../audio/engine'
import { db } from '../../db/db'
import './lessons.css'

export interface AudioExample {
  label: string
  /** Plays the example. Receives a running AudioContext. */
  play: (c: AudioContext) => void
}

export interface LessonStep {
  heading: string
  body: ReactNode
  examples?: AudioExample[]
}

interface LessonProps {
  id: string
  title: string
  steps: LessonStep[]
  /** Text on the final button, e.g. "Try it". */
  tryLabel?: string
  onTry?: () => void
  /** Show only the title bar until opened (used in lesson lists). */
  startClosed?: boolean
}

/**
 * A short lesson: a few small steps, each with optional playable audio
 * examples, then "Try it". Once finished it folds down so it stays out of
 * the way, and can be opened again any time.
 */
export function Lesson({ id, title, steps, tryLabel = 'Try it', onTry, startClosed = false }: LessonProps) {
  // undefined = still loading, null = not finished yet
  const done = useLiveQuery(async () => (await db.lessons.get(id)) ?? null, [id])
  const [open, setOpen] = useState<boolean | null>(null)
  const [i, setI] = useState(0)

  // Open by default until the lesson has been finished once.
  const isOpen = open ?? (done === null && !startClosed)
  if (done === undefined) return null
  const step = steps[i]
  const last = i === steps.length - 1

  async function finish() {
    await db.lessons.put({ id, doneAt: Date.now() })
    setOpen(false)
    setI(0)
    onTry?.()
  }

  if (!isOpen) {
    return (
      <div className="lesson lesson-closed">
        <span>
          📘 <strong>Lesson:</strong> {title} {done && <span className="good small-text">✓ done</span>}
        </span>
        <button type="button" className="small" onClick={() => setOpen(true)}>
          {done ? 'Review' : 'Open'}
        </button>
      </div>
    )
  }

  return (
    <section className="lesson" aria-label={`Lesson: ${title}`}>
      <header className="row">
        <span className="pill">📘 Lesson</span>
        <h3 style={{ margin: 0 }}>{title}</h3>
        <span className="muted small-text" style={{ marginLeft: 'auto' }}>
          Step {i + 1} of {steps.length}
        </span>
      </header>
      <div className="lesson-dots" aria-hidden>
        {steps.map((_, n) => (
          <span key={n} className={n <= i ? 'on' : ''} />
        ))}
      </div>
      <h4>{step.heading}</h4>
      <div className="lesson-body">{step.body}</div>
      {step.examples && (
        <div className="row" style={{ marginBottom: '0.75rem' }}>
          {step.examples.map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={async () => {
                const c = await resumeAudio()
                ex.play(c)
              }}
            >
              ▶ {ex.label}
            </button>
          ))}
        </div>
      )}
      <div className="row">
        <button type="button" onClick={() => setI(i - 1)} disabled={i === 0}>
          Back
        </button>
        {last ? (
          <button type="button" className="primary" onClick={finish}>
            {tryLabel}
          </button>
        ) : (
          <button type="button" className="primary" onClick={() => setI(i + 1)}>
            Next
          </button>
        )}
        {(done || startClosed) && (
          <button type="button" className="small" style={{ marginLeft: 'auto' }} onClick={() => setOpen(false)}>
            Close
          </button>
        )}
      </div>
    </section>
  )
}
