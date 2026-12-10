import { useEffect, useState } from 'react'
import { getAudioContext } from '../../audio/engine'
import './mic.css'

/** Peak level of a mic stream, 0 (silence) to 1 (as loud as it can record). */
export function useMicLevel(stream: MediaStream | null): number {
  const [level, setLevel] = useState(0)
  useEffect(() => {
    if (!stream) {
      setLevel(0)
      return
    }
    const c = getAudioContext()
    if (c.state !== 'running') c.resume().catch(() => {})
    const src = c.createMediaStreamSource(stream)
    const analyser = c.createAnalyser()
    analyser.fftSize = 1024
    src.connect(analyser)
    const buf = new Float32Array(analyser.fftSize)
    let raf = 0
    let smoothed = 0
    const tick = () => {
      analyser.getFloatTimeDomainData(buf)
      let peak = 0
      for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i]))
      // Rise fast, fall slowly — easier to read.
      smoothed = peak > smoothed ? peak : smoothed * 0.92
      setLevel(smoothed)
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => {
      cancelAnimationFrame(raf)
      src.disconnect()
    }
  }, [stream])
  return level
}

/** Convert 0..1 to a meter position using decibels, so quiet sounds still move it. */
function toMeter(level: number): number {
  if (level <= 0) return 0
  const db = 20 * Math.log10(level)
  return Math.max(0, Math.min(1, (db + 60) / 60))
}

export function LevelMeter({ stream }: { stream: MediaStream | null }) {
  const level = useMicLevel(stream)
  const pos = toMeter(level)
  const clipping = level >= 0.98
  return (
    <div className="meter-wrap">
      <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos * 100)} aria-label="Microphone level">
        <div className={`meter-fill ${clipping ? 'clip' : pos > 0.85 ? 'hot' : ''}`} style={{ width: `${pos * 100}%` }} />
      </div>
      <span className={`small-text ${clipping ? 'bad' : 'muted'}`}>
        {clipping ? 'Too loud — clipping!' : pos < 0.25 ? 'Quiet' : pos > 0.85 ? 'Loud' : 'Good level'}
      </span>
    </div>
  )
}
