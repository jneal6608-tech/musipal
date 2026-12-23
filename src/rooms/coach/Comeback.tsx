import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { QUALITIES } from '../../audio/chords'
import { playDrum } from '../../audio/drums'
import { playNote } from '../../audio/instruments'
import { usePlayer, type Sound } from '../../audio/player'
import { db, type SpacedItem } from '../../db/db'
import { recordAttempt } from '../../shell/difficulty'
import { Term } from '../../shell/lessons/Term'
import { Why } from '../../shell/lessons/Why'
import { recordResult } from '../../shell/progress/progress'
import { DrillPage } from '../../ui/DrillPage'
import { GRIDS, makeBar, type GridKind } from '../booth/rhythm'
import { PLAY_TYPES } from '../booth/words/data'
import { randInt } from '../voice/patterns'
import { CARDS, choices, GAPS, GROUP_NAMES, nextRound, review, startCard, type Card } from './spaced'

interface Asked {
  card: Card
  /** New cards are introduced once before they are asked. */
  meet: boolean
  options: Card[]
  sound: Sound | null
}

function soundFor(card: Card): Sound | null {
  const root = randInt(55, 64)
  if (card.group === 'interval')
    return (c) => {
      const t = c.currentTime + 0.05
      const up = root + Number(card.key)
      const v = [playNote(c, 'keys', root, t, 0.7, 0.8, c.destination), playNote(c, 'keys', up, t + 0.75, 0.7, 0.8, c.destination), ...[root, up].map((m) => playNote(c, 'keys', m, t + 1.6, 1.2, 0.7, c.destination))]
      return () => v.forEach((x) => x.stop(c.currentTime))
    }
  if (card.group === 'chord')
    return (c) => {
      const v = QUALITIES.find((q) => q.suffix === card.key)!.steps.map((s) => playNote(c, 'keys', root + s, c.currentTime + 0.05, 1.8, 0.75, c.destination))
      return () => v.forEach((x) => x.stop(c.currentTime))
    }
  if (card.group === 'flow') {
    const bar = makeBar(card.key as GridKind)
    return (c) => {
      const g = c.createGain()
      g.connect(c.destination)
      const spb = 60 / 86
      const t = c.currentTime + 0.1
      for (let b = 0; b < 2; b++) {
        for (let k = 0; k < 4; k++) playDrum(c, 'kick', t + (b * 4 + k) * spb, 0.45, g)
        for (const p of bar) playDrum(c, 'rim', t + (b * 4 + p) * spb, 0.9, g)
      }
      return () => g.disconnect()
    }
  }
  return null
}
const plain = (card: Card): string =>
  card.group === 'chord'
    ? QUALITIES.find((q) => q.suffix === card.key)!.why
    : card.group === 'flow'
      ? GRIDS[card.key as GridKind].plain
      : card.group === 'wordplay'
        ? PLAY_TYPES.find((p) => p.id === card.key)!.why
        : `${card.key} small steps apart.`

