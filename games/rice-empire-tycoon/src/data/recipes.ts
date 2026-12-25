export interface RecipeDef {
  id: number;
  name: string;
  tier: 1 | 2 | 3 | 4 | 5;
  /** What one unit of raw rice is worth once it has become this. */
  worth: number;
  /** The machine that makes it. */
  maker: number;
  /** What the machine takes off the belt: another recipe, or 0 for raw rice. */
  input: number;
  /** How many of the input make one. */
  n: number;
  /** Recipes that must have been made first. */
  from: readonly number[];
  /** Region index that must be reached, 0 to 4. */
  region: number;
  snack?: boolean;
  /** The plain product this is a finer kind of. Whatever takes the plain one takes this too, and both share one box size. */
  like: number;
}
const R = (id: number, name: string, tier: RecipeDef['tier'], worth: number, maker: number, input: number, n: number, from: number[] = [], region = 0, snack = false, like = 0): RecipeDef => ({ id, name, tier, worth, maker, input, n, from, region, snack, like });
/** A finer kind of `like`, made in the same machine from the same thing. */
const K = (id: number, name: string, tier: RecipeDef['tier'], worth: number, maker: number, input: number, like: number, from: number[], region = 0): RecipeDef => R(id, name, tier, worth, maker, input, 2, from, region, false, like);

export const RECIPES: readonly RecipeDef[] = [
  R(1, 'Steamed White Rice', 1, 150, 6, 2, 2),
  R(2, 'Organic Brown Rice', 1, 90, 5, 0, 2),
  R(3, 'Golden Parboiled Rice', 1, 300, 4, 2, 2, [2]),
  R(4, 'Sticky Rice', 1, 380, 9, 1, 2, [1]),
  R(5, 'Fine Rice Flour', 1, 240, 7, 1, 2, [1]),
  R(6, 'Vermicelli Noodles', 2, 500, 10, 5, 2, [5]),
  R(7, 'Pad-Thai Noodles', 2, 620, 10, 5, 2, [6]),
  R(8, 'Crispy Rice Cakes', 2, 760, 11, 4, 2, [4], 0, true),
  R(9, 'Salted Rice Chips', 2, 920, 12, 5, 2, [5], 0, true),
  R(10, 'Puffed Snack Bites', 2, 1150, 16, 8, 2, [8], 0, true),
  R(11, 'Classic Rice Milk', 3, 1300, 13, 1, 3, [1]),
  R(12, 'Vanilla Almond Milk', 3, 1700, 16, 11, 2, [11]),
  R(13, 'Soft Rice Bread', 3, 1500, 14, 5, 3, [5]),
  R(14, 'Butter Rice Cookies', 3, 2000, 14, 5, 3, [13]),
  R(15, 'Matcha Rice Mochi', 3, 2500, 16, 4, 3, [4]),
  R(16, 'Egg Fried Rice', 4, 3300, 12, 4, 3, [4, 9]),
  R(17, 'Spicy Chili Bowl', 4, 4300, 16, 4, 3, [15], 0, true),
  R(18, 'Creamy Rice Pudding', 4, 5600, 13, 4, 3, [11, 4]),
  R(19, 'Sushi Platter', 4, 7300, 9, 1, 4, [4, 16]),
  R(20, 'Rice Paper Rolls', 4, 9500, 10, 5, 4, [7, 19]),
  R(21, 'Saffron Royal Biryani', 5, 14e3, 16, 3, 4, [3, 17], 1),
  R(22, 'Artisan Rice Sake', 5, 21e3, 13, 4, 4, [11, 18], 2),
  R(23, 'Golden Truffle Chips', 5, 32e3, 12, 5, 4, [9, 20], 3, true),
  R(24, 'Astronaut Rice', 5, 50e3, 11, 1, 4, [1, 22], 4),
  R(25, 'Starlight Risotto', 5, 90e3, 14, 4, 4, [21, 22, 23, 24], 4),
  K(26, 'Himalayan Red Rice', 2, 300, 5, 0, 2, [2]),
  K(27, 'Forbidden Black Rice', 3, 900, 5, 0, 2, [26]),
  K(28, 'Wild Forest Rice', 4, 2700, 5, 0, 2, [27]),
  K(29, 'Sun-Dried Flakes', 2, 450, 4, 2, 3, [3]),
  K(30, 'Smoked Rice', 3, 950, 4, 2, 3, [29]),
  K(31, 'Saffron Gold Rice', 4, 2600, 4, 2, 3, [30]),
  K(32, 'Jasmine Rice', 2, 700, 6, 2, 1, [1]),
  K(33, 'Royal Basmati', 3, 2700, 6, 2, 1, [32]),
  K(34, 'Pearl Sushi Rice', 4, 8500, 6, 2, 1, [33]),
  K(35, 'Toasted Flour', 2, 900, 7, 1, 5, [5]),
  K(36, 'Sweet Mochi Flour', 3, 3600, 7, 1, 5, [35]),
  K(37, 'Purple Rice Flour', 4, 12e3, 7, 1, 5, [36]),
  R(38, 'Grade A Rice', 1, 450, 15, 0, 2),
  R(39, 'Five-Colour Rice', 3, 1000, 15, 0, 2, [38]),
  R(40, 'Diamond Rice', 5, 6500, 15, 0, 2, [39], 1),
  R(41, 'Pancake Mix', 2, 1300, 8, 5, 2, [5]),
  R(42, 'Cocoa Cake Mix', 3, 4200, 8, 5, 2, [41]),
  R(43, 'Royal Berry Mix', 5, 28e3, 8, 5, 2, [42], 1),
];
/** Everything that can ride the belt: raw rice and every recipe. */
export const ITEMS = RECIPES.length + 1;
/** Item 0 on the belt. */
export const RAW_WORTH = 30;
export const recipe = (id: number): RecipeDef => RECIPES[id - 1];
export const itemName = (id: number): string => (id ? recipe(id).name : 'Raw rice');

