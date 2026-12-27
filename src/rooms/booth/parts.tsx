import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type ReactNode, useMemo } from 'react'
import { rapFocus } from '../../shell/focus'
import { FocusPoint } from '../../shell/FocusPoint'
import { Link } from 'react-router'
import type { BeatKind } from '../../audio/beat'
import { getAudioContext, resumeAudio } from '../../audio/engine'
import { playDrum } from '../../audio/drums'
import { detectBpm, firstHit, mono } from '../../audio/tempo'
import { db, getBlob, type UserBeat } from '../../db/db'
import { useCalibration } from '../../shell/latency/latencyStore'
import { Term } from '../../shell/lessons/Term'
import { useSettings } from '../../shell/settings/settings'
import { NumberField } from '../../ui/NumberField'
import { useSave } from '../../ui/useSave'
import { useFrame } from '../voice/parts'
import { playBack, saveSession, type SessionResult } from './session'
import type { Take } from '../../db/db'
import './booth.css'

/** Timing numbers are meaningless until latency has been measured, so timing drills wait for it. */
export function CalGate({ children }: { children: ReactNode }) {
  const cal = useCalibration()
  if (cal === undefined) return null
  if (cal) return <>{children}</>
  return (
    <div className="banner warn">
      <p>
        <strong>Calibrate first.</strong> This drill measures timing in <Term id="ms">milliseconds</Term>. Without calibration,
        your Chromebook's own delay would make you look late even when you aren't.
      </p>
      <Link to="/setup/calibrate">Calibrate now (about a minute) →</Link>
    </div>
  )
}

export interface Setup {
  beat: BeatKind
  bpm: number
  bars: number
}

/**
 * The beat, tempo and length you last used, shared by all Booth drills.
 * A drill that only offers some lengths passes them, and gets the nearest one.
 */
export function useSetup(lengths?: number[]): [Setup, (p: Partial<Setup>) => void] {
  const bpm = useSettings().defaultBpm
  const saved = useLiveQuery(async () => (await db.kv.get('boothSetup'))?.value as Partial<Setup> | undefined, [])
  const s: Setup = { beat: 'boombap', bpm, bars: 4, ...saved }
  const bars = lengths ? lengths.reduce((a, b) => (Math.abs(b - s.bars) < Math.abs(a - s.bars) ? b : a)) : s.bars
  return [{ ...s, bars }, (p) => void db.kv.put({ key: 'boothSetup', value: { ...s, ...p } })]
}