export function Comeback() {
  const items = useLiveQuery(() => db.spaced.toArray(), [])
  const [now, setNow] = useState(() => Date.now())
  const p = usePlayer()
  const [queue, setQueue] = useState<Asked[] | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [tally, setTally] = useState({ right: 0, asked: 0 })
  if (!items) return null
  const round = nextRound(items, now)
  const cur = queue?.[0]

  const make = (card: Card, meet: boolean, known: Set<string>): Asked => ({ card, meet, options: choices(card, known), sound: soundFor(card) })
  function start() {
    const t = Date.now()
    setNow(t)
    const r = nextRound(items!, t)
    const known = new Set([...items!.map((i) => i.id), ...r.fresh.map((c) => c.id)])
    const q = [...r.due.map((c) => make(c, false, known)), ...r.fresh.map((c) => make(c, true, known)), ...r.fresh.map((c) => make(c, false, known))]
    setQueue(q)
    setPicked(null)
    setTally({ right: 0, asked: 0 })
    if (q[0]?.sound) p.play('q', q[0].sound)
  }
  function next() {
    const rest = queue!.slice(1)
    p.stop()
    setQueue(rest)
    setPicked(null)
    if (rest[0]?.sound) p.play('q', rest[0].sound)
    if (!rest.length) {
      setNow(Date.now())
      void recordAttempt('comeback', tally.right >= tally.asked * 0.8, 8)
    }
  }
  async function meet() {
    await db.spaced.put(startCard(cur!.card, Date.now()))
    next()
  }
  async function answer(c: Card) {
    if (picked || !cur) return
    setPicked(c.id)
    const ok = c.id === cur.card.id
    setTally({ right: tally.right + (ok ? 1 : 0), asked: tally.asked + 1 })
    const item: SpacedItem = (await db.spaced.get(cur.card.id)) ?? startCard(cur.card, Date.now())
    await db.spaced.put(review(item, ok, Date.now()))
    const g = cur.card.group
    if (g === 'interval' || g === 'chord') await recordResult({ branch: 'ear', skill: g === 'interval' ? 'intervals' : 'chord-quality', drill: 'comeback', value: ok ? 100 : 0, unit: '% correct', met: ok })
  }

  const type = cur?.card.group === 'wordplay' ? PLAY_TYPES.find((x) => x.id === cur.card.key)! : null
  const soonest = items.length ? Math.min(...items.map((i) => i.due)) : 0
  return (
    <DrillPage
      room="coach"
      title="🔁 Comeback cards"
      intro="Intervals, chord sounds, flow patterns and wordplay types come back just before you'd forget them."
      lesson={{
        id: 'coach.comeback',
        title: 'Forgetting on a schedule',
        steps: [
          {
            heading: 'Water it just before it wilts',
            body: (
              <p>
                A plant watered every hour drowns, and one watered never dries out. Memory is similar. With <Term id="spaced">spaced practice</Term>, each right answer
                pushes the next visit further away: {GAPS.join(', ')} days. A miss brings it back tomorrow.
              </p>
            ),
          },
        ],
      }}
    >
      <div className="card">
        {!cur ? (
          <>
            {queue && tally.asked > 0 && (
              <p>
                <span className="big-number">
                  {tally.right} of {tally.asked}
                </span>{' '}
                right.
              </p>
            )}
            {round.due.length + round.fresh.length > 0 ? (
              <>
                <p>
                  {round.due.length} due{round.fresh.length > 0 && `, ${round.fresh.length} new to meet`}.
                </p>
                <button type="button" className="primary" onClick={start}>
                  {queue ? 'Another round' : 'Start'}
                </button>
              </>
            ) : (
              <p>Nothing is due. The next card comes back {new Date(soonest).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}.</p>
            )}
          </>
        ) : (
          <>
            <div className="row">
              <span className="pill">{GROUP_NAMES[cur.card.group]}</span>
              {cur.meet && <span className="pill">New</span>}
              <span className="muted small-text">{queue!.length} left</span>
              {cur.sound && (
                <button type="button" onClick={() => p.play('q', cur.sound!)}>
                  ▶ Hear it {cur.meet ? '' : 'again'}
                </button>
              )}
            </div>
            {type && <blockquote className="nb-example">{type.example}</blockquote>}
            {cur.meet ? (
              <>
                <p className="big-number">{cur.card.label}</p>
                <p>{type ? `${type.plain} ${type.why}` : plain(cur.card)}</p>
                <button type="button" className="primary" onClick={meet}>
                  Got it
                </button>
              </>
            ) : (
              <>
                <div className="choices">
                  {cur.options.map((o) => (
                    <button key={o.id} type="button" disabled={!!picked} className={!picked ? '' : o.id === cur.card.id ? 'right' : o.id === picked ? 'wrong' : ''} onClick={() => answer(o)}>
                      {o.label}
                    </button>
                  ))}
                </div>
                {picked && (
                  <>
                    <p className={picked === cur.card.id ? 'good' : ''}>{picked === cur.card.id ? '✓ Yes.' : `It was: ${cur.card.label}. It comes back tomorrow.`}</p>
                    <p className="small-text">{plain(cur.card)}</p>
                    <button type="button" className="primary" onClick={next}>
                      {queue!.length > 1 ? 'Next' : 'Finish'}
                    </button>
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>
      <p className="small-text muted">
        {items.length} of {CARDS.length} cards met. {items.filter((i) => i.box >= 4).length} are resting for two weeks or more.
      </p>
      <Why>Practising something the moment before it fades makes it stick far better than repeating it ten times in one evening.</Why>
    </DrillPage>
  )
}
