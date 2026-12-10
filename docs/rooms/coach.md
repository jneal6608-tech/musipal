# 🧠 Coach — sessions, difficulty, explanations

## Daily session builder
20–30 minutes: warm-up → weakest skill (from objective drill data) → a game → one creative rep the user does on his own.

## Auto difficulty
Every objective drill adjusts to keep success around 80%.

## Spaced comeback
Intervals, chord sounds, flow patterns, wordplay types return on a spaced schedule before they'd be forgotten.

## AI use — allowed and not allowed
**Allowed:**
- Explaining concepts in beginner language ("explain like I'm new").
- After a take: one focus point to work on, based only on objective measurements (e.g. "you rushed bar 3 by ~60 ms — try the vanishing metronome at a slower tempo").
- Ask the Coach (including in wordplay): how a technique works, using examples on unrelated subjects.

**Never:**
- Grade, rate, score or judge anything subjective.
- Write, rewrite, finish or suggest lines, melodies, chords or beats for the user's songs.
- Read or use the user's drafts or vault to create examples.

## Modes
1. **Copy-prompt mode (build first, free):** the app assembles a prompt (the rules above + the question + relevant objective data) for the user to paste into Claude.
2. **API mode (later, optional):** a small serverless function holds the Anthropic API key and calls the model with the same system prompt. Key never in client code. Show an approximate monthly usage counter.

## Progression (completed here)
- **Boss challenges** with objective criteria (e.g. 16 bars with two flow switches and pocket within ±40 ms; hold a harmony 8 bars in blind mode).
- **Then vs now:** monthly, play the first take next to the newest one for the same drill.
