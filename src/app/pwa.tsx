import { useSyncExternalStore } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

/** Shows "ready to work offline" once, and "update available" when a new version is deployed. */
export function UpdateBanner() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (needRefresh) {
    return (
      <div className="banner info row">
        <span>✨ A new version of MusicPal is ready.</span>
        <button type="button" className="primary small" onClick={() => updateServiceWorker(true)}>
          Update now
        </button>
        <button type="button" className="small" onClick={() => setNeedRefresh(false)}>
          Later
        </button>
      </div>
    )
  }
  if (offlineReady) {
    return (
      <div className="banner info row">
        <span>✅ MusicPal is saved on this Chromebook and now works offline.</span>
        <button type="button" className="small" onClick={() => setOfflineReady(false)}>
          OK
        </button>
      </div>
    )
  }
  return null
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function isInstalled(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
}

// Chrome offers this once per visit, so it is caught here, not in whichever page is open.
let offer: BeforeInstallPromptEvent | null = null
let installed = isInstalled()
const watchers = new Set<() => void>()
const changed = () => watchers.forEach((f) => f())
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  offer = e as BeforeInstallPromptEvent
  changed()
})
window.addEventListener('appinstalled', () => {
  installed = true
  offer = null
  changed()
})
const watch = (f: () => void) => {
  watchers.add(f)
  return () => void watchers.delete(f)
}
async function install(): Promise<void> {
  const e = offer
  // Each offer works once.
  offer = null
  changed()
  await e?.prompt()
}

/** "Install app" button. Only appears when Chrome says MusicPal can be installed. */
export function useInstallPrompt(): { install: (() => Promise<void>) | null; installed: boolean } {
  const evt = useSyncExternalStore(watch, () => offer)
  const done = useSyncExternalStore(watch, () => installed)
  return { install: evt && install, installed: done }
}
