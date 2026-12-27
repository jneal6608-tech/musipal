import { useCallback, useEffect, useRef, useState } from 'react'
import { db } from '../db/db'

/**
 * Something being typed that survives leaving the page. It is saved after a short pause,
 * and straight away when the page closes. `forget` drops the saved copy, not what's on screen.
 */
export function useKept<T>(key: string, empty: T): [value: T, set: (v: T) => void, forget: () => void] {
  const [value, setValue] = useState(empty)
  const waiting = useRef<{ v: T } | null>(null)
  const touched = useRef(false)
  const timer = useRef(0)
  const flush = useCallback(() => {
    window.clearTimeout(timer.current)
    const w = waiting.current
    waiting.current = null
    if (w) db.kv.put({ key, value: w.v }).catch(() => {})
  }, [key])
  useEffect(() => {
    let on = true
    void db.kv.get(key).then((r) => {
      // Anything typed before this arrived wins.
      if (on && r && !touched.current) setValue(r.value as T)
    })
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', flush)
    return () => {
      on = false
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', flush)
      flush()
    }
  }, [key, flush])
  const set = useCallback(
    (v: T) => {
      touched.current = true
      setValue(v)
      waiting.current = { v }
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(flush, 400)
    },
    [flush],
  )
  const forget = useCallback(() => {
    window.clearTimeout(timer.current)
    waiting.current = null
    db.kv.delete(key).catch(() => {})
  }, [key])
  return [value, set, forget]
}
