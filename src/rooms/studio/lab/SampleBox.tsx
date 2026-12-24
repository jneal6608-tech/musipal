import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { getAudioContext } from '../../../audio/engine'
import { detectBpm, mono } from '../../../audio/tempo'
import { db, getBlob } from '../../../db/db'
import { NumberField } from '../../../ui/NumberField'
import type { LabPlayer } from './engine'
import { editTrack, type Project, type Sample, type Track } from './project'
import type { Edit } from './store'

/** Pick a sound from a file, the vault or a take. It is copied, so the original is never touched. */
export function SamplePicker({ onPick, label = 'Add a sound of yours' }: { onPick: (s: Sample) => void; label?: string }) {
  const [err, setErr] = useState('')
  const vault = useLiveQuery(async () => (await db.vault.orderBy('createdAt').reverse().toArray()).filter((v) => v.audioId), [], [])
  const takes = useLiveQuery(() => db.takes.orderBy('createdAt').reverse().limit(30).toArray(), [], [])
  async function use(blob: Blob | undefined, name: string) {
    setErr('')
    try {
      if (!blob) throw new Error()
      const buf = await getAudioContext().decodeAudioData(await blob.arrayBuffer())
      const audioId = (await db.blobs.add({ blob })) as number
      onPick({ audioId, name, start: 0, end: buf.duration, pitch: 0, bpm: null })
    } catch {
      setErr("Chrome couldn't open that sound. WAV and MP3 files work best.")
    }
  }
  return (
    <div className="row">
      <label className="small-text">
        {label}{' '}
        <input
          type="file"
          accept="audio/*"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void use(f, f.name.replace(/\.[^.]+$/, ''))
            e.target.value = ''
          }}
        />
      </label>
      {(vault.length > 0 || takes.length > 0) && (
        <select
          value=""
          aria-label="Or from MusicPal"
          onChange={async (e) => {
            const [kind, id] = e.target.value.split(':')
            const v = kind === 'v' ? vault.find((x) => x.id === Number(id)) : undefined
            const t = kind === 't' ? takes.find((x) => x.id === Number(id)) : undefined
            const audioId = v?.audioId ?? t?.audioId
            if (audioId) await use(await getBlob(audioId), v?.title ?? t!.drill)
          }}
        >
          <option value="">or from your vault and takes…</option>
          {vault.map((v) => (
            <option key={`v${v.id}`} value={`v:${v.id}`}>
              ⭐ {v.title}
            </option>
          ))}
          {takes.map((t) => (
            <option key={`t${t.id}`} value={`t:${t.id}`}>
              🎞️ {t.drill}, {new Date(t.createdAt).toLocaleDateString()}
            </option>
          ))}
        </select>
      )}
      {err && <span className="bad small-text">{err}</span>}
    </div>
  )
}

/** Trim, tune and tempo-match one sample. */
export function SampleBox({ project, track, edit, player, ready }: { project: Project; track: Track; edit: Edit; player: LabPlayer; ready: number }) {
  const s = track.sample!
  const buf = player.buffer(s.audioId)
  const wave = useMemo(() => {
    if (!buf) return ''
    const d = buf.getChannelData(0)
    const N = 300
    const step = Math.max(1, Math.floor(d.length / N))
    let path = ''
    for (let i = 0; i < N; i++) {
      let hi = 0
      for (let k = i * step; k < Math.min(d.length, (i + 1) * step); k += 4) hi = Math.max(hi, Math.abs(d[k]))
      path += `M${i * 2} ${30 - hi * 28}V${30 + hi * 28}`
    }
    return path
    // `ready` changes once the sound has been decoded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buf, ready])
  const set = (part: Partial<Sample>, tag = 'sample') => edit((p) => editTrack(p, track.id, { sample: { ...s, ...part } }), tag)
  const dur = buf?.duration ?? s.end
  return (
    <div className="sample-box">
      <svg viewBox="0 0 600 60" preserveAspectRatio="none" role="img" aria-label="Shape of the sound">
        <path d={wave} stroke="var(--accent)" strokeWidth={1.4} />
        <rect x={0} width={(s.start / dur) * 600} height={60} fill="var(--bg)" opacity={0.75} />
        <rect x={(s.end / dur) * 600} width={600 - (s.end / dur) * 600} height={60} fill="var(--bg)" opacity={0.75} />
      </svg>
      <div className="row small-text">
        <label>
          Start <input type="range" min={0} max={dur} step={0.005} value={s.start} onChange={(e) => set({ start: Math.min(Number(e.target.value), s.end - 0.02) })} /> {s.start.toFixed(2)}s
        </label>
        <label>
          End <input type="range" min={0} max={dur} step={0.005} value={s.end} onChange={(e) => set({ end: Math.max(Number(e.target.value), s.start + 0.02) })} /> {s.end.toFixed(2)}s
        </label>
        <label>
          Pitch <input type="range" min={-12} max={12} step={1} value={s.pitch} onChange={(e) => set({ pitch: Number(e.target.value) })} /> {s.pitch > 0 ? '+' : ''}
          {s.pitch}
        </label>
        <button type="button" className="small" onClick={() => player.tap(track.id, { s: 0, v: 0.8 })}>
          ▶ Hear it
        </button>
      </div>
      <div className="row small-text">
        <label>
          <input
            type="checkbox"
            checked={s.bpm !== null}
            onChange={(e) => set({ bpm: e.target.checked ? (buf && buf.duration > 3 ? detectBpm(mono(buf), buf.sampleRate).bpm : project.bpm) : null })}
          />{' '}
          It's a loop: match it to {project.bpm} BPM
        </label>
        {s.bpm !== null && (
          <label>
            The loop's own BPM <NumberField value={s.bpm} min={40} max={220} decimals width="5.5rem" onCommit={(bpm) => set({ bpm })} />
          </label>
        )}
        <span className="muted">Speed and pitch move together, like a record player.</span>
      </div>
    </div>
  )
}
