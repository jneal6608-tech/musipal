import { useEffect, useRef, useState } from 'react'
import type { DrumId } from '../../../audio/drums'
import { className, noteName, pitchClass } from '../../../audio/notes'
import { useFrame } from '../../voice/parts'
import type { LabPlayer } from './engine'
import { clipOf, DRUMS, editClip, slotsOf, toggleHit, type Hit, type Note, type Pattern, type Project, type Track } from './project'
import type { Edit } from './store'

export const LEVELS = [
  { v: 0.95, name: 'Loud' },
  { v: 0.7, name: 'Normal' },
  { v: 0.35, name: 'Soft' },
]

/** A line that follows the music. Moves by style, so React doesn't redraw 60 times a second. */
function Playhead({ player, playing, pattern, slots }: { player: LabPlayer; playing: boolean; pattern: string; slots: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useFrame(playing, () => {
    const p = player.position()
    const el = ref.current
    if (!el) return
    const on = !!p && p.pattern === pattern
    el.style.opacity = on ? '1' : '0'
    if (on) el.style.left = `${(Math.min(slots, p.exact) / slots) * 100}%`
  })
  return playing ? <div ref={ref} className="playhead" style={{ opacity: 0 }} /> : null
}

interface Shared {
  project: Project
  pattern: Pattern
  track: Track
  edit: Edit
  player: LabPlayer
  playing: boolean
}

/** Drum rows (or one row for a sample). Click or drag to put hits in and take them out. */
export function StepGrid({ project, pattern, track, edit, player, playing }: Shared) {
  const [vel, setVel] = useState(0.7)
  const [roll, setRoll] = useState(1)
  const pads = track.sample?.mode === 'pads' ? (track.sample.pads ?? []) : null
  const paint = useRef<{ row: string; add: boolean } | null>(null)
  /** One drag is one undo step. */
  const stroke = useRef(0)
  const slots = slotsOf(pattern)
  const clip = clipOf(pattern, track.id)
  const rows: { id?: DrumId; pad?: number; name: string }[] = pads ? pads.map((_, pad) => ({ pad, name: `Pad ${pad + 1}` })) : track.kind === 'drums' ? DRUMS : [{ name: track.sample?.name ?? 'Sample' }]
  useEffect(() => {
    const up = () => (paint.current = null)
    window.addEventListener('pointerup', up)
    return () => window.removeEventListener('pointerup', up)
  }, [])

  const at = (r: (typeof rows)[number], s: number) => clip.hits.find((h) => h.d === r.id && h.p === r.pad && h.s === s)
  const put = (h: Hit) => edit((p) => editClip(p, pattern.id, track.id, (c) => toggleHit(c, h)), `paint${stroke.current}`)
  const hit = (r: (typeof rows)[number], s: number): Hit => ({ s, v: vel, ...(r.id ? { d: r.id } : {}), ...(r.pad === undefined ? {} : { p: r.pad }), ...(roll > 1 ? { r: roll } : {}) })

  return (
    <>
      <div className="row lab-tools">
        <span className="small-text">New hits:</span>
        {LEVELS.map((l) => (
          <button key={l.name} type="button" className={`small ${vel === l.v ? 'primary' : ''}`} onClick={() => setVel(l.v)}>
            {l.name}
          </button>
        ))}
        <label className="small-text">
          Roll{' '}
          <select value={roll} onChange={(e) => setRoll(Number(e.target.value))}>
            <option value={1}>off</option>
            <option value={2}>2 per step</option>
            <option value={3}>3 per step</option>
            <option value={4}>4 per step</option>
          </select>
        </label>
        <button type="button" className="small" disabled={!clip.hits.length} onClick={() => edit((p) => editClip(p, pattern.id, track.id, (c) => ({ ...c, hits: [] })))}>
          Clear
        </button>
      </div>
      <div className="lab-scroll">
        <div className="lab-steps" style={{ minWidth: `${7 + slots * 1.75}rem` }}>
          {rows.map((r) => (
            <div key={r.name} className="lab-row">
              <button type="button" className="lab-name" title="Hear it" onClick={() => player.tap(track.id, hit(r, 0))}>
                {r.name}
              </button>
              <div className="lab-cells" style={{ gridTemplateColumns: `repeat(${slots}, 1fr)` }}>
                {Array.from({ length: slots }, (_, s) => {
                  const h = at(r, s)
                  return (
                    <button
                      key={s}
                      type="button"
                      className={`cell ${h ? 'on' : ''} ${s % 4 === 0 ? 'beat' : ''} ${s % 16 === 0 && s ? 'bar' : ''}`}
                      style={h ? { opacity: 0.4 + h.v * 0.6 } : undefined}
                      aria-label={`${r.name}, step ${s + 1}${h ? ', on' : ''}`}
                      aria-pressed={!!h}
                      onPointerDown={(e) => {
                        e.currentTarget.releasePointerCapture?.(e.pointerId)
                        stroke.current++
                        const n = hit(r, s)
                        const same = !!h && h.v === n.v && (h.r ?? 1) === (n.r ?? 1)
                        paint.current = { row: r.name, add: !same }
                        put(n)
                        if (!same && !playing) void player.tap(track.id, n)
                      }}
                      onPointerEnter={() => {
                        const m = paint.current
                        if (m && m.row === r.name && m.add === !h) put(m.add ? hit(r, s) : h!)
                      }}
                      onKeyDown={(e) => e.key === 'Enter' && put(hit(r, s))}
                    >
                      {h?.r ? h.r : ''}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
          <div className="lab-head">
            <Playhead player={player} playing={playing} pattern={pattern.id} slots={slots} />
          </div>
        </div>
      </div>
      {project.swing > 0 && <p className="small-text muted">Swing is on, so every second step plays a little late.</p>}
    </>
  )
}

const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] }
const ROW = 18
const BLACK = new Set([1, 3, 6, 8, 10])

/** Notes as bars: up is higher, longer is longer. */
export function PianoRoll({ project, pattern, track, edit, player, playing, low }: Shared & { low: number }) {
  const TOP = low + 35
  const slots = slotsOf(pattern)
  const clip = clipOf(pattern, track.id)
  const grid = useRef<HTMLDivElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const [vel, setVel] = useState(0.7)
  const [len, setLen] = useState(2)
  /** What the pointer is doing. The note being changed is drawn from here until you let go. */
  const [drag, setDrag] = useState<{ mode: 'new' | 'move' | 'size'; from: Note | null; note: Note; x: number; y: number; moved: boolean } | null>(null)

  useEffect(() => {
    // Open on the middle octave, or wherever the notes are.
    const ms = clipOf(pattern, track.id).notes.map((n) => n.m)
    const mid = ms.length ? (Math.min(...ms) + Math.max(...ms)) / 2 : low + 14
    if (scroll.current) scroll.current.scrollTop = (TOP - mid) * ROW - scroll.current.clientHeight / 2
    // Only when a different track or pattern is opened, not on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.id, pattern.id, low])

  const place = (e: React.PointerEvent) => {
    const r = grid.current!.getBoundingClientRect()
    return { s: ((e.clientX - r.left) / r.width) * slots, m: TOP - Math.floor((e.clientY - r.top) / ROW) }
  }
  const setNotes = (f: (n: Note[]) => Note[], tag?: string) => edit((p) => editClip(p, pattern.id, track.id, (c) => ({ ...c, notes: f(c.notes) })), tag)
  const hear = (m: number) => !playing && void player.press(track.id, m, vel, 0.35)

  function down(e: React.PointerEvent, n?: Note) {
    if (e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    grid.current!.setPointerCapture(e.pointerId)
    const at = place(e)
    if (n) {
      const nearEnd = at.s > n.s + n.l - Math.min(0.6, n.l * 0.35)
      setDrag({ mode: nearEnd ? 'size' : 'move', from: n, note: n, x: at.s, y: at.m, moved: false })
      hear(n.m)
    } else {
      const s = Math.max(0, Math.min(slots - 1, Math.floor(at.s)))
      const note = { s, l: Math.min(len, slots - s), m: at.m, v: vel }
      setDrag({ mode: 'new', from: null, note, x: at.s, y: at.m, moved: false })
      hear(at.m)
    }
  }
  function move(e: React.PointerEvent) {
    if (!drag) return
    const at = place(e)
    const base = drag.from ?? drag.note
    let note = drag.note
    if (drag.mode === 'move') {
      const s = Math.max(0, Math.min(slots - base.l, base.s + Math.round(at.s - drag.x)))
      const m = Math.max(low, Math.min(TOP, base.m + (at.m - drag.y)))
      note = { ...base, s, m }
      if (m !== drag.note.m) hear(m)
    } else if (drag.mode === 'size' || Math.abs(at.s - drag.x) > 0.5) {
      note = { ...base, l: Math.max(1, Math.min(slots - base.s, Math.ceil(at.s - base.s))) }
    }
    const moved = drag.moved || note.s !== base.s || note.m !== base.m || note.l !== base.l
    setDrag({ ...drag, note, moved })
  }
  function up() {
    if (!drag) return
    const { from, note, moved, mode } = drag
    setDrag(null)
    // A click without moving takes a note out.
    if (from && !moved) return setNotes((ns) => ns.filter((n) => n !== from))
    // Two notes of the same pitch can't share a start.
    setNotes((ns) => [...ns.filter((n) => n !== from && !(n.s === note.s && n.m === note.m)), note])
    if (mode !== 'move') setLen(note.l)
  }

  const inKey = (m: number) => !project.key || SCALE[project.key.minor ? 'minor' : 'major'].includes(pitchClass(m - project.key.root))
  const shown = [...clip.notes.filter((n) => n !== drag?.from), ...(drag ? [drag.note] : [])]
  const rows = Array.from({ length: 36 }, (_, i) => TOP - i)
  return (
    <>
      <div className="row lab-tools">
        <span className="small-text">New notes:</span>
        {LEVELS.map((l) => (
          <button key={l.name} type="button" className={`small ${vel === l.v ? 'primary' : ''}`} onClick={() => setVel(l.v)}>
            {l.name}
          </button>
        ))}
        <label className="small-text">
          Length{' '}
          <select value={len} onChange={(e) => setLen(Number(e.target.value))}>
            {[...new Set([1, 2, 3, 4, 6, 8, 12, 16, len])]
              .sort((a, b) => a - b)
              .map((l) => (
                <option key={l} value={l}>
                  {l % 4 ? `${l} ${l === 1 ? 'step' : 'steps'}` : `${l / 4} ${l === 4 ? 'beat' : 'beats'}`}
                </option>
              ))}
          </select>
        </label>
        <label className="small-text">
          Highlight key{' '}
          <select
            value={project.key ? `${project.key.root}${project.key.minor ? 'm' : ''}` : ''}
            onChange={(e) => {
              const v = e.target.value
              edit((p) => ({ ...p, key: v ? { root: parseInt(v), minor: v.endsWith('m') } : null }))
            }}
          >
            <option value="">none</option>
            {[false, true].flatMap((minor) =>
              Array.from({ length: 12 }, (_, i) => (
                <option key={`${i}${minor}`} value={`${i}${minor ? 'm' : ''}`}>
                  {className(i)} {minor ? 'minor' : 'major'}
                </option>
              )),
            )}
          </select>
        </label>
        <button type="button" className="small" disabled={!clip.notes.length} onClick={() => setNotes(() => [])}>
          Clear
        </button>
      </div>
      <div className="lab-scroll roll" ref={scroll}>
        <div className="roll-inner" style={{ minWidth: `${3.5 + slots * 1.75}rem` }}>
          <div className="roll-keys">
            {rows.map((m) => (
              <button key={m} type="button" className={BLACK.has(pitchClass(m)) ? 'black' : ''} style={{ height: ROW }} aria-label={`Play ${noteName(m)}`} onPointerDown={() => void player.press(track.id, m, vel, 0.6)}>
                {pitchClass(m) === 0 || m === project.key?.root ? noteName(m) : ''}
              </button>
            ))}
          </div>
          <div ref={grid} className="roll-grid" style={{ height: rows.length * ROW, backgroundSize: `${100 / slots}% 100%` }} onPointerDown={(e) => down(e)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}>
            {rows.map((m, i) => (
              <div key={m} className={`roll-row ${BLACK.has(pitchClass(m)) ? 'black' : ''} ${inKey(m) ? '' : 'out'} ${project.key && pitchClass(m) === project.key.root ? 'home' : ''}`} style={{ top: i * ROW, height: ROW }} />
            ))}
            {Array.from({ length: slots / 4 }, (_, b) => (
              <div key={b} className={`roll-beat ${b % 4 ? '' : 'bar'}`} style={{ left: `${((b * 4) / slots) * 100}%` }} />
            ))}
            {shown
              .filter((n) => n.s < slots && n.m <= TOP && n.m >= low)
              .map((n) => (
                <div
                  key={`${n.s}-${n.m}`}
                  className={`roll-note ${n === drag?.note ? 'held' : ''}`}
                  title={`${noteName(n.m)}. Drag to move, drag the right edge to stretch, click to remove.`}
                  style={{ left: `${(n.s / slots) * 100}%`, width: `${(Math.min(n.l, slots - n.s) / slots) * 100}%`, top: (TOP - n.m) * ROW + 1, height: ROW - 2, opacity: 0.45 + n.v * 0.55 }}
                  onPointerDown={(e) => down(e, n)}
                >
                  {n.l >= 2 && noteName(n.m)}
                </div>
              ))}
            <Playhead player={player} playing={playing} pattern={pattern.id} slots={slots} />
          </div>
        </div>
      </div>
      {clip.notes.some((n) => n.m > TOP || n.m < low) && <p className="small-text warn">Some notes are outside this view. Change the octave to see them.</p>}
    </>
  )
}
