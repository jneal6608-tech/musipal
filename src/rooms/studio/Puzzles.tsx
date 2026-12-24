import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { className } from '../../audio/notes'
import { playNote } from '../../audio/instruments'
import { matchLevel, renderLoop } from '../../audio/loop'
import { bufferSound, usePlayer } from '../../audio/player'
import { db } from '../../db/db'
import { getAudioContext } from '../../audio/engine'
import { useDrill } from '../../shell/difficulty'
import { Term } from '../../shell/lessons/Term'
import { Why } from '../../shell/lessons/Why'
import { logDrill } from '../../shell/progress/logDrill'
import { DrillPage } from '../../ui/DrillPage'
import { NumberField } from '../../ui/NumberField'
import { checkPuzzle, emptyAnswer, makePuzzle, PUZZLE_STEPS, puzzleLoop, puzzleStep, type Answer, type Part, type Puzzle } from './practice'

interface Saved {
  puzzle: Puzzle
  answer: Answer
  done: boolean
}

const NOTES = Array.from({ length: 12 }, (_, i) => className(i))

export function BeatPuzzles() {
  const { level } = useDrill('beat-puzzle')
  // Saved, so you can leave for BandLab and come back to the same puzzle.
  const row = useLiveQuery(async () => ((await db.kv.get('puzzle'))?.value as Saved | undefined) ?? null, [])
  const p = usePlayer()
  const [upload, setUpload] = useState<{ name: string; buf: AudioBuffer } | null>(null)
  const [err, setErr] = useState('')
  const cache = useRef<{ for: Puzzle | null; bufs: Map<string, AudioBuffer> }>({ for: null, bufs: new Map() })
  if (row === undefined) return null
  const put = (s: Saved) => db.kv.put({ key: 'puzzle', value: s })

  async function start() {
    p.stop()
    setUpload(null)
    await put({ puzzle: makePuzzle(level), answer: emptyAnswer(), done: false })
  }
  async function play(id: string, puzzle: Puzzle, parts?: Part[]) {
    const c = cache.current
    if (c.for !== puzzle) cache.current = { for: puzzle, bufs: new Map() }
    let b = cache.current.bufs.get(id)
    if (!b) cache.current.bufs.set(id, (b = matchLevel(await renderLoop(puzzleLoop(puzzle, parts)))))
    p.play(id, bufferSound(b))
  }

  return (
    <DrillPage
      room="studio"
      title="🧩 Beat puzzles"
      intro="A mystery loop with hidden settings. Work it out by ear, rebuild it in the Production lab or BandLab, then reveal the answer."
      lesson={{
        id: 'studio.puzzle',
        title: 'How to take a beat apart',
        steps: [
          {
            heading: 'Outside in',
            body: (
              <p>
                Mechanics learn engines by taking them apart. Start with the speed. Then the <Term id="snare">snare</Term>, which usually sits on beats 2 and 4. Then
                the <Term id="kick">kick</Term>, one hit at a time. Hats last.
              </p>
            ),
          },
          {
            heading: 'Reading the grid',
            body: (
              <p>
                Each row is one drum. Each box is one of the 16 slots in a <Term id="bar">bar</Term>, in groups of four. The box at the start of each group is a beat. Tap a
                box when you hear a hit there.
              </p>
            ),
          },
        ],
      }}
    >
      <div className="card">
        <div className="row">
          <span className="pill">
            Level {level + 1}: {PUZZLE_STEPS[puzzleStep(level)]}
          </span>
          <button type="button" className={row ? '' : 'primary'} onClick={() => (!row || row.done || confirm('Give up on this puzzle and get a new one?')) && start()}>
            {row ? 'New puzzle' : 'Give me a puzzle'}
          </button>
        </div>
      </div>
      {row && <Board s={row} put={put} play={play} playing={p.playing} stop={p.stop} />}
      {row?.done && (
        <div className="card">
          <h3>Compare with your version</h3>
          <p className="small-text">Optional. Export your rebuild and listen to the two back to back.</p>
          <input
            type="file"
            accept="audio/*"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (!f) return
              setErr('')
              try {
                setUpload({ name: f.name, buf: matchLevel(await getAudioContext().decodeAudioData(await f.arrayBuffer())) })
              } catch {
                setErr("Chrome couldn't open that file. Try exporting as WAV or MP3.")
              }
            }}
          />
          {err && <p className="bad">{err}</p>}
          {upload && (
            <div className="row" style={{ marginTop: '0.6rem' }}>
              <button type="button" className={p.playing === 'all' ? 'primary' : ''} onClick={() => play('all', row.puzzle)}>
                ▶ The puzzle
              </button>
              <button type="button" className={p.playing === 'mine' ? 'primary' : ''} onClick={() => p.play('mine', bufferSound(upload.buf))}>
                ▶ Mine
              </button>
              <button type="button" onClick={p.stop}>
                ■
              </button>
            </div>
          )}
        </div>
      )}
      <Why>Rebuilding something by ear teaches you how it was made. After enough puzzles, you start hearing the grid inside every song.</Why>
    </DrillPage>
  )
}

