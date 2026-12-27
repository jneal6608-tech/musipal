import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { playDrum } from '../../audio/drums'
import { getAudioContext } from '../../audio/engine'
import { db } from '../../db/db'
import { Why } from '../../shell/lessons/Why'
import { recordResult } from '../../shell/progress/progress'
import { FeelingTags } from '../../shell/vault/FeelingTags'
import { addVaultItem } from '../../shell/vault/vault'
import { useSave } from '../../ui/useSave'
import { DrillPage } from '../../ui/DrillPage'
import { pick } from '../voice/patterns'

const MIN = 60_000
const LENGTH = 15 * MIN

/** Keep an exported loop, exactly as it is. */
function KeepLoop({ source, feelings = [], onKept }: { source: string; feelings?: string[]; onKept?: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [tags, setTags] = useState<string[]>(feelings)
  const [kept, setKept] = useState(false)
  const { save, saving, problem } = useSave()
  return (
    <div className="stack">
      <input
        type="file"
        accept="audio/*"
        aria-label="Your exported loop"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (!f) return
          setFile(f)
          setTitle(f.name.replace(/\.[^.]+$/, ''))
          setKept(false)
        }}
      />
      {file && (
        <div className="row">
          <input type="text" value={title} aria-label="Name" onChange={(e) => setTitle(e.target.value)} />
          <FeelingTags value={tags} onChange={setTags} />
          <button
            type="button"
            className="primary"
            disabled={kept || saving || !title.trim()}
            onClick={() =>
              save(async () => {
                await addVaultItem({ kind: 'loop', title, audio: file, fileName: file.name, feelings: tags, source })
                setKept(true)
                onKept?.()
              })
            }
          >
            {kept ? '✓ In your vault' : 'Save to vault'}
          </button>
        </div>
      )}
      {problem}
    </div>
  )
}

interface Timer {
  startedAt: number
  finishedAt?: number
}

export function FinishTimer() {
  const t = useLiveQuery(async () => ((await db.kv.get('finishTimer'))?.value as Timer | undefined) ?? null, [])
  const past = useLiveQuery(() => db.progress.where('skill').equals('finishing').toArray(), [], [])
  const [now, setNow] = useState(() => Date.now())
  const running = !!t && !t.finishedAt
  const left = t ? t.startedAt + LENGTH - now : LENGTH
  useEffect(() => {
    if (!running) return
    const i = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(i)
  }, [running])
  const up = running && left <= 0
  useEffect(() => {
    if (!up) return
    const c = getAudioContext()
    if (c.state === 'running') [0, 0.25, 0.5].forEach((d) => playDrum(c, 'perc', c.currentTime + d))
  }, [up])
  if (t === undefined) return null
  const put = (v: Timer | null) => (v ? db.kv.put({ key: 'finishTimer', value: v }) : db.kv.delete('finishTimer'))
  const used = t?.finishedAt ? t.finishedAt - t.startedAt : 0
  const clock = (ms: number) => `${Math.floor(Math.max(0, ms) / MIN)}:${String(Math.floor((Math.max(0, ms) % MIN) / 1000)).padStart(2, '0')}`

  return (
    <DrillPage
      room="studio"
      title="⏳ Finish timer"
      intro="15 minutes. One finished 8-bar loop. It doesn't have to be good. It has to be done."
      lesson={{
        id: 'studio.finish',
        title: 'Finishing is its own skill',
        steps: [
          {
            heading: 'Done beats perfect',
            body: <p>There's a well-known story about a pottery teacher who split a class: half were graded on quantity, half on one perfect pot. The best pots came from the quantity group. They'd had more practice at finishing.</p>,
          },
          {
            heading: 'A rough plan',
            body: (
              <ul>
                <li>Minutes 0 to 5: drums. Stop when your head nods.</li>
                <li>Minutes 5 to 10: bass and one other sound.</li>
                <li>Minutes 10 to 13: volumes.</li>
                <li>Minutes 13 to 15: export it. Exporting counts as finishing.</li>
              </ul>
            ),
          },
        ],
      }}
    >
      <div className="card" style={{ textAlign: 'center' }}>
        {t?.finishedAt ? (
          <>
            <p className="big-number">{used <= LENGTH ? `Done in ${clock(used)}` : `Done, ${clock(used - LENGTH)} over`}</p>
            <button type="button" className="primary" onClick={() => put({ startedAt: Date.now() })}>
              Go again
            </button>
          </>
        ) : (
          <>
            <p className="timer">{running ? (up ? '0:00' : clock(left)) : '15:00'}</p>
            {up && <p>Time. Export whatever you have, even if it's rough, then press finished.</p>}
            <div className="row" style={{ justifyContent: 'center' }}>
              {running ? (
                <>
                  <button
                    type="button"
                    className="primary"
                    onClick={async () => {
                      const end = Date.now()
                      await put({ ...t, finishedAt: end })
                      const mins = (end - t.startedAt) / MIN
                      await recordResult({ branch: 'production', skill: 'finishing', drill: 'finish timer', value: Math.round(mins * 10) / 10, unit: 'minutes', met: mins <= 15 })
                    }}
                  >
                    I finished it
                  </button>
                  <button type="button" onClick={() => put(null)}>
                    Stop
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    setNow(Date.now())
                    void getAudioContext().resume()
                    put({ startedAt: Date.now() })
                  }}
                >
                  Start the 15 minutes
                </button>
              )}
            </div>
            {running && <p className="small-text muted">Make it in the <Link to="/room/studio/lab">Production lab</Link> or in BandLab. The timer keeps running even if you close this page.</p>}
          </>
        )}
        {past.length > 0 && <p className="small-text muted">Loops finished inside the time so far: {past.filter((x) => x.met).length}</p>}
      </div>
      {t?.finishedAt && (
        <div className="card">
          <h3>Keep it?</h3>
          <KeepLoop source="Finish timer" />
        </div>
      )}
      <Why>Most beats die at 80%. Practising the ending on small loops makes it normal to finish the big ones.</Why>
    </DrillPage>
  )
}

