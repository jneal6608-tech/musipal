import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { deleteProject } from '../rooms/studio/lab/store'
import { openProjectFile, projectToFile } from '../rooms/studio/lab/file'
import { audioOf, newProject, newTrack, readProject, upgrade, type Project } from '../rooms/studio/lab/project'
import { countHere, countIn, describe as inWords, makeBackup, markBackedUp, openBackup, restoreBackup } from './backup'
import { safeName } from './pack'
import { crc32, unzip, zip } from './zip'

const bytes = async (b: Blob | undefined) => [...new Uint8Array(await b!.arrayBuffer())]
const sound = (...d: number[]) => new Blob([new Uint8Array(d)], { type: 'audio/wav' })
const sampleTrack = (audioId: number) => newTrack('sample', 'Mine', { sample: { audioId, name: 'x', start: 0, end: 1, pitch: 2, bpm: null } })
const addProject = async (p: Project) => ({ ...p, id: (await db.projects.add(p)) as number })
/** Everything saved, with sounds as bytes, so two moments can be compared. */
async function dump() {
  const out: Record<string, unknown> = {}
  for (const t of db.tables) out[t.name] = t.name === 'blobs' ? await Promise.all((await db.blobs.toArray()).map(async (r) => [r.id, r.blob.type, await bytes(r.blob)])) : await t.toArray()
  return out
}
/** Change one byte near the first place `needle` appears. */
async function damage(b: Blob, needle: number[]): Promise<Blob> {
  const d = new Uint8Array(await b.arrayBuffer())
  const at = d.findIndex((_, i) => needle.every((n, k) => d[i + k] === n))
  expect(at).toBeGreaterThan(0)
  d[at] ^= 1
  return new Blob([d])
}
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('zip', () => {
  it('matches the standard checksum', async () => {
    expect(await crc32(new Blob(['123456789']))).toBe(0xcbf43926)
  })
  it('gives back what went in, including empty files and accents', async () => {
    const z = await unzip(await zip([{ name: 'a.txt', data: new Blob(['hello']) }, { name: 'é/ü.bin', data: sound(0, 255, 7) }, { name: 'empty', data: new Blob([]) }]))
    expect([...z.keys()]).toEqual(['a.txt', 'é/ü.bin', 'empty'])
    expect(await z.get('a.txt')!.data.text()).toBe('hello')
    expect(await bytes(z.get('é/ü.bin')!.data)).toEqual([0, 255, 7])
    expect(z.get('empty')!.data.size).toBe(0)
  })
  it('refuses a file that was cut short', async () => {
    const z = await zip([{ name: 'a', data: new Blob(['x'.repeat(500)]) }])
    await expect(unzip(z.slice(0, 300))).rejects.toThrow('damaged')
    await expect(unzip(z.slice(100))).rejects.toThrow()
    await expect(unzip(new Blob(['no']))).rejects.toThrow()
  })
})

