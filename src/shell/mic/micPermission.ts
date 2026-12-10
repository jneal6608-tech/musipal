import { useCallback, useEffect, useState } from 'react'
import { openMic, stopStream } from '../../audio/engine'

export type MicState = 'checking' | 'prompt' | 'granted' | 'denied' | 'unsupported' | 'no-mic'

/** Tracks whether Chrome has given MusicPal the microphone, and asks for it. */
export function useMicPermission() {
  const [state, setState] = useState<MicState>('checking')

  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setState('unsupported')
      return
    }
    let status: PermissionStatus | null = null
    const update = () => status && setState(status.state as MicState)
    navigator.permissions
      ?.query({ name: 'microphone' as PermissionName })
      .then((s) => {
        status = s
        update()
        s.addEventListener('change', update)
      })
      .catch(() => setState('prompt'))
    return () => status?.removeEventListener('change', update)
  }, [])

  const request = useCallback(async (): Promise<boolean> => {
    try {
      const stream = await openMic()
      stopStream(stream)
      setState('granted')
      return true
    } catch (err) {
      const name = (err as DOMException).name
      if (name === 'NotFoundError') setState('no-mic')
      else setState('denied')
      return false
    }
  }, [])

  return { state, request }
}
