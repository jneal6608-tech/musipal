import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState, type ReactNode } from 'react'
import { db, type NotebookEntry, type VaultItem } from '../../db/db'
import { Term } from '../../shell/lessons/Term'
import { Why } from '../../shell/lessons/Why'
import { recordResult } from '../../shell/progress/progress'
import { addVaultItem, normalizeFeelings } from '../../shell/vault/vault'
import { DrillPage, type DrillLesson } from '../../ui/DrillPage'
import { useKept } from '../../ui/useKept'
import { useSave } from '../../ui/useSave'
import { pick } from '../voice/patterns'
import { findWords } from './text'
import './notebook.css'

const FEELINGS = ['relief', 'jealousy', 'homesick', 'pride', 'dread', 'boredom', 'embarrassment', 'hope', 'grief', 'excitement', 'regret', 'calm', 'loneliness', 'gratitude', 'anger', 'nostalgia', 'nervousness', 'triumph', 'doubt', 'tenderness']
const OBJECTS = ['a cracked mug', 'a bus ticket', 'a spare key', 'a winter coat', 'a dead houseplant', 'a phone charger', 'an unopened letter', 'a pair of old trainers', 'a broken umbrella', 'a birthday candle', 'a parking ticket', 'a half-finished puzzle', 'a suitcase', 'a kitchen chair', 'a photo frame']

async function save(e: Omit<NotebookEntry, 'id' | 'at'>) {
  await db.notebook.add({ ...e, at: Date.now() })
  await recordResult({ branch: 'writing', skill: 'reps', drill: e.kind, value: e.texts.filter((t) => t.trim()).length, unit: 'pieces written', met: true })
  if (e.kind === 'scenes' && e.feeling) await recordResult({ branch: 'writing', skill: 'feeling-library', drill: 'scenes', value: 1, unit: 'feeling mapped', met: true })
}

export function useFeelings(): { all: string[]; own: string[]; add: (f: string) => void; remove: (f: string) => void } {
  const own = useLiveQuery(async () => ((await db.kv.get('feelings'))?.value as string[] | undefined) ?? [], [], [] as string[])
  return {
    all: [...own, ...FEELINGS.filter((f) => !own.includes(f))],
    own,
    add: (f) => void db.kv.put({ key: 'feelings', value: normalizeFeelings([...own, f]) }),
    remove: (f) => void db.kv.put({ key: 'feelings', value: own.filter((x) => x !== f) }),
  }
}

function FeelingCard({ value, onPick }: { value: string; onPick: (f: string) => void }) {
  const f = useFeelings()
  const [mine, setMine] = useState('')
  return (
    <div className="row">
      <button type="button" className={value ? '' : 'primary'} onClick={() => onPick(pick(f.all.filter((x) => x !== value)))}>
        {value ? 'Draw another feeling' : 'Draw a feeling'}
      </button>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          const x = mine.trim().toLowerCase()
          if (!x) return
          f.add(x)
          onPick(x)
          setMine('')
        }}
      >
        <input type="text" value={mine} placeholder="or type your own" aria-label="Your own feeling" onChange={(e) => setMine(e.target.value)} />
        <button type="submit" className="small" disabled={!mine.trim()}>
          Use it
        </button>
      </form>
    </div>
  )
}

/** Points out when the feeling's own name is used. A fact, since the drill's rule is not to name it. */
function Named({ feeling, texts }: { feeling: string; texts: string[] }) {
  const hits = texts.flatMap((t, i) => (findWords(t, feeling.split(' ')).length ? [i + 1] : []))
  return hits.length ? (
    <p className="small-text warn">
      Number {hits.join(', ')} uses the word “{feeling}”. The rule is to carry it without naming it.
    </p>
  ) : null
}

function Boxes({ labels, texts, setTexts, rows = 3 }: { labels: ReactNode[]; texts: string[]; setTexts: (t: string[]) => void; rows?: number }) {
  return (
    <div className="stack">
      {labels.map((l, i) => (
        <label key={i} className="stack">
          <span>{l}</span>
          <textarea rows={rows} value={texts[i] ?? ''} onChange={(e) => setTexts(labels.map((_, j) => (j === i ? e.target.value : (texts[j] ?? ''))))} />
        </label>
      ))}
    </div>
  )
}

const filled = (t: string[]) => t.filter((x) => x.trim()).length

const SCENES_LESSON: DrillLesson = {
  id: 'notebook.showtell',
  title: 'Show it, don’t name it',
  steps: [
    {
      heading: 'Telling hands over a label',
      body: (
        <>
          <p>"The dog was happy to see him" gives you a label. You believe it, but you don't feel anything.</p>
          <blockquote className="nb-example">The dog knocked over the bin, the lamp and the toddler getting to the door.</blockquote>
          <p>Nobody said happy. You got there yourself, and that's why it sticks. This is called "show, don't tell".</p>
        </>
      ),
    },
    {
      heading: 'Telling isn’t wrong',
      body: <p>Sometimes a plain statement hits hardest, like a sign that just says "Closed". The point of the drill is to have both tools and choose.</p>,
    },
  ],
}

