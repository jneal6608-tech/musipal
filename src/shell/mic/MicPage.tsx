import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { openMic, stopStream } from '../../audio/engine'
import { Lesson } from '../lessons/Lesson'
import { Term } from '../lessons/Term'
import { Why } from '../lessons/Why'
import { LevelMeter } from './LevelMeter'
import { MicGate } from './MicGate'

export function MicPage() {
  return (
    <div>
      <div className="page-head">
        <h1>🎙️ Microphone</h1>
        <p>MusicPal listens through your mic to measure your timing and pitch. Everything stays on this Chromebook.</p>
      </div>
      <Lesson
        id="shell.mic"
        title="How MusicPal uses your mic"
        tryLabel="Test my mic"
        steps={[
          {
            heading: 'Listening, not judging',
            body: (
              <p>
                MusicPal uses the mic to measure things a computer can measure fairly: exactly when a sound starts, how high
                a note is, how long you hold it. These are <Term id="objective">objective measurements</Term>. It never
                judges your style or taste.
              </p>
            ),
          },
          {
            heading: 'It all stays here',
            body: (
              <p>
                Recordings are saved inside Chrome on this Chromebook. They are not uploaded. You can play, export or delete
                any of them from the <strong>Takes</strong> page.
              </p>
            ),
          },
          {
            heading: 'Getting a good level',
            body: (
              <p>
                The meter shows how loud the mic hears you (the <Term id="decibel">level</Term>). Aim for the middle. If it
                hits red, the sound is being cut off — move back a little or sing/rap a bit softer.
              </p>
            ),
          },
        ]}
      />
      <MicGate>
        <MicTest />
      </MicGate>
    </div>
  )
}

function MicTest() {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let s: MediaStream | null = null
    let cancelled = false
    openMic()
      .then((st) => {
        if (cancelled) stopStream(st)
        else {
          s = st
          setStream(st)
        }
      })
      .catch((e) => setError(String(e)))
    // Turn the mic off when you leave this page.
    return () => {
      cancelled = true
      stopStream(s)
    }
  }, [])

  const label = stream?.getAudioTracks()[0]?.label

  return (
    <div className="card">
      <h3 className="good">✓ Microphone allowed</h3>
      {error && <p className="bad">Couldn't open the mic: {error}</p>}
      <p>Say something, clap, or sing a note — the bar should move.</p>
      <LevelMeter stream={stream} />
      {label && <p className="muted small-text" style={{ marginTop: '0.5rem' }}>Using: {label}</p>}
      <Why>
        If the level is too quiet, the app can miss the start of your syllables. If it clips (red), the sound gets
        distorted and pitch readings go wrong.
      </Why>
      <p>
        Next step: <Link to="/setup/calibrate">calibrate your headphone latency</Link> so timing measurements are accurate.
      </p>
    </div>
  )
}
