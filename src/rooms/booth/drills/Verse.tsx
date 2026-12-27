import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, type Take } from '../../../db/db'
import { Term } from '../../../shell/lessons/Term'
import { Why } from '../../../shell/lessons/Why'
import { StoredAudio } from '../../../shell/recorder/BlobAudio'
import { DrillPage } from '../../../ui/DrillPage'
import { leanText, LensPanels } from '../lenses'
import { BeatLight, BeatPicker, CalGate, FlowMap, SessionActions, useSetup } from '../parts'
import { perBar, pocket } from '../rhythm'
import { flowOf, useSession, type SessionResult } from '../session'

const PURPLE = 'var(--accent)'

/** Record over a beat, see the flow map, and compare with an earlier take (a "ghost"). */
function VerseRecorder({ ghostFirst }: { ghostFirst: boolean }) {
  const [setup, setSetup] = useSetup([2, 4, 8, 12, 16])
  const s = useSession()
  const [r, setR] = useState<SessionResult | null>(null)
  const [ghostId, setGhostId] = useState<number | 'auto' | 'none'>(ghostFirst ? 'auto' : 'none')
  const takes = useLiveQuery(
    async () => (await db.takes.where('drill').equals('verse').reverse().sortBy('createdAt')).filter((t) => flowOf(t)),
    [],
    [] as Take[],
  )
  // "Best" can only mean something measurable: the tightest timing spread.
  const best = takes.filter((t) => t.bpm === setup.bpm && flowOf(t)!.spread !== undefined).sort((a, b) => flowOf(a)!.spread! - flowOf(b)!.spread!)[0]
  const ghost = ghostId === 'none' ? undefined : ghostId === 'auto' ? best : takes.find((t) => t.id === ghostId)
  const g = ghost ? flowOf(ghost)! : null
  const busy = s.phase !== 'idle'
  const p = r ? pocket(r.onsets, r.bpm) : null
  const bars = busy ? setup.bars : (r?.bars ?? setup.bars)

  return (
    <CalGate>
      <div className="card">
        <BeatPicker setup={setup} onChange={setSetup} bars={[2, 4, 8, 12, 16]} disabled={busy} />
        <div className="row" style={{ marginTop: '0.75rem' }}>
          <label>
            <Term id="ghost-take">Ghost</Term>
            <select value={ghostId} disabled={busy} onChange={(e) => setGhostId(e.target.value === 'auto' || e.target.value === 'none' ? e.target.value : Number(e.target.value))}>
              <option value="none">Off</option>
              <option value="auto">Tightest take at {setup.bpm} BPM</option>
              {takes.slice(0, 30).map((t) => (
                <option key={t.id} value={t.id}>
                  {new Date(t.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} · {t.bpm} BPM
                </option>
              ))}
            </select>
          </label>
          {ghostId === 'auto' && !best && <span className="muted small-text">No saved verse at this tempo yet. Record one, save it, and it becomes your ghost.</span>}
        </div>
        <div className="row" style={{ marginTop: '0.75rem' }}>
          {busy ? (
            <button type="button" onClick={s.finish} disabled={s.phase !== 'rec'}>
              ■ Finish
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              onClick={async () => {
                const x = await s.run(setup)
                if (x) setR(x)
              }}
            >
              ● Record
            </button>
          )}
          <BeatLight getBeat={s.getBeat} active={busy} />
        </div>
        {s.error && <p className="bad">{s.error}</p>}
        <FlowMap
          bars={bars}
          bpm={r?.bpm}
          getBeat={s.getBeat}
          live={busy}
          showPocket={!g}
          layers={[
            { onsets: busy ? [] : (r?.onsets ?? []), color: 'var(--accent-2)', label: g && r && !busy ? 'this take' : undefined },
            ...(g ? [{ onsets: g.onsets.filter((o) => o < bars * 4), color: PURPLE, opacity: 0.45, label: 'ghost' }] : []),
          ]}
        />
        {r && !busy && (
          <>
            {r.onsets.length === 0 && <p className="warn">I didn't hear any words. Check your mic level on the Microphone page.</p>}
            <SessionActions
              r={r}
              drill="verse"
              spread={p && p.offsets.length ? Math.round(p.spread * 10) / 10 : undefined}
              results={p && p.offsets.length ? { syllables: r.onsets.length, 'lean ms': Math.round(p.lean), 'spread ms': Math.round(p.spread) } : undefined}
            />
            {g && ghost && p && (
              <table style={{ marginTop: '0.9rem' }}>
                <thead>
                  <tr>
                    <th />
                    <th>This take</th>
                    <th>Ghost</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Syllables in each bar</td>
                    <td>{perBar(r.onsets, r.bars).join(' · ')}</td>
                    <td>{perBar(g.onsets, g.bars).join(' · ')}</td>
                  </tr>
                  <tr>
                    <td>Where you sit</td>
                    <td>{leanText(p.lean)}</td>
                    <td>{leanText(pocket(g.onsets, ghost.bpm ?? 90).lean)}</td>
                  </tr>
                  <tr>
                    <td>Spread</td>
                    <td>{Math.round(p.spread)} ms</td>
                    <td>{Math.round(pocket(g.onsets, ghost.bpm ?? 90).spread)} ms</td>
                  </tr>
                  <tr>
                    <td>Listen</td>
                    <td className="muted">use the buttons above</td>
                    <td>
                      <StoredAudio audioId={ghost.audioId} />
                    </td>
                  </tr>
                </tbody>
              </table>
            )}
            <LensPanels r={r} />
          </>
        )}
      </div>
      <Why>
        The flow map turns a verse into something you can look at. Each dot is a <Term id="onset">syllable starting</Term>, placed exactly where it landed.
      </Why>
    </CalGate>
  )
}

const FLOWMAP_LESSON = {
  id: 'booth.flowmap',
  title: 'Reading a flow map',
  steps: [
    {
      heading: 'One row is one bar',
      body: (
        <p>
          A <Term id="bar">bar</Term> is four <Term id="beat">beats</Term>. Each beat splits into 4 small slots, so a bar has 16, like an egg carton with 16 cups.
          Tall lines are the beats you nod to.
        </p>
      ),
    },
    {
      heading: 'Dots are your syllables',
      body: <p>Lots of dots means busy. Empty slots are rests. Record two takes of the same words and compare the shapes: that shape is your flow.</p>,
    },
  ],
}

export function Verse() {
  return (
    <DrillPage room="booth" title="🎙️ Record over a beat" intro="Rap anything over a beat. See every syllable on the flow map, and switch on lenses if you want more detail." mic headphones lesson={FLOWMAP_LESSON}>
      <VerseRecorder ghostFirst={false} />
    </DrillPage>
  )
}

export function GhostTakes() {
  return (
    <DrillPage
      room="booth"
      title="👻 Ghost takes"
      intro="Race your own best take. It shows as faint dots on the flow map while you record."
      mic
      headphones
      lesson={{
        id: 'booth.ghost',
        title: 'Racing yourself',
        steps: [
          {
            heading: 'Same words, one more time',
            body: (
              <p>
                Record a verse in this room and save it. Next time, that take shows as a faint "ghost". Like a runner chasing their own best lap, you only
                compete with yourself.
              </p>
            ),
          },
          {
            heading: 'What "best" means here',
            body: <p>MusicPal can't judge which take is better, and never will. "Tightest" only means the timing was most even. You can pick any other take as the ghost.</p>,
          },
        ],
      }}
    >
      <VerseRecorder ghostFirst />
    </DrillPage>
  )
}
