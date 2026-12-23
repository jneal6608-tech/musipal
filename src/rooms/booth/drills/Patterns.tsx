import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { playDrum } from '../../../audio/drums'
import { db } from '../../../db/db'
import { useDrill } from '../../../shell/difficulty'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { logDrill } from '../../../shell/progress/logDrill'
import { DrillPage, type DrillLesson } from '../../../ui/DrillPage'
import { pick } from '../../voice/patterns'
import { BeatLight, BeatPicker, CalGate, FlowMap, SessionActions, useSetup } from '../parts'
import { GRIDS, makeBar, matchPattern, repeatBars, type GridKind, type PatternMatch } from '../rhythm'
import { useSession, type SessionResult } from '../session'

/** Never wider than just under half a slot, or a neighbouring slot would count as a hit. */
const tolerance = (bpm: number, level = 0) => Math.min(80 - level * 4, (15000 / bpm) * 0.48)

const demoBar = (c: AudioContext, bar: number[], spb = 0.62) => {
  const t = c.currentTime + 0.1
  for (let i = 0; i < 4; i++) playDrum(c, i % 2 ? 'snare' : 'kick', t + i * spb, 0.5)
  bar.forEach((b) => playDrum(c, 'rim', t + b * spb))
}

function Result({ r, m, targets, from, bars, div, drill, children }: { r: SessionResult; m: PatternMatch; targets: number[]; from: number; bars: number; div: number; drill: string; children?: ReactNode }) {
  const shift = (xs: number[]) => xs.filter((o) => o >= from * 4 - 0.4).map((o) => o - from * 4)
  return (
    <>
      <p style={{ marginTop: '0.75rem' }}>
        <span className="big-number">
          {m.hit} of {targets.length}
        </span>{' '}
        slots hit{m.extras > 0 && `, plus ${m.extras} extra ${m.extras === 1 ? 'syllable' : 'syllables'}`}
      </p>
      {children}
      <FlowMap bars={bars} div={div} bpm={r.bpm} targets={shift(targets)} layers={[{ onsets: shift(r.onsets), color: 'var(--accent-2)', label: 'your syllables' }]} />
      <SessionActions r={r} from={from} drill={drill} results={{ 'match %': Math.round(m.score * 100) }} />
    </>
  )
}

export function FlowFill() {
  const [setup, setSetup] = useSetup()
  const { level } = useDrill('flow-fill')
  const s = useSession()
  const [bar, setBar] = useState<number[] | null>(null)
  const [res, setRes] = useState<{ r: SessionResult; m: PatternMatch; targets: number[] } | null>(null)
  const busy = s.phase !== 'idle'

  async function go(p: number[]) {
    setBar(p)
    setRes(null)
    const r = await s.run({ bpm: setup.bpm, bars: 4, beat: setup.beat, cues: repeatBars(p, 2) })
    if (!r) return
    const targets = repeatBars(p, 2, 2)
    const m = matchPattern(r.onsets, targets, r.bpm, tolerance(r.bpm, level))
    setRes({ r, m, targets })
    await logDrill({ drill: 'flow-fill', branch: 'flow', skill: 'flow-fill', value: m.score * 100, unit: '% match', met: m.score >= 0.75, maxLevel: 8, score: m.score * 100 })
  }

  return (
    <DrillPage
      room="booth"
      title="🧱 Flow-fill"
      intro="Listen to a rhythm for 2 bars, then fill the same rhythm with your own words. Any words. Nonsense counts too."
      mic
      headphones
      lesson={{
        id: 'booth.flowfill',
        title: 'Rhythm first, words second',
        steps: [
          {
            heading: 'One tap, one syllable',
            body: (
              <p>
                Each tap you hear is a slot for one <Term id="syllable">syllable</Term>. "Wa-ter-mel-on" is four taps. Try "da da da" first, then swap in words, like
                packing a suitcase whose shape is already fixed.
              </p>
            ),
            examples: [
              { label: 'A roomy pattern', play: (c) => demoBar(c, [0, 1, 1.5, 2, 3]) },
              { label: 'A busy pattern', play: (c) => demoBar(c, [0, 0.5, 0.75, 1.25, 1.5, 2, 2.5, 2.75, 3.25, 3.5]) },
            ],
          },
        ],
      }}
    >
      <CalGate>
        <div className="card">
          <BeatPicker setup={setup} onChange={setSetup} disabled={busy} />
          <div className="row" style={{ marginTop: '0.75rem' }}>
            <span className="pill">Level {level + 1}</span>
            <button type="button" className="primary" disabled={busy} onClick={() => go(makeBar('syncopated', 4 + level))}>
              {bar ? 'New pattern' : 'Start'}
            </button>
            {bar && (
              <button type="button" disabled={busy} onClick={() => go(bar)}>
                Same pattern again
              </button>
            )}
            <BeatLight getBeat={s.getBeat} active={busy} text={(b) => (b < 8 ? '👂 Listen' : '🎤 Your words now')} />
          </div>
          {s.error && <p className="bad">{s.error}</p>}
          {bar && busy && <FlowMap bars={1} targets={bar} layers={[]} />}
          {res && <Result {...res} from={2} bars={2} div={4} drill="flow-fill" />}
        </div>
        <Why>Matching a rhythm you didn't choose pulls you out of the patterns you always fall into.</Why>
      </CalGate>
    </DrillPage>
  )
}