describe('project files', () => {
  it('saves a project from before vocals existed, straight from the list', async () => {
    const { regions: _r, auto: _a, temp: _t, ...old } = newProject('Old beat')
    const saved = await addProject(old as Project)
    const id = await openProjectFile((await projectToFile(saved)).file)
    expect((await db.projects.get(id))!.name).toBe('Old beat')
  })
  it('a project with a lost sound can be saved and opened again and again', async () => {
    let p = await addProject({ ...newProject('Holes'), tracks: [sampleTrack(999)], audio: [999] })
    for (let i = 0; i < 2; i++) {
      const { file, lost } = await projectToFile(p)
      expect(lost).toBe(1)
      const id = await openProjectFile(file)
      p = { ...(await db.projects.get(id))!, id }
      expect(p.tracks[0].sample!.audioId).toBe(-1)
    }
  })
  it('delete a project, open its file, and get the same project with the same sounds', async () => {
    const audioId = (await db.blobs.add({ blob: sound(1, 2, 3, 4) })) as number
    const unused = (await db.blobs.add({ blob: sound(9) })) as number
    const p = newProject('My beat')
    const saved = await addProject({ ...p, tracks: [...p.tracks, sampleTrack(audioId)], audio: [audioId, unused] })
    const { file, lost } = await projectToFile(saved)
    expect(lost).toBe(0)
    await deleteProject(saved)
    expect([await db.projects.count(), await db.blobs.count()]).toEqual([0, 0])
    // Another sound takes a number first, so the old numbers can't be relied on.
    await db.blobs.bulkAdd([{ id: audioId, blob: sound(66) }])

    const back = (await db.projects.get(await openProjectFile(file)))!
    const now = back.tracks[3].sample!.audioId
    expect(now).not.toBe(audioId)
    expect(await bytes((await db.blobs.get(now))!.blob)).toEqual([1, 2, 3, 4])
    expect((await db.blobs.get(now))!.blob.type).toBe('audio/wav')
    expect(back.audio).toEqual([now])
    const plain = (x: Project) => ({ ...x, id: 0, updatedAt: 0, audio: [], tracks: x.tracks.map((t) => ({ ...t, sample: t.sample && { ...t.sample, audioId: 0 } })) })
    expect(plain(back)).toEqual(plain(saved))
  })
  it('opening a file never replaces a project that is already here', async () => {
    const p = await addProject(newProject('Same name'))
    await openProjectFile((await projectToFile(p)).file)
    expect(await db.projects.count()).toBe(2)
    expect(await db.projects.get(p.id)).toEqual(p)
  })
  it('a lost sound is reported, and never swapped for a different one', async () => {
    const p = { ...newProject('x'), tracks: [sampleTrack(500)], audio: [500] }
    const { file, lost } = await projectToFile(p)
    expect(lost).toBe(1)
    const back = (await db.projects.get(await openProjectFile(file)))!
    expect(back.tracks[0].sample!.audioId).toBe(-1)
  })
  it('a damaged sound or the wrong kind of file changes nothing', async () => {
    const audioId = (await db.blobs.add({ blob: sound(11, 22, 33, 44, 55) })) as number
    const { file } = await projectToFile({ ...newProject('x'), tracks: [sampleTrack(audioId)], audio: [audioId] })
    const before = await dump()
    await expect(openProjectFile(await damage(file, [11, 22, 33, 44, 55]))).rejects.toThrow('damaged')
    await expect(openProjectFile((await makeBackup()).file)).rejects.toThrow('Restore it in Settings')
    await expect(openProjectFile(new Blob(['just some text, nothing to do with music']))).rejects.toThrow("isn't a MusicPal file")
    await expect(openBackup(file)).rejects.toThrow('Production lab')
    expect(await dump()).toEqual(before)
  })
  it('checks that a project makes sense before opening it', () => {
    const p = newProject('x')
    expect(readProject(p)).toEqual(p)
    for (const bad of [null, 'x', {}, { ...p, patterns: [] }, { ...p, bpm: 0 }, { ...p, patterns: [{ ...p.patterns[0], bars: 1e9 }] }, { ...p, tracks: [{ id: 'a', name: 'a', kind: 'sample' }] }]) expect(readProject(bad)).toBeNull()
  })
  it('opens projects from before a setting existed, and leaves complete ones alone', () => {
    const p = { ...newProject('x'), id: 4 }
    expect(upgrade(p)).toEqual(p)
    const { reverb: _r, solo: _s, ...oldTrack } = p.tracks[0]
    const { limiter: _l, swing: _w, ...old } = p
    expect(upgrade({ ...old, tracks: [oldTrack, p.tracks[1], p.tracks[2]] } as Project)).toEqual(p)
  })
  it('lists each sound once', () => {
    expect(audioOf({ ...newProject('x'), tracks: [sampleTrack(3), sampleTrack(3), sampleTrack(5)] })).toEqual([3, 5])
  })
  it('always has a usable file name', () => {
    expect(safeName('Late / night: 2', 'beat')).toBe('Late  night 2')
    expect(safeName('🔥🔥', 'beat')).toBe('beat')
  })
})

