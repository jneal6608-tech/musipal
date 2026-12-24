# CLAUDE.md — MusicPal

## Rule #1 — the most important rule in this project
**The user is the only creative voice in anything he makes.** This app teaches, explains and measures. It never creates.
- Never generate lyrics, bars, hooks, melodies, chord progressions or beats *for the user's songs*.
- Never rewrite, finish or "improve" the user's lines. Never suggest replacement lines.
- The only things the app may generate are **practice material**: beat puzzles to rebuild, target notes to sing, rhythm patterns to fill, drone tones, ear-training audio, and teaching examples.

## Rule #2 — no subjective grading
- Code may score only what is **objectively measurable**: pitch accuracy (cents), timing against the beat (ms), note hold steadiness, whether a beat puzzle was rebuilt correctly, whether a checklist item is present.
- AI never gives a number, rating, grade, verdict or pass/fail on anything subjective: writing, flow choices, style, tone, sound, taste.
- AI is used only for **explanations** (teaching concepts) and **feedback on what to work on**, based on objective measurements.
- Ratings of the user's creative work come only from the user himself.

## Rule #3 — examples are always on unrelated subjects
Teaching examples appear throughout every room, but they must never use the user's topics, drafts, story or saved material. If the user is writing about heartbreak, examples are about something unrelated (a car breaking down, a chess game). Examples teach technique without planting ideas.

## Rule #4 — beginner-friendly everywhere
The user is new to rapping, singing and production.
- Every room opens with short lessons before its drills.
- Every technical term is tappable for a plain-English explanation (shared Glossary component).
- Every measurement shows a "why this matters" note.
- No jargon in UI copy without an explanation.

## Rule #5 — lenses are opt-in
Analysis lenses default to OFF unless a spec says otherwise. The user turns on what he wants. (Exception: crutch-word tracking in the Notebook is on by default.)

## Platform
- Runs in Chrome on an Asus Chromebook CX15. Assume modest CPU/RAM; keep audio processing efficient.
- Web app, browser-only for everything except the Coach's AI calls.
- User records with wired headphones; latency calibration is required before any timing measurement.
- The user makes beats in the built-in Production lab (`src/rooms/studio/lab/`) or in BandLab. BandLab exports must keep working everywhere a beat can be loaded.
- The lab is an instrument, not a producer (Rule #1): it ships with sounds only. Projects start empty. No preset patterns, no suggested notes, no "generate" button.

## Stack (confirmed in M0)
- Vite + React + TypeScript.
- Web Audio API for playback, metronome, recording, analysis (AudioWorklet where real-time).
- Pitch detection: McLeod via the `pitchy` library, about 40 times a second on the main thread (`src/rooms/voice/singer.ts`). Move it to an AudioWorklet if it stutters on the Chromebook.
- Storage: IndexedDB via Dexie for takes, drafts, progress. No account system for v1.
- Hosting: GitHub Pages, deployed automatically on push to `main`. Installable + offline (PWA).
- AI Coach: starts in **copy-prompt mode** (app builds a prompt the user pastes into Claude — no API cost). Later: a small serverless function holding the Anthropic API key. Never put the API key in client code.

## How to work in this repo
- Read `docs/VISION.md`, `docs/ROADMAP.md` and the relevant `docs/rooms/*.md` before starting work.
- **Plan before editing.** Propose a plan for the current milestone and wait for approval.
- Build one milestone at a time. Keep each change small and working. Commit after each working step.
- Explain what you built in plain language — the user is learning to build too.
- Update the checkbox in `docs/ROADMAP.md` when a milestone item is done.
- Pushing straight to `main` is approved for planned milestone work (it deploys the live site). **Major creative/design changes must be proposed first and go through a pull request.**
- The user tests each milestone (module) as a whole, not every small step.
- All timing measurements must apply the latency offset via `correctTime()` (`src/shell/latency/analysis.ts`).
