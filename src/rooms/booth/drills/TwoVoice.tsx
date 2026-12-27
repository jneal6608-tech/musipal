import { useMemo, useState } from 'react'
import { noteName } from '../../../audio/notes'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { DrillPage } from '../../../ui/DrillPage'
import { contour, voiceStats } from '../measure'
import { BeatLight, BeatPicker, CalGate, SessionActions, useSetup } from '../parts'
import { useSession, type SessionResult } from '../session'

function stats(r: SessionResult) {
  const s = voiceStats(contour(r.voice, r.sampleRate))
  const span = r.onsets.length > 1 ? ((r.onsets[r.onsets.length - 1] - r.onsets[0]) * 60) / r.bpm : 0
  return { ...s, speed: span > 0 ? (r.onsets.length - 1) / span : 0 }
}

export function TwoVoice() {
  const [setup, setSetup] = useSetup([1, 2, 4])
  const s = useSession()
  const [names, setNames] = useState(['Voice A', 'Voice B'])
  const [takes, setTakes] = useState<(SessionResult | null)[]>([null, null])
  const [active, setActive] = useState(0)
  const busy = s.phase !== 'idle'
  const [a, b] = useMemo(() => takes.map((t) => (t && t.onsets.length ? stats(t) : null)), [takes])

  const rows =
    a && b
      ? [
          ['Speed', `${a.speed.toFixed(1)} syllables a second`, `${b.speed.toFixed(1)} syllables a second`],
          ['Loudness', `${Math.round(a.loudness)} dB`, `${Math.round(b.loudness)} dB`],
          ['Loud-to-quiet range', `${Math.round(a.dynamics)} dB`, `${Math.round(b.dynamics)} dB`],
          ['Usual pitch', a.pitch === null ? 'unclear' : noteName(Math.round(a.pitch)), b.pitch === null ? 'unclear' : noteName(Math.round(b.pitch))],
          ['Pitch movement', `${Math.round(a.movement)} semitones`, `${Math.round(b.movement)} semitones`],
        ]
      : null

  return (
    <DrillPage
      room="booth"
      title="🎭 Two-voice meter"
      intro="Say the same bar in two different voices, then see exactly what you changed."
      mic
      headphones
      lesson={{
        id: 'booth.twovoice',
        title: 'What makes a voice change?',
        steps: [
          {
            heading: 'Three dials',
            body: (
              <p>
                Think of how you'd say "the bus is here" to a sleepy toddler, then to a friend across a car park. You change speed, loudness and{' '}
                <Term id="pitch">pitch</Term>, often without noticing. This drill shows you those three dials.
              </p>
            ),
          },
        ],
      }}
    >
      <CalGate>
        <div className="card">
          <BeatPicker setup={setup} onChange={setSetup} bars={[1, 2, 4]} disabled={busy} />
          <BeatLight getBeat={s.getBeat} active={busy} text={() => `🎤 ${names[active]}`} />
          {s.error && <p className="bad">{s.error}</p>}
          {[0, 1].map((i) => (
            <div key={i} className="lens-panel">
              <div className="row">
                <input type="text" value={names[i]} aria-label={`Name for voice ${i + 1}`} onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))} />
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={async () => {
                    setActive(i)
                    const r = await s.run({ ...setup, bars: Math.min(setup.bars, 4) })
                    if (r) setTakes((t) => t.map((x, j) => (j === i ? r : x)))
                  }}
                >
                  ● Record {names[i]}
                </button>
              </div>
              {takes[i] && !takes[i]!.onsets.length && <p className="warn">I didn't hear any words that time.</p>}
              {takes[i] && (
                <div style={{ marginTop: '0.6rem' }}>
                  <SessionActions r={takes[i]!} drill={`two-voice: ${names[i]}`} />
                </div>
              )}
            </div>
          ))}
          {rows && (
            <table style={{ marginTop: '1rem' }}>
              <thead>
                <tr>
                  <th />
                  <th>{names[0]}</th>
                  <th>{names[1]}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r[0]}>
                    {r.map((c, i) => (
                      <td key={i}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {rows && <p className="small-text muted">Loudness is in decibels below the loudest your mic can record, so −20 dB is louder than −30 dB. Keep the same distance from the mic.</p>}
        </div>
        <Why>If two voices you mean to be different measure almost the same, listeners may not hear the switch either. Which voice to use is always your call.</Why>
      </CalGate>
    </DrillPage>
  )
}
