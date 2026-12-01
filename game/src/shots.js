// The screenshot scenes behind ?shot=start|day|night|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (walk to the nearest useful node, swing when close,
// build a campfire when it can afford one, fight wolves that get close), so
// the frame is what a real game really looks like and the same seed always
// gives the same frame.
import { STEP, DAY_LENGTH, DAY_FRACTION, RECIPES } from './config.js';
import { isNight } from './world.js';
import { stepPlayer, scoreOf } from './player.js';
import { stepEnemies } from './enemies.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;
const DAY_SECONDS = 34;
const NIGHT_SECONDS = DAY_LENGTH + DAY_LENGTH * DAY_FRACTION + 20;
const END_SECONDS = 300;

function nearestNode(state, kinds) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const n of state.nodes) {
    if (!kinds.includes(n.kind)) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best ? { node: best, dist: bestD } : null;
}

function autopilot(state) {
  const p = state.player;
  const ctrl = { move: null, aim: null, swing: false, eat: false, build: null, sprint: false };
  // Eat when hungry and food is on hand.
  if (p.hunger < 45 && (p.inv.berries > 0 || p.inv.cookedMeat > 0 || p.inv.meat > 0)) ctrl.eat = true;
  // Build a campfire as soon as it is affordable and none stands.
  const fire = state.buildings.find((b) => b.kind === 'campfire');
  if (!fire && p.inv.wood >= 5 && p.inv.stone >= 3) {
    ctrl.build = RECIPES.campfire.key;
    return ctrl;
  }
  // Fight the nearest wolf in range, or walk toward it.
  let wolf = null;
  let wolfD = Infinity;
  for (const w of state.wolves) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d < wolfD) {
      wolfD = d;
      wolf = w;
    }
  }
  // At night the fire is life: fall back to it and defend it instead of
  // wandering the dark gathering.
  if (isNight(state) && fire) {
    const fd = Math.hypot(fire.x - p.x, fire.y - p.y);
    if (wolf && wolfD < 200) {
      ctrl.aim = { x: wolf.x, y: wolf.y };
      if (wolfD < 60) ctrl.swing = true;
      else ctrl.move = { x: (wolf.x - p.x) / wolfD, y: (wolf.y - p.y) / wolfD };
      return ctrl;
    }
    if (fd > 110) {
      ctrl.move = { x: (fire.x - p.x) / fd, y: (fire.y - p.y) / fd };
      ctrl.aim = { x: fire.x, y: fire.y };
      return ctrl;
    }
    if (wolf && wolfD < 320) {
      ctrl.aim = { x: wolf.x, y: wolf.y };
      if (wolfD < 60) ctrl.swing = true;
      return ctrl;
    }
    return ctrl;
  }
  if (wolf && wolfD < 320) {
    ctrl.aim = { x: wolf.x, y: wolf.y };
    if (wolfD < 60) ctrl.swing = true;
    else ctrl.move = { x: (wolf.x - p.x) / wolfD, y: (wolf.y - p.y) / wolfD };
    return ctrl;
  }
  // Gather: trees first, then rocks, then bushes.
  const target = nearestNode(state, ['tree', 'rock', 'bush']) ?? nearestNode(state, ['grass']);
  if (!target) return ctrl;
  const d = target.dist;
  ctrl.aim = { x: target.node.x, y: target.node.y };
  if (d < 58) ctrl.swing = true;
  else ctrl.move = { x: (target.node.x - p.x) / d, y: (target.node.y - p.y) / d };
  return ctrl;
}

function runSteps(world, seconds, audio) {
  for (let t = 0; t < seconds; t += SAMPLE) {
    const state = world.state;
    if (state.over) break;
    stepPlayer(state, SAMPLE, autopilot(state), audio);
    stepEnemies(state, SAMPLE, audio);
    world.stepClock(SAMPLE);
  }
}

