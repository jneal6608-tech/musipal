import { useCallback, useEffect, useRef, useState } from 'react'
import { openMic, resumeAudio, stopStream } from '../../audio/engine'

export interface Recording {
  blob: Blob
  mimeType: string
  durationMs: number
}

const MAX_MS = 10 * 60 * 1000 // stop automatically after 10 minutes

function pickMime(): string {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
  return options.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
}

/**
 * Records the mic as compressed audio (small files, good for keeping many
 * takes on a Chromebook).
 */
export function useRecorder() {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [recording, setRecording] = useState<Recording | null>(null)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const timer = useRef<number>(0)
  const streamRef = useRef<MediaStream | null>(null)

  /** Goes up when a recording starts or the page closes, so a slow start can tell it is out of date. */
  const turn = useRef(0)
  const starting = useRef(false)

  const cleanup = useCallback(() => {
    window.clearInterval(timer.current)
    stopStream(streamRef.current)
    streamRef.current = null
    setStream(null)
  }, [])

  useEffect(() => () => {
    turn.current++
    starting.current = false
    if (rec.current?.state === 'recording') rec.current.stop()
    cleanup()
  }, [cleanup])

  const start = useCallback(async () => {
    if (starting.current || rec.current?.state === 'recording') return
    starting.current = true
    const mine = ++turn.current
    setError(null)
    setRecording(null)
    try {
      await resumeAudio()
      const s = await openMic()
      if (mine !== turn.current) return stopStream(s)
      streamRef.current = s
      setStream(s)
      const mimeType = pickMime()
      const mr = new MediaRecorder(s, mimeType ? { mimeType } : undefined)
      const chunks: Blob[] = []
      const t0 = performance.now()
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      mr.onstop = () => {
        const type = mr.mimeType || mimeType || 'audio/webm'
        setRecording({ blob: new Blob(chunks, { type }), mimeType: type, durationMs: performance.now() - t0 })
        cleanup()
      }
      mr.start(1000)
      rec.current = mr
      setElapsedMs(0)
      timer.current = window.setInterval(() => {
        const el = performance.now() - t0
        setElapsedMs(el)
        if (el >= MAX_MS && mr.state === 'recording') mr.stop()
      }, 200)
    } catch (e) {
      if (mine !== turn.current) return
      setError(String(e))
      cleanup()
    }
    starting.current = false
  }, [cleanup])

  const stop = useCallback(() => {
    if (rec.current?.state === 'recording') rec.current.stop()
  }, [])

  const discard = useCallback(() => setRecording(null), [])

  return { start, stop, discard, recording, isRecording: !!stream, stream, elapsedMs, error }
}

export function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
