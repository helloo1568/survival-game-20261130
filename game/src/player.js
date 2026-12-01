// The player: movement, the axe swing that gathers and fights, eating and
// building. One axe does every job, so the controls stay small and the
// screenshots stay readable: move, swing, eat, build.
import { DEER, FOOD, ITEM_NAMES, NODE, PLAYER, RECIPES } from './config.js';
import { addFloat, isNight, nearestLitFire, moveWithCollision, pushLog } from './world.js';

export const EVENT_NONE = 0;

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function stepPlayer(state, dt, ctrl, audio) {
  const p = state.player;
  if (p.hp <= 0) return;
  if (p.swing > 0) p.swing -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt;

  // Face the mouse when it moves; otherwise face where we walk.
  if (ctrl.aim) p.angle = Math.atan2(ctrl.aim.y - p.y, ctrl.aim.x - p.x);
  if (ctrl.move) {
    const sprint = ctrl.sprint && p.hunger > 5;
    const speed = PLAYER.speed * (sprint ? 1.35 : 1);
    const nx = p.x + ctrl.move.x * speed * dt;
    const ny = p.y + ctrl.move.y * speed * dt;
    const body = { x: p.x, y: p.y, radius: PLAYER.radius };
    moveWithCollision(state, body, nx - p.x, ny - p.y);
    p.x = body.x;
    p.y = body.y;
    if (sprint) p.hunger = Math.max(0, p.hunger - 0.9 * dt);
    if (!ctrl.aim) p.angle = Math.atan2(ctrl.move.y, ctrl.move.x);
  }

  if (ctrl.swing && p.swing <= 0) swingAxe(state, audio);
  if (ctrl.eat) eatFood(state, audio);
  if (ctrl.build) buildRecipe(state, ctrl.build, audio);

  // Hunger always ticks; starving hurts. A lit campfire nearby heals and
  // warms; the open dark at night chills.
  const night = isNight(state);
  p.hunger = Math.max(0, p.hunger - (PLAYER.hungerPerSecond + (night ? PLAYER.hungerNightExtra : 0)) * dt);
  if (p.hunger <= 0) p.hp -= PLAYER.starvePerSecond * dt;
  const fire = nearestLitFire(state, p.x, p.y, 180);
  if (fire) {
    p.hp = Math.min(PLAYER.maxHealth, p.hp + PLAYER.regenNearFire * dt);
  } else if (night && p.torches === 0) {
    p.hp -= PLAYER.coldPerSecond * dt;
    if (!state.coldWarned || state.time - state.coldWarned > 8) {
      state.coldWarned = state.time;
      state.toasts.push({ text: 'Freezing! Get to a campfire or craft a torch (3)', until: state.time + 4 });
    }
  }
  if (p.hp <= 0) {
    p.hp = 0;
    state.over = true;
    state.score = scoreOf(state);
    if (audio) audio.gameOver();
  }
  // The HUD score is live: gathering, kills and building tick it up the
  // moment they happen, so it is never 0 once the player has done anything.
  state.score = scoreOf(state);
}

