import { useEffect, useRef, useState } from 'react'
import { chordInKey, nameChord, stepRole } from '../../audio/chords'
import { getAudioContext } from '../../audio/engine'
import { INSTRUMENTS, playNote, type InstrumentId } from '../../audio/instruments'
import { className, noteName, pitchClass } from '../../audio/notes'
import { Term } from '../../shell/lessons/Term'
import { Why } from '../../shell/lessons/Why'
import { DrillPage } from '../../ui/DrillPage'
import { Piano } from '../voice/parts'

/** Notes held on a connected keyboard. Chrome asks permission the first time. */
export function useMidi(onNote: (midi: number, on: boolean, vel: number) => void) {
  const [names, setNames] = useState<string[] | null>(null)
  const [error, setError] = useState('')
  const cb = useRef(onNote)
  const access = useRef<MIDIAccess | null>(null)
  useEffect(() => {
    cb.current = onNote
  })
  useEffect(
    () => () => {
      access.current?.inputs.forEach((i) => (i.onmidimessage = null))
      if (access.current) access.current.onstatechange = null
    },
    [],
  )
  async function connect() {
    if (!navigator.requestMIDIAccess) return setError("This browser can't use music keyboards.")
    try {
      const a = await navigator.requestMIDIAccess()
      access.current = a
      const refresh = () => {
        setNames([...a.inputs.values()].map((i) => i.name ?? 'Keyboard'))
        a.inputs.forEach(
          (i) =>
            (i.onmidimessage = (e) => {
              const [st, note, vel] = e.data ?? []
              const kind = st & 0xf0
              if (kind === 0x90 && vel > 0) cb.current(note, true, vel / 127)
              else if (kind === 0x80 || kind === 0x90) cb.current(note, false, 0)
            }),
        )
      }
      refresh()
      a.onstatechange = refresh
    } catch {
      setError('Chrome blocked access to music keyboards. You can still use the on-screen keys.')
    }
  }
  return { names, error, connect }
}

export function ChordLab() {
  const [keys, setKeys] = useState<number[]>([])
  const [inst, setInst] = useState<InstrumentId>('keys')
  const [key, setKey] = useState<number | null>(null)
  const [minor, setMinor] = useState(false)
  const voices = useRef(new Map<number, { stop: (t: number) => void }>())
  useEffect(() => {
    const v = voices.current
    return () => v.forEach((x) => x.stop(getAudioContext().currentTime))
  }, [])

  const sound = (m: number, dur: number, vel = 0.8) => {
    const c = getAudioContext()
    void c.resume()
    return playNote(c, inst, m, c.currentTime + 0.01, dur, vel, c.destination)
  }
  const midi = useMidi((m, on, vel) => {
    voices.current.get(m)?.stop(getAudioContext().currentTime)
    voices.current.delete(m)
    if (on) voices.current.set(m, sound(m, 8, vel))
    setKeys((k) => (on ? [...k.filter((x) => x !== m), m] : k.filter((x) => x !== m)))
  })
  const named = nameChord(keys)
  const role = named && key !== null ? chordInKey(named.chord, key, minor) : null
  const low = 48
  const high = 77
  const marks = Object.fromEntries(keys.map((k) => [k, named && pitchClass(k) === named.chord.root ? 'var(--accent-2)' : 'var(--accent)']))

  return (
    <DrillPage
      room="studio"
      title="💜 Chord feelings lab"
      intro="Press keys, hear chords, and find out why they feel the way they do."
      lesson={{
        id: 'studio.feelings',
        title: 'Why chords have moods',
        steps: [
          {
            heading: 'Distance makes the mood',
            body: (
              <p>
                A chord's feeling comes from the gaps between its notes, not from the notes themselves. It's like seating at a dinner table: the same three people feel
                different squeezed together or spread out.
              </p>
            ),
            examples: [
              { label: 'Even, wide gaps', play: (c) => [48, 55, 64].forEach((m) => playNote(c, 'keys', m, c.currentTime + 0.05, 1.8, 0.8, c.destination)) },
              { label: 'Squeezed together', play: (c) => [60, 61, 62].forEach((m) => playNote(c, 'keys', m, c.currentTime + 0.05, 1.8, 0.8, c.destination)) },
            ],
          },
          {
            heading: 'Home and away',
            body: (
              <p>
                In a <Term id="key-music">key</Term>, one chord feels like home. Others feel like leaving, or like standing at the door about to come back in. Pick a key
                below to see each chord's job.
              </p>
            ),
          },
        ],
      }}
    >
      <div className="card">
        <div className="row">
          <label>
            Sound
            <select value={inst} onChange={(e) => setInst(e.target.value as InstrumentId)}>
              {INSTRUMENTS.filter((i) => i.id !== 'sub').map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <Term id="key-music">Key</Term>
            <select value={key ?? ''} onChange={(e) => setKey(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">none</option>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i}>
                  {className(i)}
                </option>
              ))}
            </select>
          </label>
          {key !== null && (
            <select value={minor ? 'minor' : 'major'} aria-label="Major or minor key" onChange={(e) => setMinor(e.target.value === 'minor')}>
              <option>major</option>
              <option>minor</option>
            </select>
          )}
          {midi.names === null ? (
            <button type="button" className="small" onClick={midi.connect}>
              Connect a keyboard
            </button>
          ) : (
            <span className="small-text muted">{midi.names.length ? `Connected: ${midi.names.join(', ')}` : 'No keyboard found. Plug one in and it will appear.'}</span>
          )}
        </div>
        {midi.error && <p className="warn small-text">{midi.error}</p>}
        <Piano
          low={low}
          high={high}
          marks={marks}
          onKey={(m) => {
            if (!keys.includes(m)) sound(m, 0.9)
            setKeys((k) => (k.includes(m) ? k.filter((x) => x !== m) : [...k, m]))
          }}
        />
        <div className="row">
          <button type="button" className="primary" disabled={!keys.length} onClick={() => keys.forEach((k) => sound(k, 2))}>
            ▶ Play together
          </button>
          <button type="button" disabled={!keys.length} onClick={() => setKeys([])}>
            Clear
          </button>
          <span className="small-text muted">Tap a key to hold it down, tap again to let go.</span>
        </div>
      </div>
      {keys.length > 0 && (
        <div className="card">
          {named ? (
            <>
              <p className="big-number">{named.chord.label}</p>
              <p>
                <strong>
                  {className(named.chord.root)} {named.chord.quality.name}
                </strong>
                {named.inversion && (
                  <>
                    {' '}
                    (<Term id="inversion">inversion</Term>: {className(Math.min(...keys))} is at the bottom, so it feels less planted)
                  </>
                )}
              </p>
              <p>{named.chord.quality.why}</p>
              {role && (
                <p>
                  In {className(key!)} {minor ? 'minor' : 'major'}: {role.text}
                </p>
              )}
              <ul className="small-text">
                {named.chord.quality.steps.map((s) => (
                  <li key={s}>
                    {className(named.chord.root + s)}: {stepRole(s)}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>
              {[...keys].sort((a, b) => a - b).map(noteName).join(', ')}.{' '}
              {keys.length < 3 ? 'Add more keys to make a chord.' : "I don't have a common name for this mix. That doesn't make it wrong: some of the most interesting sounds don't have one."}
            </p>
          )}
        </div>
      )}
      <Why>This room explains what you play. It will never tell you what to play next. That part is yours.</Why>
    </DrillPage>
  )
}