export function FiveScenes() {
  // Kept while typing, so leaving the page loses nothing.
  const [kept, keep, forget] = useKept('writing.scenes', { feeling: '', texts: [] as string[] })
  const { feeling, texts } = kept
  const [saved, setSaved] = useState(false)
  const { save: attempt, saving, problem } = useSave()
  const change = (x: Partial<typeof kept>) => {
    keep({ ...kept, ...x })
    setSaved(false)
  }
  return (
    <DrillPage room="notebook" title="🎭 One feeling, five scenes" intro="Draw a feeling. Write five different situations that carry it, without ever naming it." lesson={SCENES_LESSON}>
      <div className="card">
        <FeelingCard
          value={feeling}
          onPick={(f) => {
            if (filled(texts) && !saved && !confirm('Switch feeling? The scenes you typed here will be cleared.')) return
            change({ feeling: f, texts: [] })
          }}
        />
        {feeling && (
          <>
            <p className="big-number">{feeling}</p>
            <p className="small-text muted">
              Who is there? What are they doing with their hands? What time is it? Five situations as different from each other as you can manage.
            </p>
            <Boxes
              labels={[1, 2, 3, 4, 5].map((n) => `Scene ${n}`)}
              texts={texts}
              setTexts={(t) => change({ texts: t })}
            />
            <Named feeling={feeling} texts={texts} />
            <button
              type="button"
              className="primary"
              style={{ marginTop: '0.75rem' }}
              disabled={!filled(texts) || saved || saving}
              onClick={() =>
                attempt(async () => {
                  await save({ kind: 'scenes', feeling, texts: texts.filter((t) => t.trim()) })
                  forget()
                  setSaved(true)
                })
              }
            >
              {saved ? '✓ In your Feeling Library' : `Save ${filled(texts)} of 5 to my Feeling Library`}
            </button>
            {problem}
          </>
        )}
      </div>
      <Why>The first scene is usually the one everybody thinks of. By the fourth or fifth, you're using details from your own life.</Why>
    </DrillPage>
  )
}

export function ObjectRule() {
  // Kept while typing, so leaving the page loses nothing.
  const [kept, keep, forget] = useKept('writing.object', { feeling: '', object: '', texts: [''] })
  const { feeling, object, texts } = kept
  const [saved, setSaved] = useState(false)
  const { save: attempt, saving, problem } = useSave()
  const change = (x: Partial<typeof kept>) => {
    keep({ ...kept, ...x })
    setSaved(false)
  }
  return (
    <DrillPage
      room="notebook"
      title="🔑 The object rule"
      intro="Carry a whole feeling through one ordinary object."
      lesson={{
        id: 'notebook.object',
        title: 'One thing can hold everything',
        steps: [
          {
            heading: 'Let the object do it',
            body: (
              <>
                <blockquote className="nb-example">Retirement day. He emptied the desk in one trip, then went back up nine floors for the stapler.</blockquote>
                <p>A stapler can't feel anything. But why would someone go back for it? The reader fills that in, and the filling-in is the feeling.</p>
              </>
            ),
          },
        ],
      }}
    >
      <div className="card">
        <FeelingCard value={feeling} onPick={(f) => change({ feeling: f })} />
        <div className="row" style={{ marginTop: '0.6rem' }}>
          <button type="button" onClick={() => change({ object: pick(OBJECTS.filter((o) => o !== object)) })}>
            {object ? 'Different object' : 'Draw an object'}
          </button>
          <input type="text" value={object} placeholder="or name your own" aria-label="Object" onChange={(e) => change({ object: e.target.value })} />
        </div>
        {feeling && object && (
          <>
            <p style={{ marginTop: '0.9rem' }}>
              Write <strong>{feeling}</strong> using only <strong>{object}</strong>. What happens to it? Where is it kept? Who touches it?
            </p>
            <Boxes labels={['Your piece']} texts={texts} setTexts={(t) => change({ texts: t })} rows={6} />
            <Named feeling={feeling} texts={texts} />
            <button
              type="button"
              className="primary"
              style={{ marginTop: '0.75rem' }}
              disabled={!filled(texts) || saved || saving}
              onClick={() =>
                attempt(async () => {
                  await save({ kind: 'object', feeling, prompt: object, texts })
                  forget()
                  setSaved(true)
                })
              }
            >
              {saved ? '✓ Saved' : 'Save'}
            </button>
            {problem}
          </>
        )}
      </div>
      <Why>Feelings are hard to picture. Objects aren't. Giving a feeling something to hold on to makes it easier to remember.</Why>
    </DrillPage>
  )
}