/** Raw rice that goes into one unit. */
export const GRAIN: readonly number[] = (() => { const g = [1]; const need = (id: number): number => (id ? recipe(id).n * need(recipe(id).input) : 1); for (const r of RECIPES) g[r.id] = need(r.id); return g; })();
export const worthOf = (item: number): number => (item ? recipe(item).worth : RAW_WORTH);
/** Every machine from the field to this product. */
export const chain = (id: number): number[] => (id ? [...chain(recipe(id).input), recipe(id).maker] : []);
/** What a station can make, the plainest first. */
export const recipesOf = (station: number): RecipeDef[] => RECIPES.filter((r) => r.maker === station).sort((a, b) => a.worth - b.worth);
/** The Scanner and the Silo have a job of their own and can make something on the side. They take only part of the usual share, so the rest of the line keeps going. */
export const SIDE_MAKERS: ReadonlySet<number> = new Set([8, 15]);
export const SIDE_SHARE = 0.4;
/** Machines that do nothing but make things. */
export const MAKERS: ReadonlySet<number> = new Set(RECIPES.map((r) => r.maker).filter((id) => !SIDE_MAKERS.has(id)));
/** The plain product for a finer kind, and the item itself for everything else. */
export const baseOf = (item: number): number => (item && recipe(item).like) || item;
/** The kind of a plain product that is made now. */
export const kindNow = (making: readonly number[], plain: number): number => { const now = plain ? making[recipe(plain).maker] : 0; return now && baseOf(now) === plain ? now : plain; };
/** What a recipe really uses now: the kind that the machine before it makes. */
export const inputNow = (making: readonly number[], id: number): number => kindNow(making, recipe(id).input);

/** The first recipe of a machine that only cooks comes with it. */
export const basic = (id: number): boolean => MAKERS.has(recipe(id).maker) && recipesOf(recipe(id).maker)[0].id === id;
/** Better food pays back slower, so its price climbs faster than its worth. */
export const discoverCost = (id: number): number => (basic(id) ? 0 : recipe(id).worth * GRAIN[id] * 90 * (recipe(id).worth / 300) ** 3);
/** How many of ingredient `from` must have been made before `id` can be discovered. */
export const ingredientNeed = (id: number, from: number): number => Math.ceil([0, 40, 150, 500, 1500, 6000][recipe(id).tier] / GRAIN[from]);

/** A recipe earns a star each time the number made passes one of these. */
const MASTERY = [300, 3000, 20e3, 120e3, 600e3];
export const masteryAt = (id: number, star: number): number => Math.ceil(MASTERY[star] / GRAIN[id]);
export const masteryOf = (id: number, made: number): number => MASTERY.filter((_, i) => made >= masteryAt(id, i)).length;
export const TIER_NAMES = ['', 'Grain Basics', 'Noodles & Snacks', 'Bakery & Drinks', 'Restaurant Classics', 'Royal & Space'];

export const FLAVORS = [
  { name: 'Chili', does: 'Snacks sell for 30% more', color: '#e0402f' },
  { name: 'Cheese', does: 'Diners tip twice as much', color: '#f6b62c' },
  { name: 'Seaweed', does: '40% more XP', color: '#2f8f5b' },
  { name: 'Honey', does: '6% more golden boxes', color: '#e8902a' },
] as const;

/** The two menu boards: first what the six machines at the start of the belt make, a row for each, then everything cooked from it, the cheapest first. */
const BASICS = [15, 5, 4, 6, 7, 8];
export const MENU: readonly { name: string; items: readonly number[] }[] = [
  { name: 'Rice & Flour', items: [0, ...BASICS.flatMap((id) => recipesOf(id).map((r) => r.id))] },
  { name: 'Meals & Snacks', items: RECIPES.filter((r) => !BASICS.includes(r.maker)).sort((a, b) => a.worth * GRAIN[a.id] - b.worth * GRAIN[b.id]).map((r) => r.id) },
];
