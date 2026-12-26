import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../../../db/db'
import { Term } from '../../../shell/lessons/Term'
import { hz } from './fx'
import { Knob, pct } from './Knob'
import { Learn } from './Learn'
import { editTrack, PLAIN, type Osc, type Synth, type Track, type Wave } from './project'
import type { Edit } from './store'

const WAVES: { id: Wave; name: string }[] = [
  { id: 'sine', name: 'Sine (smooth)' },
  { id: 'triangle', name: 'Triangle (soft)' },
  { id: 'sawtooth', name: 'Saw (bright, buzzy)' },
  { id: 'square', name: 'Square (hollow)' },
]
const secs = (v: number) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(1)} s`)
/** Time sliders: fine steps for short times, big ones for long times. */
const time = (max: number) => ({ to: (s: number) => Math.max(0.001, s ** 3 * max), from: (v: number) => Math.cbrt(v / max) })
const LONG = time(4)
const RATE = { to: (s: number) => 0.1 * 200 ** s, from: (v: number) => Math.log(v / 0.1) / Math.log(200) }
const FREQ = { to: (s: number) => 40 * 500 ** s, from: (v: number) => Math.log(v / 40) / Math.log(500) }

export function SynthBox({ track, edit }: { track: Track; edit: Edit }) {
  const s = track.synth ?? PLAIN
  const saved = useLiveQuery(() => db.sounds.orderBy('at').toArray(), [], [])
  const [name, setName] = useState('')
  const [picked, setPicked] = useState(0)
  const set = (part: Partial<Synth>) => edit((p) => editTrack(p, track.id, { synth: { ...s, ...part } }), `syn${track.id}${Object.keys(part)[0]}`)
  const osc = (key: 'a' | 'b', title: string) => {
    const o = s[key]
    const to = (part: Partial<Osc>) => set({ [key]: { ...o, ...part } })
    return (
      <div className="strip">
        <strong>
          <Term id="oscillator">{title}</Term>
        </strong>
        <select value={o.wave} aria-label={`${title} shape`} onChange={(e) => to({ wave: e.target.value as Wave })}>
          {WAVES.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <Knob label="Level" value={o.level} min={0} max={1} step={0.01} reset={PLAIN[key].level} show={pct(o.level)} onChange={(level) => to({ level })} />
        <Knob label="Pitch" term="semitone" value={o.tune} min={-24} max={24} step={1} reset={0} show={`${o.tune > 0 ? '+' : ''}${o.tune}`} onChange={(tune) => to({ tune })} />
        <Knob label="Fine" term="cents" value={o.fine} min={-50} max={50} step={1} reset={0} show={`${o.fine > 0 ? '+' : ''}${o.fine}`} onChange={(fine) => to({ fine })} />
      </div>
    )
  }
  return (
    <div className="synth">
      <div className="row small-text" style={{ marginBottom: '0.6rem' }}>
        <button type="button" className="small" onClick={() => edit((p) => editTrack(p, track.id, { synth: PLAIN }))}>
          Back to the plain tone
        </button>
        {saved.length > 0 && (
          <>
            <select value={picked} aria-label="Your sounds" onChange={(e) => {
              const n = Number(e.target.value)
              setPicked(n)
              const x = saved.find((y) => y.id === n)
              if (x) edit((p) => editTrack(p, track.id, { synth: x.synth }))
            }}>
              <option value={0}>Your sounds…</option>
              {saved.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
            {picked > 0 && (
              <button type="button" className="small danger" onClick={() => {
                const x = saved.find((y) => y.id === picked)
                if (x && confirm(`Delete your sound “${x.name}”? Tracks already using it keep it.`)) {
                  void db.sounds.delete(picked)
                  setPicked(0)
                }
              }}>
                Delete it
              </button>
            )}
          </>
        )}
        <form className="row" onSubmit={async (e) => {
          e.preventDefault()
          if (!name.trim()) return
          setPicked((await db.sounds.add({ name: name.trim(), at: Date.now(), synth: s })) as number)
          setName('')
        }}>
          <input type="text" value={name} placeholder="Name this sound" aria-label="Name this sound" style={{ width: '10rem' }} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="small" disabled={!name.trim()}>
            Save as mine
          </button>
        </form>
      </div>
      <div className="mixer">
        {osc('a', 'Oscillator 1')}
        {osc('b', 'Oscillator 2')}
        <div className="strip">
          <strong>
            <Term id="filter">Filter</Term>
          </strong>
          <Knob label="Opens to" value={FREQ.from(s.cutoff)} min={0} max={1} step={0.005} reset={1} show={s.cutoff >= 20000 ? 'fully' : hz(s.cutoff)} onChange={(v) => set({ cutoff: Math.min(20000, FREQ.to(v)) })} />
          <Knob label="Peak" value={s.res} min={0} max={18} step={0.5} reset={0} show={`+${s.res} dB`} onChange={(res) => set({ res })} />
          <Knob label="Sweep" value={s.sweep} min={0} max={6} step={0.1} reset={0} show={s.sweep ? `${s.sweep.toFixed(1)} oct` : 'off'} onChange={(sweep) => set({ sweep })} />
          <Knob label="Noise" term="noise" value={s.noise} min={0} max={1} step={0.01} reset={0} show={pct(s.noise)} onChange={(noise) => set({ noise })} />
        </div>
        <div className="strip">
          <strong>
            <Term id="envelope">Envelope</Term>
          </strong>
          <Knob label="Attack" value={LONG.from(s.attack)} min={0} max={1} step={0.005} reset={LONG.from(PLAIN.attack)} show={secs(s.attack)} onChange={(v) => set({ attack: LONG.to(v) })} />
          <Knob label="Decay" value={LONG.from(s.decay)} min={0} max={1} step={0.005} reset={LONG.from(PLAIN.decay)} show={secs(s.decay)} onChange={(v) => set({ decay: LONG.to(v) })} />
          <Knob label="Sustain" value={s.sustain} min={0} max={1} step={0.01} reset={1} show={pct(s.sustain)} onChange={(sustain) => set({ sustain })} />
          <Knob label="Release" value={LONG.from(s.release)} min={0} max={1} step={0.005} reset={LONG.from(PLAIN.release)} show={secs(s.release)} onChange={(v) => set({ release: LONG.to(v) })} />
        </div>
        <div className="strip">
          <strong>
            <Term id="lfo">LFO</Term>
          </strong>
          <select value={s.lfo.to} aria-label="LFO moves" onChange={(e) => set({ lfo: { ...s.lfo, to: e.target.value as Synth['lfo']['to'] } })}>
            <option value="pitch">Wobbles the pitch</option>
            <option value="filter">Wobbles the filter</option>
            <option value="volume">Wobbles the volume</option>
          </select>
          <Knob label="Amount" value={s.lfo.depth} min={0} max={1} step={0.01} reset={0} show={s.lfo.depth ? pct(s.lfo.depth) : 'off'} onChange={(depth) => set({ lfo: { ...s.lfo, depth } })} />
          <Knob label="Speed" value={RATE.from(s.lfo.rate)} min={0} max={1} step={0.01} reset={RATE.from(5)} show={`${s.lfo.rate.toFixed(1)}/s`} onChange={(v) => set({ lfo: { ...s.lfo, rate: RATE.to(v) } })} />
          <Knob label="Glide" term="glide" value={s.glide} min={0} max={0.5} step={0.01} reset={0} show={s.glide ? secs(s.glide) : 'off'} onChange={(glide) => set({ glide })} />
        </div>
      </div>
      <Learn title="How a synth makes a sound">
        <p>
          Think of a garden hose. The <Term id="oscillator">oscillator</Term> is the tap: it decides what comes out. The <Term id="filter">filter</Term> is your thumb over the end. The{' '}
          <Term id="envelope">envelope</Term> is how you open and close the tap for each plant, and the <Term id="lfo">LFO</Term> is your hand shaking slowly.
        </p>
        <p>It starts as one plain tone. Move one slider at a time and play the same note again: that's how you learn what each one does.</p>
      </Learn>
    </div>
  )
}
