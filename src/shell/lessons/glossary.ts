/**
 * Plain-English glossary. Every example is on an unrelated, everyday
 * subject (CLAUDE.md Rule 3) so it teaches the idea without planting
 * lyrics or song ideas.
 */
export interface GlossaryEntry {
  id: string
  term: string
  plain: string
  example: string
}

export const GLOSSARY: GlossaryEntry[] = [
  {
    id: 'latency',
    term: 'Latency',
    plain:
      'A small delay between something happening and you (or the computer) noticing it. In MusicPal it is the time between the app playing a click and the mic recording that sound back.',
    example:
      'A live TV interview over a satellite link: the reporter hears the question a moment late, so there is an awkward pause before they answer.',
  },
  {
    id: 'calibration',
    term: 'Calibration',
    plain:
      'Measuring a built-in error once so it can be corrected every time after. MusicPal measures your latency, then subtracts it from every timing measurement.',
    example: 'A kitchen scale that reads 20 g with nothing on it. You note the 20 g and take it off every weigh-in.',
  },
  {
    id: 'ms',
    term: 'Millisecond (ms)',
    plain: 'One thousandth of a second. Timing in music is measured in milliseconds because the differences are tiny but you can still feel them.',
    example: 'A blink takes about 100–150 ms. A sprinter reacting to the starting gun takes about 150 ms.',
  },
  {
    id: 'loopback',
    term: 'Loopback',
    plain:
      'Letting the app hear its own sound: you hold an earbud against the mic, so the click goes out and straight back in. It is the most exact way to measure latency because no human timing is involved.',
    example: 'Shouting into a canyon and timing the echo to work out how far away the wall is.',
  },
  {
    id: 'bpm',
    term: 'BPM (beats per minute)',
    plain: 'How fast the beat is. 90 BPM means 90 beats every minute. Higher number = faster.',
    example: 'A resting heart beats about 60–80 times a minute — that is 60–80 BPM.',
  },
  {
    id: 'beat',
    term: 'Beat',
    plain: 'The steady pulse you would tap your foot or nod your head to.',
    example: 'The tick of a wall clock: tick, tick, tick, evenly spaced.',
  },
  {
    id: 'bar',
    term: 'Bar',
    plain:
      'A group of beats — almost always 4 in hip-hop and pop. Count "1, 2, 3, 4", and that is one bar. Verses are measured in bars (a 16-bar verse is 16 groups of 4 beats).',
    example: 'Like a week grouping days: the days keep coming, but you count them in sets of seven.',
  },
  {
    id: 'sixteenth',
    term: '16th note / 16 slots',
    plain:
      'Each beat split into 4 tiny steps, so a bar of 4 beats has 16 slots. A syllable can land on any slot. MusicPal draws flows on this 16-slot grid.',
    example: 'A clock face split into minutes instead of just hours — the same time, but you can see much finer detail.',
  },
  {
    id: 'metronome',
    term: 'Metronome',
    plain: 'A steady click at a set BPM that helps you keep time.',
    example: 'The "left, right, left" call that keeps a marching band stepping together.',
  },
  {
    id: 'take',
    term: 'Take',
    plain: 'One recording of you doing something. Record it again and that is a second take.',
    example: 'Filming a skateboard trick: every attempt you film is a take, and you keep the ones you like.',
  },
  {
    id: 'pocket',
    term: 'Pocket',
    plain:
      'How your syllables sit against the beat: a little ahead (rushing), right on it, or a little behind (laid-back). MusicPal shows this in milliseconds as information, not as a grade — laid-back can be a choice.',
    example: 'Walking next to a friend: you can match their steps exactly, stay half a step behind, or keep edging ahead.',
  },
  {
    id: 'flow',
    term: 'Flow',
    plain: 'The rhythm your words make: where syllables land, how many there are, where you pause.',
    example: 'Two people reading the same train timetable aloud — same words, totally different rhythm.',
  },
  {
    id: 'onset',
    term: 'Onset',
    plain: 'The exact moment a sound starts. The app finds the onset of each syllable or clap to measure timing.',
    example: 'The instant a basketball first touches the floor on a bounce.',
  },
  {
    id: 'pitch',
    term: 'Pitch',
    plain: 'How high or low a sound is. Singing "in tune" means hitting the pitch you were aiming for.',
    example: 'A small dog’s yap has a high pitch; a big truck’s horn has a low pitch.',
  },
  {
    id: 'cents',
    term: 'Cents',
    plain:
      'A tiny unit for measuring how far off a note is. 100 cents = one piano key. Being within about 10–20 cents usually sounds in tune.',
    example: 'Like measuring a shelf in millimetres instead of inches — it lets you see small misses.',
  },
  {
    id: 'decibel',
    term: 'Loudness level (dB)',
    plain:
      'How loud a sound is. The mic meter shows the level of your voice. If it hits the very top (red), the sound "clips" — it gets cut off and distorted.',
    example: 'Like filling a glass: fine until it reaches the brim, then it spills and you lose some.',
  },
  {
    id: 'lens',
    term: 'Lens',
    plain:
      'An optional view that highlights one thing in your take or draft (for example timing, or breath gaps). Lenses are off until you turn them on in Settings.',
    example: 'Sunglasses with a tint that makes one colour stand out — the scene is the same, you are just looking at one part of it.',
  },
  {
    id: 'rhyme-scheme',
    term: 'Rhyme scheme',
    plain: 'The pattern of which words rhyme with which, often shown with colours or letters.',
    example: 'A row of coloured socks in a drawer: you can see which ones are pairs at a glance.',
  },
  {
    id: 'crutch-word',
    term: 'Crutch word',
    plain: 'A word or image you lean on a lot without noticing. The tracker just shows the counts — what to do with that is up to you.',
    example: 'Someone who starts every sentence with "so" without realising it.',
  },
  {
    id: 'ear-training',
    term: 'Ear training',
    plain: 'Practice that teaches you to recognise sounds by listening alone, like which note is higher or whether a chord is major or minor.',
    example: 'Learning to tell which bird is singing just from its call.',
  },
  {
    id: 'keeper-vault',
    term: 'Keeper vault',
    plain:
      'Your private shelf for lines, melodies, flows and loops you make while practising. They are 100% yours — MusicPal only stores them and never changes them.',
    example: 'A shoebox where you keep ticket stubs and notes you want to hold on to.',
  },
  {
    id: 'skill-tree',
    term: 'Skill tree',
    plain:
      'A map of the skills you are building. Branches fill in from practice and objective drill results only (timing, pitch, correct answers) — never from anyone judging your style.',
    example: 'The belt colours in martial arts: you move up by showing specific, testable moves.',
  },
  {
    id: 'objective',
    term: 'Objective measurement',
    plain:
      'Something a computer can measure the same way every time: milliseconds early or late, cents off, notes matched. MusicPal only ever scores these — never taste, style or how "good" something is.',
    example: 'A stopwatch time is objective. Whether the runner looked graceful is not.',
  },
  {
    id: 'offline',
    term: 'Works offline',
    plain:
      'Once MusicPal has loaded once, it keeps a copy of itself on your Chromebook, so it opens and works with no internet.',
    example: 'Downloading a playlist before a flight so it plays in airplane mode.',
  },
  {
    id: 'octave',
    term: 'Octave',
    plain: 'The distance between a note and the next note with the same name, higher or lower. They sound like the same note at a different height.',
    example: 'The same floor plan on two levels of a building.',
  },
  {
    id: 'semitone',
    term: 'Semitone',
    plain: 'The smallest step between notes: one piano key to the very next one. It equals 100 cents.',
    example: 'One rung on a ladder.',
  },
  {
    id: 'interval',
    term: 'Interval',
    plain: 'The distance between two notes. Each distance has its own feel, and a name such as third, fifth or octave.',
    example: 'The gap between two stepping stones: some are a small hop, some a big stride.',
  },
  {
    id: 'sharp-flat',
    term: 'Sharp and flat',
    plain: 'Sharp means slightly too high. Flat means slightly too low.',
    example: 'Parking a little past the line, or a little short of it.',
  },
  {
    id: 'range',
    term: 'Vocal range',
    plain: 'The notes you can sing, from lowest to highest. MusicPal uses only the comfortable part.',
    example: 'The shelves you can reach without standing on tiptoe.',
  },
  {
    id: 'drone',
    term: 'Drone',
    plain: 'One note that keeps sounding, steady, underneath everything else.',
    example: 'The hum of a fridge.',
  },
  {
    id: 'harmony',
    term: 'Harmony',
    plain: 'Two or more different notes sounding at the same time and fitting together.',
    example: 'Two colours that look good side by side.',
  },
  {
    id: 'chord',
    term: 'Chord',
    plain: 'Three or more notes played together.',
    example: 'A sandwich: separate ingredients, tasted as one thing.',
  },
  {
    id: 'run',
    term: 'Run',
    plain: 'Several quick notes sung on one syllable.',
    example: 'Skipping down a flight of stairs without missing a step.',
  },
  {
    id: 'blind-mode',
    term: 'Blind mode',
    plain: 'Practice where your pitch line stays hidden until you finish, so your ears do the work.',
    example: 'Learning to type without looking at the keys.',
  },
  {
    id: 'beating',
    term: 'Beating',
    plain: 'A slow "wah-wah" pulsing you hear when two notes are almost, but not exactly, the same.',
    example: 'Two car indicators drifting in and out of step.',
  },
  {
    id: 'drift',
    term: 'Drift',
    plain: 'Slowly sliding away from the note you started on.',
    example: 'A boat with no anchor moving a little at a time.',
  },
  {
    id: 'wobble',
    term: 'Wobble',
    plain: 'Quick, small shaking around a note.',
    example: 'A wheel that is slightly loose.',
  },
  {
    id: 'chest-voice',
    term: 'Chest voice',
    plain: 'Your lower, fuller sound, the one you usually speak in. You can feel it buzz in your chest.',
    example: 'First gear on a bike: strong and low.',
  },
  {
    id: 'head-voice',
    term: 'Head voice',
    plain: 'Your lighter, higher sound. The buzz feels like it moves up into your head.',
    example: 'A higher gear: lighter and quicker.',
  },
  {
    id: 'voice-care',
    term: 'Voice care',
    plain: 'MusicPal counts minutes of loud or high singing each day and warns you at the limit you set, because your voice is a muscle that needs rest.',
    example: 'A coach counting how many pitches a player has thrown.',
  },
  {
    id: 'syllable',
    term: 'Syllable',
    plain: 'One pulse of a word: a single push of the voice.',
    example: 'Clap while you say "banana". Three claps, three syllables.',
  },
  {
    id: 'ghost-take',
    term: 'Ghost take',
    plain: 'An earlier recording shown faintly on the flow map while you record a new one, so you can chase it.',
    example: 'A racing game that shows your own best lap as a see-through car.',
  },
  {
    id: 'spread',
    term: 'Spread',
    plain: 'How far your syllables scatter around your usual spot, in milliseconds. Smaller means more even timing.',
    example: 'Darts bunched together have a small spread, even if they are not on the bullseye.',
  },
  {
    id: 'triplet',
    term: 'Triplet',
    plain: 'Three even syllables in the space of one beat.',
    example: 'Cutting each slice of cake into three instead of two or four.',
  },
  {
    id: 'off-beat',
    term: 'Off-beat',
    plain: 'The space halfway between two beats: the "and" when you count "1 and 2 and".',
    example: 'When you nod your head down on the beat, the off-beat is when your head comes back up.',
  },
  {
    id: 'half-time',
    term: 'Half-time',
    plain: 'A rhythm that feels half as fast while the tempo stays the same.',
    example: 'Taking the stairs one step for every two your friend takes, and arriving together.',
  },
  {
    id: 'syncopation',
    term: 'Syncopation',
    plain: 'Putting weight on places in the rhythm where the ear does not expect it.',
    example: 'A knock-knock pattern that skips the knock you were waiting for.',
  },
  {
    id: 'grid',
    term: 'Grid',
    plain: 'The even slots a bar is split into, so rhythms can be drawn and measured.',
    example: 'The squares on graph paper.',
  },
  {
    id: 'transcriber',
    term: 'Listener (transcriber)',
    plain: 'A program that writes down the words it hears. MusicPal runs it on your Chromebook, so your voice is never sent anywhere.',
    example: 'The live captions on a video call.',
  },
  {
    id: 'vowel-sound',
    term: 'Vowel sound',
    plain: 'The open, singable part of a syllable. Rhyme lives here, whatever the spelling.',
    example: 'Say "blue" and hold it. The part you can hold is the vowel.',
  },
  {
    id: 'internal-rhyme',
    term: 'Internal rhyme',
    plain: 'A rhyme inside a line instead of at its end.',
    example: '"The cook took a look": three rhymes before the sentence is over.',
  },
  {
    id: 'multi',
    term: 'Multi (multi-syllable rhyme)',
    plain: 'A rhyme that matches on two or more syllables in a row.',
    example: '"Making toast" and "baking roast" match three times over.',
  },
  {
    id: 'near-rhyme',
    term: 'Near rhyme',
    plain: 'Words that share a vowel but end in different sounds.',
    example: '"Cake" and "late": close enough for the ear when said with rhythm.',
  },
  {
    id: 'homophone',
    term: 'Homophone',
    plain: 'Two words that sound identical but mean different things.',
    example: '"Flour" for the cake, "flower" for the vase.',
  },
  {
    id: 'pivot',
    term: 'Pivot word',
    plain: 'The word that carries both meanings and turns the line from one to the other.',
    example: 'The hinge on a door: one part, and it belongs to both sides.',
  },
  {
    id: 'friend-test',
    term: 'Friend test',
    plain: 'Saying a line to someone once, without explaining, and asking what they heard.',
    example: 'Asking someone to follow your recipe while you stay quiet.',
  },
  {
    id: 'abstract',
    term: 'Abstract word',
    plain: 'A word for an idea you cannot see, hear or touch, such as freedom or time.',
    example: 'You can photograph a clock, but you cannot photograph "time".',
  },
  {
    id: 'imagery',
    term: 'Imagery',
    plain: 'Words that make you see, hear, smell, taste or feel something.',
    example: '"Burnt toast" puts a smell in the room. "Bad breakfast" does not.',
  },
  {
    id: 'hertz',
    term: 'Hertz (Hz)',
    plain: 'How many times a sound wave shakes each second. Few = low sound, many = high sound.',
    example: 'A big slow swing next to a buzzing bee: both move back and forth, one much faster.',
  },
  {
    id: 'eq',
    term: 'EQ (equaliser)',
    plain: 'A tool that turns one part of a sound up or down, such as only the bass.',
    example: 'A row of taps, each controlling one pipe.',
  },
  {
    id: 'reverb',
    term: 'Reverb',
    plain: 'The leftover sound bouncing around a space after the first sound stops.',
    example: 'Singing in a tiled bathroom compared with a room full of coats.',
  },
  {
    id: 'kick',
    term: 'Kick',
    plain: 'The low, thumping drum.',
    example: 'A heavy book dropped on carpet.',
  },
  {
    id: 'snare',
    term: 'Snare',
    plain: 'The sharp, cracking drum that usually answers the kick.',
    example: 'A ruler slapped on a desk.',
  },
  {
    id: 'hihat',
    term: 'Hi-hat',
    plain: 'The short, bright tick that keeps things moving.',
    example: 'A clock with a very crisp tick.',
  },
  {
    id: 'swing',
    term: 'Swing',
    plain: 'Every second small hit comes slightly late, so the rhythm bounces.',
    example: 'Skipping instead of walking.',
  },
  {
    id: 'hat-roll',
    term: 'Hi-hat roll',
    plain: 'A burst of very quick hi-hat hits.',
    example: 'A stick dragged along a fence.',
  },
  {
    id: 'key-music',
    term: 'Key',
    plain: 'The family of notes a piece mostly uses, named after the note that feels like home.',
    example: 'A colour scheme for a room: you can break it, but people notice.',
  },
  {
    id: 'inversion',
    term: 'Inversion',
    plain: 'The same chord with a different note at the bottom.',
    example: 'The same three books, stacked in another order.',
  },
  {
    id: 'mix',
    term: 'Mixing',
    plain: 'Balancing the volume, position and tone of every sound so they work together.',
    example: 'Seasoning a soup until no single ingredient takes over.',
  },
  {
    id: 'clipping',
    term: 'Clipping',
    plain: 'When a sound is too loud for the file, so its peaks get chopped flat.',
    example: 'A photo so overexposed that the sky is plain white.',
  },
  {
    id: 'lufs',
    term: 'LUFS',
    plain: 'A measure of how loud something sounds on average. Closer to 0 is louder.',
    example: 'Average speed for a whole trip, rather than your top speed.',
  },
  {
    id: 'mud',
    term: 'Mud',
    plain: 'Too many sounds sharing the low-middle range, so they blur together.',
    example: 'Mixing every paint colour and always getting brown.',
  },
  {
    id: 'spaced',
    term: 'Spaced practice',
    plain: 'Coming back to something after longer and longer breaks, just before you would forget it.',
    example: 'Checking on a sleeping baby: often at first, then less and less.',
  },
  {
    id: 'auto-difficulty',
    term: 'Auto difficulty',
    plain: 'The drill makes itself harder when you succeed and easier when you miss.',
    example: 'A treadmill that speeds up only when you are keeping up.',
  },
  {
    id: 'pattern',
    term: 'Pattern',
    plain: 'A short loop of one, two or four bars that you can repeat.',
    example: 'One tile of a mosaic floor.',
  },
  {
    id: 'piano-roll',
    term: 'Note editor (piano roll)',
    plain: 'A grid where up means higher notes and right means later.',
    example: 'The paper roll in an old self-playing piano, with a hole for every note.',
  },
  {
    id: 'pan',
    term: 'Pan',
    plain: 'Placing a sound to the left, the right or the middle.',
    example: 'Choosing which chair someone sits in at a round table.',
  },
  {
    id: 'limiter',
    term: 'Limiter',
    plain: 'Catches the loudest peaks so they do not hit the ceiling and distort.',
    example: 'A door stop: the door swings freely and is only caught just before it hits the wall.',
  },
  {
    id: 'project-file',
    term: 'Project file',
    plain: 'One file that holds a whole beat you can still change: its tracks, notes, settings and sounds.',
    example: 'A recipe card with the ingredients taped on, not just a photo of the cake.',
  },
  {
    id: 'backup',
    term: 'Backup',
    plain: 'A second copy of your work, kept somewhere else in case the first is lost.',
    example: 'A photocopy of your passport kept at a friend\u2019s house.',
  },
  {
    id: 'count-in',
    term: 'count-in',
    plain: 'A few clicks before the music starts, so you know when to come in.',
    example: 'A dance teacher says “five, six, seven, eight” before the music.',
  },
  {
    id: 'fade',
    term: 'fade',
    plain: 'The volume rising from silence at the start of a sound, or sinking to silence at the end.',
    example: 'Turning a dimmer switch up slowly instead of flicking the light on.',
  },
  {
    id: 'punch-in',
    term: 'punch in',
    plain: 'Recording again over just one part, while the rest stays as it was.',
    example: 'Repainting one fence board without touching the others.',
  },
  {
    id: 'best-of',
    term: 'best-of',
    plain: 'One finished part put together from the best moments of several takes. Studios call it a comp.',
    example: 'Taping five penalty kicks and keeping the best run-up, strike and celebration.',
  },
  {
    id: 'double',
    term: 'double',
    plain: 'The same words recorded a second time on their own track, played along with the first. The tiny differences make it sound thicker.',
    example: 'Two people reading a sign out loud together.',
  },
  {
    id: 'automation',
    term: 'change over time',
    plain: 'A line that moves a control for you while the song plays. Studios call it automation.',
    example: 'A thermostat set to warm the house up before breakfast.',
  },
  {
    id: 'noise-gate',
    term: 'noise gate',
    plain: 'A tool that silences a track whenever it drops below a volume you choose.',
    example: 'An automatic door that closes when nobody is standing near it.',
  },
  {
    id: 'compressor',
    term: 'compressor',
    plain: 'A tool that turns loud moments down, so loud and quiet end up closer together.',
    example: 'Someone holding the remote during a film with whispering and explosions.',
  },
  {
    id: 'threshold',
    term: 'threshold',
    plain: 'The volume level where a tool starts to act.',
    example: 'The height a river has to reach before the flood barrier closes.',
  },
  {
    id: 'ratio',
    term: 'ratio',
    plain: 'How strongly a compressor holds back what goes over the threshold. At 4 to 1, going 4 dB over only comes out 1 dB over.',
    example: 'A tax rate that only counts on what you earn above a certain amount.',
  },
  {
    id: 'saturation',
    term: 'saturation',
    plain: 'Rounding off the loudest edges of a sound, which adds extra tones and makes it warmer or grittier.',
    example: 'A photocopy that comes out darker and rougher than the page.',
  },
  {
    id: 'filter',
    term: 'filter',
    plain: 'A tool that removes the highs, or the lows, past a point you choose.',
    example: 'Hearing music through a wall: only the low thump gets through.',
  },
  {
    id: 'chorus-fx',
    term: 'chorus (the effect)',
    plain: 'Copies of a sound that drift slightly in time and pitch, so one sounds like several. Not the same as the chorus of a song.',
    example: 'A whole class saying the same sentence together.',
  },
  {
    id: 'delay-fx',
    term: 'delay (the effect)',
    plain: 'Repeats of a sound that get quieter, timed to the beat.',
    example: 'Your voice coming back from the far side of a canyon.',
  },
  {
    id: 'ducking',
    term: 'ducking',
    plain: 'One sound getting quieter for a moment each time another one plays.',
    example: 'A radio host’s music dipping whenever they talk.',
  },
  {
    id: 'group',
    term: 'group',
    plain: 'Several tracks controlled by one slider.',
    example: 'One light switch that works every lamp in a room.',
  },
  {
    id: 'freeze',
    term: 'freeze',
    plain: 'Turning a track into finished sound so the computer has less to do. You can undo it any time.',
    example: 'Cooking a big pot on Sunday so weekday dinners only need warming up.',
  },
  {
    id: 'stem',
    term: 'stem',
    plain: 'One track, or one part of a song, saved as its own sound file. All the files start together, so they line up.',
    example: 'The separate layers of a cake before they’re stacked.',
  },
  {
    id: 'instrumental',
    term: 'instrumental',
    plain: 'The song without any vocals.',
    example: 'A film scene with the talking taken out and the music left in.',
  },
  {
    id: 'synth',
    term: 'synth',
    plain: 'An instrument that builds its sound from simple tones instead of playing back a recording. Short for synthesizer.',
    example: 'Mixing your own paint from basic colours instead of buying a tin.',
  },
  {
    id: 'oscillator',
    term: 'oscillator',
    plain: 'The part of a synth that makes the raw tone. Its shape decides whether the tone is smooth, soft, buzzy or hollow.',
    example: 'The string on a guitar, before the body of the guitar shapes the sound.',
  },
  {
    id: 'envelope',
    term: 'envelope',
    plain: 'How the volume of each note moves: how fast it rises (attack), drops (decay), where it holds (sustain) and how it fades after you let go (release).',
    example: 'A kettle: it takes a while to boil, holds, then cools when you switch it off.',
  },
  {
    id: 'lfo',
    term: 'LFO',
    plain: 'A slow wobble that moves another control up and down by itself. Short for low-frequency oscillator.',
    example: 'A fan turning side to side, so the breeze comes and goes.',
  },
  {
    id: 'glide',
    term: 'glide',
    plain: 'Sliding from one note to the next instead of jumping.',
    example: 'Taking the ramp instead of the stairs.',
  },
  {
    id: 'noise',
    term: 'noise (the sound)',
    plain: 'A hiss with every pitch in it at once. Useful for breathy or windy sounds.',
    example: 'A TV with no signal, or a waterfall.',
  },
  {
    id: 'chop',
    term: 'chop',
    plain: 'Cutting a recording into pieces that you can play in any order.',
    example: 'Cutting a comic strip into panels and laying them out your own way.',
  },
]

export const GLOSSARY_BY_ID: Record<string, GlossaryEntry> = Object.fromEntries(GLOSSARY.map((g) => [g.id, g]))
