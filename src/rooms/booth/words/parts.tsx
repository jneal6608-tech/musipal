import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { resumeAudio } from '../../../audio/engine'
import { db, type Take } from '../../../db/db'
import { Term } from '../../../shell/lessons/Term'
import { MODELS, setAsrModel, takeSamples, useAsrSetup, type ModelKey, type useTranscriber } from '../../../words/asr'
import { loadWords, type WordBook } from '../../../words/phones'
import { analyseScheme, VOWEL_COLORS } from '../../../words/scheme'

export function useWordBook(): { book: WordBook | null; error: string | null } {
  const [book, setBook] = useState<WordBook | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let on = true
    loadWords().then(
      (b) => on && setBook(b),
      () => on && setError('The word list could not load. Go online once and reload MusicPal.'),
    )
    return () => {
      on = false
    }
  }, [])
  return { book, error }
}

/** Explains the one-time download, lets the user pick a model, and shows progress. */
export function AsrBox({ t }: { t: ReturnType<typeof useTranscriber> }) {
  const s = useAsrSetup()
  if (!s) return null
  const have = s.have.includes(s.model)
  return (
    <div className="small-text muted" style={{ marginTop: '0.6rem' }}>
      <div className="row">
        <label>
          <Term id="transcriber">Listener</Term>
          <select value={s.model} disabled={t.phase !== 'idle'} onChange={(e) => setAsrModel(e.target.value as ModelKey)}>
            {(Object.keys(MODELS) as ModelKey[]).map((k) => (
              <option key={k} value={k}>
                {MODELS[k].label}
                {s.have.includes(k) ? ' ✓' : ` (${MODELS[k].mb} MB)`}
              </option>
            ))}
          </select>
        </label>
        <span>{have ? 'Saved on this Chromebook. Works offline.' : `The first time, it downloads about ${MODELS[s.model].mb} MB. After that it works offline. Your voice never leaves this Chromebook.`}</span>
      </div>
      {t.phase === 'loading' && (
        <p>
          {have ? 'Getting ready…' : `Downloading… ${Math.round(t.progress * 100)}%`} <progress value={t.progress} max={1} />
        </p>
      )}
      {t.phase === 'listening' && <p>👂 Listening to your recording. This can take as long as the recording itself.</p>}
      {t.error && <p className="bad">{t.error}</p>}
    </div>
  )
}

/** Pick any earlier Booth take. */
export function TakePicker({ onPick, disabled }: { onPick: (t: Take, samples: Float32Array, rate: number) => void; disabled?: boolean }) {
  const takes = useLiveQuery(async () => (await db.takes.orderBy('createdAt').reverse().limit(60).toArray()).filter((t) => t.room === 'booth' || t.room === 'general').slice(0, 30), [], [] as Take[])
  if (!takes.length) return null
  return (
    <label>
      or use a saved take
      <select
        value=""
        disabled={disabled}
        onChange={async (e) => {
          const t = takes.find((x) => x.id === Number(e.target.value))
          const a = t && (await takeSamples(t.audioId, await resumeAudio()))
          if (t && a) onPick(t, a.samples, a.rate)
        }}
      >
        <option value="">Choose…</option>
        {takes.map((t) => (
          <option key={t.id} value={t.id}>
            {new Date(t.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} · {t.drill}
          </option>
        ))}
      </select>
    </label>
  )
}

/** The user's own words, coloured by vowel sound. Facts about sound only. */
export function SchemeView({ text }: { text: string }) {
  const { book, error } = useWordBook()
  const s = useMemo(() => (book && text.trim() ? analyseScheme(book, text) : null), [book, text])
  if (error) return <p className="bad">{error}</p>
  if (!text.trim()) return null
  if (!s) return <p className="muted">Loading the word list…</p>
  const used = [...new Set(s.lines.flat().map((w) => w.vowel).filter((v): v is string => !!v))]
  const ends = s.lines.flat().filter((w) => w.role === 'end').length
  const inner = s.lines.flat().filter((w) => w.role === 'internal').length
  return (
    <div>
      <div className="scheme">
        {s.lines.map((l, i) =>
          l.length ? (
            <div key={i} className="scheme-line">
              <span className="scheme-letter">{s.letters[i] || '·'}</span>
              <span>
                {l.map((w, j) => {
                  const c = w.vowel ? VOWEL_COLORS[w.vowel]?.color : undefined
                  return (
                    <span key={j}>
                      <span className={`sw ${w.role ?? ''} ${w.multi ? 'multi' : ''}`} style={c ? (w.role === 'end' ? { background: c, color: '#120e1f' } : { color: c, borderColor: c }) : undefined}>
                        {w.text}
                      </span>{' '}
                    </span>
                  )
                })}
              </span>
            </div>
          ) : (
            <br key={i} />
          ),
        )}
      </div>
      <p className="small-text muted">
        <span className="sw end" style={{ background: 'var(--accent)', color: '#120e1f' }}>
          filled
        </span>{' '}
        = rhyme at the end of a line ({ends}) ·{' '}
        <span className="sw internal" style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}>
          outlined
        </span>{' '}
        = <Term id="internal-rhyme">internal rhyme</Term> ({inner}) · <span className="sw multi">underlined</span> = part of a <Term id="multi">multi</Term>
      </p>
      {used.length > 0 && (
        <p className="small-text muted">
          Colours are vowel sounds:{' '}
          {used.map((v) => (
            <span key={v} style={{ marginRight: '0.8rem' }}>
              <span className="dot" style={{ background: VOWEL_COLORS[v]?.color }} /> as in “{VOWEL_COLORS[v]?.like}”
            </span>
          ))}
        </p>
      )}
      {s.multis.length > 0 && (
        <p className="small-text">
          {s.multis.map((m) => `Lines ${m.a + 1} and ${m.b + 1} share the last ${m.syllables} vowel sounds.`).join(' ')}
        </p>
      )}
      {!ends && !inner && <p className="small-text muted">No rhymes found nearby. That's only a fact, not a problem: plenty of great lines don't rhyme.</p>}
    </div>
  )
}
