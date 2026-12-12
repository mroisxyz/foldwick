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

/**
 * The five floors, in order. Each one is a little larger, seals its door with one more relic,
 * and asks for a tighter par. `loops` walls are knocked out after generation so higher floors
 * have more than one route between places.
 */
export const FLOORS = [
  { cols: 15, rows: 11, relics: 1, flares: 2, breaches: 1, loops: 0, par: 70 },
  { cols: 17, rows: 13, relics: 2, flares: 2, breaches: 1, loops: 1, par: 95 },
  { cols: 19, rows: 15, relics: 2, flares: 3, breaches: 1, loops: 2, par: 120 },
  { cols: 21, rows: 17, relics: 3, flares: 3, breaches: 2, loops: 3, par: 150 },
  { cols: 23, rows: 19, relics: 3, flares: 4, breaches: 2, loops: 4, par: 185 },
];

export const SCORE = {
  floorBase: 1200,
  perRelic: 200,
  perSecondPar: 12,
  perStep: 1,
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
};

export const FONT = {
  ui: '"Segoe UI", system-ui, -apple-system, sans-serif',
  display: 'Georgia, "Times New Roman", serif',
  mono: '"Cascadia Mono", "Consolas", "SFMono-Regular", monospace',
};

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'foldwick.best';
