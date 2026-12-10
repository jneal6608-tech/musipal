# 🎤 Booth — rapping

Timing measurements always apply the latency offset. Lenses are toggles (default off). AI never rates flow, style or bars.

## Part 1 — Rhythm (M3)

### Engine
- Beat player: load an exported BandLab beat (user enters BPM, or detect and confirm) or use built-in click/drum loop.
- Record vocal over beat (headphones). Detect syllable onsets (energy/spectral-flux onset detection), map to the beat grid.

### Flow map
Bars shown as 16-slot grids; each syllable is a dot at its exact position. Compare two takes side by side.

### Lenses (toggles)
- **Pocket:** each syllable's offset ahead of / on / behind the beat, in ms. Shows drag/rush as information, not a grade — laid-back can be a choice.
- **Rhythm:** syllables per bar, density across the verse, rests.
- **Delivery:** loudness and pitch contour across the verse.
- **Breath:** where gaps fall; flags lines that run with no breath room.

### Drills
- **Vanishing metronome.** Click drops out for 2–4 bars, then returns; measures drift when it comes back.
- **Ghost takes.** Best previous take shows as a faint line on the flow map while recording.
- **Tempo ladder.** Same verse at increasing BPM; moves up when pocket stays within the user's target window.
- **Flow-fill drills.** App plays a rhythm pattern (clicks, no words); user fills it with his own words; score timing match.
- **Flow transplant.** User's own 4 bars + a new rhythm grid each round (straight, triplet, half-time, off-beat). He performs; app measures match.
- **Switch-up trainer.** Forced pattern change every 4 bars.
- **Flow transcription.** User listens to a verse he loves and taps its syllable rhythm into the grid by ear; then writes new words of his own to fit it.
- **Two-voice meter.** Record the same bar in two deliveries (e.g. "ambition voice" vs "natural voice"); compare speed, loudness, pitch side by side.

## Part 2 — Words (M4)

### Engine
Transcription with word timestamps (in-browser Whisper via transformers.js if performance allows on the Chromebook; otherwise plan a later option). Phonetic dictionary (CMU dict) for rhyme detection.

### Features
- **Clarity test.** Compare what the transcriber heard with the user's typed lyrics; highlight words it couldn't make out. Objective, not a grade on style.
- **Rhyme scheme lens.** Color-code by vowel sound; show end, internal and multi-syllable rhymes.
- **Rhyme sprint.** Word + 30 seconds; count rhymes said; mark multis.
- **Freestyle word drops.** During a freestyle, a word flashes to work in within 2 bars. User can load words from his own memory-mining list.
- **Constraint cards.** Random rule (e.g. only internal rhymes, start every bar on the "and", one-syllable words only).

### Wordplay
- **Lessons + examples:** double meanings, homophones, flips, extended metaphors, setup & payoff. Examples on unrelated subjects.
- **Double-meaning forge + two-color meaning map:**
  1. App gives a word with two meanings.
  2. User writes a bar.
  3. User marks support words for meaning 1 (blue) and meaning 2 (orange) and marks the pivot word.
  4. App checks structure only: ✅ meaning 1 has support, ✅ meaning 2 has support, ✅ pivot marked; ⚠️ if a color is empty, explain that the second meaning has nothing holding it up yet.
  No grade, no AI verdict.
- **Sound-alike finder.** Homophones/near-sounds for a word as raw material.
- **Setup & payoff marking.** User marks which part is setup and which is payoff; app checks both are marked.
- **Wordplay map.** User tags his lines by wordplay type; see which types he uses most / never.
- **Extras:** Friend test log (what did they hear — one meaning or both), own-call re-check a week later, **Ask the Coach** (explains how double meanings work using invented examples; never touches the user's bar).
