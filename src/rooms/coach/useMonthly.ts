import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'

const month = () => new Date().toISOString().slice(0, 7)

/** Once a month, when some drill has takes at least three weeks apart, suggest listening back. */
export function useMonthly(): { due: boolean; done: () => void } {
  const due = useLiveQuery(
    async () => {
      if ((await db.kv.get('thenNow'))?.value === month()) return false
      const first = new Map<string, number>()
      let far = false
      await db.takes.orderBy('createdAt').each((t) => {
        const k = `${t.room}/${t.drill}`
        if (!first.has(k)) first.set(k, t.createdAt)
        else if (t.createdAt - first.get(k)! > 21 * 86400_000) far = true
      })
      return far
    },
    [],
    false,
  )
  return { due, done: () => void db.kv.put({ key: 'thenNow', value: month() }) }
}
