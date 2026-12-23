/** Practice material and teaching examples. All about everyday, unrelated subjects (CLAUDE.md Rule 3). */

export interface PlayType {
  id: string
  name: string
  plain: string
  example: string
  why: string
}

export const PLAY_TYPES: PlayType[] = [
  { id: 'double', name: 'Double meaning', plain: 'One word or phrase that works two ways at the same time.', example: 'The baker loves payday. That’s when he finally sees some dough.', why: '“Dough” is money and bread mix. “Payday” holds up the first meaning, “baker” holds up the second.' },
  { id: 'homophone', name: 'Homophone', plain: 'Two different words that sound the same.', example: 'The gardener quit. Not enough thyme.', why: 'You hear “time” and “thyme” together. It only works out loud because the two sound identical.' },
  { id: 'flip', name: 'Flip', plain: 'You lead the listener one way, then turn the same words around.', example: 'My alarm clock and I have a deal: it goes off, and I don’t.', why: '“Goes off” sounds like ringing. The last three words flip it into getting going.' },
  { id: 'metaphor', name: 'Extended metaphor', plain: 'Calling one thing another thing, and keeping it going for several details.', example: 'The shed is a hospital: the rake has a broken leg, the mower’s on life support, the hose is on a drip.', why: 'Every detail belongs to the same hospital. One that didn’t fit would break the picture.' },
  { id: 'setup', name: 'Setup and payoff', plain: 'The first part plants an idea. The second part makes it land.', example: 'Grandpa waters that fern every single morning. / Forty years, and he’s so proud the plastic never wilts.', why: 'Line one makes you picture a real plant. The payoff works only because of that picture.' },
  { id: 'simile', name: 'Simile', plain: 'Comparing two things using “like” or “as”.', example: 'The lift in this building moves like a Monday.', why: 'You already know how a Monday feels, so no explanation of the lift is needed.' },
  { id: 'name', name: 'Name play', plain: 'Using a name that also means something else.', example: 'We called the cat Cursor. She’s always sitting right where I’m typing.', why: 'The name fits a pet and a computer, and the second sentence proves both.' },
]

/** Words with two everyday meanings, for the double-meaning forge. */
export const FORGE_WORDS: [word: string, a: string, b: string][] = [
  ['bank', 'a place for money', 'the edge of a river'],
  ['spring', 'the season', 'a metal coil, or to jump'],
  ['current', 'flowing water or electricity', 'happening now'],
  ['match', 'a small stick that lights a fire', 'a game, or two things that go together'],
  ['pitch', 'how high a note is', 'a throw, or a sales talk'],
  ['seal', 'a sea animal', 'to close something tight'],
  ['wave', 'moving water', 'a hand saying hello'],
  ['scale', 'a tool that weighs things', 'to climb'],
  ['bolt', 'lightning', 'to run, or a metal fastener'],
  ['crane', 'a tall bird', 'a machine that lifts'],
  ['draft', 'a first version', 'cold air through a gap'],
  ['file', 'papers or data', 'a tool that smooths edges'],
  ['jam', 'fruit spread', 'stuck traffic, or playing music together'],
  ['park', 'green space', 'to stop a car'],
  ['ring', 'jewellery', 'the sound of a phone'],
  ['trunk', 'an elephant’s nose', 'the back of a car'],
  ['watch', 'a clock on your wrist', 'to look at'],
  ['bark', 'the skin of a tree', 'a dog’s sound'],
  ['cast', 'actors in a show', 'a hard shell for a broken arm'],
  ['charge', 'to fill a battery', 'to rush forward, or a price'],
  ['deck', 'a set of cards', 'the floor of a ship'],
  ['date', 'a day on the calendar', 'a sweet fruit'],
  ['fan', 'something that blows air', 'a supporter'],
  ['frame', 'the edge of a picture', 'to blame someone unfairly'],
  ['iron', 'a metal', 'to press clothes flat'],
  ['key', 'opens a lock', 'a piano note, or most important'],
  ['letter', 'part of the alphabet', 'mail'],
  ['light', 'not heavy', 'not dark'],
  ['log', 'a piece of wood', 'a written record'],
  ['mint', 'a fresh-tasting leaf', 'a place that makes coins'],
  ['nail', 'part of a finger', 'a metal pin, or to do something perfectly'],
  ['note', 'a musical sound', 'a short message'],
  ['palm', 'part of your hand', 'a tropical tree'],
  ['plant', 'something green that grows', 'a factory, or to put in place'],
  ['plot', 'the story of a film', 'a piece of land, or a secret plan'],
  ['pound', 'a unit of weight', 'to hit hard'],
  ['press', 'newspapers and reporters', 'to push'],
  ['racket', 'used in tennis', 'a loud noise'],
  ['ruler', 'measures length', 'a king or queen'],
  ['season', 'part of the year', 'to add salt and spice'],
  ['shade', 'a cool spot out of the sun', 'a version of a colour'],
  ['shed', 'a small garden building', 'to lose hair, leaves or weight'],
  ['spell', 'magic words', 'to say the letters of a word'],
  ['stable', 'a home for horses', 'steady'],
  ['star', 'a light in the night sky', 'a famous person'],
  ['strike', 'to hit', 'to stop work in protest'],
  ['suit', 'formal clothes', 'hearts, clubs, spades or diamonds'],
  ['tank', 'holds water or fuel', 'an army vehicle, or to fail badly'],
  ['tie', 'worn with a shirt', 'an equal score'],
  ['tire', 'part of a wheel', 'to get sleepy'],
  ['toast', 'crispy bread', 'raising a glass to someone'],
  ['trip', 'a journey', 'to stumble'],
  ['volume', 'how loud something is', 'a book in a set'],
  ['well', 'a hole with water', 'healthy, or done nicely'],
  ['tap', 'where water comes out', 'a light touch'],
  ['net', 'used to catch fish', 'what’s left after costs'],
  ['court', 'where judges sit', 'where basketball is played'],
  ['drill', 'a tool that makes holes', 'practice you repeat'],
  ['fall', 'autumn', 'to drop'],
  ['bug', 'an insect', 'a mistake in software'],
]

