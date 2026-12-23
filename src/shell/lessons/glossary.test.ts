import { expect, it } from 'vitest'
import { GLOSSARY_BY_ID } from './glossary'

const sources = import.meta.glob('../../**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

it('every tappable word has a glossary entry', () => {
  const missing = Object.entries(sources).flatMap(([file, text]) =>
    [...text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/<Term id="([^"]+)"/g)].filter((m) => !GLOSSARY_BY_ID[m[1]]).map((m) => `${file}: ${m[1]}`),
  )
  expect(Object.keys(sources).length).toBeGreaterThan(20)
  expect(missing).toEqual([])
})
