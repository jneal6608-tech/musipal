import { useRef, useState } from 'react'
import { noteName } from '../../../audio/notes'
import { useDrill } from '../../../shell/difficulty'
import { Why } from '../../../shell/lessons/Why'
import { logDrill } from '../../../shell/progress/logDrill'
import { DrillPage } from '../../../ui/DrillPage'
import { useFrame } from '../parts'
import { useRange, useSinger, type PitchTracker } from '../singer'

const W = 1000
const H = 380
const KITE_X = 180

interface Gate {
  x: number
  /** Centre of the gap, as a note. */
  note: number
  passed: boolean
}
interface World {
  y: number
  gates: Gate[]
  last: number
  passed: number
  bumps: number
  tracker: PitchTracker
  gap: number
  speed: number
}

const GATES = 12

export function KiteGame() {
  const s = useSinger()
  const range = useRange()
  const { level } = useDrill('kite')
  const [playing, setPlaying] = useState(false)
  const [score, setScore] = useState(0)
  const [over, setOver] = useState<{ passed: number } | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const world = useRef<World | null>(null)

  const lo = range.low - 1
  const hi = range.high + 1
  const noteY = (n: number) => H - ((n - lo) / (hi - lo)) * H

  async function start() {
    setOver(null)
    setScore(0)
    const { tracker } = await s.start()
    const span = range.high - range.low
    let note = (range.low + range.high) / 2
    const gates = Array.from({ length: GATES }, (_, i) => {
      const leap = Math.min(span / 2, 2 + level)
      note = Math.max(range.low + 1, Math.min(range.high - 1, note + (Math.random() * 2 - 1) * leap))
      return { x: W + 200 + i * 330, note, passed: false }
    })
    world.current = {
      y: H / 2,
      gates,
      last: performance.now(),
      passed: 0,
      bumps: 0,
      tracker,
      gap: Math.max(90, 190 - level * 12),
      speed: 140 + level * 14,
    }
    setPlaying(true)
  }

  async function end() {
    const w = world.current
    if (!w) return
    world.current = null
    setPlaying(false)
    setOver({ passed: w.passed })
    await s.stop()
    await logDrill({ drill: 'kite', branch: 'pitch', skill: 'accuracy', value: w.passed, unit: `of ${GATES} gaps`, met: w.passed >= GATES * 0.75, score: w.passed })
  }

  useFrame(playing, () => {
    const w = world.current
    const cv = canvas.current
    if (!w || !cv) return
    const now = performance.now()
    const dt = Math.min(0.05, (now - w.last) / 1000)
    w.last = now
    const midi = w.tracker.latest?.midi ?? null
    // Sing to steer. Stop singing and the kite sinks gently.
    const goal = midi === null ? w.y + 60 * dt : noteY(midi)
    w.y = midi === null ? Math.min(H - 14, goal) : w.y + (Math.max(14, Math.min(H - 14, goal)) - w.y) * Math.min(1, dt * 9)
    for (const gate of w.gates) {
      gate.x -= w.speed * dt
      if (!gate.passed && gate.x < KITE_X) {
        gate.passed = true
        if (Math.abs(w.y - noteY(gate.note)) < w.gap / 2) {
          w.passed++
          setScore(w.passed)
        } else w.bumps++
      }
    }
    paint(cv, w, noteY)
    if (w.gates.every((x) => x.passed)) end()
  })

  return (
    <DrillPage
      room="voice"
      title="🪁 Cloud kite"
      intro="Your voice flies the kite. Sing higher to climb, lower to dive, and slip through the gaps in the clouds."
      mic
    >
      <div className="card">
        <p>
          Gaps cleared: <strong>{score}</strong> of {GATES} <span className="pill">Level {level + 1}</span>
        </p>
        <canvas ref={canvas} width={W} height={H} className="drill-canvas" style={{ display: playing ? 'block' : 'none' }} />
        {!playing && (
          <>
            {over && <p className="big-number">{over.passed} gaps cleared</p>}
            <p className="muted">
              Bottom of the sky is {noteName(range.low)}, top is {noteName(range.high)}. When you're quiet, the kite sinks slowly, so breathe between clouds.
            </p>
            <button type="button" className="primary" onClick={() => start().catch(() => {})}>
              {over ? 'Fly again' : 'Fly'}
            </button>
          </>
        )}
        {playing && (
          <button type="button" onClick={end}>
            Land
          </button>
        )}
        {s.error && <p className="bad">{s.error}</p>}
      </div>
      <Why>Steering builds control: moving your voice to exactly the height you want, without stopping to think about notes.</Why>
    </DrillPage>
  )
}

function paint(cv: HTMLCanvasElement, w: World, noteY: (n: number) => number) {
  const g = cv.getContext('2d')!
  const sky = g.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#2b2350')
  sky.addColorStop(1, '#5a3a5e')
  g.fillStyle = sky
  g.fillRect(0, 0, W, H)
  for (const gate of w.gates) {
    if (gate.x < -80 || gate.x > W + 80) continue
    const mid = noteY(gate.note)
    g.fillStyle = gate.passed ? 'rgba(220,214,240,.35)' : 'rgba(235,230,250,.85)'
    cloud(g, gate.x, 0, mid - w.gap / 2)
    cloud(g, gate.x, mid + w.gap / 2, H)
  }
  // Kite: a diamond with a trailing string.
  g.save()
  g.translate(KITE_X, w.y)
  g.strokeStyle = '#ffd9cc'
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(-14, 6)
  g.quadraticCurveTo(-45, 30 + Math.sin(performance.now() / 150) * 6, -85, 22)
  g.stroke()
  g.fillStyle = '#ff8a6a'
  g.beginPath()
  g.moveTo(22, 0)
  g.lineTo(0, -15)
  g.lineTo(-18, 0)
  g.lineTo(0, 15)
  g.fill()
  g.fillStyle = '#9b82ff'
  g.beginPath()
  g.moveTo(22, 0)
  g.lineTo(0, 15)
  g.lineTo(-18, 0)
  g.fill()
  g.restore()
}

/** A column of puffs between two heights. */
function cloud(g: CanvasRenderingContext2D, x: number, from: number, to: number) {
  if (to <= from) return
  g.beginPath()
  g.roundRect(x - 26, from - (from === 0 ? 30 : 0), 52, to - from + (from === 0 ? 30 : 30), 24)
  g.fill()
  for (let y = from + 18; y < to - 8; y += 30) {
    g.beginPath()
    g.arc(x + (Math.floor(y / 30) % 2 ? 20 : -20), y, 20, 0, 7)
    g.fill()
  }
}
