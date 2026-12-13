// Emberwick Maze tuning: three depths, each larger, darker and better guarded.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const PLAY_W = 872;          // maze viewport; the map panel takes the rest
export const TILE = 34;             // one maze tile (wall or floor) in world pixels
export const STEP = 1 / 60;

export const DEPTHS = [
  { name: 'Depth I — The Root Cellars', cols: 13, rows: 10, keys: 2, shades: 1, braziers: 2, oil: 3, braid: 0.10 },
  { name: 'Depth II — The Flooded Stacks', cols: 16, rows: 12, keys: 3, shades: 2, braziers: 2, oil: 4, braid: 0.08 },
  { name: 'Depth III — The Ember Deep', cols: 19, rows: 14, keys: 4, shades: 3, braziers: 3, oil: 5, braid: 0.06 },
];

export const PLAYER_SPEED = 178;
export const SPRINT_SPEED = 262;
export const SHADE_SPEED = 108;
export const OIL_DRAIN = 0.38;        // lantern oil per second
export const OIL_SPRINT_DRAIN = 2.0;
export const SHADE_TIME_PENALTY = 8; // seconds added when a shade catches you
export const MAX_CHALK = 14;
