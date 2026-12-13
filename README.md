# Emberwick Maze

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200) [![rank](https://make.fun/badge/best-maze-game-20261212-1200/zenglirem/emberwick-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200) [![reward](https://make.fun/badge/best-maze-game-20261212-1200/zenglirem/emberwick-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A lantern-lit maze game for the desktop browser. Carry your lantern through
three procedural depths of stone, gather every ember key hidden in the dead
ends, unseal the Dawn Gate, and climb out before the shades snuff your light.

- **The maze you can see** — stone corridors lit by your lantern, dimming into
  unexplored dark; runes, moss and braziers mark the way.
- **A way out worth finding** — the Dawn Gate stands at the far end of each
  depth, sealed by one lock per ember key, and always marked on your map.
- **A map that fills as you go** — explored corridors ink themselves in with
  their true walls; keys, braziers, shades and your chalk marks appear on it.
- **A run timed and counted** — clock, step counter, keys, lantern oil and
  score on the panel; a shade's touch costs +8 seconds and your place.

## How to play

- **WASD / arrow keys** walk, **Shift** sprints (the lantern drinks oil faster)
- **Click** explored floor to pathfind there; **C** or **right-click** leaves a
  chalk mark at a junction
- **P** pause, **R** restart, **M** mute, **Enter** start

Braziers are checkpoints and refill your oil. Oil flasks top the lantern up.
A bright lantern draws shades from farther away; a dim one hides you but
shrinks your light. Clear all three depths for a grade from S to C.

## Run it

Static files, no build step, no network requests:

```sh
node serve.ts        # then open http://localhost:8080
```

Or serve `game/` with any static HTTP server. `?seed=N` picks a maze seed;
`?shot=play|start|deep|end&seed=7` stages the screenshot scenes.

## Layout

- `game/index.html` — the page; `game/src/` — `config`, `random`, `maze`
  (generation + routes), `world` (rules), `render` (maze, map panel, HUD),
  `input`, `audio` (synthesised WebAudio), `shots`, `main`
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — four real renders of the game

MIT licensed. All art is drawn in code and all sound is synthesised; no
libraries and no external assets.
