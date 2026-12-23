import { useState, useMemo } from 'react'
import { noteName } from '../../audio/notes'
import { Term } from '../../shell/lessons/Term'
import { Why } from '../../shell/lessons/Why'
import { setLens, useLens } from '../../shell/settings/settings'
import { useTranscriber } from '../../words/asr'
import { contour, voiceStats } from './measure'
import { breathGaps, longRuns, perBar, pocket } from './rhythm'
import type { SessionResult } from './session'
import { AsrBox, SchemeView } from './words/parts'

const LIST = [
  ['booth.pocket', 'Pocket'],
  ['booth.rhythm', 'Rhythm'],
  ['booth.delivery', 'Delivery'],
  ['booth.breath', 'Breath'],
  ['booth.rhymeScheme', 'Rhyme scheme'],
] as const

/** Lens switches plus a panel for each one that is on. Everything here is a measurement, never a rating. */
export function LensPanels({ r }: { r: SessionResult }) {
  const on = [useLens('booth.pocket'), useLens('booth.rhythm'), useLens('booth.delivery'), useLens('booth.breath'), useLens('booth.rhymeScheme')]
  return (
    <div className="lens-panel">
      <div className="row">
        <span className="muted">
          <Term id="lens">Lenses</Term>:
        </span>
        {LIST.map(([id, name], i) => (
          <label key={id}>
            <input type="checkbox" checked={on[i]} onChange={(e) => setLens(id, e.target.checked)} /> {name}
          </label>
        ))}
      </div>
      {on[0] && <PocketLens r={r} />}
      {on[1] && <RhythmLens r={r} />}
      {on[2] && <DeliveryLens r={r} />}
      {on[3] && <BreathLens r={r} />}
      {on[4] && <RhymeLens r={r} />}
    </div>
  )
}

export const leanText = (ms: number): string =>
  Math.abs(ms) < 8 ? 'right on the beat' : `${Math.abs(Math.round(ms))} ms ${ms < 0 ? 'ahead of' : 'behind'} the beat`

function PocketLens({ r }: { r: SessionResult }) {
  const p = pocket(r.onsets, r.bpm)
  if (!p.offsets.length) return null
  const half = 7500 / r.bpm
  return (
    <div className="lens-panel">
      <h3>
        <Term id="pocket">Pocket</Term>
      </h3>
      <p>
        You sit <strong>{leanText(p.lean)}</strong>, and most syllables land within <strong>{Math.round(p.spread)} ms</strong> of that spot.
      </p>
      <svg viewBox="0 0 800 70" className="contour" role="img" aria-label="Each syllable's distance from the beat">
        <line x1={400} x2={400} y1={5} y2={50} stroke="var(--accent)" />
        {p.offsets.map((o, i) => (
          <circle key={i} cx={400 + (o / half) * 380} cy={14 + (i % 4) * 9} r={4} fill="var(--accent-2)" opacity={0.75} />
        ))}
        <text x={8} y={64} fontSize={12} fill="var(--muted)">
          ← ahead
        </text>
        <text x={400} y={64} fontSize={12} fill="var(--muted)" textAnchor="middle">
          on the beat
        </text>
        <text x={792} y={64} fontSize={12} fill="var(--muted)" textAnchor="end">
          behind →
        </text>
      </svg>
      <Why>Sitting a little behind or ahead can be a style choice. What shows control is a small spread: landing in the same spot every time.</Why>
    </div>
  )
}

function RhythmLens({ r }: { r: SessionResult }) {
  const bars = perBar(r.onsets, r.bars)
  const max = Math.max(1, ...bars)
  const rests: number[] = []
  for (let b = 0; b < r.bars * 4; b++) if (!r.onsets.some((o) => o >= b - 0.125 && o < b + 0.875)) rests.push(b)
  return (
    <div className="lens-panel">
      <h3>Rhythm</h3>
      <svg viewBox={`0 0 800 100`} className="contour" role="img" aria-label="Syllables in each bar">
        {bars.map((n, i) => {
          const w = 780 / bars.length
          const h = (n / max) * 62
          return (
            <g key={i}>
              <rect x={10 + i * w + 3} width={Math.min(60, w - 6)} y={80 - h} height={h} rx={3} fill="var(--accent)" />
              <text x={10 + i * w + 3 + Math.min(60, w - 6) / 2} y={74 - h} fontSize={12} fill="var(--text)" textAnchor="middle">
                {n}
              </text>
              <text x={10 + i * w + 3 + Math.min(60, w - 6) / 2} y={95} fontSize={11} fill="var(--muted)" textAnchor="middle">
                {i + 1}
              </text>
            </g>
          )
        })}
      </svg>
      <p className="small-text">
        Syllables heard in each <Term id="bar">bar</Term>: {bars.reduce((a, b) => a + b, 0)} in total.{' '}
        {rests.length ? `Empty beats (rests): ${rests.length} of ${r.bars * 4}.` : 'No empty beats: you filled every one.'}
      </p>
      <Why>Changes in how busy each bar is are one of the main things a listener hears as flow. Rests give words room to land.</Why>
    </div>
  )
}

