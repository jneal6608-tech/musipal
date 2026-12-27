import { useEffect, useRef, useState } from 'react'
import { startCapture } from '../../audio/capture'
import { loadCaptureWorklet, openMic, resumeAudio, scheduleClick, sleep, stopStream } from '../../audio/engine'
import { Lesson } from '../lessons/Lesson'
import { Term } from '../lessons/Term'
import { Why } from '../lessons/Why'
import { MicGate } from '../mic/MicGate'
import { updateSettings, useSettings, type Listening } from '../settings/settings'
import { checkSummary, detectOffsets, summarize, type LatencySummary, type Method, type Verdict } from './analysis'
import { getDeviceFingerprint, saveCalibration, useDeviceStatus } from './latencyStore'
import './latency.css'

const PLANS: Record<Method, { bpm: number; countIn: number; measured: number; beforeMs: number; afterMs: number }> = {
  loopback: { bpm: 120, countIn: 0, measured: 12, beforeMs: 20, afterMs: 450 },
  clap: { bpm: 90, countIn: 4, measured: 16, beforeMs: 250, afterMs: 400 },
}

type Phase = 'ready' | 'running' | 'result'

export function CalibrationPage() {
  const settings = useSettings()
  const { calibration, changed, bluetooth, current } = useDeviceStatus()
  const [method, setMethod] = useState<Method>('loopback')

  return (
    <div>
      <div className="page-head">
        <h1>⏱️ Latency calibration</h1>
        <p>
          A one-minute check that makes every timing measurement in MusicPal accurate. Do it once, and again if you
          change headphones.
        </p>
      </div>

      <Lesson
        id="shell.latency"
        title="What is latency, and why calibrate?"
        tryLabel="Let's calibrate"
        steps={[
          {
            heading: 'Sound takes a detour',
            body: (
              <p>
                When MusicPal plays a click, the sound travels through Chrome, your Chromebook and your headphones before you
                hear it. When you rap or clap back, your sound travels through the mic and Chrome again before the app
                records it. That round trip adds a small delay called <Term id="latency">latency</Term> — usually somewhere
                between 20 and 200 <Term id="ms">milliseconds</Term>.
              </p>
            ),
          },
          {
            heading: 'Hear what a delay sounds like',
            body: (
              <p>
                Press the buttons. First, two clicks at exactly the same moment (one sound). Then the same two clicks with
                the second one 80 ms late — you'll hear a "flam", like a double tap.
              </p>
            ),
            examples: [
              {
                label: 'Together',
                play: (c) => {
                  const t = c.currentTime + 0.05
                  scheduleClick(c, t)
                  scheduleClick(c, t, { accent: true, gain: 0.5 })
                },
              },
              {
                label: '80 ms apart',
                play: (c) => {
                  const t = c.currentTime + 0.05
                  scheduleClick(c, t)
                  scheduleClick(c, t + 0.08, { accent: true, gain: 0.5 })
                },
              },
            ],
          },
          {
            heading: 'Why it has to be measured',
            body: (
              <p>
                Without correcting it, the app would think you are always late — even when you are perfectly on the{' '}
                <Term id="beat">beat</Term>. <Term id="calibration">Calibration</Term> measures your setup's delay once, then
                MusicPal subtracts it from every timing result.
              </p>
            ),
          },
          {
            heading: 'Wired headphones, please',
            body: (
              <p>
                Bluetooth headphones add a big delay that keeps changing (often 150–300 ms), so no single number can fix it.
                Wired headphones keep the delay small and steady. Use the same headphones for practice that you calibrate
                with.
              </p>
            ),
          },
        ]}
      />

      <StatusCard calibrationMs={calibration?.offsetMs} measuredAt={calibration?.measuredAt} method={calibration?.method} changed={changed} />

      {(bluetooth || settings.listening === 'bluetooth') && (
        <div className="banner warn">
          <strong>Bluetooth detected.</strong> Bluetooth adds a large delay that changes from moment to moment, so timing
          measurements won't be reliable. Plug in wired headphones for timing drills if you can.
        </div>
      )}

      <div className="card">
        <h3>1. What are you listening on?</h3>
        <div className="row">
          {(
            [
              ['wired', '🎧 Wired headphones (recommended)'],
              ['bluetooth', '📶 Bluetooth headphones'],
              ['speakers', '🔈 Chromebook speakers'],
            ] as [Listening, string][]
          ).map(([v, label]) => (
            <label key={v} className={`choice ${settings.listening === v ? 'on' : ''}`}>
              <input type="radio" name="listening" checked={settings.listening === v} onChange={() => updateSettings({ listening: v })} />
              {label}
            </label>
          ))}
        </div>
        {settings.listening === 'speakers' && (
          <p className="warn small-text" style={{ marginTop: '0.6rem' }}>
            Speakers work for calibration, but when you record over a beat the mic will also pick up the beat. Headphones
            are better for practice.
          </p>
        )}
        {current?.output && <p className="muted small-text" style={{ marginTop: '0.6rem' }}>Chrome is playing sound through: {current.output}</p>}
      </div>

      <div className="card">
        <h3>2. Pick a method</h3>
        <div className="method-grid">
          <button type="button" className={`method ${method === 'loopback' ? 'on' : ''}`} onClick={() => setMethod('loopback')}>
            <strong>🎧➜🎙️ Earbud to mic</strong>
            <span className="pill">Most accurate</span>
            <span className="muted small-text">
              Hold one earbud right against the Chromebook's mic. The app plays clicks and times how long they take to come
              back. No human timing involved.
            </span>
          </button>
          <button type="button" className={`method ${method === 'clap' ? 'on' : ''}`} onClick={() => setMethod('clap')}>
            <strong>👏 Clap along</strong>
            <span className="pill">Backup</span>
            <span className="muted small-text">
              Wear your headphones and clap exactly on each click you hear. Less exact — people naturally clap a little
              early — so it averages 16 claps.
            </span>
          </button>
        </div>
      </div>

      <MicGate>
        <Runner key={method} method={method} />
      </MicGate>

      <Why>
        Every pocket and timing number later (the Booth, tempo ladder, vanishing metronome) is only as accurate as this
        measurement. A wrong offset would make you look early or late when you're not.
      </Why>
    </div>
  )
}

