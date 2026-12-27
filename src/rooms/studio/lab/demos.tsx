import { useEffect, useRef, useState } from 'react'
import { resumeAudio } from '../../../audio/engine'
import { renderProject } from './engine'
import { neutral } from './fx'
import { newProject, newTrack, PLAIN, type Clip, type FxType, type Note, type Project, type Synth, type Track } from './project'

/**
 * Before-and-after sounds for the lessons. They are single repeated notes and test
 * tones, made here, and never use anything from the user's own projects.
 */
export type Demo = FxType | 'duck'
const held = (m: number, v = 0.7): Note => ({ s: 0, l: 32, m, v })
const every = (n: number, l: number, v: (i: number) => number, m = 60): Note[] => Array.from({ length: 32 / n }, (_, i) => ({ s: i * n, l, m, v: v(i) }))
const buzz: Synth = { ...PLAIN, a: { ...PLAIN.a, wave: 'sawtooth', level: 0.8 } }

function build(type: Demo, on: boolean): Project {
  const p = newProject('demo', 90)
  const make = (synth: Synth, notes: Note[], v: Record<string, number> = {}, extra: Partial<Track> = {}): Project => {
    const t = newTrack('notes', 'demo', { inst: 'synth', synth, ...extra, ...(on && type !== 'duck' ? { fx: [{ id: 'f', type, on: true, v: { ...neutral(type), ...v } }] } : {}) })
    const clips: Record<string, Clip> = { [t.id]: { hits: [], notes } }
    return { ...p, tracks: [t], patterns: [{ ...p.patterns[0], bars: 2, clips }] }
  }
  switch (type) {
    case 'gate':
      // A quiet hum that only shows between the notes.
      return make({ ...buzz, release: 0.03 }, [held(40, 0.06), ...every(8, 3, () => 0.9)], { threshold: -30, release: 80 })
    case 'comp':
      return make({ ...buzz, release: 0.05 }, every(4, 3, (i) => (i % 2 ? 0.95 : 0.2)), { threshold: -32, ratio: 8, attack: 2, makeup: 9 })
    case 'drive':
      return make(PLAIN, every(8, 7, () => 0.8, 45), { amount: 0.55, level: -8 })
    case 'filter':
      return make(buzz, every(8, 7, () => 0.7), { freq: 0.5 })
    case 'chorus':
      return make(buzz, [held(60)], { mix: 0.8, depth: 3 })
    case 'delay':
      return make({ ...buzz, release: 0.05 }, every(16, 1, () => 0.9), { mix: 0.6, time: 3, feedback: 0.45 })
    default: {
      const q = make(buzz, [held(48)], {}, on ? { duck: { amount: 16, release: 300 } } : {})
      const kick = newTrack('drums', 'k')
      q.tracks.push(kick)
      q.patterns[0].clips[kick.id] = { notes: [], hits: Array.from({ length: 8 }, (_, i) => ({ s: i * 4, v: 0.9, d: 'kick' as const })) }
      return q
    }
  }
}

let playing: AudioBufferSourceNode | null = null
export function BeforeAfter({ type }: { type: Demo }) {
  const [now, setNow] = useState<'before' | 'after' | null>(null)
  const mine = useRef<AudioBufferSourceNode | null>(null)
  useEffect(() => () => mine.current?.stop(), [])
  async function hear(which: 'before' | 'after') {
    playing?.stop()
    if (now === which) return setNow(null)
    setNow(which)
    const p = build(type, which === 'after')
    const buffer = await renderProject(p, { pattern: p.patterns[0].id })
    const c = await resumeAudio()
    playing?.stop()
    const src = new AudioBufferSourceNode(c, { buffer })
    src.connect(c.destination)
    src.onended = () => {
      if (playing !== src) return
      playing = null
      setNow(null)
    }
    src.start()
    playing = mine.current = src
  }
  return (
    <span className="row">
      {(['before', 'after'] as const).map((w) => (
        <button key={w} type="button" className={`small ${now === w ? 'primary' : ''}`} onClick={() => hear(w)}>
          {now === w ? '■' : '▶'} {w === 'before' ? 'Before' : 'After'}
        </button>
      ))}
      <span className="small-text muted">A test sound, not your track.</span>
    </span>
  )
}
