// The island: one seeded world of terrain, resource nodes, buildings and the
// clock. World gen is deterministic from the seed; the clock drives the
// day-night rhythm that the whole game hangs on.
import { ALPHA, DAY_FRACTION, DAY_LENGTH, DEER, NODE, RABBIT, WOLF, WORLD } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_DAWN = 4;
export const EVENT_NIGHT = 8;
export const EVENT_PICKUP = 16;

function scatter(rng, count, margin, avoid) {
  const points = [];
  let guard = 0;
  while (points.length < count && guard < count * 40) {
    guard += 1;
    const x = rng.range(margin, WORLD.width - margin);
    const y = rng.range(margin, WORLD.height - margin);
    if (avoid && avoid.some((a) => Math.hypot(x - a.x, y - a.y) < a.r)) continue;
    if (points.some((p) => Math.hypot(x - p.x, y - p.y) < 46)) continue;
    points.push({ x, y });
  }
  return points;
}

// Ground detail has no minimum spacing: tufts and pebbles are meant to be
// thick on the ground, so a plain seeded rain of points is what we want.
function rain(rng, count, margin) {
  const points = [];
  for (let i = 0; i < count; i += 1) {
    points.push({ x: rng.range(margin, WORLD.width - margin), y: rng.range(margin, WORLD.height - margin) });
  }
  return points;
}

// A walked dirt path: a jittered line of points from one landmark to
// another, drawn as one soft stroke so the eye can follow it.
function makePath(rng, from, to) {
  const points = [];
  const steps = Math.max(6, Math.floor(Math.hypot(to.x - from.x, to.y - from.y) / 46));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const bend = Math.sin(t * Math.PI) * rng.range(-70, 70);
    points.push({
      x: from.x + (to.x - from.x) * t + (i === 0 || i === steps ? 0 : rng.range(-16, 16) - bend * 0.4),
      y: from.y + (to.y - from.y) * t + (i === 0 || i === steps ? 0 : rng.range(-16, 16) + bend * 0.3),
    });
  }
  return points;
}

// The field log the HUD shows: the last few things the wilds did, newest
// last. Capped so it stays a log, not a novel.
export function pushLog(state, text) {
  if (!state.log) state.log = [];
  if (state.log[state.log.length - 1] === text) return;
  state.log.push(text);
  while (state.log.length > 5) state.log.shift();
}

export function createWorld(rng) {
  const state = freshState(rng);
  return {
    state,
    reset() {
      const next = freshState(rng);
      for (const key of Object.keys(state)) delete state[key];
      Object.assign(state, next);
    },
    // Advance the clock and the night spawns; the player and the animals move
    // in their own modules. Returns an event bitmask.
    stepClock(dt) {
      let events = EVENT_NONE;
      const before = state.timeOfDay;
      state.time += dt;
      state.timeOfDay = (state.time % DAY_LENGTH) / DAY_LENGTH;
      state.day = Math.floor(state.time / DAY_LENGTH) + 1;
      const wasNight = before >= DAY_FRACTION;
      const isNight = state.timeOfDay >= DAY_FRACTION;
      if (!wasNight && isNight) {
        events |= EVENT_NIGHT;
        spawnWolves(state, 2 + Math.min(3, state.day), rng);
        state.toasts.push({ text: 'Night falls — wolves are hunting!', until: state.time + 4 });
        pushLog(state, 'Night falls — wolves are hunting');
      }
      if (wasNight && !isNight) {
        events |= EVENT_DAWN;
        state.toasts.push({ text: `Day ${state.day} — gather while the sun is up`, until: state.time + 4 });
        pushLog(state, `Dawn of day ${state.day} — the wilds wake`);
      }
      // Field-log spotting: the first time a creature drifts into view, the
      // log names it and its distance, the way a journal would.
      for (const key of Object.keys(state.spotCd)) {
        if (state.spotCd[key] > 0) state.spotCd[key] -= dt;
      }
      const p = state.player;
      const spot = (list, key, range, label) => {
        if (state.spotCd[key] > 0) return;
        let best = Infinity;
        let found = null;
        for (const c of list) {
          const d = Math.hypot(c.x - p.x, c.y - p.y);
          if (d < best) {
            best = d;
            found = c;
          }
        }
        if (found && best < range) {
          pushLog(state, `${label(found)} — ${Math.round(best)} paces`);
          state.spotCd[key] = 26;
        }
      };
      spot(state.deer, 'deer', 430, () => 'Deer spotted');
      spot(state.wolves, 'wolf', 430, (w) => (w.alpha ? 'The ALPHA is near' : 'Wolf pack circling'));
      spot(state.rabbits, 'rabbit', 300, () => 'Rabbit nearby');
      // A lone wolf sometimes wanders in by day, so daylight is never fully safe.
      state.dayWolfTimer -= dt;
      if (state.dayWolfTimer <= 0 && !isNight && state.wolves.length < 2) {
        state.dayWolfTimer = 50;
        spawnWolves(state, 1, rng);
      }
      // Rabbits drift back in over time.
      state.rabbitTimer -= dt;
      if (state.rabbitTimer <= 0 && state.rabbits.length < 5) {
        state.rabbitTimer = 14;
        spawnRabbit(state, rng);
      }
      // Deer drift back in too, more slowly.
      state.deerTimer -= dt;
      if (state.deerTimer <= 0 && state.deer.length < 4) {
        state.deerTimer = 20;
        spawnDeer(state, rng);
      }
      state.toasts = state.toasts.filter((t) => t.until > state.time);
      state.floats = state.floats.filter((f) => f.life > 0);
      for (const f of state.floats) f.life -= dt;
      return events;
    },
  };
}

