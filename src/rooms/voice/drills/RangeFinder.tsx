import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { noteName } from '../../../audio/notes'
import { db, type RangeTest } from '../../../db/db'
import { recordResult } from '../../../shell/progress/progress'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { DrillPage } from '../../../ui/DrillPage'
import { Piano, Readout } from '../parts'
import type { Reading } from '../scoring'
import { useRange, useSinger } from '../singer'

type Phase = 'idle' | 'low' | 'high'
const HOLD = 32 // readings in a row (~0.8 s) before a note counts

export function RangeFinder() {
  const s = useSinger()
  const range = useRange()
  const tests = useLiveQuery(() => db.rangeTests.orderBy('at').toArray(), [], [] as RangeTest[])
  const [phase, setPhase] = useState<Phase>('idle')
  const [held, setHeld] = useState<number | null>(null)
  const [low, setLow] = useState<number | null>(null)
  const [msg, setMsg] = useState('')
  const phaseRef = useRef<Phase>('idle')
  const run = useRef({ note: 0, n: 0 })
  const best = useRef<number | null>(null)

  const onReading = (r: Reading) => {
    if (r.midi === null) {
      run.current.n = 0
      return
    }
    const note = Math.round(r.midi)
    run.current = note === run.current.note ? { note, n: run.current.n + 1 } : { note, n: 1 }
    if (run.current.n < HOLD) return
    const b = best.current
    if (b === null || (phaseRef.current === 'low' ? note < b : note > b)) {
      best.current = note
      setHeld(note)
    }
  }

  const go = (p: Phase) => {
    phaseRef.current = p
    best.current = null
    run.current.n = 0
    setHeld(null)
    setPhase(p)
  }

  async function begin() {
    setMsg('')
    go('low')
    await s.start({ onReading }).catch(() => go('idle'))
  }

  async function confirmNote() {
    if (held === null) return
    if (phase === 'low') {
      setLow(held)
      go('high')
      return
    }
    await s.stop()
    go('idle')
    if (low === null || held - low < 5) {
      setMsg('Your high note came out too close to your low note. Try again and slide further up, staying comfortable.')
      return
    }
    await db.rangeTests.add({ at: Date.now(), low, high: held })
    await recordResult({ branch: 'pitch', skill: 'range', drill: 'range', value: held - low, unit: 'semitones', met: true })
    setMsg(`Saved: ${noteName(low)} to ${noteName(held)}. Every Voice drill now stays inside this range.`)
  }

  const due = range.tested && Date.now() - (range.lastAt ?? 0) > 7 * 864e5
  const marks: Record<number, string> = {}
  if (range.tested) for (let m = range.low; m <= range.high; m++) marks[m] = 'var(--accent)'

  return (
    <DrillPage
      room="voice"
      title="📏 Range finder"
      intro="Find the lowest and highest notes you can sing comfortably."
      mic
      lesson={{
        id: 'voice.range',
        title: 'What is a vocal range?',
        steps: [
          {
            heading: 'Comfortable, not extreme',
            body: (
              <p>
                Your <Term id="range">range</Term> is the stretch of notes you can sing. Think of reaching for shelves: some
                you reach easily, some only on tiptoe. This test wants the easy shelves. If it hurts or strains, it doesn't count.
              </p>
            ),
          },
          {
            heading: 'It changes',
            body: <p>Range shifts with sleep, colds and practice. Re-test about once a week, after a short warm-up.</p>,
          },
        ],
      }}
    >
      <div className="card">
        {phase === 'idle' ? (
          <>
            {due && <p className="warn">It's been over a week since your last test. Good time for a new one.</p>}
            <button type="button" className="primary" onClick={begin}>
              {range.tested ? 'Test again' : 'Start'}
            </button>
          </>
        ) : (
          <>
            <h3>{phase === 'low' ? '1 of 2: go low' : '2 of 2: go high'}</h3>
            <p>
              Sing "ah" and slide {phase === 'low' ? 'down' : 'up'} slowly. Hold the {phase === 'low' ? 'lowest' : 'highest'} note
              that still feels easy for about a second.
            </p>
            <Readout live={s.live} />
            <p>
              {phase === 'low' ? 'Lowest' : 'Highest'} held note: <strong className="big-number">{held === null ? '–' : noteName(held)}</strong>
            </p>
            <div className="row">
              <button type="button" className="primary" disabled={held === null} onClick={confirmNote}>
                That was comfortable
              </button>
              <button type="button" onClick={() => go(phase)}>
                It strained, redo
              </button>
              <button
                type="button"
                onClick={() => {
                  s.stop()
                  go('idle')
                }}
              >
                Cancel
              </button>
            </div>
          </>
        )}
        {s.error && <p className="bad">{s.error}</p>}
        {msg && <p>{msg}</p>}
      </div>
      <div className="card">
        <h3>Range map</h3>
        {range.tested ? (
          <p>
            <strong>
              {noteName(range.low)} to {noteName(range.high)}
            </strong>{' '}
            ({range.high - range.low} semitones)
          </p>
        ) : (
          <p className="muted">Not tested yet. Drills use a middle range ({noteName(range.low)} to {noteName(range.high)}) until then.</p>
        )}
        <Piano low={36} high={84} marks={marks} />
        {tests.length > 1 && <History tests={tests} />}
      </div>
      <Why>Practising notes outside your range teaches your throat to strain. Knowing your range keeps every drill safe and fair.</Why>
    </DrillPage>
  )
}

function History({ tests }: { tests: RangeTest[] }) {
  const t = tests.slice(-20)
  const lo = Math.min(...t.map((x) => x.low)) - 2
  const hi = Math.max(...t.map((x) => x.high)) + 2
  const y = (m: number) => 140 - ((m - lo) / (hi - lo)) * 130
  return (
    <>
      <h4>Range over time</h4>
      <svg viewBox="0 0 600 160" className="pitch-graph" role="img" aria-label="Your range at each test">
        {t.map((x, i) => {
          const cx = 40 + (i * 540) / Math.max(1, t.length - 1)
          return (
            <g key={x.id}>
              <title>{`${new Date(x.at).toLocaleDateString()}: ${noteName(x.low)} to ${noteName(x.high)}`}</title>
              <line x1={cx} x2={cx} y1={y(x.low)} y2={y(x.high)} stroke="var(--accent)" strokeWidth={10} strokeLinecap="round" />
              <text x={cx} y={156} fontSize={10} textAnchor="middle" fill="var(--muted)">
                {new Date(x.at).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' })}
              </text>
            </g>
          )
        })}
      </svg>
    </>
  )
}