function DeliveryLens({ r }: { r: SessionResult }) {
  const c = useMemo(() => contour(r.voice, r.sampleRate), [r])
  const s = voiceStats(c)
  const W = 800
  const T = r.voice.length / r.sampleRate || 1
  const mids = c.filter((p) => p.midi !== null).map((p) => p.midi!)
  const lo = Math.min(...mids, 60) - 1
  const hi = Math.max(...mids, 50) + 1
  const top = Math.max(...c.map((p) => p.db), -60)
  const loud = c.map((p, i) => `${i ? 'L' : 'M'}${((p.t / T) * W).toFixed(1)},${(78 - Math.max(0, (p.db - top + 40) / 40) * 70).toFixed(1)}`).join('')
  return (
    <div className="lens-panel">
      <h3>Delivery</h3>
      <svg viewBox={`0 0 ${W} 170`} className="contour" role="img" aria-label="Loudness and pitch through the verse">
        {Array.from({ length: r.bars }, (_, b) => {
          const x = ((b * 240) / r.bpm / T) * W
          return <line key={b} x1={x} x2={x} y1={0} y2={170} stroke="var(--line)" />
        })}
        <path d={loud} fill="none" stroke="var(--accent)" strokeWidth={2} />
        {c.map((p, i) => p.midi !== null && <circle key={i} cx={(p.t / T) * W} cy={164 - ((p.midi - lo) / (hi - lo)) * 74} r={2} fill="var(--accent-2)" />)}
        <text x={6} y={14} fontSize={12} fill="var(--accent)">
          Loudness
        </text>
        <text x={6} y={98} fontSize={12} fill="var(--accent-2)">
          Pitch
        </text>
      </svg>
      <p className="small-text">
        Loud-to-quiet range: {Math.round(s.dynamics)} <Term id="decibel">dB</Term>.{' '}
        {s.pitch !== null && `Your voice centres on ${noteName(Math.round(s.pitch))} and moves across about ${Math.round(s.movement)} semitones.`}
      </p>
      <Why>A flat line for a whole verse sounds the same all the way through. Whether to change it, and where, is up to you.</Why>
    </div>
  )
}

function BreathLens({ r }: { r: SessionResult }) {
  const gaps = breathGaps(r.voice, r.sampleRate, 0, r.bpm)
  const first = r.onsets[0] ?? 0
  const last = r.onsets[r.onsets.length - 1] ?? 0
  const runs = longRuns(gaps, first, last)
  const W = 800
  const x = (b: number) => (b / (r.bars * 4)) * W
  const bar = (b: number) => Math.floor(b / 4 + 0.05) + 1
  return (
    <div className="lens-panel">
      <h3>Breath</h3>
      <svg viewBox={`0 0 ${W} 44`} className="contour" role="img" aria-label="Where the gaps fall">
        {runs.map((g, i) => (
          <rect key={`r${i}`} x={x(g.from)} width={x(g.to) - x(g.from)} y={0} height={44} fill="#ffb057" opacity={0.25} />
        ))}
        {gaps.map((g, i) => (
          <rect key={i} x={x(g.from)} width={Math.max(2, x(g.to) - x(g.from))} y={10} height={24} rx={3} fill="#5db7ff" />
        ))}
        {Array.from({ length: r.bars }, (_, b) => (
          <line key={b} x1={x(b * 4)} x2={x(b * 4)} y1={0} y2={44} stroke="var(--line)" />
        ))}
      </svg>
      <p className="small-text">
        Blue = a gap of 0.2 seconds or more, enough for a quick breath.{' '}
        {runs.length ? (
          <span className="warn">
            {runs.map((g) => `Bars ${bar(g.from)} to ${bar(g.to - 0.1)}`).join(' and ')} {runs.length === 1 ? 'runs' : 'run'} more than 2 bars with no room to breathe.
          </span>
        ) : (
          'Every stretch has room for a breath within 2 bars.'
        )}
      </p>
      <Why>Running out of air makes the ends of lines quiet and rushed. Knowing where the gaps are lets you plan breaths before you record.</Why>
    </div>
  )
}

function RhymeLens({ r }: { r: SessionResult }) {
  const t = useTranscriber()
  const [text, setText] = useState('')
  return (
    <div className="lens-panel">
      <h3>
        <Term id="rhyme-scheme">Rhyme scheme</Term>
      </h3>
      <label className="stack">
        The words you said, one bar per line
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <button
        type="button"
        className="small"
        style={{ marginTop: '0.5rem' }}
        disabled={t.phase !== 'idle'}
        onClick={async () => {
          const h = await t.run(r.voice, r.sampleRate)
          if (!h) return
          // Break the words into bars using when each one was said.
          const bars: string[][] = Array.from({ length: r.bars }, () => [])
          for (const w of h.words) bars[Math.max(0, Math.min(r.bars - 1, Math.floor((w.start * r.bpm) / 240 + 0.03)))].push(w.text)
          setText(bars.map((b) => b.join(' ')).join('\n').trim())
        }}
      >
        Write down what I said
      </button>
      <AsrBox t={t} />
      <SchemeView text={text} />
      <Why>Rhyme is a sound pattern, so it's easier to hear than to see. The colours make it visible.</Why>
    </div>
  )
}
