import { useEffect, useState } from 'react'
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

/** "Install app" button. Only appears when Chrome says MusicPal can be installed. */
export function useInstallPrompt() {
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(isInstalled())
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setEvt(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setEvt(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])
  const install = evt
    ? async () => {
        await evt.prompt()
        await evt.userChoice
        setEvt(null)
      }
    : null
  return { install, installed }
}
