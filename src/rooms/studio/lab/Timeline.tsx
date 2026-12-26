import { useMemo, useRef, useState } from 'react'
import { useFrame } from '../../voice/parts'
import type { LabPlayer } from './engine'
import { hz, toHz } from './fx'
import { MuteSolo } from './Mix'
import { Waves } from './peaks'
import { timeline, totalSlots, type Auto, type AutoParam, type Project, type Region } from './project'
import { blockStarts, dropPoint, lineAt, moveRegion, points, segments, setPoint, songSlots, startOf, stepOf, trimEnd, trimStart } from './regions'
import type { Edit } from './store'

export const LINE_NAMES: Record<AutoParam, string> = { volume: 'Volume', pan: 'Pan', filter: 'Filter', reverb: 'Reverb', delay: 'Delay' }
export function lineValue(x: AutoParam, v: number): string {
  if (x === 'filter') return hz(toHz(v))
  if (x === 'pan') return Math.abs(v - 0.5) < 0.02 ? 'middle' : `${Math.round(Math.abs(v - 0.5) * 200)}% ${v < 0.5 ? 'left' : 'right'}`
  return `${Math.round(v * 100)}%`
}

export type Selected = { kind: 'block' | 'region' | 'track'; id: string } | null
interface Drag {
  id: string
  mode: 'move' | 'start' | 'end'
  x: number
  dx: number
}
const LINE_H = 60

interface Props {
  project: Project
  edit: Edit
  player: LabPlayer
  playing: boolean
  px: number
  cursor: number
  setCursor: (slot: number) => void
  range: [number, number] | null
  setRange: (r: [number, number] | null) => void
  selected: Selected
  select: (s: Selected) => void
}

