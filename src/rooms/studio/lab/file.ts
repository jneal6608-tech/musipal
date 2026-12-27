import { db, requestPersistentStorage } from '../../../db/db'
import { pack, safeName, unpack, type Progress } from '../../../files/pack'
import { downloadBlob } from '../../../shell/recorder/takes'
import { audioOf, mapAudio, readProject, upgrade, type Project } from './project'

/** One project and every sound it uses, as a single file. */
export async function projectToFile(saved: Project, onProgress?: Progress): Promise<{ file: Blob; lost: number }> {
  // Straight from the list, an older project doesn't have the newer fields yet.
  const p = upgrade(saved)
  const ids = audioOf(p)
  const rows = (await db.blobs.bulkGet(ids)).filter((r) => r !== undefined)
  const { id: _here, ...data } = p
  const r = await pack('project', { ...data, audio: ids }, rows, onProgress)
  return { file: r.file, lost: ids.length - rows.length + r.lost }
}

export async function saveProjectFile(p: Project, onProgress?: Progress): Promise<{ lost: number }> {
  const { file, lost } = await projectToFile(p, onProgress)
  downloadBlob(file, `${safeName(p.name, 'beat')}.musicpal`)
  return { lost }
}

/** Always opens as a new project, so it can never overwrite one that's already here. */
export async function openProjectFile(file: Blob): Promise<number> {
  const x = await unpack<unknown>(file, 'project')
  const p = readProject(x.data)
  if (!p) throw new Error('The project in this file is damaged.')
  await x.verify()
  const id = await db.transaction('rw', db.projects, db.blobs, async () => {
    // Sounds get new numbers here, because the old numbers may already belong to other sounds.
    const now = new Map<number, number>()
    for (const a of x.audio) now.set(a.id, (await db.blobs.add({ blob: a.blob })) as number)
    // -1 matches nothing, so a sound that was already lost stays silent.
    return (await db.projects.add({ ...mapAudio(p, (old) => now.get(old) ?? -1), audio: [...now.values()], updatedAt: Date.now() })) as number
  })
  requestPersistentStorage().catch(() => {})
  return id
}