function swingAxe(state, audio) {
  const p = state.player;
  p.swing = PLAYER.axeCooldown;
  p.swingAngle = p.angle;
  if (audio) audio.chop();
  // Nodes in the arc lose hits and fall, paying out their yield.
  for (const n of state.nodes) {
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d > PLAYER.axeRange + 22) continue;
    if (Math.abs(angleDiff(Math.atan2(n.y - p.y, n.x - p.x), p.angle)) > PLAYER.axeArc) continue;
    n.hits -= 1;
    addFloat(state, n.x, n.y - 20, n.hits > 0 ? '…' : '+', '#ffe9a8');
    if (n.hits <= 0) {
      const y = NODE[n.kind].yield;
      for (const [item, count] of Object.entries(y)) {
        p.inv[item] = (p.inv[item] ?? 0) + count;
        addFloat(state, n.x, n.y - 30, `+${count} ${ITEM_NAMES[item]}`, '#ffe9a8');
      }
      p.gathered += 1;
      if (audio) audio.pickup();
      // A felled node grows back elsewhere after a while, so the island never
      // runs dry: remove it here and let the world re-seed it on reset only.
      n.dead = true;
    }
    break;
  }
  state.nodes = state.nodes.filter((n) => !n.dead);
  // Wolves and rabbits in the arc take the hit instead of, or as well as, wood.
  for (const w of state.wolves) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d > PLAYER.axeRange + (w.alpha ? 20 : WOLF_RADIUS)) continue;
    if (Math.abs(angleDiff(Math.atan2(w.y - p.y, w.x - p.x), p.angle)) > PLAYER.axeArc) continue;
    w.hp -= PLAYER.axeDamage;
    addFloat(state, w.x, w.y - 20, `-${PLAYER.axeDamage}`, '#ff9a7a');
  }
  for (const r of state.rabbits) {
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    if (d > PLAYER.axeRange + 14) continue;
    if (Math.abs(angleDiff(Math.atan2(r.y - p.y, r.x - p.x), p.angle)) > PLAYER.axeArc) continue;
    r.hp -= PLAYER.axeDamage;
  }
  for (const r of state.deer) {
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    if (d > PLAYER.axeRange + DEER.radius + 4) continue;
    if (Math.abs(angleDiff(Math.atan2(r.y - p.y, r.x - p.x), p.angle)) > PLAYER.axeArc) continue;
    r.hp -= PLAYER.axeDamage;
  }
}

const WOLF_RADIUS = 15;

function eatFood(state, audio) {
  const p = state.player;
  if (p.hunger >= PLAYER.maxHunger && p.hp >= PLAYER.maxHealth) return;
  // Best first: cooked meat, then berries, then raw meat (cooked free beside a fire).
  const fire = nearestLitFire(state, p.x, p.y, 180);
  const order = ['cookedMeat', 'berries', 'meat'];
  for (const item of order) {
    if ((p.inv[item] ?? 0) <= 0) continue;
    p.inv[item] -= 1;
    const food = item === 'meat' && fire ? FOOD.cookedMeat : FOOD[item];
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + food.hunger);
    p.hp = Math.min(PLAYER.maxHealth, p.hp + food.health);
    addFloat(state, p.x, p.y - 26, `+${food.hunger} hunger`, '#a8e6a1');
    if (audio) audio.eat();
    return;
  }
  state.toasts.push({ text: 'Nothing to eat — gather berries from bushes', until: state.time + 3 });
}

function buildRecipe(state, key, audio) {
  const p = state.player;
  const entry = Object.entries(RECIPES).find(([, r]) => r.key === key);
  if (!entry) return;
  const [id, recipe] = entry;
  for (const [item, count] of Object.entries(recipe.cost)) {
    if ((p.inv[item] ?? 0) < count) {
      state.toasts.push({ text: `Need ${count} ${ITEM_NAMES[item]} for ${recipe.name}`, until: state.time + 3 });
      return;
    }
  }
  for (const [item, count] of Object.entries(recipe.cost)) p.inv[item] -= count;
  if (id === 'bandage') {
    p.hp = Math.min(PLAYER.maxHealth, p.hp + 25);
    addFloat(state, p.x, p.y - 26, '+25 health', '#a8e6a1');
    pushLog(state, 'Wounds bound with a bandage');
  } else if (id === 'torch') {
    p.torches += 1;
    addFloat(state, p.x, p.y - 26, 'Torch lit — the dark shrinks', '#ffd27a');
    pushLog(state, 'Torch lit — the dark shrinks');
  } else {
    const bx = p.x + Math.cos(p.angle) * 44;
    const by = p.y + Math.sin(p.angle) * 44;
    state.buildings.push({ kind: id, x: bx, y: by, lit: id === 'campfire', charges: id === 'spikes' ? 2 : 0 });
    addFloat(state, bx, by - 24, `${recipe.name} built!`, '#ffd27a');
    pushLog(state, id === 'campfire' ? 'Campfire built — light vs the dark' : `${recipe.name} built`);
    p.built += 1;
  }
  if (audio) audio.build();
}

export function scoreOf(state) {
  const p = state.player;
  return (state.day - 1) * 100 + p.gathered * 2 + p.kills * 15 + p.built * 10 + state.wolvesSlain * 10 + (state.alphaSlain ? 50 : 0);
}
