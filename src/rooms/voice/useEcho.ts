import { useEffect, useRef, useState } from 'react'
import type { Capture } from '../../audio/capture'
import { resumeAudio, sleep } from '../../audio/engine'
import { playSamples, playSequence } from '../../audio/synth'
import { getLatencyOffsetMs } from '../../shell/latency/latencyStore'
import type { Reading } from './scoring'
import { sliceCapture, useSinger } from './singer'

export interface Echo {
  targets: number[]
  readings: Reading[]
  capture: Capture | null
  /** When it became your turn (after the example finished). */
  turnStart: number
  turnEnd: number
}

export type EchoPhase = 'idle' | 'listen' | 'sing'

/** "App plays, you sing it back": shared by hear-it-sing-it, Melody Simon and the run builder. */
export function useEcho() {
  const singer = useSinger()
  const [phase, setPhase] = useState<EchoPhase>('idle')
  const alive = useRef(true)
  const finishEarly = useRef(false)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  async function round(targets: number[], noteDur: number, singSecs = targets.length * (noteDur + 0.35) + 1.5): Promise<Echo | null> {
    finishEarly.current = false
    try {
      setPhase('listen')
      const { c } = await singer.start({ record: true })
      const starts = playSequence(c, targets, noteDur, 0.04, 0.3)
      const turnStart = starts[starts.length - 1] + noteDur + 0.1
      while (c.currentTime < turnStart && alive.current) await sleep(30)
      if (!alive.current) return null
      setPhase('sing')
      const turnEnd = turnStart + singSecs
      while (c.currentTime < turnEnd && alive.current && !finishEarly.current) await sleep(50)
      const end = c.currentTime
      const { readings, capture } = await singer.stop()
      if (!alive.current) return null
      setPhase('idle')
      return { targets, readings: readings.filter((r) => r.t >= turnStart - 0.15), capture, turnStart, turnEnd: end }
    } catch {
      setPhase('idle')
      return null
    }
  }

  return { round, phase, live: singer.live, error: singer.error, done: () => (finishEarly.current = true) }
}

/** Instant mirror: the target, then your own voice straight after, so you hear the gap. */
export async function mirror(e: Echo, noteDur: number): Promise<void> {
  if (!e.capture) return
  const c = await resumeAudio()
  const starts = playSequence(c, e.targets, noteDur, 0.04, 0.1)
  const first = e.readings.find((r) => r.midi !== null)?.t ?? e.turnStart
  const last = [...e.readings].reverse().find((r) => r.midi !== null)?.t ?? e.turnEnd
  const mine = sliceCapture(e.capture, first - 0.05, last + 0.15, await getLatencyOffsetMs())
  playSamples(c, mine, e.capture.sampleRate, starts[starts.length - 1] + noteDur + 0.15, 1.5)
}
