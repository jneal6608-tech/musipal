import { DRUMS, editTrack, LANE, type Lane, type Project, type Track } from './project'
import type { Edit } from './store'
import { Term } from '../../../shell/lessons/Term'
import type { DrumId } from '../../../audio/drums'

function Knob({ label, value, min, max, step, show, onChange, reset }: { label: string; value: number; min: number; max: number; step: number; show: string; onChange: (v: number) => void; reset: number }) {
  return (
    <label className="knob" title="Double-click to reset">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} onDoubleClick={() => onChange(reset)} />
      <span className="muted">{show}</span>
    </label>
  )
}
const db = (v: number) => `${v > 0 ? '+' : ''}${v} dB`
const pct = (v: number) => `${Math.round(v * 100)}%`

export function MuteSolo({ t, edit }: { t: Track; edit: Edit }) {
  return (
    <>
      <button type="button" className={`small ms ${t.mute ? 'muted-on' : ''}`} aria-pressed={t.mute} aria-label={`Mute ${t.name}`} title="Mute" onClick={() => edit((p) => editTrack(p, t.id, { mute: !t.mute }))}>
        M
      </button>
      <button type="button" className={`small ms ${t.solo ? 'solo-on' : ''}`} aria-pressed={t.solo} aria-label={`Solo ${t.name}`} title="Solo: hear only this" onClick={() => edit((p) => editTrack(p, t.id, { solo: !t.solo }))}>
        S
      </button>
    </>
  )
}

export function MixPanel({ project, edit }: { project: Project; edit: Edit }) {
  return (
    <>
      <p className="small-text muted">
        Set volumes first. Then <Term id="pan">pan</Term>, then <Term id="eq">EQ</Term>, then <Term id="reverb">reverb</Term>. Double-click a slider to reset it.
      </p>
      <div className="mixer">
        {project.tracks.map((t) => {
          const set = (part: Partial<Track>) => edit((p) => editTrack(p, t.id, part), `mix${t.id}${Object.keys(part)[0]}`)
          return (
            <div key={t.id} className="strip">
              <div className="row">
                <strong>{t.name}</strong>
                <MuteSolo t={t} edit={edit} />
              </div>
              <Knob label="Volume" value={t.volume} min={0} max={1} step={0.01} show={pct(t.volume)} reset={0.8} onChange={(volume) => set({ volume })} />
              <Knob label="Pan" value={t.pan} min={-1} max={1} step={0.05} show={Math.abs(t.pan) < 0.03 ? 'middle' : `${pct(Math.abs(t.pan))} ${t.pan < 0 ? 'left' : 'right'}`} reset={0} onChange={(pan) => set({ pan })} />
              <Knob label="Low" value={t.low} min={-18} max={12} step={1} show={db(t.low)} reset={0} onChange={(low) => set({ low })} />
              <Knob label="Mid" value={t.mid} min={-18} max={12} step={1} show={db(t.mid)} reset={0} onChange={(mid) => set({ mid })} />
              <Knob label="High" value={t.high} min={-18} max={12} step={1} show={db(t.high)} reset={0} onChange={(high) => set({ high })} />
              <Knob label="Reverb" value={t.reverb} min={0} max={1} step={0.01} show={pct(t.reverb)} reset={0} onChange={(reverb) => set({ reverb })} />
            </div>
          )
        })}
        <div className="strip master">
          <strong>Whole beat</strong>
          <Knob label="Volume" value={project.volume} min={0} max={1} step={0.01} show={pct(project.volume)} reset={0.8} onChange={(volume) => edit((p) => ({ ...p, volume }), 'master')} />
          <label className="small-text">
            <input type="checkbox" checked={project.limiter} onChange={(e) => edit((p) => ({ ...p, limiter: e.target.checked }))} /> <Term id="limiter">Limiter</Term>
          </label>
        </div>
      </div>
    </>
  )
}

/** Shape each drum in the kit: its volume, pitch and length. */
export function KitPanel({ track, edit, hear }: { track: Track; edit: Edit; hear: (d: DrumId) => void }) {
  const set = (d: DrumId, part: Partial<Lane>) => edit((p) => editTrack(p, track.id, { lanes: { ...track.lanes, [d]: { ...LANE, ...track.lanes?.[d], ...part } } }), `kit${d}${Object.keys(part)[0]}`)
  return (
    <details className="kit">
      <summary>Shape the kit</summary>
      <div className="mixer">
        {DRUMS.map(({ id, name }) => {
          const l = track.lanes?.[id] ?? LANE
          return (
            <div key={id} className="strip">
              <button type="button" className="small" onClick={() => hear(id)}>
                ▶ {name}
              </button>
              <Knob label="Volume" value={l.volume} min={0} max={1.5} step={0.05} show={pct(l.volume)} reset={1} onChange={(volume) => set(id, { volume })} />
              <Knob label="Pitch" value={l.tune} min={0.5} max={2} step={0.05} show={`${l.tune.toFixed(2)}×`} reset={1} onChange={(tune) => set(id, { tune })} />
              <Knob label="Length" value={l.length} min={0.4} max={3} step={0.1} show={`${l.length.toFixed(1)}×`} reset={1} onChange={(length) => set(id, { length })} />
            </div>
          )
        })}
      </div>
    </details>
  )
}
