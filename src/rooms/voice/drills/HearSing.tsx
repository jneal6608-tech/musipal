import { useState } from 'react'
import { noteName } from '../../../audio/notes'
import { useDrill } from '../../../shell/difficulty'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { logDrill } from '../../../shell/progress/logDrill'
import { pitchFocus } from '../../../shell/focus'
import { FocusPoint } from '../../../shell/FocusPoint'
import { DrillPage } from '../../../ui/DrillPage'
import { Readout, SaveTakeButton } from '../parts'
import { randomWalk } from '../patterns'
import { lockTimeMs, matchNotes, meanAbs, segmentNotes, type Match } from '../scoring'
import { useRange } from '../singer'
import { mirror, useEcho, type Echo } from '../useEcho'

const TOL = 40
const NOTE = 0.9

export function HearSing() {
  const range = useRange()
  const echo = useEcho()
  const { level } = useDrill('hear-sing')
  const [last, setLast] = useState<{ e: Echo; m: Match; lock: number | null } | null>(null)
  const count = level < 2 ? 1 : level < 4 ? 2 : level < 6 ? 3 : 4

  async function go(targets = randomWalk(range, count, level < 4 ? 2 : 4)) {
    setLast(null)
    const e = await echo.round(targets, NOTE)
    if (!e) return
    const m = matchNotes(segmentNotes(e.readings), targets, TOL)
    // Fold octaves so singing an octave away still counts as finding the note.
    const folded = e.readings.map((r) => (r.midi === null ? r : { ...r, midi: r.midi - Math.round((r.midi - targets[0]) / 12) * 12 }))
    const lock = lockTimeMs(folded, targets[0], TOL, e.turnStart)
    setLast({ e, m, lock })
    const avg = meanAbs(m.cents)
    await logDrill({ drill: 'hear-sing', branch: 'pitch', skill: 'accuracy', value: avg ?? 100, unit: 'cents off', met: m.correct === targets.length, score: m.correct / targets.length })
  }

  return (
    <DrillPage
      room="voice"
      title="🔊 Hear it, sing it"
      intro="Listen to a note (later, a few notes), then sing it back from memory."
      mic
      headphones
      lesson={{
        id: 'voice.hearsing',
        title: 'Hear it in your head first',
        steps: [
          {
            heading: 'Pause, imagine, then sing',
            body: <p>Before you sing, hear the note in your mind for half a second. It's like picturing where a dart will land before you throw it.</p>,
          },
          {
            heading: 'Use the mirror',
            body: <p>After each try, the instant mirror plays the target and then your voice, back to back. Hearing the gap teaches faster than reading a number.</p>,
          },
        ],
      }}
    >
      <div className="card">
        <span className="pill">
          Level {level + 1} · {count} {count === 1 ? 'note' : 'notes'}
        </span>
        <p className="big-number">{echo.phase === 'listen' ? '👂 Listen…' : echo.phase === 'sing' ? '🎤 Your turn!' : '\u00a0'}</p>
        {echo.phase === 'sing' && <Readout live={echo.live} />}
        <div className="row">
          {echo.phase === 'idle' ? (
            <>
              <button type="button" className="primary" onClick={() => go()}>
                {last ? 'Next' : 'Start'}
              </button>
              {last && (
                <button type="button" onClick={() => go(last.e.targets)}>
                  Same notes again
                </button>
              )}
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
          <NoteResults m={last.m} targets={last.e.targets} tol={TOL} />
          <p>
            {last.lock === null ? "You didn't settle on the first note long enough to time it." : `You settled on the first note after ${Math.round(last.lock)} `}
            {last.lock !== null && <Term id="ms">ms</Term>}
          </p>
          <div className="row">
            <button type="button" className="primary" onClick={() => mirror(last.e, NOTE)}>
              🪞 Instant mirror
            </button>
            <SaveTakeButton capture={last.e.capture} room="voice" drill="hear it, sing it" results={{ correct: `${last.m.correct}/${last.e.targets.length}` }} />
          </div>
          <FocusPoint f={pitchFocus(last.m.cents, last.lock)} />
          <Why>Cents off shows how accurately your ear guides your voice. Settle time shows how quickly it does.</Why>
        </div>
      )}
    </DrillPage>
  )
}

/** Per-note result chips: green within tolerance, orange outside it, grey if not heard. */
export function NoteResults({ m, targets, tol }: { m: Match; targets: number[]; tol: number }) {
  return (
    <div className="row" style={{ marginBottom: '0.6rem' }}>
      {targets.map((t, i) => {
        const c = m.cents[i]
        return (
          <span key={i} className="pill" style={{ borderColor: c === null ? undefined : Math.abs(c) <= tol ? 'var(--good)' : 'var(--warn)' }}>
            {noteName(t)}: {c === null ? 'not heard' : Math.abs(c) <= 10 ? 'on it' : `${c > 0 ? '+' : '−'}${Math.abs(Math.round(c))} cents`}
          </span>
        )
      })}
    </div>
  )
}
