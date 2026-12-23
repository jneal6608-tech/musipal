import { useRef, useState } from 'react'
import type { Capture } from '../../../audio/capture'
import { useDrill } from '../../../shell/difficulty'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { logDrill } from '../../../shell/progress/logDrill'
import { holdFocus } from '../../../shell/focus'
import { FocusPoint } from '../../../shell/FocusPoint'
import { DrillPage } from '../../../ui/DrillPage'
import { PitchGraph, Readout, SaveTakeButton } from '../parts'
import { segmentNotes, steadiness, type Reading, type Steadiness as Result } from '../scoring'
import { useSinger } from '../singer'

export function Steadiness() {
  const s = useSinger()
  const { level } = useDrill('steadiness')
  const goalSecs = 3 + level
  const goalWobble = Math.max(12, 30 - level * 3)
  const [res, setRes] = useState<{ r: Result; readings: Reading[]; from: number; to: number; cap: Capture | null } | null>(null)
  const [msg, setMsg] = useState('')
  const busy = useRef(false)

  async function finish() {
    if (busy.current) return
    busy.current = true
    const { readings, capture } = await s.stop()
    busy.current = false
    const notes = segmentNotes(readings, 500, 200)
    const long = notes.sort((a, b) => b.end - b.start - (a.end - a.start))[0]
    const held = long ? readings.filter((r) => r.t >= long.start + 0.15 && r.t <= long.end) : []
    const r = steadiness(held)
    if (!long || !r) {
      setRes(null)
      setMsg("I didn't hear a held note. Try again with a clear \"ah\".")
      return
    }
    setMsg('')
    setRes({ r, readings, from: long.start, to: long.end, cap: capture })
    const met = r.seconds >= goalSecs - 0.3 && r.wobble <= goalWobble && Math.abs(r.drift) <= 15
    await logDrill({ drill: 'steadiness', branch: 'pitch', skill: 'steadiness', value: r.wobble, unit: 'cents wobble', met, score: -r.wobble })
  }

  return (
    <DrillPage
      room="voice"
      title="📐 Steadiness meter"
      intro="Hold one comfortable note as evenly as you can."
      mic
      lesson={{
        id: 'voice.steady',
        title: 'Two ways a note slips',
        steps: [
          {
            heading: 'Drift and wobble',
            body: (
              <p>
                <Term id="drift">Drift</Term> is a slow slide, like a car easing out of its lane. <Term id="wobble">Wobble</Term> is
                quick shaking, like a loose shopping-trolley wheel. They have different causes, so the meter shows them apart.
              </p>
            ),
          },
          {
            heading: 'Air is the fix',
            body: <p>Most slipping comes from uneven air. Breathe low, into your belly, and let the air out slowly, as if fogging a window for as long as you can.</p>,
          },
        ],
      }}
    >
      <div className="card">
        <p>
          Goal: hold for <strong>{goalSecs} seconds</strong> with wobble under <strong>{goalWobble} cents</strong>. Pick any easy note.
        </p>
        {s.running && <Readout live={s.live} />}
        <button type="button" className={s.running ? '' : 'primary'} onClick={() => (s.running ? finish() : (setRes(null), s.start({ record: true }).catch(() => {})))}>
          {s.running ? 'Stop' : 'Start'}
        </button>
        {msg && <p>{msg}</p>}
        {s.error && <p className="bad">{s.error}</p>}
      </div>
      {res && (
        <div className="card">
          <div className="stats">
            <div>
              <span className="big-number">{res.r.seconds.toFixed(1)}s</span>held
            </div>
            <div>
              <span className="big-number">±{Math.round(res.r.wobble)}</span>cents wobble
            </div>
            <div>
              <span className="big-number">
                {res.r.drift > 0 ? '+' : ''}
                {Math.round(res.r.drift)}
              </span>
              cents per second drift
            </div>
          </div>
          <PitchGraph readings={res.readings} from={res.from} to={res.to} />
          <SaveTakeButton capture={res.cap} room="voice" drill="steadiness" results={{ 'wobble (cents)': Math.round(res.r.wobble), 'drift (cents/s)': Math.round(res.r.drift) }} />
          <FocusPoint f={holdFocus(res.r)} />
          <Why>A steady note is easier to layer, tune and harmonise with. Deliberate vibrato also shows as wobble here, so use this drill with a straight, plain note.</Why>
        </div>
      )}
    </DrillPage>
  )
}
