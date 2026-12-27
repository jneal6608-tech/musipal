/** Counts and highlights for drafts. Facts about words only: no advice, no scores, no rewrites. */

const STOP = new Set(
  "a an the and or but if so of to in on at by for from with into onto out up down over under off about as is am are was were be been being it its it's i i'm i'll i'd i've you you're you'll your yours u he she him her his hers we we're us our they they're them their this that that's these those there here then than when where what who why how which while do does did don't didn't doesn't have has had haven't not no nor can can't could would should will won't wouldn't shall may might must just too also very really all any some every each both more most much many one two my me mine myself get got go goes going gonna gotta wanna let's let ain't cause 'cause yeah oh ooh uh hey la na like say said says know come came make made take took see saw want need back now still ever never only even again through around away before after because been".split(' '),
)

export const words = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .match(/[a-z][a-z']*/g)
    ?.map((w) => w.replace(/'s$|'$/g, '')) ?? []

/** Group simple variants (light/lights, burn/burning/burned) so habits show up as one word. */
export function stem(w: string): string {
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y'
  if (w.length > 5 && /(ss|sh|ch|x|z)es$/.test(w)) return w.slice(0, -2)
  if (w.length > 3 && /[^s]s$/.test(w) && !/(us|is)$/.test(w)) return w.slice(0, -1)
  for (const end of ["ing", "in'", 'ed']) {
    if (w.length > end.length + 2 && w.endsWith(end)) {
      const b = w.slice(0, -end.length)
      if (!/[aeiouy]/.test(b)) continue
      return /([bdgklmnprt])\1$/.test(b) ? b.slice(0, -1) : b
    }
  }
  return w
}
/** burn/burne or hope/hop style leftovers: compare without a final e. */
/** Words with the same key count as the same word: "hope" and "hoping". */
export const key = (w: string): string => stem(w).replace(/e$/, '')

export interface Crutch {
  /** The form used most often, for display. */
  word: string
  total: number
  drafts: number
  /** Uses per 100 words, by month (YYYY-MM). */
  months: { month: string; per100: number }[]
}

export function crutchWords(drafts: { text: string; createdAt: number }[], min = 3): Crutch[] {
  const by = new Map<string, { forms: Map<string, number>; total: number; drafts: Set<number>; months: Map<string, number> }>()
  const monthWords = new Map<string, number>()
  drafts.forEach((d, i) => {
    const dt = new Date(d.createdAt)
    const month = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`
    const ws = words(d.text)
    monthWords.set(month, (monthWords.get(month) ?? 0) + ws.length)
    for (const w of ws) {
      if (STOP.has(w) || w.length < 3) continue
      const k = key(w)
      let e = by.get(k)
      if (!e) by.set(k, (e = { forms: new Map(), total: 0, drafts: new Set(), months: new Map() }))
      e.total++
      e.forms.set(w, (e.forms.get(w) ?? 0) + 1)
      e.drafts.add(i)
      e.months.set(month, (e.months.get(month) ?? 0) + 1)
    }
  })
  const months = [...monthWords.keys()].sort()
  return [...by.values()]
    .filter((e) => e.total >= min)
    .map((e) => ({
      word: [...e.forms].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0],
      total: e.total,
      drafts: e.drafts.size,
      months: months.map((month) => ({ month, per100: ((e.months.get(month) ?? 0) / Math.max(1, monthWords.get(month)!)) * 100 })),
    }))
    // Reusing a word across many drafts says more about habit than repeating it in one hook.
    .sort((a, b) => b.drafts - a.drafts || b.total - a.total)
}

const set = (s: string) => new Set(s.split(' ').map(key))

/** Words that name a feeling outright. */
const FEELINGS = set(
  'sad sadness happy happiness angry anger mad love loved hate hated hurt pain painful lonely alone loneliness afraid scared fear jealous jealousy envy proud pride ashamed shame guilt guilty broken heartbroken heartbreak depressed depression anxious anxiety stressed stress worried worry nervous excited joy joyful grief grieving miserable furious rage calm peace peaceful hopeless hopeful hope bitter regret numb empty lost desperate content grateful thankful bored confused frustrated embarrassed insecure confident disappointed betrayed blessed',
)
/** Big ideas you can't point a camera at. */
const ABSTRACT = set(
  'life death time soul heart mind truth lie lies freedom power success failure fame money destiny fate dream dreams faith trust respect loyalty struggle journey purpose meaning reality world forever eternity past future memory memories beauty strength weakness justice chaos darkness moment feeling feelings emotion emotions thought thoughts reason change growth energy spirit passion greatness legacy',
)
export type Sense = 'sight' | 'sound' | 'touch' | 'smell' | 'taste'
export const SENSES: Record<Sense, { emoji: string; list: Set<string> }> = {
  sight: { emoji: '👁️', list: set('red blue green yellow orange purple pink black white grey gray brown gold golden silver bright dim dark shadow shine shiny glow glowing flash flicker flickering glitter sparkle blur blurry foggy cloudy neon faded pale colour color look watch stare staring glance mirror window rusty dusty stain stained cracked round square striped') },
  sound: { emoji: '👂', list: set('loud quiet silent silence hum humming buzz buzzing ring ringing knock knocking whisper whispering scream screaming shout shouting echo thunder crackle click clicking tick ticking creak creaking bang slam slamming hiss sing singing cry crying laugh laughing siren rattle rattling drip dripping beep growl howl murmur squeak') },
  touch: { emoji: '✋', list: set('hot cold warm cool freezing icy wet dry damp soft hard rough smooth sharp sticky sweaty heavy light itch itchy sting stinging burn burning shiver shivering tingle numb press grip squeeze touch brush scratch blister leather wool velvet gravel prickle ache aching') },
  smell: { emoji: '👃', list: set('smell scent stink stinks stench perfume cologne smoke smoky gasoline petrol bleach incense musty fresh rotten sweaty mould mold floral reek odour odor aroma') },
  taste: { emoji: '👅', list: set('taste sweet sour bitter salty salt spicy bland sugar honey lemon vinegar coffee mint metallic burnt juicy tongue lick sip chew swallow') },
}
/** Things a person or object does that you could film. */
const ACTIONS = set(
  'walk run ran drive drove sit sat stand stood kick kicked throw threw hold held open opened close closed lock locked fold folded pour poured wash washed wipe wiped climb climbed fall fell drop dropped pack packed carry carried cook cooked eat ate drink drank sleep slept wake woke text texted call called hang hung write wrote pull pulled push pushed turn turned lean leaned wait waited chase chased dig dug sweep swept tie tied button zip break broke tear tore spill spilled stack stacked park parked knock jump jumped crawl dance danced smoke light lit bend bent',
)

export interface LineView {
  text: string
  words: { text: string; mark?: 'feeling' | 'abstract' | 'image' }[]
  /** names = says the feeling directly. shows = has something you could see, hear, touch or film, and names no feeling. */
  kind: 'names' | 'shows' | 'plain'
}

export function feelLens(text: string): LineView[] {
  return text.split('\n').map((line) => {
    const ws = line.split(/(\s+)/).map((t) => {
      const w = words(t)[0]
      if (!w) return { text: t }
      const k = key(w)
      const mark = FEELINGS.has(k) ? ('feeling' as const) : ABSTRACT.has(k) ? ('abstract' as const) : ACTIONS.has(k) || Object.values(SENSES).some((s) => s.list.has(k)) ? ('image' as const) : undefined
      return { text: t, mark }
    })
    const kind = ws.some((w) => w.mark === 'feeling') ? 'names' : ws.some((w) => w.mark === 'image') ? 'shows' : 'plain'
    return { text: line, words: ws, kind }
  })
}

export function sensesUsed(text: string): Record<Sense, string[]> {
  const ws = [...new Set(words(text))]
  return Object.fromEntries((Object.keys(SENSES) as Sense[]).map((s) => [s, ws.filter((w) => SENSES[s].list.has(key(w)))])) as Record<Sense, string[]>
}

/** Which of these words (or simple variants) appear in the text? */
export function findWords(text: string, list: string[]): { word: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const w of words(text)) counts.set(key(w), (counts.get(key(w)) ?? 0) + 1)
  return list.map((word) => ({ word, count: counts.get(key(words(word)[0] ?? '')) ?? 0 })).filter((x) => x.count > 0)
}
