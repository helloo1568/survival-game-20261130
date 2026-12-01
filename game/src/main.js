// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and game over.
//
// ?seed=N fixes the world. ?shot=start|day|night|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_DAYS_KEY, BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DAWN, EVENT_NIGHT } from './world.js';
import { ACTION_CONFIRM, ACTION_EAT, ACTION_GATHER, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { stepPlayer, scoreOf } from './player.js';
import { stepEnemies } from './enemies.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function readBestDays() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_DAYS_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBestDays(value) {
  try {
    window.localStorage.setItem(BEST_DAYS_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, null);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, readBest(), world.state.time, readBestDays());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let bestDays = readBestDays();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Gather wood and stone, build a campfire before dark.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const score = scoreOf(world.state);
    world.state.score = score;
    if (score > best) {
      best = score;
      saveBest(best);
    }
    const days = world.state.day - 1;
    if (days > bestDays) {
      bestDays = days;
      saveBestDays(bestDays);
    }
    announce(`Game over. Score ${score}. Best ${best}.`);
  }

  function buildControls(actions, clicked) {
    const state = world.state;
    const p = state.player;
    const move = input.direction();
    const mouse = input.mouse();
    const cam = {
      x: Math.max(0, Math.min(2600 - 1280, p.x - 640)),
      y: Math.max(0, Math.min(1900 - 720, p.y - 360)),
    };
    return {
      move,
      sprint: input.sprinting(),
      aim: { x: cam.x + mouse.x, y: cam.y + mouse.y },
      swing: clicked || input.takeClick() || (actions & ACTION_GATHER) !== 0,
      eat: (actions & ACTION_EAT) !== 0,
      build: input.takeBuildKey(),
    };
  }

  function handleActions(actions, clicked) {
    if ((clicked || (actions & ACTION_CONFIRM)) && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if ((clicked || (actions & (ACTION_PAUSE | ACTION_CONFIRM))) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(actions, clicked) {
    const state = world.state;
    if (screen === SCREEN_TITLE) {
      world.stepClock(STEP);
      return;
    }
    const controls = buildControls(actions, clicked);
    // Clicking also starts the swing; a click on the title screen starts the game.
    stepPlayer(state, STEP, controls, audio);
    stepEnemies(state, STEP, audio);
    const events = world.stepClock(STEP);
    if (events & EVENT_NIGHT) audio.wolfHowl();
    if (events & EVENT_DAWN) audio.dawn();
    if (state.over) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    const clicked = input.takeClick();
    handleActions(actions, clicked);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions, clicked);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, world.state.time, bestDays);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM') audio.toggleMute();
  });

  announce('Emberfall. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
