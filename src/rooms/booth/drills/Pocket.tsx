import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { scheduleClick } from '../../../audio/engine'
import { playDrum } from '../../../audio/drums'
import { db } from '../../../db/db'
import { useDrill } from '../../../shell/difficulty'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { logDrill } from '../../../shell/progress/logDrill'
import { DrillPage } from '../../../ui/DrillPage'
import { NumberField } from '../../../ui/NumberField'
import { BeatLight, BeatPicker, CalGate, FlowMap, SessionActions, useSetup } from '../parts'
import { followBeat, pocket } from '../rhythm'
import { useSession, type SessionResult } from '../session'
import { leanText } from '../lenses'

const INTRO = 2

export function VanishingMetronome() {
  const [setup, setSetup] = useSetup()
  const { level } = useDrill('vanish')
  const s = useSession()
  const silent = 2 + Math.min(2, Math.floor(level / 3))
  const [res, setRes] = useState<{ r: SessionResult; drift: number | null; line: { beat: number; offsetMs: number }[]; silent: number } | null>(null)
  const busy = s.phase !== 'idle'
  const backAt = (INTRO + silent) * 4

  async function go() {
    setRes(null)
    const r = await s.run({ bpm: setup.bpm, bars: INTRO + silent + 1, beat: 'click', muted: (b) => b >= INTRO * 4 && b < backAt })
    if (!r) return
    const line = followBeat(r.onsets, r.bpm)
    const avg = (xs: { offsetMs: number }[]) => xs.reduce((a, x) => a + x.offsetMs, 0) / xs.length
    const before = line.filter((x) => x.beat >= 2 && x.beat < INTRO * 4)
    const end = line.filter((x) => x.beat >= backAt - 3 && x.beat <= backAt)
    const drift = before.length >= 3 && end.length >= 2 ? avg(end) - avg(before) : null
    setRes({ r, drift, line, silent })
    if (drift !== null)
      await logDrill({ drill: 'vanish', branch: 'pocket', skill: 'hold-tempo', value: Math.abs(drift), unit: 'ms drift', met: Math.abs(drift) <= 80 - level * 6, maxLevel: 8, score: -Math.abs(drift) })
  }

  return (
    <DrillPage
      room="booth"
      title="🫥 Vanishing metronome"
      intro="Clap or say “ta” on every beat. The click disappears for a few bars, then comes back. Did you hold the tempo?"
      mic
      headphones
      lesson={{
        id: 'booth.vanish',
        title: 'The clock inside you',
        steps: [
          {
            heading: 'Keep counting when it goes quiet',
            body: (
              <p>
                A <Term id="metronome">metronome</Term> keeps time for you. Turning it off for a moment shows whether you were keeping time too, like closing
                your eyes on a balance beam. Nod, tap a foot, or count "1, 2, 3, 4" in your head.
              </p>
            ),
            examples: [
              {
                label: 'Click that vanishes',
                play: (c) => {
                  const t = c.currentTime + 0.1
                  for (let i = 0; i < 12; i++) if (i < 4 || i >= 8) scheduleClick(c, t + i * 0.6, { accent: i % 4 === 0 })
                },
              },
            ],
          },
        ],
      }}
    >
      <CalGate>
        <div className="card">
          <div className="row">
            <span className="pill">Level {level + 1}</span>
            <label>
              <Term id="bpm">BPM</Term> <NumberField value={setup.bpm} min={50} max={160} onCommit={(bpm) => setSetup({ bpm })} width="5rem" />
            </label>
            <span className="muted">
              {INTRO} bars with the click, {silent} bars alone
            </span>
          </div>
          <div className="row" style={{ marginTop: '0.75rem' }}>
            <button type="button" className="primary" onClick={go} disabled={busy}>
              {res ? 'Go again' : 'Start'}
            </button>
            <BeatLight getBeat={s.getBeat} active={busy} text={(b) => (b < INTRO * 4 ? 'With the click' : b < backAt ? '🫥 On your own, keep going' : 'It’s back!')} />
          </div>
          {s.error && <p className="bad">{s.error}</p>}
          {res &&
            (res.drift === null ? (
              <p className="warn">I didn't hear enough claps to measure. Clap or say "ta" once on every beat, close to the mic.</p>
            ) : (
              <>
                <p className="big-number">{Math.abs(Math.round(res.drift))} ms</p>
                <p>
                  {Math.abs(res.drift) < 15
                    ? 'The click came back right where you were.'
                    : `By the time the click came back you had drifted ${res.drift > 0 ? 'late, so you slowed down' : 'early, so you sped up'} a little.`}
                </p>
                <DriftGraph line={res.line} from={INTRO * 4} to={(INTRO + res.silent) * 4} beats={(INTRO + res.silent + 1) * 4} />
              </>
            ))}
        </div>
        <Why>Beats have breaks where the drums drop out. If your inner clock is steady, you land exactly when they come back.</Why>
      </CalGate>
    </DrillPage>
  )
}

