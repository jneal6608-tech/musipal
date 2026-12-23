import { Link } from 'react-router'
import { getRoom, ROOMS } from '../../app/rooms'
import { NumberField } from '../../ui/NumberField'
import { Term } from '../lessons/Term'
import { useCalibration } from '../latency/latencyStore'
import { LENSES, resetSettings, setLens, updateSettings, useSettings } from './settings'
import './settings.css'

export function SettingsPage() {
  const settings = useSettings()
  const cal = useCalibration()
  const roomsWithLenses = ROOMS.filter((r) => LENSES.some((l) => l.room === r.id))

  return (
    <div>
      <div className="page-head">
        <h1>⚙️ Settings</h1>
        <p>Everything here is saved on this Chromebook.</p>
      </div>

      <div className="card">
        <h2>Lenses</h2>
        <p className="muted">
          A <Term id="lens">lens</Term> highlights one thing in your takes or drafts. They start off so nothing is shown
          that you didn't ask for — switch on the ones you want. (Crutch words starts on.)
        </p>
        {roomsWithLenses.map((room) => (
          <div key={room.id} className="lens-group">
            <h3>
              {room.emoji} {room.name}
            </h3>
            {LENSES.filter((l) => l.room === room.id).map((l) => (
              <label key={l.id} className="toggle-row">
                <input type="checkbox" role="switch" checked={settings.lenses[l.id] ?? false} onChange={(e) => setLens(l.id, e.target.checked)} />
                <span className="toggle" aria-hidden />
                <span>
                  <strong>{l.termId ? <Term id={l.termId}>{l.name}</Term> : l.name}</strong>
                  <span className="muted small-text"> — {l.description}</span>
                  {l.milestone !== 'M3' && (
                    <span className="pill small-text" style={{ marginLeft: '0.5rem' }}>
                      arrives in {l.milestone}
                    </span>
                  )}
                </span>
              </label>
            ))}
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Practice</h2>
        <div className="stack">
          <label>
            Default <Term id="bpm">BPM</Term>
            <NumberField value={settings.defaultBpm} min={40} max={200} onCommit={(n) => updateSettings({ defaultBpm: n })} />
          </label>
          <label>
            Voice care limit (loud/high singing per day, minutes)
            <NumberField value={settings.voiceCareMinutes} min={5} max={180} onCommit={(n) => updateSettings({ voiceCareMinutes: n })} />
          </label>
          <p className="muted small-text" style={{ margin: 0 }}>
            The {getRoom('voice')?.emoji} Voice room counts loud and high singing, and warns you when you reach this limit so you
            rest your voice.
          </p>
        </div>
      </div>

      <div className="card">
        <h2>Headphones & latency</h2>
        <p>
          Listening on:{' '}
          <strong>{{ wired: 'Wired headphones', bluetooth: 'Bluetooth headphones', speakers: 'Chromebook speakers' }[settings.listening]}</strong>
        </p>
        <p>
          <Term id="latency">Latency</Term>:{' '}
          {cal ? (
            <strong>
              {Math.round(cal.offsetMs)} ms ({new Date(cal.measuredAt).toLocaleDateString()})
            </strong>
          ) : (
            <span className="warn">not calibrated yet</span>
          )}
        </p>
        <Link to="/setup/calibrate">Open calibration →</Link>
      </div>

      <div className="card">
        <h2>Reset</h2>
        <p className="muted small-text">Puts settings back to how they started. Your takes, vault and progress are not touched.</p>
        <button
          type="button"
          className="danger"
          onClick={() => {
            if (confirm('Reset all settings to their defaults?')) resetSettings()
          }}
        >
          Reset settings
        </button>
      </div>
    </div>
  )
}

