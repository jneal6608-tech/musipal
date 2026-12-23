import { className, pitchClass } from './notes'

export interface Quality {
  suffix: string
  steps: number[]
  name: string
  /** Plain-English reason it feels the way it does. */
  why: string
}

export const QUALITIES: Quality[] = [
  { suffix: '', steps: [0, 4, 7], name: 'major', why: 'The middle note sits a wide 4 steps above the root, which most people hear as bright and settled.' },
  { suffix: 'm', steps: [0, 3, 7], name: 'minor', why: 'The middle note is one step lower than in a major chord. That single step is why it feels darker or sadder.' },
  { suffix: '7', steps: [0, 4, 7, 10], name: 'dominant 7th', why: 'The added 7th clashes a little with the middle note, so the chord leans forward, as if asking to move on.' },
  { suffix: 'maj7', steps: [0, 4, 7, 11], name: 'major 7th', why: 'A top note just under the root softens the bright major sound into something dreamy.' },
  { suffix: 'm7', steps: [0, 3, 7, 10], name: 'minor 7th', why: 'A minor chord with a softer extra note on top, so it feels mellow instead of plainly sad.' },
  { suffix: 'dim', steps: [0, 3, 6], name: 'diminished', why: 'Both gaps are small and the outer notes clash, so it sounds tense and unstable.' },
  { suffix: 'aug', steps: [0, 4, 8], name: 'augmented', why: 'Every gap is the same size, so your ear cannot find "home". That feels uneasy or floating.' },
  { suffix: 'sus2', steps: [0, 2, 7], name: 'suspended 2nd', why: 'There is no middle note to say major or minor, so it feels open and undecided.' },
  { suffix: 'sus4', steps: [0, 5, 7], name: 'suspended 4th', why: 'The middle note is pushed up and wants to drop back, which creates a gentle pull.' },
  { suffix: 'dim7', steps: [0, 3, 6, 9], name: 'diminished 7th', why: 'Built entirely from small equal gaps, so it is about as tense as a chord gets.' },
  { suffix: 'm7b5', steps: [0, 3, 6, 10], name: 'half-diminished', why: 'A tense diminished base with a softer note on top: uneasy, but less sharp.' },
  { suffix: '5', steps: [0, 7], name: 'power chord', why: 'Only two notes and no middle one, so it is strong but neither happy nor sad.' },
]

export interface Chord {
  root: number // 0-11
  quality: Quality
  label: string
}

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const ALIASES: Record<string, string> = { M: '', maj: '', major: '', min: 'm', minor: 'm', '-': 'm', M7: 'maj7', min7: 'm7', '-7': 'm7', '°': 'dim', o: 'dim', '+': 'aug', sus: 'sus4' }

/** Understands names like C, Am, F#m7, Bbmaj7. Returns null if it can't. */
export function parseChord(text: string): Chord | null {
  const m = /^\s*([A-Ga-g])([#♯b♭]?)([^/\s]*)(?:\/\S*)?\s*$/.exec(text)
  if (!m) return null
  const root = pitchClass(LETTERS[m[1].toUpperCase()] + (/[#♯]/.test(m[2]) ? 1 : /[b♭]/.test(m[2]) ? -1 : 0))
  const suffix = m[3] in ALIASES ? ALIASES[m[3]] : m[3]
  const quality = QUALITIES.find((q) => q.suffix === suffix)
  return quality ? { root, quality, label: `${m[1].toUpperCase()}${m[2]}${suffix}` } : null
}

/** Name a set of played notes. The lowest note is tried as the root first. */
export function nameChord(midis: number[]): { chord: Chord; inversion: boolean } | null {
  const sorted = [...midis].sort((a, b) => a - b)
  const pcs = [...new Set(sorted.map(pitchClass))]
  if (pcs.length < 2) return null
  for (const root of pcs) {
    const steps = pcs.map((p) => (p - root + 12) % 12).sort((a, b) => a - b)
    const q = QUALITIES.find((x) => x.steps.length === steps.length && x.steps.every((s, i) => s === steps[i]))
    if (q) return { chord: { root, quality: q, label: className(root) + q.suffix }, inversion: root !== pitchClass(sorted[0]) }
  }
  return null
}

export const chordMidis = (c: Chord, base = 48): number[] => {
  const root = base + ((c.root - pitchClass(base) + 12) % 12)
  return c.quality.steps.map((s) => root + s)
}

export const stepRole = (step: number): string =>
  ({ 0: 'root (home)', 2: '2nd', 3: 'minor 3rd (the sad note)', 4: 'major 3rd (the bright note)', 5: '4th', 6: 'flat 5th (tense)', 7: '5th (strong)', 8: 'raised 5th', 9: '6th', 10: '7th (leans forward)', 11: 'major 7th (dreamy)' })[step] ?? ''

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11]
const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10]
const ROLES_MAJOR = ['Home. Everything feels settled here.', 'A gentle step away from home that likes to keep moving.', 'Soft and in between: close to home, but wistful.', 'Lifts away from home, open and hopeful.', 'Tension. It strongly wants to fall back home.', 'The sad cousin of home. It shares two of its three notes.', 'Unstable. It leans hard towards home.']
const ROLES_MINOR = ['Home. Dark, but settled.', 'Tense and unstable, asking to move.', 'A bright window: the major chord that shares most of home’s notes.', 'Darker and deeper, a sigh away from home.', 'A soft pull back towards home.', 'Wide and dramatic. It often feels like a big reveal.', 'Restless, a step below home and leaning towards it.']

/** What a chord does inside a key: its job if it belongs, or why it stands out if it doesn't. */
export function chordInKey(ch: Chord, key: number, minor: boolean): { inKey: boolean; text: string } {
  const scale = minor ? MINOR_SCALE : MAJOR_SCALE
  const at = pitchClass(ch.root - key)
  const outside = ch.quality.steps.map((s) => pitchClass(at + s)).filter((n) => !scale.includes(n))
  const degree = scale.indexOf(at)
  if (!outside.length && degree >= 0) return { inKey: true, text: (minor ? ROLES_MINOR : ROLES_MAJOR)[degree] }
  const other = minor ? MAJOR_SCALE : MINOR_SCALE
  const borrowed = ch.quality.steps.every((s) => other.includes(pitchClass(at + s)))
  if (minor && at === 7 && ch.quality.steps[1] === 4) return { inKey: false, text: 'A very common visitor: raising one note makes the pull back home much stronger than usual.' }
  return {
    inKey: false,
    text: `${borrowed ? `Borrowed from ${minor ? 'the major' : 'the minor'} version of this key.` : 'From outside this key.'} It surprises the ear because ${outside.map((n) => className(key + n)).join(' and ')} ${outside.length > 1 ? 'don’t' : 'doesn’t'} normally appear here.`,
  }
}
