import { useState } from 'react'
import { Link } from 'react-router'
import { audioBufferToWav } from '../../../audio/wav'
import { db, requestPersistentStorage } from '../../../db/db'
import { safeName } from '../../../files/pack'
import { downloadBlob, formatBytes } from '../../../shell/recorder/takes'
import { BlobAudio } from '../../../shell/recorder/BlobAudio'
import { Term } from '../../../shell/lessons/Term'
import { FeelingTags } from '../../../shell/vault/FeelingTags'
import { addVaultItem } from '../../../shell/vault/vault'
import { renderProject } from './engine'
import { SaveFile } from './SaveFile'
import { isEmpty, secondsOf, timeline, type Pattern, type Project } from './project'

/** Turn the beat into a WAV file: download it, rap over it, or keep it. */
export function ExportPanel({ project, pattern }: { project: Project; pattern: Pattern }) {
  const [what, setWhat] = useState<'song' | 'pattern'>('song')
  const [busy, setBusy] = useState<number | null>(null)
  const [out, setOut] = useState<{ blob: Blob; of: Project; name: string; looped: boolean } | null>(null)
  const [did, setDid] = useState<string[]>([])
  const [tags, setTags] = useState<string[]>([])
  const [err, setErr] = useState('')
  const t = timeline(project, what === 'song' ? 'song' : { pattern: pattern.id })
  const secs = secondsOf(project, t)
  const done = (x: string) => setDid((d) => [...d, x])

  async function go() {
    setBusy(0)
    setErr('')
    setOut(null)
    setDid([])
    try {
      const looped = what === 'pattern'
      const buf = await renderProject(project, looped ? { pattern: pattern.id } : 'song', looped, setBusy)
      setOut({ blob: audioBufferToWav(buf), of: project, name: looped ? `${project.name} (${pattern.name})` : project.name, looped })
    } catch (e) {
      setErr(`The export didn't work: ${e instanceof Error ? e.message : String(e)}`)
    }
    setBusy(null)
  }
  return (
    <>
      <div className="row">
        <label>
          <input type="radio" checked={what === 'song'} onChange={() => setWhat('song')} /> The whole song
        </label>
        <label>
          <input type="radio" checked={what === 'pattern'} onChange={() => setWhat('pattern')} /> Only pattern {pattern.name}, as a loop
        </label>
        <button type="button" className="primary" disabled={busy !== null || isEmpty(project) || secs === 0} onClick={go}>
          {busy === null ? 'Export' : `Exporting ${Math.round(busy * 100)}%`}
        </button>
        <span className="muted small-text">{isEmpty(project) ? 'Nothing to export yet. Put some sounds in first.' : `${Math.round(secs)} seconds. Muted tracks are left out.`}</span>
      </div>
      {err && <p className="bad">{err}</p>}
      {out && (
        <div className="lens-block">
          <BlobAudio blob={out.blob} />
          {out.of !== project && <p className="small-text warn">You've changed the beat since this export. Export again to include that.</p>}
          <div className="row" style={{ marginTop: '0.6rem' }}>
            <button type="button" onClick={() => downloadBlob(out.blob, `${safeName(out.name, 'beat')}.wav`)}>
              Download WAV ({formatBytes(out.blob.size)})
            </button>
            <button
              type="button"
              disabled={did.includes('booth')}
              onClick={async () => {
                const audioId = (await db.blobs.add({ blob: out.blob })) as number
                // The lab knows the exact tempo and that bar 1 is at the very start, so nothing needs guessing.
                const id = await db.beats.add({ at: Date.now(), name: out.name, audioId, bpm: out.of.bpm, downbeat: 0 })
                const setup = ((await db.kv.get('boothSetup'))?.value as object | undefined) ?? {}
                await db.kv.put({ key: 'boothSetup', value: { ...setup, beat: `user:${id}`, bpm: out.of.bpm } })
                requestPersistentStorage().catch(() => {})
                done('booth')
              }}
            >
              {did.includes('booth') ? '✓ In the Booth' : '🎤 Rap over it in the Booth'}
            </button>
            {did.includes('booth') && <Link to="/room/booth/verse">Open the Booth →</Link>}
          </div>
          <div className="row" style={{ marginTop: '0.6rem' }}>
            <FeelingTags value={tags} onChange={setTags} />
            <button
              type="button"
              disabled={did.includes('vault')}
              onClick={async () => {
                await addVaultItem({ kind: 'loop', title: out.name, audio: out.blob, fileName: `${out.name}.wav`, feelings: tags, source: 'Production lab' })
                done('vault')
              }}
            >
              {did.includes('vault') ? '✓ In your vault' : '⭐ Keep it in the vault'}
            </button>
            {did.includes('vault') && <Link to="/room/studio/mix-doctor">Measure it with the Mix doctor →</Link>}
          </div>
        </div>
      )}
      <div className="lens-block" style={{ marginTop: '1.25rem' }}>
        <h3>Save the project itself</h3>
        <p className="small-text">
          A WAV is the finished sound. A <Term id="project-file">project file</Term> holds every track, note and sound, so you can keep working on it here or on another
          computer. Open it again from the list of beats.
        </p>
        <SaveFile project={project} />
      </div>
    </>
  )
}
