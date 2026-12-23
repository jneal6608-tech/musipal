import { QUALITIES } from '../../audio/chords'
import { INTERVALS } from '../../audio/notes'
import type { SpacedItem } from '../../db/db'
import { GRIDS } from '../booth/rhythm'
import { PLAY_TYPES } from '../booth/words/data'

export type Group = 'interval' | 'chord' | 'flow' | 'wordplay'
export interface Card {
  id: string
  group: Group
  key: string
  label: string
}

export const GROUP_NAMES: Record<Group, string> = { interval: 'Intervals', chord: 'Chord sounds', flow: 'Flow patterns', wordplay: 'Wordplay types' }

const CHORDS = ['', 'm', '7', 'maj7', 'm7', 'dim', 'sus4', 'aug']
const byGroup: Card[][] = [
  INTERVALS.filter((i) => i.semis > 0).map((i) => ({ id: `interval:${i.semis}`, group: 'interval', key: String(i.semis), label: i.name })),
  CHORDS.map((s) => ({ id: `chord:${s || 'major'}`, group: 'chord', key: s, label: QUALITIES.find((q) => q.suffix === s)!.name })),
  Object.entries(GRIDS).map(([k, g]) => ({ id: `flow:${k}`, group: 'flow', key: k, label: g.name })),
  PLAY_TYPES.map((p) => ({ id: `wordplay:${p.id}`, group: 'wordplay', key: p.id, label: p.name })),
]
/** Taught one from each group in turn, so every round has some variety. */
export const CARDS: Card[] = Array.from({ length: Math.max(...byGroup.map((g) => g.length)) }, (_, i) => byGroup.flatMap((g) => (g[i] ? [g[i]] : []))).flat()

const DAY = 86400_000
/** Days until a card returns, longer after every correct answer. */
export const GAPS = [1, 3, 7, 16, 35, 70]

export function review(item: SpacedItem, correct: boolean, now: number): SpacedItem {
  const box = correct ? Math.min(GAPS.length, item.box + 1) : 0
  // A few hours early still counts as "that day", so evening practice doesn't push morning practice back.
  return { ...item, box, lastAt: now, due: now + GAPS[Math.max(0, box - 1)] * DAY - DAY / 4 }
}

export const startCard = (c: Card, now: number): SpacedItem => ({ id: c.id, group: c.group, label: c.label, box: 0, due: now, lastAt: now })

/** Due cards first (longest overdue first), then a few new ones. */
export function nextRound(items: SpacedItem[], now: number, newLimit = 4, max = 12): { due: Card[]; fresh: Card[] } {
  const known = new Set(items.map((i) => i.id))
  const due = items
    .filter((i) => i.due <= now)
    .sort((a, b) => a.due - b.due)
    .slice(0, max)
    .flatMap((i) => CARDS.find((c) => c.id === i.id) ?? [])
  return { due, fresh: CARDS.filter((c) => !known.has(c.id)).slice(0, Math.max(0, Math.min(newLimit, max - due.length))) }
}

/** Four answers from the same group, one of them right. Prefers ones already met. */
export function choices(card: Card, known: Set<string>, rnd: () => number = Math.random): Card[] {
  const shuffle = <T,>(xs: T[]) => xs.map((x) => [rnd(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])
  const others = CARDS.filter((c) => c.group === card.group && c.id !== card.id)
  const wrong = [...shuffle(others.filter((c) => known.has(c.id))), ...shuffle(others.filter((c) => !known.has(c.id)))].slice(0, 3)
  return shuffle([card, ...wrong])
}
