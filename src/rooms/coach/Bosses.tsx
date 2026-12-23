import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { getAudioContext, sleep } from '../../audio/engine'
import { noteName } from '../../audio/notes'
import { playTone, startDrone, type Voice } from '../../audio/synth'
import { db } from '../../db/db'
import { Term } from '../../shell/lessons/Term'
import { Why } from '../../shell/lessons/Why'
import { MicGate } from '../../shell/mic/MicGate'
import { recordResult } from '../../shell/progress/progress'
import { DrillPage } from '../../ui/DrillPage'
import { BeatLight, BeatPicker, CalGate, FlowMap, SessionActions, useSetup } from '../booth/parts'
import { useSession, type SessionResult } from '../booth/session'
import { pick, randInt } from '../voice/patterns'
import { useRange, useSinger } from '../voice/singer'
import { judgeSwitches, LOG_BOSSES, POCKET_SHARE, pocketWindow, type SwitchResult } from './boss'

const useWins = () => useLiveQuery(async () => ((await db.kv.get('bossWins'))?.value as Record<string, number> | undefined) ?? {}, [], {} as Record<string, number>)
async function win(id: string) {
  const w = ((await db.kv.get('bossWins'))?.value as Record<string, number> | undefined) ?? {}
  if (!w[id]) await db.kv.put({ key: 'bossWins', value: { ...w, [id]: Date.now() } })
}
const Won = ({ at }: { at?: number }) => (at ? <span className="pill good">🏆 Beaten {new Date(at).toLocaleDateString()}</span> : null)

export function Bosses() {
  const events = useLiveQuery(() => db.progress.toArray(), [], [])
  const wins = useWins()
  const [open, setOpen] = useState<'shifter' | 'anchor' | null>(null)
  return (
    <DrillPage
      room="coach"
      title="👾 Boss challenges"
      intro="Bigger tests with clear rules. A stopwatch or a tuner decides, never an opinion."
      headphones
      lesson={{
        id: 'coach.boss',
        title: 'Why tests help',
        steps: [
          {
            heading: 'Several skills at once',
            body: <p>You can practise reversing and parking separately, but the driving test asks for both on one street. Bosses do the same. Losing is normal, and shows which part to go back to.</p>,
          },
        ],
      }}
    >
      <div className="card">
        <div className="row">
          <h3>🦎 The shapeshifter</h3>
          <Won at={wins.shifter} />
        </div>
        <p>
          Rap 16 bars with two <Term id="flow">flow</Term> changes, landing {POCKET_SHARE * 100}% of your syllables close to the beat grid.
        </p>
        {open === 'shifter' ? (
          <MicGate>
            <CalGate>
              <Shifter />
            </CalGate>
          </MicGate>
        ) : (
          <button type="button" onClick={() => setOpen('shifter')}>
            Take it on
          </button>
        )}
      </div>
      <div className="card">
        <div className="row">
          <h3>⚓ The anchor</h3>
          <Won at={wins.anchor} />
        </div>
        <p>
          Hold a <Term id="harmony">harmony</Term> note for 8 bars with nothing on screen to help you.
        </p>
        {open === 'anchor' ? (
          <MicGate>
            <Anchor />
          </MicGate>
        ) : (
          <button type="button" onClick={() => setOpen('anchor')}>
            Take it on
          </button>
        )}
      </div>
      <h2>Beaten inside the drills</h2>
      <p className="muted small-text">These check themselves from your practice results.</p>
      <div className="grid">
        {LOG_BOSSES.map((b) => {
          const c = b.check(events)
          return (
            <Link key={b.id} to={`/room/${b.room}/${b.drill}`} className="room-card">
              <span className="room-emoji">{b.emoji}</span>
              <strong>{b.name}</strong>
              <span className="muted small-text">{b.goal}</span>
              <span className={`pill small-text ${c.beaten ? 'good' : ''}`}>{c.beaten ? '🏆 Beaten' : c.now ? `${c.now} / ${c.target} ${c.unit}` : 'Not started'}</span>
            </Link>
          )
        })}
      </div>
      <Why>Every rule here is something a machine can check fairly. How it sounded, and whether you liked it, stays your decision.</Why>
    </DrillPage>
  )
}

