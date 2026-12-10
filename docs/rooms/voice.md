# 🎶 Voice — singing

All scoring here is objective (pitch in cents, time held, notes matched). Every drill opens with a short lesson and playable examples.

## Core engine
Real-time pitch detection from the mic (YIN/McLeod in an AudioWorklet). Show note name + cents off. Ignore silence/noise below a threshold.

## Drills
- **Range finder → range map.** Find lowest/highest comfortable notes (user confirms "comfortable"). Re-test weekly; chart how range changes. All other drills stay inside this range.
- **Live pitch lane.** Target notes scroll; user's pitch line shows in real time; stay in the lane.
- **Blind mode (fading feedback).** As accuracy improves, the pitch line hides during singing and is revealed after. Auto-advances with success; user can override.
- **Hear it, sing it.** App plays a note or short melody; user sings it back; score pitch + time to lock in.
- **Instant mirror.** Play target note, then the user's recorded note right after, so the gap is heard, not just seen.
- **Steadiness meter.** Hold a note; show drift and wobble over time.
- **Melody Simon.** 2 notes → sing back → 3 notes → 4… Tracks longest sequence.
- **Drone room.** Constant drone tone; sing intervals against it; lesson on hearing "beating" when slightly off.
- **Voice-controlled game.** Pitch moves a character through gaps. Difficulty adapts.
- **Run builder.** A short practice riff (app-generated, not for songs) slowed down, then sped up as accuracy holds.
- **Harmony trainer.** App holds a note; user sings a target interval above/below. Starts with thirds and fifths.
- **Sing over your chords.** User enters a chord progression (from his own beat). App shows which notes belong to each chord and explains why. It shows options; it never writes a melody.
- **Voice care timer.** Tracks loud/high singing minutes per day; warns at a set limit; suggests rest.

## Lessons to include
Pitch and notes, cents, intervals, breath support basics, warm-ups, chest vs head voice, why blind mode exists.
