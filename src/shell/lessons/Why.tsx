import type { ReactNode } from 'react'

/** The "why this matters" note that goes next to every measurement. */
export function Why({ children }: { children: ReactNode }) {
  return (
    <div className="why">
      <strong>Why this matters: </strong>
      {children}
    </div>
  )
}
