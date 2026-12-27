import { useEffect, useRef, useState } from 'react'
import { sleep } from '../../../audio/engine'
import { noteName } from '../../../audio/notes'
import { playTone, type Voice } from '../../../audio/synth'
import type { Capture } from '../../../audio/capture'
import { setLevel, useDrill } from '../../../shell/difficulty'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { logDrill } from '../../../shell/progress/logDrill'
import { DrillPage } from '../../../ui/DrillPage'
import { PitchGraph, SaveTakeButton, useFrame, type TargetNote } from '../parts'
import { randomWalk } from '../patterns'
import { inTuneRatio, type Reading } from '../scoring'
import { useRange, useSinger, type PitchTracker } from '../singer'

const TOL = 25
type Blind = 'auto' | 'show' | 'hide'
const MAX = 8

/** How much of your own line is visible: 1 = always, 0.5 = first half of each note, 0 = hidden until the end. */
const visibility = (level: number, mode: Blind) => (mode === 'show' ? 1 : mode === 'hide' ? 0 : level < 2 ? 1 : level < 4 ? 0.5 : 0)

export function PitchLane() {
  const s = useSinger()
  const range = useRange()
  const { level } = useDrill('lane')
  const [mode, setMode] = useState<Blind>('auto')
  const [guide, setGuide] = useState(true)
  const [playing, setPlaying] = useState(false)
  const [result, setResult] = useState<{ readings: Reading[]; notes: TargetNote[]; ratios: number[]; total: number; cap: Capture | null } | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const live = useRef<{ notes: TargetNote[]; tracker: PitchTracker; c: AudioContext; vis: number } | null>(null)

  const guides = useRef<Voice[]>([])
  // Leaving part-way through isn't an attempt, and the guide notes stop too.
  useEffect(
    () => () => {
      live.current = null
      guides.current.forEach((v) => v.stop())
    },
    [],
  )

  useFrame(playing, () => {
    const l = live.current
    const cv = canvas.current
    if (!l || !cv) return
    draw(cv, l.notes, l.tracker.readings, l.c.currentTime, range.low - 2, range.high + 2, l.vis)
  })

  async function play() {
    setResult(null)
    const { c, tracker } = await s.start({ record: true })
    const dur = Math.max(0.8, 1.8 - level * 0.12)
    const t0 = c.currentTime + 2
    const notes = randomWalk(range, 8, level < 3 ? 1 : level < 6 ? 2 : 3).map((midi, i) => ({
      midi,
      start: t0 + i * (dur + 0.2),
      end: t0 + i * (dur + 0.2) + dur,
    }))
    // A quick preview of the first note helps you start in the right place.
    guides.current = [playTone(c, notes[0].midi, c.currentTime + 0.4, 1), ...(guide ? notes.map((n) => playTone(c, n.midi, n.start, n.end - n.start, 0.12)) : [])]
    live.current = { notes, tracker, c, vis: visibility(level, mode) }
    setPlaying(true)
    const end = notes[notes.length - 1].end
    while (c.currentTime < end + 0.6) {
      await sleep(100)
      if (live.current?.tracker !== tracker) return
    }
    setPlaying(false)
    live.current = null
    const { readings, capture } = await s.stop()
    // Skip the first 0.2 s of each note: everyone needs a moment to move.
    const ratios = notes.map((n) => inTuneRatio(readings.filter((r) => r.t >= n.start + 0.2 && r.t <= n.end), n.midi, TOL))
    const total = ratios.reduce((a, b) => a + b, 0) / ratios.length
    setResult({ readings, notes, ratios, total, cap: capture })
    await logDrill({ drill: 'lane', branch: 'pitch', skill: 'accuracy', value: total * 100, unit: '% in tune', met: total >= 0.6, maxLevel: MAX, score: total * 100 })
  }

  const vis = visibility(level, mode)

  return (
    <DrillPage
      room="voice"
      title="🛣️ Pitch lane"
      intro="Keep your voice inside the lane as the notes scroll by."
      mic
      headphones
      lesson={{
        id: 'voice.lane',
        title: 'Why your line disappears',
        steps: [
          {
            heading: 'Aim for the bars',
            body: (
              <p>
                Purple bars are the target notes. Your voice draws an orange line. In the lane means within 25{' '}
                <Term id="cents">cents</Term>.
              </p>
            ),
          },
          {
            heading: 'Then the training wheels come off',
            body: (
              <p>
                As you improve, your line hides while you sing and shows up afterwards. That is{' '}
                <Term id="blind-mode">blind mode</Term>. If your eyes always steer, your ears never learn to. It works the same
                as learning to type without looking at the keys.
              </p>
            ),
          },
        ],
      }}
    >
      <div className="card">
        <div className="row">
          <label>
            My line
            <select value={mode} onChange={(e) => setMode(e.target.value as Blind)} disabled={playing}>
              <option value="auto">Auto (fades as I improve)</option>
              <option value="show">Always show</option>
              <option value="hide">Blind mode</option>
            </select>
          </label>
          <label>
            <input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} disabled={playing} /> Play the notes while I sing
          </label>
          <span className="pill">Level {level + 1}</span>
          {level > 0 && !playing && (
            <button type="button" className="small" onClick={() => setLevel('lane', level - 1)}>
              Easier
            </button>
          )}
        </div>
        <canvas ref={canvas} width={1000} height={320} className="drill-canvas" style={{ display: playing ? 'block' : 'none' }} />
        {playing && vis < 1 && <p className="muted small-text">{vis === 0 ? 'Blind mode: your line appears at the end.' : 'Your line fades halfway through each note.'}</p>}
        <div className="row" style={{ marginTop: '0.75rem' }}>
          <button type="button" className="primary" onClick={() => play().catch(() => setPlaying(false))} disabled={playing}>
            {playing ? 'Singing…' : result ? 'Go again' : 'Start'}
          </button>
        </div>
        {s.error && <p className="bad">{s.error}</p>}
      </div>
      {result && (
        <div className="card">
          <p>
            <span className="big-number">{Math.round(result.total * 100)}%</span> of your singing was in the lane.
          </p>
          <PitchGraph readings={result.readings} targets={result.notes} from={result.notes[0].start - 0.3} to={result.notes[result.notes.length - 1].end + 0.3} />
          <p className="small-text muted">{result.notes.map((n, i) => `${noteName(n.midi)} ${Math.round(result.ratios[i] * 100)}%`).join(' · ')}</p>
          <SaveTakeButton capture={result.cap} room="voice" drill="pitch lane" results={{ 'in tune %': Math.round(result.total * 100) }} />
          <Why>Time in the lane shows whether you can find a note and stay there, which is the base for every other singing skill.</Why>
        </div>
      )}
    </DrillPage>
  )
}

