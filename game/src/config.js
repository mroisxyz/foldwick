// Every tuning number, colour and font in one place. The game draws on a fixed 1280x720
// logical canvas that the renderer scales to the window, so no rule depends on screen size.

export const FIELD = { width: 1280, height: 720 };

/** The maze viewport: the left of the canvas. The chart and stats live in the panel on the right. */
export const VIEW = { x: 0, y: 0, width: 900, height: 720 };
export const PANEL = { x: 916, y: 0, width: 364, height: 720 };

/** Fixed simulation step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds it takes the wisp to glide from the middle of one cell to the next. */
export const MOVE_TIME = 0.11;

/** How many cells around the wisp are revealed through open corridors. */
export const SIGHT = 3;
/** How far a flare unfolds the chart. */
export const FLARE_SIGHT = 7;

/** World pixels per maze cell. */
export const CELL = 54;

/** Turn keys stay live this long after release, so a corner never eats the turn. */
export const INPUT_BUFFER = 0.12;

/** Raycast lamplight: how many rays, how far, and how much the flame breathes. */
export const LIGHT = { rays: 240, radius: 6.2, softRadius: 4.3, flicker: 0.035 };

/** A fold's brief cooldown, so arriving through a tear does not immediately fold back. */
export const FOLD_COOLDOWN = 0.3;

/** The blot sentinel: speed in cells a second, and what a touch costs. */
export const SENTINEL = { speed: 2.15, timePenalty: 6, invulnerable: 1.6, dimTime: 2.4 };

/**
 * The five floors, in order. Each one is a little larger, seals its door with one more relic,
 * and asks for a tighter par. `loops` walls are knocked out after generation so higher floors
 * have more than one route between places. `seals`, `folds` and `sentinels` add that floor's
 * signature mechanic; `name` and `whisper` are the one-line identity shown on entry.
 */
export const FLOORS = [
  {
    name: 'The Opening Leaf',
    whisper: 'The margins are clean. One relic, then the door.',
    cols: 15, rows: 11, relics: 1, flares: 2, breaches: 1, loops: 0, seals: 0, folds: 0, sentinels: 0, par: 70,
  },
  {
    name: 'Wax Seals & Gates',
    whisper: 'A wax seal melts its crimson gate. Follow the dotted line.',
    cols: 17, rows: 13, relics: 2, flares: 2, breaches: 1, loops: 1, seals: 1, folds: 0, sentinels: 0, par: 105,
  },
  {
    name: 'Margin Folds',
    whisper: 'Torn margins touch. Step into the gold to slip across the page.',
    cols: 19, rows: 15, relics: 2, flares: 3, breaches: 1, loops: 2, seals: 0, folds: 1, sentinels: 0, par: 130,
  },
  {
    name: 'Creeping Ink',
    whisper: 'The blot keeps its loop. Breach away, or do not let it touch you.',
    cols: 21, rows: 17, relics: 3, flares: 3, breaches: 2, loops: 3, seals: 0, folds: 0, sentinels: 1, par: 165,
  },
  {
    name: 'The Grand Folio',
    whisper: 'Folds, seals and ink at once. Close the folio.',
    cols: 23, rows: 19, relics: 3, flares: 4, breaches: 2, loops: 4, seals: 2, folds: 2, sentinels: 2, par: 210,
  },
];

export const SCORE = {
  floorBase: 1200,
  perRelic: 200,
  perSecondPar: 12,
  perStep: 1,
  perFlareLeft: 25,
  perBreachLeft: 40,
  minFloor: 100,
};

export const PALETTE = {
  ink: '#05080f',
  void: '#070c17',
  floor: '#101d36',
  floorLit: '#1d3358',
  floorEdge: '#0a1222',
  wall: '#35507e',
  wallTop: '#5f82ba',
  wallDark: '#182741',
  amber: '#ffd27a',
  amberSoft: '#f0a35c',
  mint: '#63f5c8',
  mintDim: '#2f8f78',
  coral: '#ff8f70',
  blue: '#7cc6ff',
  orange: '#ffb260',
  text: '#e9eefb',
  muted: '#8798b8',
  faint: '#556688',
  panel: '#0a1120',
  panelEdge: '#1d2d4b',
  panelSoft: '#111c33',
  danger: '#ff6b6b',
  white: '#ffffff',
  wax: '#e0574f',
  waxDark: '#7e2f36',
  gold: '#e8c27a',
  goldBright: '#ffe6a8',
  brass: '#a98a52',
  parchment: '#d8c7a3',
  blot: '#c23a63',
  blotDark: '#5c1730',
  shadow: '#03050b',
};

export const FONT = {
  ui: '"Segoe UI", system-ui, -apple-system, sans-serif',
  display: 'Georgia, "Times New Roman", serif',
  mono: '"Cascadia Mono", "Consolas", "SFMono-Regular", monospace',
};

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'foldwick.best';
