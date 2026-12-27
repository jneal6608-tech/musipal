import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db, isFull } from '../../../db/db'
import { Term } from '../../../shell/lessons/Term'
import { formatBytes } from '../../../shell/recorder/takes'
import type { LabPlayer, PlayOptions } from './engine'
import { neutral } from './fx'
import { Learn } from './Learn'
import { AUTO_PARAMS, editTrack, newTrack, uid, type AutoParam, type Project } from './project'
import { discardRecording, finishRecording, VocalRecorder, type RecordPlan } from './record'
import { Recording, ReadyCheck } from './RecordBar'
import { BlockPanel, RegionPanel, Unplaced, VocalTrackPanel } from './Region'
import { songSlots, stepOf } from './regions'
import { unusedAudio, type Commit, type Edit } from './store'
import { LINE_NAMES, Timeline, type Selected } from './Timeline'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const reason = (e: unknown) => (isFull(e) ? 'This Chromebook is out of space, so free some up first' : `Something went wrong: ${e instanceof Error ? e.message : String(e)}`)
/** The check before recording is asked once per sitting. */
const READY = 'musicpal.readyToRecord'
const ZOOMS = [1, 1.6, 2.6, 4.2, 7, 12]

interface Props {
  project: Project
  edit: Edit
  commit: Commit
  player: LabPlayer
  playing: boolean
  onPlay: (o: PlayOptions) => void
  onStop: () => void
  cursor: number
  setCursor: (n: number) => void
  recorder: VocalRecorder | null
  setRecorder: (r: VocalRecorder | null) => void
  /** Lets the Space bar stop a recording. */
  stopRef: React.RefObject<(() => void) | null>
}

