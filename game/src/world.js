// The island: one seeded world of terrain, resource nodes, buildings and the
// clock. World gen is deterministic from the seed; the clock drives the
// day-night rhythm that the whole game hangs on.
import { DAY_FRACTION, DAY_LENGTH, NODE, RABBIT, WOLF, WORLD } from './config.js';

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
      }
      if (wasNight && !isNight) {
        events |= EVENT_DAWN;
        state.toasts.push({ text: `Day ${state.day} — gather while the sun is up`, until: state.time + 4 });
      }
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
  const avoid = [{ x: cx, y: cy, r: 220 }, pond];
  const nodes = [];
  for (const p of scatter(rng, 64, 70, avoid)) nodes.push({ kind: 'tree', x: p.x, y: p.y, hits: NODE.tree.hits, maxHits: NODE.tree.hits, sway: rng.range(0, 6.28) });
  for (const p of scatter(rng, 24, 70, avoid)) nodes.push({ kind: 'rock', x: p.x, y: p.y, hits: NODE.rock.hits, maxHits: NODE.rock.hits, sway: 0 });
  for (const p of scatter(rng, 30, 70, avoid)) nodes.push({ kind: 'bush', x: p.x, y: p.y, hits: NODE.bush.hits, maxHits: NODE.bush.hits, sway: rng.range(0, 6.28) });
  for (const p of scatter(rng, 44, 60, avoid)) nodes.push({ kind: 'grass', x: p.x, y: p.y, hits: NODE.grass.hits, maxHits: NODE.grass.hits, sway: rng.range(0, 6.28) });
  // Flower meadows and dirt patches are decoration, never gathered.
  const flowers = scatter(rng, 90, 50, avoid).map((p) => ({ ...p, hue: rng.pick(['#e8a2c0', '#f2d16b', '#c9a2e8', '#ffffff']) }));
  const patches = scatter(rng, 26, 90, avoid).map((p) => ({ ...p, r: rng.range(50, 130) }));
  const rabbits = [];
  for (let i = 0; i < 4; i += 1) rabbits.push(makeRabbit(rng, cx, cy));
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
    nodes, flowers, patches, pond,
    buildings: [],
    wolves: [],
    rabbits,
    floats: [],
    toasts: [{ text: 'Gather wood and stone — build a campfire before dark', until: 9 }],
    dayWolfTimer: 40,
    rabbitTimer: 10,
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

export function spawnWolves(state, count, rng) {
  const p = state.player;
  const rand = rng ?? { range: (a, b) => a + Math.random() * (b - a) };
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + rand.range(0, 0.8);
    const dist = rand.range(520, 680);
    state.wolves.push({
      x: Math.max(40, Math.min(WORLD.width - 40, p.x + Math.cos(angle) * dist)),
      y: Math.max(40, Math.min(WORLD.height - 40, p.y + Math.sin(angle) * dist)),
      hp: WOLF.maxHealth, angle, biteCd: 0, wander: 0, state: 'hunt',
    });
  }
}

// ---- queries the player, enemy and render modules share ----

export function isNight(state) {
  return state.timeOfDay >= DAY_FRACTION;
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
    if (n.kind !== 'tree' && n.kind !== 'rock') continue;
    const r = n.kind === 'tree' ? 20 : 24;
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
