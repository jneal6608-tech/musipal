import { cleanWord, soundsOf, type WordBook } from './phones'

const NUMBERS = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ')
export const tokens = (text: string): string[] =>
  text
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .split(/[\s\u2014\u2013/-]+/)
    .map(cleanWord)
    .filter(Boolean)
    .map((w) => (/^\d+$/.test(w) && NUMBERS[Number(w)] ? NUMBERS[Number(w)] : w))

export interface ClarityWord {
  word: string
  ok: boolean
  /** What was heard in its place, if anything. */
  heard?: string
}

/** Line up the typed lyrics with what was heard. Words that sound the same (their/there) count as heard. */
export function compareLyrics(book: WordBook | null, lyrics: string, heard: string): { words: ClarityWord[]; ratio: number } {
  const a = tokens(lyrics)
  const b = tokens(heard)
  const key = new Map<string, string[]>()
  const sound = (w: string) => {
    let k = key.get(w)
    if (!k) key.set(w, (k = book ? soundsOf(book, w).map((p) => p.map((x) => x.p).join(' ').replace(/IH NG$/, 'IH N').replace(/AH N$/, 'IH N')) : [w]))
    return k
  }
  const same = (x: string, y: string) => x === y || sound(x).some((s) => s && sound(y).includes(s))
  const n = a.length
  const m = b.length
  const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i ? (j ? 0 : i) : j)))
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (same(a[i - 1], b[j - 1]) ? 0 : 1))
  const words: ClarityWord[] = []
  let i = n
  let j = m
  while (i > 0) {
    if (j > 0 && d[i][j] === d[i - 1][j - 1] + (same(a[i - 1], b[j - 1]) ? 0 : 1)) {
      const ok = same(a[i - 1], b[j - 1])
      words.push({ word: a[i - 1], ok, heard: ok ? undefined : b[j - 1] })
      i--
      j--
    } else if (j > 0 && d[i][j] === d[i][j - 1] + 1) j--
    else words.push({ word: a[--i], ok: false })
  }
  words.reverse()
  return { words, ratio: n ? words.filter((w) => w.ok).length / n : 0 }
}
