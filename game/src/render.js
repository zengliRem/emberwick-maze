// All drawing: lantern-lit stone corridors on the left, and on the right the
// map that fills as you explore, the clock, the step counter and the keys.
import { VIEW_W, VIEW_H, PLAY_W, TILE, DEPTHS } from './config.js';
import { tileHash, clamp, dist } from './random.js';
import { cellCentre, formatTime, SCREEN_TITLE, SCREEN_PAUSE, SCREEN_WIN } from './world.js';

const INK = '#e8f3e9';
const DIM = '#9db8a8';
const AMBER = '#ffb84d';
const GOLD = '#ffd98a';

export function cameraFor(world) {
  // The lantern-bearer stays centred; the dark beyond the maze edge is fine.
  return { x: world.player.x - PLAY_W / 2, y: world.player.y - VIEW_H / 2 };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawMaze(ctx, world, cam, now) {
  ctx.fillStyle = '#0a1714';
  ctx.fillRect(0, 0, PLAY_W, VIEW_H);
  const x0 = Math.max(0, Math.floor(cam.x / TILE)), x1 = Math.min(world.tileW - 1, Math.ceil((cam.x + PLAY_W) / TILE));
  const y0 = Math.max(0, Math.floor(cam.y / TILE)), y1 = Math.min(world.tileH - 1, Math.ceil((cam.y + VIEW_H) / TILE));
  const p = world.player;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const sx = tx * TILE - cam.x, sy = ty * TILE - cam.y;
      const cellX = clamp(Math.floor((tx - 1) / 2), 0, world.spec.cols - 1);
      const cellY = clamp(Math.floor((ty - 1) / 2), 0, world.spec.rows - 1);
      const explored = world.explored[cellY * world.spec.cols + cellX] === 1;
      const near = dist(p.x, p.y, (tx + 0.5) * TILE, (ty + 0.5) * TILE);
      const light = clamp(1.15 - near / (world.lanternRadius() * 1.7), 0, 1);
      const shade = explored ? 0.52 + light * 0.48 : 0.24 + light * 0.34;
      const h = tileHash(tx, ty, world.depthIndex + 1);
      if (world.isWallTile(tx, ty)) {
        // Raised stone block: dark body, lit cap, moss creeping from one corner.
        const base = [16 + h * 10, 46 + h * 16, 50 + h * 14];
        ctx.fillStyle = `rgb(${base.map((v) => Math.round(v * shade + 4)).join(',')})`;
        ctx.fillRect(sx, sy, TILE, TILE);
        ctx.fillStyle = `rgba(190,230,205,${0.16 * shade + light * 0.14})`;
        ctx.fillRect(sx + 2, sy + 2, TILE - 4, 5);
        ctx.fillStyle = `rgba(0,0,0,${0.35 * shade})`;
        ctx.fillRect(sx, sy + TILE - 5, TILE, 5);
        if (h > 0.72) {
          ctx.fillStyle = `rgba(96,168,110,${0.5 * shade})`;
          ctx.beginPath(); ctx.arc(sx + 6 + h * 20, sy + TILE - 7, 5 + h * 4, 0, 7); ctx.fill();
        }
        if (h > 0.965) { // a carved rune, faintly amber
          ctx.strokeStyle = `rgba(255,184,77,${0.35 * shade})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx + 12, sy + 9); ctx.lineTo(sx + 22, sy + 17); ctx.lineTo(sx + 12, sy + 25);
          ctx.stroke();
        }
      } else {
        const warm = 0.5 + h * 0.5;
        ctx.fillStyle = `rgb(${Math.round((58 + warm * 40) * shade + 3)},${Math.round((46 + warm * 26) * shade + 3)},${Math.round(30 * shade + 3)})`;
        ctx.fillRect(sx, sy, TILE, TILE);
        ctx.strokeStyle = `rgba(0,0,0,${0.28 * shade})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
        if (h > 0.86) {
          ctx.fillStyle = `rgba(140,200,150,${0.4 * shade})`;
          ctx.beginPath(); ctx.arc(sx + 8 + h * 16, sy + 10 + h * 12, 3.5, 0, 7); ctx.fill();
        }
      }
    }
  }
  // Chalk marks the player left at junctions.
  ctx.strokeStyle = 'rgba(240,248,255,0.9)';
  ctx.lineWidth = 2.4;
  for (const key of world.chalk) {
    const [cx, cy] = key.split(',').map(Number);
    const c = cellCentre({ x: cx, y: cy });
    const sx = c.x - cam.x, sy = c.y - cam.y;
    ctx.beginPath();
    ctx.moveTo(sx - 7, sy - 7); ctx.lineTo(sx + 7, sy + 7);
    ctx.moveTo(sx + 7, sy - 7); ctx.lineTo(sx - 7, sy + 7);
    ctx.stroke();
  }
  drawGate(ctx, world, cam, now);
  for (const b of world.braziers) drawBrazier(ctx, b, cam, now);
  for (const f of world.flasks) if (!f.taken) drawFlask(ctx, f, cam, now);
  for (const k of world.keys) if (!k.taken) drawKey(ctx, k, cam, now);
  for (const s of world.shades) drawShade(ctx, s, cam, now);
  drawPlayer(ctx, world, cam, now);
  for (const pt of world.particles) {
    ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
    ctx.fillStyle = pt.colour;
    ctx.beginPath(); ctx.arc(pt.x - cam.x, pt.y - cam.y, pt.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Lantern falloff: the world dims away from the flame.
  const px = p.x - cam.x, py = p.y - cam.y;
  const grad = ctx.createRadialGradient(px, py, world.lanternRadius() * 0.35, px, py, world.lanternRadius() * 1.85);
  grad.addColorStop(0, 'rgba(255,190,90,0.10)');
  grad.addColorStop(0.55, 'rgba(2,10,8,0.10)');
  grad.addColorStop(1, 'rgba(1,6,5,0.52)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, PLAY_W, VIEW_H);
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(120,200,255,${world.flash * 0.32})`;
    ctx.fillRect(0, 0, PLAY_W, VIEW_H);
  }
  drawGateBeacon(ctx, world, cam, now);
}

function glow(ctx, x, y, r, colour) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, colour);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
}

function drawGate(ctx, world, cam, now) {
  const c = cellCentre(world.gateCell);
  const x = c.x - cam.x, y = c.y - cam.y;
  if (x < -80 || y < -80 || x > PLAY_W + 80 || y > VIEW_H + 80) return;
  const open = world.gateOpen;
  glow(ctx, x, y, 74, open ? 'rgba(255,217,138,0.55)' : 'rgba(255,150,60,0.30)');
  ctx.fillStyle = '#24382f';
  ctx.fillRect(x - 24, y - 30, 10, 58);
  ctx.fillRect(x + 14, y - 30, 10, 58);
  ctx.beginPath(); ctx.arc(x, y - 28, 24, Math.PI, 0); ctx.lineWidth = 10;
  ctx.strokeStyle = '#2e4a3a'; ctx.stroke();
  const door = ctx.createLinearGradient(x, y - 34, x, y + 28);
  door.addColorStop(0, open ? '#ffe9b0' : '#5a3a1e');
  door.addColorStop(1, open ? '#ffb84d' : '#33200f');
  ctx.fillStyle = door;
  ctx.beginPath();
  ctx.moveTo(x - 15, y + 28); ctx.lineTo(x - 15, y - 16);
  ctx.arc(x, y - 16, 15, Math.PI, 0);
  ctx.lineTo(x + 15, y + 28); ctx.closePath(); ctx.fill();
  if (!open) {
    ctx.strokeStyle = 'rgba(20,12,4,0.85)'; ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(x + i * 9, y - 26); ctx.lineTo(x + i * 9, y + 28); ctx.stroke();
    }
  }
  // One lock pip per key still missing, so the way out reads at a glance.
  for (let i = 0; i < world.spec.keys; i++) {
    const lx = x + (i - (world.spec.keys - 1) / 2) * 16;
    ctx.beginPath(); ctx.arc(lx, y - 44, 6, 0, 7);
    ctx.fillStyle = i < world.keysHeld ? AMBER : '#16241e';
    ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 13px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(open ? 'DAWN GATE — OPEN' : 'DAWN GATE', x, y + 46);
}

function drawGateBeacon(ctx, world, cam, now) {
  // An edge arrow toward the gate once every key is held: the run home.
  if (!world.gateOpen || world.screen === SCREEN_WIN) return;
  const c = cellCentre(world.gateCell);
  const gx = c.x - cam.x, gy = c.y - cam.y;
  if (gx > 30 && gx < PLAY_W - 30 && gy > 30 && gy < VIEW_H - 30) return;
  const px = world.player.x - cam.x, py = world.player.y - cam.y;
  const a = Math.atan2(gy - py, gx - px);
  const ex = clamp(px + Math.cos(a) * 330, 34, PLAY_W - 34);
  const ey = clamp(py + Math.sin(a) * 300, 34, VIEW_H - 34);
  ctx.save();
  ctx.translate(ex, ey); ctx.rotate(a);
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -10); ctx.lineTo(-4, 0); ctx.lineTo(-10, 10); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = GOLD; ctx.font = 'bold 12px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('GATE', ex, ey + 26);
}

function drawBrazier(ctx, b, cam, now) {
  const x = b.x - cam.x, y = b.y - cam.y;
  if (x < -60 || y < -60 || x > PLAY_W + 60 || y > VIEW_H + 60) return;
  if (b.lit) glow(ctx, x, y - 8, 58, 'rgba(255,160,60,0.42)');
  ctx.fillStyle = '#1c2b24';
  ctx.beginPath(); ctx.moveTo(x - 13, y + 4); ctx.lineTo(x + 13, y + 4); ctx.lineTo(x + 7, y + 15); ctx.lineTo(x - 7, y + 15); ctx.closePath(); ctx.fill();
  ctx.fillRect(x - 2, y + 14, 4, 10);
  if (b.lit) {
    const flick = Math.sin(now * 11 + b.x) * 2;
    ctx.fillStyle = '#ff9a3d';
    ctx.beginPath(); ctx.ellipse(x, y - 6 + flick * 0.4, 8, 14 + flick, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath(); ctx.ellipse(x, y - 3, 4, 8, 0, 0, 7); ctx.fill();
  } else {
    ctx.fillStyle = '#3a2c1c';
    ctx.beginPath(); ctx.ellipse(x, y + 1, 9, 4, 0, 0, 7); ctx.fill();
  }
}

function drawFlask(ctx, f, cam, now) {
  const x = f.x - cam.x, y = f.y - cam.y + Math.sin(now * 2.4 + f.x) * 2;
  if (x < -40 || y < -40 || x > PLAY_W + 40 || y > VIEW_H + 40) return;
  glow(ctx, x, y, 26, 'rgba(255,224,138,0.35)');
  ctx.fillStyle = '#c98a2d';
  roundRect(ctx, x - 6, y - 4, 12, 15, 4); ctx.fill();
  ctx.fillStyle = '#7a5216'; ctx.fillRect(x - 3, y - 10, 6, 7);
  ctx.fillStyle = '#ffe9b0'; ctx.fillRect(x - 4, y + 1, 3, 8);
}

function drawKey(ctx, k, cam, now) {
  const x = k.x - cam.x, y = k.y - cam.y + Math.sin(now * 2.8 + k.x * 0.1) * 3;
  if (x < -50 || y < -50 || x > PLAY_W + 50 || y > VIEW_H + 50) return;
  glow(ctx, x, y, 42, 'rgba(255,184,77,0.55)');
  ctx.strokeStyle = AMBER; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x - 7, y - 5, 7, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 2, y); ctx.lineTo(x + 13, y + 13); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 8, y + 8); ctx.lineTo(x + 14, y + 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 12, y + 12); ctx.lineTo(x + 18, y + 8); ctx.stroke();
}

function drawShade(ctx, s, cam, now) {
  const x = s.x - cam.x, y = s.y - cam.y;
  if (x < -60 || y < -60 || x > PLAY_W + 60 || y > VIEW_H + 60) return;
  glow(ctx, x, y, 46, 'rgba(90,170,255,0.28)');
  ctx.fillStyle = 'rgba(10,18,30,0.92)';
  ctx.beginPath();
  ctx.ellipse(x, y - 4, 15, 20, 0, Math.PI, 0);
  for (let i = 0; i <= 4; i++) {
    const wx = x - 15 + i * 7.5;
    ctx.lineTo(wx, y + 16 + Math.sin(now * 6 + s.phase + i * 1.7) * 4);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(140,210,255,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#bfe6ff';
  ctx.beginPath(); ctx.arc(x - 5, y - 10, 2.6, 0, 7); ctx.arc(x + 5, y - 10, 2.6, 0, 7); ctx.fill();
}

function drawPlayer(ctx, world, cam, now) {
  const p = world.player;
  const x = p.x - cam.x, y = p.y - cam.y;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3 : Math.sin(now * 2) * 0.8;
  glow(ctx, x, y - 6, 56, 'rgba(255,190,90,0.40)');
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(x, y + 14, 13, 5, 0, 0, 7); ctx.fill();
  // Cloak
  ctx.fillStyle = p.grace > 0 && Math.floor(now * 10) % 2 ? '#7a4a6e' : '#8a3b2e';
  ctx.beginPath();
  ctx.moveTo(x, y - 16 - bob);
  ctx.quadraticCurveTo(x + 14, y - 4 - bob, x + 11, y + 14);
  ctx.quadraticCurveTo(x, y + 9, x - 11, y + 14);
  ctx.quadraticCurveTo(x - 14, y - 4 - bob, x, y - 16 - bob);
  ctx.fill();
  // Hood and face
  ctx.fillStyle = '#a34a36';
  ctx.beginPath(); ctx.arc(x, y - 14 - bob, 9.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(x + Math.cos(p.facing) * 3, y - 12 - bob, 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#2a1a12';
  ctx.beginPath();
  ctx.arc(x + Math.cos(p.facing) * 5 - 2, y - 13 - bob, 1.3, 0, 7);
  ctx.arc(x + Math.cos(p.facing) * 5 + 2.5, y - 13 - bob, 1.3, 0, 7);
  ctx.fill();
  // The lantern, swung ahead of the walk
  const swing = p.moving ? Math.sin(p.walkPhase) * 4 : Math.sin(now * 2.2) * 2;
  const lx = x + Math.cos(p.facing) * 15, ly = y + 2 - bob + swing * 0.4;
  ctx.strokeStyle = '#5a4020'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + Math.cos(p.facing) * 7, y - 4 - bob); ctx.lineTo(lx, ly - 7); ctx.stroke();
  ctx.fillStyle = '#3a2a14'; roundRect(ctx, lx - 5, ly - 7, 10, 14, 2); ctx.fill();
  ctx.fillStyle = world.oil > 1 ? '#ffd98a' : '#6e5a34';
  roundRect(ctx, lx - 3, ly - 4, 6, 8, 2); ctx.fill();
}

function drawPanel(ctx, world, now) {
  const x = PLAY_W;
  const grad = ctx.createLinearGradient(x, 0, VIEW_W, 0);
  grad.addColorStop(0, '#0d1f1a'); grad.addColorStop(1, '#081511');
  ctx.fillStyle = grad;
  ctx.fillRect(x, 0, VIEW_W - x, VIEW_H);
  ctx.fillStyle = AMBER;
  ctx.fillRect(x, 0, 3, VIEW_H);
  const px = x + 26, pw = VIEW_W - x - 52;
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 27px Georgia, serif';
  ctx.fillText('EMBERWICK', px, 44);
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillStyle = AMBER;
  ctx.fillText('M A Z E', px + 2, 66);
  ctx.fillStyle = DIM;
  ctx.font = '14px "Segoe UI", sans-serif';
  ctx.fillText(world.depthName, px, 92);
  // Depth pips
  for (let i = 0; i < DEPTHS.length; i++) {
    ctx.beginPath(); ctx.arc(px + pw - 44 + i * 20, 40, 7, 0, 7);
    ctx.fillStyle = i < world.depthIndex ? AMBER : i === world.depthIndex ? GOLD : '#1d332a';
    ctx.fill();
    ctx.strokeStyle = DIM; ctx.lineWidth = 1.2; ctx.stroke();
  }

  // The counted run: clock, steps, score — big enough to read at a glance.
  ctx.fillStyle = '#10241d';
  roundRect(ctx, px, 106, pw, 86, 10); ctx.fill();
  ctx.strokeStyle = '#27473a'; ctx.stroke();
  ctx.fillStyle = DIM; ctx.font = 'bold 12px "Segoe UI", sans-serif';
  ctx.fillText('TIME', px + 16, 130);
  ctx.fillText('STEPS', px + 128, 130);
  ctx.fillText('SCORE', px + 232, 130);
  ctx.fillStyle = INK; ctx.font = 'bold 34px "Segoe UI", sans-serif';
  ctx.fillText(formatTime(world.time), px + 14, 168);
  ctx.fillText(String(world.steps), px + 126, 168);
  ctx.fillStyle = GOLD;
  ctx.fillText(String(Math.max(0, world.score)), px + 230, 168);

  // Ember keys
  ctx.fillStyle = DIM; ctx.font = 'bold 12px "Segoe UI", sans-serif';
  ctx.fillText(world.gateOpen ? 'EMBER KEYS — GATE OPEN!' : 'EMBER KEYS', px, 222);
  for (let i = 0; i < world.spec.keys; i++) {
    const kx = px + 18 + i * 44, ky = 246;
    ctx.save();
    ctx.translate(kx, ky); ctx.rotate(-0.6);
    ctx.strokeStyle = i < world.keysHeld ? AMBER : '#33503f';
    ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(-6, -4, 7, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-1, 1); ctx.lineTo(13, 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, 8); ctx.lineTo(14, 4); ctx.stroke();
    ctx.restore();
  }
  // Lantern oil
  ctx.fillStyle = DIM; ctx.font = 'bold 12px "Segoe UI", sans-serif';
  ctx.fillText('LANTERN OIL', px + 196, 222);
  ctx.fillStyle = '#10241d';
  roundRect(ctx, px + 196, 232, pw - 196, 16, 8); ctx.fill();
  ctx.fillStyle = world.oil > 25 ? AMBER : '#e05a3a';
  if (world.oil > 0) { roundRect(ctx, px + 198, 234, (pw - 200) * (world.oil / 100), 12, 6); ctx.fill(); }

  drawMinimap(ctx, world, px, 282, pw, now);

  // Message log
  ctx.textAlign = 'left';
  let ly = 282 + minimapHeight(world, pw) + 34;
  ctx.font = '13.5px "Segoe UI", sans-serif';
  for (const entry of world.log.slice(0, 3)) {
    ctx.fillStyle = entry === world.log[0] ? GOLD : DIM;
    wrapText(ctx, entry.text, px, ly, pw, 17);
    ly += 36;
  }
  ctx.fillStyle = '#6f8f7d';
  ctx.font = '12.5px "Segoe UI", sans-serif';
  ctx.fillText('WASD walk · Shift sprint · click explored', px, VIEW_H - 42);
  ctx.fillText('floor to pathfind · C chalk · P pause', px, VIEW_H - 22);
}

function minimapHeight(world, pw) {
  return Math.min(252, (pw * world.spec.rows) / world.spec.cols);
}

function drawMinimap(ctx, world, x, y, pw, now) {
  const h = minimapHeight(world, pw);
  ctx.fillStyle = DIM; ctx.font = 'bold 12px "Segoe UI", sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(`MAP — ${Math.round(world.exploredRatio * 100)}% EXPLORED`, x, y - 8);
  ctx.fillStyle = '#07120e';
  roundRect(ctx, x - 4, y - 2, pw + 8, h + 8, 8); ctx.fill();
  ctx.strokeStyle = '#27473a'; ctx.lineWidth = 1.4; ctx.stroke();
  const cw = pw / world.spec.cols, ch = h / world.spec.rows;
  for (let cy = 0; cy < world.spec.rows; cy++) {
    for (let cx = 0; cx < world.spec.cols; cx++) {
      const mx = x + cx * cw, my = y + cy * ch;
      if (!world.isExplored({ x: cx, y: cy })) {
        ctx.fillStyle = '#0d1c16';
        ctx.fillRect(mx, my, cw, ch);
        continue;
      }
      ctx.fillStyle = '#7d9b72';
      ctx.fillRect(mx, my, cw, ch);
      // Walls of explored cells, so the map shows the maze's true shape.
      const cell = world.maze.at(cx, cy);
      ctx.fillStyle = '#12291f';
      if (cell.walls.n) ctx.fillRect(mx, my, cw, 2.4);
      if (cell.walls.s) ctx.fillRect(mx, my + ch - 2.4, cw, 2.4);
      if (cell.walls.w) ctx.fillRect(mx, my, 2.4, ch);
      if (cell.walls.e) ctx.fillRect(mx + cw - 2.4, my, 2.4, ch);
    }
  }
  const dot = (cell, colour, r) => {
    ctx.beginPath();
    ctx.arc(x + (cell.x + 0.5) * cw, y + (cell.y + 0.5) * ch, r, 0, 7);
    ctx.fillStyle = colour; ctx.fill();
  };
  for (const key of world.chalk) {
    const [cx, cy] = key.split(',').map(Number);
    dot({ x: cx, y: cy }, '#f0f8ff', 2.6);
  }
  for (const b of world.braziers) if (world.isExplored(b.cell)) dot(b.cell, b.lit ? '#ff9a3d' : '#8a6a3a', 3.6);
  for (const k of world.keys) if (!k.taken && world.isExplored(k.cell)) dot(k.cell, AMBER, 4.2);
  // The gate is always marked: a way out worth finding, even in the dark.
  const gx = x + (world.gateCell.x + 0.5) * cw, gy = y + (world.gateCell.y + 0.5) * ch;
  ctx.save();
  ctx.translate(gx, gy); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = world.gateOpen ? GOLD : '#e07a3a';
  const s = 6 + Math.sin(now * 4) * 1.2;
  ctx.fillRect(-s / 1.4, -s / 1.4, s * 1.4, s * 1.4);
  ctx.restore();
  ctx.fillStyle = GOLD; ctx.font = 'bold 11px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('GATE', gx, gy - 11);
  // Shades show only where the map has been — a reason to watch it fill.
  for (const s of world.shades) {
    const cell = world.cellAtPx(s.x, s.y);
    if (world.isExplored(cell)) dot(cell, '#8fd8ff', 4);
  }
  const pc = world.playerCell();
  dot(pc, '#ffffff', 5);
  ctx.beginPath();
  ctx.arc(x + (pc.x + 0.5) * cw, y + (pc.y + 0.5) * ch, 8.5, 0, 7);
  ctx.strokeStyle = AMBER; ctx.lineWidth = 2; ctx.stroke();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy); line = word; yy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}

function overlay(ctx, alpha) {
  ctx.fillStyle = `rgba(4,12,10,${alpha})`;
  ctx.fillRect(0, 0, PLAY_W, VIEW_H);
}

function drawTitle(ctx, world, now) {
  overlay(ctx, 0.62);
  ctx.textAlign = 'center';
  glow(ctx, PLAY_W / 2, 210, 210, 'rgba(255,170,70,0.30)');
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 76px Georgia, serif';
  ctx.fillText('EMBERWICK', PLAY_W / 2, 218);
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillStyle = AMBER;
  ctx.fillText('M A Z E', PLAY_W / 2, 266);
  ctx.fillStyle = INK;
  ctx.font = '19px "Segoe UI", sans-serif';
  ctx.fillText('Three depths of stone. Ember keys in the dead ends.', PLAY_W / 2, 322);
  ctx.fillText('One lantern, one Dawn Gate — and shades in the corridors.', PLAY_W / 2, 350);
  ctx.fillStyle = DIM;
  ctx.font = '16.5px "Segoe UI", sans-serif';
  const lines = [
    'Gather every ember key to unseal the Dawn Gate, then climb out.',
    'Your map fills as you explore — click explored floor to pathfind back.',
    'Braziers are checkpoints and refill oil. A shade costs +8s and your place.',
    'Chalk-mark junctions with C. Sprint with Shift, but the lantern drinks.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, PLAY_W / 2, 404 + i * 28));
  const pulse = 0.75 + Math.sin(now * 3.2) * 0.25;
  ctx.fillStyle = `rgba(255,217,138,${pulse})`;
  ctx.font = 'bold 25px "Segoe UI", sans-serif';
  ctx.fillText('Press ENTER to light the lantern', PLAY_W / 2, 566);
  ctx.fillStyle = DIM;
  ctx.font = '14px "Segoe UI", sans-serif';
  ctx.fillText('WASD / arrows walk · Shift sprint · mouse pathfind + chalk · P pause · R restart · M mute', PLAY_W / 2, 604);
}

function drawWin(ctx, world) {
  overlay(ctx, 0.72);
  ctx.textAlign = 'center';
  glow(ctx, PLAY_W / 2, 190, 240, 'rgba(255,200,90,0.42)');
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('DAWN BREAKS', PLAY_W / 2, 196);
  ctx.fillStyle = INK;
  ctx.font = '20px "Segoe UI", sans-serif';
  ctx.fillText('You carried the lantern through all three depths.', PLAY_W / 2, 244);
  const rows = [
    ['TIME', formatTime(world.time)],
    ['STEPS', String(world.steps)],
    ['EMBER KEYS', String(world.keysTotal)],
    ['CAUGHT BY SHADES', String(world.caught)],
    ['SCORE', String(Math.max(0, world.score))],
  ];
  ctx.font = 'bold 21px "Segoe UI", sans-serif';
  rows.forEach(([label, value], i) => {
    const y = 316 + i * 42;
    ctx.textAlign = 'right'; ctx.fillStyle = DIM;
    ctx.fillText(label, PLAY_W / 2 - 24, y);
    ctx.textAlign = 'left'; ctx.fillStyle = i === rows.length - 1 ? GOLD : INK;
    ctx.fillText(value, PLAY_W / 2 + 24, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 27px Georgia, serif';
  ctx.fillText(world.grade(), PLAY_W / 2, 566);
  ctx.fillStyle = DIM;
  ctx.font = '16px "Segoe UI", sans-serif';
  ctx.fillText('Press ENTER for a fresh maze', PLAY_W / 2, 610);
}

export function render(ctx, world, now) {
  const cam = cameraFor(world);
  drawMaze(ctx, world, cam, now);
  drawPanel(ctx, world, now);
  if (world.screen === SCREEN_TITLE) drawTitle(ctx, world, now);
  else if (world.screen === SCREEN_WIN) drawWin(ctx, world);
  else if (world.screen === SCREEN_PAUSE) {
    overlay(ctx, 0.55);
    ctx.textAlign = 'center';
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 46px Georgia, serif';
    ctx.fillText('PAUSED', PLAY_W / 2, 340);
    ctx.fillStyle = INK;
    ctx.font = '18px "Segoe UI", sans-serif';
    ctx.fillText('The lantern waits. Press P to walk on.', PLAY_W / 2, 386);
  }
  return cam;
}
