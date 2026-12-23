import type { Range } from './singer'

/** Random practice notes. These are drills only, never melodies for songs. */
const MAJOR = [0, 2, 4, 5, 7, 9, 11]
const PENTA = [0, 2, 4, 7, 9]

export const randInt = (lo: number, hi: number): number => lo + Math.floor(Math.random() * (hi - lo + 1))
export const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]

/** Scale notes inside the comfortable range, keeping a little away from both edges. */
export function scaleNotes(r: Range, penta = false): number[] {
  const inset = r.high - r.low >= 12 ? 2 : 0
  const root = randInt(0, 11)
  const steps = penta ? PENTA : MAJOR
  const out: number[] = []
  for (let m = r.low + inset; m <= r.high - inset; m++) if (steps.includes((((m - root) % 12) + 12) % 12)) out.push(m)
  return out
}

/** A random walk along a scale. Bigger maxLeap = harder. */
export function randomWalk(r: Range, n: number, maxLeap: number, penta = false): number[] {
  const s = scaleNotes(r, penta)
  let i = randInt(Math.floor(s.length * 0.25), Math.floor(s.length * 0.6))
  const out = [s[i]]
  while (out.length < n) {
    const step = randInt(1, maxLeap) * (Math.random() < 0.5 ? -1 : 1)
    const next = i + step
    if (next < 0 || next >= s.length) continue
    i = next
    out.push(s[i])
  }
  return out
}

/** A quick stepwise run up, down, or up-and-back. */
export function run(r: Range, n: number): number[] {
  const s = scaleNotes(r, true)
  const len = Math.min(n, s.length)
  const start = randInt(0, s.length - len)
  const up = s.slice(start, start + len)
  const kind = randInt(0, 2)
  if (kind === 0) return up
  if (kind === 1) return up.reverse()
  const half = up.slice(0, Math.ceil(n / 2))
  return [...half, ...half.slice(0, -1).reverse()].slice(0, n)
}
