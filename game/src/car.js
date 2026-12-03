// One car, one physics step. The player and every AI rival run through this same
// code; only the control input differs. The model is arcade but honest: velocity is
// split into forward and sideways parts, sideways velocity bleeds off through tyre
// grip, and the handbrake drops that grip so the car drifts. Grass drags and
// scrubs speed, the barrier scrapes and bounces.

import { CAR, TRACK } from './config.js';
import { lateralOffset, nearestIndex } from './track.js';

export function makeCar(spec, slot, grid) {
  return {
    spec,
    slot,
    x: grid.x,
    y: grid.y,
    heading: grid.heading,
    vx: 0,
    vy: 0,
    trackIndex: grid.index,
    lateral: 0,
    onGrass: false,
    drifting: false,
    scraping: false,
    steerVisual: 0,
    lap: 1,
    checkpoints: 0, // quarter-track checkpoints passed this lap (bitmask)
    progress: -slot * 2, // total race distance, for ranking
    lapStart: 0,
    lastLapTime: null,
    bestLapTime: null,
    finished: false,
    finishTime: null,
    skid: [],
  };
}

export function carSpeed(car) {
  return Math.hypot(car.vx, car.vy);
}

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

/**
 * Advance one car by dt. `control` is { steer: -1..1, throttle: 0..1, brake: 0..1,
 * handbrake: bool }. Returns event flags the race layer may care about.
 */
export function stepCar(car, track, control, dt) {
  const events = { crossedLine: false, scraped: false, checkpoint: false };
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const rx = -fy;
  const ry = fx;
  let forward = car.vx * fx + car.vy * fy;
  let side = car.vx * rx + car.vy * ry;

  car.trackIndex = nearestIndex(track, car.x, car.y, car.trackIndex);
  car.lateral = lateralOffset(track, car.trackIndex, car.x, car.y);
  car.onGrass = Math.abs(car.lateral) > TRACK.roadHalfWidth + TRACK.kerbWidth * 0.4;

  const topSpeed = car.onGrass ? CAR.grassTopSpeed : CAR.topSpeed * (car.spec.skill ?? 1);
  if (control.throttle > 0) {
    const headroom = clamp(1 - forward / topSpeed, 0, 1);
    forward += CAR.engineAccel * control.throttle * (0.5 + 0.5 * headroom) * dt;
  }
  if (control.brake > 0) {
    if (forward > 4) forward -= CAR.brakeAccel * control.brake * dt;
    else forward = Math.max(-CAR.reverseTopSpeed, forward - CAR.engineAccel * 0.55 * control.brake * dt);
  }
  const dragCoeff = car.onGrass ? 1.5 : 0.22;
  forward -= forward * dragCoeff * dt * Math.abs(forward) / CAR.topSpeed;
  forward -= forward * (car.onGrass ? 0.6 : 0.05) * dt;

  const grip = control.handbrake ? CAR.driftGrip : car.onGrass ? CAR.grassGrip : CAR.grip;
  side -= side * Math.min(1, grip * dt);
  car.drifting = Math.abs(side) > 55 && Math.abs(forward) > 90;

  const speedFrac = clamp(Math.abs(forward) / CAR.topSpeed, 0, 1);
  // Smooth the steering input toward its target so binary keyboard taps build
  // lock progressively instead of snapping the nose sideways.
  car.steerInput = (car.steerInput ?? 0) + (control.steer - (car.steerInput ?? 0)) * Math.min(1, dt * 7.5);
  // Keep some steering bite at crawl speed so a car nosed into the barrier can
  // always turn away instead of grinding to a halt against it.
  const crawl = control.throttle > 0 || control.brake > 0 ? 0.3 : 0;
  const authority = (1 - CAR.steerSpeedFalloff * speedFrac) * clamp(Math.abs(forward) / 55, crawl, 1);
  const turnRaw = car.steerInput * CAR.steerRate * authority * (control.handbrake ? 1.35 : 1);
  // Tyre limit: the nose cannot rotate faster than the velocity can follow, or
  // the car spins instead of turning. The handbrake loosens the limit (drift).
  const turnCap = (control.handbrake ? 1500 : 980) / Math.max(Math.abs(forward), 70);
  const turn = clamp(turnRaw, -turnCap, turnCap);
  car.heading += turn * dt * (forward < 0 ? -1 : 1);
  car.steerVisual += (control.steer - car.steerVisual) * Math.min(1, dt * 10);

  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  car.vx = nfx * forward + (-nfy) * side;
  car.vy = nfy * forward + nfx * side;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Barrier: a hard edge at the run-off limit. Scrape along it, lose speed, spark.
  car.trackIndex = nearestIndex(track, car.x, car.y, car.trackIndex);
  car.lateral = lateralOffset(track, car.trackIndex, car.x, car.y);
  const limit = TRACK.roadHalfWidth + TRACK.kerbWidth + TRACK.wallGap;
  car.scraping = false;
  if (Math.abs(car.lateral) > limit) {
    const p = track.points[car.trackIndex];
    const sign = Math.sign(car.lateral);
    car.x = p.x + p.nx * sign * limit;
    car.y = p.y + p.ny * sign * limit;
    const into = car.vx * p.nx * sign + car.vy * p.ny * sign;
    if (into > 0) {
      car.vx -= p.nx * sign * into * 1.55;
      car.vy -= p.ny * sign * into * 1.55;
    }
    car.vx *= 0.78;
    car.vy *= 0.78;
    // Slide along the barrier: ease the nose toward the direction of travel so
    // a scrape costs speed but never wedges the car pointing at the wall.
    const tangentAngle = Math.atan2(p.ty, p.tx);
    let diff = tangentAngle - car.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    car.heading += diff * Math.min(1, dt * 2.2);
    car.scraping = true;
    events.scraped = true;
  }

  // Race progress: arc length along the centreline plus whole laps, with quarter
  // checkpoints so cutting across the infield never counts as a lap.
  const s = track.points[car.trackIndex].s;
  const quarter = Math.floor((s / track.length) * 4) % 4;
  const bit = 1 << quarter;
  if (!(car.checkpoints & bit)) {
    car.checkpoints |= bit;
    events.checkpoint = true;
  }
  const prevS = car.lastS ?? s;
  if (prevS > track.length * 0.82 && s < track.length * 0.18 && car.checkpoints === 0b1111) {
    events.crossedLine = true;
    car.checkpoints = 0b0001;
  }
  car.lastS = s;
  car.progress = (car.lap - 1) * track.length + s;

  if (car.drifting || car.scraping) {
    car.skid.push({ x: car.x, y: car.y, heading: car.heading, age: 0 });
    if (car.skid.length > 220) car.skid.shift();
  }
  return events;
}

/** Simple circle collision between two cars: push apart and trade a little speed. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = CAR.length * 0.82;
  if (dist === 0 || dist >= minDist) return false;
  const push = (minDist - dist) / 2;
  const ux = dx / dist;
  const uy = dy / dist;
  a.x -= ux * push;
  a.y -= uy * push;
  b.x += ux * push;
  b.y += uy * push;
  const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
  if (rel < 0) {
    a.vx += ux * rel * 0.45;
    a.vy += uy * rel * 0.45;
    b.vx -= ux * rel * 0.45;
    b.vy -= uy * rel * 0.45;
  }
  return true;
}
