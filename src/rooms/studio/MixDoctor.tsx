import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState, type ReactNode } from 'react'
import { getAudioContext } from '../../audio/engine'
import { balance, bandPower, BANDS, clipping, loudness } from '../../audio/mix'
import { usePlayer, type Sound } from '../../audio/player'
import { mono } from '../../audio/tempo'
import { db, getBlob } from '../../db/db'
import { Term } from '../../shell/lessons/Term'
import { Why } from '../../shell/lessons/Why'
import { DrillPage } from '../../ui/DrillPage'

interface Report {
  name: string
  buf: AudioBuffer
  lufs: number
  peakDb: number
  spots: number[]
  balance: number[]
  /** Share of energy in each band, for up to 16 stretches of the file. */
  sections: { from: number; to: number; share: number[] }[]
}

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const share = (p: number[]) => {
  const all = p.reduce((a, b) => a + b, 0) || 1
  return p.map((x) => x / all)
}

export function analyse(buf: AudioBuffer, name: string): Report {
  const ch = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i))
  const slices = bandPower(mono(buf), buf.sampleRate)
  const n = Math.min(16, Math.max(1, Math.floor(buf.duration / 4)))
  const per = slices.length / n
  const sections = Array.from({ length: n }, (_, i) => {
    const part = slices.slice(Math.floor(i * per), Math.floor((i + 1) * per))
    return { from: (i * buf.duration) / n, to: ((i + 1) * buf.duration) / n, share: share(BANDS.map((_, b) => part.reduce((a, s) => a + s[b], 0))) }
  })
  return { name, buf, lufs: loudness(ch, buf.sampleRate), ...clipping(ch, buf.sampleRate), balance: balance(slices), sections }
}

/** Play only one range of the file, so you can hear what lives there. */
const solo =
  (buf: AudioBuffer, band: (typeof BANDS)[number] | null, from = 0): Sound =>
  (c) => {
    const s = c.createBufferSource()
    s.buffer = buf
    let n: AudioNode = s
    if (band)
      for (const [type, f] of [['highpass', band.from], ['lowpass', band.to]] as const)
        for (let k = 0; k < 2; k++) {
          const q = c.createBiquadFilter()
          q.type = type
          q.frequency.value = f
          n = n.connect(q)
        }
    n.connect(c.destination)
    s.start(c.currentTime, from)
    return () => s.stop()
  }

