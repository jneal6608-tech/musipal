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
import { exportStems, stemTracks } from './bounce'
import { renderProject } from './engine'
import { songSlots, stepOf } from './regions'
import { SaveFile } from './SaveFile'
import { isEmpty, secondsOf, timeline, type Pattern, type Project } from './project'

type What = 'song' | 'beat' | 'vocals' | 'zip' | 'pattern'
const NAMES = { song: 'Full song', beat: 'Instrumental', vocals: 'Vocals only', zip: 'All tracks', pattern: '' }

/** Turn the beat into a WAV file: download it, rap over it, or keep it. */
export function ExportPanel({ project, pattern }: { project: Project; pattern: Pattern }) {
  const [what, setWhat] = useState<What>('song')
  const [busy, setBusy] = useState<number | null>(null)
  const [out, setOut] = useState<{ blob: Blob; of: Project; name: string; file: string; zip?: { names: string[]; turnedDown: number } } | null>(null)
  const [did, setDid] = useState<string[]>([])
  const [tags, setTags] = useState<string[]>([])
  const [err, setErr] = useState('')
  const secs = what === 'pattern' ? secondsOf(project, timeline(project, { pattern: pattern.id })) : songSlots(project) * stepOf(project)
  const done = (x: string) => setDid((d) => [...d, x])
  const vocals = project.tracks.filter((t) => t.kind === 'vocal')
  const beats = project.tracks.filter((t) => t.kind !== 'vocal')
  const none = isEmpty(project) || secs === 0 || (what === 'vocals' && !project.regions.length) || (what === 'zip' && !stemTracks(project).length)

  async function go() {
    setBusy(0)
    setErr('')
    setOut(null)
    setDid([])
    const label = what === 'pattern' ? `Pattern ${pattern.name}` : NAMES[what]
    const name = `${project.name} (${label})`
    const file = `${safeName(project.name, 'Beat')} - ${safeName(label, 'Song')} - ${project.bpm} BPM`
    try {
      if (what === 'zip') {
        const { zip, ...info } = await exportStems(project, setBusy)
        setOut({ blob: zip, of: project, name, file: `${file}.zip`, zip: info })
      } else {
        const only = what === 'beat' ? beats : what === 'vocals' ? vocals : null
        const buf = await renderProject(project, what === 'pattern' ? { pattern: pattern.id } : 'song', { loop: what === 'pattern', only: only?.map((t) => t.id), finish: true, onProgress: setBusy })
        setOut({ blob: audioBufferToWav(buf), of: project, name: what === 'song' ? project.name : name, file: `${file}.wav` })
      }
    } catch (e) {
      setErr(`The export didn't work: ${e instanceof Error ? e.message : String(e)}`)
    }
    setBusy(null)
  }
  return (
    <>
      <div className="row">
        {(['song', 'beat', 'vocals', 'zip', 'pattern'] as const).map((w) => (
          <label key={w}>
            <input type="radio" checked={what === w} onChange={() => setWhat(w)} />{' '}
            {w === 'pattern' ? `Only pattern ${pattern.name}, as a loop` : w === 'zip' ? <><Term id="stem">Every track as its own file</Term></> : w === 'beat' ? <><Term id="instrumental">Instrumental</Term></> : NAMES[w]}
          </label>
        ))}
        <button type="button" className="primary" disabled={busy !== null || none} onClick={go}>
          {busy === null ? 'Export' : `Exporting ${Math.round(busy * 100)}%`}
        </button>
        <span className="muted small-text">{none ? 'Nothing to export yet. Put some sounds in first.' : `${Math.round(secs)} seconds. Muted tracks are left out.`}</span>
      </div>
      <p className="small-text muted">
        Song files all start together and are the same length, so they line up in any other program.{what === 'zip' && ' These files skip the limiter, so they stay clean for mixing somewhere else.'}
      </p>
      {err && <p className="bad">{err}</p>}
      {out && (
        <div className="lens-block">
          {out.zip ? (
            <>
              <ul className="small-text">
                {out.zip.names.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
              {out.zip.turnedDown > 0 && <p className="small-text">One of them was too loud to fit in a file, so all of them were turned down by the same {out.zip.turnedDown.toFixed(1)} dB. The balance is unchanged.</p>}
            </>
          ) : (
            <BlobAudio blob={out.blob} />
          )}
          {out.of !== project && <p className="small-text warn">You've changed the beat since this export. Export again to include that.</p>}
          <div className="row" style={{ marginTop: '0.6rem' }}>
            <button type="button" onClick={() => downloadBlob(out.blob, out.file)}>
              Download {out.zip ? 'the zip' : 'WAV'} ({formatBytes(out.blob.size)})
            </button>
            {!out.zip && <button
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
            </button>}
            {did.includes('booth') && <Link to="/room/booth/verse">Open the Booth →</Link>}
          </div>
          {!out.zip && <div className="row" style={{ marginTop: '0.6rem' }}>
            <FeelingTags value={tags} onChange={setTags} />
            <button
              type="button"
              disabled={did.includes('vault')}
              onClick={async () => {
                await addVaultItem({ kind: 'loop', title: out.name, audio: out.blob, fileName: out.file, feelings: tags, source: 'Production lab' })
                done('vault')
              }}
            >
              {did.includes('vault') ? '✓ In your vault' : '⭐ Keep it in the vault'}
            </button>
            {did.includes('vault') && <Link to="/room/studio/mix-doctor">Measure it with the Mix doctor →</Link>}
          </div>}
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