export function ZoomLadder() {
  // Kept while typing, so leaving the page loses nothing.
  const [kept, keep, forget] = useKept('writing.zoom', { moment: '', texts: [] as string[] })
  const { moment, texts } = kept
  const [saved, setSaved] = useState(false)
  const { save: attempt, saving, problem } = useSave()
  const change = (x: Partial<typeof kept>) => {
    keep({ ...kept, ...x })
    setSaved(false)
  }
  return (
    <DrillPage
      room="notebook"
      title="🔭 Zoom ladder"
      intro="Write the same moment three times: from far away, from across the room, and from an inch away."
      lesson={{
        id: 'notebook.zoom',
        title: 'Three camera distances',
        steps: [
          {
            heading: 'Same second, three shots',
            body: (
              <>
                <p>A wedding cake falls over.</p>
                <blockquote className="nb-example">Wide: A hundred guests go quiet under a white tent.</blockquote>
                <blockquote className="nb-example">Medium: The caterer stands with both arms out, holding nothing.</blockquote>
                <blockquote className="nb-example">Close: One sugar rose rolls off the table and stops against his shoe.</blockquote>
              </>
            ),
          },
          { heading: 'Each distance does a job', body: <p>Wide says where we are. Medium says who. Close says what it's like. Films cut between them all the time.</p> },
        ],
      }}
    >
      <div className="card">
        <label className="stack">
          The moment, in a few words
          <input type="text" value={moment} onChange={(e) => change({ moment: e.target.value })} placeholder="Something that takes ten seconds or less" />
        </label>
        {moment.trim() && (
          <>
            <Boxes
              labels={['🏙️ Wide: the whole place', '🧍 Medium: the people', '🔍 Extreme close-up: one tiny detail']}
              texts={texts}
              setTexts={(t) => change({ texts: t })}
            />
            <button
              type="button"
              className="primary"
              style={{ marginTop: '0.75rem' }}
              disabled={filled(texts) < 3 || saved || saving}
              onClick={() =>
                attempt(async () => {
                  await save({ kind: 'zoom', prompt: moment.trim(), texts })
                  forget()
                  setSaved(true)
                })
              }
            >
              {saved ? '✓ Saved' : `Save (${filled(texts)} of 3)`}
            </button>
            {problem}
          </>
        )}
      </div>
      <Why>Most first drafts stay at one distance. Knowing you can zoom gives you another way to make a line hit.</Why>
    </DrillPage>
  )
}

export function RewriteLadder() {
  // Kept while typing, so leaving the page loses nothing.
  const [kept, keep, forget] = useKept('writing.rewrite', { line: '', texts: [] as string[], fav: null as number | null })
  const { line, texts, fav } = kept
  const [saved, setSaved] = useState(false)
  const { save: attempt, saving, problem } = useSave()
  const change = (x: Partial<typeof kept>) => {
    keep({ ...kept, ...x })
    setSaved(false)
  }
  const all = [line, ...texts]
  return (
    <DrillPage
      room="notebook"
      title="🪜 Rewrite ladder"
      intro="One line of yours, five more versions by you. Then you pick your favourite."
      lesson={{
        id: 'notebook.rewrite',
        title: 'The first version is a draft',
        steps: [
          {
            heading: 'Try different angles',
            body: (
              <>
                <p>Photographers take fifty shots to keep one. Someone describing a slow lift might try:</p>
                <blockquote className="nb-example">The lift is really slow. → I aged in that lift. → We boarded as strangers and left as family.</blockquote>
                <p>Shorter. Exaggerated. From another person's side. None of them is "correct".</p>
              </>
            ),
          },
        ],
      }}
    >
      <div className="card">
        <label className="stack">
          Your line
          <textarea rows={2} value={line} onChange={(e) => change({ line: e.target.value })} />
        </label>
        {line.trim() && (
          <>
            <Boxes labels={['Version 1', 'Version 2', 'Version 3', 'Version 4', 'Version 5']} texts={texts} setTexts={(t) => change({ texts: t })} rows={2} />
            {filled(texts) >= 5 && (
              <>
                <p style={{ marginTop: '0.9rem' }}>Say all six out loud. Which one is your favourite?</p>
                {all.map((t, i) => (
                  <label key={i} className="fav">
                    <input type="radio" name="fav" checked={fav === i} onChange={() => change({ fav: i })} /> {t}
                    {i === 0 && <span className="muted small-text"> (the original)</span>}
                  </label>
                ))}
              </>
            )}
            <div className="row" style={{ marginTop: '0.75rem' }}>
              <button
                type="button"
                className="primary"
                disabled={filled(texts) < 5 || fav === null || saved || saving}
                onClick={() =>
                  attempt(async () => {
                    await save({ kind: 'rewrite', prompt: line.trim(), texts, favorite: fav! })
                    await addVaultItem({ kind: 'line', title: all[fav!].trim().slice(0, 60), text: all[fav!].trim(), feelings: [], source: 'Rewrite ladder' })
                    forget()
                    setSaved(true)
                  })
                }
              >
                {saved ? '✓ Saved, favourite is in your vault' : 'Save, and keep my favourite in the vault'}
              </button>
            </div>
            {problem}
          </>
        )}
      </div>
      <Why>You can only choose if you have options. Five versions turn "is this good?" into "which one do I like?", which is much easier to answer.</Why>
    </DrillPage>
  )
}

const KINDS: Record<NotebookEntry['kind'], string> = { scenes: 'Five scenes', object: 'Object rule', zoom: 'Zoom ladder', rewrite: 'Rewrite ladder' }

export function FeelingLibrary() {
  const entries = useLiveQuery(() => db.notebook.orderBy('at').reverse().toArray(), [], [] as NotebookEntry[])
  const vault = useLiveQuery(() => db.vault.toArray(), [], [] as VaultItem[])
  const f = useFeelings()
  const [open, setOpen] = useState<string | null>(null)
  const map = useMemo(() => {
    const m = new Map<string, { entries: NotebookEntry[]; vault: VaultItem[] }>()
    const at = (k: string) => m.get(k) ?? m.set(k, { entries: [], vault: [] }).get(k)!
    entries.forEach((e) => e.feeling && at(e.feeling).entries.push(e))
    vault.forEach((v) => v.feelings.forEach((x) => at(x).vault.push(v)))
    return [...m].sort((a, b) => a[0].localeCompare(b[0]))
  }, [entries, vault])
  const other = entries.filter((e) => !e.feeling)
  const sel = map.find(([k]) => k === open)

  return (
    <DrillPage room="notebook" title="📚 Feeling Library" intro="Your own map: every feeling you've worked on, with the scenes and lines you wrote for it.">
      <div className="card">
        {map.length === 0 ? (
          <p className="muted">Empty for now. Finish a round of “One feeling, five scenes” and it appears here. Anything in your vault with a feeling tag shows up too.</p>
        ) : (
          <div className="row">
            {map.map(([k, v]) => (
              <button key={k} type="button" className={open === k ? 'primary' : ''} onClick={() => setOpen(open === k ? null : k)}>
                {k} <span className="muted">{v.entries.reduce((a, e) => a + e.texts.length, 0) + v.vault.length}</span>
              </button>
            ))}
          </div>
        )}
        {f.own.length > 0 && (
          <p className="small-text muted" style={{ marginTop: '0.75rem' }}>
            Your own feeling cards:{' '}
            {f.own.map((x) => (
              <span key={x} className="chip" style={{ marginRight: '0.4rem' }}>
                {x}
                <button type="button" aria-label={`Remove card ${x}`} onClick={() => f.remove(x)}>
                  ×
                </button>
              </span>
            ))}
          </p>
        )}
      </div>
      {sel && (
        <>
          {sel[1].entries.map((e) => (
            <Entry key={e.id} e={e} />
          ))}
          {sel[1].vault.map((v) => (
            <div key={v.id} className="card">
              <span className="small-text muted">
                From your <Term id="keeper-vault">vault</Term>: {v.title}
              </span>
              {v.text && <pre className="reread">{v.text}</pre>}
            </div>
          ))}
        </>
      )}
      {other.length > 0 && (
        <details className="card">
          <summary>Zoom and rewrite ladders ({other.length})</summary>
          {other.map((e) => (
            <Entry key={e.id} e={e} />
          ))}
        </details>
      )}
      <Why>When a song needs a feeling, you can open your own shelf instead of starting from nothing.</Why>
    </DrillPage>
  )
}

function Entry({ e }: { e: NotebookEntry }) {
  return (
    <div className="card">
      <div className="row">
        <span className="small-text muted">
          {KINDS[e.kind]} · {new Date(e.at).toLocaleDateString()}
          {e.prompt && ` · ${e.prompt}`}
        </span>
        <button type="button" className="small danger" onClick={() => confirm('Delete this piece?') && db.notebook.delete(e.id!)}>
          Delete
        </button>
      </div>
      <ol>
        {e.texts.map((t, i) => (
          <li key={i} style={{ whiteSpace: 'pre-line' }}>
            {t} {e.kind === 'rewrite' && e.favorite === i + 1 && '⭐'}
          </li>
        ))}
      </ol>
    </div>
  )
}