function freshState(rng) {
  const cx = WORLD.width / 2;
  const cy = WORLD.height / 2;
  const pond = { x: rng.range(500, WORLD.width - 500), y: rng.range(420, WORLD.height - 420), rx: rng.range(180, 260), ry: rng.range(120, 170) };
  const stoneCircle = { x: rng.range(420, WORLD.width - 420), y: rng.range(380, WORLD.height - 380), r: 110 };
  const avoid = [{ x: cx, y: cy, r: 220 }, pond, stoneCircle];
  const nodes = [];
  for (const p of scatter(rng, 90, 70, avoid)) nodes.push({ kind: 'tree', x: p.x, y: p.y, hits: NODE.tree.hits, maxHits: NODE.tree.hits, sway: rng.range(0, 6.28) });
  for (const p of scatter(rng, 60, 70, avoid)) nodes.push({ kind: 'pine', x: p.x, y: p.y, hits: NODE.pine.hits, maxHits: NODE.pine.hits, sway: rng.range(0, 6.28) });
  for (const p of scatter(rng, 48, 70, avoid)) nodes.push({ kind: 'rock', x: p.x, y: p.y, hits: NODE.rock.hits, maxHits: NODE.rock.hits, sway: 0 });
  for (const p of scatter(rng, 56, 70, avoid)) nodes.push({ kind: 'bush', x: p.x, y: p.y, hits: NODE.bush.hits, maxHits: NODE.bush.hits, sway: rng.range(0, 6.28) });
  for (const p of scatter(rng, 110, 60, avoid)) nodes.push({ kind: 'grass', x: p.x, y: p.y, hits: NODE.grass.hits, maxHits: NODE.grass.hits, sway: rng.range(0, 6.28) });
  // Flower meadows and dirt patches are decoration, never gathered.
  const flowers = scatter(rng, 170, 50, avoid).map((p) => ({ ...p, hue: rng.pick(['#e8a2c0', '#f2d16b', '#c9a2e8', '#ffffff']) }));
  const patches = scatter(rng, 40, 90, avoid).map((p) => ({ ...p, r: rng.range(50, 130) }));
  // Ground cover so no view is one flat colour: broad meadow tones, a rain
  // of grass tufts and pebbles, fallen logs, and walked dirt paths from the
  // spawn clearing to the pond and the stone circle.
  const meadows = rain(rng, 30, 120).map((p) => ({ ...p, rx: rng.range(120, 300), ry: rng.range(80, 190), tone: rng.int(0, 2), rot: rng.range(0, 3.1) }));
  const tufts = rain(rng, 460, 30).map((p) => ({ ...p, s: rng.range(0.7, 1.5), tone: rng.int(0, 2), sway: rng.range(0, 6.28) }));
  const pebbles = rain(rng, 150, 30).map((p) => ({ ...p, r: rng.range(2, 4.5) }));
  const logs = scatter(rng, 5, 120, avoid).map((p) => ({ ...p, angle: rng.range(0, 3.1), len: rng.range(54, 84) }));
  const paths = [
    makePath(rng, { x: cx, y: cy }, { x: pond.x - pond.rx * 0.55, y: pond.y + pond.ry * 0.4 }),
    makePath(rng, { x: cx, y: cy }, { x: stoneCircle.x, y: stoneCircle.y + 60 }),
  ];
  const rabbits = [];
  for (let i = 0; i < 4; i += 1) rabbits.push(makeRabbit(rng, cx, cy));
  const deer = [];
  for (let i = 0; i < 3; i += 1) deer.push(makeDeer(rng, cx, cy));
  return {
    time: 0,
    timeOfDay: 0,
    day: 1,
    isNight: false,
    player: {
      x: cx, y: cy, angle: -Math.PI / 2, hp: 100, hunger: 100, torches: 0,
      swing: 0, swingAngle: 0, hurtFlash: 0, inv: { wood: 0, stone: 0, berries: 0, fiber: 0, meat: 0, cookedMeat: 0 },
      kills: 0, gathered: 0, built: 0,
    },
    nodes, flowers, patches, pond, stoneCircle,
    meadows, tufts, pebbles, logs, paths,
    buildings: [],
    wolves: [],
    rabbits,
    deer,
    floats: [],
    log: ['Dawn breaks over the ashen wilds'],
    spotCd: { deer: 0, wolf: 0, rabbit: 0 },
    toasts: [{ text: 'Gather wood and stone — build a campfire before dark', until: 9 }],
    dayWolfTimer: 40,
    rabbitTimer: 10,
    deerTimer: 12,
    wolvesSlain: 0,
    alphaSlain: false,
    score: 0,
    over: false,
  };
}

