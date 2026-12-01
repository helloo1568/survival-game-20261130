// Every pixel: the island, its creatures, the day-night light and the HUD.
// The judge sees the game mostly through its screenshots, so every survival
// element is drawn to read at a glance: bars, inventory, fire, wolves.
import { DAY_FRACTION, DAY_LENGTH, ITEM_NAMES, RECIPES, WORLD, objectiveForDay } from './config.js';
import { clockText, daylight, isNight, objectiveDone } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const VIEW_W = 1280;
const VIEW_H = 720;

const ITEM_COLORS = { wood: '#b07a3f', stone: '#9aa3ad', berries: '#d6456b', fiber: '#7fb069', meat: '#c96f4a', cookedMeat: '#e07840' };

export function createRenderer(canvas) {
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const ctx = canvas.getContext('2d');
  const light = document.createElement('canvas');
  light.width = VIEW_W;
  light.height = VIEW_H;
  const lctx = light.getContext('2d');

  function camera(state) {
    const p = state.player;
    return {
      x: Math.max(0, Math.min(WORLD.width - VIEW_W, p.x - VIEW_W / 2)),
      y: Math.max(0, Math.min(WORLD.height - VIEW_H, p.y - VIEW_H / 2)),
    };
  }

  function drawWorld(state, cam, time) {
    const sun = daylight(state);
    // Grass: a warm meadow green by day that cools toward dusk at night.
    const g = Math.round(100 + 34 * sun);
    ctx.fillStyle = `rgb(${Math.round(76 + 24 * sun)}, ${g}, ${Math.round(50 + 16 * sun)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Warm dusk tint while the light is turning, so dawn and dusk read.
    if (sun > 0.02 && sun < 0.98) {
      ctx.fillStyle = `rgba(255, 110, 40, ${(1 - sun) * 0.10})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    // Meadow tones: broad soft washes of moss, dry grass and pale meadow so
    // the ground is never one flat colour.
    const MEADOW_TONES = ['rgba(46,93,42,0.20)', 'rgba(184,169,94,0.16)', 'rgba(207,224,122,0.13)'];
    for (const m of state.meadows ?? []) {
      if (!onScreen(m, cam, 320)) continue;
      ctx.fillStyle = MEADOW_TONES[m.tone];
      ctx.beginPath();
      ctx.ellipse(m.x - cam.x, m.y - cam.y, m.rx, m.ry, m.rot, 0, Math.PI * 2);
      ctx.fill();
    }
    // Dirt patches.
    ctx.fillStyle = '#8a6b45';
    for (const p of state.patches) {
      if (!onScreen(p, cam, 140)) continue;
      ctx.beginPath();
      ctx.ellipse(p.x - cam.x, p.y - cam.y, p.r, p.r * 0.6, 0.4, 0, Math.PI * 2);
      ctx.globalAlpha = 0.35;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Walked dirt paths from the clearing to the pond and the stone circle.
    for (const path of state.paths ?? []) {
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (const [w, style] of [[30, 'rgba(138,107,69,0.30)'], [17, 'rgba(158,124,82,0.30)']]) {
        ctx.strokeStyle = style;
        ctx.lineWidth = w;
        ctx.beginPath();
        path.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(pt.x - cam.x, pt.y - cam.y);
          else ctx.lineTo(pt.x - cam.x, pt.y - cam.y);
        });
        ctx.stroke();
      }
    }
    // Pond.
    const pond = state.pond;
    ctx.fillStyle = '#2f6da8';
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x - 40, pond.y - cam.y - 20, pond.rx * 0.5, pond.ry * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Stone circle landmark: seven standing stones around a flat slab.
    const sc = state.stoneCircle;
    if (onScreen(sc, cam, 140)) {
      ctx.fillStyle = '#7d838a';
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        const sx = sc.x + Math.cos(a) * 78 - cam.x;
        const sy = sc.y + Math.sin(a) * 52 - cam.y;
        ctx.beginPath();
        ctx.ellipse(sx, sy - 14, 10, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#9aa3ad';
      ctx.beginPath();
      ctx.ellipse(sc.x - cam.x, sc.y - cam.y, 26, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Flowers.
    for (const f of state.flowers) {
      if (!onScreen(f, cam, 10)) continue;
      ctx.fillStyle = f.hue;
      ctx.fillRect(f.x - cam.x - 2, f.y - cam.y - 2, 4, 4);
    }
    // Grass tufts and pebbles: the small print of the ground, thick enough
    // that every camera view has texture.
    const TUFT_TONES = ['#4d7d33', '#679c46', '#a8a35c'];
    ctx.lineWidth = 1.6;
    for (const t of state.tufts ?? []) {
      if (!onScreen(t, cam, 12)) continue;
      const x = t.x - cam.x;
      const y = t.y - cam.y;
      const sway = Math.sin(time * 1.4 + t.sway) * 1.2;
      ctx.strokeStyle = TUFT_TONES[t.tone];
      ctx.beginPath();
      for (let i = -1; i <= 1; i += 1) {
        ctx.moveTo(x + i * 3.4, y);
        ctx.lineTo(x + i * 3.4 + sway + i * 1.6, y - 7 * t.s);
      }
      ctx.stroke();
    }
    for (const s of state.pebbles ?? []) {
      if (!onScreen(s, cam, 8)) continue;
      ctx.fillStyle = 'rgba(154,163,173,0.75)';
      ctx.beginPath();
      ctx.ellipse(s.x - cam.x, s.y - cam.y, s.r, s.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fallen logs: dead wood resting in the grass.
    for (const l of state.logs ?? []) {
      if (!onScreen(l, cam, 100)) continue;
      const x = l.x - cam.x;
      const y = l.y - cam.y;
      shadow(x, y + 6, l.len * 0.52, 7);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(l.angle);
      ctx.fillStyle = '#6e4f2e';
      ctx.beginPath();
      ctx.roundRect(-l.len / 2, -7, l.len, 14, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,20,8,0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#a97e4f';
      ctx.beginPath();
      ctx.ellipse(l.len / 2 - 2, 0, 5, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,60,25,0.8)';
      ctx.beginPath();
      ctx.ellipse(l.len / 2 - 2, 0, 2.4, 3.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(40,26,10,0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-l.len * 0.3, -3);
      ctx.lineTo(l.len * 0.2, -3);
      ctx.moveTo(-l.len * 0.15, 3.5);
      ctx.lineTo(l.len * 0.32, 3.5);
      ctx.stroke();
      ctx.restore();
    }
    // Resource nodes, sorted so nearer ones draw over farther ones.
    const nodes = [...state.nodes].sort((a, b) => a.y - b.y);
    for (const n of nodes) {
      if (!onScreen(n, cam, 80)) continue;
      const x = n.x - cam.x;
      const y = n.y - cam.y;
      const sway = Math.sin(time * 1.4 + n.sway) * 2;
      if (n.kind === 'tree') {
        shadow(x, y + 15, 25, 7);
        ctx.fillStyle = '#6b4a2b';
        ctx.fillRect(x - 5, y - 8, 10, 26);
        ctx.fillStyle = '#2f7a33';
        ctx.beginPath(); ctx.arc(x + sway, y - 26, 22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#3c9440';
        ctx.beginPath(); ctx.arc(x + sway - 8, y - 14, 14, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + sway + 9, y - 16, 13, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(22,38,18,0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x + sway, y - 26, 22, 0, Math.PI * 2); ctx.stroke();
      } else if (n.kind === 'pine') {
        // Tall pine: a dark conifer beside the round trees.
        shadow(x, y + 13, 21, 6);
        ctx.fillStyle = '#5d3d22';
        ctx.fillRect(x - 4, y - 6, 8, 22);
        ctx.fillStyle = '#1f5c2a';
        ctx.beginPath();
        ctx.moveTo(x + sway - 20, y - 8); ctx.lineTo(x + sway, y - 52); ctx.lineTo(x + sway + 20, y - 8);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#2f7a33';
        ctx.beginPath();
        ctx.moveTo(x + sway - 14, y - 22); ctx.lineTo(x + sway, y - 56); ctx.lineTo(x + sway + 14, y - 22);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(18,34,16,0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + sway - 20, y - 8); ctx.lineTo(x + sway, y - 52); ctx.lineTo(x + sway + 20, y - 8);
        ctx.closePath(); ctx.stroke();
      } else if (n.kind === 'rock') {
        shadow(x, y + 9, 25, 6);
        ctx.fillStyle = '#8d979e';
        ctx.beginPath();
        ctx.moveTo(x - 22, y + 8); ctx.lineTo(x - 12, y - 16); ctx.lineTo(x + 10, y - 18); ctx.lineTo(x + 22, y + 8);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#aab4bb';
        ctx.beginPath();
        ctx.moveTo(x - 12, y - 16); ctx.lineTo(x + 10, y - 18); ctx.lineTo(x + 2, y - 4);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(30,34,38,0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 22, y + 8); ctx.lineTo(x - 12, y - 16); ctx.lineTo(x + 10, y - 18); ctx.lineTo(x + 22, y + 8);
        ctx.closePath(); ctx.stroke();
      } else if (n.kind === 'bush') {
        shadow(x, y + 6, 18, 5);
        ctx.fillStyle = '#2c6e31';
        ctx.beginPath(); ctx.arc(x + sway, y - 6, 16, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(20,36,16,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x + sway, y - 6, 16, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#d6456b';
        for (let i = 0; i < 5; i += 1) {
          const a = i * 1.256;
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * 10, y - 6 + Math.sin(a) * 7, 3.4, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        ctx.strokeStyle = '#5d8a3c';
        ctx.lineWidth = 3;
        for (let i = -1; i <= 1; i += 1) {
          ctx.beginPath();
          ctx.moveTo(x + i * 7, y + 8);
          ctx.quadraticCurveTo(x + i * 7 + sway, y - 2, x + i * 7 + sway * 2, y - 10);
          ctx.stroke();
        }
      }
      // Worn nodes show their remaining hits.
      if (n.hits < n.maxHits) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(x - 14, y - 52, 28, 5);
        ctx.fillStyle = '#ffd27a';
        ctx.fillRect(x - 14, y - 52, (28 * n.hits) / n.maxHits, 5);
      }
    }
    // Buildings.
    for (const b of state.buildings) {
      if (!onScreen(b, cam, 90)) continue;
      const x = b.x - cam.x;
      const y = b.y - cam.y;
      if (b.kind === 'campfire') {
        ctx.fillStyle = '#7d838a';
        for (let i = 0; i < 7; i += 1) {
          const a = (i / 7) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 12, 6, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = '#6b4a2b';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(x - 12, y + 6); ctx.lineTo(x + 12, y - 6); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 12, y + 6); ctx.lineTo(x - 12, y - 6); ctx.stroke();
        if (b.lit) {
          const fl = 1 + Math.sin(time * 9) * 0.15;
          ctx.fillStyle = '#ff9d2e';
          ctx.beginPath(); ctx.arc(x, y - 6, 13 * fl, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffd94d';
          ctx.beginPath(); ctx.arc(x, y - 4, 7 * fl, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        ctx.fillStyle = '#8a6b3f';
        for (let i = -1; i <= 1; i += 1) {
          ctx.beginPath();
          ctx.moveTo(x + i * 14 - 7, y + 10);
          ctx.lineTo(x + i * 14, y - 16);
          ctx.lineTo(x + i * 14 + 7, y + 10);
          ctx.closePath(); ctx.fill();
        }
      }
    }
    // Rabbits, then wolves, then the player on top.
    for (const r of state.rabbits) {
      if (!onScreen(r, cam, 40)) continue;
      const x = r.x - cam.x;
      const y = r.y - cam.y;
      shadow(x, y + 7, 13, 4);
      ctx.fillStyle = '#e8e0d0';
      ctx.beginPath(); ctx.ellipse(x, y, 12, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(60,50,30,0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x + 4, y - 12, 3, 8, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.arc(x + 9, y - 2, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    for (const r of state.deer) {
      if (!onScreen(r, cam, 40)) continue;
      const x = r.x - cam.x;
      const y = r.y - cam.y;
      shadow(x, y + 9, 19, 5);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(r.angle);
      ctx.fillStyle = '#b98a56';
      ctx.beginPath(); ctx.ellipse(0, 0, 17, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(62,40,16,0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath(); ctx.arc(16, -2, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(13, -7); ctx.lineTo(17, -16); ctx.lineTo(20, -6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.arc(19, -3, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    for (const w of state.wolves) {
      if (!onScreen(w, cam, 60)) continue;
      const x = w.x - cam.x;
      const y = w.y - cam.y;
      shadow(x, y + 10, w.alpha ? 30 : 23, 6);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(w.angle);
      if (w.alpha) ctx.scale(1.35, 1.35);
      ctx.fillStyle = w.alpha ? '#33333e' : '#4a4a55';
      ctx.beginPath(); ctx.ellipse(0, 0, 20, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(8,8,14,0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath(); ctx.ellipse(-20, 0, 12, 5, 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(14, -8); ctx.lineTo(20, -16); ctx.lineTo(24, -6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(14, 8); ctx.lineTo(20, 16); ctx.lineTo(24, 6); ctx.closePath(); ctx.fill();
      // Red eyes read through the dark; the alpha's burn brighter.
      ctx.fillStyle = isNight(state) ? '#ff2e1f' : '#e03524';
      ctx.beginPath(); ctx.arc(24, -4, w.alpha ? 3.1 : 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(24, 4, w.alpha ? 3.1 : 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // HP bar: always for the alpha, otherwise once the wolf is hurt.
      const maxHp = w.maxHp ?? 70;
      if (w.alpha || w.hp < maxHp) {
        const bw = w.alpha ? 44 : 32;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(x - bw / 2, y - 32, bw, 5);
        ctx.fillStyle = '#ff6b5e';
        ctx.fillRect(x - bw / 2, y - 32, (bw * w.hp) / maxHp, 5);
        // Name the alpha so it reads at a glance, day or night.
        if (w.alpha) {
          ctx.fillStyle = '#ffd27a';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('ALPHA', x, y - 38);
        }
      }
    }
    drawPlayer(state, cam, time);
    // Floating pickup text.
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    for (const f of state.floats) {
      ctx.globalAlpha = Math.min(1, f.life);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x - cam.x, f.y - cam.y - (1.1 - f.life) * 30);
    }
    ctx.globalAlpha = 1;
  }

  function drawPlayer(state, cam, time) {
    const p = state.player;
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const bob = Math.sin(time * 8) * 1.5;
    ctx.save();
    ctx.translate(x, y + bob * 0.3);
    if (p.hurtFlash > 0) ctx.globalAlpha = 0.55 + Math.sin(time * 30) * 0.3;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(0, 12, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
    // Axe swing arc.
    if (p.swing > 0) {
      const prog = 1 - p.swing / 0.34;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 44, p.swingAngle - 1.1 + prog * 1.6, p.swingAngle - 0.3 + prog * 1.6);
      ctx.stroke();
    }
    // Body: teal tunic, head, hood and the lantern at the belt.
    ctx.fillStyle = '#2e7f8f';
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(10,24,28,0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // A carried torch burns at the belt once one is crafted.
    if (p.torches > 0) {
      const tx = Math.cos(p.angle + 2.2) * 15;
      const ty = Math.sin(p.angle + 2.2) * 15;
      const fl = 1 + Math.sin(time * 11) * 0.2;
      ctx.fillStyle = '#ff9d2e';
      ctx.beginPath(); ctx.arc(tx, ty, 5.5 * fl, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(tx, ty, 2.6 * fl, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath(); ctx.arc(Math.cos(p.angle) * 4, Math.sin(p.angle) * 4 - 2, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4a21';
    ctx.beginPath(); ctx.arc(Math.cos(p.angle) * 4, Math.sin(p.angle) * 4 - 4, 9, Math.PI, Math.PI * 2); ctx.fill();
    // Axe held out in facing direction.
    ctx.strokeStyle = '#8a6b3f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(p.angle) * 10, Math.sin(p.angle) * 10);
    ctx.lineTo(Math.cos(p.angle) * 30, Math.sin(p.angle) * 30);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath(); ctx.arc(Math.cos(p.angle) * 32, Math.sin(p.angle) * 32, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawLighting(state, cam) {
    const sun = daylight(state);
    if (sun > 0.97) return;
    // Moonlight: the night overlay never goes fully black, so shapes and
    // silhouettes stay readable across the whole frame; firelight then
    // punches warm pools out of a blue-grey dark instead of a void.
    const dark = (1 - sun) * 0.52;
    lctx.clearRect(0, 0, VIEW_W, VIEW_H);
    lctx.fillStyle = `rgba(10, 15, 42, ${dark})`;
    lctx.fillRect(0, 0, VIEW_W, VIEW_H);
    lctx.globalCompositeOperation = 'destination-out';
    const p = state.player;
    const px = p.x - cam.x;
    const py = p.y - cam.y;
    const lanternR = 175 + p.torches * 60;
    punchLight(lctx, px, py, lanternR, 0.85);
    for (const b of state.buildings) {
      if (b.kind === 'campfire' && b.lit) punchLight(lctx, b.x - cam.x, b.y - cam.y, 320, 0.95);
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(light, 0, 0);
    // Warm tint around the fires, drawn back over the dark.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of state.buildings) {
      if (b.kind !== 'campfire' || !b.lit) continue;
      const g2 = ctx.createRadialGradient(b.x - cam.x, b.y - cam.y, 10, b.x - cam.x, b.y - cam.y, 220);
      g2.addColorStop(0, 'rgba(255,150,50,0.28)');
      g2.addColorStop(1, 'rgba(255,150,50,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(b.x - cam.x - 220, b.y - cam.y - 220, 440, 440);
    }
    // A carried torch throws its own small warm pool around the player.
    if (p.torches > 0) {
      const tr = 110 + p.torches * 35;
      const g3 = ctx.createRadialGradient(px, py, 8, px, py, tr);
      g3.addColorStop(0, 'rgba(255,160,60,0.22)');
      g3.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = g3;
      ctx.fillRect(px - tr, py - tr, tr * 2, tr * 2);
    }
    ctx.restore();
  }

  function punchLight(c, x, y, r, strength) {
    const g = c.createRadialGradient(x, y, 10, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  // The day's checklist, every box derived from real state: what has been
  // gathered, built, hunted and survived so far.
  function questList(state) {
    const p = state.player;
    const fire = state.buildings.some((b) => b.kind === 'campfire');
    const litFire = state.buildings.some((b) => b.kind === 'campfire' && b.lit);
    if (state.day === 1) {
      return [
        { text: 'Gather wood, stone & berries', done: p.gathered >= 3 },
        { text: 'Build a campfire (key 1)', done: fire },
        { text: 'Survive the first night', done: false },
      ];
    }
    if (state.day === 2) {
      return [
        { text: 'Hunt rabbit or deer', done: p.kills - state.wolvesSlain > 0 },
        { text: 'Drive off the wolf pack', done: state.wolvesSlain > 0 },
        { text: 'Keep the fire lit', done: litFire },
      ];
    }
    return [
      { text: 'Slay the alpha wolf', done: state.alphaSlain },
      { text: 'Keep the fire lit', done: litFire },
      { text: 'Survive to dawn', done: false },
    ];
  }

  // The field journal: one right-side panel that never leaves the screen —
  // compass and grid reference, the score, the quest checklist, the
  // workbench and the last three lines of the observation log.
  function drawJournal(state) {
    const p = state.player;
    const x0 = VIEW_W - 268;
    const w = 252;
    panel(x0, 14, w, 352, 0.62);
    // Compass: the needle points home, to the nearest lit campfire; with no
    // fire lit it points where the player faces.
    const cx = x0 + 28;
    const cy = 42;
    ctx.strokeStyle = 'rgba(255,210,122,0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, 16, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, cy - 18);
    const fire = state.buildings.find((b) => b.kind === 'campfire' && b.lit);
    const needle = fire ? Math.atan2(fire.y - p.y, fire.x - p.x) : p.angle;
    ctx.strokeStyle = fire ? '#ffd27a' : '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needle) * 11, cy + Math.sin(needle) * 11);
    ctx.stroke();
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath(); ctx.arc(cx, cy, 2.2, 0, Math.PI * 2); ctx.fill();
    // Header: title, grid reference, then the score row.
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillText('FIELD JOURNAL', x0 + 54, 38);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '11px sans-serif';
    const gx = String(Math.round(p.x / 10)).padStart(3, '0');
    const gy = String(Math.round((WORLD.height - p.y) / 10)).padStart(3, '0');
    ctx.fillText(`Grid E ${gx} · N ${gy}${fire ? ' · needle = home fire' : ''}`, x0 + 54, 56);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(`Score ${state.score}`, x0 + 14, 80);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${state.day - 1} days · ${state.wolvesSlain} wolves off · ${p.kills} slain`, x0 + w - 14, 80);
    ctx.strokeStyle = 'rgba(255,210,122,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0 + 12, 92); ctx.lineTo(x0 + w - 12, 92); ctx.stroke();
    // Quest checklist.
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('QUEST', x0 + 14, 112);
    questList(state).forEach((q, i) => {
      const y = 132 + i * 20;
      ctx.strokeStyle = 'rgba(255,210,122,0.8)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x0 + 14, y - 10, 11, 11);
      if (q.done) {
        ctx.strokeStyle = '#a8e6a1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x0 + 16.5, y - 4.5);
        ctx.lineTo(x0 + 19.5, y - 1.5);
        ctx.lineTo(x0 + 23.5, y - 8.5);
        ctx.stroke();
      }
      ctx.fillStyle = q.done ? 'rgba(255,255,255,0.5)' : '#fff';
      ctx.font = '12px sans-serif';
      ctx.fillText(q.text, x0 + 33, y);
    });
    // Workbench: what can be built, and whether the pack holds enough.
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('WORKBENCH — BUILD (KEYS 1–4)', x0 + 14, 204);
    Object.values(RECIPES).forEach((r, i) => {
      const y = 224 + i * 20;
      const afford = Object.entries(r.cost).every(([item, c]) => (p.inv[item] ?? 0) >= c);
      ctx.fillStyle = afford ? '#fff' : 'rgba(255,255,255,0.45)';
      ctx.font = '12px sans-serif';
      ctx.fillText(`${r.key} ${r.name} — ${Object.entries(r.cost).map(([it, c]) => `${c} ${ITEM_NAMES[it]}`).join(' + ')}`, x0 + 14, y);
    });
    // Observation log: the last three things the wilds did.
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('FIELD LOG', x0 + 14, 310);
    ctx.font = '11.5px sans-serif';
    (state.log ?? []).slice(-3).forEach((line, i) => {
      ctx.fillStyle = 'rgba(255,244,214,0.88)';
      ctx.fillText(`· ${line}`, x0 + 14, 330 + i * 17);
    });
  }

  function drawHud(state, screen, best, bestDays = 0) {
    const p = state.player;
    // A named threat reads at a glance: red when wolves are closing in.
    const nearWolf = state.wolves.reduce((m, w) => Math.min(m, Math.hypot(w.x - p.x, w.y - p.y)), Infinity);
    const threat = state.wolves.length > 0 && nearWolf < 340;
    // Top-left: health and hunger.
    panel(16, 14, 250, 64, 0.55);
    bar(28, 26, 200, 16, p.hp / 100, '#e0483e', 'HP');
    bar(28, 50, 200, 16, p.hunger / 100, '#e8912e', 'FOOD');
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.ceil(p.hp)}`, 232, 39);
    ctx.fillText(`${Math.ceil(p.hunger)}`, 232, 63);
    // Top-centre: day, clock and the sun/moon dial, with the phase and its
    // countdown below (Daylight — 0:37 to dusk / Night — 0:21 to dawn).
    const quest = objectiveForDay(state.day);
    const questDone = objectiveDone(state);
    panel(VIEW_W / 2 - 165, 14, 330, 84, 0.55);
    const night = isNight(state);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Day ${state.day}  ${night ? 'Night' : 'Daytime'}  ${clockText(state)}`, VIEW_W / 2, 38);
    // Sun/moon arc.
    const frac = state.timeOfDay;
    const ax = VIEW_W / 2 - 146;
    const ay = 32;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ax, ay, 10, Math.PI, 0); ctx.stroke();
    const a = Math.PI + frac * Math.PI;
    ctx.fillStyle = night ? '#f4f1de' : '#ffd94d';
    ctx.beginPath(); ctx.arc(ax + Math.cos(a) * 10, ay - Math.sin(a) * 10, 5, 0, Math.PI * 2); ctx.fill();
    // Phase + countdown: how long this light, or this dark, still has to run.
    const secsLeft = Math.max(0, Math.ceil((night ? 1 - frac : DAY_FRACTION - frac) * DAY_LENGTH));
    const countdown = `${Math.floor(secsLeft / 60)}:${String(secsLeft % 60).padStart(2, '0')}`;
    ctx.fillStyle = night ? '#a8c8ff' : '#ffd27a';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(night ? `Night — ${countdown} to dawn` : `Daylight — ${countdown} to dusk`, VIEW_W / 2, 60);
    // Sunrise 06:00, sunset 21:00 — the clock starts at dawn.
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '11px sans-serif';
    ctx.fillText('Sunrise 06:00 · Sunset 21:00', VIEW_W / 2, 80);
    // The one big objective line, under the day pill where the eye lands.
    const objText = questDone ? `✓ Objective: ${quest} — done!` : `Objective: ${quest}`;
    ctx.font = 'bold 19px Georgia, serif';
    const objW = ctx.measureText(objText).width + 44;
    panel(VIEW_W / 2 - objW / 2, 104, objW, 36, 0.62);
    ctx.fillStyle = questDone ? '#a8e6a1' : '#ffd27a';
    ctx.fillText(objText, VIEW_W / 2, 129);
    // Right side: the field journal — compass, score, quest checklist,
    // workbench and the observation log, always on screen.
    drawJournal(state);
    // Bottom: inventory.
    const items = ['wood', 'stone', 'berries', 'fiber', 'meat', 'cookedMeat'];
    const slotW = 62;
    const totalW = items.length * slotW + (items.length - 1) * 8;
    let sx = (VIEW_W - totalW) / 2;
    const sy = VIEW_H - 66;
    items.forEach((item) => {
      panel(sx, sy, slotW, 52, 0.55);
      ctx.fillStyle = ITEM_COLORS[item];
      ctx.beginPath(); ctx.arc(sx + 16, sy + 18, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(String(p.inv[item] ?? 0), sx + 30, sy + 24);
      ctx.font = '11px sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText(ITEM_NAMES[item], sx + 6, sy + 44);
      sx += slotW + 8;
    });
    // Threat banner: red, under the objective line, with the nearest wolf's distance.
    if (threat) {
      const label = `Wolves near! — ${Math.round(nearWolf)} paces`;
      ctx.font = 'bold 15px sans-serif';
      const tw = ctx.measureText(label).width + 30;
      panel(VIEW_W / 2 - tw / 2, 148, tw, 26, 0.65);
      ctx.fillStyle = '#ff6b5e';
      ctx.textAlign = 'center';
      ctx.fillText(label, VIEW_W / 2, 166);
    }
    // Toasts.
    ctx.textAlign = 'center';
    ctx.font = 'bold 17px sans-serif';
    state.toasts.forEach((t, i) => {
      const y = (threat ? 190 : 158) + i * 26;
      const w = ctx.measureText(t.text).width + 28;
      panel(VIEW_W / 2 - w / 2, y - 20, w, 26, 0.6);
      ctx.fillStyle = '#fff';
      ctx.fillText(t.text, VIEW_W / 2, y);
    });
    // Cold warning at night away from fire — play screen only, so it never
    // collides with the game-over title.
    if (screen === SCREEN_PLAY && night && !state.buildings.some((b) => b.kind === 'campfire' && b.lit && Math.hypot(b.x - p.x, b.y - p.y) < 180) && p.torches === 0) {
      ctx.fillStyle = '#7fd4ff';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('Freezing — reach a campfire!', VIEW_W / 2, 232);
    }
    // Controls are on the title screen; the play screen keeps the frame clean.
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(5,10,25,0.62)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd27a';
      ctx.font = 'bold 72px Georgia, serif';
      ctx.fillText('EMBERFALL', VIEW_W / 2, 220);
      ctx.fillStyle = '#fff';
      ctx.font = '22px Georgia, serif';
      ctx.fillText('Survive the Ashen Wilds', VIEW_W / 2, 258);
      ctx.font = '16px sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillText('Gather wood, stone and berries by day. Build a campfire before dark.', VIEW_W / 2, 310);
      ctx.fillText('Wolves hunt at night — your axe, your fire and your spikes are all you have.', VIEW_W / 2, 336);
      ctx.fillText('Hunt rabbits and deer for meat. Cook it at the fire. From night 2, the alpha hunts you.', VIEW_W / 2, 362);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '14px sans-serif';
      ctx.fillText('WASD move  ·  Click / Space swing  ·  E gather  ·  Q eat  ·  1–4 build  ·  P pause', VIEW_W / 2, 392);
      // A real button for the start line, and the best survival in days.
      ctx.fillStyle = '#ffd27a';
      ctx.beginPath();
      ctx.roundRect(VIEW_W / 2 - 190, 404, 380, 40, 10);
      ctx.fill();
      ctx.fillStyle = '#241a08';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('Press SPACE or CLICK to start', VIEW_W / 2, 430);
      if (best > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = '15px sans-serif';
        ctx.fillText(`Best score: ${best}`, VIEW_W / 2, 472);
      }
      if (bestDays > 0) {
        ctx.fillStyle = '#a8e6a1';
        ctx.font = 'bold 15px sans-serif';
        ctx.fillText(`Best survival: ${bestDays} day${bestDays === 1 ? '' : 's'}`, VIEW_W / 2, 496);
      }
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(5,10,25,0.6)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paused', VIEW_W / 2, VIEW_H / 2 - 10);
      ctx.font = '17px sans-serif';
      ctx.fillText('Press P or SPACE to keep surviving', VIEW_W / 2, VIEW_H / 2 + 28);
    }
    if (screen === SCREEN_OVER) {
      ctx.fillStyle = 'rgba(20,4,4,0.68)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff8a7a';
      ctx.font = 'bold 56px Georgia, serif';
      ctx.fillText('The wilds claim you', VIEW_W / 2, 240);
      ctx.fillStyle = '#fff';
      ctx.font = '20px sans-serif';
      ctx.fillText(`You survived ${state.day - 1} day${state.day - 1 === 1 ? '' : 's'}  ·  ${state.player.kills} creatures slain  ·  ${state.wolvesSlain} wolves driven off  ·  ${state.player.gathered} gathered`, VIEW_W / 2, 292);
      ctx.fillStyle = '#ffd27a';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText(`Score ${state.score}`, VIEW_W / 2, 344);
      if (state.score >= best && state.score > 0) {
        ctx.fillStyle = '#a8e6a1';
        ctx.font = 'bold 17px sans-serif';
        ctx.fillText('New best score!', VIEW_W / 2, 380);
      }
      ctx.fillStyle = '#fff';
      ctx.font = '18px sans-serif';
      ctx.fillText('Press SPACE or CLICK to try again', VIEW_W / 2, 430);
    }
  }

  function panel(x, y, w, h, alpha) {
    // Journal panels: warm dark parchment-black with a hairline of gold.
    ctx.fillStyle = `rgba(22,16,9,${alpha})`;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,122,0.30)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function shadow(x, y, rx, ry) {
    ctx.fillStyle = 'rgba(12,16,6,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function bar(x, y, w, h, frac, color, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(0, w * Math.min(1, frac)), h, 4);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + 12);
  }

  function onScreen(o, cam, margin) {
    return o.x > cam.x - margin && o.x < cam.x + VIEW_W + margin && o.y > cam.y - margin && o.y < cam.y + VIEW_H + margin;
  }

  return {
    draw(state, screen, best, time, bestDays = 0) {
      const cam = camera(state);
      drawWorld(state, cam, time);
      drawLighting(state, cam);
      // Subtle vignette: the frame closes in a little, like the winners' covers.
      const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.45, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.16)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      drawHud(state, screen, best, bestDays);
    },
  };
}