function DriftGraph({ line, from, to, beats }: { line: { beat: number; offsetMs: number }[]; from: number; to: number; beats: number }) {
  const max = Math.max(100, ...line.map((l) => Math.abs(l.offsetMs)))
  const x = (b: number) => 20 + (b / beats) * 770
  const y = (ms: number) => 60 + (ms / max) * 48
  return (
    <svg viewBox="0 0 800 120" className="contour" role="img" aria-label="How far each clap was from the beat">
      <rect x={x(from)} width={x(to) - x(from)} y={0} height={120} fill="var(--accent)" opacity={0.12} />
      <line x1={0} x2={800} y1={60} y2={60} stroke="var(--accent)" />
      <text x={6} y={14} fontSize={12} fill="var(--muted)">
        early
      </text>
      <text x={6} y={114} fontSize={12} fill="var(--muted)">
        late
      </text>
      <text x={(x(from) + x(to)) / 2} y={14} fontSize={12} fill="var(--muted)" textAnchor="middle">
        no click here
      </text>
      <polyline points={line.map((l) => `${x(l.beat)},${y(l.offsetMs)}`).join(' ')} fill="none" stroke="var(--accent-2)" strokeWidth={2} />
      {line.map((l, i) => (
        <circle key={i} cx={x(l.beat)} cy={y(l.offsetMs)} r={4} fill="var(--accent-2)" />
      ))}
    </svg>
  )
}

interface Ladder {
  bpm: number
  window: number
  best: number
  misses: number
}

/** A window wider than this could be passed by random timing, so it tightens as slots get shorter. */
export const fairWindow = (bpm: number, wanted: number): number => Math.min(wanted, Math.round((15000 / bpm) * 0.16))

