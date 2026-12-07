// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match lasts two minutes of play. */
export const MATCH_SECONDS = 120;

/** Seconds the kickoff countdown and the goal celebration each last. */
export const KICKOFF_SECONDS = 1.6;
export const GOAL_SECONDS = 2.6;

/** The pitch: the HUD bar sits above it, the stands around it. */
export const PITCH = { x: 70, y: 96, width: 1140, height: 540 };
export const GOAL = { mouth: 150, depth: 26 };

export const PLAYER = {
  radius: 13,
  accel: 2600,
  maxSpeed: 255,
  keeperSpeed: 380,
  /** Seconds of protection from a tackle after gaining the ball. */
  shield: 1.2,
};

export const BALL = {
  radius: 8,
  /** Per-second velocity retained while rolling (friction). */
  friction: 0.42,
  bounce: 0.62,
  maxSpeed: 900,
};

export const SHOOT = {
  power: 700,
  /** How far from the goal mouth's centre a shot may stray, in pixels. */
  aimError: 70,
  /** Closest distance to the goal, in pixels, from which AI players shoot. */
  aiRange: 330,
};

export const PASS = { power: 520 };

/** Five-a-side formations, given as fractions of the pitch (home attacks right). */
export const FORMATION = [
  { role: 'GK', x: 0.03, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.22 },
  { role: 'DF', x: 0.24, y: 0.78 },
  { role: 'MF', x: 0.46, y: 0.5 },
  { role: 'FW', x: 0.66, y: 0.5 },
];

export const TEAMS = {
  home: { key: 'home', name: 'Sunset Strikers', short: 'SUN', color: '#f5a623', trim: '#7a4a00', attack: 1 },
  away: { key: 'away', name: 'Harbour Rovers', short: 'HAR', color: '#2ec4b6', trim: '#073b36', attack: -1 },
};

/** Original squad names: nobody from any real club. */
export const SQUADS = {
  home: ['Bram', 'Juno', 'Pip', 'Sol', 'Mara'],
  away: ['Tove', 'Finn', 'Noor', 'Kai', 'Liv'],
};

export const PALETTE = {
  backdrop: '#0d1f16',
  stands: '#12291d',
  grassA: '#3d9e4d',
  grassB: '#359142',
  line: 'rgba(255,255,255,0.85)',
  net: 'rgba(255,255,255,0.55)',
  post: '#f4f6f8',
  ball: '#f8f9fa',
  ballMark: '#20242a',
  shadow: 'rgba(0,0,0,0.28)',
  hud: '#10231a',
  hudEdge: '#2c4a38',
  text: '#f2f5f0',
  muted: '#b9c8bd',
  gold: '#ffd166',
  banner: 'rgba(10,26,18,0.88)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the win count is kept between visits (this browser only). */
export const WINS_KEY = 'sunset-strikers.wins';
