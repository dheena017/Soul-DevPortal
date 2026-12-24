export type LeadTimbre =
  | 'lute_pluck'
  | 'brass_horn'
  | 'crystal_bell'
  | 'flute_airy'
  | 'baroque_organ'
  | 'fire_synth';

export type DrumHit = 'K' | 'S' | 'H' | 'A' | 'C' | '.';

export interface VocalStyle {
  /** Base speech pitch (0.6..1.4) for spoken/chanted vocal delivery */
  pitch: number;
  /** Speech rate multiplier (0.85..1.25) */
  rate: number;
  /** Vowel color for the Web Audio formant choir synth */
  choirVowel: 'ah' | 'oh' | 'ee' | 'oo';
}

export interface MusicTrackDef {
  id: string;
  number: number;
  title: string;
  mood: string;
  bpm: number;
  keyLabel: string;
  accentColor: string;
  leadTimbre: LeadTimbre;
  arpWave: OscillatorType;
  bassWave: OscillatorType;
  padWave: OscillatorType;
  vocalStyle: VocalStyle;
  /** 8 rhythmic lyric lines synced 1 per 2 bars across a 16-bar Verse + Chorus song cycle */
  lyrics: string[];
  /** Verse melody: 4 bars × 16 sixteenth-notes = 64 steps; null = rest */
  melody: (number | null)[];
  /** Chorus melody: 4 bars × 16 steps (soaring lift during Chorus bars 8..15) */
  chorusMelody: (number | null)[];
  /** 4 bars × 16 steps bassline; null = rest */
  bass: (number | null)[];
  /** 4 chords (1 per bar of 16 steps) as MIDI note triads/sevenths */
  chords: number[][];
  /** 16-step repeating arp chord-index pattern (-1 = rest) */
  arpPattern: number[];
  /** 16-step repeating percussion pattern: K=kick, S=snare, H=hat, A=anvil, C=crash, .=rest */
  drumPattern: string;
  /** How many full 16-bar Verse+Chorus cycles play before auto-advancing */
  cyclesPerPlay: number;
}

