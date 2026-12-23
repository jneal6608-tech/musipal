import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { roomLabel } from '../../app/rooms'
import { db, type Take } from '../../db/db'
import { Why } from '../../shell/lessons/Why'
import { StoredAudio } from '../../shell/recorder/BlobAudio'
import { DrillPage } from '../../ui/DrillPage'
import { useMonthly } from './useMonthly'

const date = (t: Take) => new Date(t.createdAt).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })

export function ThenNow() {
  const takes = useLiveQuery(() => db.takes.orderBy('createdAt').toArray(), [])
  const monthly = useMonthly()
  const [open, setOpen] = useState<string | null>(null)
  const pairs = useMemo(() => {
    const m = new Map<string, Take[]>()
    for (const t of takes ?? []) m.set(`${t.room}/${t.drill}`, [...(m.get(`${t.room}/${t.drill}`) ?? []), t])
    return [...m]
      .filter(([, l]) => l.length > 1)
      .map(([key, l]) => ({ key, first: l[0], last: l[l.length - 1], count: l.length }))
      .sort((a, b) => b.last.createdAt - b.first.createdAt - (a.last.createdAt - a.first.createdAt))
  }, [takes])
  if (!takes) return null
  const sel = pairs.find((p) => p.key === open) ?? pairs[0]

  return (
    <DrillPage
      room="coach"
      title="📼 Then vs now"
      intro="Your first take next to your newest one, for the same drill."
      lesson={{
        id: 'coach.thennow',
        title: 'You can’t see grass grow',
        steps: [
          {
            heading: 'Look back once a month',
            body: <p>Day to day, a garden looks the same. Compare two photos from different months and it's a different place. Listening back to your own first take works like that.</p>,
          },
        ],
      }}
    >
      {!sel ? (
        <div className="empty">Save two takes of the same drill and they'll show up here side by side.</div>
      ) : (
        <>
          <div className="card">
            <div className="row">
              {pairs.map((p) => (
                <button key={p.key} type="button" className={`small ${p === sel ? 'primary' : ''}`} onClick={() => setOpen(p.key)}>
                  {p.first.drill} <span className="muted">{p.count}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="then-now" key={sel.key}>
            {([['Then', sel.first], ['Now', sel.last]] as const).map(([label, t]) => (
              <div key={label} className="card">
                <h3>{label}</h3>
                <p className="muted small-text">
                  {date(t)} · {roomLabel(t.room)}
                  {t.bpm && ` · ${t.bpm} BPM`}
                </p>
                <StoredAudio audioId={t.audioId} />
                {t.results && (
                  <ul className="small-text">
                    {Object.entries(t.results).map(([k, v]) => (
                      <li key={k}>
                        {k}: {String(v)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
          <p>What do you hear that's different? Say it out loud, or write it in a draft. MusicPal won't tell you which one is better.</p>
          {monthly.due && (
            <button type="button" className="primary" onClick={monthly.done}>
              Done for this month
            </button>
          )}
        </>
      )}
      <Why>Progress is slow enough to be invisible from the inside. Hearing the distance is what keeps people going.</Why>
    </DrillPage>
  )
}
