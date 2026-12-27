import { useEffect, useRef, useState } from 'react'
import { loadUserBeat, startBeat, type BeatKind } from '../../../audio/beat'
import { playDrum } from '../../../audio/drums'
import { resumeAudio } from '../../../audio/engine'
import type { FlowPattern } from '../../../db/db'
import { useDrill } from '../../../shell/difficulty'
import { correctTime } from '../../../shell/latency/analysis'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { logDrill } from '../../../shell/progress/logDrill'
import { FlowGrid } from '../../../shell/vault/FlowGrid'
import { addVaultItem } from '../../../shell/vault/vault'
import { DrillPage } from '../../../ui/DrillPage'
import { BeatLight, BeatPicker, CalGate, FlowMap, SessionActions, useSetup, type Setup } from '../parts'
import { makeBar, matchPattern, tolerance, type PatternMatch } from '../rhythm'
import { useSession, type SessionResult } from '../session'

const emptyBars = (n: number) => Array.from({ length: n }, () => Array<boolean>(16).fill(false))
const toBeats = (bars: boolean[][]) => bars.flatMap((b, i) => b.flatMap((on, s) => (on ? [i * 4 + s / 4] : [])))

/** Loops audio and turns taps into grid slots. */
function useTapLoop() {
  const [playing, setPlaying] = useState(false)
  const ref = useRef<{ c: AudioContext; t0: number; spb: number; stop: () => void } | null>(null)
  const getBeat = () => (ref.current ? (ref.current.c.currentTime - ref.current.t0) / ref.current.spb : null)
  function stop() {
    turn.current++
    ref.current?.stop()
    ref.current = null
    setPlaying(false)
  }
  const turn = useRef(0)
  useEffect(
    () => () => {
      turn.current++
      ref.current?.stop()
    },
    [],
  )
  return {
    playing,
    getBeat,
    stop,
    async play(o: { kind: BeatKind; bpm: number; section?: { fromBar: number; bars: number }; cues?: number[]; cueBars?: number }) {
      stop()
      const mine = turn.current
      const c = await resumeAudio()
      const user = await loadUserBeat(o.kind)
      // Stopped, left the page or pressed again while the song was loading.
      if (mine !== turn.current) return
      const spb = 60 / o.bpm
      const t0 = c.currentTime + 0.2 + 4 * spb
      const b = startBeat(c, { kind: o.kind, bpm: o.bpm, t0, bars: Infinity, user, section: o.section, cues: o.cues, cueBars: o.cueBars })
      ref.current = { c, t0, spb, stop: b.stop }
      setPlaying(true)
    },
    /** Which slot (0-15 per bar) you just tapped, within a loop of `bars` bars. */
    tapSlot(bars: number): { bar: number; slot: number } | null {
      const k = ref.current
      if (!k) return null
      // You tap to what you hear, which is a little later than what was scheduled.
      const t = correctTime(k.c.currentTime, (k.c.outputLatency || 0) * 1000)
      const slot = Math.round(((t - k.t0) / k.spb) * 4)
      if (slot < 0) return null
      const s = slot % (bars * 16)
      return { bar: Math.floor(s / 16), slot: s % 16 }
    },
  }
}

function TapPad({ onTap, disabled, text }: { onTap: () => void; disabled: boolean; text: string }) {
  const f = useRef(onTap)
  useEffect(() => {
    f.current = onTap
  })
  useEffect(() => {
    if (disabled) return
    const h = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || (e.target as HTMLElement).matches('input, textarea, select')) return
      e.preventDefault()
      f.current()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [disabled])
  return (
    <button type="button" className="tap-pad" disabled={disabled} onPointerDown={onTap} onKeyDown={(e) => e.key === ' ' && e.preventDefault()}>
      {text}
    </button>
  )
}

export function Transcribe() {
  const [mode, setMode] = useState<'ear' | 'verse'>('ear')
  return (
    <DrillPage
      room="booth"
      title="📝 Flow transcription"
      intro="Hear a rhythm, tap it, and see it on the grid. First with practice rhythms, then with a verse you love."
      lesson={{
        id: 'booth.transcribe',
        title: 'Writing down a rhythm',
        steps: [
          {
            heading: 'Tap where the syllables start',
            body: (
              <p>
                Art students copy paintings to learn how they were made. You'll copy only the <strong>rhythm</strong> of a verse, never its words. Tap once each time a{' '}
                <Term id="syllable">syllable</Term> begins, like tapping a table along to someone talking.
              </p>
            ),
            examples: [{ label: 'Hear taps on a beat', play: (c) => [0, 0.5, 1, 1.75, 2.5, 3].forEach((b) => playDrum(c, 'rim', c.currentTime + 0.1 + b * 0.62)) }],
          },
        ],
      }}
    >
      <div className="row" style={{ marginBottom: '0.75rem' }}>
        <button type="button" className={mode === 'ear' ? 'primary' : ''} onClick={() => setMode('ear')}>
          Practice rhythms
        </button>
        <button type="button" className={mode === 'verse' ? 'primary' : ''} onClick={() => setMode('verse')}>
          A verse I love
        </button>
      </div>
      {mode === 'ear' ? <EarPractice /> : <VerseTranscriber />}
    </DrillPage>
  )
}

