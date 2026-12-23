import { expect, it } from 'vitest'
import { parseChord } from '../../audio/chords'
import { className } from '../../audio/notes'
import { applyChange, checkPuzzle, emptyAnswer, makePuzzle, puzzleLoop, randomLoop, type Change } from './practice'

it('puzzles are always solvable: the true settings score full marks', () => {
  for (let level = 0; level < 12; level++)
    for (let n = 0; n < 40; n++) {
      const p = makePuzzle(level)
      const a = { ...emptyAnswer(), bpm: p.bpm, swing: p.swing, kick: p.kick, snare: p.snare, ghosts: p.ghosts, hats: p.hats, roll: p.roll, bass: (p.bass?.map(className) ?? ['', '']) as [string, string], chords: p.chords ?? (['', ''] as [string, string]) }
      expect(checkPuzzle(p, a).every((c) => c.ok)).toBe(true)
      expect(checkPuzzle(p, emptyAnswer()).some((c) => !c.ok)).toBe(true)
      expect(p.chords?.every((c) => parseChord(c)) ?? true).toBe(true)
      const l = puzzleLoop(p)
      for (const h of [...Object.values(l.drums).flat(), ...l.notes]) expect(h!.slot).toBeLessThan(32)
    }
})
it('every change really changes the loop', () => {
  for (const ch of ['drums', 'bass', 'highs', 'reverb', 'tempo', 'hats', 'kick'] as Change[]) {
    const l = randomLoop()
    const c = applyChange(l, ch, 8)
    expect(Object.keys(c.fx).length > 0 || JSON.stringify(c.loop) !== JSON.stringify(l)).toBe(true)
  }
})