export function TempoLadder() {
  const [setup, setSetup] = useSetup([4, 8])
  const saved = useLiveQuery(async () => ((await db.kv.get('ladder'))?.value as Ladder | undefined) ?? null, [])
  const l: Ladder = saved ?? { bpm: Math.max(60, setup.bpm - 10), window: 25, best: 0, misses: 0 }
  const put = (p: Partial<Ladder>) => db.kv.put({ key: 'ladder', value: { ...l, ...p } })
  const s = useSession()
  const [res, setRes] = useState<{ r: SessionResult; spread: number; lean: number; ok: boolean; enough: boolean; next: number; win: number } | null>(null)
  const busy = s.phase !== 'idle'
  const win = fairWindow(l.bpm, l.window)

  async function go() {
    setRes(null)
    const r = await s.run({ bpm: l.bpm, bars: setup.bars, beat: setup.beat })
    if (!r) return
    const p = pocket(r.onsets, r.bpm)
    const enough = r.onsets.length >= r.bars * 3
    const ok = enough && p.spread <= win
    const misses = ok ? 0 : l.misses + 1
    // Two misses in a row: step back a rung rather than getting stuck.
    const next = ok ? Math.min(180, l.bpm + 4) : misses >= 2 ? Math.max(50, l.bpm - 4) : l.bpm
    setRes({ r, spread: p.spread, lean: p.lean, ok, enough, next, win })
    if (!enough) return
    await put({ bpm: next, misses: misses >= 2 ? 0 : misses, best: ok ? Math.max(l.best, r.bpm) : l.best })
    await logDrill({ drill: 'ladder', branch: 'pocket', skill: 'tempo-ladder', value: r.bpm, unit: 'BPM', met: ok, score: ok ? r.bpm : undefined })
    await logDrill({ drill: 'ladder-grid', branch: 'pocket', skill: 'on-grid', value: p.spread, unit: 'ms spread', met: ok, score: -p.spread })
  }

  return (
    <DrillPage
      room="booth"
      title="🪜 Tempo ladder"
      intro="Rap the same verse again and again. Each clean round makes the beat a little faster."
      mic
      headphones
      lesson={{
        id: 'booth.ladder',
        title: 'Slow is how you get fast',
        steps: [
          {
            heading: 'Clean first, quick later',
            body: (
              <p>
                Typists learn accuracy before speed, because speeding up a mistake only makes a faster mistake. Pick words you know by heart and start slower
                than feels necessary.
              </p>
            ),
            examples: [
              { label: 'One rung slower', play: (c) => [0, 1, 2, 3].forEach((i) => playDrum(c, i % 2 ? 'snare' : 'kick', c.currentTime + 0.1 + i * 0.75)) },
              { label: 'One rung faster', play: (c) => [0, 1, 2, 3].forEach((i) => playDrum(c, i % 2 ? 'snare' : 'kick', c.currentTime + 0.1 + i * 0.6)) },
            ],
          },
        ],
      }}
    >
      <CalGate>
        <div className="card">
          <BeatPicker setup={{ ...setup, bpm: l.bpm }} onChange={(p) => (p.bpm && put({ bpm: p.bpm }), setSetup(p))} bars={[4, 8]} disabled={busy} />
          <div className="row" style={{ marginTop: '0.75rem' }}>
            <label>
              My target <Term id="spread">spread</Term>
              <select value={l.window} disabled={busy} onChange={(e) => put({ window: Number(e.target.value) })}>
                <option value={35}>35 ms (easy)</option>
                <option value={25}>25 ms (medium)</option>
                <option value={18}>18 ms (tight)</option>
                <option value={12}>12 ms (very tight)</option>
              </select>
            </label>
            {win < l.window && <span className="muted small-text">At {l.bpm} BPM the slots are smaller, so {win} ms is used.</span>}
            {l.best > 0 && <span className="pill">Highest clean rung: {l.best} BPM</span>}
          </div>
          <div className="row" style={{ marginTop: '0.75rem' }}>
            <button type="button" className="primary" onClick={go} disabled={busy}>
              ● Record at {l.bpm} BPM
            </button>
            <BeatLight getBeat={s.getBeat} active={busy} />
          </div>
          {s.error && <p className="bad">{s.error}</p>}
          {res && (
            <>
              {!res.enough ? (
                <p className="warn">I only heard {res.r.onsets.length} syllables, too few to measure. This round doesn't count.</p>
              ) : (
                <p style={{ marginTop: '0.75rem' }}>
                  <span className="big-number">{Math.round(res.spread)} ms</span> spread, target {res.win} ms. You sat {leanText(res.lean)}.{' '}
                  <strong>
                    {res.ok ? `Clean. Next rung: ${res.next} BPM.` : res.next < res.r.bpm ? `Let's step back to ${res.next} BPM and rebuild.` : 'Not yet. Same speed again.'}
                  </strong>
                </p>
              )}
              <FlowMap bars={res.r.bars} bpm={res.r.bpm} layers={[{ onsets: res.r.onsets, color: 'var(--accent-2)' }]} showPocket />
              <SessionActions r={res.r} drill="tempo ladder" results={{ 'spread ms': Math.round(res.spread) }} />
            </>
          )}
        </div>
        <Why>The spread is how far your syllables scatter around your usual spot. If it stays small as the beat speeds up, the words are truly in your mouth.</Why>
      </CalGate>
    </DrillPage>
  )
}