const PROMPTS: [prompt: string, tag: string][] = [
  ['Make a loop that sounds like distance.', 'distance'],
  ['Make a loop that sounds like the last hour of a long drive.', 'tired'],
  ['Make a loop that sounds like waiting for a phone to ring.', 'waiting'],
  ['Make a loop that sounds like the first warm day of the year.', 'warm'],
  ['Make a loop that sounds like an empty swimming pool.', 'empty'],
  ['Make a loop that sounds like being early and nobody else is there yet.', 'alone'],
  ['Make a loop that sounds like rain you can hear but not see.', 'calm'],
  ['Make a loop that sounds like running up stairs two at a time.', 'rush'],
  ['Make a loop that sounds like a secret.', 'secret'],
  ['Make a loop that sounds like a room after the party.', 'after'],
  ['Make a loop that sounds like winning something small.', 'pride'],
  ['Make a loop that sounds like a lift stuck between floors.', 'stuck'],
  ['Make a loop that sounds like the colour orange.', 'orange'],
  ['Make a loop that sounds like snow under street lights.', 'quiet'],
  ['Make a loop that sounds like changing your mind.', 'doubt'],
  ['Make a loop that sounds like a very old photograph.', 'nostalgia'],
]

export function FeelingPrompts() {
  const [p, setP] = useState<(typeof PROMPTS)[number] | null>(null)
  return (
    <DrillPage
      room="studio"
      title="🎨 Feeling prompts"
      intro="A feeling to aim for. You decide everything about how it sounds."
      lesson={{
        id: 'studio.prompts',
        title: 'Turning a feeling into choices',
        steps: [
          {
            heading: 'Ask small questions',
            body: <p>An interior designer asked for "cosy" doesn't buy cosy. They choose a lamp, a colour, a rug. For any feeling, ask: fast or slow? Full or empty? Close or far away? Bright or dark?</p>,
          },
        ],
      }}
    >
      <div className="card">
        {p && <p className="big-number">{p[0]}</p>}
        <button type="button" className={p ? '' : 'primary'} onClick={() => setP(pick(PROMPTS.filter((x) => x !== p)))}>
          {p ? 'Another prompt' : 'Give me a prompt'}
        </button>
      </div>
      {p && (
        <div className="card">
          <h3>Made something?</h3>
          <p className="small-text">Make it in the <Link to="/room/studio/lab">Production lab</Link> (its Export tab can save straight to your vault) or in BandLab. Keep it with its feeling, so you can find it when a song needs it.</p>
          <KeepLoop key={p[0]} source={`Prompt: ${p[0]}`} feelings={[p[1]]} />
        </div>
      )}
      <Why>Starting from a feeling gives every choice a reason, which is easier than starting from silence.</Why>
    </DrillPage>
  )
}
