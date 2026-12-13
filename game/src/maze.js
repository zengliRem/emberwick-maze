// Maze generation and route-finding.
// A maze is a grid of cells joined by carved passages (recursive backtracker,
// then a few walls knocked through so wrong turns loop instead of dead-ending
// every time). For movement and drawing it expands to tiles: odd tiles are
// cell floors, even tiles are walls or carved doorways.

import { shuffle } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function generateMaze(rng, cols, rows, braid) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];
  const stack = [at(0, 0)];
  stack[0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: at(cur.x + d.dx, cur.y + d.dy) }))
      .filter((o) => o.next && !o.next.seen);
    if (!options.length) { stack.pop(); continue; }
    const { d, next } = options[Math.floor(rng() * options.length)];
    cur.walls[d.wall] = false;
    next.walls[d.opposite] = false;
    next.seen = true;
    stack.push(next);
  }
  // Braid: open a few extra walls so the maze has loops to escape a shade through.
  for (const cell of shuffle(rng, [...cells])) {
    if (rng() > braid) continue;
    const closed = DIRS.filter((d) => cell.walls[d.wall] && at(cell.x + d.dx, cell.y + d.dy));
    if (!closed.length) continue;
    const d = closed[Math.floor(rng() * closed.length)];
    cell.walls[d.wall] = false;
    at(cell.x + d.dx, cell.y + d.dy).walls[d.opposite] = false;
  }
  return { cols, rows, cells, at };
}

export function openNeighbours(maze, cell) {
  const out = [];
  for (const d of DIRS) {
    if (cell.walls[d.wall]) continue;
    const next = maze.at(cell.x + d.dx, cell.y + d.dy);
    if (next) out.push(next);
  }
  return out;
}

export function isDeadEnd(maze, cell) {
  return openNeighbours(maze, cell).length === 1;
}

/** Breadth-first distances (in cells) from a start cell; -1 where unreachable. */
export function cellDistances(maze, start) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [start];
  dist[start.y * maze.cols + start.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const next of openNeighbours(maze, cur)) {
      const i = next.y * maze.cols + next.x;
      if (dist[i] !== -1) continue;
      dist[i] = dist[cur.y * maze.cols + cur.x] + 1;
      queue.push(next);
    }
  }
  return dist;
}

/** Shortest cell path from start to goal, both ends included, or null. */
export function findCellPath(maze, start, goal) {
  if (start === goal) return [start];
  const prev = new Map([[start, null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const next of openNeighbours(maze, cur)) {
      if (prev.has(next)) continue;
      prev.set(next, cur);
      if (next === goal) {
        const path = [goal];
        let node = cur;
        while (node) { path.unshift(node); node = prev.get(node); }
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

/** Expand cells to a tile grid: 1 = wall, 0 = floor. Size (2*cols+1) x (2*rows+1). */
export function mazeToTiles(maze) {
  const w = maze.cols * 2 + 1;
  const h = maze.rows * 2 + 1;
  const tiles = new Uint8Array(w * h).fill(1);
  for (const cell of maze.cells) {
    tiles[(cell.y * 2 + 1) * w + (cell.x * 2 + 1)] = 0;
    if (!cell.walls.e) tiles[(cell.y * 2 + 1) * w + (cell.x * 2 + 2)] = 0;
    if (!cell.walls.s) tiles[(cell.y * 2 + 2) * w + (cell.x * 2 + 1)] = 0;
  }
  return { w, h, tiles };
}
