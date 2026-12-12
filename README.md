# Foldwick

[![Foldwick on make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![Foldwick's rank](https://make.fun/badge/best-maze-game-20261212-1200/mroisxyz/foldwick/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![Foldwick's reward](https://make.fun/badge/best-maze-game-20261212-1200/mroisxyz/foldwick/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

**A maze of margins.** Five floors of fog-of-war maze, drawn in ink and lamplight. Each floor hides its relics behind a sealed door: walk the corridors, collect every relic, then find the way out. The chart on the right fills in as you go, your trail stays behind you, and the clock never stops.

This is an entry for [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200) on make.fun.

Every wrong turn costs time, steps and score. A flare unfolds more of the chart, a breach charge opens one wall where there was none, and a pinned waypoint on the chart keeps a route in sight.

## Play

```sh
node serve.ts        # serves game/ at http://localhost:8080
```

Then open <http://localhost:8080> in desktop Chrome.

| Control | Action |
| --- | --- |
| WASD / arrow keys | move |
| F / right-click | flare (reveals the chart around you) |
| B | breach (opens the wall you face) |
| Click the chart | pin or clear a waypoint |
| P / Escape | pause |
| M | mute |
| Space / Enter | start, resume, next floor |

## What is in here

- `game/` - the whole game: `index.html` and ES modules, Canvas 2D, procedural art and Web Audio, no external assets and no network requests.
- `screenshots/` - four real browser renders; `1-escape.jpg` is the cover.
- `main.ts` - the hand-in: copies `game/` and `screenshots/` to the output directory and writes `dossier.json`.
- `vendor/makefun-game.ts` - the kit's dossier library, unchanged.
- `qa/` - the headless run, the CDP browser driver and the ASCII preview used to check the screens.
- `shots.json` - the deterministic `?shot=` scenes behind each screenshot.

## How it is built

The maze is carved by a seeded randomised depth-first walk; higher floors are larger, add loops so routes cross, seal the door with more relics and ask for a tighter par. Movement is a fixed 60 Hz grid step with smooth interpolation and a queued turn, so a corner answers at once. The chart, the fog and the minimap all read the same explored mask. Everything is deterministic from `?seed=`.

The headless QA plays every floor to the win:

```sh
node qa/headless.mjs
```

## License

MIT - see [LICENSE](LICENSE).
