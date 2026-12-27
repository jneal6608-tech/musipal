# MusicPal: from beat maker to full music studio

Plan for `jneal6608-tech/musipal`, written 24 December 2026 from the code on branch `claude/modest-thompson-ybm9qb` (the Production lab). Status: **approved 24 December 2026.** On 26 December 2026 the user asked for milestones 2 to 8 to be built in one go, instead of stopping after each. Progress is ticked off in `docs/ROADMAP.md`.

## The goal

Make a whole song in one place: build the beat, record vocals over it, mix it, and export a finished track or separate files. Every sound, note and word comes from you.

**It works if** you can open a project next week, pick up where you left off, and finish a song without needing another app.

**It fails if** it starts making creative choices for you, loses a recording, or gets too heavy for the Chromebook.

## What's there now

The lab already has a drum grid, a note editor (808, keys, pad, pluck), your own sounds, patterns arranged into a song, a mixer with EQ and reverb, undo, autosave and WAV export.

Reading the code turned up five things this plan has to deal with:

1. **There are no vocal tracks.** Every sound belongs to a repeating pattern. A verse needs to sit at one place in the song instead.
2. **Booth recordings are practice quality.** They are saved at 16 kHz (`encodeWav` in `src/audio/wav.ts`), which is fine for measuring timing and too dull for a song. Studio vocals need their own full-quality recording path.
3. **There is no backup.** Projects live only in Chrome on this Chromebook. Clearing Chrome's data would erase them.
4. **The limiter delays the beat by about 6 ms** (`LOOKAHEAD` in `lab/engine.ts`), and the headphone calibration clicks don't pass through it. Vocals would land slightly late unless recording allows for this.
5. **A long recording sits in memory until you press stop.** A crash would lose it.

## Rules that don't change

Everything in `CLAUDE.md` still applies. For the studio, that means:

- Projects, tracks and effects start empty or neutral. No generated notes, patterns, lyrics or melodies.
- No automatic mixing, no "suggested settings", no ratings.
- Every new term gets a glossary entry, and every new tool gets a short lesson with an unrelated example.
- Original recordings are never changed. Trims, fades and effects are settings stored beside them.
- BandLab exports keep working everywhere a beat can be loaded.

## Approaches considered

| Approach | Good | Bad |
|---|---|---|
| **A. Grow the lab (chosen)** | Reuses the working engine, editor, saving and calibration. Useful after every milestone. | The song screen and mixer need real changes. |
| B. Build a separate studio app | Clean start | Rebuilds what already works, and splits your projects in two |
| C. Adapt an open-source studio | Many features at once | Someone else's large codebase, licence rules to follow, and MusicPal's teaching would have to be added back in |
| D. Keep recording vocals in BandLab | Works today with no building | Songs stay split across apps |

D stays available the whole time. **Don't wait for this to be finished before recording a song.**

## Milestones

Build them in order. The app must work after each one, so you can stop anywhere.

**Target for today: 1 to 5. Later: 6 to 8.**

### 1. Safety first

- Merge the existing Production lab branch into `main` and confirm the live site works.
- **Project file:** save any project, with its audio, as one `.musicpal` file and open it again on any computer.
- **Back up everything:** one button in Settings for projects, takes, vault, drafts and progress, plus restore. Show the date of the last backup.
- Older projects open without changes.

**Done when:** a project saved to a file, deleted, then opened from that file sounds identical.

### 2. Vocal tracks

- Add a **Vocal** track type, and turn Arrange into a left-to-right timeline: song blocks on top, vocals with waveforms underneath.
- Press record, get a one-bar count-in, and perform over the song from any point.
- Before the first recording, check the mic level, wired headphones and calibration. Warn about Bluetooth.
- Move, trim, split, fade, mute and change the volume of any recording.
- Vocals stay attached to their song block. Move the verse and its vocals move too. Delete a block and its vocals go to an **Unplaced** tray.
- Save audio every two seconds while recording, and offer to recover it after a crash.

**Done when:** claps recorded on the beat play back within 10 ms of it, and closing the tab mid-recording loses no more than about two seconds.

### 3. Takes

- **Loop record:** repeat a section and keep every pass as a take.
- **Best-of:** drag across takes to choose which one plays where. Joins get a tiny crossfade so they don't click.
- **Punch in:** re-record one line, with a bar of lead-in.
- **Double:** add a second vocal track with the same settings for doubles and ad-libs.

**Done when:** you can build one verse from three takes with no clicks at the joins.

### 4. Effects