function makeRabbit(rng, cx, cy) {
  return {
    x: cx + rng.range(-500, 500), y: cy + rng.range(-380, 380),
    hp: RABBIT.maxHealth, angle: rng.range(0, 6.28), wander: rng.range(1, 3),
  };
}

export function spawnRabbit(state, rng) {
  const p = state.player;
  state.rabbits.push(makeRabbit(rng, p.x, p.y));
}

function makeDeer(rng, cx, cy) {
  return {
    x: cx + rng.range(-600, 600), y: cy + rng.range(-450, 450),
    hp: DEER.maxHealth, angle: rng.range(0, 6.28), wander: rng.range(1, 3),
  };
}

export function spawnDeer(state, rng) {
  const p = state.player;
  state.deer.push(makeDeer(rng, p.x, p.y));
}

export function spawnWolves(state, count, rng) {
  const p = state.player;
  const rand = rng ?? { range: (a, b) => a + Math.random() * (b - a) };
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + rand.range(0, 0.8);
    const dist = rand.range(520, 680);
    // From night 2 the first wolf of the night is the alpha: bigger, tougher,
    // a harder bite.
    const alpha = state.day >= 2 && i === 0;
    state.wolves.push({
      x: Math.max(40, Math.min(WORLD.width - 40, p.x + Math.cos(angle) * dist)),
      y: Math.max(40, Math.min(WORLD.height - 40, p.y + Math.sin(angle) * dist)),
      hp: alpha ? ALPHA.maxHealth : WOLF.maxHealth,
      maxHp: alpha ? ALPHA.maxHealth : WOLF.maxHealth,
      alpha, angle, biteCd: 0, wander: 0, state: 'hunt',
    });
  }
}

// ---- queries the player, enemy and render modules share ----

export function isNight(state) {
  return state.timeOfDay >= DAY_FRACTION;
}

// Whether the current day's quest is done: a campfire built (day 1), a wolf
// driven off (day 2), the alpha slain (day 3 and on).
export function objectiveDone(state) {
  if (state.day === 1) return state.buildings.some((b) => b.kind === 'campfire');
  if (state.day === 2) return state.wolvesSlain > 0;
  return state.alphaSlain;
}

// Clock text for the HUD: the day starts at dawn, 06:00, and sunset falls
// 15 hours later at 21:00 (daylight is 62.5% of the 24-hour clock).
export function clockText(state) {
  const minutes = Math.floor((6 * 60 + state.timeOfDay * 24 * 60) % (24 * 60));
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function daylight(state) {
  // 1 at noon, 0 deep at night, with a short dusk/dawn ramp either side.
  const f = state.timeOfDay;
  if (f < DAY_FRACTION - 0.06) return 1;
  if (f < DAY_FRACTION + 0.02) return 1 - (f - (DAY_FRACTION - 0.06)) / 0.08;
  if (f < 0.94) return 0;
  return (f - 0.94) / 0.06;
}

export function nearestLitFire(state, x, y, radius) {
  for (const b of state.buildings) {
    if (b.kind === 'campfire' && b.lit && Math.hypot(b.x - x, b.y - y) < radius) return b;
  }
  return null;
}

export function solidAt(state, x, y, radius) {
  // Trees and rocks block movement; the pond is shallow and walkable.
  for (const n of state.nodes) {
    if (n.kind !== 'tree' && n.kind !== 'pine' && n.kind !== 'rock') continue;
    const r = n.kind === 'rock' ? 24 : 20;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < r + radius) return { x: n.x, y: n.y, r };
  }
  for (const b of state.buildings) {
    if (b.kind !== 'campfire') continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < 22 + radius) return { x: b.x, y: b.y, r: 22 };
  }
  return null;
}

export function moveWithCollision(state, body, dx, dy) {
  const nx = Math.max(24, Math.min(WORLD.width - 24, body.x + dx));
  const ny = Math.max(24, Math.min(WORLD.height - 24, body.y + dy));
  const hit = solidAt(state, nx, ny, body.radius ?? 14);
  if (!hit) {
    body.x = nx;
    body.y = ny;
    return;
  }
  // Slide along the obstacle instead of stopping dead.
  const d = Math.hypot(nx - hit.x, ny - hit.y) || 1;
  const push = (hit.r + (body.radius ?? 14) - d) / d;
  body.x = Math.max(24, Math.min(WORLD.width - 24, nx + (nx - hit.x) * push));
  body.y = Math.max(24, Math.min(WORLD.height - 24, ny + (ny - hit.y) * push));
}

export function addFloat(state, x, y, text, color) {
  state.floats.push({ x, y, text, color: color ?? '#ffffff', life: 1.1 });
}
