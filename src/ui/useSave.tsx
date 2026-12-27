import { useRef, useState, type ReactNode } from 'react'
import { isFull } from '../db/db'

/** Runs a save, ignores a second click while it works, and says so plainly if it fails. */
export function useSave(): { save: (f: () => Promise<unknown> | unknown) => Promise<void>; saving: boolean; problem: ReactNode } {
  const [bad, setBad] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  async function save(f: () => Promise<unknown> | unknown) {
    if (busy.current) return
    busy.current = true
    setSaving(true)
    setBad('')
    try {
      await f()
    } catch (e) {
      setBad(isFull(e) ? "There isn't enough free space on this Chromebook, so that wasn't saved. It's still here: free up some space, then try again." : `That wasn't saved (${e instanceof Error ? e.message : String(e)}). It's still here, so you can try again.`)
    }
    busy.current = false
    setSaving(false)
  }
  return {
    save,
    saving,
    problem: bad ? (
      <p className="bad" role="alert">
        {bad}
      </p>
    ) : null,
  }
}
