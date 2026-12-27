import { useRef, useState } from 'react'
import { Term } from '../../../shell/lessons/Term'
import type { LabPlayer } from './engine'
import { Waves } from './peaks'
import { editBlock, editTrack, removeTrack, type Project, type Region, type Take } from './project'
import { pickTake, removeTake, segments, setRegion, splitRegion, startOf, stepOf, unplaced, moveRegion } from './regions'
import type { Edit } from './store'

const gainName = (g: number) => (g === 0 ? 'silent' : `${g >= 1 ? '+' : ''}${(20 * Math.log10(g)).toFixed(1)} dB`)

/** Everything you can do to one stretch of vocals. */
export function RegionPanel({ project, region: r, cursor, edit }: { project: Project; region: Region; cursor: number; edit: Edit }) {
  const start = startOf(project, r) ?? 0
  const step = stepOf(project)
  const cut = cursor * step - start
  const set = (part: Partial<Region>, tag?: string) => edit((p) => setRegion(p, r.id, part), tag && `${tag}${r.id}`)
  const vocals = project.tracks.filter((t) => t.kind === 'vocal')
  const longest = Math.min(6, r.length)
  return (
    <div className="lens-block">
      <div className="row">
        <h3 style={{ margin: 0 }}>Vocals at bar {Math.floor(start / step / 16 + 1e-6) + 1}</h3>
        <button type="button" className="small" disabled={cut <= 0.03 || cut >= r.length - 0.03} title="Click the bar numbers first to choose where" onClick={() => edit((p) => splitRegion(p, r.id, cut))}>
          ✂ Split at the start point
        </button>
        <button type="button" className={`small ${r.mute ? 'primary' : ''}`} aria-pressed={r.mute} onClick={() => set({ mute: !r.mute })}>
          {r.mute ? 'Muted' : 'Mute'}
        </button>
        <span className="small-text">
          Nudge{' '}
          <button type="button" className="small" aria-label="10 ms earlier" onClick={() => set({ at: r.at - 0.01 / step }, 'nudge')}>
            ◀
          </button>{' '}
          <button type="button" className="small" aria-label="10 ms later" onClick={() => set({ at: r.at + 0.01 / step }, 'nudge')}>
            ▶
          </button>{' '}
          10 <Term id="ms">ms</Term>
        </span>
        {vocals.length > 1 && (
          <label className="small-text">
            Track{' '}
            <select value={r.track} onChange={(e) => set({ track: e.target.value })}>
              {vocals.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="button" className="small danger" onClick={() => edit((p) => ({ ...p, regions: p.regions.filter((x) => x.id !== r.id) }))}>
          Remove
        </button>
      </div>
      <div className="row small-text" style={{ marginTop: '0.5rem' }}>
        <label>
          Volume <input type="range" aria-label="Volume of this part" min={0} max={3} step={0.05} value={r.gain} onChange={(e) => set({ gain: Number(e.target.value) }, 'gain')} onDoubleClick={() => set({ gain: 1 })} /> {gainName(r.gain)}
        </label>
        <label>
          <Term id="fade">Fade</Term> in <input type="range" aria-label="Fade in" min={0} max={longest} step={0.05} value={Math.min(longest, r.fadeIn)} onChange={(e) => set({ fadeIn: Number(e.target.value) }, 'fi')} /> {r.fadeIn.toFixed(2)}s
        </label>
        <label>
          Fade out <input type="range" aria-label="Fade out" min={0} max={longest} step={0.05} value={Math.min(longest, r.fadeOut)} onChange={(e) => set({ fadeOut: Number(e.target.value) }, 'fo')} /> {r.fadeOut.toFixed(2)}s
        </label>
      </div>
      {r.takes.length > 1 && (
        <>
          <p className="small-text" style={{ margin: '0.75rem 0 0.4rem' }}>
            <Term id="best-of">Best-of</Term>: drag across a take to use that part of it. The bright parts are the ones you hear.
          </p>
          {r.takes.map((t) => (
            <TakeLane key={t.id} region={r} take={t} edit={edit} />
          ))}
        </>
      )}
    </div>
  )
}

function TakeLane({ region: r, take: t, edit }: { region: Region; take: Take; edit: Edit }) {
  const box = useRef<HTMLDivElement>(null)
  const [span, setSpan] = useState<[number, number] | null>(null)
  const at = (e: React.PointerEvent) => {
    const b = box.current!.getBoundingClientRect()
    return Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * r.length
  }
  const from = Math.max(0, -t.offset)
  const pct = (s: number) => `${(s / r.length) * 100}%`
  return (
    <div className="take-row">
      <span className="small-text take-name">
        {t.name}{' '}
        <button type="button" className="small ms" title="Use all of this take" aria-label={`Use all of ${t.name}`} onClick={() => edit((p) => setRegion(p, r.id, pickTake(r, t.id, 0, r.length)))}>
          All
        </button>{' '}
        <button type="button" className="small ms" aria-label={`Remove ${t.name}`} onClick={() => edit((p) => setRegion(p, r.id, removeTake(r, t.id)))}>
          ×
        </button>
      </span>
      <div
        ref={box}
        className="take-lane"
        aria-label={`${t.name}: drag to use a part`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          const s = at(e)
          setSpan([s, s])
        }}
        onPointerMove={(e) => span && setSpan([span[0], at(e)])}
        onPointerUp={() => {
          if (span && Math.abs(span[1] - span[0]) > 0.03) edit((p) => setRegion(p, r.id, pickTake(r, t.id, span[0], span[1])))
          setSpan(null)
        }}
        onPointerCancel={() => setSpan(null)}
      >
        {segments(r)
          .filter((g) => g.take.id === t.id)
          .map((g) => (
            <div key={g.from} className="take-on" style={{ left: pct(g.from), width: pct(g.to - g.from) }} />
          ))}
        <Waves parts={[{ audioId: t.audioId, from, to: Math.min(r.length, t.dur - t.offset), offset: t.offset + from }]} seconds={r.length} height={44} color="#cfc3f5" boost={r.gain} />
        {span && <div className="take-span" style={{ left: pct(Math.min(...span)), width: pct(Math.abs(span[1] - span[0])) }} />}
      </div>
    </div>
  )
}

/** Rename or remove a vocal track. */
export function VocalTrackPanel({ project, id, edit }: { project: Project; id: string; edit: Edit }) {
  const t = project.tracks.find((x) => x.id === id)
  if (!t) return null
  const n = project.regions.filter((r) => r.track === id).length
  return (
    <div className="lens-block row">
      <input type="text" className="track-name" value={t.name} aria-label="Track name" onChange={(e) => edit((p) => editTrack(p, id, { name: e.target.value }), 'tname')} />
      <span className="small-text muted">Volume, pan and effects are in the Mix tab.</span>
      <button type="button" className="small danger" onClick={() => (!n || confirm(`Remove “${t.name}” and the ${n === 1 ? 'recording' : `${n} recordings`} on it?`)) && edit((p) => removeTrack(p, id))}>
        Remove track
      </button>
    </div>
  )
}

const TIMES = [1, 2, 3, 4, 6, 8, 12, 16]
/** One block of the song: which pattern, how many times, and who sits out. */
export function BlockPanel({ project, id, edit, player }: { project: Project; id: string; edit: Edit; player: LabPlayer }) {
  const i = project.song.findIndex((b) => b.id === id)
  const b = project.song[i]
  if (!b) return null
  const move = (by: number) =>
    edit((p) => {
      const s = [...p.song]
      const [x] = s.splice(i, 1)
      s.splice(i + by, 0, x)
      return { ...p, song: s }
    })
  const carries = project.regions.filter((r) => r.block === id).length
  return (
    <div className="lens-block row block-panel">
      <strong>Block {i + 1}</strong>
      <label>
        Pattern{' '}
        <select value={b.pattern} onChange={(e) => edit((p) => editBlock(p, b.id, { pattern: e.target.value }))}>
          {project.patterns.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        ×{' '}
        <select value={b.times} aria-label="Times" onChange={(e) => edit((p) => editBlock(p, b.id, { times: Number(e.target.value) }))}>
          {(TIMES.includes(b.times) ? TIMES : [...TIMES, b.times]).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <span className="row block-tracks">
        {project.tracks
          .filter((t) => t.kind !== 'vocal')
          .map((tr) => (
            <label key={tr.id} className="small-text">
              <input type="checkbox" checked={!b.muted.includes(tr.id)} onChange={(e) => edit((p) => editBlock(p, b.id, { muted: e.target.checked ? b.muted.filter((m) => m !== tr.id) : [...b.muted, tr.id] }))} /> {tr.name}
            </label>
          ))}
      </span>
      <button type="button" className="small" disabled={i === 0} onClick={() => move(-1)}>
        ← Earlier
      </button>
      <button type="button" className="small" disabled={i === project.song.length - 1} onClick={() => move(1)}>
        Later →
      </button>
      <button
        type="button"
        className="small danger"
        title={carries ? 'Its vocals go to the Unplaced tray' : undefined}
        onClick={() => {
          player.stop()
          edit((p) => ({ ...p, song: p.song.filter((x) => x.id !== b.id) }))
        }}
      >
        Remove block
      </button>
      {carries > 0 && <span className="small-text muted">Vocals that start here move with it.</span>}
    </div>
  )
}

/** Vocals whose block was removed, or that were recorded over. Nothing is lost. */
export function Unplaced({ project, cursor, edit }: { project: Project; cursor: number; edit: Edit }) {
  const list = unplaced(project)
  if (!list.length) return null
  return (
    <div className="lens-block">
      <h3>Unplaced vocals</h3>
      <p className="small-text muted">These lost their spot in the song, so they're silent. Put one back at the start point, or remove it.</p>
      {list.map((r) => (
        <div key={r.id} className="row" style={{ marginBottom: '0.4rem' }}>
          <div className="take-lane" style={{ width: '16rem' }}>
            <Waves parts={segments(r).map((g) => ({ audioId: g.take.audioId, from: g.from, to: g.to, offset: g.take.offset + g.from }))} seconds={r.length} height={40} color="#cfc3f5" />
          </div>
          <span className="small-text">
            {project.tracks.find((t) => t.id === r.track)?.name}, {r.length.toFixed(1)}s
          </span>
          <button type="button" className="small" disabled={!project.song.length} onClick={() => edit((p) => moveRegion(p, r.id, cursor))}>
            Put at bar {Math.floor(cursor / 16) + 1}
          </button>
          <button type="button" className="small danger" onClick={() => edit((p) => ({ ...p, regions: p.regions.filter((x) => x.id !== r.id) }))}>
            Remove
          </button>
        </div>
      ))}
    </div>
  )
}
