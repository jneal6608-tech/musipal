import type { ReactNode } from 'react'
import { useMicPermission } from './micPermission'

/**
 * Wrap anything that needs the microphone. Until the mic is allowed, it
 * shows a plain explanation and an "Allow microphone" button instead.
 */
export function MicGate({ children }: { children: ReactNode }) {
  const { state, request } = useMicPermission()

  if (state === 'granted') return <>{children}</>
  if (state === 'checking') return <p className="muted">Checking microphone…</p>

  if (state === 'unsupported') {
    return (
      <div className="banner bad">
        This browser can't use a microphone. Please open MusicPal in Chrome.
      </div>
    )
  }

  if (state === 'no-mic') {
    return (
      <div className="banner bad">
        <p>
          <strong>No microphone found.</strong> Plug in your headset (or check the Chromebook's mic isn't switched off in
          the quick settings), then try again.
        </p>
        <button type="button" onClick={request}>
          Try again
        </button>
      </div>
    )
  }

  if (state === 'denied') {
    return (
      <div className="banner warn">
        <p>
          <strong>The microphone is blocked for MusicPal.</strong> That's okay — here's how to turn it back on:
        </p>
        <ol>
          <li>Click the icon just to the left of the web address at the top of Chrome (it looks like a tune icon or a padlock).</li>
          <li>Find <strong>Microphone</strong> and switch it to <strong>Allow</strong>.</li>
          <li>Reload this page.</li>
        </ol>
        <p className="small-text muted">
          If you installed MusicPal as an app, the same icon is in the app's title bar (the three-dot menu → App info).
        </p>
        <button type="button" onClick={() => location.reload()}>
          Reload
        </button>
      </div>
    )
  }

  // state === 'prompt'
  return (
    <div className="card">
      <h3>🎙️ MusicPal needs your microphone</h3>
      <p>
        To hear you rap, sing or clap, MusicPal listens through your mic. <strong>Your recordings stay on this
        Chromebook</strong> — nothing is uploaded or sent anywhere.
      </p>
      <p className="muted small-text">
        Chrome will pop up a box asking to allow the microphone. Choose <strong>Allow</strong> (or "Allow on every visit"),
        so you don't get asked every time.
      </p>
      <button type="button" className="primary" onClick={request}>
        Allow microphone
      </button>
    </div>
  )
}
