import { useEffect, useRef, useState } from 'react'
import { sleep } from '../../../audio/engine'
import { INTERVALS, intervalName, noteName } from '../../../audio/notes'
import { playTone, startDrone, type Voice } from '../../../audio/synth'
import type { Capture } from '../../../audio/capture'
import { useDrill } from '../../../shell/difficulty'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { logDrill } from '../../../shell/progress/logDrill'
import { DrillPage } from '../../../ui/DrillPage'
import { PitchGraph, Readout, SaveTakeButton } from '../parts'
import { pick, randInt } from '../patterns'
import { inTuneRatio, lockTimeMs, type Reading } from '../scoring'
import { useRange, useSinger, type Range } from '../singer'

const HOLD = 4

/** Easiest first: fifths and thirds above, then below, then the trickier ones. */
const LADDER = [7, 4, 3, -5, 12, -4, -3, 5, 9, -7]

function pickRound(r: Range, level: number) {
  const interval = pick(LADDER.slice(0, Math.min(LADDER.length, 2 + level)))
  const target = randInt(r.low + 1, r.high - 1)
  return { interval, target, root: target - interval }
}

export function Harmony() {
  const s = useSinger()
  const range = useRange()
  const { level } = useDrill('harmony')
  const [round, setRound] = useState<{ interval: number; target: number; root: number } | null>(null)
  const [phase, setPhase] = useState<'idle' | 'preview' | 'sing'>('idle')
  const [help, setHelp] = useState(true)
  const [res, setRes] = useState<{ ratio: number; lock: number | null; readings: Reading[]; from: number; to: number; cap: Capture | null } | null>(null)
  const drone = useRef<Voice | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      drone.current?.stop()
    }
  }, [])

  async function go(r = pickRound(range, level)) {
    setRound(r)
    setRes(null)
    setPhase('preview')
    const { c } = await s.start({ record: true })
    const t0 = c.currentTime + 0.3
    if (help) {
      playTone(c, r.root, t0, 0.8)
      playTone(c, r.target, t0 + 0.9, 0.8)
    }
    const singAt = t0 + (help ? 2 : 0.3)
    while (c.currentTime < singAt && alive.current) await sleep(30)
    if (!alive.current) return
    drone.current = startDrone(c, r.root, 0.16)
    setPhase('sing')
    const end = singAt + HOLD + 2
    while (c.currentTime < end && alive.current) await sleep(50)
    drone.current?.stop()
    if (!alive.current) return
    const { readings, capture } = await s.stop()
    setPhase('idle')
    const lock = lockTimeMs(readings, r.target, 30, singAt)
    // Score from where singing settled in, or from 1.5 s in if it never did.
    const from = singAt + (lock === null ? 1.5 : lock / 1000)
    const ratio = inTuneRatio(readings.filter((x) => x.t >= from && x.t <= end), r.target, 30)
    setRes({ ratio, lock, readings, from: singAt, to: end, cap: capture })
    await logDrill({ drill: 'harmony', branch: 'pitch', skill: 'harmony', value: ratio * 100, unit: '% in tune', met: ratio >= 0.65, maxLevel: 8, score: ratio * 100 })
  }

  return (
    <DrillPage
      room="voice"
      title="👯 Harmony trainer"
      intro="The app holds one note. You sing a different note that fits with it, and stay on yours."
      mic
      headphones
      lesson={{
        id: 'voice.harmony',
        title: 'Two notes, one sound',
        steps: [
          {
            heading: 'What harmony is',
            body: (
              <p>
                <Term id="harmony">Harmony</Term> is two different notes sounding good together. The distance between them is an{' '}
                <Term id="interval">interval</Term>. The hard part is not getting pulled onto the other note, like keeping your own
                pace beside someone walking faster.
              </p>
            ),
          },
          {
            heading: 'Start with fifths and thirds',
            body: <p>A fifth sounds open and strong, a third sounds warm. Listen to each.</p>,
            examples: [
              { label: 'Fifth', play: (c) => [55, 62].forEach((m) => playTone(c, m, c.currentTime + 0.05, 1.6)) },
              { label: 'Major third', play: (c) => [55, 59].forEach((m) => playTone(c, m, c.currentTime + 0.05, 1.6)) },
            ],
          },
        ],
      }}
    >
      <div className="card">
        <div className="row">
          <span className="pill">Level {level + 1}</span>
          <label>
            <input type="checkbox" checked={help} onChange={(e) => setHelp(e.target.checked)} /> Play my note first
          </label>
        </div>
        {round && (
          <p style={{ marginTop: '0.75rem' }}>
            Hold <strong>{noteName(round.target)}</strong>, a {intervalName(round.interval).toLowerCase()} {round.interval > 0 ? 'above' : 'below'} {noteName(round.root)}.
          </p>
        )}
        <p className="big-number">{phase === 'preview' ? '👂 Listen…' : phase === 'sing' ? '🎤 Hold your note' : '\u00a0'}</p>
        {phase === 'sing' && <Readout live={s.live} target={round?.target} />}
        <div className="row">
          <button type="button" className="primary" disabled={phase !== 'idle'} onClick={() => go().catch(() => setPhase('idle'))}>
            {round ? 'Next' : 'Start'}
          </button>
          {round && (
            <button type="button" disabled={phase !== 'idle'} onClick={() => go(round).catch(() => setPhase('idle'))}>
              Same one again
            </button>
          )}
        </div>
        {s.error && <p className="bad">{s.error}</p>}
      </div>
      {res && round && (
        <div className="card">
          <p>
            <span className="big-number">{Math.round(res.ratio * 100)}%</span> in tune
            {res.lock !== null && <> · found your note in {Math.round(res.lock)} ms</>}
          </p>
          <PitchGraph readings={res.readings} targets={[{ midi: round.target, start: res.from, end: res.to }]} from={res.from} to={res.to} />
          <SaveTakeButton capture={res.cap} room="voice" drill="harmony" results={{ 'in tune %': Math.round(res.ratio * 100) }} />
          <Why>Holding your own note against another is what makes stacked vocals and backing parts sound clean.</Why>
        </div>
      )}
    </DrillPage>
  )
}

