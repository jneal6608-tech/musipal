import { useEffect, useRef, useState } from 'react'
import { chordMidis, nameChord, parseChord, stepRole, type Chord } from '../../../audio/chords'
import { resumeAudio, scheduleClick } from '../../../audio/engine'
import { className, noteName, pitchClass } from '../../../audio/notes'
import { playChord, playTone, type Voice } from '../../../audio/synth'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { useSettings } from '../../../shell/settings/settings'
import { DrillPage } from '../../../ui/DrillPage'
import { NumberField } from '../../../ui/NumberField'
import { Piano, Readout } from '../parts'
import { useRange, useSinger } from '../singer'

export function SingChords() {
  const settings = useSettings()
  const range = useRange()
  const s = useSinger()
  const [text, setText] = useState('')
  const [chords, setChords] = useState<Chord[]>([])
  const [keys, setKeys] = useState<number[]>([])
  const [sel, setSel] = useState(0)
  const [bpm, setBpm] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [err, setErr] = useState('')
  const stopRef = useRef<(() => void) | null>(null)
  const { stop: stopSinger } = s
  const turn = useRef(0)
  useEffect(
    () => () => {
      turn.current++
      stopRef.current?.()
    },
    [],
  )

  const tempo = bpm ?? settings.defaultBpm
  const tapped = nameChord(keys)
  const cur = chords[Math.min(sel, chords.length - 1)]

  function addText() {
    const parts = text.split(/[\s,|]+|-(?=[A-Ga-g])/).filter(Boolean)
    const parsed = parts.map(parseChord)
    const bad = parts.filter((_, i) => !parsed[i])
    setErr(bad.length ? `I don't know: ${bad.join(', ')}. Try names like C, Am, F#m7 or Bbmaj7.` : '')
    const good = parsed.filter((x): x is Chord => !!x)
    if (good.length) {
      setChords((c) => [...c, ...good])
      if (!bad.length) setText('')
    }
  }

  async function toggle() {
    if (playing) {
      stopRef.current?.()
      return
    }
    const mine = ++turn.current
    const { c } = await s.start().catch(() => ({ c: null }))
    const ctx = c ?? (await resumeAudio())
    // Left the page or pressed again while the mic was opening.
    if (mine !== turn.current) return
    const bar = 240 / tempo
    const voices: Voice[] = []
    let next = ctx.currentTime + 0.2
    let i = 0
    // Schedule a little ahead, one bar at a time.
    const timer = window.setInterval(() => {
      while (next < ctx.currentTime + 0.4) {
        const idx = i % chords.length
        voices.push(playChord(ctx, chordMidis(chords[idx]), next, bar * 0.98, 0.1))
        for (let b = 0; b < 4; b++) scheduleClick(ctx, next + (b * bar) / 4, { soft: true, gain: 0.35 })
        window.setTimeout(() => setSel(idx), Math.max(0, (next - ctx.currentTime) * 1000))
        next += bar
        i++
      }
    }, 100)
    stopRef.current = () => {
      window.clearInterval(timer)
      voices.slice(-2).forEach((v) => v.stop())
      stopSinger()
      setPlaying(false)
      stopRef.current = null
    }
    setPlaying(true)
  }

  const marks: Record<number, string> = {}
  if (cur) {
    for (let m = 36; m <= 84; m++) {
      const step = (pitchClass(m) - cur.root + 12) % 12
      if (cur.quality.steps.includes(step)) marks[m] = m >= range.low && m <= range.high ? (step === 0 ? 'var(--accent-2)' : 'var(--accent)') : '#cfc6e8'
    }
  }
  const sung = s.live?.midi ?? null
  const inChord = sung !== null && cur ? cur.quality.steps.includes((pitchClass(sung) - cur.root + 12) % 12) : null

  return (
    <DrillPage
      room="voice"
      title="🎹 Sing over your chords"
      intro="Put in the chords from your own beat. See which notes belong to each one, then sing whatever you like over them."
      mic
      headphones
      lesson={{
        id: 'voice.chords',
        title: 'Which notes fit a chord?',
        steps: [
          {
            heading: 'Chord notes feel like home',
            body: (
              <p>
                A <Term id="chord">chord</Term> is several notes at once. If you sing one of those same notes, it blends in.
                Other notes add tension. Neither is wrong: it's like seasoning, and the choice is always yours.
              </p>
            ),
            examples: [
              { label: 'Chord note (blends)', play: (c) => (playChord(c, [48, 52, 55], c.currentTime + 0.05, 2), playTone(c, 64, c.currentTime + 0.5, 1.4)) },
              { label: 'Other note (tension)', play: (c) => (playChord(c, [48, 52, 55], c.currentTime + 0.05, 2), playTone(c, 66, c.currentTime + 0.5, 1.4)) },
            ],
          },
        ],
      }}
    >
      <div className="card">
        <h3>1. Your chords</h3>
        <div className="row">
          <input type="text" placeholder="e.g. chord names with spaces between" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addText()} style={{ minWidth: '16rem' }} />
          <button type="button" onClick={addText} disabled={!text.trim()}>
            Add
          </button>
        </div>
        {err && <p className="warn small-text">{err}</p>}
        <details style={{ marginTop: '0.75rem' }}>
          <summary>Don't know the names? Tap the keys instead</summary>
          <Piano
            low={48}
            high={72}
            marks={Object.fromEntries(keys.map((k) => [k, 'var(--good)']))}
            onKey={async (m) => {
              playTone(await resumeAudio(), m, (await resumeAudio()).currentTime + 0.02, 0.6)
              setKeys((k) => (k.includes(m) ? k.filter((x) => x !== m) : [...k, m]))
            }}
          />
          <div className="row">
            <span>{keys.length < 2 ? 'Tap 3 or more keys that match your beat.' : tapped ? `That's ${tapped.chord.label} (${tapped.chord.quality.name})` : "I don't have a name for that one."}</span>
            <button
              type="button"
              className="small"
              disabled={!tapped}
              onClick={() => {
                if (tapped) setChords((c) => [...c, tapped.chord])
                setKeys([])
              }}
            >
              Add this chord
            </button>
            <button type="button" className="small" onClick={() => setKeys([])}>
              Clear keys
            </button>
          </div>
        </details>
        <div className="row" style={{ marginTop: '0.75rem' }}>
          {chords.map((c, i) => (
            <span key={i} className="chip" style={i === sel ? { background: 'var(--accent)', color: '#120e1f' } : undefined}>
              <button type="button" onClick={() => setSel(i)} style={{ color: 'inherit' }}>
                {c.label}
              </button>
              <button type="button" aria-label={`Remove ${c.label}`} disabled={playing} onClick={() => setChords((x) => x.filter((_, j) => j !== i))}>
                ×
              </button>
            </span>
          ))}
        </div>
      </div>
      {cur && (
        <div className="card">
          <h3>2. Notes in {cur.label}</h3>
          <p className="muted">{cur.quality.why}</p>
          <ul>
            {cur.quality.steps.map((st) => (
              <li key={st}>
                <strong>{className(cur.root + st)}</strong>: {stepRole(st)}
              </li>
            ))}
          </ul>
          <Piano low={36} high={84} marks={marks} />
          <p className="small-text muted">Coloured keys inside your range ({noteName(range.low)} to {noteName(range.high)}) are the ones you can reach easily. These are options, not instructions.</p>
          <div className="row">
            <button type="button" className={playing ? '' : 'primary'} onClick={toggle}>
              {playing ? 'Stop' : '▶ Loop my chords and listen to me'}
            </button>
            <label>
              <Term id="bpm">BPM</Term> <NumberField value={tempo} min={40} max={200} onCommit={setBpm} width="5rem" />
            </label>
          </div>
          {playing && (
            <>
              <Readout live={s.live} />
              <p style={{ textAlign: 'center' }}>{sung === null ? '\u00a0' : inChord ? `✓ ${noteName(sung)} is in ${cur.label}` : `${noteName(sung)} is outside ${cur.label}: tension`}</p>
            </>
          )}
        </div>
      )}
      <Why>Knowing which notes blend and which ones pull lets you choose tension on purpose, instead of by accident.</Why>
    </DrillPage>
  )
}
