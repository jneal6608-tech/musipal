import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../../db/db'
import { useDrill } from '../../../shell/difficulty'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { logDrill } from '../../../shell/progress/logDrill'
import { DrillPage } from '../../../ui/DrillPage'
import { tokens } from '../../../words/clarity'
import { useTranscriber, type Heard } from '../../../words/asr'
import { bestRhyme, soundAlikes, soundsOf, syllables } from '../../../words/phones'
import { analyseScheme } from '../../../words/scheme'
import { pick } from '../../voice/patterns'
import { BeatLight, BeatPicker, SessionActions, useSetup } from '../parts'
import { useSession, type SessionResult } from '../session'
import { CONSTRAINTS, DROP_WORDS, SPRINT_WORDS, type Constraint } from './data'
import { AsrBox, useWordBook } from './parts'

export function RhymeSprint() {
  const { book, error } = useWordBook()
  const { level, state } = useDrill('rhyme-sprint')
  const s = useSession()
  const t = useTranscriber()
  const [word, setWord] = useState<string | null>(null)
  const [r, setR] = useState<SessionResult | null>(null)
  const [heard, setHeard] = useState<string | null>(null)
  const busy = s.phase !== 'idle' || t.phase !== 'idle'

  const count = (w: string, text: string) => {
    if (!book) return []
    return [...new Set(tokens(text))].flatMap((x) => {
      const m = bestRhyme(book, w, x)
      return m ? [{ word: x, ...m }] : []
    })
  }
  const found = useMemo(() => (word && heard !== null ? count(word, heard) : []), [word, heard, book]) // eslint-disable-line react-hooks/exhaustive-deps

  async function go() {
    const pool = SPRINT_WORDS[Math.min(SPRINT_WORDS.length - 1, Math.floor(level / 2))]
    const w = pick(pool.filter((x) => x !== word))
    setWord(w)
    setHeard(null)
    setR(null)
    // 15 bars at 120 BPM is exactly 30 seconds.
    const x = await s.run({ bpm: 120, bars: 15, beat: 'silent' })
    if (!x) return
    setR(x)
    const h = await t.run(x.voice, x.sampleRate)
    if (!h) return
    setHeard(h.text)
    const n = count(w, h.text).length
    await logDrill({ drill: 'rhyme-sprint', branch: 'wordplay', skill: 'rhyme-sprint', value: n, unit: 'rhymes', met: n >= 4 + Math.floor(level / 2), maxLevel: 7, score: n })
  }

  return (
    <DrillPage
      room="booth"
      title="🏁 Rhyme sprint"
      intro="One word, 30 seconds. Say every rhyme you can think of."
      mic
      lesson={{
        id: 'booth.sprint',
        title: 'Warm up your rhyme muscle',
        steps: [
          {
            heading: 'Quantity first',
            body: (
              <p>
                Don't stop to judge. Run through the alphabet: for "cake", try <em>b</em>ake, <em>f</em>ake, <em>l</em>ake… like flicking through keys until one turns.{' '}
                <Term id="near-rhyme">Near rhymes</Term> count too: "cake" and "late" share a vowel.
              </p>
            ),
          },
        ],
      }}
    >
      <div className="card">
        {word && <p className="big-number">{word}</p>}
        <div className="row">
          <button type="button" className="primary" onClick={go} disabled={busy || !book}>
            {word ? 'New word' : 'Give me a word'}
          </button>
          {s.phase === 'rec' && (
            <button type="button" onClick={s.finish}>
              ■ Finish early
            </button>
          )}
          <BeatLight getBeat={s.getBeat} active={s.phase !== 'idle'} text={(b) => `🎤 ${Math.max(0, 30 - Math.floor(b / 2))} seconds left`} />
          {state?.best !== undefined && <span className="pill">Best: {state.best}</span>}
        </div>
        {(s.error ?? error) && <p className="bad">{s.error ?? error}</p>}
        <AsrBox t={t} />
        {heard !== null && word && (
          <div className="lens-panel">
            <p>
              <span className="big-number">{found.length}</span> {found.length === 1 ? 'rhyme' : 'rhymes'}, {found.filter((f) => f.syllables >= 2).length} of them{' '}
              <Term id="multi">multis</Term>
            </p>
            <div className="row">
              {found.map((f) => (
                <span key={f.word} className="chip" title={`${f.kind} rhyme, ${f.syllables} matching syllable${f.syllables > 1 ? 's' : ''}`} style={f.syllables >= 2 ? { borderColor: 'var(--accent-2)', color: 'var(--accent-2)' } : undefined}>
                  {f.word}
                  {f.kind === 'near' && ' ≈'}
                </span>
              ))}
            </div>
            <label className="stack" style={{ marginTop: '0.75rem' }}>
              What it heard. Fix any word it got wrong and the count updates.
              <textarea rows={2} value={heard} onChange={(e) => setHeard(e.target.value)} />
            </label>
            <p className="small-text muted">≈ is a near rhyme. Orange words match on two syllables or more.</p>
          </div>
        )}
        {r && t.phase === 'idle' && <SessionActions r={r} focus={false} drill="rhyme sprint" results={heard !== null ? { rhymes: found.length } : undefined} />}
      </div>
      <Why>The first rhyme that comes to mind is the one everybody else uses. Speed gets you past it to words that are more yours.</Why>
    </DrillPage>
  )
}

