import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { countHere, countIn, describe, lastBackup, makeBackup, markBackedUp, openBackup, restoreBackup, type Backup } from '../../files/backup'
import { Term } from '../lessons/Term'
import { downloadBlob, formatBytes } from '../recorder/takes'

const RESTORED = 'musicpal.restored'
const day = (t: number) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })

/** Everything on this device in one file, and back again. */
export function BackupCard() {
  const last = useLiveQuery(lastBackup, [])
  const here = useLiveQuery(countHere, [])
  const [busy, setBusy] = useState<{ what: string; share: number } | null>(null)
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(() => (sessionStorage.getItem(RESTORED) ? { text: 'Restored. Everything from the backup is here.' } : null))
  useEffect(() => sessionStorage.removeItem(RESTORED), [])
  const [found, setFound] = useState<Backup | null>(null)

  async function run(what: string, job: (progress: (share: number) => void) => Promise<{ text: string; bad?: boolean } | null>) {
    setBusy({ what, share: 0 })
    setNote(null)
    try {
      setNote(await job((share) => setBusy({ what, share })))
    } catch (e) {
      const full = e instanceof Error && /quota/i.test(`${e.name} ${e.message}`)
      setNote({ bad: true, text: full ? 'There is not enough free space on this computer. Nothing was changed.' : e instanceof Error ? e.message : String(e) })
    }
    setBusy(null)
  }
  const save = () =>
    run('Backing up', async (p) => {
      const at = Date.now()
      const { file, lost } = await makeBackup(p)
      const d = new Date(at)
      const stamp = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
      downloadBlob(file, `MusicPal backup ${stamp}.musicpal`)
      await markBackedUp(at)
      if (lost) return { bad: true, text: `The backup was made, but ${lost} ${lost === 1 ? 'sound' : 'sounds'} couldn't be read from this computer and ${lost === 1 ? "isn't" : "aren't"} in it.` }
      return { text: `Sent to your Downloads folder (${formatBytes(file.size)}). Now copy it to Google Drive or a USB stick.` }
    })

  return (
    <div className="card" id="backup">
      <h2>
        <Term id="backup">Backup</Term>
      </h2>
      <p>
        Your work lives only inside Chrome on this computer. Clearing Chrome's data erases it. A backup puts all of it in one file: lab projects, takes, vault, drafts, beats and
        progress.
      </p>
      <p>
        Last backup: {last === undefined ? '…' : last ? <strong>{day(last)}</strong> : <span className="warn">never</span>}
        {here && <span className="muted small-text"> · On this computer now: {describe(here)}</span>}
      </p>
      <div className="row">
        <button type="button" className="primary" disabled={!!busy} onClick={save}>
          Back up everything
        </button>
        <label className="small-text">
          Restore from a backup{' '}
          <input
            type="file"
            accept=".musicpal"
            disabled={!!busy}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              setFound(null)
              if (f)
                void run('Opening', async () => {
                  setFound(await openBackup(f))
                  return null
                })
            }}
          />
        </label>
        {busy && (
          <span className="muted small-text" role="status">
            {busy.what}… {busy.share > 0 && `${Math.round(busy.share * 100)}%`}
          </span>
        )}
      </div>
      {found && here && (
        <div className="lens-block">
          <p>
            <strong>Backup from {day(found.savedAt)}:</strong> {describe(countIn(found))}.
          </p>
          <p className="warn">
            Restoring replaces everything here now ({describe(here)}). To keep any of that, press Back up everything first.
          </p>
          <div className="row">
            <button
              type="button"
              className="danger"
              disabled={!!busy}
              onClick={() => {
                if (!confirm('Replace everything in MusicPal on this computer with this backup? This cannot be undone.')) return
                void run('Restoring', async (p) => {
                  await restoreBackup(found, p)
                  // Start fresh, so nothing on screen still remembers what was here before.
                  sessionStorage.setItem(RESTORED, '1')
                  location.reload()
                  return null
                })
              }}
            >
              Replace with this backup
            </button>
            <button type="button" disabled={!!busy} onClick={() => setFound(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {note && <p className={note.bad ? 'bad' : ''}>{note.text}</p>}
      <p className="muted small-text" style={{ marginTop: '0.75rem' }}>
        Resetting a Chromebook empties Downloads too, so keep the file somewhere else. Calibration isn't included, because every computer has its own delay.
      </p>
    </div>
  )
}
