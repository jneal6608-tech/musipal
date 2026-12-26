import { db, requestPersistentStorage, type KV, type StoredBlob } from '../db/db'
import { pack, unpack, type Progress, type Unpacked } from './pack'

/**
 * Backup and restore of everything MusicPal saves. It loops over every table in the
 * database, so anything added to MusicPal later is backed up without changes here.
 */
interface BackupData {
  /** Which version of the database it came from. */
  db: number
  tables: Record<string, unknown[]>
}
export type Backup = Unpacked<BackupData>

/** Pieces of a recording that hasn't been finished. They only make sense on the computer that made them. */
const UNFINISHED = ['recordings', 'pieces']

const LAST = 'lastBackup'
/** Facts about this computer, not about the user's work: headphone delay and downloaded speech models. */
const DEVICE = ['latency', 'asr', LAST]

export const lastBackup = async (): Promise<number | null> => ((await db.kv.get(LAST))?.value as number | undefined) ?? null
export const markBackedUp = (at: number) => db.kv.put({ key: LAST, value: at })

export async function makeBackup(onProgress?: Progress): Promise<{ file: Blob; lost: number }> {
  const tables: BackupData['tables'] = {}
  let blobs: StoredBlob[] = []
  // One transaction, so everything comes from the same moment.
  await db.transaction('r', db.tables, async () => {
    for (const t of db.tables) {
      if (UNFINISHED.includes(t.name)) continue
      if (t.name === 'blobs') blobs = await db.blobs.toArray()
      else tables[t.name] = await t.toArray()
    }
  })
  tables.kv = (tables.kv as KV[]).filter((r) => !DEVICE.includes(r.key))
  return pack<BackupData>('backup', { db: db.verno, tables }, blobs, onProgress)
}

export async function openBackup(file: Blob): Promise<Backup> {
  const b = await unpack<BackupData>(file, 'backup')
  if (b.data.db > db.verno) throw new Error('That backup was made by a newer MusicPal. Update this one first, then try again.')
  if (!b.data.tables || Object.values(b.data.tables).some((r) => !Array.isArray(r))) throw new Error('This backup is damaged.')
  return b
}

/** Replaces everything here with the backup. All or nothing: if any part fails, what was here stays. */
export async function restoreBackup(b: Backup, onProgress?: Progress): Promise<void> {
  await b.verify(onProgress)
  await db.transaction('rw', db.tables, async () => {
    const keep = (await db.kv.bulkGet(DEVICE)).filter((r) => r !== undefined)
    for (const t of db.tables) {
      await t.clear()
      if (t.name === 'blobs') await db.blobs.bulkAdd(b.audio)
      else await t.bulkAdd(b.data.tables[t.name] ?? [])
    }
    await db.kv.bulkPut(keep)
  })
  requestPersistentStorage().catch(() => {})
}

export type Counts = Record<'projects' | 'takes' | 'vault' | 'drafts' | 'beats' | 'progress', number>
const COUNTED: { [K in keyof Counts]: [one: string, many: string] } = {
  projects: ['lab project', 'lab projects'],
  takes: ['take', 'takes'],
  vault: ['vault item', 'vault items'],
  drafts: ['draft', 'drafts'],
  beats: ['Booth beat', 'Booth beats'],
  progress: ['practice result', 'practice results'],
}
const keys = Object.keys(COUNTED) as (keyof Counts)[]
export const countHere = async (): Promise<Counts> => Object.fromEntries(await Promise.all(keys.map(async (k) => [k, await db[k].count()]))) as Counts
export const countIn = (b: Backup): Counts => Object.fromEntries(keys.map((k) => [k, b.data.tables[k]?.length ?? 0])) as Counts
export const describe = (c: Counts): string =>
  keys
    .filter((k) => c[k])
    .map((k) => `${c[k]} ${COUNTED[k][c[k] === 1 ? 0 : 1]}`)
    .join(', ') || 'nothing saved yet'
