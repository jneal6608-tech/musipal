import { useCallback, useEffect, useRef, useState } from 'react'
import { db } from '../../../db/db'
import { audioOf, type Project } from './project'

interface History {
  past: Project[]
  now: Project
  future: Project[]
  /** Quick changes to the same slider count as one step. */
  tag: string
  at: number
}

/** Step to another version, but remember every sound brought in since, so deleting the project cleans them all up. */
const keepAudio = (to: Project, from: Project): Project => (from.audio.every((a) => to.audio.includes(a)) ? to : { ...to, audio: [...new Set([...to.audio, ...from.audio])], temp: [...new Set([...to.temp, ...from.temp])] })

export type Commit = (f: (p: Project) => Project, keepHistory?: boolean) => Promise<void>
export type Edit = (f: (p: Project) => Project, tag?: string) => void

/** The open project, with undo and automatic saving. */
export function useProject(first: Project) {
  const [h, setH] = useState<History>(() => ({ past: [], now: first, future: [], tag: '', at: 0 }))
  const dirty = useRef<Project | null>(null)
  /** The version on disk, so undoing back to the start is saved too. */
  const stored = useRef(first)

  const edit: Edit = useCallback((f, tag = '') => {
    // Read the clock here, not inside the updater, so the updater stays predictable.
    const t = Date.now()
    setH((x) => {
      const now = f(x.now)
      if (now === x.now) return x
      const merge = tag !== '' && tag === x.tag && t - x.at < 1200
      return { past: merge ? x.past : [...x.past.slice(-79), x.now], now, future: [], tag, at: t }
    })
  }, [])
  const undo = useCallback(() => setH((x) => (x.past.length ? { past: x.past.slice(0, -1), now: keepAudio(x.past[x.past.length - 1], x.now), future: [x.now, ...x.future], tag: '', at: 0 } : x)), [])
  const redo = useCallback(() => setH((x) => (x.future.length ? { past: [...x.past, x.now], now: keepAudio(x.future[0], x.now), future: x.future.slice(1), tag: '', at: 0 } : x)), [])

  /** For things that must be on disk right away, like a finished recording. */
  const latest = useRef(first)
  useEffect(() => {
    latest.current = h.now
  }, [h.now])
  const save = useCallback(async () => {
    const p = dirty.current
    dirty.current = null
    // `update` does nothing if the project was deleted meanwhile, so it can't come back to life.
    if (!p) return
    stored.current = p
    await db.projects.update(p.id!, { ...p, updatedAt: Date.now() })
  }, [])
  const commit: Commit = useCallback(
    async (f, keepHistory = true) => {
      const now = f(latest.current)
      const t = Date.now()
      latest.current = now
      setH((x) => ({ past: keepHistory ? [...x.past.slice(-79), x.now] : [], now, future: [], tag: '', at: t }))
      dirty.current = now
      await save()
    },
    [save],
  )
  useEffect(() => {
    dirty.current = h.now === stored.current ? null : h.now
    if (!dirty.current) return
    const t = window.setTimeout(save, 600)
    return () => window.clearTimeout(t)
  }, [h.now, save])
  useEffect(() => {
    const now = () => void save()
    window.addEventListener('pagehide', now)
    document.addEventListener('visibilitychange', now)
    return () => {
      window.removeEventListener('pagehide', now)
      document.removeEventListener('visibilitychange', now)
      now()
    }
  }, [save])
  return { project: h.now, edit, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0, commit }
}

/** Recordings the project no longer uses anywhere, such as removed takes. Sounds that another project uses don't count. */
export async function unusedAudio(p: Project): Promise<{ ids: number[]; bytes: number }> {
  const used = new Set([...audioOf(p), ...p.tracks.flatMap((t) => (t.frozen ? [t.frozen.audioId] : []))])
  const others = new Set((await db.projects.toArray()).filter((x) => x.id !== p.id).flatMap((x) => x.audio))
  const ids = [...new Set(p.audio)].filter((a) => !used.has(a) && !others.has(a))
  const rows = await db.blobs.bulkGet(ids)
  return { ids, bytes: rows.reduce((n, r) => n + (r?.blob.size ?? 0), 0) }
}

/** Throw away frozen audio that nothing uses any more. Runs when a project is opened, before there is anything to undo. */
export async function tidyFrozen(p: Project): Promise<Project> {
  const live = new Set(p.tracks.flatMap((t) => (t.frozen ? [t.frozen.audioId] : [])))
  const old = p.temp.filter((a) => !live.has(a))
  if (!old.length) return p
  const others = new Set((await db.projects.toArray()).filter((x) => x.id !== p.id).flatMap((x) => x.audio))
  await db.blobs.bulkDelete(old.filter((a) => !others.has(a)))
  const q = { ...p, temp: p.temp.filter((a) => live.has(a)), audio: p.audio.filter((a) => !old.includes(a)) }
  await db.projects.update(p.id!, { temp: q.temp, audio: q.audio })
  return q
}

/** Delete a project and the sounds only it uses. */
export async function deleteProject(p: Project): Promise<void> {
  await db.transaction('rw', db.projects, db.blobs, db.recordings, db.pieces, async () => {
    await db.projects.delete(p.id!)
    for (const r of await db.recordings.where({ project: p.id! }).toArray()) await db.pieces.where({ rec: r.id! }).delete()
    await db.recordings.where({ project: p.id! }).delete()
    const kept = new Set((await db.projects.toArray()).flatMap((x) => x.audio))
    await db.blobs.bulkDelete(p.audio.filter((a) => !kept.has(a)))
  })
}
