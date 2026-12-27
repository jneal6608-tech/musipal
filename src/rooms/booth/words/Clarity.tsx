import { useState } from 'react'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { logDrill } from '../../../shell/progress/logDrill'
import { DrillPage } from '../../../ui/DrillPage'
import { compareLyrics, type ClarityWord } from '../../../words/clarity'
import { useTranscriber } from '../../../words/asr'
import { BeatLight, BeatPicker, SessionActions, useSetup } from '../parts'
import { useSession, type SessionResult } from '../session'
import { AsrBox, SchemeView, TakePicker, useWordBook } from './parts'

export function Clarity() {
  const [setup, setSetup] = useSetup([2, 4, 8, 16])
  const { book } = useWordBook()
  const s = useSession()
  const t = useTranscriber()
  const [lyrics, setLyrics] = useState('')
  const [r, setR] = useState<SessionResult | null>(null)
  const [res, setRes] = useState<{ words: ClarityWord[]; ratio: number; heard: string } | null>(null)
  const busy = s.phase !== 'idle' || t.phase !== 'idle'

  async function check(samples: Float32Array, rate: number) {
    setRes(null)
    const h = await t.run(samples, rate)
    if (!h) return
    const c = compareLyrics(book, lyrics, h.text)
    setRes({ ...c, heard: h.text })
    await logDrill({ drill: 'clarity', branch: 'wordplay', skill: 'clarity', value: c.ratio * 100, unit: '% words heard', met: c.ratio >= 0.8, score: c.ratio * 100 })
  }

  return (
    <DrillPage
      room="booth"
      title="🔎 Clarity test"
      intro="Type your words, rap them, and see which ones a listener that has never heard them could make out."
      mic
      headphones
      lesson={{
        id: 'booth.clarity',
        title: 'Being understood the first time',
        steps: [
          {
            heading: 'Crisp edges',
            body: (
              <p>
                Most lost words lose their <strong>last</strong> sound: "last bus" becomes "lass bus". Airport announcers push the ends of words, not the volume. Try
                saying your line slowly with every final T, D and K popping, then bring back the speed.
              </p>
            ),
          },
          {
            heading: 'What this test can and can’t tell you',
            body: (
              <p>
                The <Term id="transcriber">listener</Term> is a computer. It struggles with slang, names and accents, so a missed word is a hint, not a mistake. If you
                meant to blur it, blur it.
              </p>
            ),
          },
        ],
      }}
    >
      <div className="card">
        <label className="stack">
          The words you'll say (yours, exactly as you'll say them)
          <textarea rows={5} value={lyrics} onChange={(e) => setLyrics(e.target.value)} disabled={busy} />
        </label>
        <div style={{ marginTop: '0.75rem' }}>
          <BeatPicker setup={setup} onChange={setSetup} bars={[2, 4, 8, 16]} disabled={busy} />
        </div>
        <div className="row" style={{ marginTop: '0.75rem' }}>
          {s.phase === 'idle' ? (
            <button
              type="button"
              className="primary"
              disabled={busy || !lyrics.trim()}
              onClick={async () => {
                setRes(null)
                const x = await s.run(setup)
                if (!x) return
                setR(x)
                await check(x.voice, x.sampleRate)
              }}
            >
              ● Record and check
            </button>
          ) : (
            <button type="button" disabled={s.phase !== 'rec'} onClick={s.finish}>
              ■ Finish
            </button>
          )}
          <BeatLight getBeat={s.getBeat} active={s.phase !== 'idle'} />
          {s.phase === 'idle' && (
            <TakePicker
              disabled={busy || !lyrics.trim()}
              onPick={(_, samples, rate) => {
                setR(null)
                check(samples, rate)
              }}
            />
          )}
        </div>
        {!lyrics.trim() && <p className="small-text muted">Type your words first, so there is something to compare with.</p>}
        <AsrBox t={t} />
        {s.error && <p className="bad">{s.error}</p>}
        {res && (
          <div className="lens-panel">
            <p>
              <span className="big-number">
                {res.words.filter((w) => w.ok).length} of {res.words.length}
              </span>{' '}
              words came through
            </p>
            <p className="clarity">
              {res.words.map((w, i) => (
                <span key={i}>
                  <span className={w.ok ? '' : 'missed'} title={w.heard ? `Heard: ${w.heard}` : undefined}>
                    {w.word}
                    {w.heard && <small> (heard “{w.heard}”)</small>}
                  </span>{' '}
                </span>
              ))}
            </p>
            <details>
              <summary>Everything it heard</summary>
              <p>{res.heard || 'Nothing.'}</p>
            </details>
          </div>
        )}
        {r && !busy && (
          <div style={{ marginTop: '0.6rem' }}>
            <SessionActions r={r} drill="clarity" results={res ? { 'words heard %': Math.round(res.ratio * 100) } : undefined} />
            {!res && (
              <button type="button" style={{ marginTop: '0.6rem' }} disabled={!lyrics.trim()} onClick={() => check(r.voice, r.sampleRate)}>
                Check this recording again
              </button>
            )}
          </div>
        )}
      </div>
      <Why>A listener gets one pass at your words. Knowing which ones blur lets you decide whether to sharpen them.</Why>
    </DrillPage>
  )
}

export function RhymeScheme() {
  const t = useTranscriber()
  const [text, setText] = useState('')
  const busy = t.phase !== 'idle'
  return (
    <DrillPage
      room="booth"
      title="🌈 Rhyme scheme"
      intro="Paste your own bars and see the rhymes you built, coloured by sound."
      lesson={{
        id: 'booth.scheme',
        title: 'Rhyme is about vowels',
        steps: [
          {
            heading: 'Listen to the middle, not the spelling',
            body: (
              <p>
                "Blue", "shoe" and "through" look different and rhyme perfectly. "Cough" and "though" look alike and don't. The ear follows the{' '}
                <Term id="vowel-sound">vowel sound</Term>.
              </p>
            ),
          },
          {
            heading: 'Three places to rhyme',
            body: (
              <p>
                At the end of lines, <Term id="internal-rhyme">inside</Term> lines, and across several syllables in a row, called a <Term id="multi">multi</Term>.
                "Baking bread" and "shaking heads" match on three syllables.
              </p>
            ),
          },
        ],
      }}
    >
      <div className="card">
        <label className="stack">
          Your bars, one per line
          <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} disabled={busy} />
        </label>
        <div className="row" style={{ marginTop: '0.6rem' }}>
          <TakePicker
            disabled={busy}
            onPick={async (_, samples, rate) => {
              const h = await t.run(samples, rate)
              if (h) setText((x) => (x.trim() ? `${x}\n${h.text}` : h.text))
            }}
          />
          <span className="small-text muted">The listener writes down what you said. Fix anything it misheard and add line breaks.</span>
        </div>
        <AsrBox t={t} />
      </div>
      {text.trim() && (
        <div className="card">
          <SchemeView text={text} />
        </div>
      )}
      <Why>Seeing the pattern shows you habits you can't hear, such as only ever rhyming at the end, or leaning on one vowel.</Why>
    </DrillPage>
  )
}
