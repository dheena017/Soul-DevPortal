export interface RivalDef {
  id: string;
  name: string;
  title: string;
  avatarEmoji: string;
  accentColor: string;
  aggression: number; // 0.3..0.95
  bluffRate: number; // 0.05..0.45
  budgetMultiplier: number; // how high above perceived value they'll push
  favoriteShape?: 'pinball' | 'candy' | 'upright' | 'devkit';
  phrases: {
    bid: string[];
    bluff: string[];
    sweat: string[];
    out: string[];
  };
}

export const RIVALS: RivalDef[] = [
  {
    id: 'speedy_flipper',
    name: 'Ricky "QuickFlip"',
    title: 'Speedy Flipper',
    avatarEmoji: '⚡',
    accentColor: '#38bdf8',
    aggression: 0.78,
    bluffRate: 0.22,
    budgetMultiplier: 0.92,
    phrases: {
      bid: ['Fast cash!', 'Mine!', 'Flipping this tonight!'],
      bluff: ['Easy money here!', 'Too rich for you?'],
      sweat: ['Whoa, slow down...', 'Margin is getting thin!'],
      out: ['Out! Too steep.', 'Pass—not worth it.'],
    },
  },
  {
    id: 'deep_pocket_whale',
    name: 'Victor Sterling',
    title: 'Deep-Pocket Whale',
    avatarEmoji: '🎩',
    accentColor: '#eab308',
    aggression: 0.65,
    bluffRate: 0.15,
    budgetMultiplier: 1.35,
    phrases: {
      bid: ['Pocket change.', 'Raise it.', 'I want this lot.'],
      bluff: ['I always get my cab.', 'Don’t waste my time.'],
      sweat: ['Hmm... interesting.', 'Checking my ledger...'],
      out: ['Boring unit. I’m out.', 'Keep the junk.'],
    },
  },
  {
    id: 'nervous_bluffer',
    name: 'Melvin "Twitch"',
    title: 'Nervous Bluffer',
    avatarEmoji: '😰',
    accentColor: '#f43f5e',
    aggression: 0.85,
    bluffRate: 0.42,
    budgetMultiplier: 0.85,
    phrases: {
      bid: ['Uhh—bid!', 'I saw a Grail!!', 'Going in!'],
      bluff: ['DEFINITELY a prototype!', 'Don’t look under that tarp!'],
      sweat: ['Sweating bullets...', 'Wait, was that a fake?!'],
      out: ['Nope! I’m out!', 'Too scary for me!'],
    },
  },
  {
    id: 'pinball_purist',
    name: 'Barb "Silverball"',
    title: 'Pinball Purist',
    avatarEmoji: '🪩',
    accentColor: '#a855f7',
    aggression: 0.62,
    bluffRate: 0.1,
    budgetMultiplier: 1.25,
    favoriteShape: 'pinball',
    phrases: {
      bid: ['Pure silverball!', 'Solid playfield!', 'Bidding!'],
      bluff: ['Smells like a widebody.', 'You don’t know pins.'],
      sweat: ['Coils better work...', 'Hope the glass isn’t repro.'],
      out: ['No good pins here.', 'I’ll wait for the next unit.'],
    },
  },
  {
    id: 'akiba_importer',
    name: 'Kenji Sato',
    title: 'Candy Cab Importer',
    avatarEmoji: '🕹️',
    accentColor: '#22c55e',
    aggression: 0.72,
    bluffRate: 0.14,
    budgetMultiplier: 1.22,
    favoriteShape: 'candy',
    phrases: {
      bid: ['Clean Nanao tube!', 'Bidding!', 'Good chassis!'],
      bluff: ['Rare Japanese lot!', 'Trust my eye.'],
      sweat: ['Burn-in might be bad...', 'Shipping costs hurt.'],
      out: ['Pass. Too rough.', 'I’m out.'],
    },
  },
  {
    id: 'pcb_scrapper',
    name: 'Dante "Solder"',
    title: 'PCB Whisperer',
    avatarEmoji: '🔧',
    accentColor: '#fb923c',
    aggression: 0.58,
    bluffRate: 0.25,
    budgetMultiplier: 1.05,
    favoriteShape: 'devkit',
    phrases: {
      bid: ['Original chips!', 'I can fix that!', 'Bid!'],
      bluff: ['Saw green traces!', 'Clean board inside!'],
      sweat: ['Wait—was that burnt?', 'Oof, battery acid?'],
      out: ['Fried beyond repair.', 'Out!'],
    },
  },
];

export function pickAuctionRivals(count = 3): RivalDef[] {
  const pool = [...RIVALS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
