import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { db, requestPersistentStorage, type Draft } from '../../db/db'
import { Term } from '../../shell/lessons/Term'
import { Why } from '../../shell/lessons/Why'
import { recordResult } from '../../shell/progress/progress'
import { setLens, useLens } from '../../shell/settings/settings'
import { addVaultItem } from '../../shell/vault/vault'
import { DrillPage } from '../../ui/DrillPage'
import { crutchWords, feelLens, findWords, SENSES, sensesUsed, stem, words, type Sense } from './text'
import './notebook.css'

export const WEEK = 7 * 86400_000

export function Drafts() {
  const [params, setParams] = useSearchParams()
  const id = Number(params.get('d')) || null
  const drafts = useLiveQuery(() => db.drafts.orderBy('updatedAt').reverse().toArray(), [])
  if (!drafts) return null
  const open = drafts.find((d) => d.id === id)

  async function create() {
    const now = Date.now()
    const nid = (await db.drafts.add({ title: '', text: '', createdAt: now, updatedAt: now, versions: [], bannedWords: [] })) as number
    requestPersistentStorage().catch(() => {})
    setParams({ d: String(nid) })
  }

  return (
    <DrillPage room="notebook" title="✍️ Drafts" intro="Write here. Everything saves on this Chromebook as you type, and nobody but you ever changes a word.">
      {open ? (
        <Editor key={open.id} draft={open} all={drafts} onClose={() => setParams({})} />
      ) : (
        <>
          <button type="button" className="primary" onClick={create}>
            + New draft
          </button>
          <div className="draft-list">
            {drafts.length === 0 && <div className="empty">No drafts yet. A draft can be one line.</div>}
            {drafts.map((d) => (
              <button key={d.id} type="button" className="card draft-item" onClick={() => setParams({ d: String(d.id) })}>
                <strong>{titleOf(d)}</strong>
                <span className="muted small-text">
                  {new Date(d.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} · {words(d.text).length} words
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </DrillPage>
  )
}

export const titleOf = (d: Draft): string => d.title.trim() || d.text.trim().split('\n')[0].slice(0, 60) || 'Untitled'

function Editor({ draft, all, onClose }: { draft: Draft; all: Draft[]; onClose: () => void }) {
  const [title, setTitle] = useState(draft.title)
  const [text, setText] = useState(draft.text)
  const [showVersions, setShowVersions] = useState(false)
  const [vaulted, setVaulted] = useState('')
  const [now] = useState(() => Date.now())
  const area = useRef<HTMLTextAreaElement>(null)
  const pending = useRef<Partial<Draft> | null>(null)
  const timer = useRef(0)
  const opened = useRef(draft.text)

  /** Write anything unsaved straight away. */
  const flush = useRef(async () => {
    window.clearTimeout(timer.current)
    const p = pending.current
    pending.current = null
    if (p) await db.drafts.update(draft.id!, { ...p, updatedAt: Date.now() })
  })
  const change = (p: Partial<Draft>) => {
    pending.current = { ...pending.current, ...p }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => flush.current(), 500)
  }
  useEffect(() => {
    const save = flush.current
    const before = opened.current
    const hide = () => void save()
    window.addEventListener('pagehide', hide)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('pagehide', hide)
      document.removeEventListener('visibilitychange', hide)
      // Leaving after changes keeps the version you started from, so nothing is ever lost.
      void save().then(async () => {
        const d = await db.drafts.get(draft.id!)
        if (d && before.trim() && d.text !== before && !d.versions.some((v) => v.text === before)) await db.drafts.update(draft.id!, { versions: [...d.versions, { at: Date.now(), text: before }].slice(-50) })
      })
    }
  }, [draft.id])

  async function keepVersion() {
    await flush.current()
    if (draft.versions.at(-1)?.text !== text) await db.drafts.update(draft.id!, { versions: [...draft.versions, { at: Date.now(), text }].slice(-50) })
    opened.current = text
    setShowVersions(true)
  }

  const banned = findWords(text, draft.bannedWords)
  return (
    <>
      <div className="card">
        <div className="row">
          <button type="button" className="small" onClick={onClose}>
            ← All drafts
          </button>
          <input
            type="text"
            className="draft-title"
            value={title}
            placeholder="Title (optional)"
            aria-label="Title"
            onChange={(e) => {
              setTitle(e.target.value)
              change({ title: e.target.value })
            }}
          />
        </div>
        <textarea
          ref={area}
          className="draft-text"
          value={text}
          placeholder="Start anywhere."
          aria-label="Draft"
          onChange={(e) => {
            setText(e.target.value)
            change({ text: e.target.value })
          }}
        />
        {banned.length > 0 && <p className="warn small-text">You asked to avoid: {banned.map((b) => (b.count > 1 ? `${b.word} (${b.count} times)` : b.word)).join(', ')}.</p>}
        <div className="row">
          <button type="button" className="small" onClick={keepVersion} disabled={!text.trim()}>
            Keep this version
          </button>
          <button type="button" className="small" onClick={() => setShowVersions(!showVersions)} disabled={!draft.versions.length}>
            Versions ({draft.versions.length})
          </button>
          <button
            type="button"
            className="small"
            disabled={!text.trim()}
            onClick={async () => {
              // Save the selected part, or everything if nothing is selected.
              const a = area.current
              const part = (a && a.selectionEnd > a.selectionStart ? text.slice(a.selectionStart, a.selectionEnd) : text).trim()
              if (!part) return
              await addVaultItem({ kind: 'line', title: part.split('\n')[0].slice(0, 60), text: part, feelings: [], source: `Draft: ${titleOf({ ...draft, title, text })}` })
              setVaulted(part.split('\n')[0].slice(0, 40))
            }}
          >
            Save selection to vault
          </button>
          <button
            type="button"
            className="small danger"
            onClick={async () => {
              if (!confirm('Delete this draft and all its versions? This cannot be undone.')) return
              pending.current = null
              onClose()
              await db.drafts.delete(draft.id!)
            }}
          >
            Delete
          </button>
          <span className="muted small-text">{words(text).length} words</span>
        </div>
        {vaulted && <p className="good small-text">✓ In your vault: “{vaulted}”</p>}
        {showVersions && (
          <div className="versions">
            {[...draft.versions].reverse().map((v) => (
              <details key={v.at}>
                <summary>{new Date(v.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</summary>
                <pre>{v.text}</pre>
                <button
                  type="button"
                  className="small"
                  onClick={async () => {
                    await keepVersion()
                    setText(v.text)
                    change({ text: v.text })
                  }}
                >
                  Bring this version back
                </button>
              </details>
            ))}
          </div>
        )}
      </div>
      <BannedWords draft={draft} />
      <Lenses text={text} all={all} draftId={draft.id!} />
      <OwnRating draft={draft} now={now} />
    </>
  )
}

function BannedWords({ draft }: { draft: Draft }) {
  const [w, setW] = useState('')
  const add = () => {
    const more = w.split(/[\s,]+/).map((x) => x.trim().toLowerCase()).filter(Boolean)
    if (more.length) db.drafts.update(draft.id!, { bannedWords: [...new Set([...draft.bannedWords, ...more])] })
    setW('')
  }
  return (
    <details className="card" open={draft.bannedWords.length > 0}>
      <summary>
        <strong>Banned words</strong> <span className="muted small-text">(optional challenge)</span>
      </summary>
      <p className="small-text">Pick words you're not allowed to use in this draft, such as the ones you always reach for. MusicPal only points out when one slips in.</p>
      <div className="row">
        {draft.bannedWords.map((b) => (
          <span key={b} className="chip">
            {b}
            <button type="button" aria-label={`Allow ${b}`} onClick={() => db.drafts.update(draft.id!, { bannedWords: draft.bannedWords.filter((x) => x !== b) })}>
              ×
            </button>
          </span>
        ))}
        <input type="text" value={w} placeholder="add a word" aria-label="Word to ban" onChange={(e) => setW(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button type="button" className="small" onClick={add} disabled={!w.trim()}>
          Add
        </button>
      </div>
    </details>
  )
}

function Lenses({ text, all, draftId }: { text: string; all: Draft[]; draftId: number }) {
  const crutch = useLens('notebook.crutchWords')
  const feel = useLens('notebook.makeThemFeelIt')
  const senses = useLens('notebook.senses')
  const mine = useMemo(() => {
    if (!crutch) return []
    const inHere = new Set(words(text).map(stem))
    return crutchWords(all.map((d) => (d.id === draftId ? { ...d, text } : d)))
      .filter((c) => c.drafts > 1 && inHere.has(stem(c.word)))
      .slice(0, 12)
  }, [crutch, text, all, draftId])
  const lines = useMemo(() => (feel ? feelLens(text) : []), [feel, text])
  const used = useMemo(() => (senses ? sensesUsed(text) : null), [senses, text])
  return (
    <div className="card">
      <div className="row">
        <Term id="lens">Lenses</Term>
        {(
          [
            ['notebook.crutchWords', 'Crutch words', crutch],
            ['notebook.makeThemFeelIt', '“Make them feel it”', feel],
            ['notebook.senses', 'Senses', senses],
          ] as const
        ).map(([id, name, on]) => (
          <label key={id}>
            <input type="checkbox" checked={on} onChange={(e) => setLens(id, e.target.checked)} /> {name}
          </label>
        ))}
      </div>
      {crutch && (
        <div className="lens-block">
          <strong>
            <Term id="crutch-word">Crutch words</Term> in this draft
          </strong>
          {mine.length ? (
            <div className="row">
              {mine.map((c) => (
                <span key={c.word} className="chip" title={`${c.total} uses in total`}>
                  {c.word} · in {c.drafts} drafts
                </span>
              ))}
            </div>
          ) : (
            <p className="small-text muted">Nothing here that you've leaned on in other drafts.</p>
          )}
        </div>
      )}
      {feel && text.trim() && (
        <div className="lens-block">
          <strong>Said or shown?</strong>
          <div className="feel-lines">
            {lines.map((l, i) => (
              <div key={i} className={`feel ${l.kind}`}>
                {l.words.map((w, j) => (
                  <span key={j} className={w.mark ? `m-${w.mark}` : undefined}>
                    {w.text}
                  </span>
                ))}
                {'\u200b'}
              </div>
            ))}
          </div>
          <p className="small-text muted">
            <span className="m-feeling">orange</span> = names a feeling · <span className="m-abstract">dotted</span> = <Term id="abstract">abstract word</Term> ·{' '}
            <span className="m-image">green</span> = something you could see, hear, touch or film. This uses simple word lists, so it misses plenty. It's information,
            not advice.
          </p>
        </div>
      )}
      {used && (
        <div className="lens-block">
          <strong>Senses used</strong>
          <ul className="small-text">
            {(Object.keys(SENSES) as Sense[]).map((s) => (
              <li key={s}>
                {SENSES[s].emoji} {s}: {used[s].length ? used[s].join(', ') : <span className="muted">none spotted</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <Why>These show patterns you can't easily see from inside your own writing. Keeping a pattern is just as valid as breaking it.</Why>
    </div>
  )
}

const Stars = ({ onPick }: { onPick: (n: number) => void }) => (
  <div className="row">
    {[1, 2, 3, 4, 5].map((n) => (
      <button key={n} type="button" className="small" onClick={() => onPick(n)}>
        {n}
      </button>
    ))}
    <span className="muted small-text">1 = not for me, 5 = proud of it</span>
  </div>
)

/** The user's own rating, then a fresh one a week later without seeing the first. */
export function OwnRating({ draft, now }: { draft: Draft; now: number }) {
  if (!draft.text.trim()) return null
  const due = !!draft.ratedAt && !draft.reratedAt && now - draft.ratedAt >= WEEK
  return (
    <div className="card">
      <h3>Your own rating</h3>
      {!draft.ratedAt ? (
        <>
          <p className="small-text">Only you rate your writing. In a week, MusicPal asks again without showing you this number.</p>
          <Stars onPick={(rating) => db.drafts.update(draft.id!, { rating, ratedAt: Date.now() })} />
        </>
      ) : draft.reratedAt ? (
        <p>
          When you wrote it: <strong>{draft.rating}</strong>. A week later: <strong>{draft.rerating}</strong>.{' '}
          <button
            type="button"
            className="small"
            onClick={() => db.drafts.update(draft.id!, { rating: undefined, ratedAt: undefined, rerating: undefined, reratedAt: undefined })}
          >
            Start over
          </button>
        </p>
      ) : due ? (
        <>
          <p>A week has passed. Read it again as if a stranger wrote it. What would you give it now?</p>
          <Stars
            onPick={async (rerating) => {
              await db.drafts.update(draft.id!, { rerating, reratedAt: Date.now() })
              await recordResult({ branch: 'writing', skill: 're-read', drill: 're-read', value: 1, unit: 're-read', met: true })
            }}
          />
        </>
      ) : (
        <p className="muted">Rated and sealed. Come back after {new Date(draft.ratedAt + WEEK).toLocaleDateString()} to rate it with fresh eyes.</p>
      )}
    </div>
  )
}

export function ReRead() {
  const drafts = useLiveQuery(() => db.drafts.orderBy('updatedAt').reverse().toArray(), [], [] as Draft[])
  const [now] = useState(() => Date.now())
  const due = drafts.filter((d) => d.ratedAt && !d.reratedAt && now - d.ratedAt >= WEEK)
  const waiting = drafts.filter((d) => d.ratedAt && !d.reratedAt && now - d.ratedAt < WEEK)
  const done = drafts.filter((d) => d.reratedAt)
  return (
    <DrillPage
      room="notebook"
      title="🕰️ Re-read a week later"
      intro="Rate a draft when you write it. A week later, rate it again without seeing the first number."
      lesson={{
        id: 'notebook.reread',
        title: 'Fresh eyes',
        steps: [
          {
            heading: 'Why wait?',
            body: <p>Straight after painting a wall, you see every brush stroke. A week later, you see the wall. Distance turns you from the maker into the audience.</p>,
          },
        ],
      }}
    >
      {!drafts.some((d) => d.ratedAt) && <div className="empty">Open a draft and give it your own rating first. It will show up here a week later.</div>}
      {due.map((d) => (
        <div key={d.id}>
          <div className="card">
            <h3>{titleOf(d)}</h3>
            <pre className="reread">{d.text}</pre>
          </div>
          <OwnRating draft={d} now={now} />
        </div>
      ))}
      {waiting.length > 0 && (
        <div className="card">
          <h3>Resting</h3>
          <ul>
            {waiting.map((d) => (
              <li key={d.id}>
                {titleOf(d)}, ready on {new Date(d.ratedAt! + WEEK).toLocaleDateString()}
              </li>
            ))}
          </ul>
        </div>
      )}
      {done.length > 0 && (
        <div className="card">
          <h3>Then and now</h3>
          <table>
            <thead>
              <tr>
                <th>Draft</th>
                <th>At first</th>
                <th>A week later</th>
              </tr>
            </thead>
            <tbody>
              {done.map((d) => (
                <tr key={d.id}>
                  <td>{titleOf(d)}</td>
                  <td>{d.rating}</td>
                  <td>{d.rerating}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Why>If your numbers usually drop, you fall in love early. If they rise, you may be giving up on things too soon. Both are useful to know.</Why>
    </DrillPage>
  )
}

export function CrutchTracker() {
  const drafts = useLiveQuery(() => db.drafts.toArray(), [])
  const list = useMemo(() => (drafts ? crutchWords(drafts).slice(0, 30) : []), [drafts])
  const [open, setOpen] = useState<string | null>(null)
  if (!drafts) return null
  const sel = list.find((c) => c.word === open)
  const max = Math.max(0.1, ...(sel?.months.map((m) => m.per100) ?? []))
  return (
    <DrillPage
      room="notebook"
      title="🩼 Crutch-word tracker"
      intro="The words and images you come back to most, across everything you've written here."
      lesson={{
        id: 'notebook.crutch',
        title: 'Everyone has favourites',
        steps: [
          {
            heading: 'Habit or signature?',
            body: (
              <p>
                A chef who puts chilli in everything might be known for it, or might have stopped tasting. <Term id="crutch-word">Crutch words</Term> are the same. This
                list can't tell you which it is. Only you can.
              </p>
            ),
          },
        ],
      }}
    >
      <div className="card">
        {list.length === 0 ? (
          <p className="muted">Not enough writing yet. A word shows up here once you've used it 3 times across your drafts.</p>
        ) : (
          <>
            <div className="row">
              {list.map((c) => (
                <button key={c.word} type="button" className={`small ${open === c.word ? 'primary' : ''}`} onClick={() => setOpen(open === c.word ? null : c.word)}>
                  {c.word} <span className="muted">{c.total}×</span>
                </button>
              ))}
            </div>
            {sel && (
              <div className="lens-block">
                <p>
                  <strong>{sel.word}</strong>: {sel.total} times in {sel.drafts} {sel.drafts === 1 ? 'draft' : 'drafts'}.
                </p>
                <table className="months">
                  <tbody>
                    {sel.months.slice(-12).map((m) => (
                      <tr key={m.month}>
                        <td>{new Date(`${m.month}-15`).toLocaleDateString([], { month: 'short', year: 'numeric' })}</td>
                        <td>
                          <span className="month-bar" style={{ width: `${(m.per100 / max) * 100}%` }} />
                        </td>
                        <td>{m.per100.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="small-text muted">Uses for every 100 words you wrote that month.</p>
              </div>
            )}
          </>
        )}
      </div>
      <Why>You can't choose to keep or drop a habit you haven't noticed.</Why>
    </DrillPage>
  )
}
