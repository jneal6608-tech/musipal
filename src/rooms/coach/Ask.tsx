import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { db } from '../../db/db'
import { Why } from '../../shell/lessons/Why'
import { DrillPage } from '../../ui/DrillPage'
import { SKILL_DRILLS } from './plan'
import { coachPrompt } from './prompt'

const IDEAS = [
  'What is a pocket, and how do I feel it?',
  'How does a double meaning work, step by step?',
  'What is the difference between a rhyme scheme and a flow?',
  'Why does a minor chord sound sadder than a major one?',
  'What does EQ do, and when would I use it?',
  'How should I breathe when a bar has no gaps?',
]

/** The newest measured result of each skill, as plain facts. No words, drafts or vault items. */
function useNumbers(): string[] {
  return useLiveQuery(
    async () => {
      const ev = await db.progress.orderBy('at').reverse().limit(300).toArray()
      return SKILL_DRILLS.flatMap((d) => {
        const mine = ev.filter((e) => e.branch === d.branch && e.skill === d.skill).slice(0, 10)
        return mine.length ? [`${d.skillName}: latest ${mine[0].value} ${mine[0].unit}, target met in ${mine.filter((e) => e.met).length} of the last ${mine.length} tries`] : []
      })
    },
    [],
    [] as string[],
  )
}

export function Ask() {
  const [params] = useSearchParams()
  const about = params.get('about')
  const [q, setQ] = useState(params.get('q') ?? (about ? `Can you explain what “${about}” trains and how to get better at it?` : ''))
  const [simple, setSimple] = useState(true)
  const [withNumbers, setWithNumbers] = useState(true)
  const [copied, setCopied] = useState('')
  const numbers = useNumbers()
  const text = useMemo(() => coachPrompt({ question: q, numbers: withNumbers ? numbers : [], simple }), [q, numbers, withNumbers, simple])

  return (
    <DrillPage
      room="coach"
      title="💬 Ask the Coach"
      intro="Ask how anything works. MusicPal writes the full question for you, and you paste it into Claude."
      lesson={{
        id: 'coach.ask',
        title: 'What the Coach will and won’t do',
        steps: [
          {
            heading: 'A teacher, not a ghostwriter',
            body: (
              <>
                <p>A driving instructor explains the clutch but never takes the wheel. Every question you copy carries your rules with it:</p>
                <ul>
                  <li>It explains and gives examples about unrelated subjects.</li>
                  <li>It never writes or improves your lines, melodies or beats.</li>
                  <li>It never grades your style.</li>
                </ul>
              </>
            ),
          },
          {
            heading: 'What gets shared',
            body: <p>Only what you see in the box, and only when you paste it. MusicPal never adds your drafts, vault or recordings.</p>,
          },
        ],
      }}
    >
      <div className="card">
        <label className="stack">
          Your question
          <textarea
            rows={3}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setCopied('')
            }}
            placeholder="How do I…? What is…? Why does…?"
          />
        </label>
        <div className="row" style={{ marginTop: '0.6rem' }}>
          {IDEAS.map((i) => (
            <button
              key={i}
              type="button"
              className="small"
              onClick={() => {
                setQ(i)
                setCopied('')
              }}
            >
              {i}
            </button>
          ))}
        </div>
        <div className="row" style={{ marginTop: '0.75rem' }}>
          <label>
            <input type="checkbox" checked={simple} onChange={(e) => setSimple(e.target.checked)} /> Explain like I'm new
          </label>
          <label>
            <input type="checkbox" checked={withNumbers} onChange={(e) => setWithNumbers(e.target.checked)} /> Include my drill measurements ({numbers.length})
          </label>
        </div>
        <div className="row" style={{ marginTop: '0.75rem' }}>
          <button
            type="button"
            className="primary"
            disabled={!q.trim()}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text)
                setCopied('✓ Copied. Now open Claude and paste it with Ctrl+V.')
              } catch {
                setCopied("Chrome didn't allow copying. Select the text below and press Ctrl+C.")
              }
            }}
          >
            Copy my question
          </button>
          <a href="https://claude.ai/new" target="_blank" rel="noreferrer">
            Open Claude in a new tab ↗
          </a>
          {copied && <span className="small-text">{copied}</span>}
        </div>
        <details style={{ marginTop: '0.75rem' }}>
          <summary>See exactly what gets copied</summary>
          <pre className="prompt-text">{text}</pre>
        </details>
      </div>
      <Why>Asking “why does that work?” about things you like is one of the quickest ways to learn. The answer is yours to use however you want.</Why>
    </DrillPage>
  )
}