- Each track gets an effects chain you can reorder and switch on or off: noise gate, compressor, saturation, filter, chorus, and delay in time with the beat.
- Add **Beat** and **Vocals** group sliders, so you can balance the two with one move.
- Add level meters with a clear clipping light.
- **Kick duck:** an optional dip in the 808 each time your kick hits.
- **Freeze:** turn a heavy track into audio temporarily to save power. Unfreeze at any time.
- Give each effect a lesson with a before and after.

**Done when:** exports match what you hear live, and no effect shifts a track by more than 1 ms.

### 5. Separate exports

- Export the full song, the instrumental, the vocals only, or every track as its own WAV in one zip.
- All files start at the same moment and have the same length, so they line up when dropped into BandLab.
- File names include the project, track and BPM.

**Done when:** with the limiter off, the separate files added together match the full export.

### 6. Changes over time

- Draw volume, pan, filter, reverb and delay changes along the timeline. They follow their block when it moves.

### 7. Synth

- Shape your own sound: two oscillators plus noise, filter, envelope, slow wobble (LFO) and glide.
- Start from one plain tone and save your own sounds. No melody or pattern comes with it.

### 8. Chop

- Cut any recording into pads, play it across the keys, reverse it and loop part of it.

## Left out on purpose

- **Pitch correction (Auto-Tune style).** MusicPal is teaching you to sing, so I left it out. It could also be an instrument you control, so it can be added if you want it.
- MP3 export, plugins from other companies, working with other people, and a phone version.
- Stretching vocals to a new tempo. If you change the BPM after recording, the app warns you and offers to make a copy first.

## Notes for the builder

**Data (`lab/project.ts`, `db/db.ts`)**

- Add `'vocal'` to `Track.kind`. New fields are optional, and one `upgrade(project)` function fills defaults on load.
- Every recording is a region: `{ id, block, at, length, takes, picks, gain, fadeIn, fadeOut, mute }`. `block` is a song block id and `at` is its position in 16ths from the start of that block. `picks` says which take plays for each part. A region with one take uses the same structure, so milestone 3 needs no migration.
- A region whose block is gone is unplaced: visible in the tray, silent in playback and export.
- The timeline's end is the later of the last block and the last region.
- Record new audio ids in `project.audio` so undo and project deletion keep working. Offer a manual clean-up for unused takes.
- Store recording pieces in a new Dexie table (database version 4), then join them into one WAV when recording stops.

**Recording**

- Reuse `openMic()` and `startCapture()`. Save mono 24-bit WAV at the device's own sample rate, about 8.6 MB a minute at 48 kHz. Do not reuse `encodeWav`'s 16 kHz default.
- Use `correctTime()` with the saved calibration. Add the limiter's 6 ms when the limiter is on.
- Keep the audio just before the region starts, so an early syllable can be recovered by trimming.
- Don't play the live mic back through the app. The delay would throw off the performance.

**Sound engine (`lab/engine.ts`)**

- Vocals are long sounds, so starting mid-song must start them part-way through.
- Live playback and `renderProject()` must share the same code for vocals and effects.
- Chain order: effects, EQ, pan, volume, group, master.
- Chrome's built-in compressor adds 6 ms. Write the track compressor and gate as AudioWorklets with no look-ahead, and load them in both live and offline contexts.
- Compute the kick duck from the kick's own hits.
- `renderPart()` is mono. Make it stereo before the synth milestone.
- For separate files, reuse rendered parts, skip the limiter, and apply one shared volume change to every file if any would clip.

**Chromebook limits**

- Decode only takes that are being played. Decoded audio takes about 11.5 MB per minute per track.
- Draw waveforms once and keep the result. Move the playhead without redrawing React.
- Test a project with 10 beat tracks and 6 vocal tracks on the real Chromebook at milestones 2 and 4.

**Tests**

- Region placement after blocks move, repeat or are deleted; take joins; timing correction with the limiter on and off; recovery after a crash; old projects loading; project files surviving a save and reopen; each effect's delay; separate files adding up to the full mix.
- Existing tests and the build must pass before every merge.
- Microphone timing can't be proven automatically. It needs your clap test.

**Working order**

- Use a branch and a pull request for each milestone, since `CLAUDE.md` asks for that on major changes.
- After each one, stop with a short test list. Milestone 3 must wait for the clap test in milestone 2.
- If a test is waiting on you, build milestone 5's instrumental and beat-track exports next, because they don't need the microphone.

## Message to start the build

> Read `CLAUDE.md` and `docs/STUDIO_PLAN.md`. The plan is approved. Build milestone 1 on its own branch, run the tests and the build, open a pull request, and give me a short list of what to test. Don't start milestone 2 until I say so.