function draw(cv: HTMLCanvasElement, notes: TargetNote[], rs: Reading[], now: number, lo: number, hi: number, vis: number) {
  const g = cv.getContext('2d')!
  const { width: W, height: H } = cv
  const css = getComputedStyle(document.documentElement)
  const px = 150 // pixels per second
  const nowX = W * 0.3
  const x = (t: number) => nowX + (t - now) * px
  const y = (m: number) => H - ((m - lo) / (hi - lo)) * H
  g.clearRect(0, 0, W, H)
  g.font = '12px sans-serif'
  g.fillStyle = css.getPropertyValue('--accent')
  for (const n of notes) {
    const a = x(n.start)
    const b = x(n.end)
    if (b < 0 || a > W) continue
    g.globalAlpha = now >= n.start && now <= n.end ? 0.75 : 0.4
    const top = y(n.midi + 0.3)
    g.beginPath()
    g.roundRect(a, top, b - a, y(n.midi - 0.3) - top, 5)
    g.fill()
    g.globalAlpha = 1
    g.fillText(noteName(n.midi), a + 4, top - 4)
  }
  g.strokeStyle = 'rgba(255,255,255,.35)'
  g.beginPath()
  g.moveTo(nowX, 0)
  g.lineTo(nowX, H)
  g.stroke()
  if (vis === 0) return
  g.strokeStyle = css.getPropertyValue('--accent-2')
  g.lineWidth = 3
  g.beginPath()
  let pen = false
  for (let i = Math.max(0, rs.length - 200); i < rs.length; i++) {
    const r = rs[i]
    const n = notes.find((k) => r.t >= k.start && r.t <= k.end)
    const hide = vis < 1 && n && r.t > (n.start + n.end) / 2
    if (r.midi === null || hide) {
      pen = false
      continue
    }
    if (pen) g.lineTo(x(r.t), y(r.midi))
    else g.moveTo(x(r.t), y(r.midi))
    pen = true
  }
  g.stroke()
  g.lineWidth = 1
}