export function Arrange({ project, edit, commit, player, playing, onPlay, onStop, cursor, setCursor, recorder, setRecorder, stopRef }: Props) {
  const [zoom, setZoom] = useState(3)
  const [range, setRange] = useState<[number, number] | null>(null)
  const [selected, select] = useState<Selected>(null)
  const [voice, setVoice] = useState('')
  const [checked, setChecked] = useState(() => sessionStorage.getItem(READY) !== null)
  const [wants, setWants] = useState<'once' | 'loop' | null>(null)
  const [saving, setSaving] = useState(false)
  const [looping, setLooping] = useState(false)
  const [bad, setBad] = useState('')
  const [rescuing, setRescuing] = useState(false)
  const vocals = project.tracks.filter((t) => t.kind === 'vocal')
  const target = vocals.find((t) => t.id === voice) ?? vocals[0]
  const px = ZOOMS[zoom]
  const slots = songSlots(project)
  const region = selected?.kind === 'region' ? project.regions.find((r) => r.id === selected.id) : undefined

  const lost = useLiveQuery(() => db.recordings.where({ project: project.id! }).toArray(), [project.id], [])
  const cut = recorder || saving ? [] : lost
  const unused = useLiveQuery(() => unusedAudio(project), [project.audio, project.regions, project.tracks])

  const finish = async (r: VocalRecorder) => {
    setSaving(true)
    try {
      await r.stop()
      onStop()
      const id = await finishRecording(r.id, commit)
      if (id) select({ kind: 'region', id })
      else setBad('Nothing was recorded. The recording starts after the count-in.')
    } catch (e) {
      setBad(`Recording stopped. ${reason(e)}. What was saved before that is safe, and you can bring it back below.`)
    }
    setRecorder(null)
    setSaving(false)
  }
  const starting = useRef(false)
  async function record(loop: boolean) {
    if (recorder) return
    setBad('')
    if (!checked) return setWants(loop ? 'loop' : 'once')
    // A second click while the first is still getting ready.
    if (starting.current) return
    onStop()
    let track = target?.id
    if (!track) {
      const t = newTrack('vocal', 'Vocals')
      track = t.id
      starting.current = true
      try {
        await commit((p) => ({ ...p, tracks: [...p.tracks, t] }))
      } catch (e) {
        return setBad(`Recording couldn't start: ${e instanceof Error ? e.message : String(e)}`)
      } finally {
        starting.current = false
      }
    }
    const r = new VocalRecorder(player)
    r.onDone = () => stopRef.current?.()
    const plan: RecordPlan = { project, track, from: range?.[0] ?? cursor, to: range?.[1] ?? null, loop, leadIn: !!range && !loop }
    setLooping(loop)
    setRecorder(r)
    try {
      await r.start(plan)
    } catch (e) {
      // Already stopped by hand, so there is nothing left to say.
      if (stopping.current === r) return
      await r.stop().catch(() => {})
      if (r.id) await discardRecording(r.id)
      setRecorder(null)
      setBad(`Recording couldn't start: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  const stopping = useRef<VocalRecorder | null>(null)
  useEffect(() => {
    stopRef.current = recorder
      ? () => {
          if (stopping.current === recorder) return
          stopping.current = recorder
          void finish(recorder)
        }
      : null
  })
  // Leaving the page mid-recording: save what there is. It is offered back next time.
  const live = useRef<VocalRecorder | null>(null)
  useEffect(() => {
    live.current = recorder
  }, [recorder])
  useEffect(
    () => () => {
      if (live.current && stopping.current !== live.current) void live.current.stop()
    },
    [],
  )

  function addLine(track: string, param: AutoParam) {
    edit((p) => {
      if (p.auto.some((a) => a.track === track && a.param === param)) return p
      const t = p.tracks.find((x) => x.id === track)!
      // A filter or delay line needs that effect on the track to move.
      const q = (param === 'filter' || param === 'delay') && !t.fx?.some((f) => f.type === param && f.on) ? editTrack(p, track, { fx: [...(t.fx ?? []), { id: uid(), type: param, on: true, v: neutral(param) }] }) : p
      return { ...q, auto: [...q.auto, { id: uid(), track, param, points: [] }] }
    })
  }

  return (
    <>
      <div className="card">
        {recorder ? (
          <Recording rec={recorder} saving={saving} loop={looping} onStop={() => stopRef.current?.()} />
        ) : (
          <div className="row">
            <button type="button" disabled={!slots} onClick={() => (playing ? onStop() : onPlay({ at: cursor, loop: range }))}>
              {playing ? '■ Stop' : range ? `▶ Loop bars ${Math.floor(range[0] / 16) + 1} to ${Math.ceil(range[1] / 16)}` : `▶ From bar ${Math.floor(cursor / 16) + 1}`}
            </button>
            <button type="button" className="rec-on" disabled={!project.song.length} onClick={() => record(false)}>
              ● {range ? 'Punch in: record just this part' : `Record from bar ${Math.floor(cursor / 16) + 1}`}
            </button>
            {range && (
              <button type="button" className="rec-on" onClick={() => record(true)}>
                🔁 Loop record: keep every take
              </button>
            )}
            {vocals.length > 1 && (
              <label className="small-text">
                onto{' '}
                <select value={target?.id} aria-label="Record onto" onChange={(e) => setVoice(e.target.value)}>
                  {vocals.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {range ? (
              <button type="button" className="small" onClick={() => setRange(null)}>
                Clear the chosen part
              </button>
            ) : (
              <span className="small-text muted">Click the bar numbers to choose where. Drag across them to choose a part.</span>
            )}
          </div>
        )}
        {wants && !checked && (
          <ReadyCheck
            onReady={() => {
              sessionStorage.setItem(READY, '1')
              setChecked(true)
              setWants(null)
            }}
            onCancel={() => setWants(null)}
          />
        )}
        {bad && <p className="bad">{bad}</p>}
        {cut.map((r) => (
          <div key={r.id} className="banner warn">
            <p>
              <strong>A recording was cut off</strong> on {new Date(r.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}, but it was saved up to about the last two seconds.
            </p>
            <div className="row">
              <button
                type="button"
                className="primary"
                disabled={rescuing}
                onClick={async () => {
                  setBad('')
                  setRescuing(true)
                  try {
                    const id = await finishRecording(r.id!, commit)
                    if (id) select({ kind: 'region', id })
                    else setBad('There was nothing in that recording after the count-in.')
                  } catch (e) {
                    setBad(`It couldn't be added. ${reason(e)}. It is still saved, so you can try again.`)
                  }
                  setRescuing(false)
                }}
              >
                {rescuing ? 'Adding…' : 'Put it in the song'}
              </button>
              <button type="button" className="danger" disabled={rescuing} onClick={() => confirm('Delete this recording? This cannot be undone.') && discardRecording(r.id!)}>
                Delete it
              </button>
            </div>
          </div>
        ))}
        <div inert={!!recorder} className={recorder ? 'locked' : ''}>
          <div className="row tl-tools">
            <span className="small-text muted">
              Length: <strong>{clock(slots * stepOf(project))}</strong>, {Math.ceil(slots / 16)} bars
            </span>
            <label className="small-text">
              Zoom <input type="range" aria-label="Zoom" min={0} max={ZOOMS.length - 1} step={1} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
            </label>
            <button
              type="button"
              className="small"
              onClick={() => {
                const id = uid()
                edit((p) => ({ ...p, song: [...p.song, { id, pattern: p.song[p.song.length - 1]?.pattern ?? p.patterns[0].id, times: 4, muted: [] }] }))
                select({ kind: 'block', id })
              }}
            >
              + Add a block
            </button>
            <button type="button" className="small" onClick={() => edit((p) => ({ ...p, tracks: [...p.tracks, newTrack('vocal', vocals.length ? `Vocals ${vocals.length + 1}` : 'Vocals')] }))}>
              + Vocal track
            </button>
            {target && (
              <button
                type="button"
                className="small"
                title="Another vocal track with the same volume, pan, EQ and effects"
                onClick={() =>
                  edit((p) => {
                    const i = p.tracks.findIndex((t) => t.id === target.id)
                    const { id: _i, frozen: _f, ...same } = target
                    const t = newTrack('vocal', `${target.name} double`, { ...same, name: `${target.name} double`, fx: target.fx?.map((f) => ({ ...f, id: uid() })), solo: false, mute: false })
                    return { ...p, tracks: [...p.tracks.slice(0, i + 1), t, ...p.tracks.slice(i + 1)] }
                  })
                }
              >
                + Double of {target.name}
              </button>
            )}
            <select
              className="small"
              value=""
              aria-label="Add a line"
              onChange={(e) => {
                const [t, x] = e.target.value.split('|')
                if (t) addLine(t, x as AutoParam)
              }}
            >
              <option value="">+ Draw a change over time…</option>
              {project.tracks.map((t) => (
                <optgroup key={t.id} label={t.name}>
                  {AUTO_PARAMS.map((x) => (
                    <option key={x} value={`${t.id}|${x}`} disabled={project.auto.some((a) => a.track === t.id && a.param === x)}>
                      {t.name}: {LINE_NAMES[x]}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <Timeline {...{ project, edit, player, playing: playing || !!recorder, px, cursor, setCursor, range, setRange, selected, select }} />
          {selected?.kind === 'block' && <BlockPanel project={project} id={selected.id} edit={edit} player={player} />}
          {selected?.kind === 'track' && <VocalTrackPanel project={project} id={selected.id} edit={edit} />}
          {region && <RegionPanel project={project} region={region} cursor={cursor} edit={edit} />}
          <Unplaced project={project} cursor={cursor} edit={edit} />
        </div>
        {!recorder && unused && unused.ids.length > 0 && (
          <p className="small-text muted">
            {unused.ids.length} {unused.ids.length === 1 ? 'recording is' : 'recordings are'} no longer used in this song ({formatBytes(unused.bytes)}). They're kept in case you undo.{' '}
            <button
              type="button"
              className="small"
              onClick={async () => {
                if (!confirm('Delete recordings this song no longer uses? You can’t undo this, or anything you did before it.')) return
                const { ids } = await unusedAudio(project)
                await commit((p) => ({ ...p, audio: p.audio.filter((a) => !ids.includes(a)), temp: p.temp.filter((a) => !ids.includes(a)) }), false)
                await db.blobs.bulkDelete(ids)
              }}
            >
              Delete them
            </button>
          </p>
        )}
      </div>
      <Learn title="Recording vocals, step by step">
        <p>
          <strong>Blocks</strong> are your patterns lined up into a song. <strong>Vocals</strong> sit underneath, and each one belongs to the block it starts in. Think of a passenger on a train: move the
          carriage and the passenger comes along.
        </p>
        <p>
          <strong>Record</strong> gives you four clicks, then the song starts. <strong>Loop record</strong> repeats the part you chose and keeps every round as a <Term id="take">take</Term>, like throwing ten
          darts and keeping the board. <strong>
            <Term id="punch-in">Punch in</Term>
          </strong>{' '}
          replaces one part and plays the bar before it so you can join in.
        </p>
        <p>
          A <Term id="double">double</Term> is a second track for saying some words again on top. Drag a recording to move it, or drag its ends to trim it. The original is never changed.
        </p>
      </Learn>
      <Learn title="Changes over time">
        <p>
          A <Term id="automation">line</Term> moves one control for you while the song plays, like a dimmer slowly bringing up the lights before a film. Click to add points, drag them, or click one to remove it.
          While a line has points, it replaces that track's slider for the whole song.
        </p>
      </Learn>
    </>
  )
}
