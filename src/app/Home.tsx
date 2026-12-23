import { Link } from 'react-router'
import { Lesson } from '../shell/lessons/Lesson'
import { Term } from '../shell/lessons/Term'
import { useCalibration } from '../shell/latency/latencyStore'
import { useMicPermission } from '../shell/mic/micPermission'
import { isInstalled, useInstallPrompt } from './pwa'
import { ROOMS } from './rooms'
import './home.css'

export function Home() {
  const mic = useMicPermission()
  const cal = useCalibration()
  const { install, installed } = useInstallPrompt()
  const appInstalled = installed || isInstalled()

  const steps = [
    { done: mic.state === 'granted', label: 'Allow the microphone', to: '/setup/mic' },
    { done: !!cal, label: 'Calibrate your headphone latency', to: '/setup/calibrate' },
  ]

  return (
    <div>
      <div className="hero">
        <h1>MusicPal</h1>
        <p>
          Your practice gym for rapping, singing, producing and songwriting. <strong>You make everything.</strong> MusicPal
          teaches, explains and measures — it never writes for you.
        </p>
      </div>

      <Lesson
        id="shell.welcome"
        title="How MusicPal works"
        tryLabel="Let's go"
        steps={[
          {
            heading: 'You are the only creative voice',
            body: (
              <p>
                MusicPal will never write lyrics, melodies, chords or beats for your songs, and it never rewrites your lines.
                The only things it makes are practice material: clicks, target notes, rhythm patterns and puzzles.
              </p>
            ),
          },
          {
            heading: 'It measures, it doesn’t judge',
            body: (
              <p>
                Scores only come from things a computer can measure fairly — milliseconds early or late, how far off a note
                is. These are <Term id="objective">objective measurements</Term>. Whether something sounds good is your call,
                always.
              </p>
            ),
          },
          {
            heading: 'Five rooms',
            body: (
              <p>
                🎤 Booth for rapping, 🎶 Voice for singing, 🎛️ Studio for production ear-training, 📓 Notebook for writing,
                and 🧠 Coach to plan your sessions. Every room opens with short lessons before the drills, and any underlined
                word — like <Term id="latency">this one</Term> — can be tapped for a plain-English explanation.
              </p>
            ),
          },
          {
            heading: 'Everything stays on your Chromebook',
            body: (
              <p>
                Your takes, vault and progress are saved on this device only. After the first visit MusicPal also{' '}
                <Term id="offline">works offline</Term>.
              </p>
            ),
          },
        ]}
      />

      <div className="card">
        <h2>Get set up</h2>
        <ol className="checklist">
          {steps.map((s) => (
            <li key={s.to} className={s.done ? 'done' : ''}>
              <span className="check">{s.done ? '✓' : ''}</span>
              <Link to={s.to}>{s.label}</Link>
            </li>
          ))}
          <li className={appInstalled ? 'done' : ''}>
            <span className="check">{appInstalled ? '✓' : ''}</span>
            {appInstalled ? (
              <span>Installed as an app</span>
            ) : install ? (
              <button type="button" className="small primary" onClick={install}>
                Install MusicPal as an app
              </button>
            ) : (
              <span>
                Install as an app <span className="muted small-text">(Chrome menu ⋮ → Cast, save and share → Install MusicPal)</span>
              </span>
            )}
          </li>
        </ol>
      </div>

      <div className="card today">
        <h2>Today's session</h2>
        <p className="muted" style={{ margin: 0 }}>
          The 🧠 Coach will build a 20–30 minute session for you here each day (coming in M7). For now, explore the setup
          and record some takes.
        </p>
      </div>

      <h2>Rooms</h2>
      <div className="grid" style={{ marginBottom: '1.5rem' }}>
        {ROOMS.map((r) => (
          <Link key={r.id} to={`/room/${r.id}`} className="room-card">
            <span className="room-emoji">{r.emoji}</span>
            <strong>{r.name}</strong>
            <span className="muted small-text">{r.trains}</span>
            {!r.open && <span className="pill small-text">Opens in {r.milestone}</span>}
          </Link>
        ))}
      </div>

      <div className="grid">
        <Link to="/vault" className="room-card">
          <span className="room-emoji">⭐</span>
          <strong>Keeper vault</strong>
          <span className="muted small-text">Lines, melodies, flows and loops you want to keep.</span>
        </Link>
        <Link to="/takes" className="room-card">
          <span className="room-emoji">🎞️</span>
          <strong>Takes</strong>
          <span className="muted small-text">Every recording, dated and tagged.</span>
        </Link>
        <Link to="/progress" className="room-card">
          <span className="room-emoji">🌳</span>
          <strong>Progress</strong>
          <span className="muted small-text">Your skill tree.</span>
        </Link>
      </div>
    </div>
  )
}
