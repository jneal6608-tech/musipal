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
- [x] Metronome + beat player (load a BandLab export or built-in click/drum loop)
- [x] Record over beat; syllable onset detection
- [x] Flow map (16-slot grid per bar)
- [x] Lenses: pocket, rhythm, delivery, breath (all toggles)
- [x] Vanishing metronome
- [x] Ghost takes
- [x] Tempo ladder
- [x] Flow-fill drills
- [x] Flow transplant
- [x] Switch-up trainer
- [x] Flow transcription (tap by ear)
- [x] Two-voice meter

## M4 — Booth: words
- [x] Transcription of takes (word timings)
- [x] Clarity test
- [x] Rhyme scheme lens (vowel color-coding)
- [x] Rhyme sprint
- [x] Freestyle word drops
- [x] Constraint cards
- [x] Wordplay lessons + examples
- [x] Double-meaning forge with two-color meaning map
- [x] Sound-alike finder
- [x] Setup & payoff marking
- [x] Wordplay map
- [x] Friend test log + own-call re-check

## M5 — Notebook (see docs/rooms/notebook.md)
- [x] Editor for drafts, saved locally
- [x] Crutch-word tracker (on by default)
- [x] Optional lenses: "make them feel it" (show vs tell + abstract words), senses tracker
- [x] One feeling, five scenes + Feeling Library
- [x] Object rule, zoom ladder, rewrite ladder drills
- [x] Optional banned-words drill
- [x] Re-read a week later (self-rating only)

## M6 — Studio (see docs/rooms/studio.md)
- [x] Ear gym: frequency, chord quality, BPM, spot-the-difference
- [x] Beat puzzles (generate → rebuild in BandLab → reveal → compare)
- [x] Chord feelings lab (on-screen keys + optional MIDI keyboard)
- [x] Mix doctor (objective analysis of uploaded beats + lessons)
- [x] Finish timer
- [x] Feeling prompts
- [x] Lessons + before/after audio examples

## M7 — Coach + full progression (see docs/rooms/coach.md)
- [x] Daily session builder
- [x] Auto difficulty across objective drills
- [x] Spaced comeback scheduler
- [x] Ask the Coach — copy-prompt mode (free)
- [x] One focus point after a take (objective measurements only)
- [x] Boss challenges
- [x] Then vs now monthly comparison
- [ ] Optional: serverless API mode for the Coach (key stays server-side)

## Production lab (see docs/rooms/studio.md)
- [x] Drum step grid with built-in kit, loudness, rolls, swing
- [x] Note editor with 808, keys, pad, pluck
- [x] The user's own sounds: trim, pitch, tempo match
- [x] Play in with computer keys or a MIDI keyboard
- [x] Patterns arranged into a song
- [x] Mixer: volume, pan, EQ, reverb, mute/solo, limiter
- [x] Autosave, undo/redo, several projects
- [x] WAV export, to the Booth, to the vault

## Full studio (see docs/STUDIO_PLAN.md)
### 1. Safety first
- [x] Production lab merged into `main`
- [ ] Live site confirmed working
- [x] Project files: save a project with its sounds, open it on any computer
- [x] Back up and restore everything, with the date of the last backup
- [x] Older projects open without changes
### Later milestones
- [x] 2. Vocal tracks: a timeline, full-quality recording lined up with the beat, saved every 2 seconds, recovery after a crash
- [ ] Clap test on the Chromebook: record claps on the beat and check they line up (only tested with a simulated mic so far)
- [x] 3. Takes: loop record, best-of, punch in, double
- [x] 4. Effects: gate, compressor, saturation, filter, chorus, delay, kick duck, Beat and Vocals sliders, meters, freeze
- [x] 5. Separate exports: full song, instrumental, vocals only, every track in one zip
- [x] 6. Changes over time: lines for volume, pan, filter, reverb and delay
- [x] 7. Synth
- [x] 8. Chop: pads, across the keys, backwards, repeat a part
