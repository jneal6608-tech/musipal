import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { INSTRUMENTS, type InstrumentId } from '../../../audio/instruments'
import { noteName } from '../../../audio/notes'
import { db, requestPersistentStorage } from '../../../db/db'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { DrillPage, type DrillLesson } from '../../../ui/DrillPage'
import { NumberField } from '../../../ui/NumberField'
import { useMidi } from '../ChordLab'
import { LabPlayer, type PlayOptions } from './engine'
import { ExportPanel } from './Export'
import { openProjectFile } from './file'
import { PianoRoll, StepGrid } from './Grid'
import { KitPanel, MixPanel, MuteSolo } from './Mix'
import { addPattern, clipOf, DRUMS, editClip, editPattern, editTrack, newProject, newTrack, PLAIN, removePattern, removeTrack, slotsOf, upgrade, usesNotes, type Project } from './project'
import { SaveFile } from './SaveFile'
import { songSlots } from './regions'
import { SampleBox, SamplePicker } from './SampleBox'
import { Arrange } from './Arrange'
import type { VocalRecorder } from './record'
import { deleteProject, tidyFrozen, useProject } from './store'
import { SynthBox } from './SynthBox'
import './lab.css'

const LESSON: DrillLesson = {
  id: 'studio.lab',
  title: 'Your first beat, one layer at a time',
  steps: [
    {
      heading: 'The grid is a clock',
      body: (
        <p>
          Time runs left to right, like the hands of a clock unrolled flat. One <Term id="bar">bar</Term> has 16 steps, and the brighter lines mark the four{' '}
          <Term id="beat">beats</Term>. Click a box and that sound plays when the line passes it.
        </p>
      ),
    },
    {
      heading: 'Patterns are bricks',
      body: (
        <p>
          A <Term id="pattern">pattern</Term> is one short loop. Make one, copy it, change the copy. A wall is built from the same few bricks, and so is most of a song. The
          Arrange tab is where you stack them.
        </p>
      ),
    },
    {
      heading: 'Notes have height',
      body: (
        <p>
          In the <Term id="piano-roll">note editor</Term>, higher on the screen is a higher note, and a longer bar is a longer note. Click to add, drag to move, drag the right
          edge to stretch, click again to remove.
        </p>
      ),
    },
    {
      heading: 'Your voice goes underneath',
      body: (
        <p>
          In the Arrange tab you can record over the beat. Think of the beat as a road and your vocals as cars: they sit on it, and if you move a stretch of road, its cars go with it.
        </p>
      ),
    },
    {
      heading: 'Nothing here is made for you',
      body: <p>The lab is like a piano: it has sounds, and it never plays on its own. Every project starts empty. What goes in is yours.</p>,
    },
    {
      heading: 'Keep a spare',
      body: (
        <p>
          Songs save by themselves, but only inside Chrome on this computer. That's like having one house key. A <Term id="project-file">project file</Term> is the spare you
          leave with a neighbour: save one from the Export tab, and keep it somewhere else.
        </p>
      ),
    },
  ],
}

export function Lab() {
  const [params, setParams] = useSearchParams()
  const id = Number(params.get('p')) || null
  const open = useCallback((n: number | null) => setParams(n ? { p: String(n) } : {}), [setParams])
  return (
    <DrillPage room="studio" title="🧪 Production lab" intro="Make your own songs: drums, bass, chords, melodies, your own sounds and your voice. Saved on this Chromebook as you go." lesson={LESSON}>
      {id ? <Open key={id} id={id} onClose={() => open(null)} /> : <Projects open={open} />}
    </DrillPage>
  )
}

