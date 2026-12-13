// Emberwick Maze entry point: fixed-step loop, screens, mouse pathfinding.
import { STEP, PLAY_W } from './config.js';
import { World, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSE, SCREEN_WIN } from './world.js';
import { render, cameraFor } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 7;
const world = new World(seed);
const sound = new SoundBank();
let cam = cameraFor(world);

const shot = params.get('shot');
if (shot) stageShot(world, shot);

function cellFromScreen(x, y) {
  if (x >= PLAY_W) return null;
  return world.cellAtPx(x + cam.x, y + cam.y);
}

const input = new Input(canvas, {
  onKey(code) {
    sound.ensure();
    if (code === 'Enter' || code === 'Space') {
      if (world.screen === SCREEN_TITLE || world.screen === SCREEN_WIN) {
        world.seed = world.screen === SCREEN_WIN ? world.seed + 1 : world.seed;
        world.startRun();
      }
    } else if (code === 'KeyP') {
      if (world.screen === SCREEN_PLAY) world.screen = SCREEN_PAUSE;
      else if (world.screen === SCREEN_PAUSE) world.screen = SCREEN_PLAY;
    } else if (code === 'KeyR') {
      if (world.screen === SCREEN_PLAY || world.screen === SCREEN_PAUSE) world.startRun();
    } else if (code === 'KeyM') {
      sound.muted = !sound.muted;
    } else if (code === 'KeyC') {
      if (world.screen === SCREEN_PLAY) world.dropChalk();
    }
  },
  onClick(x, y, rightButton) {
    sound.ensure();
    if (world.screen !== SCREEN_PLAY) return;
    const cell = cellFromScreen(x, y);
    if (!cell) return;
    if (rightButton) world.dropChalk(cell);
    else if (!world.walkTo(cell)) world.say('That floor is still dark — explore it first.');
  },
});

let last = performance.now();
let accumulator = 0;
let stepSoundAt = 0;
function frame(nowMs) {
  const now = nowMs / 1000;
  accumulator += Math.min(0.1, (nowMs - last) / 1000);
  last = nowMs;
  while (accumulator >= STEP) {
    if (world.screen === SCREEN_PLAY && !shot) {
      // Rebuild intent each step so held keys steer continuously.
      world.update(STEP, input.intent());
      for (const event of world.events.splice(0)) sound.play(event);
      if (world.player.moving && now - stepSoundAt > 0.34) {
        stepSoundAt = now;
        sound.play('step');
      }
    } else if (world.screen === SCREEN_PLAY && shot) {
      world.update(STEP, { dx: 0, dy: 0, sprint: false }); // staged scene idles: shades drift, embers rise
      world.events.length = 0;
    }
    accumulator -= STEP;
  }
  cam = render(ctx, world, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for play-tests and debugging; not used by the game itself.
window.__emberwick = { world };
