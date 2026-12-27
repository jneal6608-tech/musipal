import { useLiveQuery } from 'dexie-react-hooks'
import type { RoomId } from '../../app/rooms'
import { db } from '../../db/db'
import { today, useDay } from '../voice/singer'
import { buildSession, finishedSteps, PRACTICE_ROOMS, type Session } from './plan'

export interface SessionPrefs {
  minutes: 20 | 30
  rooms: RoomId[]
}
export const DEFAULT_PREFS: SessionPrefs = { minutes: 20, rooms: PRACTICE_ROOMS }

const read = async <T,>(key: string): Promise<T | undefined> => (await db.kv.get(key))?.value as T | undefined

/** Today's session, if one has been made, and which steps are finished. */
export function useToday() {
  const day = useDay()
  return useLiveQuery(async () => {
    const [s, prefs, events, drills, last] = await Promise.all([read<Session>('session'), read<SessionPrefs>('sessionPrefs'), db.progress.orderBy('at').reverse().limit(200).toArray(), db.drills.toArray(), read<string[]>('sessionDays')])
    const session = s?.day === day ? s : null
    return { session, finished: session ? finishedSteps(session, events, drills) : [], prefs: { ...DEFAULT_PREFS, ...prefs }, days: last ?? [] }
  }, [day])
}

export async function makeSession(prefs: SessionPrefs, salt = 0): Promise<void> {
  const now = Date.now()
  const [events, drills, dueCards, before] = await Promise.all([db.progress.toArray(), db.drills.toArray(), db.spaced.where('due').belowOrEqual(now).count(), read<Session>('session')])
  const lastFocus = before && before.day !== today() ? before.steps.find((x) => x.stage === 'focus')?.id : undefined
  await db.kv.put({ key: 'sessionPrefs', value: prefs })
  await db.kv.put({ key: 'session', value: buildSession({ day: today(), now, ...prefs, events, drills, dueCards, lastFocus, salt }) })
}

export async function toggleStep(s: Session, i: number): Promise<void> {
  await db.kv.put({ key: 'session', value: { ...s, done: s.done.includes(i) ? s.done.filter((x) => x !== i) : [...s.done, i] } })
}

/** Remember which days were finished. A plain count, with no streak to lose. */
export async function markDay(day: string): Promise<void> {
  const days = (await read<string[]>('sessionDays')) ?? []
  if (!days.includes(day)) await db.kv.put({ key: 'sessionDays', value: [...days, day] })
}
