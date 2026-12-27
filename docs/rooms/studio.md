# 🎛️ Studio — producing

The user makes beats in the Production lab (below) or in BandLab. The Studio teaches and trains his ear; it never makes beats for his songs. Every concept comes with a beginner lesson and before/after audio examples.

## Ear gym (objective scoring)
- **Frequency guess:** which band was boosted (bass / mids / highs → finer bands as he improves).
- **Chord quality:** major or minor (later: 7ths, sus, diminished).
- **BPM guess.**
- **Spot the difference:** what changed between two versions of a loop (drums, EQ, reverb, volume…).
Auto-difficulty keeps success near 80%.

## Beat puzzles
App synthesizes a simple practice loop with hidden settings (tempo, drum pattern, bass notes, chords). User rebuilds it in the Production lab or BandLab by ear, then reveals the answer and compares (can upload his rebuild for side-by-side listening). Difficulty ladder: boom-bap basics → swing → ghost notes → hi-hat rolls → chords + bass.

## Chord feelings lab
On-screen keys (and Web MIDI if a keyboard is connected). User plays chords; app names them and explains why they feel the way they do (major/minor, tension, borrowed chords). Explains only; never suggests progressions for his songs.

## Mix doctor
User uploads a beat, or picks a loop from the Keeper vault. App measures objective things: clipping, approximate loudness, frequency balance (e.g. heavy low end), sections crowded in one range. Each finding links to a lesson on what it means and how to hear it. It never changes the beat.

## Finish timer
15 minutes to a finished 8-bar loop. Practices finishing.

## Feeling prompts
Prompts like "make a loop that sounds like distance." User makes it in the Production lab or BandLab; can save it to the Keeper vault.

## Production lab
A beat maker inside MusicPal. It is an instrument: it has sounds, and the user puts in every hit and note.
- **Never** ships patterns, melodies or chord progressions, and never suggests or generates any. New projects are empty.
- Drums: 8 built-in drums on a step grid, three loudness levels, rolls, pitch/length per drum.
- Notes: 808 bass, keys, pad and pluck in a note editor. Optional key highlight only shades rows; it never restricts or adds notes.
- The user's own sounds: from a file, the vault or a take. Trim, pitch, match a loop to the project's tempo.
- Play it in: computer keys, a connected MIDI keyboard, or the on-screen piano. Recorded notes snap to the nearest step.
- Patterns of 1, 2 or 4 bars, lined up into a song. Tracks can sit out of a block.
- Mix: volume, pan, 3-band EQ and reverb per track, mute/solo, limiter on the whole beat.
- Export: WAV download, straight into the Booth (tempo already known), or the Keeper vault.
- Projects save automatically on the device, with undo and redo.
- Project files (`.musicpal`) hold a project and all its sounds. Opening one always makes a new project, never replaces one.

### For the builder: saved data
- New project fields must be optional and get their neutral value in `upgrade()` (`lab/project.ts`), so older projects and files keep opening.
- Any new place a project refers to a sound must be added to `audioOf()` and `mapAudio()`, or project files will leave that sound out.
- Full backups (`src/files/backup.ts`) cover every database table automatically. Facts about the computer itself go in its `DEVICE` list, so they don't travel.

### Vocals, mixing and exports (studio milestones 2 to 8)
What the user can do is in `docs/STUDIO_PLAN.md`. How it's built, all in `src/rooms/studio/lab/`:
- **`regions.ts`**: where vocals sit, and trimming, splitting and choosing takes. Pure maths with tests. A region belongs to a song block and stores its place in 16ths from that block's start. A region whose block is gone is unplaced and silent. Nothing here ever changes a recording.
- **`record.ts`**: the mic is written to the `pieces` table every 2 seconds as 24-bit audio, then joined into WAV takes on stop. Leftover pieces mean a crash, and are offered back. Timing uses `correctTime()` plus the limiter's 6 ms when the limiter is on.
- **`engine.ts`**: live playback and `renderProject()` share the same code for notes, vocals, ducks and lines. Exports line notes up 2 seconds ahead, because Chrome slows down badly with a whole song waiting.
- **`mixer.ts`**: effects, then duck, EQ, pan, volume, group, master, limiter. Each group has its own reverb so separate files add up to the full song.
- **`fx.ts`** and **`public/worklets/dynamics-processor.js`**: every effect starts neutral (it changes nothing) and adds no delay. No look-ahead and no oversampling, because both would shift the track.
- **`bounce.ts`**: freezing and the zip of separate files. Frozen audio is 32-bit float, because before the volume slider a track can be louder than a normal WAV holds. A frozen track remembers everything its sound depends on (`freezeKey`). If any of that changes, it plays live again.
- **`demos.tsx`**: before-and-after lesson sounds, made from single repeated notes. Never the user's project.
- Places that refer to sounds must be listed in `audioOf` and `mapAudio` (`project.ts`), or project files will leave them out.
