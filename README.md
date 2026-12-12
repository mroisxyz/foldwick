# Foldwick

A paper maze for quick foxes: pop-up hedge walls, a pencil map that fills as you walk,
wax seals that unlock the red gate, ink blots that cost you five seconds, and a run that
is timed and counted. Three floors, each a bigger hedge than the last. Every line of
code, every shape and every sound is original - no image or audio file is loaded.

## Play

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Open the address in a desktop browser (Chrome is easiest) and press Enter.

- **Move** - WASD or the arrow keys
- **Ink trail** - H (draws the shortest way to the gate for a moment, +10 s on the clock, once a floor)
- **Map** - M (or click the mini map) to open the full cartographer's page
- **Pause** - Esc, or the button in the corner
- **Begin / next floor / play again** - Enter, or click

Find every wax seal on the floor, then step into the red gate. The ink blots patrol the
corridors: one touch shoves you back and adds five seconds. Your best run is kept in the
browser.

## Hand-in

The entry is this repository: `main.ts` (Node 22, standard library only) copies `game/`
and `screenshots/` to the output directory and writes `dossier.json` with
`vendor/makefun-game.ts`.

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

`out/` is generated and not committed.

## Layout

```text
main.ts                 the hand-in program
serve.ts                a tiny static server for local play
vendor/makefun-game.ts  the kit's dossier library, unchanged
game/index.html         the page
game/src/config.js      tuning knobs, floors and the palette
game/src/random.js      a seeded random, for replayable runs
game/src/maze.js        the hedge generator and its graph helpers
game/src/world.js       the run: fox, blots, seals, gate, clock, steps
game/src/input.js       keyboard and mouse
game/src/audio.js       every sound, synthesized
game/src/render.js      the painter: hedge, fox, map, HUD, screens
game/src/shots.js       staged scenes for the screenshots
game/src/main.js        the shell and the loop
screenshots/            four real renders of the game
```

## License

MIT - see `LICENSE`.
