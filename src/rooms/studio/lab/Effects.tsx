import type { ReactNode } from 'react'
import { Term } from '../../../shell/lessons/Term'
import { BeforeAfter } from './demos'
import { FX, neutral, val } from './fx'
import { Knob } from './Knob'
import { Learn } from './Learn'
import { editTrack, FX_TYPES, uid, type Fx, type FxType, type Project, type Track } from './project'
import { hasLine } from './regions'
import type { Edit } from './store'

const LESSONS: Record<FxType, ReactNode> = {
  gate: 'Like a door that swings shut when the room goes quiet. It hides a fan or a hum between words. It can’t remove the hum while you’re talking, and a threshold set too high chops off word endings.',
  comp: 'Like a hand on the volume of a film: down for explosions, back up for whispers. The loud and quiet parts end up closer together. Too much makes everything sound squashed.',
  drive: 'Like a photocopy of a photocopy: each pass adds rough edges that weren’t there. A little makes a plain sound thicker. A lot makes it crunchy.',
  filter: 'Like listening to a party through a wall. The highs are gone, only the thump is left. Cutting lows does the opposite, like a phone speaker.',
  chorus: 'Like one violin against a whole section: nobody plays at exactly the same moment, so it sounds wide. It copies the sound and lets the copies drift a tiny bit.',
  delay: 'Like shouting across a canyon. The repeats land on the beat because they’re counted in steps. More repeats fill the gaps, and can blur fast parts.',
}

/** One track's effects, in the order the sound goes through them. */
export function EffectsPanel({ project, track: t, edit }: { project: Project; track: Track; edit: Edit }) {
  const chain = t.fx ?? []
  const set = (f: (x: Fx[]) => Fx[], tag?: string) => edit((p) => editTrack(p, t.id, { fx: f(p.tracks.find((x) => x.id === t.id)?.fx ?? []) }), tag)
  // A line moves the first switched-on filter or delay. Any others keep their own sliders.
  const lined = (f: Fx, key: string) =>
    (f.type === 'filter' ? key === 'freq' : f.type === 'delay' && key === 'mix') && chain.find((x) => x.type === f.type && x.on)?.id === f.id && hasLine(project, t.id, f.type as 'filter' | 'delay')
  const swap = (i: number, by: number) =>
    set((x) => {
      const y = [...x]
      const [f] = y.splice(i, 1)
      y.splice(i + by, 0, f)
      return y
    })
  return (
    <div className="lens-block">
      <h3>Effects on {t.name}</h3>
      <p className="small-text muted">
        The sound goes through these from top to bottom, then <Term id="eq">EQ</Term>, pan and volume. A new effect does nothing until you move a slider.
      </p>
      <div className="row">
        {FX_TYPES.map((x) => (
          <button key={x} type="button" className="small" onClick={() => set((c) => [...c, { id: uid(), type: x, on: true, v: neutral(x) }])}>
            + {FX[x].name}
          </button>
        ))}
      </div>
      {chain.map((f, i) => (
        <div key={f.id} className={`fx ${f.on ? '' : 'off'}`}>
          <div className="row">
            <label>
              <input type="checkbox" checked={f.on} aria-label={`${FX[f.type].name} on`} onChange={(e) => set((x) => x.map((y) => (y.id === f.id ? { ...y, on: e.target.checked } : y)))} />
            </label>
            <strong>
              <Term id={FX[f.type].term}>{FX[f.type].name}</Term>
            </strong>
            <span className="small-text muted">{FX[f.type].hint}</span>
            <span style={{ marginLeft: 'auto' }} />
            <button type="button" className="small ms" disabled={i === 0} aria-label="Earlier in the chain" onClick={() => swap(i, -1)}>
              ↑
            </button>
            <button type="button" className="small ms" disabled={i === chain.length - 1} aria-label="Later in the chain" onClick={() => swap(i, 1)}>
              ↓
            </button>
            <button type="button" className="small ms" aria-label={`Remove ${FX[f.type].name}`} onClick={() => set((x) => x.filter((y) => y.id !== f.id))}>
              ×
            </button>
          </div>
          <div className="mixer fx-knobs">
            {FX[f.type].sliders.map((s) => {
              const v = val(f, s.key)
              const line = lined(f, s.key)
              return (
                <Knob
                  key={s.key}
                  label={s.label}
                  term={s.term}
                  value={v}
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  reset={s.start}
                  show={line ? 'line' : s.show(v)}
                  off={line}
                  onChange={(n) =>
                    set((x) => x.map((y) => {
                      if (y.id !== f.id) return y
                      const next = { ...y.v, [s.key]: n }
                      // Low-cut is neutral at the bottom, high-cut at the top. Changing shape starts from neutral again.
                      if (f.type === 'filter' && s.key === 'shape') next.freq = n === 0 ? 1 : n === 1 ? 0 : 0.5
                      return { ...y, v: next }
                    }), `fx${f.id}${s.key}`)
                  }
                />
              )
            })}
          </div>
          <Learn title={`What ${f.type === 'drive' ? '' : 'a '}${FX[f.type].name.toLowerCase()} does`}>
            <p>{LESSONS[f.type]}</p>
            <BeforeAfter type={f.type} />
          </Learn>
        </div>
      ))}
      <div className="fx">
        <div className="row">
          <label>
            <input type="checkbox" checked={!!t.duck} onChange={(e) => edit((p) => editTrack(p, t.id, { duck: e.target.checked ? { amount: 0, release: 200 } : undefined }))} /> <strong>Kick duck</strong>
          </label>
          <span className="small-text muted">
            <Term id="ducking">Dips</Term> this track each time a kick hits. It follows the kicks written on your drum tracks.
          </span>
        </div>
        {t.duck && (
          <div className="mixer fx-knobs">
            <Knob label="Dip by" value={t.duck.amount} min={0} max={24} step={1} reset={0} show={t.duck.amount ? `${t.duck.amount} dB` : 'off'} onChange={(amount) => edit((p) => editTrack(p, t.id, { duck: { ...t.duck!, amount } }), `duck${t.id}a`)} />
            <Knob label="Back in" value={t.duck.release} min={40} max={600} step={10} reset={200} show={`${t.duck.release} ms`} onChange={(release) => edit((p) => editTrack(p, t.id, { duck: { ...t.duck!, release } }), `duck${t.id}r`)} />
          </div>
        )}
        <Learn title="What a kick duck does">
          <p>Like people stepping aside for someone with a trolley, then closing up again. Two low sounds at once fight for the same space, so one moves for a moment.</p>
          <BeforeAfter type="duck" />
        </Learn>
      </div>
    </div>
  )
}
