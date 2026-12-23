// Builds public/data/words.txt from the CMU Pronouncing Dictionary (how words sound)
// and a list of everyday English words. Run once: node scripts/build-words.mjs <folder with wordlist-english>
import { readFileSync, writeFileSync } from 'node:fs'
import { dictionary } from 'cmu-pronouncing-dictionary'
import { PHONES } from './phones.mjs'

const dir = process.argv[2]
const common = new Set([10, 20, 35, 40].flatMap((n) => ['english', 'american'].flatMap((k) => JSON.parse(readFileSync(`${dir}/${k}-words-${n}.json`, 'utf8')))))
const code = new Map(PHONES.map((p, i) => [p, String.fromCharCode(65 + i)]))
const enc = (s) =>
  s
    .split(' ')
    .map((p) => (/\d$/.test(p) ? code.get(p.slice(0, -1)) + p.slice(-1) : code.get(p)))
    .join('')
const out = new Map()
for (const [k, v] of Object.entries(dictionary)) {
  const w = k.replace(/\(\d+\)$/, '')
  if (!/^[a-z'][a-z'-]*$/.test(w)) continue
  if (!out.has(w)) out.set(w, [])
  out.get(w).push(enc(v))
}
// One word per line: word, sounds (alternatives split by /), and * when it is an everyday word.
writeFileSync('public/data/words.txt', [...out].map(([w, p]) => `${w} ${[...new Set(p)].join('/')}${common.has(w) ? '*' : ''}`).join('\n'))
console.log(out.size, 'words,', [...out.keys()].filter((w) => common.has(w)).length, 'everyday')
