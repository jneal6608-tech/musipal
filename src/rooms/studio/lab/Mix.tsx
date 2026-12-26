import { useEffect, useRef, useState } from 'react'
import type { DrumId } from '../../../audio/drums'
import { Term } from '../../../shell/lessons/Term'
import { useFrame } from '../../voice/parts'
import { freezeTrack } from './bounce'
import { EffectsPanel } from './Effects'
import { isFrozen, type LabPlayer } from './engine'
import { db, Knob, pct } from './Knob'
import { Learn } from './Learn'
import { DRUMS, editTrack, LANE, type AutoParam, type Lane, type Project, type Track } from './project'
import type { Commit, Edit } from './store'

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

const DB_FLOOR = 60
/** A level bar for every track and the whole song. Drawn by style, so React isn't involved. */
function useMeters(player: LabPlayer, playing: boolean) {
  const box = useRef<HTMLDivElement>(null)
  const [clipped, setClipped] = useState(false)
  const shown = useRef(new Map<string, number>())
  const skip = useRef(false)
  useFrame(playing, () => {
    skip.current = !skip.current
    if (skip.current) return
    box.current?.querySelectorAll<HTMLElement>('[data-meter]').forEach((el) => {
      const id = el.dataset.meter!
      const now = player.level(id || undefined)
      if (!id && now >= 1) setClipped(true)
      const v = Math.max(now, (shown.current.get(id) ?? 0) * 0.86)
      shown.current.set(id, v)
      el.style.width = `${Math.max(0, Math.min(1, (20 * Math.log10(v + 1e-6) + DB_FLOOR) / DB_FLOOR)) * 100}%`
    })
  })
  useEffect(() => {
    if (playing) return
    shown.current.clear()
    box.current?.querySelectorAll<HTMLElement>('[data-meter]').forEach((el) => (el.style.width = '0'))
  }, [playing])
  return { box, clipped, clear: () => setClipped(false) }
}
const Meter = ({ id = '' }: { id?: string }) => (
  <div className="meter slim" aria-hidden>
    <div className="meter-fill" data-meter={id} />
  </div>
)

