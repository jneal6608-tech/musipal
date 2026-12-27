import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { db, getBlob, type FlowPattern, type VaultItem, type VaultKind } from '../../db/db'
import { Term } from '../lessons/Term'
import { BlobAudio, StoredAudio } from '../recorder/BlobAudio'
import { RecordControl } from '../recorder/RecordControl'
import { downloadBlob, extFor } from '../recorder/takes'
import { useSettings } from '../settings/settings'
import { FeelingTags } from './FeelingTags'
import { FlowGrid } from './FlowGrid'
import { addVaultItem, deleteVaultItem, emptyFlow, KIND_INFO, matchesSearch, setFeelings } from './vault'
import { useSave } from '../../ui/useSave'
import './vault.css'

const KINDS: VaultKind[] = ['line', 'melody', 'flow', 'loop']

export function VaultPage() {
  const items = useLiveQuery(() => db.vault.orderBy('createdAt').reverse().toArray(), [], [] as VaultItem[])
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<VaultKind | 'all'>('all')
  const [feeling, setFeeling] = useState<string | null>(null)

  const allFeelings = useMemo(() => [...new Set(items.flatMap((i) => i.feelings))].sort(), [items])
  const shown = items.filter(
    (i) => (kind === 'all' || i.kind === kind) && (!feeling || i.feelings.includes(feeling)) && matchesSearch(i, q),
  )

  return (
    <div>
      <div className="page-head">
        <h1>⭐ Keeper vault</h1>
        <p>
          Your private shelf for lines, melodies, flows and loops you make while practising. Everything here is 100% yours —
          MusicPal stores it exactly as you saved it and never changes it.
        </p>
      </div>

      <AddForm suggestions={allFeelings} />

      <div className="card">
        <div className="row">
          <input type="search" placeholder="Search words, titles, feelings…" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: '14rem' }} />
          <select value={kind} onChange={(e) => setKind(e.target.value as VaultKind | 'all')}>
            <option value="all">All kinds</option>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_INFO[k].emoji} {KIND_INFO[k].label}s
              </option>
            ))}
          </select>
        </div>
        {allFeelings.length > 0 && (
          <div className="row" style={{ marginTop: '0.75rem' }}>
            <span className="muted small-text">Feelings:</span>
            {allFeelings.map((f) => (
              <button key={f} type="button" className={`small ${feeling === f ? 'primary' : ''}`} onClick={() => setFeeling(feeling === f ? null : f)}>
                {f}
              </button>
            ))}
          </div>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="empty">{items.length === 0 ? 'Nothing kept yet. Save your first line, melody, flow or loop above.' : 'Nothing matches.'}</div>
      ) : (
        <div className="stack">
          {shown.map((i) => (
            <VaultCard key={i.id} item={i} suggestions={allFeelings} />
          ))}
        </div>
      )}
    </div>
  )
}