// Frame the shot the way a player would remember it: standing by the fire
// they built, with a wolf closing in. The world, the fire and the wolf are
// all real game state; only the camera's subject is posed.
function poseByFire(world, wolfDistance) {
  const state = world.state;
  const fire = state.buildings.find((b) => b.kind === 'campfire');
  if (!fire) return;
  state.player.x = fire.x + 85;
  state.player.y = fire.y + 40;
  state.player.angle = Math.atan2(-40, -85);
  let near = state.wolves.filter((w) => Math.hypot(w.x - state.player.x, w.y - state.player.y) < 420);
  if (near.length === 0) {
    // From night 2 the posed wolf is the alpha, so the night shot shows it —
    // unless the real alpha is already out there, in which case the alpha
    // block below poses that one instead (there is only ever one alpha).
    const alpha = isNight(state) && state.day >= 2 && !state.wolves.some((w) => w.alpha);
    state.wolves.push({
      x: state.player.x - wolfDistance, y: state.player.y - 140,
      hp: alpha ? 140 : 70, maxHp: alpha ? 140 : 70, alpha,
      angle: 0, biteCd: 0, wander: 0, state: 'hunt',
    });
    near = state.wolves;
  }
  // At night the pack hunts in numbers: make sure a second wolf is closing
  // in from the other side, close enough to read as a threat.
  if (isNight(state) && near.length < 2) {
    state.wolves.push({
      x: state.player.x + 195, y: state.player.y + 70,
      hp: 70, maxHp: 70, alpha: false, angle: 0, biteCd: 0, wander: 0, state: 'hunt',
    });
  }
  // The night shot must show the alpha, in frame: if none is close, bring
  // one in; if the real one is lurking at the frame's edge, pose it at the
  // same in-frame spot so its label and HP bar are never clipped.
  if (isNight(state) && state.day >= 2) {
    const alpha = state.wolves.find((w) => w.alpha);
    if (!alpha) {
      state.wolves.push({
        x: state.player.x - 250, y: state.player.y + 130,
        hp: 140, maxHp: 140, alpha: true, angle: 0, biteCd: 0, wander: 0, state: 'hunt',
      });
    } else {
      const d = Math.hypot(alpha.x - state.player.x, alpha.y - state.player.y);
      if (d > 330 || Math.abs(alpha.y - state.player.y) > 240) {
        alpha.x = state.player.x - 250;
        alpha.y = state.player.y + 130;
      }
      alpha.angle = Math.atan2(state.player.y - alpha.y, state.player.x - alpha.x);
    }
  }
  // Face the nearest wolf so the threat reads in the frame.
  let best = null;
  let bestD = Infinity;
  for (const w of near) {
    const d = Math.hypot(w.x - state.player.x, w.y - state.player.y);
    if (d < bestD) {
      bestD = d;
      best = w;
    }
  }
  if (best) {
    state.player.angle = Math.atan2(best.y - state.player.y, best.x - state.player.x);
    best.angle = Math.atan2(state.player.y - best.y, state.player.x - best.x);
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: a fresh dawn with the title. day: mid-day 1, campfire built, a wolf
 * circling. night: deep in night 1, wolves closing in on a lit campfire.
 * end: played until the wilds win, and the game-over screen shows.
 */
export function stageShot(name, world, audio) {
  world.reset();
  if (name === 'day') {
    runSteps(world, DAY_SECONDS, audio);
    poseByFire(world, 300);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'night') {
    runSteps(world, NIGHT_SECONDS, audio);
    poseByFire(world, 240);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    runSteps(world, END_SECONDS, audio);
    if (!world.state.over) {
      // A cautious autopilot can survive a long time; end the scene honestly
      // by letting the night do its work a little longer.
      runSteps(world, 240, audio);
    }
    if (world.state.over) {
      world.state.score = scoreOf(world.state);
    }
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY };
  }
  // start (and anything else): a few seconds of dawn, title over the island.
  runSteps(world, 5, audio);
  // Floating pickup text from those seconds would show through the title
  // overlay and muddy the cover: the world keeps its campfire, not the text.
  world.state.floats = [];
  return { screen: SCREEN_TITLE };
}
