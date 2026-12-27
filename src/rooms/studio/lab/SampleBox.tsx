import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Term } from '../../../shell/lessons/Term'
import { getAudioContext } from '../../../audio/engine'
import { detectBpm, mono } from '../../../audio/tempo'
import { db, getBlob } from '../../../db/db'
import { NumberField } from '../../../ui/NumberField'
import { cutPad, evenPads, MAX_PADS, removePad, setPad } from './chop'
import type { LabPlayer } from './engine'
import { Knob } from './Knob'
import { Learn } from './Learn'
import { clipOf, editTrack, type Project, type Sample, type Track } from './project'
import type { Edit } from './store'

/** Pick a sound from a file, the vault or a take. It is copied, so the original is never touched. */
export function SamplePicker({ onPick, label = 'Add a sound of yours', own = [] }: { onPick: (s: Sample) => void; label?: string; own?: { audioId: number; name: string }[] }) {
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
      {(vault.length > 0 || takes.length > 0 || own.length > 0) && (
        <select
          value=""
          aria-label="Or from MusicPal"
          onChange={async (e) => {
            const [kind, id] = e.target.value.split(':')
            const v = kind === 'v' ? vault.find((x) => x.id === Number(id)) : undefined
            const t = kind === 't' ? takes.find((x) => x.id === Number(id)) : undefined
            const o = kind === 'o' ? own.find((x) => x.audioId === Number(id)) : undefined
            const audioId = v?.audioId ?? t?.audioId ?? o?.audioId
            if (audioId) await use(await getBlob(audioId), v?.title ?? t?.drill ?? o!.name)
          }}
        >
          <option value="">or from your vault and takes…</option>
          {own.map((o) => (
            <option key={`o${o.audioId}`} value={`o:${o.audioId}`}>
              🎤 {o.name}
            </option>
          ))}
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
  const mode = s.mode ?? 'hit'
  const [pick, setPick] = useState(0)
  const pads = s.pads ?? []
  const pad = mode === 'pads' ? pads[pick] : undefined
  const x = (sec: number) => (sec / dur) * 600
  const written = mode === 'pads' && project.patterns.some((q) => clipOf(q, track.id).hits.some((h) => h.p !== undefined))
  return (
    <div className="sample-box">
      <div className="row small-text" role="radiogroup" aria-label="How it plays">
        {(
          [
            ['hit', 'One sound'],
            ['pads', 'Chop into pads'],
            ['keys', 'Play across the keys'],
          ] as const
        ).map(([m, name]) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} className={`small ${mode === m ? 'primary' : ''}`} onClick={() => set({ mode: m, ...(m === 'pads' && !pads.length ? { pads: [{ start: s.start, end: s.end }] } : {}) }, 'mode')}>
            {name}
          </button>
        ))}
        {mode === 'pads' && (
          <span className="muted">
            <Term id="chop">Click the picture</Term> to cut there.
          </span>
        )}
      </div>
      <svg
        viewBox="0 0 600 60"
        preserveAspectRatio="none"
        role="img"
        aria-label={mode === 'pads' ? `Shape of the sound, cut into ${pads.length} pads` : 'Shape of the sound'}
        style={mode === 'pads' ? { cursor: 'crosshair' } : undefined}
        onClick={(e) => {
          if (mode !== 'pads') return
          const r = e.currentTarget.getBoundingClientRect()
          edit((p) => cutPad(p, track.id, ((e.clientX - r.left) / r.width) * dur))
        }}
      >
        <path d={wave} stroke="var(--accent)" strokeWidth={1.4} />
        {mode === 'pads' ? (
          pads.map((q, i) => (
            <g key={i}>
              {i === pick && <rect x={x(q.start)} width={x(q.end - q.start)} height={60} fill="var(--accent)" opacity={0.25} />}
              <path d={`M${x(q.start)} 0V60M${x(q.end)} 0V60`} stroke="var(--accent-2)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
            </g>
          ))
        ) : (
          <>
            <rect x={0} width={x(s.start)} height={60} fill="var(--bg)" opacity={0.75} />
            <rect x={x(s.end)} width={600 - x(s.end)} height={60} fill="var(--bg)" opacity={0.75} />
          </>
        )}
        {mode === 'keys' && s.loop && <rect x={x(s.loop.start)} width={x(s.loop.end - s.loop.start)} height={60} fill="var(--accent-2)" opacity={0.25} />}
      </svg>
      {mode === 'pads' && (
        <>
          <div className="row small-text">
            {pads.map((_, i) => (
              <button
                key={i}
                type="button"
                className={`small ${i === pick ? 'primary' : ''}`}
                onClick={() => {
                  setPick(i)
                  void player.tap(track.id, { s: 0, v: 0.8, p: i })
                }}
              >
                ▶ {i + 1}
              </button>
            ))}
            <select value="" aria-label="Cut into equal parts" onChange={(e) => {
              const n = Number(e.target.value)
              if (!n || (written && !confirm('This replaces your pads. Hits you already placed will play the new ones.'))) return
              setPick(0)
              edit((p) => evenPads(p, track.id, n))
            }}>
              <option value="">Cut into equal parts…</option>
              {[2, 4, 8, MAX_PADS].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </div>
          {pad && (
            <div className="mixer fx-knobs">
              <Knob label="Start" value={pad.start} min={0} max={dur} step={0.005} reset={pad.start} show={`${pad.start.toFixed(2)}s`} onChange={(v) => edit((p) => setPad(p, track.id, pick, { start: Math.min(v, pad.end - 0.02) }), `pad${pick}s`)} />
              <Knob label="End" value={pad.end} min={0} max={dur} step={0.005} reset={pad.end} show={`${pad.end.toFixed(2)}s`} onChange={(v) => edit((p) => setPad(p, track.id, pick, { end: Math.max(v, pad.start + 0.02) }), `pad${pick}e`)} />
              <Knob label="Pitch" value={pad.pitch ?? 0} min={-12} max={12} step={1} reset={0} show={`${(pad.pitch ?? 0) > 0 ? '+' : ''}${pad.pitch ?? 0}`} onChange={(v) => edit((p) => setPad(p, track.id, pick, { pitch: v }), `pad${pick}p`)} />
              <div className="row small-text">
                <label>
                  <input type="checkbox" checked={!!pad.reverse} onChange={(e) => edit((p) => setPad(p, track.id, pick, { reverse: e.target.checked }))} /> Backwards
                </label>
                {pads.length > 1 && (
                  <button type="button" className="small danger" onClick={() => {
                    edit((p) => removePad(p, track.id, pick))
                    setPick(Math.max(0, pick - 1))
                  }}>
                    Remove pad {pick + 1}
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}
      {mode === 'keys' && (
        <div className="row small-text">
          <span className="muted">C4 plays it at its own pitch.</span>
          <label>
            <input type="checkbox" checked={!!s.loop} onChange={(e) => set({ loop: e.target.checked ? { start: s.start + (s.end - s.start) / 2, end: s.end } : null }, 'loop')} /> Repeat a part while the note is held
          </label>
          {s.loop && (
            <>
              <label>
                From <input type="range" aria-label="Repeat from" min={s.start} max={s.end} step={0.005} value={s.loop.start} onChange={(e) => set({ loop: { ...s.loop!, start: Math.min(Number(e.target.value), s.loop!.end - 0.01) } }, 'ls')} /> {s.loop.start.toFixed(2)}s
              </label>
              <label>
                to <input type="range" aria-label="Repeat to" min={s.start} max={s.end} step={0.005} value={s.loop.end} onChange={(e) => set({ loop: { ...s.loop!, end: Math.max(Number(e.target.value), s.loop!.start + 0.01) } }, 'le')} /> {s.loop.end.toFixed(2)}s
              </label>
            </>
          )}
        </div>
      )}
      <div className="row small-text">
        {mode !== 'pads' && (
          <>
        <label>
          Start <input type="range" min={0} max={dur} step={0.005} value={s.start} onChange={(e) => set({ start: Math.min(Number(e.target.value), s.end - 0.02) })} /> {s.start.toFixed(2)}s
        </label>
        <label>
          End <input type="range" min={0} max={dur} step={0.005} value={s.end} onChange={(e) => set({ end: Math.max(Number(e.target.value), s.start + 0.02) })} /> {s.end.toFixed(2)}s
        </label>
        <label>
          <input type="checkbox" checked={!!s.reverse} onChange={(e) => set({ reverse: e.target.checked }, 'rev')} /> Backwards
        </label>
          </>
        )}
        <label>
          {mode === 'pads' ? 'Pitch of every pad' : 'Pitch'} <input type="range" min={-12} max={12} step={1} value={s.pitch} onChange={(e) => set({ pitch: Number(e.target.value) })} /> {s.pitch > 0 ? '+' : ''}
          {s.pitch}
        </label>
        {mode !== 'pads' && (
          <button type="button" className="small" onClick={() => (mode === 'keys' ? player.press(track.id, 60, 0.8, 2) : player.tap(track.id, { s: 0, v: 0.8 }))}>
            ▶ Hear it
          </button>
        )}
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
      <Learn title="Chopping a sound">
        <p>
          <Term id="chop">Chopping</Term> is like cutting a newspaper into words and gluing them down in a new order. Each pad is one cutting. You decide where to cut and what order they play in. Your
          recording stays whole underneath.
        </p>
        <p>Across the keys, one recording of a spoon on a glass becomes an instrument: higher keys play it faster and higher, lower keys slower and deeper.</p>
      </Learn>
    </div>
  )
}
