import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router'
import { db, type WordplayEntry } from '../../../db/db'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { logDrill } from '../../../shell/progress/logDrill'
import { recordResult } from '../../../shell/progress/progress'
import { addVaultItem } from '../../../shell/vault/vault'
import { DrillPage, type DrillLesson } from '../../../ui/DrillPage'
import { pick } from '../../voice/patterns'
import { FORGE_WORDS, PLAY_TYPES } from './data'

const BLUE = '#5db7ff'
const ORANGE = '#ffb057'
const WEEK = 7 * 86400_000

/** Every wordplay type as a short lesson: what it is, an example, and how it works. */
export const WORDPLAY_LESSONS: DrillLesson[] = [
  {
    id: 'booth.wordplay',
    title: 'Seven kinds of wordplay',
    steps: PLAY_TYPES.map((t) => ({
      heading: t.name,
      body: (
        <>
          <p>{t.plain}</p>
          <blockquote className="play-example">{t.example}</blockquote>
          <p className="muted">{t.why}</p>
        </>
      ),
    })),
  },
]

type Mark = 'a' | 'b'

export function Forge() {
  const [w, setW] = useState<(typeof FORGE_WORDS)[number] | null>(null)
  const [bar, setBar] = useState('')
  const [marks, setMarks] = useState<Record<number, Mark>>({})
  const [pivot, setPivot] = useState<number | null>(null)
  const [tool, setTool] = useState<Mark | 'pivot'>('a')
  const [saved, setSaved] = useState(false)
  const words = bar.split(/\s+/).filter(Boolean)
  const has = { a: Object.values(marks).includes('a'), b: Object.values(marks).includes('b'), pivot: pivot !== null }
  const all = has.a && has.b && has.pivot

  const reset = (text: string) => {
    setBar(text)
    setMarks({})
    setPivot(null)
    setSaved(false)
  }
  function tap(i: number) {
    setSaved(false)
    if (tool === 'pivot') return setPivot(pivot === i ? null : i)
    setMarks((m) => {
      const n = { ...m }
      if (n[i] === tool) delete n[i]
      else n[i] = tool
      return n
    })
  }

  return (
    <DrillPage
      room="booth"
      title="⚒️ Double-meaning forge"
      intro="Take a word with two meanings, write a bar around it, then check that both meanings have something holding them up."
      lesson={{
        id: 'booth.forge',
        title: 'Both meanings need support',
        steps: [
          {
            heading: 'A bridge needs two banks',
            body: (
              <>
                <p>A double meaning is a bridge. If only one side has ground under it, nobody can cross to the other.</p>
                <blockquote className="play-example">
                  The <span style={{ color: ORANGE }}>baker</span> loves <span style={{ color: BLUE }}>payday</span>. That’s when he finally sees some{' '}
                  <strong style={{ textDecoration: 'underline' }}>dough</strong>.
                </blockquote>
                <p>
                  <span style={{ color: BLUE }}>Payday</span> supports money. <span style={{ color: ORANGE }}>Baker</span> supports bread. "Dough" is the{' '}
                  <Term id="pivot">pivot</Term>.
                </p>
              </>
            ),
          },
          {
            heading: 'When one side is missing',
            body: (
              <>
                <blockquote className="play-example">
                  He loves <span style={{ color: BLUE }}>payday</span>. That’s when he finally sees some <strong style={{ textDecoration: 'underline' }}>dough</strong>.
                </blockquote>
                <p>Now it's only about money. Bread is still possible, but nothing points to it, so listeners walk right past.</p>
              </>
            ),
          },
        ],
      }}
    >
      <div className="card">
        <div className="row">
          <button
            type="button"
            className={w ? '' : 'primary'}
            onClick={() => {
              setW(pick(FORGE_WORDS.filter((x) => x !== w)))
              reset('')
            }}
          >
            {w ? 'Different word' : 'Give me a word'}
          </button>
        </div>
        {w && (
          <>
            <p className="big-number">{w[0]}</p>
            <p>
              <span style={{ color: BLUE }}>1. {w[1]}</span>
              <br />
              <span style={{ color: ORANGE }}>2. {w[2]}</span>
            </p>
            <label className="stack">
              Your bar
              <textarea rows={2} value={bar} onChange={(e) => reset(e.target.value)} />
            </label>
            {words.length > 0 && (
              <>
                <p style={{ marginTop: '0.75rem' }}>Now tap the words that hold up each meaning, and the one word that turns between them.</p>
                <div className="row">
                  <button type="button" className={`small ${tool === 'a' ? 'primary' : ''}`} onClick={() => setTool('a')}>
                    <span className="dot" style={{ background: BLUE }} /> Supports meaning 1
                  </button>
                  <button type="button" className={`small ${tool === 'b' ? 'primary' : ''}`} onClick={() => setTool('b')}>
                    <span className="dot" style={{ background: ORANGE }} /> Supports meaning 2
                  </button>
                  <button type="button" className={`small ${tool === 'pivot' ? 'primary' : ''}`} onClick={() => setTool('pivot')}>
                    <u>U</u> Pivot word
                  </button>
                </div>
                <p className="mark-line">
                  {words.map((x, i) => (
                    <button
                      key={i}
                      type="button"
                      className="mark-word"
                      onClick={() => tap(i)}
                      style={{ color: marks[i] === 'a' ? BLUE : marks[i] === 'b' ? ORANGE : undefined, textDecoration: pivot === i ? 'underline' : undefined, fontWeight: pivot === i ? 700 : undefined }}
                    >
                      {x}
                    </button>
                  ))}
                </p>
                <ul className="checks">
                  <li>
                    {has.a ? '✅' : '⚠️'} Meaning 1 ({w[1]}) {has.a ? 'has support.' : 'has nothing holding it up yet, so a listener may not find it.'}
                  </li>
                  <li>
                    {has.b ? '✅' : '⚠️'} Meaning 2 ({w[2]}) {has.b ? 'has support.' : 'has nothing holding it up yet, so a listener may not find it.'}
                  </li>
                  <li>{has.pivot ? '✅ Pivot word marked.' : '⚠️ No pivot word marked yet. Which word turns between the two?'}</li>
                </ul>
                <div className="row">
                  <button
                    type="button"
                    className="primary"
                    disabled={saved}
                    onClick={async () => {
                      await db.wordplay.add({ at: Date.now(), kind: 'forge', type: 'double', text: bar.trim(), data: { word: w[0], marks, pivot } })
                      await logDrill({ drill: 'forge', branch: 'wordplay', skill: 'double-meaning', value: [has.a, has.b, has.pivot].filter(Boolean).length, unit: 'of 3 parts', met: all })
                      setSaved(true)
                    }}
                  >
                    {saved ? '✓ On your wordplay map' : 'Save to my wordplay map'}
                  </button>
                  {saved && <Link to="/room/booth/play-map">Open the map →</Link>}
                </div>
              </>
            )}
          </>
        )}
      </div>
      <Why>This checks structure only: is each part there? Whether the bar is clever, funny or worth keeping is your call, and your friends'.</Why>
    </DrillPage>
  )
}