/** The user's own bars, kept on this device and only ever shown back to them. */
function OwnBars({ disabled }: { disabled: boolean }) {
  const text = useLiveQuery(async () => ((await db.kv.get('transplantBars'))?.value as string | undefined) ?? '', [], '')
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <label className="stack">
      Your 4 bars (words you already wrote)
      <textarea
        rows={4}
        value={draft ?? text}
        disabled={disabled}
        placeholder="One bar per line"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => draft !== null && db.kv.put({ key: 'transplantBars', value: draft }).then(() => setDraft(null))}
      />
    </label>
  )
}

const ORDER: GridKind[] = ['straight', 'halftime', 'offbeat', 'triplet']

const GRID_LESSON: DrillLesson = {
  id: 'booth.grids',
  title: 'Four rhythm grids',
  steps: [
    {
      heading: 'The same steps, a different walk',
      body: (
        <p>
          The words of a nursery rhyme stay the same whether you march, waltz or tiptoe to it. A rhythm grid is the walk. Listen to each one:{' '}
          <Term id="triplet">triplets</Term> roll, <Term id="off-beat">off-beat</Term> bounces between the beats, <Term id="half-time">half-time</Term> strolls.
        </p>
      ),
      examples: ORDER.map((k) => ({ label: GRIDS[k].name, play: (c: AudioContext) => demoBar(c, makeBar(k)) })),
    },
  ],
}

export function FlowTransplant() {
  const [setup, setSetup] = useSetup()
  const s = useSession()
  const [grid, setGrid] = useState<GridKind | null>(null)
  const [cues, setCues] = useState(true)
  const [res, setRes] = useState<{ r: SessionResult; m: PatternMatch; targets: number[]; grid: GridKind } | null>(null)
  const busy = s.phase !== 'idle'

  async function go(k: GridKind) {
    setGrid(k)
    setRes(null)
    const bar = makeBar(k)
    const r = await s.run({ bpm: setup.bpm, bars: 6, beat: setup.beat, cues: repeatBars(bar, cues ? 6 : 2) })
    if (!r) return
    const targets = repeatBars(bar, 4, 2)
    const m = matchPattern(r.onsets, targets, r.bpm, tolerance(r.bpm))
    setRes({ r, m, targets, grid: k })
    await logDrill({ drill: 'transplant', branch: 'flow', skill: 'transplant', value: m.score * 100, unit: '% match', met: m.score >= 0.65, maxLevel: 8, score: m.score * 100 })
  }

  return (
    <DrillPage room="booth" title="🌱 Flow transplant" intro="Take 4 bars you already wrote and perform them on a new rhythm. The words stay, the flow moves." mic headphones lesson={GRID_LESSON}>
      <CalGate>
        <div className="card">
          <OwnBars disabled={busy} />
          <div style={{ marginTop: '0.75rem' }}>
            <BeatPicker setup={setup} onChange={setSetup} disabled={busy} />
          </div>
          <div className="row" style={{ marginTop: '0.75rem' }}>
            <button type="button" className="primary" disabled={busy} onClick={() => go(pick(ORDER.filter((k) => k !== grid)))}>
              Give me a rhythm
            </button>
            {ORDER.map((k) => (
              <button key={k} type="button" className="small" disabled={busy} onClick={() => go(k)}>
                {GRIDS[k].name}
              </button>
            ))}
            <label>
              <input type="checkbox" checked={cues} disabled={busy} onChange={(e) => setCues(e.target.checked)} /> Keep the taps playing while I rap
            </label>
          </div>
          {grid && (
            <p style={{ marginTop: '0.75rem' }}>
              <strong>{GRIDS[grid].name}.</strong> {GRIDS[grid].plain}
            </p>
          )}
          <BeatLight getBeat={s.getBeat} active={busy} text={(b) => (b < 8 ? '👂 Listen for 2 bars' : `🎤 Your bar ${Math.floor(b / 4) - 1}`)} />
          {s.error && <p className="bad">{s.error}</p>}
          {res && <Result {...res} from={2} bars={4} div={GRIDS[res.grid].div} drill="flow transplant" />}
        </div>
        <Why>You don't have to fill every slot or fit every word. Trying one lyric on many rhythms shows you how many flows your own words can hold.</Why>
      </CalGate>
    </DrillPage>
  )
}

