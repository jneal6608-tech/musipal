/** Note maths. Notes are numbered like piano keys (MIDI numbers): 60 = C4, 69 = A4 = 440 Hz. */
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export const midiToFreq = (m: number): number => 440 * 2 ** ((m - 69) / 12)
export const freqToMidi = (f: number): number => 69 + 12 * Math.log2(f / 440)
export const pitchClass = (m: number): number => ((Math.round(m) % 12) + 12) % 12
export const noteName = (m: number): string => `${NAMES[pitchClass(m)]}${Math.floor(Math.round(m) / 12) - 1}`
export const className = (pc: number): string => NAMES[((pc % 12) + 12) % 12]
/** How far (in cents) a sung note is from a target. Positive = sharp (too high). */
export const centsOff = (midi: number, target: number): number => (midi - target) * 100

export const INTERVALS: { semis: number; name: string; short: string }[] = [
  { semis: 0, name: 'Unison (same note)', short: 'unison' },
  { semis: 3, name: 'Minor third', short: 'min 3rd' },
  { semis: 4, name: 'Major third', short: 'maj 3rd' },
  { semis: 5, name: 'Perfect fourth', short: '4th' },
  { semis: 7, name: 'Perfect fifth', short: '5th' },
  { semis: 9, name: 'Major sixth', short: 'maj 6th' },
  { semis: 12, name: 'Octave', short: 'octave' },
]
export const intervalName = (semis: number): string =>
  INTERVALS.find((i) => i.semis === Math.abs(semis))?.name ?? `${Math.abs(semis)} semitones`