function EarPractice() {
  const [setup] = useSetup()
  const { level } = useDrill('transcribe')
  const loop = useTapLoop()
  const [answer, setAnswer] = useState<number[] | null>(null)
  const [flow, setFlow] = useState<FlowPattern>({ bpm: 80, bars: emptyBars(1) })
  const [result, setResult] = useState<{ right: number; wrong: number; missed: number } | null>(null)
  const bpm = Math.min(90, setup.bpm)

  const hear = (a: number[]) => void loop.play({ kind: 'click', bpm, cues: a, cueBars: 1 })
  function start() {
    const a = makeBar('syncopated', 3 + level)
    setAnswer(a)
    setFlow({ bpm, bars: emptyBars(1) })
    setResult(null)
    hear(a)
  }
  async function check() {
    loop.stop()
    const mine = toBeats(flow.bars)
    const right = mine.filter((b) => answer!.includes(b)).length
    const wrong = mine.length - right
    const missed = answer!.length - right
    setResult({ right, wrong, missed })
    const score = Math.max(0, (right - wrong) / answer!.length)
    await logDrill({ drill: 'transcribe', branch: 'flow', skill: 'transcribe', value: score * 100, unit: '% correct', met: score >= 0.99, maxLevel: 8, score: score * 100 })
  }

  return (
    <div className="card">
      <div className="row">
        <span className="pill">Level {level + 1}</span>
        <button type="button" className="primary" onClick={() => start()}>
          {answer ? 'New rhythm' : 'Play a rhythm'}
        </button>
        {answer && !result && (
          <button type="button" onClick={() => (loop.playing ? loop.stop() : hear(answer))}>
            {loop.playing ? 'Stop' : 'Hear it again'}
          </button>
        )}
      </div>
      {answer && (
        <>
          <BeatLight getBeat={loop.getBeat} active={loop.playing} text={() => 'Looping'} />
          {!result && (
            <TapPad
              text="Tap here (or press space) on each woodblock tap"
              disabled={!loop.playing}
              onTap={() => {
                const s = loop.tapSlot(1)
                if (s) setFlow((f) => ({ ...f, bars: f.bars.map((b, i) => (i === s.bar ? b.map((v, j) => v || j === s.slot) : b)) }))
              }}
            />
          )}
          <p className="small-text muted">Tap a slot below to switch it on or off if a tap landed in the wrong place.</p>
          <FlowGrid flow={flow} onChange={result ? undefined : setFlow} />
          {!result ? (
            <button type="button" className="primary" onClick={check} disabled={!flow.bars.flat().some(Boolean)}>
              Check
            </button>
          ) : (
            <>
              <p className={result.wrong + result.missed === 0 ? 'good' : ''} style={{ marginTop: '0.75rem' }}>
                {result.wrong + result.missed === 0
                  ? '✓ Exactly right.'
                  : `${result.right} right, ${result.missed} missed, ${result.wrong} in the wrong slot. Rings show the real rhythm.`}
              </p>
              <FlowMap bars={1} targets={answer} layers={[{ onsets: toBeats(flow.bars), color: 'var(--accent-2)', label: 'yours' }]} />
            </>
          )}
        </>
      )}
      <Why>If you can hear a rhythm and place it, you can borrow the feel of any flow without borrowing its words.</Why>
    </div>
  )
}

