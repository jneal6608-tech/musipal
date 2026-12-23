import { useState } from 'react'
import { useDrill } from '../../../shell/difficulty'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { logDrill } from '../../../shell/progress/logDrill'
import { DrillPage } from '../../../ui/DrillPage'
import { Readout, SaveTakeButton } from '../parts'
import { run } from '../patterns'
import { matchNotes, segmentNotes, type Match } from '../scoring'
import { useRange } from '../singer'
import { mirror, useEcho, type Echo } from '../useEcho'
import { NoteResults } from './HearSing'

export function Runs() {
  const range = useRange()
  const echo = useEcho()
  const { level } = useDrill('runs')
  const [riff, setRiff] = useState<number[] | null>(null)
  const [speed, setSpeed] = useState(0)
  const [last, setLast] = useState<{ e: Echo; m: Match; dur: number } | null>(null)

  const size = level < 3 ? 4 : level < 6 ? 5 : 6
  const durFor = (sp: number) => Math.max(0.16, 0.6 * 0.82 ** sp)
  const perSec = (1 / durFor(speed)).toFixed(1)

  async function go(r: number[], sp: number) {
    setLast(null)
    const dur = durFor(sp)
    const e = await echo.round(r, dur, r.length * (dur + 0.25) + 1.5)
    if (!e) return
    const m = matchNotes(segmentNotes(e.readings, Math.min(110, dur * 450), 100), r, 60)
    setLast({ e, m, dur })
    const ok = m.correct >= r.length - 1
    if (ok) setSpeed(sp + 1)
    else if (sp > 0) setSpeed(sp - 1)
    await logDrill({ drill: 'runs', branch: 'pitch', skill: 'runs', value: 1 / dur, unit: 'notes per second', met: ok, score: ok ? 1 / dur : undefined })
  }

  const fresh = () => {
    const r = run(range, size)
    setRiff(r)
    setSpeed(0)
    go(r, 0)
  }

  return (
    <DrillPage
      room="voice"
      title="🎢 Run builder"
      intro="A short practice riff, slow at first. It speeds up as long as your notes stay clean."
      mic
      headphones
      lesson={{
        id: 'voice.runs',
        title: 'Slow is how you get fast',
        steps: [
          {
            heading: 'Separate notes first',
            body: (
              <p>
                A <Term id="run">run</Term> is several quick notes on one syllable. Sung too fast too soon, the notes smear
                together, like stairs taken as a slide. Land every step slowly and speed follows.
              </p>
            ),
          },
        ],
      }}
    >
      <div className="card">
        <p>
          Speed: <strong>{perSec} notes per second</strong> · {size} notes
        </p>
        <p className="big-number">{echo.phase === 'listen' ? '👂 Listen…' : echo.phase === 'sing' ? '🎤 Your turn!' : '\u00a0'}</p>
        {echo.phase === 'sing' && <Readout live={echo.live} />}
        <div className="row">
          {echo.phase === 'idle' ? (
            <>
              {riff && (
                <button type="button" className="primary" onClick={() => go(riff, speed)}>
                  {last && last.m.correct >= riff.length - 1 ? 'Same riff, faster' : 'Same riff again'}
                </button>
              )}
              <button type="button" className={riff ? '' : 'primary'} onClick={fresh}>
                {riff ? 'New riff' : 'Start'}
              </button>
            </>
          ) : (
            <button type="button" onClick={echo.done} disabled={echo.phase !== 'sing'}>
              I'm done
            </button>
          )}
        </div>
        {echo.error && <p className="bad">{echo.error}</p>}
      </div>
      {last && (
        <div className="card">
          <NoteResults m={last.m} targets={last.e.targets} tol={60} />
          <div className="row">
            <button type="button" onClick={() => mirror(last.e, last.dur)}>
              🪞 Mirror
            </button>
            <SaveTakeButton capture={last.e.capture} room="voice" drill="run builder" results={{ 'notes per second': Number((1 / last.dur).toFixed(1)) }} />
          </div>
          <Why>The speed only goes up while your notes are clean, so your number is your real top speed, not a blur.</Why>
        </div>
      )}
    </DrillPage>
  )
}
