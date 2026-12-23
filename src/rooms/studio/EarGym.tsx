import { useEffect, useRef, useState, type ReactNode } from 'react'
import { noiseBuffer } from '../../audio/noise'
import { playNote } from '../../audio/instruments'
import { matchLevel, renderLoop } from '../../audio/loop'
import { bufferSound, usePlayer, type Sound } from '../../audio/player'
import type { BranchId } from '../../db/db'
import { useDrill } from '../../shell/difficulty'
import { Term } from '../../shell/lessons/Term'
import { Why } from '../../shell/lessons/Why'
import { logDrill } from '../../shell/progress/logDrill'
import { DrillPage, type DrillLesson } from '../../ui/DrillPage'
import { pick, randInt } from '../voice/patterns'
import { applyChange, changePool, CHANGES, chordPool, FREQ_HINT, FREQ_STEPS, randomLoop } from './practice'

interface Question {
  sounds: { id: string; label: string; sound: Sound }[]
  choices: string[]
  answer: number
  explain: ReactNode
}

/** Listen, choose, find out straight away. Used by every multiple-choice ear drill. */
function Quiz({ drill, branch, skill, make, ask }: { drill: string; branch: BranchId; skill: string; make: (level: number) => Promise<Question>; ask: ReactNode }) {
  const { level, state } = useDrill(drill)
  const p = usePlayer()
  const [q, setQ] = useState<Question | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [run, setRun] = useState(0)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  async function next() {
    setBusy(true)
    p.stop()
    const n = await make(level)
    if (!alive.current) return
    setQ(n)
    setPicked(null)
    setBusy(false)
    p.play(n.sounds[0].id, n.sounds[0].sound)
  }
  async function choose(i: number) {
    if (picked !== null || !q) return
    setPicked(i)
    const ok = i === q.answer
    setRun(ok ? run + 1 : 0)
    await logDrill({ drill, branch, skill, value: ok ? 100 : 0, unit: '% correct', met: ok })
  }

  return (
    <div className="card">
      <div className="row">
        <span className="pill">Level {level + 1}</span>
        {state && (
          <span className="muted small-text">
            {state.successes} right of {state.attempts}
          </span>
        )}
        {run > 1 && <span className="good small-text">{run} in a row</span>}
      </div>
      {!q ? (
        <button type="button" className="primary" style={{ marginTop: '0.75rem' }} onClick={next} disabled={busy}>
          Start
        </button>
      ) : (
        <>
          <div className="row" style={{ marginTop: '0.75rem' }}>
            {q.sounds.map((s) => (
              <button key={s.id} type="button" className={p.playing === s.id ? 'primary' : ''} onClick={() => p.play(s.id, s.sound)}>
                ▶ {s.label}
              </button>
            ))}
            <button type="button" onClick={p.stop}>
              ■
            </button>
          </div>
          <p style={{ marginTop: '0.75rem' }}>{ask}</p>
          <div className="choices">
            {q.choices.map((c, i) => (
              <button key={c} type="button" className={picked === null ? '' : i === q.answer ? 'right' : i === picked ? 'wrong' : ''} disabled={picked !== null} onClick={() => choose(i)}>
                {c}
              </button>
            ))}
          </div>
          {picked !== null && (
            <>
              <p className={picked === q.answer ? 'good' : ''}>{picked === q.answer ? '✓ Yes.' : `It was: ${q.choices[q.answer]}.`}</p>
              <p className="small-text">{q.explain}</p>
              <div className="row">
                <button type="button" className="primary" onClick={next} disabled={busy}>
                  Next
                </button>
                <span className="muted small-text">Listen again first if you like. Now you know what to listen for.</span>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

const FREQ_LESSON: DrillLesson = {
  id: 'studio.freq',
  title: 'Low, middle, high',
  steps: [
    {
      heading: 'Sound has floors',
      body: (
        <p>
          Every sound sits somewhere between a deep rumble and a high hiss, measured in <Term id="hertz">hertz</Term>. Think of a building: thunder lives in the
          basement, voices in the middle, birds and keys jingling on the roof.
        </p>
      ),
      examples: (
        [
          ['Basement', 90],
          ['Middle', 1000],
          ['Roof', 8000],
        ] as const
      ).map(([label, f]) => ({
        label,
        play: (c: AudioContext) => {
          const s = c.createBufferSource()
          s.buffer = noiseBuffer(c.sampleRate)
          const b = c.createBiquadFilter()
          b.type = 'bandpass'
          b.frequency.value = f
          b.Q.value = 1.4
          const g = c.createGain()
          g.gain.value = f < 200 ? 2.5 : f < 2000 ? 1.4 : 1.2
          s.connect(b).connect(g).connect(c.destination)
          s.start()
          s.stop(c.currentTime + 1.6)
        },
      })),
    },
    {
      heading: 'EQ turns one floor up or down',
      body: (
        <p>
          <Term id="eq">EQ</Term> makes one part of a sound louder or quieter without touching the rest. In this game one floor has been turned up. Which?
        </p>
      ),
    },
  ],
}

export function FrequencyGuess() {
  const [src, setSrc] = useState<'noise' | 'music'>('noise')
  return (
    <DrillPage room="studio" title="🎚️ Frequency guess" intro="Compare the two versions. Which part of the sound was turned up?" lesson={FREQ_LESSON}>
      <div className="row" style={{ marginBottom: '0.75rem' }}>
        <span>Listen with:</span>
        {(['noise', 'music'] as const).map((s) => (
          <button key={s} type="button" className={`small ${src === s ? 'primary' : ''}`} onClick={() => setSrc(s)}>
            {s === 'noise' ? 'Noise (easier to learn)' : 'A loop (harder)'}
          </button>
        ))}
      </div>
      <Quiz
        key={src}
        drill="freq"
        branch="ear"
        skill="frequency"
        ask="What was boosted in B?"
        make={async (level) => {
          const step = FREQ_STEPS[level < 2 ? 0 : level < 5 ? 1 : 2]
          const answer = randInt(0, step.length - 1)
          const gain = 13 - level * 0.8
          const eq = { freq: step[answer].freq, gain, q: step.length > 5 ? 1.4 : 0.9 }
          let a: AudioBuffer
          let b: AudioBuffer
          if (src === 'music') {
            const l = randomLoop()
            ;[a, b] = await Promise.all([renderLoop(l), renderLoop(l, { eq })])
          } else {
            const base = noiseBuffer(44100)
            a = base
            const c = new OfflineAudioContext(1, base.length, base.sampleRate)
            const s = c.createBufferSource()
            s.buffer = base
            const f = c.createBiquadFilter()
            f.type = 'peaking'
            f.frequency.value = eq.freq
            f.gain.value = eq.gain
            f.Q.value = eq.q
            s.connect(f).connect(c.destination)
            s.start()
            b = await c.startRendering()
          }
          return {
            sounds: [
              { id: 'a', label: 'A: original', sound: bufferSound(matchLevel(a)) },
              { id: 'b', label: 'B: boosted', sound: bufferSound(matchLevel(b)) },
            ],
            choices: step.map((x) => x.name),
            answer,
            explain: `${step[answer].name} is ${FREQ_HINT[step[answer].freq]}. It was turned up by ${Math.round(gain)} dB.`,
          }
        }}
      />
      <Why>Before you can fix a muddy or harsh beat, you have to hear which part is causing it. This is that ear.</Why>
    </DrillPage>
  )
}

const chordSound =
  (midis: number[], broken = false): Sound =>
  (c) => {
    const vs = midis.map((m, i) => playNote(c, 'keys', m, c.currentTime + 0.03 + (broken ? i * 0.45 : 0), broken ? 0.9 : 1.8, 0.8, c.destination))
    return () => vs.forEach((v) => v.stop(c.currentTime))
  }

export function ChordQuality() {
  return (
    <DrillPage
      room="studio"
      title="🎹 Chord quality"
      intro="Hear a chord. Is it major, minor, or something else?"
      lesson={{
        id: 'studio.quality',
        title: 'One note changes the mood',
        steps: [
          {
            heading: 'Major and minor',
            body: (
              <p>
                These two <Term id="chord">chords</Term> share two of their three notes. Only the middle one moves, by the smallest step there is. It's like a mouth
                that turns up or down: the rest of the face hasn't changed.
              </p>
            ),
            examples: [
              { label: 'Major', play: (c) => void chordSound([60, 64, 67])(c) },
              { label: 'Minor', play: (c) => void chordSound([60, 63, 67])(c) },
              { label: 'Only the middle notes', play: (c) => [64, 63].forEach((m, i) => playNote(c, 'keys', m, c.currentTime + 0.05 + i * 0.8, 0.7, 0.8, c.destination)) },
            ],
          },
        ],
      }}
    >
      <Quiz
        drill="chord-quality"
        branch="ear"
        skill="chord-quality"
        ask="Which kind of chord is it?"
        make={async (level) => {
          const pool = chordPool(level)
          const answer = randInt(0, pool.length - 1)
          const root = randInt(52, 64)
          const midis = pool[answer].steps.map((s) => root + s)
          return {
            sounds: [
              { id: 'together', label: 'Hear it', sound: chordSound(midis) },
              { id: 'broken', label: 'One note at a time', sound: chordSound(midis, true) },
            ],
            choices: pool.map((q) => q.name),
            answer,
            explain: pool[answer].why,
          }
        }}
      />
      <Why>Recognising a chord's colour by ear lets you find the sound in your head faster, instead of trying keys until one fits.</Why>
    </DrillPage>
  )
}

export function SpotDifference() {
  return (
    <DrillPage
      room="studio"
      title="🕵️ Spot the difference"
      intro="Two versions of the same loop. One thing changed. What was it?"
      lesson={{
        id: 'studio.spot',
        title: 'Listen to one thing at a time',
        steps: [
          {
            heading: 'Point your ear',
            body: (
              <p>
                In a spot-the-difference picture you don't stare at the whole page, you check corner by corner. Do the same here. Play A and follow only the drums. Then
                only the bass. Then ask: does it sound further away? Duller?
              </p>
            ),
          },
        ],
      }}
    >
      <Quiz
        drill="spot"
        branch="production"
        skill="spot-difference"
        ask="What changed from A to B?"
        make={async (level) => {
          const pool = changePool(level)
          const ch = pick(pool)
          const l = randomLoop()
          const c = applyChange(l, ch, level)
          // Not level-matched on purpose: here loudness can be the answer.
          const [a, b] = await Promise.all([renderLoop(l), renderLoop(c.loop, c.fx)])
          const explain: Record<string, ReactNode> = {
            drums: 'When drums drop back, everything else seems to step forward.',
            bass: 'Extra bass adds weight, and can cover up the kick.',
            highs: 'Cutting highs makes a sound duller, as if it were behind a door.',
            reverb: (
              <>
                <Term id="reverb">Reverb</Term> puts the loop in a bigger room, so sounds smear a little after they stop.
              </>
            ),
            tempo: 'Even a few BPM changes how the same notes feel.',
            hats: 'Hi-hats fill the gaps. Without them the loop feels emptier and slower.',
            kick: 'Moving one kick changes where your head nods.',
          }
          return {
            sounds: [
              { id: 'a', label: 'A', sound: bufferSound(a) },
              { id: 'b', label: 'B', sound: bufferSound(b) },
            ],
            choices: pool.map((x) => CHANGES[x]),
            answer: pool.indexOf(ch),
            explain: explain[ch],
          }
        }}
      />
      <Why>Producing is a thousand small changes. You can only make good ones if you can hear what each one did.</Why>
    </DrillPage>
  )
}

export function BpmGuess() {
  const { level, state } = useDrill('bpm-guess')
  const p = usePlayer()
  const [bpm, setBpm] = useState<number | null>(null)
  const [guess, setGuess] = useState(100)
  const [done, setDone] = useState(false)
  const allowed = Math.max(3, 12 - level)

  async function next() {
    const b = randInt(65, 160)
    const buf = matchLevel(await renderLoop(randomLoop(Math.random, b)))
    setBpm(b)
    setDone(false)
    p.play('loop', bufferSound(buf))
  }
  async function check() {
    setDone(true)
    p.stop()
    const off = Math.abs(guess - bpm!)
    await logDrill({ drill: 'bpm-guess', branch: 'ear', skill: 'bpm-guess', value: off, unit: 'BPM off', met: off <= allowed, score: -off })
  }
  const off = bpm === null ? 0 : guess - bpm
  return (
    <DrillPage
      room="studio"
      title="⏱️ BPM guess"
      intro="Hear a loop and guess its speed."
      lesson={{
        id: 'studio.bpm',
        title: 'Speeds you already know',
        steps: [
          {
            heading: 'Use a ruler you carry with you',
            body: (
              <p>
                <Term id="bpm">BPM</Term> means beats per minute. A clock ticks at 60. A brisk walk is around 110 to 120. Compare the loop with those: is it slower than
                your walk? Twice the clock?
              </p>
            ),
            examples: [60, 90, 120].map((b) => ({
              label: `${b} BPM`,
              play: (c: AudioContext) => {
                renderLoop({ ...randomLoop(Math.random, b), notes: [], bars: 1 }).then((x) => bufferSound(x, false)(c))
              },
            })),
          },
        ],
      }}
    >
      <div className="card">
        <div className="row">
          <span className="pill">Level {level + 1}</span>
          <span className="muted small-text">
            Counts as a hit within {allowed} BPM{state && ` · ${state.successes} of ${state.attempts} so far`}
          </span>
        </div>
        {bpm === null ? (
          <button type="button" className="primary" style={{ marginTop: '0.75rem' }} onClick={next}>
            Play a loop
          </button>
        ) : (
          <>
            <label className="stack" style={{ marginTop: '0.75rem' }}>
              <span>
                My guess: <strong>{guess} BPM</strong>
              </span>
              <input type="range" min={60} max={165} value={guess} disabled={done} onChange={(e) => setGuess(Number(e.target.value))} />
            </label>
            <div className="row" style={{ marginTop: '0.75rem' }}>
              {!done ? (
                <button type="button" className="primary" onClick={check}>
                  Check
                </button>
              ) : (
                <button type="button" className="primary" onClick={next}>
                  Next loop
                </button>
              )}
            </div>
            {done && (
              <p style={{ marginTop: '0.75rem' }}>
                It was <strong>{bpm} BPM</strong>. {off === 0 ? 'Spot on.' : `You were ${Math.abs(off)} ${off > 0 ? 'too fast' : 'too slow'}.`}
                {(Math.abs(guess - bpm * 2) <= 8 || Math.abs(guess - bpm / 2) <= 5) && ' You heard it at double or half speed, which is a very common and reasonable way to count it.'}
              </p>
            )}
          </>
        )}
      </div>
      <Why>Knowing speeds by feel helps you start a beat at the tempo you're imagining, and match it to the words you have.</Why>
    </DrillPage>
  )
}
