// The Ridge circuit: a closed Catmull-Rom loop through hand-placed control points.
// The shape is the track's identity — a fast downhill sweep, a tight hairpin at the
// far end, an S-bend through the trees, and a long final corner onto the start
// straight. Everything that needs track geometry (physics, AI, rendering, lap
// timing) reads the sampled centreline built here.

import { TRACK } from './config.js';

// Control points in world units, clockwise from the start straight (bottom edge).
const CONTROL_POINTS = [
  [0, 620], [430, 600], [800, 510], [1010, 310], [1030, 30], [900, -190],
  [660, -270], [430, -210], [280, -300], [150, -480], [170, -640], [-40, -700],
  [-330, -670], [-580, -520], [-540, -270], [-780, -70], [-790, 220],
  [-550, 420], [-300, 540],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline: points, tangents, curvature and arc lengths. */
export function buildTrack() {
  const points = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL_POINTS[(i + n - 1) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let j = 0; j < TRACK.samplesPerSpan; j += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / TRACK.samplesPerSpan);
      points.push({ x, y });
    }
  }
  const count = points.length;
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % count];
    const prev = points[(i + count - 1) % count];
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
    const tx = b.x - prev.x;
    const ty = b.y - prev.y;
    const m = Math.hypot(tx, ty) || 1;
    a.tx = tx / m;
    a.ty = ty / m;
    a.nx = -a.ty;
    a.ny = a.tx;
  }
  // Curvature: heading change per unit length, smoothed over a short window so the
  // AI braking points and the kerb painting agree about where the corners are.
  for (let i = 0; i < count; i += 1) {
    const a = points[(i + count - 6) % count];
    const b = points[(i + 6) % count];
    const cross = a.tx * b.ty - a.ty * b.tx;
    const dot = a.tx * b.tx + a.ty * b.ty;
    points[i].curve = Math.atan2(cross, dot) / Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
  }
  return { points, count, length };
}

/** Index of the centreline sample nearest to (x, y), searching around a hint first. */
export function nearestIndex(track, x, y, hint) {
  const { points, count } = track;
  let best = hint ?? 0;
  let bestDist = Infinity;
  const window = hint === undefined ? count : 40;
  for (let k = -window; k <= window; k += 1) {
    const i = ((best + k) % count + count) % count;
    const dx = points[i].x - x;
    const dy = points[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return best;
}

/** Signed lateral offset from the centreline: positive is left of travel. */
export function lateralOffset(track, index, x, y) {
  const p = track.points[index];
  return (x - p.x) * p.nx + (y - p.y) * p.ny;
}

/** A point on the centreline `ahead` samples past `index`, shifted sideways. */
export function pointAhead(track, index, ahead, lateral = 0) {
  const p = track.points[((index + ahead) % track.count + track.count) % track.count];
  return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral };
}

/** The tightest curvature within the next `ahead` samples — the AI's brake cue. */
export function worstCurveAhead(track, index, ahead) {
  let worst = 0;
  for (let k = 0; k <= ahead; k += 3) {
    const c = Math.abs(track.points[(index + k) % track.count].curve);
    if (c > worst) worst = c;
  }
  return worst;
}

/** Start-grid slot: two columns behind the line, staggered like a real grid. */
export function gridSlot(track, slot) {
  const back = 26 + Math.floor(slot / 2) * 44;
  const side = slot % 2 === 0 ? -24 : 24;
  const index = ((track.count - Math.round(back / (track.length / track.count))) % track.count + track.count) % track.count;
  const p = track.points[index];
  return {
    x: p.x + p.nx * side,
    y: p.y + p.ny * side,
    heading: Math.atan2(p.ty, p.tx),
    index,
  };
}
