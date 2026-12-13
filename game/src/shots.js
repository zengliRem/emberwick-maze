// Screenshot scenes behind ?shot=play|start|deep|end.
// Each plays the real rules forward from a seeded world with an autopilot that
// walks the corridors like a player (nearest key first, then the gate), so
// every frame is a true moment of a run and the same seed gives the same frame.
import { STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_WIN } from './world.js';

function autopilotIntent(world) {
  // Walk a fixed route like a click-to-move player; re-route only when it ends
  // (a key reached, the gate reached, or a shade sent us back to a brazier).
  if (!world.path || !world.path.length) {
    let target = world.keys.find((k) => !k.taken)?.cell ?? world.gateCell;
    if (world.oil < 38) { // a careful player tops up the lantern on the way
      const refill = [...world.flasks.filter((f) => !f.taken), ...world.braziers]
        .sort((a, b) => Math.hypot(a.x - world.player.x, a.y - world.player.y)
          - Math.hypot(b.x - world.player.x, b.y - world.player.y))[0];
      if (refill) target = refill.cell;
    }
    world.path = world.routeWaypoints(world.playerCell(), target);
  }
  return { dx: 0, dy: 0, sprint: world.oil > 30 };
}

function playUntil(world, done, maxSeconds) {
  world.screen = SCREEN_PLAY;
  let chalked = 0;
  for (let t = 0; t < maxSeconds; t += STEP) {
    world.update(STEP, autopilotIntent(world));
    world.events.length = 0;
    if (chalked < 3 && world.steps > 40 + chalked * 55) { world.dropChalk(); chalked++; }
    if (done(world)) break;
    if (world.screen === SCREEN_WIN) break;
  }
}

export function stageShot(world, shot) {
  if (shot === 'start') return; // title over the first maze
  const awayFromEdge = (w) => {
    const c = w.playerCell();
    return c.x >= 3 && c.y >= 3 && c.x <= w.spec.cols - 4 && c.y <= w.spec.rows - 4;
  };
  if (shot === 'play') {
    // Cover: mid-run in Depth II, keys in hand, map well filled, clock running.
    playUntil(world, (w) => w.depthIndex === 1 && w.keysHeld >= 1 && w.exploredRatio > 0.38 && awayFromEdge(w), 420);
  } else if (shot === 'deep') {
    playUntil(world, (w) => w.depthIndex === 2 && w.keysHeld >= 2 && w.exploredRatio > 0.4 && awayFromEdge(w), 700);
  } else if (shot === 'end') {
    playUntil(world, (w) => w.screen === SCREEN_WIN, 900);
  }
}
