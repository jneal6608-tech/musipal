import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { openMic, stopStream } from '../../../audio/engine'
import { useCalibration } from '../../../shell/latency/latencyStore'
import { Term } from '../../../shell/lessons/Term'
import { LevelMeter } from '../../../shell/mic/LevelMeter'
import { MicGate } from '../../../shell/mic/MicGate'
import { updateSettings, useSettings, type Listening } from '../../../shell/settings/settings'
import { useFrame } from '../../voice/parts'
import type { VocalRecorder } from './record'

/** Before the first recording: is the mic at a good level, and will the timing be right? */
export function ReadyCheck({ onReady, onCancel }: { onReady: () => void; onCancel: () => void }) {
  return (
    <div className="lens-block">
      <h3>Before you record</h3>
      <MicGate>
        <Checks onReady={onReady} onCancel={onCancel} />
      </MicGate>
    </div>
  )
}
function Checks({ onReady, onCancel }: { onReady: () => void; onCancel: () => void }) {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [bad, setBad] = useState(false)
  const { listening } = useSettings()
  const cal = useCalibration()
  useEffect(() => {
    let on = true
    let mine: MediaStream | null = null
    openMic().then(
      (s) => {
        mine = s
        if (on) setStream(s)
        else stopStream(s)
      },
      () => on && setBad(true),
    )
    return () => {
      on = false
      stopStream(mine)
    }
  }, [])
  return (
    <>
      <p>
        <strong>1. Level.</strong> Say your loudest line. The bar should get close to the end without turning red.
      </p>
      {bad ? <p className="bad">Chrome couldn't open the microphone. Check that nothing else is using it.</p> : <LevelMeter stream={stream} />}
      <p>
        <label>
          <strong>2. Listening on</strong>{' '}
          <select value={listening} onChange={(e) => updateSettings({ listening: e.target.value as Listening })}>
            <option value="wired">Wired headphones</option>
            <option value="bluetooth">Bluetooth headphones</option>
            <option value="speakers">Chromebook speakers</option>
          </select>
        </label>
      </p>
      {listening === 'bluetooth' && (
        <p className="warn">Bluetooth plays the beat late, and by a different amount each time, so your vocals won't line up. Use wired headphones for recording.</p>
      )}
      {listening === 'speakers' && <p className="warn">The mic will hear the beat from the speakers, and you can't take it out afterwards. Use wired headphones for recording.</p>}
      <p>
        <strong>
          3. <Term id="calibration">Calibration</Term>.
        </strong>{' '}
        {cal ? (
          <>Done: your Chromebook's delay is {Math.round(cal.offsetMs)} ms, and recordings are moved to match.</>
        ) : (
          <span className="warn">
            Not done yet, so vocals would land late. <Link to="/setup/calibrate">Calibrate now (about a minute) →</Link>
          </span>
        )}
      </p>
      <div className="row">
        <button type="button" className="primary" disabled={!stream || !cal} onClick={onReady}>
          I'm ready
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </>
  )
}

/** While recording: a level bar that doesn't redraw React, and a stop button. */
export function Recording({ rec, onStop, saving, loop }: { rec: VocalRecorder; onStop: () => void; saving: boolean; loop: boolean }) {
  const bar = useRef<HTMLDivElement>(null)
  const [hot, setHot] = useState(false)
  const shown = useRef(0)
  useFrame(!saving, () => {
    shown.current = Math.max(rec.takePeak(), shown.current * 0.93)
    if (bar.current) bar.current.style.width = `${Math.max(0, Math.min(1, (20 * Math.log10(shown.current + 1e-6) + 60) / 60)) * 100}%`
    if (rec.clipped && !hot) setHot(true)
  })
  return (
    <div className="row rec-bar" role="status">
      <button type="button" className="primary" onClick={onStop} disabled={saving}>
        ■ {saving ? 'Saving…' : 'Stop recording'}
      </button>
      <strong className="rec-dot">● Recording</strong>
      <div className="meter" style={{ flex: 1, minWidth: '8rem' }}>
        <div ref={bar} className={`meter-fill ${hot ? 'clip' : ''}`} />
      </div>
      <span className="small-text muted">{loop ? 'It goes round until you stop. Every round is kept.' : 'Space also stops.'}</span>
      {hot && <span className="bad small-text">Too loud: some of this is distorted. Move back from the mic and go again.</span>}
    </div>
  )
}