export function BeatPicker({ setup, onChange, bars, disabled }: { setup: Setup; onChange: (p: Partial<Setup>) => void; bars?: number[]; disabled?: boolean }) {
  const beats = useLiveQuery(() => db.beats.orderBy('at').reverse().toArray(), [], [] as UserBeat[])
  const [adding, setAdding] = useState(false)
  const taps = useRef<number[]>([])

  function tap() {
    const now = performance.now()
    if (taps.current.length && now - taps.current[taps.current.length - 1] > 2000) taps.current = []
    taps.current = [...taps.current.slice(-7), now]
    const t = taps.current
    if (t.length >= 4) onChange({ bpm: Math.max(40, Math.min(200, Math.round(60000 / ((t[t.length - 1] - t[0]) / (t.length - 1))))) })
  }

  return (
    <>
      <div className="row">
        <label>
          Beat
          <select
            value={setup.beat}
            disabled={disabled}
            onChange={(e) => {
              const beat = e.target.value as BeatKind
              const user = beats.find((b) => `user:${b.id}` === beat)
              onChange(user ? { beat, bpm: user.bpm } : { beat })
            }}
          >
            <option value="click">Click only</option>
            <option value="simple">Simple drums</option>
            <option value="boombap">Boom-bap drums</option>
            <option value="trap">Trap drums</option>
            {beats.map((b) => (
              <option key={b.id} value={`user:${b.id}`}>
                🔁 {b.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <Term id="bpm">BPM</Term> <NumberField value={setup.bpm} min={40} max={200} onCommit={(bpm) => onChange({ bpm })} width="5rem" />
        </label>
        <button type="button" className="small" onClick={tap} disabled={disabled} title="Tap at least 4 times in time with the beat">
          Tap tempo
        </button>
        {bars && (
          <label>
            <Term id="bar">Bars</Term>
            <select value={setup.bars} disabled={disabled} onChange={(e) => onChange({ bars: Number(e.target.value) })}>
              {bars.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
        )}
        <button type="button" className="small" onClick={() => setAdding(!adding)} disabled={disabled}>
          {adding ? 'Close' : '+ Load my beat'}
        </button>
      </div>
      {adding && (
        <AddBeat
          onAdded={(id, bpm) => {
            onChange({ beat: `user:${id}`, bpm })
            setAdding(false)
          }}
        />
      )}
      {beats.length > 0 && setup.beat.startsWith('user:') && !disabled && (
        <button
          type="button"
          className="small danger"
          style={{ marginTop: '0.5rem' }}
          onClick={async () => {
            const b = beats.find((x) => `user:${x.id}` === setup.beat)
            if (!b || !confirm(`Remove "${b.name}" from the Booth? Your original file isn't touched.`)) return
            onChange({ beat: 'boombap' })
            // This picker may have its own setup, so the shared one has to let go of the beat too.
            const shared = (await db.kv.get('boothSetup'))?.value as Partial<Setup> | undefined
            if (shared?.beat === setup.beat) await db.kv.put({ key: 'boothSetup', value: { ...shared, beat: 'boombap' } })
            await db.blobs.delete(b.audioId)
            await db.beats.delete(b.id!)
          }}
        >
          Remove this beat
        </button>
      )}
    </>
  )
}

/** Load a BandLab export: guess tempo and first beat, let the user check by ear, then save. */
function AddBeat({ onAdded }: { onAdded: (id: number, bpm: number) => void }) {
  const [file, setFile] = useState<{ blob: Blob; name: string; buf: AudioBuffer } | null>(null)
  const [bpm, setBpm] = useState(90)
  const [alts, setAlts] = useState<number[]>([])
  const [down, setDown] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const stop = useRef<(() => void) | null>(null)
  const vaultLoops = useLiveQuery(() => db.vault.where('kind').equals('loop').toArray(), [], [])
  useEffect(() => () => stop.current?.(), [])

  async function open(blob: Blob, name: string) {
    setBusy(true)
    setErr('')
    try {
      const buf = await getAudioContext().decodeAudioData(await blob.arrayBuffer())
      const x = mono(buf)
      const d = detectBpm(x, buf.sampleRate)
      setBpm(d.bpm)
      setAlts(d.alternatives)
      setDown(firstHit(x, buf.sampleRate))
      setFile({ blob, name, buf })
    } catch {
      setErr("Chrome couldn't open that file. Export it from BandLab as WAV or MP3 and try again.")
    }
    setBusy(false)
  }

  /** Plays the beat with clicks on top, so you can hear whether they line up. */
  async function check() {
    stop.current?.()
    const c = await resumeAudio()
    const src = c.createBufferSource()
    src.buffer = file!.buf
    const g = c.createGain()
    g.gain.value = 0.6
    src.connect(g).connect(c.destination)
    const t0 = c.currentTime + 0.1
    src.start(t0, down)
    src.stop(t0 + (16 * 60) / bpm)
    for (let i = 0; i < 16; i++) playDrum(c, 'rim', t0 + (i * 60) / bpm, 1, g)
    stop.current = () => {
      try {
        src.stop()
      } catch {
        /* finished */
      }
      g.disconnect()
    }
  }

  return (
    <div className="add-beat">
      <div className="row">
        <input type="file" accept="audio/*" onChange={(e) => e.target.files?.[0] && open(e.target.files[0], e.target.files[0].name.replace(/\.[^.]+$/, ''))} />
        {vaultLoops.length > 0 && (
          <label>
            or from vault
            <select
              value=""
              onChange={async (e) => {
                const v = vaultLoops.find((x) => x.id === Number(e.target.value))
                const b = v?.audioId ? await getBlob(v.audioId) : null
                if (v && b) open(b, v.title)
              }}
            >
              <option value="">Pick a loop…</option>
              {vaultLoops.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {busy && <p className="muted">Listening to your beat…</p>}
      {err && <p className="bad">{err}</p>}
      {file && (
        <>
          <p style={{ marginTop: '0.75rem' }}>
            My guess is <strong>{bpm} BPM</strong>. If you know the real number from BandLab, use that. Press check: the clicks should land right on the beat.
          </p>
          <div className="row">
            <label>
              BPM <NumberField value={bpm} min={40} max={200} onCommit={setBpm} width="5.5rem" decimals />
            </label>
            {alts.map((a) => (
              <button key={a} type="button" className="small" onClick={() => setBpm(a)}>
                Try {a}
              </button>
            ))}
            <span>
              First beat at {down.toFixed(2)}s{' '}
              <button type="button" className="small" onClick={() => setDown(Math.max(0, down - 0.01))} aria-label="Move first beat earlier">
                −
              </button>{' '}
              <button type="button" className="small" onClick={() => setDown(down + 0.01)} aria-label="Move first beat later">
                +
              </button>
            </span>
            <button type="button" onClick={check}>
              ▶ Check with clicks
            </button>
            <button
              type="button"
              className="primary"
              onClick={async () => {
                stop.current?.()
                const audioId = (await db.blobs.add({ blob: file.blob })) as number
                const id = (await db.beats.add({ at: Date.now(), name: file.name, audioId, bpm, downbeat: down })) as number
                onAdded(id, bpm)
              }}
            >
              It lines up, save
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export interface FlowLayer {
  onsets: number[]
  color: string
  opacity?: number
  label?: string
}

/** Bars as rows of 16 slots, with a dot exactly where each syllable landed. */
export function FlowMap({
  bars,
  layers,
  targets = [],
  getBeat,
  live = false,
  showPocket = false,
  bpm,
  labels,
  div = 4,
}: {
  bars: number
  layers: FlowLayer[]
  targets?: number[]
  getBeat?: () => number | null
  live?: boolean
  /** Colour dots by early / on / late. Information, not a grade. */
  showPocket?: boolean
  bpm?: number
  labels?: (bar: number) => string | undefined
  div?: number
}) {
  const head = useRef<SVGLineElement>(null)
  const W = 800
  const L = 46
  const R = 34
  const x = (beat: number) => L + (beat / 4) * (W - L)
  const y = (bar: number) => bar * R + R / 2 + 2
  const H = bars * R + 6
  useFrame(live, () => {
    const b = getBeat?.()
    const el = head.current
    if (!el) return
    if (b == null || b < 0 || b >= bars * 4) {
      el.setAttribute('opacity', '0')
      return
    }
    const bar = Math.floor(b / 4)
    el.setAttribute('opacity', '1')
    el.setAttribute('x1', String(x(b - bar * 4)))
    el.setAttribute('x2', String(x(b - bar * 4)))
    el.setAttribute('y1', String(y(bar) - R / 2))
    el.setAttribute('y2', String(y(bar) + R / 2))
  })
  /** Which bar a syllable belongs to: one landing just before a bar line is an early "one". */
  const place = (o: number) => {
    const bar = Math.max(0, Math.min(bars - 1, Math.floor(o + 1 / (2 * div)) >= 0 ? Math.floor((o + 1 / (2 * div)) / 4) : 0))
    return { bar, pos: o - bar * 4 }
  }
  const tint = (o: number, base: string) => {
    if (!showPocket || !bpm) return base
    const ms = (o - Math.round(o * div) / div) * (60000 / bpm)
    return ms < -20 ? '#5db7ff' : ms > 20 ? '#ffb057' : 'var(--good)'
  }
  return (
    <div className="flowmap-wrap">
      <svg viewBox={`-6 0 ${W + 12} ${H}`} className="flowmap" role="img" aria-label="Flow map: where each syllable landed">
        {Array.from({ length: bars }, (_, b) => (
          <g key={b}>
            <text x={0} y={y(b) + 4} fontSize={11} fill="var(--muted)">
              {labels?.(b) ?? `Bar ${b + 1}`}
            </text>
            <line x1={L} x2={W} y1={y(b)} y2={y(b)} stroke="var(--line)" />
            {Array.from({ length: 4 * div + 1 }, (_, s) => (
              <line key={s} x1={x(s / div)} x2={x(s / div)} y1={y(b) - (s % div ? 5 : 12)} y2={y(b) + (s % div ? 5 : 12)} stroke={s % div ? 'var(--line)' : '#6f60a3'} />
            ))}
          </g>
        ))}
        {targets.map((t, i) => {
          const p = place(t)
          return <circle key={`t${i}`} cx={x(p.pos)} cy={y(p.bar)} r={8} fill="none" stroke="var(--accent)" strokeWidth={2} />
        })}
        {layers.map((l, i) =>
          l.onsets.map((o, k) => {
            const p = place(o)
            return <circle key={`${i}-${k}`} cx={x(p.pos)} cy={y(p.bar) + (layers.length > 1 && i > 0 ? 6 : 0)} r={5} fill={i === 0 ? tint(o, l.color) : l.color} opacity={l.opacity ?? 1} />
          }),
        )}
        <line ref={head} stroke="#fff" strokeWidth={2} opacity={0} />
      </svg>
      <p className="small-text muted" style={{ margin: 0 }}>
        {layers
          .filter((l) => l.label)
          .map((l) => (
            <span key={l.label} style={{ marginRight: '1rem' }}>
              <span className="dot" style={{ background: l.color, opacity: l.opacity ?? 1 }} /> {l.label}
            </span>
          ))}
        {targets.length > 0 && (
          <span style={{ marginRight: '1rem' }}>
            <span className="dot ring" /> the pattern
          </span>
        )}
        {showPocket && layers[0]?.onsets.length > 0 && (
          <>
            <span className="dot" style={{ background: '#5db7ff' }} /> ahead <span className="dot" style={{ background: 'var(--good)', marginLeft: '0.6rem' }} /> on <span className="dot" style={{ background: '#ffb057', marginLeft: '0.6rem' }} /> behind
          </>
        )}
      </p>
    </div>
  )
}

/** Playback and save buttons for a finished recording. */
export function SessionActions({ r, drill, results, spread, from = 0, focus: showFocus = true }: { r: SessionResult; drill: string; results?: Take['results']; spread?: number; from?: number; focus?: boolean }) {
  const stop = useRef<(() => void) | null>(null)
  const [savedFor, setSavedFor] = useState<SessionResult | null>(null)
  const { save, saving, problem } = useSave()
  const turn = useRef(0)
  const halt = () => {
    turn.current++
    stop.current?.()
    stop.current = null
  }
  useEffect(
    () => () => {
      turn.current++
      stop.current?.()
    },
    [],
  )
  const play = async (beat: boolean) => {
    halt()
    const mine = turn.current
    const end = await playBack(r, beat)
    if (mine === turn.current) stop.current = end
    else end()
  }
  const focus = useMemo(
    // `from` skips bars that were only for listening, so bar numbers match what's on screen.
    () => (showFocus ? rapFocus(r.onsets.filter((o) => o >= from * 4 - 0.12).map((o) => o - from * 4), r.bpm, r.bars - from) : null),
    [r, from, showFocus],
  )
  return (
    <>
    <div className="row">
      <button type="button" onClick={() => play(true)}>
        ▶ With beat
      </button>
      <button type="button" onClick={() => play(false)}>
        ▶ Voice only
      </button>
      <button type="button" onClick={halt}>
        ■
      </button>
      {savedFor === r ? (
        <span className="good">✓ Saved to Takes</span>
      ) : (
        <button
          type="button"
          disabled={saving}
          onClick={() =>
            save(async () => {
              await saveSession(r, drill, results, 'booth', spread)
              setSavedFor(r)
            })
          }
        >
          Save take
        </button>
      )}
    </div>
    {problem}
    <FocusPoint f={focus} />
    </>
  )
}

/** Big count-in / recording indicator. */
export function BeatLight({ getBeat, active, text }: { getBeat: () => number | null; active: boolean; text?: (beat: number) => string }) {
  const [b, setB] = useState<number | null>(null)
  useEffect(() => {
    if (!active) return
    const t = window.setInterval(() => {
      const v = getBeat()
      setB(v === null ? null : Math.floor(v))
    }, 30)
    return () => {
      window.clearInterval(t)
      setB(null)
    }
  }, [active, getBeat])
  if (!active || b === null) return null
  const inBar = ((b % 4) + 4) % 4
  return (
    <div className="row beat-light" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={i === inBar ? 'on' : ''} />
      ))}
      <strong>{b < 0 ? `Get ready… ${5 + b > 0 ? 5 + b : ''}` : (text?.(b) ?? `Bar ${Math.floor(b / 4) + 1}`)}</strong>
    </div>
  )
}