export const SPRINT_WORDS: string[][] = [
  ['light', 'day', 'rain', 'seat', 'snow', 'cake', 'stone', 'tree', 'boat', 'mail', 'ring', 'sand'],
  ['clock', 'spoon', 'brick', 'lamp', 'bell', 'chair', 'wheel', 'train', 'gold', 'shelf', 'drum', 'truck'],
  ['station', 'paper', 'tower', 'butter', 'ticket', 'pocket', 'candle', 'cooking', 'summer', 'letter', 'river', 'table'],
  ['vacation', 'potato', 'connected', 'commotion', 'reminder', 'direction', 'computer', 'remember'],
]

/** Everyday objects for word drops, used when the user hasn't added a list. */
export const DROP_WORDS =
  'ladder umbrella battery penguin elevator pancake telescope suitcase volcano sandwich bicycle lighthouse zipper cactus helicopter mailbox thermostat marble escalator trampoline blueprint kettle compass tractor snowflake wallet anchor calendar popcorn satellite bridge ticket magnet pillow barcode lantern receipt submarine whistle dominoes'.split(' ')

export interface Constraint {
  id: string
  rule: string
  why: string
  /** Facts the app can count in the typed words. Never a verdict on quality. */
  check?: 'one-syllable' | 'no-i' | 'same-length' | 'internal' | 'no-e' | 'no-end-rhyme'
}
export const CONSTRAINTS: Constraint[] = [
  { id: 'internal', rule: 'Every line needs a rhyme inside it, not only at the end.', why: 'Moves your ear away from line endings.', check: 'internal' },
  { id: 'and', rule: 'Start every bar on the “and” after beat 1, never on the 1.', why: 'Breaks the habit of always landing on the first beat.' },
  { id: 'one', rule: 'One-syllable words only.', why: 'Short words punch, and you can’t hide behind big ones.', check: 'one-syllable' },
  { id: 'no-i', rule: 'No “I”, “me” or “my” for four lines.', why: 'Forces you to look outward and describe.', check: 'no-i' },
  { id: 'same', rule: 'Every line has the same number of syllables.', why: 'Trains you to feel length without counting.', check: 'same-length' },
  { id: 'question', rule: 'Every line is a question.', why: 'Questions change how your voice rises and falls.' },
  { id: 'no-end', rule: 'No two lines in a row may rhyme at the end.', why: 'Shows you what else can hold a verse together.', check: 'no-end-rhyme' },
  { id: 'room', rule: 'Only mention things you can see from where you’re sitting.', why: 'Practises noticing instead of inventing.' },
  { id: 'rest', rule: 'Leave beat 4 of every bar empty.', why: 'Teaches you to trust silence.' },
  { id: 'whisper', rule: 'Perform it at a whisper, then the same lines loud.', why: 'Separates energy from volume.' },
  { id: 'backwards', rule: 'Write the last line first, then work up to it.', why: 'Every line gets somewhere to go.' },
  { id: 'no-e', rule: 'No word may contain the letter E.', why: 'Shuts off your usual words so you find others.', check: 'no-e' },
  { id: 'verb', rule: 'Every line starts with something being done (an action word).', why: 'Keeps things moving.' },
  { id: 'triplet', rule: 'Fit three even syllables into every beat.', why: 'Stretches your mouth and your sense of rhythm.' },
]
