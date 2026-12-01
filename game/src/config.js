// Emberfall: tuning and recipes. One place for every number the game balances on,
// so a play-test changes one value here instead of hunting through the logic.
export const STEP = 1 / 60;
export const BEST_KEY = 'emberfall-best-score';
export const BEST_DAYS_KEY = 'emberfall-best-days';

// World size in world units (the camera shows a 1280x720 window of it).
export const WORLD = { width: 2600, height: 1900 };

// A full day is 96 seconds: 60 s of daylight, 36 s of night. Dawn starts day 1.
export const DAY_LENGTH = 96;
export const DAY_FRACTION = 0.625; // daylight share of DAY_LENGTH

export const PLAYER = {
  radius: 16,
  speed: 205,
  maxHealth: 100,
  maxHunger: 100,
  // Hunger drains slowly by day, faster at night and while sprinting.
  hungerPerSecond: 0.55,
  hungerNightExtra: 0.35,
  starvePerSecond: 3,
  regenNearFire: 2.5,
  coldPerSecond: 2.5,
  axeDamage: 34,
  axeRange: 52,
  axeArc: 1.15,
  axeCooldown: 0.34,
  gatherRange: 64,
};

export const WOLF = {
  radius: 15,
  speed: 132,
  nightSpeed: 158,
  maxHealth: 70,
  biteDamage: 9,
  biteCooldown: 0.9,
  biteRange: 34,
  // How far a wolf notices the player (longer at night, shorter near a lit fire).
  senseDay: 260,
  senseNight: 460,
  senseNearFire: 150,
};

export const RABBIT = { radius: 9, speed: 170, maxHealth: 20, fleeRange: 170 };

// Deer: a second prey animal — faster than a rabbit, flees sooner, and worth
// two meat instead of one.
export const DEER = { radius: 12, speed: 205, maxHealth: 30, fleeRange: 210, meat: 2 };

// The alpha: from night 2 the pack hunts with a bigger, tougher wolf — more
// health, a harder bite, worth more score when driven off.
export const ALPHA = { radius: 20, maxHealth: 140, biteDamage: 14 };

// One named quest per day, shown under the day pill. Day 1 is the build,
// day 2 is the pack, day 3 and on is the alpha.
export const OBJECTIVES = [
  'Build a campfire before dark',
  'Drive off the wolf pack',
  'Slay the alpha wolf',
];
export function objectiveForDay(day) {
  return OBJECTIVES[Math.min(day, OBJECTIVES.length) - 1];
}

// Resource node yields and hit points. A node takes several axe swings to fall.
export const NODE = {
  tree: { hits: 3, yield: { wood: 3 } },
  pine: { hits: 3, yield: { wood: 3 } },
  rock: { hits: 4, yield: { stone: 3 } },
  bush: { hits: 2, yield: { berries: 3, fiber: 1 } },
  grass: { hits: 1, yield: { fiber: 2 } },
};

// What can be built or crafted, and what each costs. Campfires light the night and
// heal; spikes wound wolves that step on them; torches widen the lantern light;
// bandages spend fiber and berries to close wounds.
export const RECIPES = {
  campfire: { name: 'Campfire', key: '1', cost: { wood: 5, stone: 3 }, desc: 'Light + heal nearby' },
  spikes: { name: 'Spike trap', key: '2', cost: { wood: 4 }, desc: 'Wounds wolves that step on it' },
  torch: { name: 'Torch', key: '3', cost: { wood: 2, fiber: 1 }, desc: '+light radius at night' },
  bandage: { name: 'Bandage', key: '4', cost: { fiber: 2, berries: 1 }, desc: 'Heal 25 health now' },
};

export const FOOD = {
  berries: { hunger: 18, health: 2 },
  meat: { hunger: 16, health: 0 },
  cookedMeat: { hunger: 34, health: 6 },
};

// Eating meat beside a lit campfire cooks it first (free, instant): survival is
// easier when you defend a fire instead of running through the dark.
export const ITEM_NAMES = { wood: 'Wood', stone: 'Stone', berries: 'Berries', fiber: 'Fiber', meat: 'Meat', cookedMeat: 'Cooked' };