export function MixPanel({ project, edit, commit, player, playing }: { project: Project; edit: Edit; commit: Commit; player: LabPlayer; playing: boolean }) {
  const { box, clipped, clear } = useMeters(player, playing)
  const [open, setOpen] = useState('')
  const [busy, setBusy] = useState('')
  const [bad, setBad] = useState('')
  const chosen = project.tracks.find((t) => t.id === open)
  const lined = (t: Track, x: AutoParam) => project.auto.some((a) => a.track === t.id && a.param === x && a.points.length > 0)
  async function freeze(t: Track) {
    setBusy(t.id)
    setBad('')
    try {
      const frozen = await freezeTrack(project, t.id)
      await commit((p) => ({ ...editTrack(p, t.id, { frozen }), audio: [...p.audio, frozen.audioId], temp: [...p.temp, frozen.audioId] }))
    } catch (e) {
      setBad(`That track couldn't be frozen: ${e instanceof Error ? e.message : String(e)}`)
    }
    setBusy('')
  }
  return (
    <div ref={box}>
      <p className="small-text muted">
        Set volumes first. Then <Term id="pan">pan</Term>, then <Term id="eq">EQ</Term>, then <Term id="reverb">reverb</Term>. Double-click a slider to reset it.
      </p>
      <div className="mixer">
        {project.tracks.map((t) => {
          const set = (part: Partial<Track>) => edit((p) => editTrack(p, t.id, part), `mix${t.id}${Object.keys(part)[0]}`)
          const auto = (x: AutoParam, s: string) => ({ show: lined(t, x) ? 'line' : s, off: lined(t, x) })
          const fx = t.fx?.filter((f) => f.on).length ?? 0
          return (
            <div key={t.id} className={`strip ${t.id === open ? 'on' : ''}`}>
              <div className="row">
                <strong>
                  {t.kind === 'vocal' && '🎤 '}
                  {t.name}
                </strong>
                <MuteSolo t={t} edit={edit} />
              </div>
              <Meter id={t.id} />
              <Knob label="Volume" value={t.volume} min={0} max={1} step={0.01} {...auto('volume', pct(t.volume))} reset={0.8} onChange={(volume) => set({ volume })} />
              <Knob label="Pan" value={t.pan} min={-1} max={1} step={0.05} {...auto('pan', Math.abs(t.pan) < 0.03 ? 'middle' : `${pct(Math.abs(t.pan))} ${t.pan < 0 ? 'left' : 'right'}`)} reset={0} onChange={(pan) => set({ pan })} />
              <Knob label="Low" value={t.low} min={-18} max={12} step={1} show={db(t.low)} reset={0} onChange={(low) => set({ low })} />
              <Knob label="Mid" value={t.mid} min={-18} max={12} step={1} show={db(t.mid)} reset={0} onChange={(mid) => set({ mid })} />
              <Knob label="High" value={t.high} min={-18} max={12} step={1} show={db(t.high)} reset={0} onChange={(high) => set({ high })} />
              <Knob label="Reverb" value={t.reverb} min={0} max={1} step={0.01} {...auto('reverb', pct(t.reverb))} reset={0} onChange={(reverb) => set({ reverb })} />
              <div className="row">
                <button type="button" className={`small ${t.id === open ? 'primary' : ''}`} aria-expanded={t.id === open} onClick={() => setOpen(t.id === open ? '' : t.id)}>
                  Effects{fx ? ` (${fx})` : ''}
                </button>
                {t.frozen ? (
                  <button type="button" className="small" onClick={() => edit((p) => editTrack(p, t.id, { frozen: undefined }))}>
                    ❄ Unfreeze
                  </button>
                ) : (
                  <button type="button" className="small" disabled={!!busy || !project.song.length} onClick={() => freeze(t)}>
                    {busy === t.id ? 'Freezing…' : '❄ Freeze'}
                  </button>
                )}
              </div>
              {t.frozen &&
                (isFrozen(project, t) ? (
                  <span className="small-text muted">Frozen in the song. Volume, pan, EQ and reverb still work.</span>
                ) : (
                  <span className="small-text warn">
                    Changed since it was frozen, so it plays live again.{' '}
                    <button type="button" className="small" disabled={!!busy} onClick={() => freeze(t)}>
                      {busy === t.id ? 'Freezing…' : 'Freeze again'}
                    </button>
                  </span>
                ))}
            </div>
          )
        })}
        <div className="strip master">
          <div className="row">
            <strong>Whole song</strong>
            <button type="button" className={`small clip-light ${clipped ? 'on' : ''}`} title={clipped ? 'Click to reset the light' : undefined} onClick={clear}>
              {clipped ? '● Clipping' : '○ No clipping'}
            </button>
          </div>
          <Meter />
          <Knob label="Volume" value={project.volume} min={0} max={1} step={0.01} show={pct(project.volume)} reset={0.8} onChange={(volume) => edit((p) => ({ ...p, volume }), 'master')} />
          <Knob label="Beat" term="group" value={project.beat} min={0} max={1.4} step={0.01} show={pct(project.beat)} reset={1} onChange={(beat) => edit((p) => ({ ...p, beat }), 'beat')} />
          <Knob label="Vocals" term="group" value={project.vocal} min={0} max={1.4} step={0.01} show={pct(project.vocal)} reset={1} onChange={(vocal) => edit((p) => ({ ...p, vocal }), 'vocal')} />
          <label className="small-text">
            <input type="checkbox" checked={project.limiter} onChange={(e) => edit((p) => ({ ...p, limiter: e.target.checked }))} /> <Term id="limiter">Limiter</Term>
          </label>
          {clipped && (
            <span className="small-text warn">
              The song went over the top and <Term id="clipping">distorted</Term>. Turn the whole song down, or the loudest tracks.
            </span>
          )}
        </div>
      </div>
      {bad && <p className="bad">{bad}</p>}
      {chosen && <EffectsPanel project={project} track={chosen} edit={edit} />}
      <Learn title="Beat, Vocals and Freeze">
        <p>
          <Term id="group">Beat and Vocals</Term> are two master sliders, like one dimmer for the ceiling lights and one for the lamps. Everything in the group moves together.
        </p>
        <p>
          <Term id="freeze">Freeze</Term> turns a track into finished sound, like cooking rice ahead of time instead of during the rush. Use it when playback stutters. Unfreeze whenever you want: nothing is
          lost.
        </p>
      </Learn>
    </div>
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
