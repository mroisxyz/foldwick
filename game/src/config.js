// Every tuning knob and the palette, in one place: the maze sizes per floor, how fast the fox
// and the ink blots move, what a mistake costs and the colours the renderer paints with.

/** How long the fox takes to cross one tile, in milliseconds. Short enough to answer at once. */
export const STEP_MS = 110;

/** How many tiles around the fox the paper unfolds (revealed) as it walks. */
export const REVEAL_RADIUS = 2;

/** What a blot hit costs: added to the run's clock, plus the knockback and the lost progress. */
export const HIT_COST_MS = 5000;

/** After a hit the fox is untouchable this long, so two blots never double-punish one mistake. */
export const INVULN_MS = 1600;

/** What asking for the ink trail costs: it draws the shortest way to the gate for a moment. */
export const HINT_COST_MS = 10000;

/** How long the ink trail stays drawn. */
export const HINT_SHOW_MS = 2600;

/** How long the paper hit-stop freezes the world on a hit, in milliseconds of real time. */
export const HITSTOP_MS = 90;

/** The floors, in order: each is a maze of cols x rows cells, with its own tools and dangers. */
export const LEVELS = [
  { name: 'The Whisper Hedge', cols: 8, rows: 6, seals: 2, blots: 1, blotStepMs: 520, hint: true },
  { name: "The Keeper's Fold", cols: 10, rows: 8, seals: 3, blots: 2, blotStepMs: 460, hint: true },
  { name: 'The Last Crease', cols: 12, rows: 10, seals: 3, blots: 3, blotStepMs: 410, hint: true },
];

/** Best total run (ms and steps) remembered in localStorage under this key. */
export const BEST_KEY = 'foldwick.best.v1';

/** The paper-and-ink palette. Walls are dark, floors light, the gate red, the fox orange. */
export const PALETTE = {
  paper: '#f2e7d0',
  paperShade: '#e6d8bb',
  paperFog: '#e9dcc2',
  ink: '#2a241e',
  inkSoft: '#5b5147',
  inkFaint: '#b8a98e',
  fox: '#d9783f',
  foxDark: '#a9542a',
  foxLight: '#f0a468',
  seal: '#c9973b',
  sealLight: '#f2cf7f',
  gate: '#b23a34',
  gateLight: '#e07a5f',
  blot: '#3b3341',
  blotEye: '#efe6d6',
  moss: '#7d8a5f',
  glow: '#ffd98a',
  trail: '#c98f5a',
};