export function DroneRoom() {
  const s = useSinger()
  const range = useRange()
  const [semis, setSemis] = useState(0)
  const [on, setOn] = useState(false)
  const [rootOverride, setRoot] = useState<number | null>(null)
  const drone = useRef<Voice | null>(null)
  const readings = useRef<Reading[]>([])
  const [summary, setSummary] = useState<string | null>(null)
  useEffect(() => () => drone.current?.stop(), [])

  const root = rootOverride ?? Math.max(36, Math.min(range.low + 2, range.high - 12))
  // Keep the note you sing inside your range by moving it an octave if needed.
  let target = root + semis
  while (target > range.high) target -= 12
  while (target < range.low) target += 12

  async function toggle() {
    if (on) {
      drone.current?.stop()
      setOn(false)
      const ratio = inTuneRatio(readings.current, target, 20)
      const secs = readings.current.filter((r) => r.midi !== null).length / 40
      await s.stop()
      if (secs < 2) return
      setSummary(`You sang for ${Math.round(secs)} seconds, ${Math.round(ratio * 100)}% of it within 20 cents of ${noteName(target)}.`)
      await logDrill({ drill: 'drone', branch: 'ear', skill: 'intervals', value: ratio * 100, unit: '% in tune', met: ratio >= 0.6, score: ratio * 100 })
      return
    }
    setSummary(null)
    readings.current = []
    try {
      const { c } = await s.start({ onReading: (r) => readings.current.push(r) })
      drone.current = startDrone(c, root, 0.16)
      setOn(true)
    } catch {
      setOn(false)
    }
  }

  return (
    <DrillPage
      room="voice"
      title="🧘 Drone room"
      intro="One steady tone. Sing against it and listen to how the two sounds rub or melt together."
      mic
      headphones
      lesson={{
        id: 'voice.drone',
        title: 'Hearing "beating"',
        steps: [
          {
            heading: 'Your ear has a built-in tuner',
            body: (
              <p>
                When two notes are almost the same, they wobble against each other: "wah-wah-wah". This is called{' '}
                <Term id="beating">beating</Term>. The closer you get, the slower the wobble, until it stops. It's like two
                car indicators drifting in and out of step.
              </p>
            ),
            examples: [
              { label: 'Slightly off (beating)', play: (c) => demo(c, 18) },
              { label: 'Nearly there (slow)', play: (c) => demo(c, 6) },
              { label: 'In tune (still)', play: (c) => demo(c, 0) },
            ],
          },
        ],
      }}
    >
      <div className="card">
        <div className="row">
          <label>
            <Term id="drone">Drone</Term>
            <select value={root} disabled={on} onChange={(e) => setRoot(Number(e.target.value))}>
              {Array.from({ length: 25 }, (_, i) => 36 + i).map((m) => (
                <option key={m} value={m}>
                  {noteName(m)}
                </option>
              ))}
            </select>
          </label>
          <label>
            I'll sing
            <select value={semis} disabled={on} onChange={(e) => setSemis(Number(e.target.value))}>
              {INTERVALS.map((i) => (
                <option key={i.semis} value={i.semis}>
                  {i.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p style={{ marginTop: '0.75rem' }}>
          Aim for <strong>{noteName(target)}</strong>.
        </p>
        {on && <Readout live={s.live} target={target} />}
        <button type="button" className={on ? '' : 'primary'} onClick={toggle}>
          {on ? 'Stop' : 'Start drone'}
        </button>
        {summary && <p>{summary}</p>}
        {s.error && <p className="bad">{s.error}</p>}
      </div>
      <Why>Matching against a constant tone trains your ear to feel "in tune" directly, without needing a screen.</Why>
    </DrillPage>
  )
}

function demo(c: AudioContext, detune: number) {
  const a = startDrone(c, 57, 0.12)
  const b = startDrone(c, 57, 0.12, detune)
  a.stop(c.currentTime + 3)
  b.stop(c.currentTime + 3)
}