function Board({ s, put, play, playing, stop }: { s: Saved; put: (s: Saved) => void; play: (id: string, p: Puzzle, parts?: Part[]) => void; playing: string | null; stop: () => void }) {
  const { puzzle, answer, done } = s
  const step = puzzleStep(puzzle.level)
  const set = (a: Partial<Answer>) => put({ ...s, answer: { ...answer, ...a } })
  const toggle = (xs: number[], n: number) => (xs.includes(n) ? xs.filter((x) => x !== n) : [...xs, n])
  const checked = done ? checkPuzzle(puzzle, answer) : null
  const rows: [string, 'kick' | 'snare' | 'ghosts' | 'hats', string][] = [
    ['Kick', 'kick', 'low thump'],
    ['Snare', 'snare', 'sharp crack'],
    ...(step >= 2 ? ([['Ghost notes', 'ghosts', 'very quiet snares']] as [string, 'ghosts', string][]) : []),
    ['Hi-hat', 'hats', 'short tick'],
  ]
  const noteRow = (label: string, i: 0 | 1, key: 'bass' | 'chords', options: string[]) => (
    <label key={`${key}${i}`}>
      {label} {i + 1}
      <select
        value={answer[key][i]}
        disabled={done}
        onChange={(e) => {
          const v = [...answer[key]] as [string, string]
          v[i] = e.target.value
          set({ [key]: v })
        }}
      >
        <option value="">?</option>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  )

  return (
    <div className="card">
      <div className="row">
        <button type="button" className={playing === 'all' ? 'primary' : ''} onClick={() => play('all', puzzle)}>
          ▶ Play the loop
        </button>
        {puzzle.bass && (
          <>
            <button type="button" className={playing === 'd' ? 'primary' : ''} onClick={() => play('d', puzzle, ['drums'])}>
              Only drums
            </button>
            <button type="button" className={playing === 'b' ? 'primary' : ''} onClick={() => play('b', puzzle, ['bass'])}>
              Only bass
            </button>
            <button type="button" className={playing === 'c' ? 'primary' : ''} onClick={() => play('c', puzzle, ['chords'])}>
              Only chords
            </button>
          </>
        )}
        <button type="button" onClick={stop}>
          ■
        </button>
      </div>
      <h3 style={{ marginTop: '1rem' }}>What you hear</h3>
      <div className="row">
        <label>
          <Term id="bpm">BPM</Term> <NumberField value={answer.bpm} min={60} max={140} onCommit={(bpm) => !done && set({ bpm })} width="5rem" />
        </label>
        {step >= 1 && (
          <label>
            <Term id="swing">Swing</Term>
            <select value={answer.swing ? 'y' : 'n'} disabled={done} onChange={(e) => set({ swing: e.target.value === 'y' })}>
              <option value="n">Straight (even)</option>
              <option value="y">Swung (long, short)</option>
            </select>
          </label>
        )}
        {step >= 3 && (
          <label>
            <Term id="hat-roll">Hi-hat roll</Term> on beat
            <select value={answer.roll ?? ''} disabled={done} onChange={(e) => set({ roll: e.target.value === '' ? null : Number(e.target.value) })}>
              <option value="">none</option>
              {[0, 1, 2, 3].map((b) => (
                <option key={b} value={b}>
                  {b + 1}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="drum-grid">
        {rows.map(([name, key, hint]) => (
          <div key={key} className="drum-row">
            <span title={hint}>
              {name}
              <small className="muted"> {hint}</small>
            </span>
            <div className="steps">
              {Array.from({ length: 16 }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  className={`step ${answer[key].includes(i) ? 'on' : ''} ${i % 4 === 0 ? 'beat' : ''} ${done && puzzle[key].includes(i) ? 'real' : ''}`}
                  disabled={done}
                  aria-label={`${name} slot ${i + 1}${answer[key].includes(i) ? ', on' : ''}`}
                  onClick={() => set({ [key]: toggle(answer[key], i) })}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      {puzzle.bass && (
        <div className="row" style={{ marginTop: '0.75rem' }}>
          {([0, 1] as const).map((i) => noteRow('Bass note, bar', i, 'bass', NOTES))}
          {([0, 1] as const).map((i) => noteRow('Chord, bar', i, 'chords', NOTES.flatMap((n) => [n, `${n}m`])))}
          <span className="row small-text">
            Try a note:{' '}
            {NOTES.map((n, i) => (
              <button
                key={n}
                type="button"
                className="small"
                onClick={() => {
                  const c = getAudioContext()
                  void c.resume()
                  playNote(c, 'keys', 48 + i, c.currentTime + 0.02, 0.6, 0.8, c.destination)
                }}
              >
                {n}
              </button>
            ))}
          </span>
        </div>
      )}
      {!done ? (
        <div className="row" style={{ marginTop: '1rem' }}>
          <button
            type="button"
            className="primary"
            onClick={async () => {
              const r = checkPuzzle(puzzle, answer)
              const right = r.filter((x) => x.ok).length
              put({ ...s, done: true })
              await logDrill({ drill: 'beat-puzzle', branch: 'production', skill: 'beat-puzzles', value: (right / r.length) * 100, unit: '% settings right', met: right / r.length >= 0.75, maxLevel: 10, score: (right / r.length) * 100 })
            }}
          >
            Reveal the answer
          </button>
          <span className="muted small-text">Try building it in the Production lab or BandLab first. This puzzle stays here until you're back.</span>
        </div>
      ) : (
        <>
          <p style={{ marginTop: '1rem' }}>
            <span className="big-number">
              {checked!.filter((c) => c.ok).length} of {checked!.length}
            </span>{' '}
            settings right. Ringed boxes show the real pattern.
          </p>
          <table>
            <thead>
              <tr>
                <th />
                <th>You</th>
                <th>Puzzle</th>
              </tr>
            </thead>
            <tbody>
              {checked!.map((c) => (
                <tr key={c.name}>
                  <td>
                    {c.ok ? '✅' : '▫️'} {c.name}
                  </td>
                  <td>{c.yours}</td>
                  <td>{c.real}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small-text muted">Slots are named the way drummers count: 1 e & a, 2 e & a, and so on.</p>
        </>
      )}
    </div>
  )
}
