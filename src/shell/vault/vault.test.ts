import { describe, expect, it } from 'vitest'
import type { VaultItem } from '../../db/db'
import { emptyFlow, matchesSearch, normalizeFeelings } from './vault'

const item: VaultItem = {
  createdAt: 0,
  kind: 'line',
  title: 'Night drive',
  text: 'some words here',
  feelings: ['calm', 'lonely'],
}

describe('vault helpers', () => {
  it('normalizes feeling tags', () => {
    expect(normalizeFeelings([' Calm', 'calm', '', 'LONELY '])).toEqual(['calm', 'lonely'])
  })

  it('searches title, text and feelings', () => {
    expect(matchesSearch(item, 'night')).toBe(true)
    expect(matchesSearch(item, 'lonely words')).toBe(true)
    expect(matchesSearch(item, 'angry')).toBe(false)
    expect(matchesSearch(item, '  ')).toBe(true)
  })

  it('makes empty 16-slot bars', () => {
    const f = emptyFlow(2)
    expect(f).toHaveLength(2)
    expect(f[0]).toHaveLength(16)
    expect(f[1].every((x) => x === false)).toBe(true)
  })
})