/** The song from left to right: blocks on top, vocals underneath, then any drawn lines. */
export function Timeline({ project, edit, player, playing, px, cursor, setCursor, range, setRange, selected, select }: Props) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const head = useRef<HTMLDivElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const sweep = useRef<number | null>(null)
  const step = stepOf(project)

  // While dragging, draw the result without saving it, so one drag is one undo step.
  const apply = (p: Project, d: Drag): Project => {
    const r = p.regions.find((x) => x.id === d.id)
    const s = r && startOf(p, r)
    if (!r || s === null || s === undefined) return p
    if (d.mode === 'move') return moveRegion(p, d.id, s / step + Math.round(d.dx / px))
    if (d.mode === 'start') return trimStart(p, d.id, (d.dx / px) * step)
    return trimEnd(p, d.id, r.length + (d.dx / px) * step)
  }
  const shown = drag && Math.abs(drag.dx) > 3 ? apply(project, drag) : project
  const sections = useMemo(() => timeline(shown, 'song'), [shown])
  const starts = blockStarts(shown)
  const total = songSlots(shown)
  const room = total + 32
  const width = room * px

  useFrame(playing, () => {
    const el = head.current
    const p = player.position()
    if (!el) return
    const on = !!p && !!player.playing
    el.style.opacity = on ? '1' : '0'
    if (!p) return
    const x = (p.slot + (p.exact - p.local)) * px
    el.style.transform = `translateX(${x}px)`
    // Keep the playhead in view.
    const s = scroll.current
    if (s && (x > s.scrollLeft + s.clientWidth - 160 || x < s.scrollLeft)) s.scrollLeft = Math.max(0, x - 60)
  })

  const slotAt = (e: React.PointerEvent) => (e.clientX - e.currentTarget.getBoundingClientRect().left) / px
  const beat = (s: number) => Math.max(0, Math.round(s / 4) * 4)
  const every = [1, 2, 4, 8, 16].find((n) => n * 16 * px > 44) ?? 16
  const color = '#d9ceff'

  return (
    <div className="tl" ref={scroll}>
      <div className="tl-inner" style={{ width: `calc(8.5rem + ${width}px)` }}>
        <div className="tl-row">
          <div className="tl-name small-text muted">Bar</div>
          <div
            className="tl-ruler"
            title="Click to move the start point. Drag to choose a part."
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              sweep.current = beat(slotAt(e))
              setCursor(sweep.current)
              setRange(null)
            }}
            onPointerMove={(e) => {
              if (sweep.current === null) return
              const s = beat(slotAt(e))
              const a = sweep.current
              if (s !== a) {
                setRange([Math.min(a, s), Math.max(a, s)])
                setCursor(Math.min(a, s))
              } else setRange(null)
            }}
            onPointerUp={() => (sweep.current = null)}
          >
            {Array.from({ length: Math.ceil(room / 16 / every) }, (_, i) => (
              <span key={i} style={{ left: i * every * 16 * px }}>
                {i * every + 1}
              </span>
            ))}
            {range && <div className="tl-range" style={{ left: range[0] * px, width: (range[1] - range[0]) * px }} />}
            <div className="tl-cursor" style={{ left: cursor * px }} />
          </div>
        </div>
        <div className="tl-row">
          <div className="tl-name">Beat</div>
          <div className="tl-lane" style={{ height: 40 }}>
            {shown.song.map((b) => {
              const mine = sections.filter((s) => s.block === b.id)
              if (!mine.length) return null
              return (
                <button
                  key={b.id}
                  type="button"
                  className={`tl-block ${selected?.id === b.id ? 'on' : ''}`}
                  style={{ left: mine[0].from * px, width: mine.reduce((n, s) => n + s.slots, 0) * px - 2 }}
                  onClick={() => select({ kind: 'block', id: b.id })}
                >
                  {mine[0].pattern.name} ×{b.times}
                </button>
              )
            })}
          </div>
        </div>
        {shown.tracks
          .filter((t) => t.kind === 'vocal')
          .map((t) => (
            <div key={t.id} className="tl-row">
              <div className="tl-name">
                <button type="button" className="small tl-title" title="Rename or remove this track" onClick={() => select({ kind: 'track', id: t.id })}>
                  🎤 {t.name}
                </button>
                <span>
                  <MuteSolo t={t} edit={edit} />
                </span>
              </div>
              <div className="tl-lane" style={{ height: 64 }} onPointerDown={() => select(null)}>
                {shown.regions
                  .filter((r) => r.track === t.id)
                  .map((r) => {
                    const s = startOf(shown, r, starts)
                    if (s === null) return null
                    return (
                      <div
                        key={r.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Vocals at bar ${Math.floor(s / step / 16) + 1}, ${r.takes.length} ${r.takes.length === 1 ? 'take' : 'takes'}`}
                        className={`tl-region ${selected?.id === r.id ? 'on' : ''} ${r.mute ? 'off' : ''}`}
                        style={{ left: (s / step) * px, width: Math.max(6, (r.length / step) * px) }}
                        onKeyDown={(e) => e.key === 'Enter' && select({ kind: 'region', id: r.id })}
                        onPointerDown={(e) => {
                          e.stopPropagation()
                          e.currentTarget.setPointerCapture(e.pointerId)
                          select({ kind: 'region', id: r.id })
                          const box = e.currentTarget.getBoundingClientRect()
                          const edge = Math.min(10, box.width / 4)
                          const mode = e.clientX < box.left + edge ? 'start' : e.clientX > box.right - edge ? 'end' : 'move'
                          setDrag({ id: r.id, mode, x: e.clientX, dx: 0 })
                        }}
                        onPointerMove={(e) => drag?.id === r.id && setDrag({ ...drag, dx: e.clientX - drag.x })}
                        onPointerUp={() => {
                          if (drag && Math.abs(drag.dx) > 3) edit((p) => apply(p, drag))
                          setDrag(null)
                        }}
                        onPointerCancel={() => setDrag(null)}
                      >
                        <Waves parts={wave(r)} seconds={r.length} height={56} color={color} boost={r.gain} />
                        {r.takes.length > 1 && <span className="tl-takes">{r.takes.length} takes</span>}
                      </div>
                    )
                  })}
              </div>
            </div>
          ))}
        {shown.auto.map((a) => {
          const t = shown.tracks.find((x) => x.id === a.track)
          if (!t) return null
          return (
            <div key={a.id} className="tl-row">
              <div className="tl-name">
                <span className="tl-title small-text" title={t.name}>
                  {t.name}
                </span>
                <span className="small-text muted">
                  {LINE_NAMES[a.param]}{' '}
                  <button type="button" className="small ms" aria-label={`Remove ${LINE_NAMES[a.param]} line`} onClick={() => edit((p) => ({ ...p, auto: p.auto.filter((x) => x.id !== a.id) }))}>
                    ×
                  </button>
                </span>
              </div>
              <Line project={shown} a={a} px={px} width={width} total={room} edit={edit} />
            </div>
          )
        })}
        <div ref={head} className="tl-head" style={{ opacity: 0 }} />
      </div>
    </div>
  )
}

const wave = (r: Region) => segments(r).map((g) => ({ audioId: g.take.audioId, from: g.from, to: g.to, offset: g.take.offset + g.from }))

/** One drawn line. Click to add a point, drag to move it, click a point to remove it. */
function Line({ project, a, px, width, total, edit }: { project: Project; a: Auto; px: number; width: number; total: number; edit: Edit }) {
  const [held, setHeld] = useState<{ i: number | null; slot: number; v: number; moved: boolean } | null>(null)
  const starts = blockStarts(project)
  const end = totalSlots(timeline(project, 'song'))
  const at = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { slot: Math.max(0, Math.min(Math.max(end, 1), Math.round((e.clientX - r.left) / px))), v: Math.max(0, Math.min(1, 1 - (e.clientY - r.top - 5) / (LINE_H - 10))) }
  }
  const live = held ? setPoint(project, a.id, held.i, held.slot, held.v).auto.find((x) => x.id === a.id)! : a
  const pts = points(project, live, starts)
  const y = (v: number) => 5 + (1 - v) * (LINE_H - 10)
  const path = pts.length ? [`M0 ${y(pts[0].v)}`, ...pts.map((q) => `L${q.slot * px} ${y(q.v)}`), `L${total * px} ${y(pts[pts.length - 1].v)}`].join('') : ''
  return (
    <div className="tl-lane" style={{ height: LINE_H }}>
      <svg
        width={width}
        height={LINE_H}
        role="img"
        aria-label={`${LINE_NAMES[a.param]} line, ${pts.length} points`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          const p = at(e)
          const near = a.points.findIndex((q) => {
            const b = starts.get(q.block)
            return b !== undefined && Math.abs((b + q.at - p.slot) * px) < 9 && Math.abs(y(q.v) - y(p.v)) < 11
          })
          setHeld({ i: near < 0 ? null : near, ...p, moved: near < 0 })
        }}
        onPointerMove={(e) => {
          if (!held) return
          const p = at(e)
          if (held.moved || Math.abs(p.slot - held.slot) * px > 3 || Math.abs(p.v - held.v) > 0.05) setHeld({ ...held, ...p, moved: true })
        }}
        onPointerUp={() => {
          if (held) edit((p) => (held.moved ? setPoint(p, a.id, held.i, held.slot, held.v) : dropPoint(p, a.id, held.i!)))
          setHeld(null)
        }}
        onPointerCancel={() => setHeld(null)}
      >
        <path d={path} />
        {pts.map((q, i) => (
          <circle key={i} cx={q.slot * px} cy={y(q.v)} r={5} />
        ))}
        {!pts.length && (
          <text x={10} y={LINE_H / 2 + 4}>
            Click to add a point. Until then, the slider decides.
          </text>
        )}
        {held && (
          <text x={held.slot * px + 10} y={Math.max(14, y(held.v))}>
            {lineValue(a.param, lineAt(pts, held.slot) ?? held.v)}
          </text>
        )}
      </svg>
    </div>
  )
}
