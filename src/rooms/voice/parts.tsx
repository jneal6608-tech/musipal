import { useEffect, useRef, useState } from 'react'
import type { Capture } from '../../audio/capture'
import { noteName } from '../../audio/notes'
import { encodeWav } from '../../audio/wav'
import { saveTake } from '../../shell/recorder/takes'
import type { Take } from '../../db/db'
import type { RoomTag } from '../../app/rooms'
import { useSave } from '../../ui/useSave'
import type { Reading } from './scoring'
import './voice.css'

/** Shows the note being sung, with a needle for how many cents off it is. */
export function Readout({ live, target }: { live: Reading | null; target?: number }) {
  const midi = live?.midi ?? null
  const ref = target ?? (midi === null ? null : Math.round(midi))
  const cents = midi === null || ref === null ? null : (midi - ref) * 100
  const shown = cents === null ? 0 : Math.max(-100, Math.min(100, cents))
  const ok = cents !== null && Math.abs(cents) <= 25
  return (
    <div className="readout" aria-live="off">
      <div className="readout-note">{midi === null ? '–' : noteName(midi)}</div>
      <div className="needle">
        <span className="needle-zone" />
        <span className={`needle-dot ${ok ? 'ok' : ''}`} style={{ left: `${50 + shown / 2}%`, opacity: cents === null ? 0.15 : 1 }} />
      </div>
      <div className="readout-cents">
        {cents === null
          ? 'Sing a note…'
          : Math.abs(cents) <= 10
            ? 'On the note'
            : `${Math.abs(Math.round(cents))} cents ${cents > 0 ? 'sharp (too high)' : 'flat (too low)'}`}
      </div>
    </div>
  )
}

export interface TargetNote {
  midi: number
  start: number
  end: number
}

/** A still picture of what was sung, with the target notes behind it. */
export function PitchGraph({ readings, targets = [], from, to }: { readings: Reading[]; targets?: TargetNote[]; from: number; to: number }) {
  const v = readings.filter((r) => r.midi !== null && r.t >= from && r.t <= to) as (Reading & { midi: number })[]
  const all = [...v.map((r) => r.midi), ...targets.map((t) => t.midi)]
  if (!all.length) return <p className="muted">No singing was heard.</p>
  const lo = Math.floor(Math.min(...all)) - 1
  const hi = Math.ceil(Math.max(...all)) + 1
  const W = 800
  const H = 220
  const x = (t: number) => ((t - from) / (to - from || 1)) * W
  const y = (m: number) => H - ((m - lo) / (hi - lo)) * H
  let d = ''
  v.forEach((r, i) => {
    const jump = i === 0 || r.t - v[i - 1].t > 0.12
    d += `${jump ? 'M' : 'L'}${x(r.t).toFixed(1)},${y(r.midi).toFixed(1)}`
  })
  const lines = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="pitch-graph" role="img" aria-label="Graph of the pitch you sang">
      {lines.map((m) => (
        <g key={m}>
          <line x1={0} x2={W} y1={y(m)} y2={y(m)} stroke="var(--line)" strokeWidth={0.6} />
          {(lines.length < 16 || m % 2 === 0) && (
            <text x={4} y={y(m) - 2} fontSize={11} fill="var(--muted)">
              {noteName(m)}
            </text>
          )}
        </g>
      ))}
      {targets.map((t, i) => (
        <rect key={i} x={x(t.start)} width={Math.max(2, x(t.end) - x(t.start))} y={y(t.midi + 0.25)} height={y(t.midi - 0.25) - y(t.midi + 0.25)} rx={4} fill="var(--accent)" opacity={0.45} />
      ))}
      <path d={d} fill="none" stroke="var(--accent-2)" strokeWidth={2.5} strokeLinejoin="round" />
    </svg>
  )
}

/** Saves the last attempt as a take. */
export function SaveTakeButton({
  capture,
  room,
  drill,
  bpm,
  results,
}: {
  capture: Capture | null
  room: RoomTag
  drill: string
  bpm?: number
  results?: Take['results']
}) {
  const [saved, setSaved] = useState(false)
  const { save, saving, problem } = useSave()
  useEffect(() => setSaved(false), [capture])
  if (!capture || !capture.samples.length) return null
  return saved ? (
    <span className="good">✓ Saved to Takes</span>
  ) : (
    <>
      <button
        type="button"
        disabled={saving}
        onClick={() =>
          save(async () => {
            const blob = encodeWav(capture.samples, capture.sampleRate)
            await saveTake({ blob, mimeType: 'audio/wav', durationMs: (capture.samples.length / capture.sampleRate) * 1000 }, { room, drill, bpm, results })
            setSaved(true)
          })
        }
      >
        Save take
      </button>
      {problem}
    </>
  )
}

/** Runs a drawing function every animation frame while active. */
export function useFrame(active: boolean, fn: () => void) {
  const f = useRef(fn)
  useEffect(() => {
    f.current = fn
  })
  useEffect(() => {
    if (!active) return
    let raf = 0
    const loop = () => {
      f.current()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [active])
}

const BLACK = new Set([1, 3, 6, 8, 10])

/** A small piano. Highlighted keys can be coloured; tapping calls onKey. */
export function Piano({
  low,
  high,
  marks = {},
  onKey,
}: {
  low: number
  high: number
  marks?: Record<number, string>
  onKey?: (midi: number) => void
}) {
  const keys = Array.from({ length: high - low + 1 }, (_, i) => low + i)
  return (
    <div className="piano">
      {keys.map((m) => {
        const black = BLACK.has(((m % 12) + 12) % 12)
        return (
          <button
            key={m}
            type="button"
            className={`key ${black ? 'black' : 'white'}`}
            style={marks[m] ? { background: marks[m] } : undefined}
            onPointerDown={() => onKey?.(m)}
            disabled={!onKey}
            aria-label={noteName(m)}
          >
            {!black && <span>{noteName(m)}</span>}
          </button>
        )
      })}
    </div>
  )
}
