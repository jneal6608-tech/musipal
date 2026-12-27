import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { roomLabel, ROOMS, type RoomTag } from '../../app/rooms'
import { db, getBlob, type Take } from '../../db/db'
import { Term } from '../lessons/Term'
import { Why } from '../lessons/Why'
import { StoredAudio } from './BlobAudio'
import { RecordControl } from './RecordControl'
import { deleteTake, exportTake, formatBytes, saveTake } from './takes'
import { formatDuration } from './useRecorder'
import './recorder.css'

const ROOM_TAGS: RoomTag[] = ['general', ...ROOMS.map((r) => r.id)]

export function TakesPage() {
  const takes = useLiveQuery(() => db.takes.orderBy('createdAt').reverse().toArray(), [], [] as Take[])
  const [room, setRoom] = useState<RoomTag | 'all'>('all')
  const [drill, setDrill] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [selected, setSelected] = useState<number[]>([])

  const drills = useMemo(() => [...new Set(takes.map((t) => t.drill))].sort(), [takes])

  const filtered = takes.filter((t) => {
    if (room !== 'all' && t.room !== room) return false
    if (drill !== 'all' && t.drill !== drill) return false
    if (from && t.createdAt < new Date(from + 'T00:00').getTime()) return false
    if (to && t.createdAt > new Date(to + 'T23:59:59').getTime()) return false
    return true
  })

  const toggle = (id: number) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s.slice(-1), id]))

  const compareTakes = selected.map((id) => takes.find((t) => t.id === id)).filter((t): t is Take => !!t)

  return (
    <div>
      <div className="page-head">
        <h1>🎞️ Takes</h1>
        <p>
          Every <Term id="take">take</Term> you record is saved here with its date, room and drill. Play them, compare two
          side by side, export or delete them.
        </p>
      </div>

      <QuickRecord />

      <StorageCard takes={takes} />

      <div className="card">
        <div className="row">
          <label>
            Room
            <select value={room} onChange={(e) => setRoom(e.target.value as RoomTag | 'all')}>
              <option value="all">All rooms</option>
              {ROOM_TAGS.map((r) => (
                <option key={r} value={r}>
                  {roomLabel(r)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Drill
            <select value={drill} onChange={(e) => setDrill(e.target.value)}>
              <option value="all">All drills</option>
              {drills.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label>
            From
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label>
            To
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        <p className="muted small-text" style={{ margin: '0.6rem 0 0' }}>
          Tick two takes to compare them side by side.
        </p>
      </div>

      {compareTakes.length === 2 && <Compare a={compareTakes[0]} b={compareTakes[1]} onClose={() => setSelected([])} />}

      {filtered.length === 0 ? (
        <div className="empty">{takes.length === 0 ? 'No takes yet. Record your first one above!' : 'No takes match these filters.'}</div>
      ) : (
        <div className="take-list">
          {filtered.map((t) => (
            <TakeRow key={t.id} take={t} selected={selected.includes(t.id!)} onToggle={() => toggle(t.id!)} />
          ))}
        </div>
      )}
    </div>
  )
}

function QuickRecord() {
  const [room, setRoom] = useState<RoomTag>('general')
  const [drill, setDrill] = useState('free practice')
  const [savedMsg, setSavedMsg] = useState(false)

  return (
    <div className="card">
      <h3>Quick record</h3>
      <p className="muted small-text">
        Record anything here. Drills in the rooms have their own “Save take” button.
      </p>
      <RecordControl
        keepLabel="Save take"
        extra={
          <>
            <label>
              Room
              <select value={room} onChange={(e) => setRoom(e.target.value as RoomTag)}>
                {ROOM_TAGS.map((r) => (
                  <option key={r} value={r}>
                    {roomLabel(r)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Drill / label
              <input type="text" value={drill} onChange={(e) => setDrill(e.target.value)} />
            </label>
          </>
        }
        onKeep={async (rec) => {
          await saveTake(rec, { room, drill })
          setSavedMsg(true)
          setTimeout(() => setSavedMsg(false), 2500)
        }}
      />
      {savedMsg && <p className="good">✓ Take saved</p>}
    </div>
  )
}

function StorageCard({ takes }: { takes: Take[] }) {
  const [estimate, setEstimate] = useState<{ usage?: number; quota?: number }>({})
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const takeBytes = takes.reduce((n, t) => n + t.sizeBytes, 0)

  useEffect(() => {
    navigator.storage?.estimate?.().then(setEstimate)
    navigator.storage?.persisted?.().then(setPersisted)
  }, [takes.length])

  return (
    <div className="card">
      <div className="row">
        <span>
          <strong>{takes.length}</strong> takes · <strong>{formatBytes(takeBytes)}</strong>
        </span>
        {estimate.usage !== undefined && estimate.quota !== undefined && (
          <span className="muted small-text">
            MusicPal is using {formatBytes(estimate.usage)} in total, of about {formatBytes(estimate.quota)} Chrome allows.
          </span>
        )}
      </div>
      {persisted === false && takes.length > 0 && (
        <p className="warn small-text" style={{ margin: '0.5rem 0 0' }}>
          Chrome hasn't promised to keep MusicPal's data if the disk fills up. Installing MusicPal as an app usually fixes
          this. Exporting takes you care about is a good backup either way.
        </p>
      )}
    </div>
  )
}

function TakeRow({ take, selected, onToggle }: { take: Take; selected: boolean; onToggle: () => void }) {
  const [playing, setPlaying] = useState(false)
  const navigate = useNavigate()
  const date = new Date(take.createdAt)
  return (
    <div className={`take ${selected ? 'selected' : ''}`}>
      <input type="checkbox" checked={selected} onChange={onToggle} aria-label="Select to compare" />
      <div className="take-meta">
        <strong>{date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</strong>
        <span className="muted">{date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>
        <span className="pill">{roomLabel(take.room)}</span>
        <span>{take.drill}</span>
        <span className="muted small-text">{formatDuration(take.durationMs)}</span>
        {take.bpm && <span className="muted small-text">{take.bpm} BPM</span>}
      </div>
      <div className="take-actions">
        <button type="button" className="small" onClick={() => setPlaying((p) => !p)}>
          {playing ? 'Hide player' : '▶ Play'}
        </button>
        <button type="button" className="small" onClick={() => navigate(`/vault?fromTake=${take.id}`)} title="Save to the Keeper vault">
          ⭐ Keep
        </button>
        <button type="button" className="small" onClick={() => exportTake(take)}>
          ⬇ Export
        </button>
        <button
          type="button"
          className="small danger"
          onClick={() => {
            if (confirm('Delete this take for good? This cannot be undone.')) deleteTake(take)
          }}
        >
          Delete
        </button>
      </div>
      {playing && (
        <div className="take-audio">
          <StoredAudio audioId={take.audioId} />
        </div>
      )}
    </div>
  )
}

function Compare({ a, b, onClose }: { a: Take; b: Take; onClose: () => void }) {
  // Show the older take on the left ("then") and the newer on the right ("now").
  const [older, newer] = a.createdAt <= b.createdAt ? [a, b] : [b, a]

  const [playing, setPlaying] = useState(false)
  const halt = useRef<(() => void) | null>(null)
  const turn = useRef(0)
  useEffect(
    () => () => {
      turn.current++
      halt.current?.()
    },
    [],
  )
  async function playBoth() {
    const mine = ++turn.current
    const blobs = await Promise.all([getBlob(older.audioId), getBlob(newer.audioId)])
    if (mine !== turn.current || !blobs[0] || !blobs[1]) return
    const urls = blobs.map((b) => URL.createObjectURL(b!))
    const el = new Audio(urls[0])
    halt.current = () => {
      el.onended = null
      el.pause()
      urls.forEach((u) => URL.revokeObjectURL(u))
      halt.current = null
      setPlaying(false)
    }
    el.onended = () => {
      el.onended = () => halt.current?.()
      el.src = urls[1]
      void el.play().catch(() => halt.current?.())
    }
    setPlaying(true)
    void el.play().catch(() => halt.current?.())
  }

  return (
    <div className="card">
      <div className="row" style={{ marginBottom: '0.75rem' }}>
        <h3 style={{ margin: 0 }}>Side by side</h3>
        <button type="button" className="primary small" onClick={() => (playing ? halt.current?.() : void playBoth())}>
          {playing ? '■ Stop' : '▶ Play older, then newer'}
        </button>
        <button type="button" className="small" style={{ marginLeft: 'auto' }} onClick={onClose}>
          Close
        </button>
      </div>
      <div className="compare">
        {[older, newer].map((t, i) => (
          <div key={t.id}>
            <p>
              <strong>{i === 0 ? 'Older' : 'Newer'}</strong>
            </p>
            <StoredAudio audioId={t.audioId} />
            <table>
              <tbody>
                <tr>
                  <td>Date</td>
                  <td>{new Date(t.createdAt).toLocaleString()}</td>
                </tr>
                <tr>
                  <td>Room</td>
                  <td>{roomLabel(t.room)}</td>
                </tr>
                <tr>
                  <td>Drill</td>
                  <td>{t.drill}</td>
                </tr>
                <tr>
                  <td>Length</td>
                  <td>{formatDuration(t.durationMs)}</td>
                </tr>
                {t.bpm && (
                  <tr>
                    <td>BPM</td>
                    <td>{t.bpm}</td>
                  </tr>
                )}
                {Object.entries(t.results ?? {}).map(([k, v]) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{String(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      <Why>
        Hearing an older take right before a newer one is the fastest way to notice your own progress — your ear catches
        changes that are hard to see on a chart.
      </Why>
    </div>
  )
}