export function WordDrops() {
  const [setup, setSetup] = useSetup()
  const s = useSession()
  const t = useTranscriber()
  const own = useLiveQuery(async () => ((await db.kv.get('dropWords'))?.value as string | undefined) ?? '', [], '')
  const [draft, setDraft] = useState<string | null>(null)
  const [useOwn, setUseOwn] = useState(true)
  const [bars, setBars] = useState(16)
  const [every, setEvery] = useState(4)
  const [drops, setDrops] = useState<string[]>([])
  const [now, setNow] = useState<{ word: string; left: number } | null>(null)
  const [r, setR] = useState<SessionResult | null>(null)
  const [heard, setHeard] = useState<Heard | null>(null)
  const mine = (draft ?? own).split(/[\n,]+/).map((w) => w.trim()).filter(Boolean)
  const busy = s.phase !== 'idle' || t.phase !== 'idle'
  const { getBeat } = s

  // A word appears at the start of every group of bars and stays for two bars.
  useEffect(() => {
    if (s.phase !== 'rec') return
    const timer = window.setInterval(() => {
      const b = getBeat()
      if (b === null || b < 0) return
      const i = Math.floor(b / (every * 4))
      const into = b - i * every * 4
      setNow(into < 8 && drops[i] ? { word: drops[i], left: 8 - Math.floor(into) } : null)
    }, 60)
    return () => {
      window.clearInterval(timer)
      setNow(null)
    }
  }, [s.phase, drops, every, getBeat])

  async function go() {
    const pool = [...(useOwn && mine.length ? mine : DROP_WORDS)]
    const n = Math.ceil(bars / every)
    const list: string[] = []
    while (list.length < n) {
      const w = pick(pool.filter((x) => !list.includes(x) || pool.length < n))
      list.push(w)
    }
    setDrops(list)
    setHeard(null)
    setR(null)
    setR(await s.run({ bpm: setup.bpm, bars, beat: setup.beat }))
  }

  const usedAt = (word: string, i: number): number | null => {
    if (!heard || !r) return null
    const from = i * every * 4
    const w = tokens(word)
    const hit = heard.words.find((h) => {
      const beat = (h.start * r.bpm) / 60
      return beat >= from - 0.5 && beat <= from + 9 && w.some((x) => tokens(h.text).includes(x))
    })
    return hit ? (hit.start * r.bpm) / 60 - from : null
  }

  return (
    <DrillPage
      room="booth"
      title="🪂 Word drops"
      intro="Freestyle over a beat. When a word drops in, work it into what you're saying within 2 bars."
      mic
      headphones
      lesson={{
        id: 'booth.drops',
        title: 'Freestyling without freezing',
        steps: [
          { heading: 'Keep talking', body: <p>A juggler who drops a ball keeps the others moving. If you blank, describe what's on the table, hum, repeat your last line. Don't stop. Bad lines are the price of quick ones.</p> },
          { heading: 'Aim for the word', body: <p>When the word appears, don't jump on it. Finish your line and steer towards it, like a driver spotting an exit sign early.</p> },
        ],
      }}
    >
      <div className="card">
        <BeatPicker setup={setup} onChange={setSetup} disabled={busy} />
        <div className="row" style={{ marginTop: '0.75rem' }}>
          <label>
            Length
            <select value={bars} disabled={busy} onChange={(e) => setBars(Number(e.target.value))}>
              {[8, 16, 32].map((b) => (
                <option key={b} value={b}>
                  {b} bars
                </option>
              ))}
            </select>
          </label>
          <label>
            New word every
            <select value={every} disabled={busy} onChange={(e) => setEvery(Number(e.target.value))}>
              {[2, 4, 8].map((b) => (
                <option key={b} value={b}>
                  {b} bars
                </option>
              ))}
            </select>
          </label>
          {mine.length > 0 && (
            <label>
              <input type="checkbox" checked={useOwn} disabled={busy} onChange={(e) => setUseOwn(e.target.checked)} /> Use my own list ({mine.length})
            </label>
          )}
        </div>
        <details style={{ marginTop: '0.6rem' }}>
          <summary>My own word list</summary>
          <label className="stack">
            Words from your own life: places, objects, people. One per line.
            <textarea
              rows={4}
              value={draft ?? own}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => draft !== null && db.kv.put({ key: 'dropWords', value: draft }).then(() => setDraft(null))}
            />
          </label>
        </details>
        <div className="row" style={{ marginTop: '0.75rem' }}>
          {s.phase === 'idle' ? (
            <button type="button" className="primary" onClick={go} disabled={busy}>
              Start freestyling
            </button>
          ) : (
            <button type="button" onClick={s.finish} disabled={s.phase !== 'rec'}>
              ■ Finish
            </button>
          )}
          <BeatLight getBeat={s.getBeat} active={s.phase !== 'idle'} />
        </div>
        {s.phase !== 'idle' && (
          <div className="drop-word" aria-live="assertive">
            {now ? (
              <>
                {now.word} <small>{now.left} beats</small>
              </>
            ) : (
              <span className="muted">keep going…</span>
            )}
          </div>
        )}
        {s.error && <p className="bad">{s.error}</p>}
        {r && s.phase === 'idle' && (
          <div className="lens-panel">
            <p>Your words were: {drops.slice(0, Math.ceil(r.bars / every)).join(', ')}.</p>
            <SessionActions r={r} drill="word drops" />
            {!heard && (
              <button type="button" style={{ marginTop: '0.6rem' }} disabled={busy} onClick={async () => setHeard(await t.run(r.voice, r.sampleRate))}>
                Check which ones I used
              </button>
            )}
            <AsrBox t={t} />
            {heard && (
              <>
                <ul>
                  {drops.slice(0, Math.ceil(r.bars / every)).map((d, i) => {
                    const at = usedAt(d, i)
                    return (
                      <li key={i}>
                        <strong>{d}</strong>: {at === null ? 'not heard within 2 bars' : `✓ used after ${Math.max(0, Math.round(at))} beats`}
                      </li>
                    )
                  })}
                </ul>
                <p className="small-text muted">The listener can miss words in fast freestyles. If you know you said it, you said it.</p>
              </>
            )}
          </div>
        )}
      </div>
      <Why>Steering towards a word you didn't expect builds the quick connections that freestyling depends on.</Why>
    </DrillPage>
  )
}

