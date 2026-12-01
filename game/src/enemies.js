// Wolves and rabbits: the threat on screen, and the prey that feeds you.
// Wolves hunt by scent — farther at night, slower near a lit fire. Rabbits
// flee anything that gets close and are one axe swing of meat.
import { ALPHA, DEER, PLAYER, RABBIT, WOLF } from './config.js';
import { scoreOf } from './player.js';
import { addFloat, isNight, nearestLitFire, moveWithCollision, pushLog } from './world.js';

export function stepEnemies(state, dt, audio) {
  const p = state.player;
  const night = isNight(state);
  for (const w of state.wolves) {
    if (w.hp <= 0) continue;
    if (w.biteCd > 0) w.biteCd -= dt;
    const d = Math.hypot(p.x - w.x, p.y - w.y);
    const fire = nearestLitFire(state, w.x, w.y, 170);
    const sense = night ? WOLF.senseNight : WOLF.senseDay;
    const effectiveSense = fire ? Math.min(sense, WOLF.senseNearFire) : sense;
    const speed = (night ? WOLF.nightSpeed : WOLF.speed) * (fire ? 0.55 : 1);
    if (p.hp > 0 && d < effectiveSense) {
      // Chase, but circle a little so the pack does not stack on one point.
      const a = Math.atan2(p.y - w.y, p.x - w.x) + Math.sin(state.time * 1.3 + w.x) * 0.25;
      w.angle = a;
      const body = { x: w.x, y: w.y, radius: WOLF.radius };
      moveWithCollision(state, body, Math.cos(a) * speed * dt, Math.sin(a) * speed * dt);
      w.x = body.x;
      w.y = body.y;
      if (d < WOLF.biteRange + PLAYER.radius && w.biteCd <= 0) {
        w.biteCd = WOLF.biteCooldown;
        p.hp -= w.alpha ? ALPHA.biteDamage : WOLF.biteDamage;
        p.hurtFlash = 0.35;
        addFloat(state, p.x, p.y - 26, `-${w.alpha ? ALPHA.biteDamage : WOLF.biteDamage}`, '#ff6b5e');
        if (audio) audio.hurt();
        if (p.hp <= 0) {
          p.hp = 0;
          state.over = true;
          if (audio) audio.gameOver();
        }
      }
    } else {
      // Wander: drift, sniff, change direction now and then.
      w.wander -= dt;
      if (w.wander <= 0) {
        w.wander = 1.5 + Math.random() * 2;
        w.angle = Math.random() * Math.PI * 2;
      }
      const body = { x: w.x, y: w.y, radius: WOLF.radius };
      moveWithCollision(state, body, Math.cos(w.angle) * speed * 0.45 * dt, Math.sin(w.angle) * speed * 0.45 * dt);
      w.x = body.x;
      w.y = body.y;
    }
    // Spike traps wound wolves that step on them.
    for (const b of state.buildings) {
      if (b.kind !== 'spikes' || b.charges <= 0) continue;
      if (Math.hypot(b.x - w.x, b.y - w.y) < 30) {
        b.charges -= 1;
        w.hp -= 30;
        addFloat(state, w.x, w.y - 20, '-30 trap!', '#ff9a7a');
        if (b.charges <= 0) state.buildings = state.buildings.filter((x) => x !== b);
      }
    }
    if (w.hp <= 0) {
      p.kills += 1;
      state.wolvesSlain += 1;
      if (w.alpha) {
        state.alphaSlain = true;
        p.inv.meat = (p.inv.meat ?? 0) + 2;
        addFloat(state, w.x, w.y - 24, 'Alpha slain! +2 Meat', '#ffd27a');
        pushLog(state, 'Alpha slain! The pack scatters');
      } else {
        p.inv.meat = (p.inv.meat ?? 0) + 1;
        addFloat(state, w.x, w.y - 24, '+1 Meat', '#ffb08a');
        pushLog(state, 'Wolf driven off — +1 meat');
      }
      if (audio) audio.wolfDie();
    }
  }
  state.wolves = state.wolves.filter((w) => w.hp > 0);

  for (const r of state.rabbits) {
    if (r.hp <= 0) {
      p.inv.meat = (p.inv.meat ?? 0) + 1;
      p.kills += 1;
      addFloat(state, r.x, r.y - 18, '+1 Meat', '#ffb08a');
      pushLog(state, 'Rabbit down — +1 meat');
      if (audio) audio.pickup();
      continue;
    }
    r.wander -= dt;
    let flee = null;
    const dp = Math.hypot(p.x - r.x, p.y - r.y);
    if (dp < RABBIT.fleeRange) flee = Math.atan2(r.y - p.y, r.x - p.x);
    if (!flee) {
      for (const w of state.wolves) {
        if (Math.hypot(w.x - r.x, w.y - r.y) < RABBIT.fleeRange) {
          flee = Math.atan2(r.y - w.y, r.x - w.x);
          break;
        }
      }
    }
    if (flee) {
      r.angle = flee;
      const body = { x: r.x, y: r.y, radius: RABBIT.radius };
      moveWithCollision(state, body, Math.cos(flee) * RABBIT.speed * dt, Math.sin(flee) * RABBIT.speed * dt);
      r.x = body.x;
      r.y = body.y;
    } else if (r.wander <= 0) {
      r.wander = 2 + Math.random() * 3;
      r.angle = Math.random() * Math.PI * 2;
      const body = { x: r.x, y: r.y, radius: RABBIT.radius };
      moveWithCollision(state, body, Math.cos(r.angle) * 26 * dt, Math.sin(r.angle) * 26 * dt);
      r.x = body.x;
      r.y = body.y;
    }
  }
  state.rabbits = state.rabbits.filter((r) => r.hp > 0);

  // Deer: quicker and warier than rabbits, and worth two meat.
  for (const r of state.deer) {
    if (r.hp <= 0) {
      p.inv.meat = (p.inv.meat ?? 0) + DEER.meat;
      p.kills += 1;
      addFloat(state, r.x, r.y - 18, `+${DEER.meat} Meat`, '#ffb08a');
      pushLog(state, 'Deer down — +2 meat');
      if (audio) audio.pickup();
      continue;
    }
    r.wander -= dt;
    let flee = null;
    const dp = Math.hypot(p.x - r.x, p.y - r.y);
    if (dp < DEER.fleeRange) flee = Math.atan2(r.y - p.y, r.x - p.x);
    if (!flee) {
      for (const w of state.wolves) {
        if (Math.hypot(w.x - r.x, w.y - r.y) < DEER.fleeRange) {
          flee = Math.atan2(r.y - w.y, r.x - w.x);
          break;
        }
      }
    }
    if (flee) {
      r.angle = flee;
      const body = { x: r.x, y: r.y, radius: DEER.radius };
      moveWithCollision(state, body, Math.cos(flee) * DEER.speed * dt, Math.sin(flee) * DEER.speed * dt);
      r.x = body.x;
      r.y = body.y;
    } else if (r.wander <= 0) {
      r.wander = 2 + Math.random() * 3;
      r.angle = Math.random() * Math.PI * 2;
      const body = { x: r.x, y: r.y, radius: DEER.radius };
      moveWithCollision(state, body, Math.cos(r.angle) * 26 * dt, Math.sin(r.angle) * 26 * dt);
      r.x = body.x;
      r.y = body.y;
    }
  }
  state.deer = state.deer.filter((r) => r.hp > 0);

  // Kills happen here, so the HUD score ticks up on the same step.
  state.score = scoreOf(state);
}
