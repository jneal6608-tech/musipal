/** How words sound. Everything here compares sounds; nothing here judges writing. */

/** The sounds of English (ARPABET). Must stay in the same order as scripts/phones.mjs. */
const PHONES = 'AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH'.split(' ')
const VOWELS = 15

export interface Phone {
  p: string
  /** For vowels: 1 or 2 = stressed, 0 = weak. Undefined for consonants. */
  stress?: number
}

export interface WordBook {
  /** word -> its pronunciations, still packed */
  map: Map<string, string>
  common: Set<string>
}

let loading: Promise<WordBook> | null = null
export function loadWords(): Promise<WordBook> {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/words.txt`)
    .then((r) => {
      if (!r.ok) throw new Error('The word list could not be loaded.')
      return r.text()
    })
    .then(parseWords)
    .catch((e) => {
      loading = null
      throw e
    })
  return loading
}

export function parseWords(text: string): WordBook {
  const map = new Map<string, string>()
  const common = new Set<string>()
  for (const line of text.split('\n')) {
    const i = line.indexOf(' ')
    if (i < 0) continue
    const w = line.slice(0, i)
    const star = line.endsWith('*')
    map.set(w, star ? line.slice(i + 1, -1) : line.slice(i + 1))
    if (star) common.add(w)
  }
  return { map, common }
}

export function decode(s: string): Phone[] {
  const out: Phone[] = []
  for (const ch of s) {
    const n = ch.charCodeAt(0)
    if (n >= 48 && n <= 57) out[out.length - 1].stress = n - 48
    else out.push({ p: PHONES[n - 65] })
  }
  return out
}
export const isVowel = (x: Phone): boolean => PHONES.indexOf(x.p) < VOWELS

export const cleanWord = (w: string): string =>
  w
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '')

/** Sounds of a word. Words that aren't in the dictionary (slang, names) get a spelling-based guess. */
export function soundsOf(book: WordBook, raw: string): Phone[][] {
  const w = cleanWord(raw)
  if (!w) return []
  const hit = book.map.get(w)
  if (hit) return hit.split('/').map(decode)
  const via = (base: string, change: (p: Phone[]) => Phone[]) => {
    const h = book.map.get(base)
    return h ? h.split('/').map((x) => change(decode(x))) : null
  }
  const dropG = (p: Phone[]) => [...p.slice(0, -1), { p: 'N' }]
  if (/in'?$/.test(w)) {
    const r = via(w.replace(/'$/, '') + 'g', dropG)
    if (r) return r
  }
  if (/'?s'?$/.test(w)) {
    const r = via(w.replace(/'?s'?$/, ''), (p) => [...p, { p: 'Z' }])
    if (r) return r
  }
  const bare = w.replace(/'/g, '')
  if (bare !== w && book.map.has(bare)) return book.map.get(bare)!.split('/').map(decode)
  return [guess(bare)]
}

const SPELL: [string, string][] = [
  ['tion', 'SH AH0 N'], ['igh', 'AY'], ['eigh', 'EY'], ['ough', 'AO'], ['augh', 'AO'],
  ['ee', 'IY'], ['ea', 'IY'], ['oo', 'UW'], ['ou', 'AW'], ['ow', 'OW'], ['oa', 'OW'], ['ai', 'EY'], ['ay', 'EY'], ['ey', 'IY'], ['oi', 'OY'], ['oy', 'OY'], ['au', 'AO'], ['aw', 'AO'], ['ew', 'UW'], ['ie', 'IY'], ['ue', 'UW'],
  ['ar', 'AA R'], ['er', 'ER'], ['ir', 'ER'], ['ur', 'ER'], ['or', 'AO R'],
  ['tch', 'CH'], ['ch', 'CH'], ['sh', 'SH'], ['th', 'TH'], ['ph', 'F'], ['ck', 'K'], ['ng', 'NG'], ['qu', 'K W'], ['wh', 'W'], ['kn', 'N'], ['wr', 'R'],
  ['a', 'AE'], ['e', 'EH'], ['i', 'IH'], ['o', 'AA'], ['u', 'AH'],
  ['b', 'B'], ['c', 'K'], ['d', 'D'], ['f', 'F'], ['g', 'G'], ['h', 'HH'], ['j', 'JH'], ['k', 'K'], ['l', 'L'], ['m', 'M'], ['n', 'N'], ['p', 'P'], ['r', 'R'], ['s', 'S'], ['t', 'T'], ['v', 'V'], ['w', 'W'], ['x', 'K S'], ['y', 'Y'], ['z', 'Z'],
]
const LONG: Record<string, string> = { a: 'EY', e: 'IY', i: 'AY', o: 'OW', u: 'UW' }

function guess(w: string): Phone[] {
  const out: Phone[] = []
  let s = w.replace(/([bcdfghjklmnpqrstvwxz])\1/g, '$1')
  const silent = /[aeiou][bcdfgklmnprstvz]e$/.test(s)
  if (silent) s = s.slice(0, -1)
  for (let i = 0; i < s.length; ) {
    if (silent && i === s.length - 2 && LONG[s[i]]) {
      out.push({ p: LONG[s[i]] })
      i++
      continue
    }
    if (i === s.length - 1 && i > 0 && 'aeioy'.includes(s[i])) {
      out.push({ p: { a: 'AH', e: 'IY', i: 'IY', o: 'OW', y: 'IY' }[s[i]]! })
      break
    }
    const rule = SPELL.find(([k]) => s.startsWith(k, i))
    if (!rule) {
      i++
      continue
    }
    for (const p of rule[1].split(' ')) out.push({ p: p.replace(/\d/, '') })
    i += rule[0].length
  }
  let first = true
  for (const x of out)
    if (isVowel(x)) {
      x.stress = first ? 1 : 0
      first = false
    }
  return out
}

/**
 * Vowels grouped the way most ears group them: weak "uh"/"ih" count as the same, and so do
 * "cot"/"caught". An R changes the vowel before it ("chair" and "net" don't match), so it gets an r.
 */
const ear = (x: Phone, next?: Phone): string => (x.stress === 0 && (x.p === 'AH' || x.p === 'IH') ? '@' : (x.p === 'AO' ? 'AA' : x.p) + (next?.p === 'R' ? 'r' : ''))
export const vowelsOf = (ph: Phone[]): { v: string; stress: number }[] => ph.flatMap((x, i) => (isVowel(x) ? [{ v: ear(x, ph[i + 1]), stress: x.stress ?? 0 }] : []))
export const syllables = (ph: Phone[]): number => ph.filter(isVowel).length

export interface Rhyme {
  /** exact = everything from the stressed vowel on matches. near = the vowels match but the consonants differ. */
  kind: 'exact' | 'near'
  syllables: number
}

export function rhyme(a: Phone[], b: Phone[]): Rhyme | null {
  const key = (x: Phone[]) => x.map((p) => p.p).join(' ')
  if (key(a) === key(b)) return null
  const va = vowelsOf(a)
  const vb = vowelsOf(b)
  let n = 0
  while (n < va.length && n < vb.length && va[va.length - 1 - n].v === vb[vb.length - 1 - n].v) n++
  if (!n) return null
  // The matched part has to include a stressed vowel in both words, or the ear doesn't hear a rhyme.
  const strongest = (v: { stress: number }[]) => {
    let at = 0
    for (let k = n; k >= 1; k--) if (v[v.length - k].stress > 0) at = Math.max(at, k)
    return at
  }
  const from = Math.min(strongest(va), strongest(vb))
  if (!from) return null
  const tail = (ph: Phone[]) => {
    const idx = ph.flatMap((p, i) => (isVowel(p) ? [i] : []))
    return ph.slice(idx[idx.length - from]).map((p) => (isVowel(p) ? ear(p) : p.p)).join(' ')
  }
  return { kind: tail(a) === tail(b) ? 'exact' : 'near', syllables: n }
}

export function bestRhyme(book: WordBook, a: string, b: string): Rhyme | null {
  let best: Rhyme | null = null
  for (const x of soundsOf(book, a))
    for (const y of soundsOf(book, b)) {
      const r = rhyme(x, y)
      if (r && (!best || (r.kind === 'exact' ? 100 : 0) + r.syllables > (best.kind === 'exact' ? 100 : 0) + best.syllables)) best = r
    }
  return best
}

/** Everyday words that sound the same, or are one sound away. */
export function soundAlikes(book: WordBook, raw: string): { same: string[]; near: string[] } {
  const w = cleanWord(raw)
  const mine = soundsOf(book, w).map((p) => p.map((x) => x.p))
  const same: string[] = []
  const near: string[] = []
  for (const c of book.common) {
    if (c === w) continue
    const others = book.map.get(c)!.split('/')
    let best = 9
    for (const o of others) {
      const len = o.replace(/\d/g, '').length
      for (const m of mine) if (Math.abs(len - m.length) <= 1) best = Math.min(best, distance(m, decode(o).map((x) => x.p)))
    }
    if (best === 0) same.push(c)
    else if (best === 1) near.push(c)
  }
  return { same, near }
}

export function distance(a: string[], b: string[]): number {
  let row = b.map((_, i) => i + 1)
  row.unshift(0)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)))
    row = next
  }
  return row[b.length]
}