function Projects({ open }: { open: (id: number) => void }) {
  const list = useLiveQuery(() => db.projects.orderBy('updatedAt').reverse().toArray(), [])
  const [name, setName] = useState('')
  const [file, setFile] = useState<{ busy?: boolean; bad?: string }>({})
  if (!list) return null
  const create = async (p: Project) => {
    const id = (await db.projects.add(p)) as number
    requestPersistentStorage().catch(() => {})
    return id
  }
  return (
    <>
      <form
        className="card row"
        onSubmit={async (e) => {
          e.preventDefault()
          open(await create(newProject(name.trim() || `Beat ${list.length + 1}`)))
        }}
      >
        <input type="text" value={name} placeholder={`Beat ${list.length + 1}`} aria-label="Name of the new beat" onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="primary">
          + New beat
        </button>
        <label className="small-text">
          Or open a <Term id="project-file">project file</Term>{' '}
          <input
            type="file"
            accept=".musicpal"
            disabled={file.busy}
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              setFile({ busy: true })
              try {
                open(await openProjectFile(f))
              } catch (err) {
                setFile({ bad: err instanceof Error ? err.message : String(err) })
              }
            }}
          />
        </label>
        {file.busy && <span className="muted small-text">Opening…</span>}
        {file.bad && <span className="bad small-text">{file.bad}</span>}
      </form>
      {list.map((p) => (
        <div key={p.id} className="card row">
          <button type="button" className="primary" onClick={() => open(p.id!)}>
            Open
          </button>
          <strong>{p.name}</strong>
          <span className="muted small-text">
            {p.bpm} BPM · {p.patterns.length} {p.patterns.length === 1 ? 'pattern' : 'patterns'} · {new Date(p.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
          </span>
          <span style={{ marginLeft: 'auto' }} />
          <SaveFile project={p} small />
          <button
            type="button"
            className="small"
            onClick={() => {
              const { id: _old, ...rest } = p
              const now = Date.now()
              void create({ ...rest, name: `${p.name} copy`, createdAt: now, updatedAt: now })
            }}
          >
            Duplicate
          </button>
          <button type="button" className="small danger" onClick={() => confirm(`Delete “${p.name}”? This cannot be undone.`) && deleteProject(p)}>
            Delete
          </button>
        </div>
      ))}
    </>
  )
}

function Open({ id, onClose }: { id: number; onClose: () => void }) {
  const [p, setP] = useState<Project | null | undefined>(undefined)
  useEffect(() => {
    let on = true
    void db.projects.get(id).then(async (x) => {
      const now = x ? await tidyFrozen(upgrade(x)) : null
      if (on) setP(now)
    })
    return () => {
      on = false
    }
  }, [id])
  if (p === undefined) return null
  if (!p)
    return (
      <div className="empty">
        That beat isn't here any more.{' '}
        <button type="button" onClick={onClose}>
          All beats
        </button>
      </div>
    )
  return <Editor first={p} onClose={onClose} />
}

/** Two rows of the computer keyboard laid out like piano keys. */
const KEYS = ['a', 'w', 's', 'e', 'd', 'f', 't', 'g', 'y', 'h', 'u', 'j', 'k', 'o', 'l']
type Tab = 'make' | 'arrange' | 'mix' | 'export'