export function ConstraintCards() {
  const { book } = useWordBook()
  const [card, setCard] = useState<Constraint | null>(null)
  const [text, setText] = useState('')
  const [setup, setSetup] = useSetup()
  const s = useSession()
  const [r, setR] = useState<SessionResult | null>(null)
  const busy = s.phase !== 'idle'
  const facts = useMemo(() => {
    if (!book || !card?.check || !text.trim()) return null
    const lines = text.split('\n').filter((l) => l.trim())
    const words = tokens(text)
    const syl = (w: string) => syllables(soundsOf(book, w)[0] ?? [])
    const list = (xs: string[]) => [...new Set(xs)].slice(0, 8).join(', ')
    switch (card.check) {
      case 'one-syllable': {
        const long = words.filter((w) => syl(w) > 1)
        return long.length ? `Longer than one syllable: ${list(long)}` : 'Every word has one syllable. ✓'
      }
      case 'no-i': {
        const me = words.filter((w) => /^(i|me|my|mine|myself)('|$)/.test(w))
        return me.length ? `Still in there: ${list(me)}` : 'None found. ✓'
      }
      case 'no-e': {
        const e = words.filter((w) => w.includes('e'))
        return e.length ? `Contain an E: ${list(e)}` : 'No E anywhere. ✓'
      }
      case 'same-length':
        return `Syllables in each line: ${lines.map((l) => tokens(l).reduce((a, w) => a + syl(w), 0)).join(' · ')}`
      case 'internal': {
        const sc = analyseScheme(book, lines.join('\n'))
        const without = sc.lines.flatMap((l, i) => (l.some((w) => w.role === 'internal') ? [] : [i + 1]))
        return without.length ? `No inside rhyme found in line ${without.join(', ')}.` : 'Every line has a rhyme inside it. ✓'
      }
      case 'no-end-rhyme': {
        const ends = lines.map((l) => tokens(l).at(-1) ?? '')
        const pairs = ends.flatMap((e, i) => (i && (e === ends[i - 1] || bestRhyme(book, e, ends[i - 1])) ? [`${ends[i - 1]} / ${e}`] : []))
        return pairs.length ? `These neighbours rhyme: ${pairs.join(', ')}` : 'No neighbours rhyme. ✓'
      }
    }
  }, [book, card, text])

  return (
    <DrillPage
      room="booth"
      title="🃏 Constraint cards"
      intro="Draw a rule. Write or rap a few lines that follow it."
      mic
      lesson={{
        id: 'booth.constraints',
        title: 'Rules that set you free',
        steps: [
          { heading: 'Why limits help', body: <p>Asked to cook "anything", people freeze. Asked to cook with an egg, rice and a lemon, they start. A rule takes away your usual moves, so you find new ones.</p> },
        ],
      }}
    >
      <div className="card">
        {card && (
          <div className="constraint">
            <strong>{card.rule}</strong>
            <span className="small-text muted">{card.why}</span>
          </div>
        )}
        <div className="row">
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => {
              setCard(pick(CONSTRAINTS.filter((c) => c !== card)))
              setR(null)
            }}
          >
            {card ? 'Draw another' : 'Draw a card'}
          </button>
        </div>
        {card && (
          <>
            <label className="stack" style={{ marginTop: '0.75rem' }}>
              Your lines (optional)
              <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            {facts && <p className="small-text">{facts}</p>}
            <div style={{ marginTop: '0.75rem' }}>
              <BeatPicker setup={setup} onChange={setSetup} bars={[4, 8, 16]} disabled={busy} />
            </div>
            <div className="row" style={{ marginTop: '0.6rem' }}>
              {busy ? (
                <button type="button" onClick={s.finish} disabled={s.phase !== 'rec'}>
                  ■ Finish
                </button>
              ) : (
                <button type="button" onClick={async () => setR(await s.run(setup))}>
                  ● Record it
                </button>
              )}
              <BeatLight getBeat={s.getBeat} active={busy} />
            </div>
            {s.error && <p className="bad">{s.error}</p>}
            {r && !busy && <SessionActions r={r} drill={`constraint: ${card.id}`} />}
          </>
        )}
      </div>
      <Why>The app only counts facts here, such as syllables. Whether the lines are any good is for you to say.</Why>
    </DrillPage>
  )
}

export function SoundAlikes() {
  const { book, error } = useWordBook()
  const [q, setQ] = useState('')
  const [asked, setAsked] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const res = useMemo(() => (book && asked ? soundAlikes(book, asked) : null), [book, asked])
  const known = book && asked ? book.map.has(asked.toLowerCase()) : true
  return (
    <DrillPage
      room="booth"
      title="👯‍♂️ Sound-alike finder"
      intro="Type a word to see everyday words that sound the same, or nearly the same. Raw material for your own wordplay."
      lesson={{
        id: 'booth.alikes',
        title: 'Words in disguise',
        steps: [
          {
            heading: 'Same sound, new meaning',
            body: (
              <p>
                "Flour" and "flower" are <Term id="homophone">homophones</Term>: identical to the ear. A florist and a baker could share a joke about either one. This
                tool lists the words. What to do with them is up to you.
              </p>
            ),
          },
        ],
      }}
    >
      <div className="card">
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            setAsked(q.trim())
            input.current?.focus()
          }}
        >
          <input ref={input} type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="One word" aria-label="Word" />
          <button type="submit" className="primary" disabled={!book || !q.trim()}>
            Find
          </button>
        </form>
        {error && <p className="bad">{error}</p>}
        {res && (
          <>
            {!known && <p className="small-text muted">“{asked}” isn't in my dictionary, so I'm guessing how it sounds from the spelling.</p>}
            <h3 style={{ marginTop: '1rem' }}>Sounds the same</h3>
            {res.same.length ? <WordChips words={res.same} /> : <p className="muted">None found.</p>}
            <h3>One sound away</h3>
            {res.near.length ? <WordChips words={res.near} /> : <p className="muted">None found.</p>}
          </>
        )}
      </div>
    </DrillPage>
  )
}

const WordChips = ({ words }: { words: string[] }) => (
  <div className="row">
    {words.slice(0, 80).map((w) => (
      <span key={w} className="chip">
        {w}
      </span>
    ))}
  </div>
)