describe('backup', () => {
  async function fill() {
    const a = (await db.blobs.add({ blob: sound(1, 2, 3) })) as number
    const b = (await db.blobs.add({ blob: new Blob([new Uint8Array([4, 5, 6, 7, 8])], { type: 'audio/webm;codecs=opus' }) })) as number
    await db.takes.add({ createdAt: 1, room: 'booth', drill: 'verse', durationMs: 9, mimeType: 'audio/webm', sizeBytes: 5, audioId: b, latencyMs: null })
    await db.vault.add({ createdAt: 2, kind: 'loop', title: 'Loop', audioId: a, feelings: ['calm'] })
    await db.drafts.add({ title: 'Café', text: 'one\ntwo', createdAt: 1, updatedAt: 2, versions: [{ at: 1, text: 'one' }], bannedWords: [] })
    await db.projects.add({ ...newProject('Beat'), tracks: [sampleTrack(a)], audio: [a] })
    await db.kv.bulkPut([{ key: 'feelings', value: ['calm'] }, { key: 'latency', value: { offsetMs: 40 } }])
    await db.lessons.put({ id: 'studio.lab', doneAt: 5 })
  }
  it('restores everything exactly after the data is wiped', async () => {
    await fill()
    const before = await dump()
    const { file } = await makeBackup()
    await Promise.all(db.tables.map((t) => t.clear()))
    await restoreBackup(await openBackup(file))
    // Calibration belongs to the computer, so a wiped or new one has to calibrate again.
    expect(await dump()).toEqual({ ...before, kv: [{ key: 'feelings', value: ['calm'] }] })
    // New items must not land on a restored number.
    const next = (await db.blobs.add({ blob: sound(0) })) as number
    expect((before.blobs as [number][]).map((r) => r[0])).not.toContain(next)
  })
  it("replaces what was here, but keeps this computer's calibration and backup date", async () => {
    await fill()
    const { file } = await makeBackup()
    await db.drafts.add({ title: 'Later', text: '', createdAt: 3, updatedAt: 3, versions: [], bannedWords: [] })
    await db.kv.put({ key: 'latency', value: { offsetMs: 77 } })
    await markBackedUp(123)
    await restoreBackup(await openBackup(file))
    expect((await db.drafts.toArray()).map((d) => d.title)).toEqual(['Café'])
    expect((await db.kv.get('latency'))!.value).toEqual({ offsetMs: 77 })
    expect((await db.kv.get('lastBackup'))!.value).toBe(123)
  })
  it('never says nothing is saved when something is', async () => {
    expect(inWords(await countHere())).toBe('nothing saved yet')
    await db.kv.put({ key: 'latency', value: { offsetMs: 1 } })
    expect(inWords(await countHere())).toBe('nothing saved yet')
    await db.notebook.add({ at: 1, kind: 'zoom', texts: ['a'] })
    expect(inWords(await countHere())).toBe('1 notebook entry')
    await db.kv.put({ key: 'writing.zoom', value: {} })
    expect(inWords(await countHere())).toBe('1 notebook entry, 1 other saved item')
    expect(inWords(countIn(await openBackup((await makeBackup()).file)))).toBe('1 notebook entry, 1 other saved item')
  })
  it('a damaged backup leaves everything as it was', async () => {
    await fill()
    const { file } = await makeBackup()
    const before = await dump()
    await expect(openBackup(file).then(() => damage(file, [4, 5, 6, 7, 8])).then(openBackup).then((b) => restoreBackup(b))).rejects.toThrow('Nothing was changed')
    expect(await dump()).toEqual(before)
  })
  it('if saving fails half-way, everything stays as it was', async () => {
    await fill()
    const b = await openBackup((await makeBackup()).file)
    // Two rows with the same number can't both be saved.
    b.data.tables.wordplay = [{ id: 1, kind: 'forge' }, { id: 1, kind: 'forge' }]
    const before = await dump()
    await expect(restoreBackup(b)).rejects.toThrow()
    expect(await dump()).toEqual(before)
  })
  it('refuses a backup from a newer MusicPal', async () => {
    const real = db.verno
    const b = await makeBackup()
    const d = new Uint8Array(await b.file.arrayBuffer())
    expect(new TextDecoder().decode(d)).toContain(`"db":${real}`)
    await fill()
    expect((await countHere()).takes).toBe(1)
    const { pack } = await import('./pack')
    await expect(openBackup((await pack('backup', { db: real + 1, tables: {} }, [])).file)).rejects.toThrow('newer MusicPal')
  })
})