function Shifter() {
  const [setup, setSetup] = useSetup()
  const s = useSession()
  const [plan, setPlan] = useState<[number, number]>([4, 8])
  const [res, setRes] = useState<{ r: SessionResult; j: SwitchResult } | null>(null)
  const busy = s.phase !== 'idle'
  async function go() {
    setRes(null)
    const r = await s.run({ bpm: setup.bpm, beat: setup.beat, bars: 16 })
    if (!r) return
    const j = judgeSwitches(r.onsets, r.bpm, plan)
    setRes({ r, j })
    if (j.passed) await win('shifter')
    await recordResult({ branch: 'flow', skill: 'switch-up', drill: 'boss shifter', value: Math.round(j.inPocket * 100), unit: '% in the window', met: j.passed })
  }
  const line = (ok: boolean, text: string) => (
    <li>
      {ok ? '✅' : '▫️'} {text}
    </li>
  )
  return (
    <>
      <BeatPicker setup={setup} onChange={setSetup} disabled={busy} />
      <div className="row" style={{ marginTop: '0.6rem' }}>
        {([0, 1] as const).map((i) => (
          <label key={i}>
            {i ? 'Second' : 'First'} change after bar
            <select value={plan[i]} disabled={busy} onChange={(e) => setPlan(i ? [plan[0], Number(e.target.value)] : [Number(e.target.value), Math.max(plan[1], Number(e.target.value) + 3)])}>
              {(i ? Array.from({ length: 13 - plan[0] - 2 }, (_, k) => plan[0] + 3 + k) : [3, 4, 5, 6, 7, 8]).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        ))}
        {busy ? (
          <button type="button" onClick={s.finish} disabled={s.phase !== 'rec'}>
            ■ Finish
          </button>
        ) : (
          <button type="button" className="primary" onClick={go}>
            ● Start (16 bars)
          </button>
        )}
        <BeatLight getBeat={s.getBeat} active={busy} text={(b) => `Bar ${Math.floor(b / 4) + 1}${plan.includes(Math.floor(b / 4) + 1) ? ' · change next bar' : ''}`} />
      </div>
      <p className="small-text muted">
        At {setup.bpm} BPM, “close” means within {Math.round(pocketWindow(setup.bpm))} ms. A change counts when the rhythm before and after is clearly different, such as busy to sparse, or on the beat to off it.
      </p>
      {s.error && <p className="bad">{s.error}</p>}
      {res && (
        <>
          <p className="big-number">{res.j.passed ? 'Beaten! 🏆' : 'Not yet'}</p>
          <ul className="plain">
            {line(res.j.filled >= 14, `${res.j.filled} of 16 bars had words in them (14 needed)`)}
            {res.j.switches.map((x) => line(x.ok, `Change after bar ${x.bar}: ${x.ok ? 'clearly different' : 'the rhythm stayed too similar'} (${Math.round(x.alike * 100)}% alike, 80% or less needed)`))}
            {line(res.j.inPocket >= POCKET_SHARE, `${Math.round(res.j.inPocket * 100)}% of syllables within ${Math.round(res.j.windowMs)} ms (${POCKET_SHARE * 100}% needed)`)}
          </ul>
          <FlowMap bars={res.r.bars} bpm={res.r.bpm} layers={[{ onsets: res.r.onsets, color: 'var(--accent-2)', label: 'your syllables' }]} />
          <SessionActions r={res.r} drill="boss shifter" focus={false} />
        </>
      )}
    </>
  )
}

const BARS = 8
const TEMPO = 100
function Anchor() {
  const s = useSinger()
  const range = useRange()
  const [phase, setPhase] = useState<'idle' | 'listen' | 'sing'>('idle')
  const [bar, setBar] = useState(0)
  const [res, setRes] = useState<{ tune: number; sung: number; ok: boolean } | null>(null)
  const drone = useRef<Voice | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      drone.current?.stop()
    }
  }, [])
  async function go() {
    setRes(null)
    const target = randInt(range.low + 2, range.high - 2)
    const root = target - pick([4, 7, 3])
    setPhase('listen')
    try {
      await s.start()
    } catch {
      return setPhase('idle')
    }
    const c = getAudioContext()
    const t0 = c.currentTime + 0.3
    playTone(c, root, t0, 0.9)
    playTone(c, target, t0 + 1, 1.2)
    while (c.currentTime < t0 + 2.6 && alive.current) await sleep(40)
    if (!alive.current) return
    drone.current = startDrone(c, root, 0.18)
    setPhase('sing')
    const from = c.currentTime
    const barSec = 240 / TEMPO
    while (c.currentTime < from + BARS * barSec && alive.current) {
      setBar(Math.floor((c.currentTime - from) / barSec) + 1)
      await sleep(60)
    }
    drone.current?.stop()
    if (!alive.current) return
    const { readings } = await s.stop()
    const mine = readings.filter((r) => r.t >= from + 1 && r.t <= from + BARS * barSec)
    const voiced = mine.filter((r) => r.midi !== null)
    // An octave up or down is still the same harmony note.
    const near = voiced.filter((r) => Math.abs(((r.midi! - target + 6 + 120) % 12) - 6) <= 0.35)
    const out = { tune: voiced.length ? near.length / voiced.length : 0, sung: mine.length ? voiced.length / mine.length : 0, ok: false }
    out.ok = out.tune >= 0.75 && out.sung >= 0.6
    setRes(out)
    setPhase('idle')
    if (out.ok) await win('anchor')
    await recordResult({ branch: 'pitch', skill: 'harmony', drill: 'boss anchor', value: Math.round(out.tune * 100), unit: '% in tune', met: out.ok })
  }
  return (
    <>
      <p className="small-text">
        You hear a low note, then yours. When the low note comes back, sing yours for {BARS} bars. Breathe whenever you need to: only the sound you make is measured, as long as you sing at least 60% of the time.
        Your notes stay between {noteName(range.low)} and {noteName(range.high)}.
      </p>
      <div className="row">
        <button type="button" className="primary" disabled={phase !== 'idle'} onClick={go}>
          {res ? 'Try again' : 'Start'}
        </button>
        {phase === 'listen' && <strong>👂 The second note is yours</strong>}
        {phase === 'sing' && (
          <strong>
            🎤 Hold it. Bar {bar} of {BARS}
          </strong>
        )}
      </div>
      {s.error && <p className="bad">{s.error}</p>}
      {res && (
        <>
          <p className="big-number">{res.ok ? 'Beaten! 🏆' : 'Not yet'}</p>
          <ul className="plain">
            <li>
              {res.tune >= 0.75 ? '✅' : '▫️'} {Math.round(res.tune * 100)}% of your singing was within 35 cents (75% needed)
            </li>
            <li>
              {res.sung >= 0.6 ? '✅' : '▫️'} You sang {Math.round(res.sung * 100)}% of the time (60% needed)
            </li>
          </ul>
        </>
      )}
    </>
  )
}
