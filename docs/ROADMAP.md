# Roadmap

Build in order. Each milestone should leave the app usable. Check items off as they're done.

## M0 — Setup
- [x] Vite + React + TypeScript project, runs locally and in Chrome on the Chromebook
- [x] Deployed to a free static host with a working URL
- [x] Basic layout + navigation for five rooms (empty placeholders)
- [x] Works offline + installable as an app (added by user request)

## M1 — The shell (see docs/rooms/shell.md)
- [x] Mic permission flow with a plain-English explanation
- [x] Latency calibration (headphones) — stored and applied to all timing
- [x] Recorder + take archive (IndexedDB), dated, tagged by room/drill, playback
- [x] Lesson component + tappable Glossary component
- [x] Settings with lens toggles
- [x] Keeper vault (save lines, melodies, flows, loops)
- [x] Progress store + basic skill tree view (branches fill in as rooms ship)

## M2 — Voice room (see docs/rooms/voice.md)
- [x] Real-time pitch detection
- [x] Range finder → range map
- [x] Live pitch lane with target notes + blind mode (fading feedback)
- [x] Hear it, sing it + instant mirror
- [x] Steadiness meter
- [x] Melody Simon
- [x] Drone room
- [x] Voice-controlled game
- [x] Run builder
- [x] Harmony trainer
- [x] Sing over your chords
- [x] Voice care timer
- [x] Lessons + examples for each drill

## M3 — Booth: rhythm (see docs/rooms/booth.md)
- [ ] Metronome + beat player (load a BandLab export or built-in click/drum loop)
- [ ] Record over beat; syllable onset detection
- [ ] Flow map (16-slot grid per bar)
- [ ] Lenses: pocket, rhythm, delivery, breath (all toggles)
- [ ] Vanishing metronome
- [ ] Ghost takes
- [ ] Tempo ladder
- [ ] Flow-fill drills
- [ ] Flow transplant
- [ ] Switch-up trainer
- [ ] Flow transcription (tap by ear)
- [ ] Two-voice meter

## M4 — Booth: words
- [ ] Transcription of takes (word timings)
- [ ] Clarity test
- [ ] Rhyme scheme lens (vowel color-coding)
- [ ] Rhyme sprint
- [ ] Freestyle word drops
- [ ] Constraint cards
- [ ] Wordplay lessons + examples
- [ ] Double-meaning forge with two-color meaning map
- [ ] Sound-alike finder
- [ ] Setup & payoff marking
- [ ] Wordplay map
- [ ] Friend test log + own-call re-check

## M5 — Notebook (see docs/rooms/notebook.md)
- [ ] Editor for drafts, saved locally
- [ ] Crutch-word tracker (on by default)
- [ ] Optional lenses: "make them feel it" (show vs tell + abstract words), senses tracker
- [ ] One feeling, five scenes + Feeling Library
- [ ] Object rule, zoom ladder, rewrite ladder drills
- [ ] Optional banned-words drill
- [ ] Re-read a week later (self-rating only)

## M6 — Studio (see docs/rooms/studio.md)
- [ ] Ear gym: frequency, chord quality, BPM, spot-the-difference
- [ ] Beat puzzles (generate → rebuild in BandLab → reveal → compare)
- [ ] Chord feelings lab (on-screen keys + optional MIDI keyboard)
- [ ] Mix doctor (objective analysis of uploaded beats + lessons)
- [ ] Finish timer
- [ ] Feeling prompts
- [ ] Lessons + before/after audio examples

## M7 — Coach + full progression (see docs/rooms/coach.md)
- [ ] Daily session builder
- [ ] Auto difficulty across objective drills
- [ ] Spaced comeback scheduler
- [ ] Ask the Coach — copy-prompt mode (free)
- [ ] One focus point after a take (objective measurements only)
- [ ] Boss challenges
- [ ] Then vs now monthly comparison
- [ ] Optional: serverless API mode for the Coach (key stays server-side)
