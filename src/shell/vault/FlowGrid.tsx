import { useEffect, useRef, useState } from 'react'
import { resumeAudio, scheduleClick } from '../../audio/engine'
import type { FlowPattern } from '../../db/db'
import { NumberField } from '../../ui/NumberField'
import './vault.css'

/**
 * Bars drawn as 16 slots each. A filled slot is where a syllable lands.
 * Editable when onChange is given, read-only otherwise.
 */
export function FlowGrid({ flow, onChange, locked = false }: { flow: FlowPattern; onChange?: (f: FlowPattern) => void; /** Keep the length and tempo while something plays along. */ locked?: boolean }) {
  const [playingSlot, setPlayingSlot] = useState<number | null>(null)
  const stopRef = useRef<number>(0)
  const out = useRef<GainNode | null>(null)
  const quiet = () => {
    window.clearInterval(stopRef.current)
    out.current?.disconnect()
  }
  useEffect(() => quiet, [])

  const toggle = (bar: number, slot: number) => {
    if (!onChange) return
    const bars = flow.bars.map((b, i) => (i === bar ? b.map((v, j) => (j === slot ? !v : v)) : b))
    onChange({ ...flow, bars })
  }

  /** Plays the pattern as clicks over a soft metronome, so you can hear the rhythm. */
  async function play() {
    const c = await resumeAudio()
    quiet()
    const to = (out.current = c.createGain())
    to.connect(c.destination)
    const step = 60 / flow.bpm / 4
    const t0 = c.currentTime + 0.1
    flow.bars.forEach((bar, b) =>
      bar.forEach((on, s) => {
        const t = t0 + (b * 16 + s) * step
        if (s % 4 === 0) scheduleClick(c, t, { soft: true, gain: s === 0 ? 1 : 0.6, out: to })
        if (on) scheduleClick(c, t, { gain: 0.5, out: to })
      }),
    )
    const total = flow.bars.length * 16
    stopRef.current = window.setInterval(() => {
      const n = Math.floor((c.currentTime - t0) / step)
      if (n >= total) {
        window.clearInterval(stopRef.current)
        setPlayingSlot(null)
      } else setPlayingSlot(n)
    }, 25)
  }

  return (
    <div className="flow">
      {flow.bars.map((bar, b) => (
        <div key={b} className="flow-bar">
          <span className="flow-bar-num">Bar {b + 1}</span>
          <div className="flow-slots">
            {[0, 1, 2, 3].map((beat) => (
              <div key={beat} className="flow-beat">
                {bar.slice(beat * 4, beat * 4 + 4).map((on, k) => {
                  const s = beat * 4 + k
                  return (
                    <button
                      key={s}
                      type="button"
                      className={`slot ${on ? 'on' : ''} ${k === 0 ? 'beat' : ''} ${playingSlot === b * 16 + s ? 'now' : ''}`}
                      onClick={() => toggle(b, s)}
                      disabled={!onChange}
                      aria-label={`Bar ${b + 1}, beat ${beat + 1}, slot ${k + 1}${on ? ', filled' : ''}`}
                    />
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      ))}
      <div className="row">
        <button type="button" className="small" onClick={play}>
          ▶ Hear rhythm
        </button>
        {onChange && (
          <>
            <button
              type="button"
              className="small"
              disabled={locked || flow.bars.length >= 4}
              onClick={() => onChange({ ...flow, bars: [...flow.bars, Array(16).fill(false)] })}
            >
              + Bar
            </button>
            <button
              type="button"
              className="small"
              disabled={locked || flow.bars.length <= 1}
              onClick={() => onChange({ ...flow, bars: flow.bars.slice(0, -1) })}
            >
              − Bar
            </button>
            <label className="small-text">
              BPM
              <NumberField value={flow.bpm} min={40} max={200} width="5rem" onCommit={(bpm) => onChange({ ...flow, bpm })} />
            </label>
          </>
        )}
      </div>
    </div>
  )
}
