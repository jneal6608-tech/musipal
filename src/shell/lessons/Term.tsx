import { useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { GLOSSARY_BY_ID } from './glossary'
import './lessons.css'

/**
 * A tappable technical word. Tap it to get a plain-English explanation
 * and an everyday example.
 *
 * Usage: <Term id="latency">latency</Term>
 */
export function Term({ id, children }: { id: string; children?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const entry = GLOSSARY_BY_ID[id]
  if (!entry) {
    if (import.meta.env.DEV) console.warn(`Glossary term "${id}" is missing`)
    return <>{children}</>
  }
  return (
    <>
      <button type="button" className="term" onClick={() => ref.current?.showModal()} title="Tap for a plain-English explanation">
        {children ?? entry.term}
      </button>
      {createPortal(
        <dialog
          ref={ref}
          className="term-dialog"
          onClick={(e) => {
            if (e.target === ref.current) ref.current?.close()
          }}
        >
          <h3>{entry.term}</h3>
          <p>{entry.plain}</p>
          <p className="muted">
            <strong>Example:</strong> {entry.example}
          </p>
          <button type="button" className="primary" onClick={() => ref.current?.close()}>
            Got it
          </button>
        </dialog>,
        document.body,
      )}
    </>
  )
}
