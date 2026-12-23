import { median, pocket } from '../rooms/booth/rhythm'

/** One thing to work on, taken only from measurements. Never about style, words or tone. */
export interface Focus {
  text: string
  /** What to do about it, with a drill to open. */
  tip: string
  link?: { to: string; label: string }
}

const ms = (n: number) => `about ${Math.round(Math.abs(n) / 5) * 5} ms`

/** Triplet flows sit on a 3-per-beat grid. Measuring them against 4 would call good timing bad. */
function gridOf(onsets: number[]): 3 | 4 {
  const miss = (d: number) => onsets.reduce((a, o) => a + Math.abs(o - Math.round(o * d) / d), 0) / onsets.length
  return miss(3) < miss(4) * 0.6 ? 3 : 4
}

export function rapFocus(onsets: number[], bpm: number, bars: number): Focus | null {
  if (onsets.length < 8) return null
  const div = gridOf(onsets)
  const p = pocket(onsets, bpm, div)
  const found: { weight: number; f: Focus }[] = []
  const vanish = { to: '/room/booth/vanish', label: 'Vanishing metronome' }

  // Speeding up or slowing down across the whole take.
  const mx = onsets.reduce((a, b) => a + b, 0) / onsets.length
  const my = p.offsets.reduce((a, b) => a + b, 0) / onsets.length
  const sxx = onsets.reduce((a, x) => a + (x - mx) ** 2, 0)
  const slope = sxx ? onsets.reduce((a, x, i) => a + (x - mx) * (p.offsets[i] - my), 0) / sxx : 0
  const drift = slope * (onsets[onsets.length - 1] - onsets[0])
  if (bars >= 2 && Math.abs(drift) >= 30)
    found.push({
      weight: (Math.abs(drift) / 30) * 1.1,
      f: {
        text: `You ${drift < 0 ? 'sped up' : 'slowed down'} as you went: by the end you were ${ms(drift)} ${drift < 0 ? 'earlier' : 'later'} against the beat than at the start.`,
        tip: `Try holding a tempo alone, at ${Math.max(60, bpm - 10)} BPM.`,
        link: vanish,
      },
    })

  // One bar that sits somewhere else than the rest.
  const byBar = Array.from({ length: bars }, (_, b) => p.offsets.filter((_, i) => Math.floor(onsets[i] / 4 + 0.03) === b))
  byBar.forEach((o, b) => {
    if (o.length < 3 || byBar.filter((x) => x.length >= 3).length < 2) return
    const off = median(o) - median(byBar.filter((_, k) => k !== b).flat())
    if (Math.abs(off) >= 25)
      found.push({
        weight: Math.abs(off) / 25,
        f: {
          text: `You ${off < 0 ? 'rushed' : 'dragged'} bar ${b + 1}: it sits ${ms(off)} ${off < 0 ? 'earlier' : 'later'} than your other bars.`,
          tip: `Loop just that bar at ${Math.max(60, bpm - 10)} BPM until it feels as roomy as the others.`,
          link: vanish,
        },
      })
  })

  if (p.spread >= 22)
    found.push({
      weight: p.spread / 25,
      f: {
        text: `Your syllables scatter by ${ms(p.spread)} around the spot where you usually sit.`,
        tip: `Same words, slower. Start at ${Math.max(60, bpm - 15)} BPM and climb.`,
        link: { to: '/room/booth/ladder', label: 'Tempo ladder' },
      },
    })
  found.sort((a, b) => b.weight - a.weight)
  return (
    found[0]?.f ?? {
      text: `Nothing stands out: your syllables stayed within ${ms(Math.max(5, p.spread))} of the same spot all the way through.`,
      tip: `Next step: the same thing at ${bpm + 5} BPM.`,
      link: { to: '/room/booth/ladder', label: 'Tempo ladder' },
    }
  )
}

/** For copied notes: is there one direction you keep missing in? */
export function pitchFocus(cents: (number | null)[], lockMs: number | null): Focus | null {
  const xs = cents.filter((c): c is number => c !== null)
  if (!xs.length) return null
  const lean = median(xs)
  if (Math.abs(lean) >= 20)
    return {
      text: `You landed about ${Math.round(Math.abs(lean))} cents ${lean < 0 ? 'under' : 'over'} the note${xs.length > 1 ? 's' : ''}.`,
      tip: lean < 0 ? 'Notes often sag when breath runs low. Breathe first, then sing it again.' : 'Notes often go over when you push. Sing it again more quietly.',
      link: { to: '/room/voice/tuner', label: 'Live tuner' },
    }
  if (lockMs !== null && lockMs > 700)
    return { text: `You found the note, but it took ${(lockMs / 1000).toFixed(1)} seconds to settle.`, tip: 'Hear the note in your head for a moment before you open your mouth.' }
  return { text: 'You were close to the middle of the note and got there quickly.', tip: 'Next step: hold it longer without moving.', link: { to: '/room/voice/steadiness', label: 'Steadiness meter' } }
}

/** For a held note: which matters more right now, the slow slide or the shake? */
export function holdFocus(r: { drift: number; wobble: number; seconds: number }): Focus {
  const slide = Math.abs(r.drift) / 15
  const shake = r.wobble / 18
  if (slide < 1 && shake < 1) return { text: 'Neither drift nor wobble stands out.', tip: 'Next step: add two seconds, or try a note nearer the edge of your range.' }
  return slide >= shake
    ? {
        text: `The note slid ${r.drift < 0 ? 'down' : 'up'} by about ${Math.round(Math.abs(r.drift))} cents every second.`,
        tip: r.drift < 0 ? 'Keep the air moving right to the end, as if the note were getting slightly longer, not fading.' : 'Ease off a little as you go. Sliding up often comes from squeezing.',
        link: { to: '/room/voice/drone', label: 'Drone room' },
      }
    : { text: `The note shook by about ${Math.round(r.wobble)} cents.`, tip: 'Try it quieter and in the middle of your range. An even stream of air comes before a loud one.', link: { to: '/room/voice/lane', label: 'Pitch lane' } }
}