function StatusCard({
  calibrationMs,
  measuredAt,
  method,
  changed,
}: {
  calibrationMs?: number
  measuredAt?: number
  method?: Method
  changed: boolean
}) {
  if (calibrationMs === undefined) {
    return <div className="banner info">You haven't calibrated yet. It takes about a minute.</div>
  }
  return (
    <div className={`banner ${changed ? 'warn' : 'info'}`}>
      <strong>Current latency: {Math.round(calibrationMs)} ms</strong>{' '}
      <span className="muted">
        ({method === 'loopback' ? 'earbud to mic' : 'clap along'}, {new Date(measuredAt!).toLocaleDateString()})
      </span>
      {changed && (
        <div>
          Your headphones or speakers have changed since then — please calibrate again.
        </div>
      )}
    </div>
  )
}

function Runner({ method }: { method: Method }) {
  const plan = PLANS[method]
  const [phase, setPhase] = useState<Phase>('ready')
  const [beat, setBeat] = useState(-1)
  const [result, setResult] = useState<{ summary: LatencySummary; verdict: Verdict; offsets: (number | null)[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const running = useRef(false)
  const clicks = useRef<GainNode | null>(null)
  // Leaving part-way through silences the clicks still to come.
  useEffect(() => () => clicks.current?.disconnect(), [])

  async function run() {
    if (running.current) return
    running.current = true
    setError(null)
    setResult(null)
    setSaved(false)
    setPhase('running')
    let stream: MediaStream | null = null
    try {
      const c = await resumeAudio()
      // Loading this restarts Chrome's sound output the first time, which would shift the measurement.
      await loadCaptureWorklet(c)
      stream = await openMic()
      const cap = await startCapture(c, stream)
      await sleep(400) // let the mic settle and measure background noise

      const interval = 60 / plan.bpm
      const first = c.currentTime + 0.6
      const total = plan.countIn + plan.measured
      const times = Array.from({ length: total }, (_, i) => first + i * interval)
      const out = (clicks.current = c.createGain())
      out.connect(c.destination)
      times.forEach((t, i) => scheduleClick(c, t, { accent: i % 4 === 0, out }))

      // Show which click we're on (helps when clapping).
      const timer = setInterval(() => {
        const now = c.currentTime
        let n = -1
        for (let i = 0; i < times.length; i++) if (now >= times[i]) n = i
        setBeat(n)
      }, 30)
      await sleep((times[total - 1] - c.currentTime + plan.afterMs / 1000 + 0.2) * 1000)
      clearInterval(timer)
      setBeat(-1)

      const rec = await cap.stop()
      stopStream(stream)
      stream = null
      const measuredTimes = times.slice(plan.countIn)
      const offsets = detectOffsets(rec.samples, rec.sampleRate, rec.startTime, measuredTimes, {
        ...plan,
        noiseUntil: times[0] - 0.05,
      })
      const summary = summarize(offsets)
      setResult({ summary, verdict: checkSummary(summary, method), offsets })
      setPhase('result')
    } catch (e) {
      setError(String(e))
      setPhase('ready')
    } finally {
      stopStream(stream)
      running.current = false
    }
  }

  async function save() {
    if (!result) return
    await saveCalibration({
      offsetMs: result.summary.offsetMs,
      spreadMs: result.summary.spreadMs,
      hits: result.summary.hits,
      method,
      measuredAt: Date.now(),
      device: await getDeviceFingerprint(),
    })
    setSaved(true)
  }

  const total = plan.countIn + plan.measured

  return (
    <div className="card">
      <h3>3. Measure</h3>
      {method === 'loopback' ? (
        <ol className="small-text">
          <li>Turn your Chromebook volume to about 70%.</li>
          <li>Find the mic — on most Chromebooks it's a tiny hole near the webcam above the screen.</li>
          <li>Hold one earbud flat against it. Keep quiet for about 8 seconds.</li>
        </ol>
      ) : (
        <ol className="small-text">
          <li>Put your headphones on. Sit near the Chromebook.</li>
          <li>You'll hear 4 count-in clicks (no need to clap), then 16 more.</li>
          <li>Clap exactly with each of the 16 clicks — sharp, clear claps.</li>
        </ol>
      )}

      <div className="beat-row" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`beat-dot ${i < plan.countIn ? 'count-in' : ''} ${i === beat ? 'now' : ''} ${i < beat ? 'past' : ''}`} />
        ))}
      </div>

      <div className="row">
        <button type="button" className="primary" onClick={run} disabled={phase === 'running'}>
          {phase === 'running' ? 'Listening…' : phase === 'result' ? 'Run again' : 'Start'}
        </button>
        {phase === 'running' && method === 'clap' && beat >= 0 && (
          <span className="muted">{beat < plan.countIn ? `Get ready… ${beat + 1}` : `Clap! ${beat - plan.countIn + 1} / ${plan.measured}`}</span>
        )}
      </div>

      {error && <p className="bad">Something went wrong: {error}</p>}

      {result && (
        <div className="result">
          {result.verdict.ok ? (
            <>
              <p className="result-number">{Math.round(result.summary.offsetMs)} ms</p>
              <p>
                Heard {result.summary.hits} of {result.summary.total}. Each one was typically within ±
                {Math.max(1, Math.round(result.summary.spreadMs))} ms of that number —{' '}
                {method === 'loopback' ? 'a very steady measurement.' : 'good enough to correct your timing.'}
              </p>
              <HitStrip offsets={result.offsets} center={result.summary.offsetMs} />
              {saved ? (
                <p className="good">✓ Saved. MusicPal will now correct every timing measurement by this amount.</p>
              ) : (
                <button type="button" className="primary" onClick={save}>
                  Save this calibration
                </button>
              )}
            </>
          ) : (
            <>
              <p className="warn">
                <strong>Let's try that again.</strong> {result.verdict.message}
              </p>
              <HitStrip offsets={result.offsets} center={result.summary.offsetMs} />
            </>
          )}
        </div>
      )}
    </div>
  )
}

/** Each detected click/clap as a dot, so you can see how consistent they were. */
function HitStrip({ offsets, center }: { offsets: (number | null)[]; center: number }) {
  const range = 100 // ms either side shown
  return (
    <div className="hit-strip" title="Each dot is one click or clap. Closer together = more consistent.">
      <div className="hit-center" />
      {offsets.map((o, i) =>
        o === null || Number.isNaN(center) ? null : (
          <span
            key={i}
            className="hit"
            style={{ left: `${50 + (Math.max(-range, Math.min(range, o - center)) / range) * 50}%` }}
          />
        ),
      )}
      <span className="hit-label left">−100 ms</span>
      <span className="hit-label right">+100 ms</span>
    </div>
  )
}
