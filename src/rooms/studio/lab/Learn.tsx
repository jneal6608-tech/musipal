import type { ReactNode } from 'react'

/** A short lesson that stays folded until it's wanted. */
export function Learn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="learn">
      <summary>📘 {title}</summary>
      <div className="small-text">{children}</div>
    </details>
  )
}
