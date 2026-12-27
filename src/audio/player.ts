import { useCallback, useEffect, useRef, useState } from 'react'
import { resumeAudio } from './engine'

/** Something that can be played: starts on a running context and returns how to stop it. */
export type Sound = (c: AudioContext) => () => void

export const bufferSound =
  (b: AudioBuffer, loop = true, offset = 0): Sound =>
  (c) => {
    const s = c.createBufferSource()
    s.buffer = b
    s.loop = loop
    const g = c.createGain()
    g.gain.setValueAtTime(0, c.currentTime)
    g.gain.linearRampToValueAtTime(1, c.currentTime + 0.01)
    s.connect(g).connect(c.destination)
    s.start(c.currentTime, offset)
    return () => {
      g.gain.setTargetAtTime(0, c.currentTime, 0.01)
      s.stop(c.currentTime + 0.06)
    }
  }

/** One sound at a time. Playing another stops the last; leaving the page stops everything. */
export function usePlayer() {
  const [playing, setPlaying] = useState<string | null>(null)
  const stopRef = useRef<(() => void) | null>(null)
  const token = useRef(0)
  const alive = useRef(true)
  const stop = useCallback(() => {
    token.current++
    stopRef.current?.()
    stopRef.current = null
    setPlaying(null)
  }, [])
  const play = useCallback(
    async (id: string, s: Sound) => {
      // The page may have closed while the sound was being made.
      if (!alive.current) return
      stop()
      const mine = token.current
      const c = await resumeAudio()
      if (mine !== token.current) return
      stopRef.current = s(c)
      setPlaying(id)
    },
    [stop],
  )
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      token.current++
      stopRef.current?.()
    }
  }, [])
  return { play, stop, playing }
}