export const DUNGEON_MUSIC_TRACKS: MusicTrackDef[] = [
  {
    id: 'torchlit_treasury',
    number: 1,
    title: 'Torchlit Treasury',
    mood: 'Vault Anthem · Lute & Tavern Vocals',
    bpm: 106,
    keyLabel: 'D Minor',
    accentColor: '#F5C768',
    leadTimbre: 'lute_pluck',
    arpWave: 'triangle',
    bassWave: 'triangle',
    padWave: 'sine',
    vocalStyle: { pitch: 0.96, rate: 1.0, choirVowel: 'ah' },
    lyrics: [
      'Deep beneath the mountain stone, the goblin lanterns burn so bright',
      'Counting every golden crown, we lock the iron vault tonight',
      'Hear the heroes at the gate, stepping right into the snare',
      'Iron spikes and swinging blades, welcome to the goblin lair',
      'Stack the gold up to the roof, let the royal coins ring loud!',
      'Torchlit Treasury stands strong, goblin guild forever proud!',
      'Every chest and gleaming gem, guarded by the clever crew',
      'Take their loot and raise a cheer, the vault belongs to me and you!',
    ],
    chords: [
      [50, 53, 57, 62],
      [46, 50, 53, 58],
      [48, 52, 55, 60],
      [45, 49, 52, 57],
    ],
    melody: [
      62, null, 65, null, 69, null, 67, 65, 64, null, 62, null, 57, null, null, null,
      70, null, 69, null, 65, null, 62, null, 65, null, 69, null, 67, null, null, null,
      67, null, 72, null, 71, 69, 67, null, 64, null, 67, null, 65, null, 64, null,
      69, null, 64, null, 61, null, 64, 67, 65, null, 64, null, 62, null, null, null,
    ],
    chorusMelody: [
      74, null, 74, 72, 69, null, 72, null, 74, null, 77, null, 76, null, 74, null,
      70, null, 74, null, 77, null, 74, null, 72, null, 70, null, 69, null, null, null,
      72, null, 76, null, 79, null, 76, null, 74, null, 72, null, 69, null, 67, null,
      69, null, 73, null, 76, null, 74, 73, 74, null, 69, null, 62, null, null, null,
    ],
    bass: [
      38, null, null, null, 45, null, null, null, 38, null, 45, null, 41, null, null, null,
      34, null, null, null, 41, null, null, null, 34, null, 41, null, 38, null, null, null,
      36, null, null, null, 43, null, null, null, 36, null, 43, null, 40, null, null, null,
      33, null, null, null, 40, null, null, null, 37, null, 40, null, 33, null, 37, null,
    ],
    arpPattern: [0, -1, 1, 2, 3, -1, 2, 1, 0, -1, 2, 3, 2, -1, 1, -1],
    drumPattern: 'K..H.H.HK.H.S.H.',
    cyclesPerPlay: 2,
  },
  {
    id: 'goblin_foundry',
    number: 2,
    title: 'Goblin Foundry',
    mood: 'Industrial Chant · Anvil & Brass',
    bpm: 118,
    keyLabel: 'E Minor',
    accentColor: '#FB923C',
    leadTimbre: 'brass_horn',
    arpWave: 'square',
    bassWave: 'sawtooth',
    padWave: 'triangle',
    vocalStyle: { pitch: 0.86, rate: 1.04, choirVowel: 'oh' },
    lyrics: [
      'Strike the anvil, turn the gear, sparks are flying down the hall',
      'Sawblades spinning razor sharp, mounted high along the wall',
      'Mechanics grease the heavy springs, engineers rewind the steel',
      'Watch the raiders hit the floor, feel the thunder of the wheel!',
      'Clang the hammer, pump the steam, Goblin Foundry never sleeps!',
      'Every trap is forged in flame, guarded down the iron deeps!',
      'Crank the levers one more time, faster reload, sharper bite',
      'Built by goblins, paid in gold, victory is forged tonight!',
    ],
    chords: [
      [52, 55, 59, 64],
      [48, 52, 55, 60],
      [50, 54, 57, 62],
      [47, 51, 54, 59],
    ],
    melody: [
      64, null, 64, 67, 71, null, 67, null, 66, null, 64, null, 59, null, 64, null,
      60, null, 64, 67, 72, null, 71, null, 67, null, 64, null, 60, null, null, null,
      62, null, 66, 69, 74, null, 71, null, 69, null, 66, null, 62, null, 66, null,
      71, null, 69, 66, 63, null, 66, null, 71, null, 75, null, 71, null, null, null,
    ],
    chorusMelody: [
      76, null, 76, 74, 71, null, 74, null, 76, null, 79, null, 76, null, 71, null,
      72, null, 76, null, 79, null, 76, null, 74, null, 72, null, 71, null, null, null,
      74, null, 78, null, 81, null, 78, null, 76, null, 74, null, 71, null, 69, null,
      71, null, 75, null, 78, null, 75, null, 76, null, 71, null, 64, null, null, null,
    ],
    bass: [
      40, null, 40, null, 47, null, 40, null, 40, null, 43, null, 47, null, 45, null,
      36, null, 36, null, 43, null, 36, null, 36, null, 40, null, 43, null, 40, null,
      38, null, 38, null, 45, null, 38, null, 38, null, 42, null, 45, null, 42, null,
      35, null, 35, null, 42, null, 39, null, 35, null, 42, null, 47, null, 42, null,
    ],
    arpPattern: [0, 2, 1, 3, 0, 2, 3, 1, 0, 2, 1, 3, 2, 1, 3, 2],
    drumPattern: 'K.H.A.H.K.K.S.A.',
    cyclesPerPlay: 2,
  },
  {
    id: 'frostbite_sanctum',
    number: 3,
    title: 'Frostbite Sanctum',
    mood: 'Crystalline Ballad · Ice Choir',
    bpm: 92,
    keyLabel: 'C Minor',
    accentColor: '#38BDF8',
    leadTimbre: 'crystal_bell',
    arpWave: 'sine',
    bassWave: 'sine',
    padWave: 'sine',
    vocalStyle: { pitch: 1.18, rate: 0.92, choirVowel: 'oo' },
    lyrics: [
      'Silent crystals shimmer blue, carved into the glacier floor',
      'Winter runes begin to glow, freezing every knightly corps',
      'Breath turns silver in the dark, footsteps slowing one by one',
      'Shatter strikes like falling glass, battle lost before begun',
      'Frostbite Sanctum, cold and clear, diamonds shining in the snow',
      'Deep Freeze stops the marching storm, locked inside the ice below',
      'Chimes are echoing through stone, icy winds forever sing',
      'None shall thaw the frozen vault, hail the winter goblin king',
    ],
    chords: [
      [48, 51, 55, 60],
      [44, 48, 51, 56],
      [41, 44, 48, 53],
      [43, 47, 50, 55],
    ],
    melody: [
      72, null, null, 75, 74, null, 72, null, 67, null, null, null, 70, null, 67, null,
      68, null, null, 72, 75, null, 72, null, 68, null, null, null, 67, null, null, null,
      65, null, 68, null, 72, null, 77, null, 75, null, 72, null, 68, null, 65, null,
      67, null, 71, null, 74, null, 79, null, 77, null, 74, null, 71, null, null, null,
    ],
    chorusMelody: [
      79, null, 77, null, 75, null, 72, null, 75, null, 79, null, 82, null, 79, null,
      80, null, 79, null, 75, null, 72, null, 75, null, 74, null, 72, null, null, null,
      77, null, 75, null, 72, null, 68, null, 72, null, 75, null, 77, null, 75, null,
      74, null, 79, null, 77, null, 74, null, 72, null, 71, null, 72, null, null, null,
    ],
    bass: [
      36, null, null, null, null, null, 43, null, 36, null, null, null, 43, null, null, null,
      32, null, null, null, null, null, 39, null, 32, null, null, null, 39, null, null, null,
      29, null, null, null, null, null, 36, null, 29, null, null, null, 36, null, null, null,
      31, null, null, null, null, null, 38, null, 31, null, null, null, 38, null, 43, null,
    ],
    arpPattern: [0, 1, 2, 3, 2, 1, 0, -1, 3, 2, 1, 2, 3, -1, 1, 0],
    drumPattern: 'K...H...H...S..H',
    cyclesPerPlay: 2,
  },
  {
    id: 'magma_forge',
    number: 4,
    title: 'Magma Forge',
    mood: 'Volcanic Rock · Fire & War Drums',
    bpm: 126,
    keyLabel: 'A Phrygian',
    accentColor: '#F97316',
    leadTimbre: 'fire_synth',
    arpWave: 'sawtooth',
    bassWave: 'sawtooth',
    padWave: 'triangle',
    vocalStyle: { pitch: 0.82, rate: 1.06, choirVowel: 'ah' },
    lyrics: [
      'Rivers of the molten gold, burning underneath the earth',
      'Braziers roar with crimson flame, showing what our vault is worth',
      'Meteors come crashing down, lighting up the canyon walls',
      'Armor melts in waves of heat, every proud invader falls!',
      'Burn it bright in Magma Forge, thunder shaking through the stone!',
      'Fire and lightning Overcharge, guard the blazing goblin throne!',
      'Feel the embers rising high, sparks exploding in the night',
      'Nothing lives inside the flames, fuel the furnace, win the fight!',
    ],
    chords: [
      [45, 48, 52, 57],
      [46, 50, 53, 58],
      [43, 46, 50, 55],
      [45, 48, 52, 57],
    ],
    melody: [
      69, null, 70, 69, 64, null, 69, null, 70, null, 72, 70, 69, null, null, null,
      70, null, 74, null, 72, 70, 69, null, 65, null, 69, null, 70, null, null, null,
      67, null, 70, 69, 67, null, 62, null, 65, null, 67, 69, 70, null, 69, null,
      64, null, 69, null, 70, null, 76, null, 74, 72, 70, 69, 64, null, null, null,
    ],
    chorusMelody: [
      76, null, 77, 76, 72, null, 76, null, 77, null, 81, null, 77, null, 76, null,
      77, null, 82, null, 81, 77, 76, null, 74, null, 77, null, 76, null, null, null,
      74, null, 77, 76, 74, null, 70, null, 74, null, 76, 77, 79, null, 76, null,
      81, null, 77, null, 76, null, 72, null, 74, 72, 70, 69, 69, null, null, null,
    ],
    bass: [
      33, 33, null, 33, 40, null, 33, null, 34, null, 33, null, 33, 33, 40, null,
      34, 34, null, 34, 41, null, 34, null, 34, null, 41, null, 38, null, 34, null,
      31, 31, null, 31, 38, null, 31, null, 31, null, 38, null, 34, null, 31, null,
      33, 33, null, 33, 40, null, 34, null, 33, null, 40, null, 33, null, null, null,
    ],
    arpPattern: [0, -1, 2, 0, 3, -1, 2, 1, 0, -1, 3, 2, 1, 2, 3, -1],
    drumPattern: 'K.K.S.A.K.K.S.H.',
    cyclesPerPlay: 2,
  },
  {
    id: 'emerald_catacombs',
    number: 5,
    title: 'Emerald Catacombs',
    mood: 'Mystical Ballad · Flute & Echoes',
    bpm: 98,
    keyLabel: 'G Dorian',
    accentColor: '#2EA06B',
    leadTimbre: 'flute_airy',
    arpWave: 'triangle',
    bassWave: 'triangle',
    padWave: 'sine',
    vocalStyle: { pitch: 1.08, rate: 0.96, choirVowel: 'ee' },
    lyrics: [
      'Glowing moss and emerald veins, winding down the ancient hall',
      'Whispering potions brew in green, alchemists prepare the fall',
      'Water echoes drop by drop, hidden relics shine like stars',
      'Every shadow hides a snare, every treasure here is ours',
      'Emerald Catacombs awake, mystic magic fills the air',
      'Alchemists extend the spell, catching heroes unaware',
      'Follow where the lanterns gleam, down the cavern twist and turn',
      'Ancient wealth and secret gems, every bounty we will earn',
    ],
    chords: [
      [43, 46, 50, 55],
      [48, 52, 55, 60],
      [41, 45, 48, 53],
      [50, 53, 57, 62],
    ],
    melody: [
      67, null, 70, null, 74, null, 72, 70, 69, null, 67, null, 62, null, null, null,
      64, null, 67, null, 72, null, 74, null, 72, null, 69, null, 67, null, null, null,
      65, null, 69, null, 72, null, 70, 69, 67, null, 65, null, 60, null, null, null,
      62, null, 65, null, 69, null, 74, null, 72, null, 69, null, 67, null, null, null,
    ],
    chorusMelody: [
      74, null, 77, null, 79, null, 77, 74, 72, null, 70, null, 67, null, null, null,
      72, null, 76, null, 79, null, 76, null, 74, null, 72, null, 69, null, null, null,
      72, null, 74, null, 77, null, 74, null, 72, null, 69, null, 65, null, null, null,
      74, null, 77, null, 81, null, 79, 77, 74, null, 72, null, 67, null, null, null,
    ],
    bass: [
      31, null, null, 38, 43, null, null, null, 31, null, 38, null, 34, null, null, null,
      36, null, null, 43, 48, null, null, null, 36, null, 43, null, 40, null, null, null,
      29, null, null, 36, 41, null, null, null, 29, null, 36, null, 33, null, null, null,
      38, null, null, 45, 50, null, null, null, 38, null, 45, null, 41, null, null, null,
    ],
    arpPattern: [0, -1, 1, -1, 2, 3, -1, 2, 1, -1, 3, -1, 2, 1, 0, -1],
    drumPattern: 'K..H..H.K..HS..H',
    cyclesPerPlay: 2,
  },
  {
    id: 'caravan_heist',
    number: 6,
    title: 'Golden Caravan Heist',
    mood: 'Tavern Shanty · Fast Plunder',
    bpm: 132,
    keyLabel: 'D Dorian',
    accentColor: '#FDE047',
    leadTimbre: 'lute_pluck',
    arpWave: 'triangle',
    bassWave: 'triangle',
    padWave: 'triangle',
    vocalStyle: { pitch: 1.06, rate: 1.12, choirVowel: 'ah' },
    lyrics: [
      'Look up at the surface gate, shiny wagons rolling in!',
      'Loaded full of royal gold, let the goblin heist begin!',
      'Tap em quick and spring the trap, coins are bouncing off the wall',
      'Scavengers and haulers run, scoop the treasure, grab it all!',
      'Hey ho! Plunder the Caravan, Gold Rush double shining bright!',
      'Fill the chests and pour the ale, everybody rich tonight!',
      'Not a single coin escapes, dancing on a golden floor',
      'Bring another convoy down, goblins always want some more!',
    ],
    chords: [
      [50, 53, 57, 62],
      [43, 47, 50, 55],
      [48, 52, 55, 60],
      [50, 53, 57, 62],
    ],
    melody: [
      62, 65, 69, 74, 72, 69, 65, 69, 62, 65, 69, 71, 69, null, 65, null,
      67, 71, 74, 79, 76, 74, 71, 74, 67, 71, 74, 76, 74, null, 71, null,
      72, 76, 79, 76, 72, 69, 67, 64, 67, 72, 74, 72, 69, null, 67, null,
      69, 65, 62, 65, 69, 74, 76, 74, 72, 69, 65, 64, 62, null, null, null,
    ],
    chorusMelody: [
      74, 77, 81, 77, 74, 72, 69, 72, 74, 77, 81, 79, 77, null, 74, null,
      79, 76, 74, 71, 74, 76, 79, 81, 79, 76, 74, 71, 74, null, null, null,
      76, 79, 84, 79, 76, 72, 74, 76, 79, 76, 74, 72, 69, null, 72, null,
      74, 72, 69, 65, 69, 74, 76, 77, 76, 74, 72, 69, 74, null, null, null,
    ],
    bass: [
      38, null, 45, null, 38, null, 45, null, 38, null, 41, null, 45, null, 41, null,
      31, null, 38, null, 31, null, 38, null, 31, null, 35, null, 38, null, 35, null,
      36, null, 43, null, 36, null, 43, null, 36, null, 40, null, 43, null, 40, null,
      38, null, 45, null, 38, null, 41, null, 33, null, 40, null, 38, null, null, null,
    ],
    arpPattern: [0, 1, 2, 3, 2, 1, 0, 2, 1, 3, 2, 0, 1, 2, 3, 1],
    drumPattern: 'K.H.S.H.K.H.S.HH',
    cyclesPerPlay: 2,
  },
  {
    id: 'ironclad_siege',
    number: 7,
    title: 'Ironclad Siege',
    mood: 'Battle March · Heroic War Horns',
    bpm: 138,
    keyLabel: 'F Minor',
    accentColor: '#EF4444',
    leadTimbre: 'brass_horn',
    arpWave: 'sawtooth',
    bassWave: 'sawtooth',
    padWave: 'sawtooth',
    vocalStyle: { pitch: 0.85, rate: 1.1, choirVowel: 'oh' },
    lyrics: [
      'Sound the horns, the wave is here, silver knights are marching fast!',
      'Hold the line on every floor, make the iron fortress last!',
      'Lightning coils tear through plate, boulders rolling from above',
      'Defend the vault with all our might, protect the treasure that we love!',
      'Stand strong! Ironclad Siege! Never let them breach the door!',
      'Raise the frenzy, drop the storm, hear the mighty dungeon roar!',
      'Paladins and mages fall, streaks climbing high and proud',
      'Wave by wave we rule the deep, shouting battle cries aloud!',
    ],
    chords: [
      [41, 44, 48, 53],
      [37, 41, 44, 49],
      [39, 43, 46, 51],
      [48, 52, 55, 58],
    ],
    melody: [
      65, null, 65, 68, 72, null, 68, null, 70, null, 68, 67, 65, null, null, null,
      61, null, 65, 68, 73, null, 72, null, 68, null, 65, null, 61, null, null, null,
      63, null, 67, 70, 75, null, 73, null, 70, null, 67, null, 63, null, 67, null,
      72, null, 70, 67, 64, null, 67, null, 72, null, 76, null, 72, null, null, null,
    ],
    chorusMelody: [
      77, null, 77, 75, 72, null, 75, null, 77, null, 80, null, 77, null, 72, null,
      73, null, 77, null, 80, null, 77, null, 75, null, 73, null, 72, null, null, null,
      75, null, 79, null, 82, null, 79, null, 77, null, 75, null, 72, null, 70, null,
      72, null, 76, null, 79, null, 76, null, 77, null, 72, null, 65, null, null, null,
    ],
    bass: [
      29, 29, 36, 29, 29, 29, 36, 29, 29, 29, 32, 36, 29, 29, 36, null,
      25, 25, 32, 25, 25, 25, 32, 25, 25, 25, 29, 32, 25, 25, 32, null,
      27, 27, 34, 27, 27, 27, 34, 27, 27, 27, 31, 34, 27, 27, 34, null,
      36, 36, 43, 36, 36, 36, 40, 36, 36, 36, 43, 40, 36, null, null, null,
    ],
    arpPattern: [0, 3, 2, 1, 0, 3, 2, 1, 0, 2, 3, 1, 3, 2, 1, 0],
    drumPattern: 'K.KKS.H.K.KKS.S.',
    cyclesPerPlay: 2,
  },
  {
    id: 'shadow_labyrinth',
    number: 8,
    title: 'Shadow Labyrinth',
    mood: 'Gothic Opera · Baroque Organ',
    bpm: 110,
    keyLabel: 'B Harmonic Minor',
    accentColor: '#C084FC',
    leadTimbre: 'baroque_organ',
    arpWave: 'triangle',
    bassWave: 'triangle',
    padWave: 'sawtooth',
    vocalStyle: { pitch: 0.9, rate: 0.98, choirVowel: 'oo' },
    lyrics: [
      'Candlelight flickers on obsidian arches cold and tall',
      'Twisting corridors of shadow wait to claim the heroes all',
      'Hear the haunted organ playing echoes through the velvet gloom',
      'Step by step they walk the spiral straight into their gilded doom',
      'Shadow Labyrinth eternal, purple lightning splits the dark',
      'Ancient relics wake with power, every rune ignites a spark',
      'No escape from goblin cunning, trapped inside the endless maze',
      'Bow before the phantom vault, lost forever in the haze',
    ],
    chords: [
      [47, 50, 54, 59],
      [43, 47, 50, 55],
      [40, 43, 47, 52],
      [42, 46, 49, 54],
    ],
    melody: [
      71, null, 74, 73, 71, null, 66, null, 71, 73, 74, 78, 74, null, 71, null,
      79, null, 78, 74, 71, null, 67, null, 71, null, 74, null, 71, null, null, null,
      76, null, 74, 71, 67, null, 64, null, 67, 71, 76, 74, 71, null, 67, null,
      70, null, 73, 78, 76, 73, 70, null, 73, null, 78, null, 73, null, null, null,
    ],
    chorusMelody: [
      83, null, 81, 78, 74, null, 78, null, 83, null, 85, 83, 78, null, 74, null,
      79, null, 83, null, 81, 79, 78, null, 74, null, 79, null, 78, null, null, null,
      76, null, 79, null, 83, null, 79, null, 76, null, 74, null, 71, null, 67, null,
      73, null, 78, null, 82, null, 78, null, 83, null, 78, null, 71, null, null, null,
    ],
    bass: [
      35, null, 42, null, 47, null, 42, null, 35, null, 38, null, 42, null, 38, null,
      31, null, 38, null, 43, null, 38, null, 31, null, 35, null, 38, null, 35, null,
      28, null, 35, null, 40, null, 35, null, 28, null, 31, null, 35, null, 31, null,
      30, null, 37, null, 42, null, 37, null, 30, null, 34, null, 37, null, 34, null,
    ],
    arpPattern: [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 3, 2, 1, 0],
    drumPattern: 'K..H.H..K.H.S..H',
    cyclesPerPlay: 2,
  },
  {
    id: 'obsidian_throne',
    number: 9,
    title: 'Obsidian Throne',
    mood: 'Boss Anthem · Epic Thunder',
    bpm: 146,
    keyLabel: 'C# Phrygian',
    accentColor: '#FB7185',
    leadTimbre: 'fire_synth',
    arpWave: 'square',
    bassWave: 'sawtooth',
    padWave: 'sawtooth',
    vocalStyle: { pitch: 0.78, rate: 1.12, choirVowel: 'ah' },
    lyrics: [
      'A champion descends the stairs with glowing shield and blazing sword!',
      'The boss has come to claim the gold, unleash the traps across the board!',
      'Break the Aegis, freeze the charge, shatter every shield of light',
      'Click to strike with thunder power, bring the giant down tonight!',
      'Obsidian Throne! Clash of titans roaring in the deep!',
      'Claim the boss chest, take the gems, the vault is ours to keep!',
      'Warlords fall and paladins kneel, no champion survives the floor',
      'Victory is carved in stone, the goblin empire rules once more!',
    ],
    chords: [
      [49, 52, 56, 61],
      [50, 54, 57, 62],
      [47, 50, 54, 59],
      [49, 52, 56, 61],
    ],
    melody: [
      73, null, 74, 73, 68, null, 73, null, 76, null, 74, 73, 71, null, 68, null,
      74, null, 78, null, 76, 74, 73, null, 69, null, 74, null, 78, null, null, null,
      71, null, 74, 73, 71, null, 66, null, 71, null, 74, 76, 78, null, 74, null,
      73, null, 76, null, 80, null, 78, 76, 74, 73, 71, 68, 73, null, null, null,
    ],
    chorusMelody: [
      85, null, 86, 85, 80, null, 85, null, 88, null, 86, 85, 83, null, 80, null,
      86, null, 85, null, 83, 81, 80, null, 78, null, 81, null, 85, null, null, null,
      83, null, 85, 83, 80, null, 78, null, 80, null, 83, 85, 86, null, 83, null,
      85, null, 88, null, 85, null, 83, 80, 78, 76, 74, 73, 73, null, null, null,
    ],
    bass: [
      37, 37, 37, 44, 37, 37, 38, 37, 37, 37, 44, 37, 37, 38, 37, null,
      38, 38, 38, 45, 38, 38, 45, 38, 38, 38, 42, 45, 38, 38, 45, null,
      35, 35, 35, 42, 35, 35, 42, 35, 35, 35, 38, 42, 35, 35, 42, null,
      37, 37, 44, 37, 38, 37, 44, 37, 37, 37, 44, 49, 37, null, null, null,
    ],
    arpPattern: [0, 3, 2, 3, 1, 3, 2, 0, 3, 2, 1, 2, 3, 2, 1, 0],
    drumPattern: 'KKHKS.HKKKHKS.A.',
    cyclesPerPlay: 2,
  },
  {
    id: 'vault_of_kings',
    number: 10,
    title: 'Vault of Kings',
    mood: 'Royal Fanfare · Golden Victory',
    bpm: 114,
    keyLabel: 'D Major',
    accentColor: '#E5A93B',
    leadTimbre: 'crystal_bell',
    arpWave: 'triangle',
    bassWave: 'triangle',
    padWave: 'sine',
    vocalStyle: { pitch: 1.04, rate: 1.0, choirVowel: 'ah' },
    lyrics: [
      'Towers made of shining coins, reaching higher to the sky',
      'Twenty floors of master traps, banners waving proud and high',
      'Prestige gems illuminate the grandest treasury ever known',
      'From humble spikes to golden halls, an empire all our own',
      'Hail the Vault of Kings tonight, let the golden trumpets play!',
      'Every hero met their match, every boss has passed away!',
      'Raise your mugs of cavern brew, legends forged in gold and fire',
      'Goblin Vault Incorporated, climbing ever higher and higher!',
    ],
    chords: [
      [50, 54, 57, 62],
      [45, 49, 52, 57],
      [47, 50, 54, 59],
      [43, 47, 50, 55],
    ],
    melody: [
      74, null, 74, 76, 78, null, 74, null, 81, null, 78, null, 76, null, null, null,
      73, null, 76, null, 81, null, 76, null, 73, null, 69, null, 73, null, null, null,
      71, null, 74, 76, 78, null, 74, null, 71, null, 74, null, 78, null, null, null,
      79, null, 78, 76, 74, null, 71, null, 74, null, 78, null, 74, null, null, null,
    ],
    chorusMelody: [
      86, null, 86, 85, 81, null, 85, null, 86, null, 81, null, 78, null, null, null,
      81, null, 85, null, 88, null, 85, null, 81, null, 76, null, 81, null, null, null,
      83, null, 81, 78, 74, null, 78, null, 83, null, 81, null, 78, null, null, null,
      79, null, 81, null, 83, null, 81, null, 86, null, 81, null, 74, null, null, null,
    ],
    bass: [
      38, null, null, 45, 50, null, 45, null, 38, null, 42, null, 45, null, 42, null,
      33, null, null, 40, 45, null, 40, null, 33, null, 37, null, 40, null, 37, null,
      35, null, null, 42, 47, null, 42, null, 35, null, 38, null, 42, null, 38, null,
      31, null, null, 38, 43, null, 38, null, 31, null, 35, null, 38, null, 43, null,
    ],
    arpPattern: [0, 1, 2, 3, 2, 1, 3, 2, 0, 2, 1, 3, 2, 3, 1, 0],
    drumPattern: 'K..HS..HK.H.S.H.',
    cyclesPerPlay: 2,
  },
];

export function getMusicTrackById(trackId: string): MusicTrackDef {
  return (
    DUNGEON_MUSIC_TRACKS.find((t) => t.id === trackId) ?? DUNGEON_MUSIC_TRACKS[0]
  );
}
