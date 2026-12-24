import { useRef } from 'react'
import { useFrame } from '../../voice/parts'
import type { LabPlayer } from './engine'
import { editBlock, secondsOf, timeline, uid, type Project } from './project'
import type { Edit } from './store'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

/** The song as a list of blocks: which pattern, how many times, and who sits out. */
export function SongPanel({ project, edit, player, playing, onPlay }: { project: Project; edit: Edit; player: LabPlayer; playing: boolean; onPlay: (block?: string) => void }) {
  const list = useRef<HTMLOListElement>(null)
  useFrame(playing, () => {
    const now = player.position()?.block
    list.current?.querySelectorAll<HTMLElement>('li').forEach((li) => li.classList.toggle('now', !!now && li.dataset.id === now))
  })
  const move = (i: number, by: number) =>
    edit((p) => {
      const s = [...p.song]
      const [b] = s.splice(i, 1)
      s.splice(i + by, 0, b)
      return { ...p, song: s }
    })
  const t = timeline(project, 'song')
  return (
    <>
      <p className="small-text muted">
        Line your patterns up into a song. Untick a track to let it sit out for a while. Length: <strong>{clock(secondsOf(project, t))}</strong>, {t.reduce((a, s) => a + s.pattern.bars, 0)} bars.
      </p>
      <ol className="blocks" ref={list}>
        {project.song.map((b, i) => {
          const pat = project.patterns.find((x) => x.id === b.pattern)
          return (
            <li key={b.id} data-id={b.id} className={playing ? '' : 'still'}>
              <button type="button" className="small" aria-label={`Play from block ${i + 1}`} onClick={() => onPlay(b.id)}>
                ▶
              </button>
              <label>
                Pattern{' '}
                <select value={b.pattern} onChange={(e) => edit((p) => editBlock(p, b.id, { pattern: e.target.value }))}>
                  {project.patterns.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                ×{' '}
                <select value={b.times} aria-label="Times" onChange={(e) => edit((p) => editBlock(p, b.id, { times: Number(e.target.value) }))}>
                  {[1, 2, 3, 4, 6, 8, 12, 16].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <span className="muted small-text">{b.times * (pat?.bars ?? 0)} bars</span>
              <span className="row block-tracks">
                {project.tracks.map((tr) => (
                  <label key={tr.id} className="small-text">
                    <input type="checkbox" checked={!b.muted.includes(tr.id)} onChange={(e) => edit((p) => editBlock(p, b.id, { muted: e.target.checked ? b.muted.filter((m) => m !== tr.id) : [...b.muted, tr.id] }))} /> {tr.name}
                  </label>
                ))}
              </span>
              <span className="row">
                <button type="button" className="small" disabled={i === 0} aria-label="Move up" onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button type="button" className="small" disabled={i === project.song.length - 1} aria-label="Move down" onClick={() => move(i, 1)}>
                  ↓
                </button>
                <button type="button" className="small" aria-label="Remove block" onClick={() => edit((p) => ({ ...p, song: p.song.filter((x) => x.id !== b.id) }))}>
                  ×
                </button>
              </span>
            </li>
          )
        })}
      </ol>
      <div className="row">
        <button
          type="button"
          onClick={() => edit((p) => ({ ...p, song: [...p.song, { id: uid(), pattern: p.song[p.song.length - 1]?.pattern ?? p.patterns[0].id, times: 4, muted: [] }] }))}
        >
          + Add a block
        </button>
      </div>
    </>
  )
}