export function SetupPayoff() {
  const [text, setText] = useState('')
  const [marks, setMarks] = useState<Record<number, 'setup' | 'payoff'>>({})
  const [saved, setSaved] = useState(false)
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const has = (k: 'setup' | 'payoff') => lines.some((_, i) => marks[i] === k)
  const both = has('setup') && has('payoff')
  return (
    <DrillPage
      room="booth"
      title="🎯 Setup and payoff"
      intro="Write a few lines, then mark which part sets things up and which part pays it off."
      lesson={{
        id: 'booth.setup',
        title: 'Plant it, then use it',
        steps: [
          {
            heading: 'The first half does the hidden work',
            body: (
              <>
                <blockquote className="play-example">{PLAY_TYPES.find((t) => t.id === 'setup')!.example}</blockquote>
                <p>Read only the second line. It falls flat, because nothing was planted. The setup is what gives the payoff its snap, like drawing back a slingshot.</p>
              </>
            ),
          },
        ],
      }}
    >
      <div className="card">
        <label className="stack">
          Your lines, one per row
          <textarea
            rows={4}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setMarks({})
              setSaved(false)
            }}
          />
        </label>
        {lines.map((l, i) => (
          <div key={i} className="row" style={{ marginTop: '0.5rem' }}>
            {(['setup', 'payoff'] as const).map((k) => (
              <button
                key={k}
                type="button"
                className={`small ${marks[i] === k ? 'primary' : ''}`}
                onClick={() => {
                  setMarks((m) => ({ ...m, [i]: k }))
                  setSaved(false)
                }}
              >
                {k === 'setup' ? 'Setup' : 'Payoff'}
              </button>
            ))}
            <span>{l}</span>
          </div>
        ))}
        {lines.length > 0 && (
          <>
            <ul className="checks">
              <li>{has('setup') ? '✅ Setup marked.' : '⚠️ No setup marked yet.'}</li>
              <li>{has('payoff') ? '✅ Payoff marked.' : '⚠️ No payoff marked yet.'}</li>
            </ul>
            <button
              type="button"
              className="primary"
              disabled={!both || saved}
              onClick={async () => {
                await db.wordplay.add({ at: Date.now(), kind: 'setup', type: 'setup', text: lines.join('\n'), data: { marks } })
                setSaved(true)
              }}
            >
              {saved ? '✓ On your wordplay map' : 'Save to my wordplay map'}
            </button>
          </>
        )}
      </div>
      <Why>If you can't point to the setup, the listener can't either. Marking it makes you check that it's really there.</Why>
    </DrillPage>
  )
}

