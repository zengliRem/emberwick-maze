// Emberwick Maze world: the run, the depths, and every rule that can hurt you.
// Carry a lantern through three procedural mazes. Each depth hides ember keys
// in its dead ends; the Dawn Gate at the far end opens only with every key.
// The map fills in as you explore. Shades patrol the corridors — one touch
// costs oil, eight seconds, and a walk back to the last lit brazier.

import {
  DEPTHS, TILE, PLAYER_SPEED, SPRINT_SPEED, SHADE_SPEED,
  OIL_DRAIN, OIL_SPRINT_DRAIN, SHADE_TIME_PENALTY, MAX_CHALK,
} from './config.js';
import { makeRng, shuffle, clamp, dist } from './random.js';
import { generateMaze, mazeToTiles, cellDistances, findCellPath, isDeadEnd } from './maze.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_WIN = 'win';

export const cellCentre = (cell) => ({ x: (cell.x * 2 + 1.5) * TILE, y: (cell.y * 2 + 1.5) * TILE });
export const tileOf = (px) => Math.floor(px / TILE);

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.screen = SCREEN_TITLE;
    this.resetRun();
  }

  resetRun() {
    this.rng = makeRng(this.seed * 2654435761);
    this.depthIndex = 0;
    this.time = 0;            // the counted run: seconds on the clock
    this.steps = 0;           // tiles crossed
    this.keysTotal = 0;
    this.caught = 0;
    this.score = 0;
    this.log = [];
    this.events = [];
    this.loadDepth(0);
    this.say('Find the ember keys. The Dawn Gate waits at the far end.');
  }

  say(text) {
    this.log.unshift({ text, at: this.time });
    this.log = this.log.slice(0, 5);
  }

  loadDepth(index) {
    const spec = DEPTHS[index];
    this.spec = spec;
    this.maze = generateMaze(this.rng, spec.cols, spec.rows, spec.braid);
    const grid = mazeToTiles(this.maze);
    this.tiles = grid.tiles; this.tileW = grid.w; this.tileH = grid.h;
    this.explored = new Uint8Array(spec.cols * spec.rows); // the filling map
    this.chalk = new Set();                                 // "x,y" cell marks

    const start = this.maze.at(0, spec.rows - 1);
    const fromStart = cellDistances(this.maze, start);
    const farthest = (cells) => cells.reduce((best, c) =>
      (fromStart[c.y * spec.cols + c.x] > fromStart[best.y * spec.cols + best.x] ? c : best), cells[0]);
    this.gateCell = farthest(this.maze.cells.filter((c) => c !== start));

    // Keys hide in the far dead ends, spread apart so no single corridor pays out.
    const deadEnds = shuffle(this.rng, this.maze.cells.filter(
      (c) => c !== start && c !== this.gateCell && isDeadEnd(this.maze, c)
        && fromStart[c.y * spec.cols + c.x] >= 6));
    deadEnds.sort((a, b) => fromStart[b.y * spec.cols + b.x] - fromStart[a.y * spec.cols + a.x]);
    const keyCells = [];
    for (const cell of deadEnds) {
      if (keyCells.length >= spec.keys) break;
      if (keyCells.some((k) => Math.abs(k.x - cell.x) + Math.abs(k.y - cell.y) < 4)) continue;
      keyCells.push(cell);
    }
    while (keyCells.length < spec.keys) { // a maze short on dead ends: use far cells
      const cell = farthest(this.maze.cells.filter(
        (c) => c !== start && c !== this.gateCell && !keyCells.includes(c)));
      keyCells.push(cell);
    }
    this.keys = keyCells.map((cell) => ({ cell, taken: false, ...cellCentre(cell) }));
    this.keysHeld = 0;

    const used = new Set([start, this.gateCell, ...keyCells]);
    const spread = (count, minDist) => {
      const picked = [];
      const pool = shuffle(this.rng, this.maze.cells.filter(
        (c) => !used.has(c) && fromStart[c.y * spec.cols + c.x] >= minDist));
      for (const cell of pool) {
        if (picked.length >= count) break;
        if (picked.some((p) => Math.abs(p.x - cell.x) + Math.abs(p.y - cell.y) < 4)) continue;
        picked.push(cell); used.add(cell);
      }
      return picked;
    };
    this.braziers = spread(spec.braziers, 5).map((cell) => ({ cell, lit: false, ...cellCentre(cell) }));
    this.flasks = spread(spec.oil, 3).map((cell) => ({ cell, taken: false, ...cellCentre(cell) }));

    const startPx = cellCentre(start);
    this.player = {
      x: startPx.x, y: startPx.y, vx: 0, vy: 0, facing: -Math.PI / 2,
      walkPhase: 0, moving: false, sprinting: false, grace: 0,
      tileX: tileOf(startPx.x), tileY: tileOf(startPx.y),
    };
    this.checkpoint = { ...startPx };
    this.oil = 100;
    this.path = null;         // click-to-walk route (list of pixel waypoints)
    this.particles = [];
    this.flash = 0;
    this.gateWarned = false;

    this.shades = spread(spec.shades, 9).map((cell) => ({
      ...cellCentre(cell), cell, path: null, repath: this.rng() * 0.5,
      wanderCell: null, phase: this.rng() * Math.PI * 2,
    }));
    this.revealAround();
  }

  get depthName() { return this.spec.name; }
  get exploredRatio() {
    let n = 0;
    for (const v of this.explored) n += v;
    return n / this.explored.length;
  }
  get gateOpen() { return this.keysHeld >= this.spec.keys; }
  lanternRadius() { return 118 + (this.oil / 100) * 168; }

  cellAtPx(x, y) {
    const cx = clamp(Math.floor((tileOf(x) - 1) / 2), 0, this.spec.cols - 1);
    const cy = clamp(Math.floor((tileOf(y) - 1) / 2), 0, this.spec.rows - 1);
    return this.maze.at(cx, cy);
  }
  playerCell() { return this.cellAtPx(this.player.x, this.player.y); }
  isWallTile(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.tileW || ty >= this.tileH) return true;
    return this.tiles[ty * this.tileW + tx] === 1;
  }
  isExplored(cell) { return this.explored[cell.y * this.spec.cols + cell.x] === 1; }

  revealAround() {
    const p = this.playerCell();
    const radius = this.oil > 4 ? 2.3 : 1.4;
    for (let y = 0; y < this.spec.rows; y++) {
      for (let x = 0; x < this.spec.cols; x++) {
        if (Math.hypot(x - p.x, y - p.y) <= radius) this.explored[y * this.spec.cols + x] = 1;
      }
    }
  }

  startRun() {
    this.resetRun();
    this.screen = SCREEN_PLAY;
  }

  /** Pixel waypoints along a cell path, through each doorway's centre so
      cornering never wedges the walker against a wall end. */
  routeWaypoints(fromCell, toCell) {
    const path = findCellPath(this.maze, fromCell, toCell);
    if (!path || path.length < 2) return null;
    const points = [];
    for (let i = 1; i < path.length; i++) {
      const a = cellCentre(path[i - 1]), b = cellCentre(path[i]);
      points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, b);
    }
    return points;
  }

  /** Route the player to an explored cell (mouse click). Returns false if refused. */
  walkTo(cell) {
    if (!cell || !this.isExplored(cell)) return false;
    const points = this.routeWaypoints(this.playerCell(), cell);
    if (!points) return false;
    this.path = points;
    return true;
  }

  dropChalk(cell = this.playerCell()) {
    const key = `${cell.x},${cell.y}`;
    if (this.chalk.has(key)) { this.chalk.delete(key); return 'lifted'; }
    if (this.chalk.size >= MAX_CHALK) { this.say('Out of chalk — lift an old mark first.'); return 'none'; }
    this.chalk.add(key);
    this.events.push('chalk');
    return 'marked';
  }

  moveBody(body, dx, dy, radius) {
    // Axis-separated circle vs wall tiles: slide along stone, never through it.
    const tryAxis = (nx, ny) => {
      const minTx = tileOf(nx - radius), maxTx = tileOf(nx + radius);
      const minTy = tileOf(ny - radius), maxTy = tileOf(ny + radius);
      for (let ty = minTy; ty <= maxTy; ty++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
          if (!this.isWallTile(tx, ty)) continue;
          const nearX = clamp(nx, tx * TILE, (tx + 1) * TILE);
          const nearY = clamp(ny, ty * TILE, (ty + 1) * TILE);
          if (Math.hypot(nx - nearX, ny - nearY) < radius) return false;
        }
      }
      return true;
    };
    if (tryAxis(body.x + dx, body.y)) body.x += dx;
    if (tryAxis(body.x, body.y + dy)) body.y += dy;
  }

  update(dt, input) {
    if (this.screen !== SCREEN_PLAY) return;
    this.time += dt;
    const p = this.player;
    p.grace = Math.max(0, p.grace - dt);
    this.flash = Math.max(0, this.flash - dt * 2.2);

    // --- movement intent: keys win over a click route ---
    let dx = input.dx, dy = input.dy;
    if (dx || dy) this.path = null;
    else if (this.path && this.path.length) {
      const target = this.path[0];
      const d = dist(p.x, p.y, target.x, target.y);
      if (d < 6) this.path.shift();
      else { dx = (target.x - p.x) / d; dy = (target.y - p.y) / d; }
    }
    const len = Math.hypot(dx, dy);
    p.moving = len > 0.01;
    p.sprinting = p.moving && input.sprint && this.oil > 1;
    if (p.moving) {
      dx /= len; dy /= len;
      p.facing = Math.atan2(dy, dx);
      const speed = (p.sprinting ? SPRINT_SPEED : PLAYER_SPEED) * (this.oil > 1 ? 1 : 0.72);
      this.moveBody(p, dx * speed * dt, dy * speed * dt, 11);
      p.walkPhase += dt * (p.sprinting ? 13 : 9.5);
      const tx = tileOf(p.x), ty = tileOf(p.y);
      if (tx !== p.tileX || ty !== p.tileY) { this.steps++; p.tileX = tx; p.tileY = ty; }
      if (Math.random() < 0.35) this.spawnEmber(p.x, p.y - 6);
    }
    this.oil = clamp(this.oil - dt * (OIL_DRAIN + (p.sprinting ? OIL_SPRINT_DRAIN : 0)), 0, 100);
    this.revealAround();

    // --- pickups and places ---
    for (const key of this.keys) {
      if (!key.taken && dist(p.x, p.y, key.x, key.y) < 24) {
        key.taken = true; this.keysHeld++; this.keysTotal++;
        this.score += 250; this.events.push('key');
        this.burst(key.x, key.y, '#ffb84d', 18);
        this.say(this.gateOpen
          ? 'Every ember key is yours — the Dawn Gate stands open!'
          : `Ember key ${this.keysHeld} of ${this.spec.keys}. ${this.spec.keys - this.keysHeld} still hidden.`);
      }
    }
    for (const flask of this.flasks) {
      if (!flask.taken && dist(p.x, p.y, flask.x, flask.y) < 22) {
        flask.taken = true; this.oil = clamp(this.oil + 55, 0, 100);
        this.events.push('oil'); this.burst(flask.x, flask.y, '#ffe08a', 10);
        this.say('Lantern oil +55. The light steadies.');
      }
    }
    for (const brazier of this.braziers) {
      if (dist(p.x, p.y, brazier.x, brazier.y) < 30) {
        if (!brazier.lit) {
          brazier.lit = true; this.score += 60; this.events.push('brazier');
          this.say('Brazier lit — a checkpoint, and oil for the lantern.');
        }
        this.checkpoint = { x: brazier.x, y: brazier.y };
        this.oil = clamp(this.oil + dt * 26, 0, 100);
      }
    }

    // --- the gate ---
    const gatePx = cellCentre(this.gateCell);
    if (dist(p.x, p.y, gatePx.x, gatePx.y) < 26) {
      if (this.gateOpen) return this.clearDepth();
      if (!this.gateWarned) {
        this.gateWarned = true; this.events.push('locked');
        this.say(`The Dawn Gate is sealed: ${this.spec.keys - this.keysHeld} ember key(s) still missing.`);
      }
    } else if (dist(p.x, p.y, gatePx.x, gatePx.y) > TILE * 2) this.gateWarned = false;

    this.updateShades(dt);
    this.updateParticles(dt);
    this.score = Math.max(0, this.keysTotal * 250 + this.depthIndex * 1000
      + this.braziers.filter((b) => b.lit).length * 60
      - Math.floor(this.time) * 2 - this.steps - this.caught * 150);
  }

  updateShades(dt) {
    const p = this.player;
    for (const shade of this.shades) {
      shade.phase += dt * 3;
      shade.repath -= dt;
      const shadeCell = this.cellAtPx(shade.x, shade.y);
      const huntRange = this.oil > 1 ? 5 : 3; // a bright lantern draws them; a dim one hides you
      const cellGap = Math.abs(shadeCell.x - this.playerCell().x) + Math.abs(shadeCell.y - this.playerCell().y);
      if (shade.repath <= 0) {
        shade.repath = 0.45;
        let goal;
        if (cellGap <= huntRange) goal = this.playerCell();
        else {
          if (!shade.wanderCell || shade.wanderCell === shadeCell) {
            shade.wanderCell = this.maze.cells[Math.floor(this.rng() * this.maze.cells.length)];
          }
          goal = shade.wanderCell;
        }
        shade.path = this.routeWaypoints(shadeCell, goal);
      }
      if (shade.path && shade.path.length) {
        const target = shade.path[0];
        const d = dist(shade.x, shade.y, target.x, target.y);
        if (d < 5) shade.path.shift();
        else {
          const speed = SHADE_SPEED * (cellGap <= huntRange ? 1.12 : 0.72);
          this.moveBody(shade, ((target.x - shade.x) / d) * speed * dt,
            ((target.y - shade.y) / d) * speed * dt, 12);
        }
      }
      if (p.grace <= 0 && dist(p.x, p.y, shade.x, shade.y) < 24) this.caughtByShade();
    }
  }

  caughtByShade() {
    const p = this.player;
    this.caught++;
    this.time += SHADE_TIME_PENALTY;
    this.oil = clamp(this.oil - 25, 0, 100);
    this.flash = 1;
    this.events.push('caught');
    this.burst(p.x, p.y, '#8fd8ff', 22);
    p.x = this.checkpoint.x; p.y = this.checkpoint.y;
    p.tileX = tileOf(p.x); p.tileY = tileOf(p.y);
    p.grace = 3;
    this.path = null;
    // The shades scatter to the far dark — no camping the brazier you wake at.
    const home = this.cellAtPx(p.x, p.y);
    const far = this.maze.cells.filter(
      (c) => Math.abs(c.x - home.x) + Math.abs(c.y - home.y) >= 8);
    for (const shade of this.shades) {
      const cell = far[Math.floor(this.rng() * far.length)] ?? shade.cell;
      const px = cellCentre(cell);
      shade.x = px.x; shade.y = px.y; shade.path = null; shade.wanderCell = null;
    }
    this.say(`A shade snuffed your lantern! +${SHADE_TIME_PENALTY}s, back to the last brazier.`);
    this.revealAround();
  }

  clearDepth() {
    this.events.push('gate');
    this.score += 1000;
    if (this.depthIndex >= DEPTHS.length - 1) {
      this.screen = SCREEN_WIN;
      this.say('Dawn. You carried the lantern all the way out.');
      return;
    }
    this.depthIndex++;
    this.loadDepth(this.depthIndex);
    this.say(`${this.depthName}. ${this.spec.keys} ember keys hide below.`);
  }

  spawnEmber(x, y) {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 14, y, vx: (Math.random() - 0.5) * 12,
      vy: -18 - Math.random() * 22, life: 0.9, max: 0.9, colour: '#ffcf7a', size: 2,
    });
  }
  burst(x, y, colour, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 90;
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
        life: 0.7, max: 0.7, colour, size: 2.4,
      });
    }
  }
  updateParticles(dt) {
    for (const pt of this.particles) {
      pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 60 * dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
  }

  grade() {
    if (this.time <= 210 && this.caught === 0) return 'S — Lantern Saint';
    if (this.time <= 300) return 'A — Swift Wick';
    if (this.time <= 450) return 'B — Steady Flame';
    return 'C — Out, and that is enough';
  }
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
