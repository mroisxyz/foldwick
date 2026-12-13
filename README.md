# Foldwick

[![Foldwick on make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![Foldwick's rank](https://make.fun/badge/best-maze-game-20261212-1200/mroisxyz/foldwick/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![Foldwick's reward](https://make.fun/badge/best-maze-game-20261212-1200/mroisxyz/foldwick/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

**A maze of margins.** Five floors of fog-of-war maze, drawn in ink and lamplight. Each floor hides its relics behind a sealed door: walk the corridors, collect every relic, then find the way out. The chart on the right fills in as you go, your trail stays behind you, and the clock never stops.

Each floor teaches one trick of the book: a clean opening leaf, **wax seals** that melt crimson gates, **torn margins** that fold space, a **blot** that keeps its loop, and a final folio with all three at once.

This is an entry for [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200) on make.fun.

## Play

```sh
node serve.ts        # serves game/ at http://localhost:8080
```

Then open <http://localhost:8080> in desktop Chrome.

| Control | Action |
| --- | --- |
| WASD / arrow keys | move (turn input is buffered at corners) |
| F / right-click | flare: unfolds the chart around you |
| B | breach: opens the wall you face, marked with a crack when you have a charge |
| Push at a gilded margin | fold through a torn margin to its pair |
| Click the chart | pin or clear a waypoint (the wisp's halo points to it) |
| P / Escape | pause |
| M | mute |
| Space / Enter | start, resume, next floor |

Wrong turns cost time, steps and score. Leftover flares and breach charges pay a small bonus at the door.

## The five floors

1. **The Opening Leaf** - the classic loop plus a first fold, with diegetic hints that retire as you use them.
2. **Wax Seals & Gates** - a wax seal melts the crimson gate that shuts the road.
3. **Margin Folds** - step into a gilded tear and push at the page's edge to slip to its pair.
4. **Creeping Ink** - a blot patrols its loop; a touch costs six seconds, a knock-back and your lamplight.
5. **The Grand Folio** - folds, seals and two blots in one tightly tuned climax.

## What is in here

- `game/` - the whole game: `index.html` and ES modules, Canvas 2D, procedural art and Web Audio, no external assets and no network requests.
- `screenshots/` - four real browser renders; `1-escape.jpg` is the cover.
- `main.ts` - the hand-in: copies `game/` and `screenshots/` to the output directory and writes `dossier.json`.
- `vendor/makefun-game.ts` - the kit's dossier library, unchanged.
- `qa/` - the headless run, the floor fuzzer, the CDP browser driver and the ASCII preview used to check the screens.
- `shots.json` - the deterministic `?shot=` scenes behind each screenshot.

## How it is built

The maze is carved by a seeded randomised depth-first walk. `floorPlan.js` then lays relics, wax gates, fold portals and blot loops on it, and checks the result with a key closure (walk what you can reach, open every seal you can reach, walk again) before accepting a layout. Higher floors are larger, add loops, and add one more mechanic.

Movement is a fixed 60 Hz grid step with smooth interpolation and a ~120 ms turn buffer. The scene is an illuminated parchment sheet on a walnut desk: the lamplight is a real 2D raycast visibility polygon composited as a half-resolution lightmap, so shadows wrap around corners and the frame still runs at 60 FPS on the largest floor. Every sound is synthesised with oscillators and noise; the ambient bed swells when the last relic opens the door.

```sh
node qa/headless.mjs      # play every floor to the win
node qa/fuzz.mjs 220     # 220 seeds × 5 floors: solvability, overlap, determinism
```

## License

MIT - see [LICENSE](LICENSE).