function VerseTranscriber() {
  const [shared] = useSetup()
  const [local, setLocal] = useState<Partial<Setup>>({ beat: 'click' })
  const setup = { ...shared, ...local }
  const [speed, setSpeed] = useState(100)
  const [fromBar, setFromBar] = useState(0)
  const [flow, setFlow] = useState<FlowPattern>({ bpm: setup.bpm, bars: emptyBars(2) })
  const [saved, setSaved] = useState(false)
  const loop = useTapLoop()
  const loaded = setup.beat.startsWith('user:')
  const change = (f: FlowPattern) => {
    setFlow(f)
    setSaved(false)
  }

  return (
    <>
      <div className="card">
        <h3>1. Load the verse</h3>
        <p className="muted small-text">Use an audio file you have. It stays on this Chromebook and is never uploaded.</p>
        <BeatPicker
          setup={setup}
          disabled={loop.playing}
          onChange={(p) => {
            setLocal((l) => ({ ...l, ...p }))
            if (p.bpm) setFlow((f) => ({ ...f, bpm: p.bpm! }))
          }}
        />
        {!loaded && <p className="small-text">Press "+ Load my beat" to add the song.</p>}
      </div>
      {loaded && (
        <div className="card">
          <h3>2. Tap its rhythm</h3>
          <div className="row">
            <span>
              Bars {fromBar + 1} to {fromBar + flow.bars.length}{' '}
              <button type="button" className="small" disabled={loop.playing || fromBar === 0} onClick={() => setFromBar(fromBar - 1)}>
                ← Earlier
              </button>{' '}
              <button type="button" className="small" disabled={loop.playing} onClick={() => setFromBar(fromBar + 1)}>
                Later →
              </button>
            </span>
            <label>
              Speed
              <select value={speed} disabled={loop.playing} onChange={(e) => setSpeed(Number(e.target.value))}>
                <option value={100}>Normal</option>
                <option value={75}>Slower</option>
                <option value={50}>Half speed</option>
              </select>
            </label>
            <button
              type="button"
              className={loop.playing ? '' : 'primary'}
              onClick={() => (loop.playing ? loop.stop() : loop.play({ kind: setup.beat, bpm: (setup.bpm * speed) / 100, section: { fromBar, bars: flow.bars.length } }))}
            >
              {loop.playing ? 'Stop' : '▶ Loop it'}
            </button>
          </div>
          <TapPad
            text="Tap here (or press space) on every syllable"
            disabled={!loop.playing}
            onTap={() => {
              const s = loop.tapSlot(flow.bars.length)
              if (s) change({ ...flow, bars: flow.bars.map((b, i) => (i === s.bar ? b.map((v, j) => v || j === s.slot) : b)) })
            }}
          />
          <FlowGrid flow={flow} onChange={change} locked={loop.playing} />
          <div className="row" style={{ marginTop: '0.75rem' }}>
            <button type="button" className="small" onClick={() => change({ ...flow, bars: emptyBars(flow.bars.length) })}>
              Clear
            </button>
            <button
              type="button"
              disabled={saved || !flow.bars.flat().some(Boolean)}
              onClick={async () => {
                await addVaultItem({ kind: 'flow', title: `Flow study, ${new Date().toLocaleDateString()}`, flow, feelings: [], source: 'Flow transcription' })
                setSaved(true)
              }}
            >
              {saved ? '✓ In your vault' : 'Save rhythm to vault'}
            </button>
          </div>
        </div>
      )}
      {flow.bars.flat().some(Boolean) && <OwnWords flow={flow} />}
    </>
  )
}

/** New words, written by the user, performed on the tapped rhythm. */
function OwnWords({ flow }: { flow: FlowPattern }) {
  const s = useSession()
  const [words, setWords] = useState('')
  const [kept, setKept] = useState(false)
  const [res, setRes] = useState<{ r: SessionResult; m: PatternMatch } | null>(null)
  const targets = toBeats(flow.bars)
  const n = flow.bars.length
  const busy = s.phase !== 'idle'
  return (
    <CalGate>
      <div className="card">
        <h3>3. Your own words on that rhythm</h3>
        <label className="stack">
          {targets.length} slots to fill. Write something brand new.
          <textarea
            rows={3}
            value={words}
            onChange={(e) => {
              setWords(e.target.value)
              setKept(false)
            }}
          />
        </label>
        <div className="row" style={{ marginTop: '0.6rem' }}>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={async () => {
              const r = await s.run({ bpm: flow.bpm, bars: n * 2, beat: 'simple', cues: targets })
              if (r) setRes({ r, m: matchPattern(r.onsets, targets.map((t) => t + n * 4), r.bpm, tolerance(r.bpm)) })
            }}
          >
            Perform it
          </button>
          <button
            type="button"
            disabled={!words.trim() || kept}
            onClick={async () => {
              await addVaultItem({ kind: 'line', title: words.trim().split('\n')[0].slice(0, 60), text: words, feelings: [], source: 'Flow transcription' })
              setKept(true)
            }}
          >
            {kept ? '✓ Words in your vault' : 'Save words to vault'}
          </button>
          <BeatLight getBeat={s.getBeat} active={busy} text={(b) => (b < n * 4 ? '👂 Hear the rhythm' : '🎤 Your words')} />
        </div>
        {s.error && <p className="bad">{s.error}</p>}
        {res && (
          <>
            <p style={{ marginTop: '0.75rem' }}>
              {res.m.hit} of {targets.length} slots hit.
            </p>
            <FlowMap bars={n} targets={targets} layers={[{ onsets: res.r.onsets.filter((o) => o >= n * 4 - 0.4).map((o) => o - n * 4), color: 'var(--accent-2)', label: 'your syllables' }]} />
            <SessionActions r={res.r} drill="flow transcription" from={n} />
          </>
        )}
      </div>
    </CalGate>
  )
}