const CALLS = ['It works', 'Not sure', 'Not yet'] as const

export function WordplayMap() {
  const entries = useLiveQuery(() => db.wordplay.orderBy('at').reverse().toArray(), [], [] as WordplayEntry[])
  const vault = useLiveQuery(() => db.vault.where('kind').equals('line').reverse().toArray(), [], [])
  const [text, setText] = useState('')
  const [type, setType] = useState(PLAY_TYPES[0].id)
  const count = (id: string) => entries.filter((e) => e.type === id).length
  const max = Math.max(1, ...PLAY_TYPES.map((t) => count(t.id)))
  const never = PLAY_TYPES.filter((t) => !count(t.id))

  return (
    <DrillPage
      room="booth"
      title="🗺️ Wordplay map"
      intro="Your lines, sorted by the kind of wordplay you say they use. See what you lean on and what you've never tried."
      lesson={{ ...WORDPLAY_LESSONS[0], id: 'booth.playmap' }}
    >
      <div className="card">
        <h3>Your map</h3>
        <table className="play-map">
          <tbody>
            {PLAY_TYPES.map((t) => (
              <tr key={t.id}>
                <td>{t.name}</td>
                <td>
                  <span className="play-bar" style={{ width: `${(count(t.id) / max) * 100}%` }} />
                </td>
                <td>{count(t.id)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {entries.length > 0 && never.length > 0 && <p className="small-text muted">Not used yet: {never.map((t) => t.name.toLowerCase()).join(', ')}.</p>}
      </div>
      <div className="card">
        <h3>Tag a line</h3>
        <label className="stack">
          Your line
          <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="row" style={{ marginTop: '0.6rem' }}>
          <label>
            Type
            <select value={type} onChange={(e) => setType(e.target.value)}>
              {PLAY_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          {vault.length > 0 && (
            <label>
              or pull from your vault
              <select value="" onChange={(e) => setText(vault.find((v) => v.id === Number(e.target.value))?.text ?? '')}>
                <option value="">Choose…</option>
                {vault.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title.slice(0, 50)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            className="primary"
            disabled={!text.trim()}
            onClick={async () => {
              await db.wordplay.add({ at: Date.now(), kind: 'tagged', type, text: text.trim() })
              setText('')
            }}
          >
            Add to map
          </button>
        </div>
        <p className="small-text muted">{PLAY_TYPES.find((t) => t.id === type)!.plain}</p>
      </div>
      {entries.map((e) => (
        <Entry key={e.id} e={e} />
      ))}
      <Why>Everyone has a favourite move. Knowing yours lets you lean on it on purpose, or reach for another.</Why>
    </DrillPage>
  )
}

function Entry({ e }: { e: WordplayEntry }) {
  const [note, setNote] = useState('')
  const [vaulted, setVaulted] = useState(false)
  // Read the clock once per mount: whether a week has passed doesn't need live updates.
  const [now] = useState(() => Date.now())
  const due = !!e.ownCallAt && !e.recheck && now - e.ownCallAt >= WEEK
  const friends = e.friends ?? []
  const addFriend = (heard: 'one' | 'both' | 'none') => {
    db.wordplay.update(e.id!, { friends: [...friends, { at: Date.now(), heard, note: note.trim() || undefined }] })
    setNote('')
  }
  return (
    <div className="card">
      <p style={{ whiteSpace: 'pre-line' }}>
        <strong>{e.text}</strong>
      </p>
      <p className="small-text muted">
        {PLAY_TYPES.find((t) => t.id === e.type)?.name} · {new Date(e.at).toLocaleDateString()}
      </p>
      <div className="row">
        <span>{e.ownCall ? `Your call: ${e.ownCall}` : 'Your own call:'}</span>
        {!e.ownCall &&
          CALLS.map((c) => (
            <button key={c} type="button" className="small" onClick={() => db.wordplay.update(e.id!, { ownCall: c, ownCallAt: Date.now() })}>
              {c}
            </button>
          ))}
        {e.ownCallAt && !e.recheck && !due && <span className="small-text muted">Come back after {new Date(e.ownCallAt + WEEK).toLocaleDateString()} to hear it fresh.</span>}
        {due && (
          <>
            <span className="warn">A week has passed. Now what do you think?</span>
            {CALLS.map((c) => (
              <button
                key={c}
                type="button"
                className="small"
                onClick={async () => {
                  await db.wordplay.update(e.id!, { recheck: c, recheckAt: Date.now() })
                  await recordResult({ branch: 'writing', skill: 're-read', drill: 'wordplay re-check', value: 1, unit: 're-check', met: true })
                }}
              >
                {c}
              </button>
            ))}
          </>
        )}
        {e.recheck && <span>· a week later: {e.recheck}</span>}
      </div>
      <details style={{ marginTop: '0.6rem' }}>
        <summary>
          <Term id="friend-test">Friend test</Term> {friends.length > 0 && `(${friends.filter((f) => f.heard === 'both').length} of ${friends.length} heard both meanings)`}
        </summary>
        <p className="small-text">Say the line once to a friend. Don't explain it. Ask what they heard.</p>
        <div className="row">
          <input type="text" value={note} placeholder="Who, or what they said (optional)" onChange={(x) => setNote(x.target.value)} aria-label="Friend test note" />
          <button type="button" className="small" onClick={() => addFriend('both')}>
            Both meanings
          </button>
          <button type="button" className="small" onClick={() => addFriend('one')}>
            Only one
          </button>
          <button type="button" className="small" onClick={() => addFriend('none')}>
            Missed it
          </button>
        </div>
        <ul>
          {friends.map((f, i) => (
            <li key={i} className="small-text">
              {new Date(f.at).toLocaleDateString()}: {f.heard === 'both' ? 'heard both meanings' : f.heard === 'one' ? 'heard one meaning' : 'missed it'}
              {f.note && `, “${f.note}”`}
            </li>
          ))}
        </ul>
      </details>
      <div className="row" style={{ marginTop: '0.6rem' }}>
        <button
          type="button"
          className="small"
          disabled={vaulted}
          onClick={async () => {
            await addVaultItem({ kind: 'line', title: e.text.split('\n')[0].slice(0, 60), text: e.text, feelings: [], source: 'Wordplay map' })
            setVaulted(true)
          }}
        >
          {vaulted ? '✓ In your vault' : 'Save to vault'}
        </button>
        <button type="button" className="small danger" onClick={() => confirm('Remove this line from your map?') && db.wordplay.delete(e.id!)}>
          Remove
        </button>
      </div>
    </div>
  )
}
