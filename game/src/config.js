// Neon Ridge GP tuning: every number that shapes how the race feels lives here, so the
// physics, the AI drivers and the renderer all read the same sheet.

export const RACE_LAPS = 3;
export const FIELD_SIZE = 6; // the player plus five AI rivals
export const STEP = 1 / 120; // fixed simulation step, seconds

export const TRACK = {
  roadHalfWidth: 58, // world units from centreline to the white edge line
  kerbWidth: 10,
  wallGap: 30, // grass run-off between the kerb and the barrier
  samplesPerSpan: 26,
};

export const CAR = {
  length: 34,
  width: 17,
  engineAccel: 300, // world units per second squared at full throttle
  brakeAccel: 420,
  reverseTopSpeed: 90,
  topSpeed: 470,
  grassTopSpeed: 170,
  drag: 0.55, // quadratic-ish rolling drag coefficient
  grip: 9.5, // how fast sideways velocity is killed on tarmac
  driftGrip: 2.1, // sideways grip while the handbrake is held
  grassGrip: 4.2,
  steerRate: 2.75, // radians per second at full lock, before speed scaling
  steerSpeedFalloff: 0.55, // steering authority kept at top speed
};

// The six cars on the grid. Silhouettes differ: a long nose, a stubby hatch, a winged
// coupe... so a rival is recognisable by shape as well as colour.
export const GRID = [
  { name: 'YOU', driver: 'You', body: '#12c2a0', trim: '#e8fff8', shape: 'coupe', number: 7, skill: 1.0, aggression: 0.5 },
  { name: 'VERA', driver: 'Vera Volt', body: '#e8452c', trim: '#ffd9d2', shape: 'wing', number: 3, skill: 0.985, aggression: 0.85 },
  { name: 'OTTO', driver: 'Otto Apex', body: '#f5b301', trim: '#3a2c00', shape: 'longnose', number: 12, skill: 0.965, aggression: 0.6 },
  { name: 'MIRA', driver: 'Mira Drift', body: '#7b5cff', trim: '#e6e0ff', shape: 'coupe', number: 21, skill: 0.975, aggression: 0.75 },
  { name: 'BRUNO', driver: 'Bruno Barge', body: '#3f8cff', trim: '#dceeff', shape: 'hatch', number: 44, skill: 0.945, aggression: 0.95 },
  { name: 'PIP', driver: 'Pip Parcel', body: '#ff7ab8', trim: '#fff0f7', shape: 'hatch', number: 9, skill: 0.925, aggression: 0.4 },
];

export const PALETTE = {
  grassLight: '#3f9e4d',
  grassDark: '#358a41',
  grassDeep: '#2c7438',
  tarmac: '#3c4148',
  tarmacEdge: '#4a5058',
  kerbRed: '#d93b30',
  kerbWhite: '#f2f2ee',
  lineWhite: '#f5f5f0',
  barrier: '#d8dde3',
  barrierPost: '#8d97a3',
  treeDark: '#1f6b33',
  treeLight: '#2f8f47',
  cone: '#ff7a1a',
  hudPanel: 'rgba(8, 16, 12, 0.72)',
  hudText: '#f4fff8',
  hudAccent: '#12c2a0',
  hudWarn: '#ffb02e',
};

// Kilometres per hour shown on the speedometer for one world unit per second.
export const SPEEDO_KMH = 0.62;