export function SwitchUp() {
  const [setup, setSetup] = useSetup()
  const { level } = useDrill('switch-up')
  const s = useSession()
  const [plan, setPlan] = useState<GridKind[]>([])
  const [res, setRes] = useState<{ r: SessionResult; parts: { kind: GridKind; m: PatternMatch }[] } | null>(null)
  const busy = s.phase !== 'idle'

  async function go() {
    const pool = level < 2 ? (['straight', 'halftime', 'offbeat'] as GridKind[]) : ORDER
    const kinds: GridKind[] = []
    while (kinds.length < 3) kinds.push(pick(pool.filter((k) => k !== kinds[kinds.length - 1])))
    setPlan(kinds)
    setRes(null)
    const r = await s.run({ bpm: setup.bpm, bars: 12, beat: setup.beat, cues: kinds.flatMap((k, i) => repeatBars(makeBar(k), 1, i * 4)) })
    if (!r) return
    // The first bar of each section is for hearing the new pattern, so only bars 2-4 are measured.
    const parts = kinds.map((kind, i) => {
      const a = (i * 4 + 1) * 4
      const own = r.onsets.filter((o) => o >= a - 0.12 && o < a + 11.88)
      return { kind, m: matchPattern(own, repeatBars(makeBar(kind), 3, i * 4 + 1), r.bpm, tolerance(r.bpm)) }
    })
    setRes({ r, parts })
    const avg = parts.reduce((x, p) => x + p.m.score, 0) / parts.length
    await logDrill({ drill: 'switch-up', branch: 'flow', skill: 'switch-up', value: avg * 100, unit: '% match', met: avg >= 0.65, maxLevel: 8, score: avg * 100 })
  }

  return (
    <DrillPage room="booth" title="🔀 Switch-up trainer" intro="Every 4 bars the rhythm changes. You hear it for one bar, then ride it for three." mic headphones lesson={{ ...GRID_LESSON, id: 'booth.switchup', title: 'Changing lanes' }}>
      <CalGate>
        <div className="card">
          <BeatPicker setup={setup} onChange={setSetup} disabled={busy} />
          <div className="row" style={{ marginTop: '0.75rem' }}>
            <span className="pill">Level {level + 1}</span>
            <button type="button" className="primary" disabled={busy} onClick={go}>
              {res ? 'Go again' : 'Start (12 bars)'}
            </button>
            <BeatLight
              getBeat={s.getBeat}
              active={busy}
              text={(b) => {
                const i = Math.min(2, Math.floor(b / 16))
                const inSec = Math.floor((b % 16) / 4)
                const next = inSec === 3 && i < 2 ? ` · next: ${GRIDS[plan[i + 1]]?.name}` : ''
                return `${GRIDS[plan[i]]?.name ?? ''}: ${inSec === 0 ? '👂 hear it' : '🎤 ride it'}${next}`
              }}
            />
          </div>
          {s.error && <p className="bad">{s.error}</p>}
          {res && (
            <>
              <ul style={{ marginTop: '0.75rem' }}>
                {res.parts.map((p, i) => (
                  <li key={i}>
                    <strong>{GRIDS[p.kind].name}</strong>: {p.m.hit} of {p.m.hits.length} slots hit{p.m.extras > 0 && `, ${p.m.extras} extra`}
                  </li>
                ))}
              </ul>
              <FlowMap
                bars={12}
                bpm={res.r.bpm}
                targets={res.parts.flatMap((p, i) => repeatBars(makeBar(p.kind), 3, i * 4 + 1))}
                layers={[{ onsets: res.r.onsets, color: 'var(--accent-2)', label: 'your syllables' }]}
              />
              <SessionActions r={res.r} drill="switch-up" focus={false} />
            </>
          )}
        </div>
        <Why>Changing rhythm on purpose is a skill of its own. This makes the change itself automatic, so it's there when you want one.</Why>
      </CalGate>
    </DrillPage>
  )
}