export function MixDoctor() {
  const [r, setR] = useState<Report | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const p = usePlayer()

  const vault = useLiveQuery(() => db.vault.where('kind').equals('loop').reverse().toArray(), [], [])
  async function open(f: Blob, name: string) {
    setBusy(true)
    setErr('')
    setR(null)
    p.stop()
    try {
      const buf = await getAudioContext().decodeAudioData(await f.arrayBuffer())
      // Let "Measuring…" appear before the heavy part starts.
      await new Promise((ok) => setTimeout(ok, 30))
      setR(analyse(buf, name))
    } catch {
      setErr("Chrome couldn't open that file. Export it from BandLab as WAV or MP3 and try again.")
    }
    setBusy(false)
  }

  return (
    <DrillPage
      room="studio"
      title="🩺 Mix doctor"
      intro="Give it a finished beat and it measures what's there. It never changes your beat, and it can't tell you whether it's good."
      lesson={{
        id: 'studio.mix',
        title: 'What a mix is',
        steps: [
          {
            heading: 'Fitting people in a photo',
            body: (
              <p>
                <Term id="mix">Mixing</Term> is like arranging a group photo. Everyone should be visible. If two tall people stand in the same spot, one hides the other.
                Sounds do that too when they share the same range.
              </p>
            ),
          },
          {
            heading: 'Numbers are clues',
            body: <p>A thermometer can tell you it's 30 degrees. It can't tell you whether that's a nice day. These measurements work the same way: you decide what they mean for your beat.</p>,
          },
        ],
      }}
    >
      <div className="card">
        <label className="stack">
          A beat you exported (WAV or MP3). It stays on this Chromebook.
          <input type="file" accept="audio/*" disabled={busy} onChange={(e) => e.target.files?.[0] && open(e.target.files[0], e.target.files[0].name)} />
        </label>
        {vault.length > 0 && (
          <label>
            Or from your vault{' '}
            <select
              value=""
              disabled={busy}
              onChange={async (e) => {
                const v = vault.find((x) => x.id === Number(e.target.value))
                const b = v?.audioId ? await getBlob(v.audioId) : undefined
                if (v && b) void open(b, v.title)
              }}
            >
              <option value="">Pick a loop…</option>
              {vault.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {busy && <p className="muted">Measuring…</p>}
        {err && <p className="bad">{err}</p>}
      </div>
      {r && <Results r={r} p={p} />}
      <Why>Speakers, rooms and tired ears all play tricks. Measurements give you a second opinion that never gets tired.</Why>
    </DrillPage>
  )
}

function Results({ r, p }: { r: Report; p: ReturnType<typeof usePlayer> }) {
  const findings = useMemo(() => {
    const out: { title: string; what: ReactNode; hear: string }[] = []
    const s = share(r.balance.map((d) => 10 ** (d / 10)))
    const low = s[0] + s[1]
    const highs = s[4] + s[5]
    if (r.spots.length)
      out.push({
        title: `Clipping in ${r.spots.length} ${r.spots.length === 1 ? 'spot' : 'spots'}`,
        what: (
          <>
            The sound hits the ceiling and gets cut flat, first at {time(r.spots[0])}. That's <Term id="clipping">clipping</Term>. Some producers do it on purpose for a
            gritty sound.
          </>
        ),
        hear: 'Listen for a crackle or fuzz on the loudest kicks. Lowering the track volumes before exporting gives the peaks room.',
      })
    if (r.lufs > -9)
      out.push({ title: 'Very loud', what: <>At {r.lufs.toFixed(1)} LUFS this is louder than streaming services play music (around −14), so they will turn it down.</>, hear: 'Compare it with a song you like at the same volume knob. If the drums feel flatter than theirs, loudness is the usual reason.' })
    if (r.lufs < -22 && Number.isFinite(r.lufs)) out.push({ title: 'Quite quiet', what: <>At {r.lufs.toFixed(1)} LUFS it will sound small next to other songs until it's turned up.</>, hear: 'Play it straight after another song without touching the volume.' })
    if (low > 0.93)
      out.push({ title: 'Heavy low end', what: <>{Math.round(low * 100)}% of the energy is below 250 Hz. Low sounds always carry most of the energy in bass-driven music, but here almost nothing is left for the rest.</>, hear: 'Play it on your Chromebook speakers, which have almost no bass. Does the beat nearly vanish?' })
    if (low < 0.45) out.push({ title: 'Light low end', what: <>Only {Math.round(low * 100)}% of the energy is below 250 Hz.</>, hear: 'On headphones, can you feel the kick, or only hear its click?' })
    if (s[2] > 0.3)
      out.push({ title: 'Crowded low mids', what: <>{Math.round(s[2] * 100)}% of the energy sits between 250 and 800 Hz, where many instruments overlap. A lot there is often called <Term id="mud">mud</Term>.</>, hear: 'Solo the low mids below. If several instruments blur into one, they are sharing the same spot.' })
    if (highs < 0.002) out.push({ title: 'Few highs', what: <>There is very little above 2,500 Hz.</>, hear: 'Does it sound as if a blanket is over the speaker? Hi-hats and bright sounds live up there.' })
    if (highs > 0.15) out.push({ title: 'Strong highs', what: <>{Math.round(highs * 100)}% of the energy is above 2,500 Hz, which is a lot for the top end.</>, hear: 'Listen for two minutes at normal volume. Do your ears get tired?' })
    // Sections where one range above the bass takes over.
    const crowded = r.sections.flatMap((x) => {
      const up = x.share.slice(2)
      const all = up.reduce((a, b) => a + b, 0)
      const top = Math.max(...up)
      return all > 0.03 && top / all > 0.8 ? [{ from: x.from, band: BANDS[up.indexOf(top) + 2].name }] : []
    })
    if (crowded.length && crowded.length < r.sections.length)
      out.push({ title: 'Some sections lean on one range', what: <>{crowded.slice(0, 4).map((c) => `${time(c.from)} (${c.band.toLowerCase()})`).join(', ')}. Above the bass, most of the sound sits in that one range there.</>, hear: 'Jump to those spots. Are several parts playing at the same height?' })
    return out
  }, [r])

  return (
    <>
      <div className="card">
        <h3>{r.name}</h3>
        <div className="row stats-row">
          <span>
            <strong>{Number.isFinite(r.lufs) ? r.lufs.toFixed(1) : 'silent'}</strong> <Term id="lufs">LUFS</Term>
            <small className="muted"> average loudness</small>
          </span>
          <span>
            <strong>{r.peakDb.toFixed(1)}</strong> <Term id="decibel">dB</Term>
            <small className="muted"> loudest peak (0 is the ceiling)</small>
          </span>
          <span>
            <strong>{time(r.buf.duration)}</strong>
            <small className="muted"> long</small>
          </span>
        </div>
        <h3 style={{ marginTop: '1rem' }}>Where the energy is</h3>
        <p className="small-text muted">Press a range to hear only that part of your beat.</p>
        <div className="bands">
          {BANDS.map((b, i) => (
            <button key={b.id} type="button" className={`band ${p.playing === b.id ? 'on' : ''}`} onClick={() => (p.playing === b.id ? p.stop() : p.play(b.id, solo(r.buf, b)))}>
              <span className="band-bar" style={{ height: `${Math.max(3, ((r.balance[i] + 40) / 40) * 100)}%` }} />
              <span className="small-text">
                {b.name}
                <br />
                <small className="muted">
                  {b.from >= 1000 ? `${b.from / 1000}k` : b.from} to {b.to >= 1000 ? `${b.to / 1000}k` : b.to} Hz
                </small>
              </span>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => (p.playing === 'full' ? p.stop() : p.play('full', solo(r.buf, null)))}>
          {p.playing === 'full' ? '■ Stop' : '▶ Whole beat'}
        </button>
        {r.sections.length > 2 && (
          <>
            <h3 style={{ marginTop: '1rem' }}>Through the song</h3>
            <div className="heat" style={{ gridTemplateColumns: `5.5rem repeat(${r.sections.length}, 1fr)` }}>
              {[...BANDS].reverse().map((b) => {
                const i = BANDS.indexOf(b)
                const max = Math.max(...r.sections.map((x) => x.share[i])) || 1
                return [
                  <span key={b.id} className="small-text muted">
                    {b.name}
                  </span>,
                  ...r.sections.map((x, k) => (
                    <button key={`${b.id}${k}`} type="button" aria-label={`${b.name} at ${time(x.from)}`} title={`${b.name}, ${time(x.from)}`} style={{ opacity: 0.12 + 0.88 * (x.share[i] / max) }} onClick={() => p.play('full', solo(r.buf, null, x.from))} />
                  )),
                ]
              })}
            </div>
            <p className="small-text muted">Left to right is time. Brighter = more of that range than elsewhere in the song. Press a box to play from there.</p>
          </>
        )}
      </div>
      <div className="card">
        <h3>What stands out</h3>
        {findings.length === 0 && <p>Nothing unusual in the numbers: no clipping, an everyday loudness and energy spread across the ranges.</p>}
        {findings.map((f) => (
          <div key={f.title} className="finding">
            <strong>{f.title}</strong>
            <p>{f.what}</p>
            <p className="small-text muted">👂 How to hear it: {f.hear}</p>
          </div>
        ))}
      </div>
    </>
  )
}
