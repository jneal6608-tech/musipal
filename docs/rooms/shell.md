# Shell — shared systems

## Navigation
Home screen with today's session (once the Coach exists), the five rooms, the Keeper vault and the progress view.

## Mic permission
Explain in plain words why the mic is needed and that recordings stay on this device.

## Latency calibration (required before timing drills)
Browsers add delay between playing a click and recording it. Without correcting this, pocket measurements are wrong.
- Calibration routine: play clicks; user taps or claps along (or a loopback measurement), compute average offset.
- Store the offset; apply to every timing measurement.
- Recommend wired headphones; warn that Bluetooth adds large, unstable delay.
- Re-calibrate prompt if the output device changes.

## Recorder + take archive
- Record from any drill; save audio + metadata (date, room, drill, BPM, settings, objective results).
- Archive view: filter by room/drill/date; play; compare two takes side by side.
- Storage: IndexedDB. Show storage used; allow export/delete.

## Lessons + glossary
- `Lesson` component: short steps, text + playable audio examples, then "try it."
- `Term` component: any technical word is tappable → plain-English explanation + example.
- Every measurement displays a "why this matters" note.
- Examples always on unrelated subjects (CLAUDE.md Rule 3).

## Settings
- Lens toggles per room (default OFF except Notebook crutch words).
- Headphones / latency, default BPM, voice care limits.

## Keeper vault
Save lines, melodies (audio), flows (grid patterns + audio), loops. Tag by feeling. Searchable. The app never edits vault content.

## Progression (basic in M1, completed in M7)
- Skill tree branches: Pocket, Flow, Rhyme & Wordplay, Pitch, Ear, Production, Writing.
- Progress comes from practice and objective drill results only.
- Then-vs-now and boss challenges arrive in M7.
