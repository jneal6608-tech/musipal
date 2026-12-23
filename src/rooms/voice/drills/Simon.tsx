import { useState } from 'react'
import { useDrill } from '../../../shell/difficulty'
import { Why } from '../../../shell/lessons/Why'
import { logDrill } from '../../../shell/progress/logDrill'
import { DrillPage } from '../../../ui/DrillPage'
import { Readout } from '../parts'
import { randomWalk } from '../patterns'
import { matchNotes, segmentNotes, type Match } from '../scoring'
import { useRange } from '../singer'
import { mirror, useEcho, type Echo } from '../useEcho'
import { NoteResults } from './HearSing'

const NOTE = 0.6

export function Simon() {
  const range = useRange()
  const echo = useEcho()
  const { state } = useDrill('simon')
  const [seq, setSeq] = useState<number[]>([])
  const [last, setLast] = useState<{ e: Echo; m: Match } | null>(null)
  const [over, setOver] = useState(false)

  async function round(targets: number[]) {
    setLast(null)
    setSeq(targets)
    const e = await echo.round(targets, NOTE)
    if (!e) return
    const m = matchNotes(segmentNotes(e.readings), targets, 50)
    setLast({ e, m })
    const ok = m.correct === targets.length
    setOver(!ok)
    await logDrill({ drill: 'simon', branch: 'ear', skill: 'melody-memory', value: targets.length, unit: 'notes', met: ok, score: ok ? targets.length : undefined })
  }

  const start = () => {
    setOver(false)
    round(randomWalk(range, 2, 2, true))
  }
  // Keep the same notes and add one more, chosen near the last.
  const longer = () => {
    let next = randomWalk(range, 1, 1, true)[0]
    for (let i = 0; i < 20 && (next === seq[seq.length - 1] || Math.abs(next - seq[seq.length - 1]) > 7); i++) next = randomWalk(range, 1, 1, true)[0]
    round([...seq, next])
  }

  return (
    <DrillPage
      room="voice"
      title="🔁 Echo chain"
      intro="Sing back 2 notes, then 3, then 4… How long can the chain get?"
      mic
      headphones
      lesson={{
        id: 'voice.simon',
        title: 'Remember the shape',
        steps: [
          {
            heading: 'Think of the shape, not each note',
            body: <p>Remember a tune the way you remember a walk home: "up, up, down". The outline is easier to hold than a list of separate steps.</p>,
          },
        ],
      }}
    >
      <div className="card">
        <p>
          Longest chain: <strong>{state?.best && state.best > 0 ? state.best : '–'}</strong>
          {seq.length > 0 && !over && <> · Now: {seq.length} notes</>}
        </p>
        <p className="big-number">{echo.phase === 'listen' ? '👂 Listen…' : echo.phase === 'sing' ? '🎤 Your turn!' : over ? 'Chain broken' : last ? '✓ Got it' : '\u00a0'}</p>
        {echo.phase === 'sing' && <Readout live={echo.live} />}
        <div className="row">
          {echo.phase !== 'idle' ? (
            <button type="button" onClick={echo.done} disabled={echo.phase !== 'sing'}>
              I'm done
            </button>
          ) : last && !over ? (
            <button type="button" className="primary" onClick={longer}>
              Add a note
            </button>
          ) : (
            <button type="button" className="primary" onClick={start}>
              {over ? 'New chain' : 'Start'}
            </button>
          )}
          {last && echo.phase === 'idle' && (
            <button type="button" onClick={() => mirror(last.e, NOTE)}>
              🪞 Mirror
            </button>
          )}
        </div>
        {last && <div style={{ marginTop: '0.75rem' }}><NoteResults m={last.m} targets={last.e.targets} tol={50} /></div>}
        {echo.error && <p className="bad">{echo.error}</p>}
      </div>
      <Why>Chain length measures musical memory. The longer the phrase you can hold in your head, the easier it is to learn and keep your own melodies.</Why>
    </DrillPage>
  )
}