function AddForm({ suggestions }: { suggestions: string[] }) {
  const settings = useSettings()
  const [params, setParams] = useSearchParams()
  const [kind, setKind] = useState<VaultKind>('line')
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [audio, setAudio] = useState<Blob | null>(null)
  const [fileName, setFileName] = useState<string | undefined>()
  const [flow, setFlow] = useState<FlowPattern>({ bpm: settings.defaultBpm, bars: emptyFlow(1) })
  const [feelings, setFeelingsDraft] = useState<string[]>([])
  const [source, setSource] = useState<string | undefined>()
  const [saved, setSaved] = useState(false)

  // Arriving from the Takes page with "⭐ Keep": preload that take's audio.
  const fromTake = params.get('fromTake')
  useEffect(() => {
    if (!fromTake) return
    db.takes.get(Number(fromTake)).then(async (t) => {
      if (!t) return
      const b = await getBlob(t.audioId)
      if (!b) return
      setKind('melody')
      setAudio(b)
      setTitle(t.drill)
      setSource(`take from ${new Date(t.createdAt).toLocaleDateString()}`)
    })
    setParams({}, { replace: true })
  }, [fromTake, setParams])

  function reset() {
    setTitle('')
    setText('')
    setAudio(null)
    setFileName(undefined)
    setFlow({ bpm: settings.defaultBpm, bars: emptyFlow(1) })
    setFeelingsDraft([])
    setSource(undefined)
  }

  const hasFlowNotes = flow.bars.some((b) => b.some(Boolean))
  const canSave =
    (kind === 'line' && text.trim().length > 0) ||
    (kind === 'melody' && !!audio) ||
    (kind === 'loop' && !!audio) ||
    (kind === 'flow' && (hasFlowNotes || !!audio))

  const { save: attempt, saving, problem } = useSave()
  const save = () => attempt(async () => {
    await addVaultItem({
      kind,
      title: title || defaultTitle(kind),
      text: kind === 'line' ? text : undefined,
      audio: kind === 'line' ? undefined : (audio ?? undefined),
      fileName: kind === 'loop' ? fileName : undefined,
      flow: kind === 'flow' ? flow : undefined,
      feelings,
      source,
    })
    reset()
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  })

  return (
    <div className="card">
      <h3>Keep something</h3>
      <div className="kind-tabs">
        {KINDS.map((k) => (
          <button key={k} type="button" className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
            {KIND_INFO[k].emoji} {KIND_INFO[k].label}
          </button>
        ))}
      </div>
      <p className="muted small-text">{KIND_INFO[kind].hint}</p>

      <div className="stack">
        <label>
          Title
          <input type="text" value={title} placeholder="(optional)" onChange={(e) => setTitle(e.target.value)} style={{ flex: 1 }} />
        </label>

        {kind === 'line' && <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your line exactly how you want it kept…" />}

        {kind === 'flow' && (
          <>
            <p className="small-text muted" style={{ margin: 0 }}>
              Tap slots where syllables land. Each <Term id="bar">bar</Term> has <Term id="sixteenth">16 slots</Term>;
              the brighter-edged slots are the 4 beats.
            </p>
            <FlowGrid flow={flow} onChange={setFlow} />
          </>
        )}

        {(kind === 'melody' || kind === 'flow') &&
          (audio ? (
            <div className="row">
              <BlobAudio blob={audio} />
              <button type="button" className="small" onClick={() => setAudio(null)}>
                Remove audio
              </button>
            </div>
          ) : (
            <RecordControl keepLabel="Use this recording" onKeep={(r) => setAudio(r.blob)} />
          ))}

        {kind === 'loop' && (
          <div className="stack">
            <input
              type="file"
              accept="audio/*"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (!f) return
                setAudio(f)
                setFileName(f.name)
                if (!title) setTitle(f.name.replace(/\.[^.]+$/, ''))
              }}
            />
            {audio && <BlobAudio blob={audio} />}
          </div>
        )}

        <div>
          <span className="small-text muted">Feelings (optional)</span>
          <FeelingTags value={feelings} onChange={setFeelingsDraft} suggestions={suggestions} />
        </div>

        <div className="row">
          <button type="button" className="primary" disabled={!canSave || saving} onClick={save}>
            Save to vault
          </button>
          {saved && <span className="good">✓ Kept</span>}
        </div>
        {problem}
      </div>
    </div>
  )
}

function defaultTitle(kind: VaultKind): string {
  return `${KIND_INFO[kind].label} — ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
}

function VaultCard({ item, suggestions }: { item: VaultItem; suggestions: string[] }) {
  async function exportAudio() {
    if (!item.audioId) return
    const b = await getBlob(item.audioId)
    if (!b) return
    downloadBlob(b, item.fileName ?? `${item.title.replace(/[^a-z0-9]+/gi, '-')}.${extFor(b.type)}`)
  }

  return (
    <div className="card vault-item">
      <header>
        <span className="pill">
          {KIND_INFO[item.kind].emoji} {KIND_INFO[item.kind].label}
        </span>
        <strong>{item.title}</strong>
        <span className="muted small-text">{new Date(item.createdAt).toLocaleDateString()}</span>
        {item.source && <span className="muted small-text">· {item.source}</span>}
      </header>
      {item.text && <div className="vault-text">{item.text}</div>}
      {item.flow && (
        <div style={{ marginBottom: '0.6rem' }}>
          <FlowGrid flow={item.flow} />
        </div>
      )}
      {item.audioId && (
        <div style={{ marginBottom: '0.6rem' }}>
          <StoredAudio audioId={item.audioId} />
        </div>
      )}
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <FeelingTags value={item.feelings} onChange={(f) => setFeelings(item.id!, f)} suggestions={suggestions} />
        <div className="row">
          {item.text && (
            <button type="button" className="small" onClick={() => navigator.clipboard?.writeText(item.text!)}>
              Copy text
            </button>
          )}
          {item.audioId && (
            <button type="button" className="small" onClick={exportAudio}>
              ⬇ Export
            </button>
          )}
          <button
            type="button"
            className="small danger"
            onClick={() => {
              if (confirm(`Delete "${item.title}" from your vault for good?`)) deleteVaultItem(item)
            }}
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}
