import { bestRhyme, cleanWord, soundsOf, vowelsOf, type WordBook } from './phones'

/** Small words that rhyme by accident all the time. They only count at the end of a line. */
const SMALL = new Set("a an the and or but if of to in on at by for from with as is am are was were be been it its it's i i'm i'll you he she we they me him her us them my your his our their this that so do did does no not can".split(' '))

/** One fixed colour per vowel sound, so the same sound always looks the same. */
export const VOWEL_COLORS: Record<string, { color: string; like: string }> = {
  AA: { color: '#ff8a6a', like: 'hot, law' },
  AE: { color: '#ffd166', like: 'cat' },
  AH: { color: '#b0e57c', like: 'cup' },
  AW: { color: '#7bdff2', like: 'loud' },
  AY: { color: '#9b82ff', like: 'light' },
  EH: { color: '#f78fb3', like: 'bed' },
  ER: { color: '#e0a370', like: 'bird' },
  EY: { color: '#5db7ff', like: 'day' },
  IH: { color: '#63e6be', like: 'sit' },
  IY: { color: '#ffb057', like: 'see' },
  OW: { color: '#d59bff', like: 'go' },
  OY: { color: '#c8d96f', like: 'boy' },
  UH: { color: '#8fd3c7', like: 'book' },
  UW: { color: '#ff7ab8', like: 'moon' },
}

export interface SchemeWord {
  text: string
  /** Stressed vowel this word is coloured by, when it rhymes with something nearby. */
  vowel?: string
  role?: 'end' | 'internal'
  /** Part of a multi-syllable match at the end of a line. */
  multi?: boolean
}
export interface Scheme {
  lines: SchemeWord[][]
  /** Letter per line (A, B, ...), or '' when its ending rhymes with nothing nearby. */
  letters: string[]
  multis: { a: number; b: number; syllables: number }[]
}

const NEAR_LINES = 3

export function analyseScheme(book: WordBook, text: string): Scheme {
  const rows = text.split('\n').map((l) => l.split(/\s+/).filter((w) => cleanWord(w)))
  const lines: SchemeWord[][] = rows.map((r) => r.map((t) => ({ text: t })))
  const plain = (v: string) => (v === '@' ? 'AH' : v.replace('r', ''))
  const vowelOf = (w: string) => {
    const v = vowelsOf(soundsOf(book, w)[0] ?? [])
    for (let i = v.length - 1; i >= 0; i--) if (v[i].stress > 0) return plain(v[i].v)
    return v.length ? plain(v[v.length - 1].v) : undefined
  }

  // Line endings: give rhyming lines the same letter.
  const letters = rows.map(() => '')
  let used = 0
  rows.forEach((r, i) => {
    if (!r.length) return
    const end = r[r.length - 1]
    for (let k = i - 1; k >= Math.max(0, i - NEAR_LINES); k--) {
      const other = rows[k]
      if (!other.length) continue
      const last = other[other.length - 1]
      if (bestRhyme(book, end, last)) {
        if (!letters[k]) letters[k] = String.fromCharCode(65 + (used++ % 26))
        letters[i] = letters[k]
        lines[i][r.length - 1].role = 'end'
        lines[k][other.length - 1].role = 'end'
        break
      }
    }
  })

  // Rhymes anywhere inside this line or the next one.
  const flat = rows.flatMap((r, i) => r.map((w, j) => ({ w, i, j, end: j === r.length - 1 })))
  for (let x = 0; x < flat.length; x++) {
    const a = flat[x]
    if (SMALL.has(cleanWord(a.w)) && !a.end) continue
    for (let y = x + 1; y < flat.length && flat[y].i - a.i <= 1; y++) {
      const b = flat[y]
      if (a.end && b.end) continue
      if (SMALL.has(cleanWord(b.w)) && !b.end) continue
      const r = bestRhyme(book, a.w, b.w)
      // One matching vowel on its own is everywhere in English, so inside lines ask for a bit more.
      if (r && (r.kind === 'exact' || r.syllables >= 2)) for (const z of [a, b]) lines[z.i][z.j].role ??= 'internal'
    }
  }

  // Multis: compare the vowels at the ends of lines, running across word boundaries.
  const seqs = rows.map((r) => r.flatMap((w, j) => vowelsOf(soundsOf(book, w)[0] ?? []).map((v) => ({ v: v.v, j }))))
  const multis: Scheme['multis'] = []
  for (let b = 1; b < rows.length; b++)
    for (let a = Math.max(0, b - 2); a < b; a++) {
      const [A, B] = [seqs[a], seqs[b]]
      let n = 0
      while (n < A.length && n < B.length && A[A.length - 1 - n].v === B[B.length - 1 - n].v) n++
      if (n < 2 || rows[a].join(' ').toLowerCase() === rows[b].join(' ').toLowerCase()) continue
      if (cleanWord(rows[a][rows[a].length - 1]) === cleanWord(rows[b][rows[b].length - 1]) && n < 3) continue
      // "the air" / "the chair" is just a rhyme with a small word before it, not a multi.
      if (n === 2 && [[a, A], [b, B]].some(([row, seq]) => SMALL.has(cleanWord(rows[row as number][(seq as typeof A).at(-2)!.j])))) continue
      multis.push({ a, b, syllables: n })
      for (const [row, seq] of [[a, A], [b, B]] as const)
        for (let k = 1; k <= n; k++) {
          const w = lines[row][seq[seq.length - k].j]
          w.multi = true
          if (seq[seq.length - k].j === rows[row].length - 1) w.role = 'end'
        }
    }
  lines.forEach((l) => l.forEach((w) => (w.role || (w.multi && !SMALL.has(cleanWord(w.text)))) && (w.vowel = vowelOf(w.text))))
  return { lines, letters, multis }
}