function Editor({ first, onClose }: { first: Project; onClose: () => void }) {
  const { project, edit, undo, redo, canUndo, canRedo, commit } = useProject(first)
  const [player] = useState(() => new LabPlayer(first))
  const [playing, setPlaying] = useState<'pattern' | 'song' | null>(null)
  const [tab, setTab] = useState<Tab>('make')
  const [patId, setPatId] = useState(first.patterns[0].id)
  const [trackId, setTrackId] = useState(first.tracks[0]?.id ?? '')
  const [click, setClick] = useState(false)
  const [rec, setRec] = useState(false)
  const [low, setLow] = useState<Record<string, number>>({})
  const [ready, setReady] = useState(0)
  const [adding, setAdding] = useState(false)
  const [cursor, setCursor] = useState(0)
  const [recorder, setRecorder] = useState<VocalRecorder | null>(null)
  const stopRecording = useRef<(() => void) | null>(null)
  /** A new BPM that is waiting for an answer, because there are vocals. */
  const [newBpm, setNewBpm] = useState<number | null>(null)
  const [bpmBox, setBpmBox] = useState(0)
  const pattern = project.patterns.find((x) => x.id === patId) ?? project.patterns[0]
  const track = project.tracks.find((t) => t.id === trackId && t.kind !== 'vocal') ?? project.tracks.find((t) => t.kind !== 'vocal')
  const base = track ? (low[track.id] ?? (track.sample || track.inst === 'synth' ? 48 : undefined) ?? INSTRUMENTS.find((i) => i.id === track.inst)?.low ?? 48) : 48

  useEffect(() => player.sync(project), [player, project])
  useEffect(() => {
    player.click = click
  }, [player, click])
  useEffect(() => {
    player.onEnd = () => setPlaying(null)
    return () => player.stop()
  }, [player])
  // Switching pattern while it plays switches what you hear.
  useEffect(() => {
    if (playing === 'pattern') player.select({ pattern: pattern.id })
  }, [player, playing, pattern.id])
  const sampleId = track?.sample?.audioId
  useEffect(() => {
    if (sampleId === undefined) return
    let on = true
    void player.load().then(() => on && setReady((n) => n + 1))
    return () => {
      on = false
    }
  }, [player, sampleId])

  const stop = useCallback(() => {
    player.stop()
    setPlaying(null)
  }, [player])
  const play = useCallback(
    (what: 'pattern' | 'song', opts?: PlayOptions) => {
      setPlaying(what)
      void player.play(what === 'song' ? 'song' : { pattern: pattern.id }, opts)
    },
    [player, pattern.id],
  )

  /* ---- Playing by hand: on-screen, computer keys or a connected keyboard ---- */
  const held = useRef(new Map<string, { voice: Promise<{ stop: () => void } | null>; m: number; from: number | null; pattern: string; v: number }>())
  const where = () => {
    const p = player.position()
    return rec && playing === 'pattern' && p?.pattern === pattern.id ? p.exact : null
  }
  function noteOn(key: string, m: number, v = 0.7) {
    if (!track || held.current.has(key)) return
    if (usesNotes(track)) held.current.set(key, { voice: player.press(track.id, m, v, 8), m, from: where(), pattern: pattern.id, v })
  }
  function noteOff(key: string) {
    const h = held.current.get(key)
    if (!h) return
    held.current.delete(key)
    void h.voice.then((x) => x?.stop())
    const end = where()
    if (h.from === null || end === null || !track || h.pattern !== pattern.id) return
    const slots = slotsOf(pattern)
    // Snap to the nearest step. A note played just before the loop restarts belongs to step 1.
    const s = Math.round(h.from) % slots
    const length = end >= h.from ? end - h.from : end + slots - h.from
    const l = Math.max(1, Math.min(slots - s, Math.round(length)))
    edit((p) => editClip(p, pattern.id, track.id, (c) => ({ ...c, notes: [...c.notes.filter((n) => !(n.s === s && n.m === h.m)), { s, l, m: h.m, v: h.v }] })), 'rec')
  }
  function pad(i: number, v = 0.7) {
    if (!track || usesNotes(track)) return
    const d = track.kind === 'drums' ? DRUMS[i]?.id : undefined
    if (track.kind === 'drums' && !d) return
    const n = track.sample?.mode === 'pads' ? i : undefined
    if (n !== undefined && !track.sample?.pads?.[n]) return
    const which = { ...(d ? { d } : {}), ...(n === undefined ? {} : { p: n }) }
    void player.tap(track.id, { s: 0, v, ...which })
    const at = where()
    if (at === null) return
    const s = Math.round(at) % slotsOf(pattern)
    edit((p) => editClip(p, pattern.id, track.id, (c) => ({ ...c, hits: [...c.hits.filter((h) => !(h.s === s && h.d === d && h.p === n)), { s, v, ...which }] })), 'rec')
  }
  const midi = useMidi((m, on, vel) => {
    if (track && usesNotes(track)) return on ? noteOn(`midi${m}`, m, Math.max(0.2, vel)) : noteOff(`midi${m}`)
    if (on) pad(track?.sample?.mode === 'pads' ? (m + 12) % 16 : m % 12, Math.max(0.2, vel))
  })

  const act = useRef<{ down: (e: KeyboardEvent) => void; up: (e: KeyboardEvent) => void }>({ down: () => {}, up: () => {} })
  useEffect(() => {
    act.current = {
      down: (e) => {
        const el = e.target as HTMLElement
        if (el.closest('input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea, select')) return
        const k = e.key.toLowerCase()
        // While recording, the only key that does anything is Space, and it stops.
        if (recorder) {
          if (k === ' ') {
            e.preventDefault()
            if (!e.repeat) stopRecording.current?.()
          }
          return
        }
        if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) {
          e.preventDefault()
          return k === 'y' || e.shiftKey ? redo() : undo()
        }
        if (e.ctrlKey || e.metaKey || e.altKey) return
        if (k === ' ') {
          e.preventDefault()
          if (!e.repeat) (playing ? stop : () => (tab === 'make' ? play('pattern') : play('song', { at: tab === 'arrange' ? cursor : 0 })))()
          return
        }
        if (e.repeat || tab !== 'make') return
        if (KEYS.includes(k)) noteOn(k, base + 12 + KEYS.indexOf(k))
        else if (/^[1-8]$/.test(k)) pad(Number(k) - 1)
      },
      up: (e) => noteOff(e.key.toLowerCase()),
    }
  })
  useEffect(() => {
    const d = (e: KeyboardEvent) => act.current.down(e)
    const u = (e: KeyboardEvent) => act.current.up(e)
    window.addEventListener('keydown', d)
    window.addEventListener('keyup', u)
    return () => {
      window.removeEventListener('keydown', d)
      window.removeEventListener('keyup', u)
    }
  }, [])

  const myVocals = project.regions.flatMap((r) => r.takes.map((t) => ({ audioId: t.audioId, name: `${project.tracks.find((x) => x.id === r.track)?.name ?? 'Vocals'}, ${t.name}` })))
  const addTrack = (t: ReturnType<typeof newTrack>, audio: number[] = []) => {
    edit((p) => ({ ...p, tracks: [...p.tracks, t], audio: [...p.audio, ...audio] }))
    setTrackId(t.id)
    setAdding(false)
  }

  return (
    <div className="lab">
      <div className={`card lab-bar ${recorder ? 'locked' : ''}`} inert={!!recorder}>
        <div className="row">
          <button type="button" className="small" onClick={onClose}>
            ← All beats
          </button>
          <input type="text" className="lab-title" value={project.name} aria-label="Name" onChange={(e) => edit((p) => ({ ...p, name: e.target.value }), 'name')} />
          <button type="button" className="small" disabled={!canUndo} onClick={undo}>
            ↶ Undo
          </button>
          <button type="button" className="small" disabled={!canRedo} onClick={redo}>
            ↷ Redo
          </button>
        </div>
        <div className="row">
          {playing ? (
            <button type="button" className="primary" onClick={stop}>
              ■ Stop
            </button>
          ) : (
            <>
              <button type="button" className="primary" onClick={() => play('pattern')}>
                ▶ Pattern {pattern.name}
              </button>
              <button type="button" onClick={() => play('song')} disabled={!songSlots(project)}>
                ▶ Song
              </button>
            </>
          )}
          <label>
            <Term id="bpm">BPM</Term> <NumberField key={bpmBox} value={project.bpm} min={40} max={200} width="5rem" onCommit={(bpm) => (project.regions.length ? setNewBpm(bpm) : edit((p) => ({ ...p, bpm })))} />
          </label>
          <label>
            <Term id="swing">Swing</Term> <input type="range" min={0} max={0.5} step={0.01} value={project.swing} aria-label="Swing" onChange={(e) => edit((p) => ({ ...p, swing: Number(e.target.value) }), 'swing')} />{' '}
            <span className="small-text muted">{Math.round(project.swing * 100)}%</span>
          </label>
          <label>
            <input type="checkbox" checked={click} onChange={(e) => setClick(e.target.checked)} /> Click
          </label>
          <span className="small-text muted">Space = play and stop</span>
        </div>
        {newBpm !== null && (
          <div className="banner warn">
            <p style={{ margin: 0 }}>
              <strong>Your vocals won't change speed.</strong> At {newBpm} BPM the beat moves but the recordings stay as they were sung, so they'll drift apart from it.
            </p>
            <div className="row">
              <button
                type="button"
                className="primary"
                onClick={async () => {
                  const { id: _old, ...rest } = project
                  const now = Date.now()
                  await db.projects.add({ ...rest, name: `${project.name} (${project.bpm} BPM)`, createdAt: now, updatedAt: now })
                  edit((p) => ({ ...p, bpm: newBpm }))
                  setNewBpm(null)
                }}
              >
                Keep a copy at {project.bpm}, then change
              </button>
              <button
                type="button"
                onClick={() => {
                  edit((p) => ({ ...p, bpm: newBpm }))
                  setNewBpm(null)
                }}
              >
                Just change it
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewBpm(null)
                  setBpmBox((n) => n + 1)
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        <div className="row tabs" role="tablist">
          {(
            [
              ['make', '🥁 Make'],
              ['arrange', '🧱 Arrange'],
              ['mix', '🎛️ Mix'],
              ['export', '💿 Export'],
            ] as const
          ).map(([t, name]) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? 'primary' : ''} onClick={() => setTab(t)}>
              {name}
            </button>
          ))}
        </div>
      </div>

      {tab === 'make' && (
        <>
          <div className="card">
            <div className="row">
              <Term id="pattern">Pattern</Term>
              {project.patterns.map((x) => (
                <button key={x.id} type="button" className={`small ${x === pattern ? 'primary' : ''}`} onClick={() => setPatId(x.id)}>
                  {x.name}
                </button>
              ))}
              <button
                type="button"
                className="small"
                onClick={() => {
                  const r = addPattern(project)
                  edit(() => r.project)
                  setPatId(r.id)
                }}
              >
                + Empty
              </button>
              <button
                type="button"
                className="small"
                onClick={() => {
                  const r = addPattern(project, pattern.id)
                  edit(() => r.project)
                  setPatId(r.id)
                }}
              >
                + Copy of {pattern.name}
              </button>
              <label>
                Length{' '}
                <select value={pattern.bars} onChange={(e) => edit((p) => editPattern(p, pattern.id, { bars: Number(e.target.value) }))}>
                  {[1, 2, 4].map((b) => (
                    <option key={b} value={b}>
                      {b} {b === 1 ? 'bar' : 'bars'}
                    </option>
                  ))}
                </select>
              </label>
              {project.patterns.length > 1 && (
                <button type="button" className="small danger" onClick={() => edit((p) => removePattern(p, pattern.id))}>
                  Remove {pattern.name}
                </button>
              )}
            </div>
          </div>
          <div className="card">
            <div className="row track-tabs">
              {project.tracks.filter((t) => t.kind !== 'vocal').map((t) => {
                const c = clipOf(pattern, t.id)
                return (
                  <span key={t.id} className={`track-tab ${t === track ? 'on' : ''} ${t.mute ? 'off' : ''}`}>
                    <button type="button" className="small" aria-pressed={t === track} onClick={() => setTrackId(t.id)}>
                      {t.kind === 'drums' ? '🥁' : t.kind === 'sample' ? '📼' : '🎹'} {t.name} {(c.hits.length > 0 || c.notes.length > 0) && '•'}
                    </button>
                    <MuteSolo t={t} edit={edit} />
                  </span>
                )
              })}
              <button type="button" className="small" onClick={() => setAdding(!adding)} aria-expanded={adding}>
                + Track
              </button>
            </div>
            {adding && (
              <div className="row lens-block">
                {INSTRUMENTS.map((i) => (
                  <button key={i.id} type="button" className="small" title={i.plain} onClick={() => addTrack(newTrack('notes', i.name, { inst: i.id }))}>
                    {i.name}
                  </button>
                ))}
                <button type="button" className="small" title="Build your own sound from one plain tone" onClick={() => addTrack(newTrack('notes', 'Synth', { inst: 'synth', synth: PLAIN }))}>
                  Synth
                </button>
                <button type="button" className="small" onClick={() => addTrack(newTrack('drums', 'Drums'))}>
                  Drums
                </button>
                <SamplePicker own={myVocals} onPick={(sample) => addTrack(newTrack('sample', sample.name.slice(0, 24), { sample }), [sample.audioId])} />
              </div>
            )}
            {track && (
              <div className="lens-block">
                <div className="row lab-tools">
                  <input type="text" className="track-name" value={track.name} aria-label="Track name" onChange={(e) => edit((p) => editTrack(p, track.id, { name: e.target.value }), 'tname')} />
                  {track.kind === 'notes' && (
                    <>
                      <select value={track.inst} aria-label="Sound" onChange={(e) => edit((p) => editTrack(p, track.id, { inst: e.target.value as InstrumentId | 'synth', ...(e.target.value === 'synth' && !track.synth ? { synth: PLAIN } : {}) }))}>
                        {INSTRUMENTS.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name}
                          </option>
                        ))}
                        <option value="synth">Synth (your own sound)</option>
                      </select>
                    </>
                  )}
                  {usesNotes(track) && (
                    <>
                      <span className="small-text">
                        Octave{' '}
                        <button type="button" className="small" aria-label="Lower" disabled={base <= 12} onClick={() => setLow({ ...low, [track.id]: base - 12 })}>
                          −
                        </button>{' '}
                        {noteName(base)} to {noteName(base + 35)}{' '}
                        <button type="button" className="small" aria-label="Higher" disabled={base >= 72} onClick={() => setLow({ ...low, [track.id]: base + 12 })}>
                          +
                        </button>
                      </span>
                    </>
                  )}
                  <button
                    type="button"
                    className={`small ${rec ? 'rec-on' : ''}`}
                    aria-pressed={rec}
                    onClick={() => {
                      setRec(!rec)
                      if (!rec && !playing) play('pattern')
                    }}
                  >
                    ● {rec ? 'Recording what you play' : 'Record by playing'}
                  </button>
                  <span className="small-text muted">
                    {track.kind === 'drums' ? 'Keys 1 to 8 play the drums.' : track.sample?.mode === 'pads' ? 'Keys 1 to 8 play the first pads.' : !usesNotes(track) ? 'Key 1 plays it.' : 'Keys A to L play notes, W E T Y U O are the black keys.'}
                  </span>
                  {midi.names === null ? (
                    <button type="button" className="small" onClick={midi.connect}>
                      Connect a keyboard
                    </button>
                  ) : (
                    <span className="small-text muted">{midi.names.join(', ') || 'No keyboard found'}</span>
                  )}
                  <button type="button" className="small danger" onClick={() => edit((p) => removeTrack(p, track.id))}>
                    Remove track
                  </button>
                </div>
                {track.kind === 'sample' && <SampleBox key={track.id} project={project} track={track} edit={edit} player={player} ready={ready} />}
                {track.inst === 'synth' && <SynthBox key={track.id} track={track} edit={edit} />}
                {usesNotes(track) ? (
                  <PianoRoll project={project} pattern={pattern} track={track} edit={edit} player={player} playing={!!playing} low={base} />
                ) : (
                  <StepGrid project={project} pattern={pattern} track={track} edit={edit} player={player} playing={!!playing} />
                )}
                {track.kind === 'drums' && <KitPanel track={track} edit={edit} hear={(d) => player.tap(track.id, { s: 0, v: 0.7, d })} />}
              </div>
            )}
          </div>
        </>
      )}
      {tab === 'arrange' && (
        <Arrange
          {...{ project, edit, commit, player, cursor, setCursor, recorder, setRecorder }}
          playing={playing === 'song'}
          onPlay={(o) => play('song', o)}
          onStop={stop}
          stopRef={stopRecording}
        />
      )}
      {tab === 'mix' && (
        <div className="card">
          <MixPanel {...{ project, edit, commit, player }} playing={!!playing} />
        </div>
      )}
      {tab === 'export' && (
        <div className="card">
          <ExportPanel project={project} pattern={pattern} />
        </div>
      )}
      <Why>
        This is where the ear training gets used: you hear something in your head, then find the sound, the step and the note that match it. When you're stuck on how something works, the lessons in the <Link to="/room/studio">Studio</Link>{' '}
        explain it. They won't tell you what to make.
      </Why>
    </div>
  )
}
