// The race itself: grid, countdown lights, three laps, positions, lap timing and
// the finish. This module owns the state machine; rendering and input only read it.

import { FIELD_SIZE, GRID, RACE_LAPS, STEP } from './config.js';
import { aiControl } from './ai.js';
import { collideCars, makeCar, stepCar } from './car.js';
import { buildTrack, gridSlot } from './track.js';

export const PHASE_GRID = 'grid'; // cars placed, waiting for the lights
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.-';
  const rounded = Math.round(seconds * 10) / 10;
  const m = Math.floor(rounded / 60);
  const s = rounded - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function createRace() {
  const track = buildTrack();
  const cars = [];
  for (let slot = 0; slot < FIELD_SIZE; slot += 1) {
    cars.push(makeCar(GRID[slot], slot, gridSlot(track, slot)));
  }
  return {
    track,
    cars,
    player: cars[0],
    phase: PHASE_GRID,
    phaseTime: 0,
    raceTime: 0,
    lights: 0, // 0..3 red lights, then green
    banner: null, // { text, sub, until } centre-screen message
    events: [], // sound cues drained by the audio layer
    particles: [],
    shake: 0,
  };
}

export function startCountdown(race) {
  race.phase = PHASE_COUNTDOWN;
  race.phaseTime = 0;
  race.lights = 0;
  race.banner = null;
}

function rankCars(race) {
  const ordered = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  ordered.forEach((car, i) => { car.position = i + 1; });
  return ordered;
}

function spawnParticles(race, car, kind) {
  const backX = car.x - Math.cos(car.heading) * 14;
  const backY = car.y - Math.sin(car.heading) * 14;
  const count = kind === 'spark' ? 5 : 3;
  for (let i = 0; i < count; i += 1) {
    race.particles.push({
      x: backX + (Math.random() - 0.5) * 10,
      y: backY + (Math.random() - 0.5) * 10,
      vx: -car.vx * 0.25 + (Math.random() - 0.5) * 60,
      vy: -car.vy * 0.25 + (Math.random() - 0.5) * 60,
      life: 0.5 + Math.random() * 0.5,
      age: 0,
      kind,
    });
  }
  if (race.particles.length > 420) race.particles.splice(0, race.particles.length - 420);
}

/**
 * Advance the whole race by one fixed step. `playerControl` drives car 0 unless
 * `autopilot` (a function car->control) is given, which the screenshot scenes use.
 */
export function stepRace(race, playerControl, autopilot = null) {
  race.phaseTime += STEP;

  if (race.phase === PHASE_GRID) {
    if (race.phaseTime > 0.4) startCountdown(race);
    return;
  }
  if (race.phase === PHASE_COUNTDOWN) {
    const lit = Math.min(3, Math.floor(race.phaseTime / 0.65));
    if (lit !== race.lights) {
      race.lights = lit;
      if (lit > 0) race.events.push('beep');
    }
    if (race.phaseTime >= 2.35) {
      race.phase = PHASE_RACING;
      race.phaseTime = 0;
      race.events.push('go');
      race.banner = { text: 'GO!', sub: '', until: race.raceTime + 0.9 };
      for (const car of race.cars) car.lapStart = 0;
    }
    return;
  }
  if (race.phase !== PHASE_RACING && race.phase !== PHASE_FINISHED) return;

  race.raceTime += STEP;
  const leaderProgress = Math.max(...race.cars.map((c) => c.progress));

  for (const car of race.cars) {
    let control;
    if (car.finished) {
      control = aiControl(car, race.track, 0, car.slot * 1.7, race.raceTime);
      control.throttle *= 0.45;
    } else if (car === race.player && !autopilot) {
      control = playerControl;
    } else if (car === race.player && autopilot) {
      control = autopilot(car);
    } else {
      control = aiControl(car, race.track, leaderProgress - car.progress, car.slot * 1.7, race.raceTime);
    }
    const events = stepCar(car, race.track, control, STEP);
    if (events.scraped) {
      spawnParticles(race, car, 'spark');
      if (car === race.player) { race.shake = Math.min(7, race.shake + 2.4); race.events.push('scrape'); }
    }
    if (car.drifting) spawnParticles(race, car, 'smoke');
    else if (car.onGrass && Math.hypot(car.vx, car.vy) > 120) spawnParticles(race, car, 'dust');

    if (events.crossedLine && !car.finished) {
      const lapTime = race.raceTime - car.lapStart;
      if (car.lap >= 1 && lapTime > 5) {
        car.lastLapTime = lapTime;
        if (car.bestLapTime === null || lapTime < car.bestLapTime) car.bestLapTime = lapTime;
      }
      car.lapStart = race.raceTime;
      if (car.lap >= RACE_LAPS) {
        car.finished = true;
        car.finishTime = race.raceTime;
        car.lap = RACE_LAPS + 1; // so progress keeps counting past the line
        car.progress = RACE_LAPS * race.track.length + race.track.points[car.trackIndex].s;
        if (car === race.player) {
          race.phase = PHASE_FINISHED;
          race.events.push('finish');
        }
      } else {
        car.lap += 1;
        if (car === race.player) {
          race.events.push('lap');
          race.banner = car.lap === RACE_LAPS
            ? { text: 'FINAL LAP', sub: `Lap ${formatTime(car.lastLapTime)}`, until: race.raceTime + 2.2 }
            : { text: `LAP ${car.lap} / ${RACE_LAPS}`, sub: `Lap ${formatTime(car.lastLapTime)}`, until: race.raceTime + 2.2 };
        }
      }
    }
  }

  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      if (collideCars(race.cars[i], race.cars[j]) && (race.cars[i] === race.player || race.cars[j] === race.player)) {
        race.shake = Math.min(8, race.shake + 2);
        race.events.push('thud');
      }
    }
  }

  for (const p of race.particles) {
    p.age += STEP;
    p.x += p.vx * STEP;
    p.y += p.vy * STEP;
    p.vx *= 0.96;
    p.vy *= 0.96;
  }
  race.particles = race.particles.filter((p) => p.age < p.life);
  race.shake *= 0.88;
  rankCars(race);
}

/** Final classification once the player finishes (rivals get projected times). */
export function classification(race) {
  const ordered = rankCars(race);
  return ordered.map((car) => ({
    car,
    time: car.finished ? car.finishTime : race.raceTime + Math.max(0, (race.player.progress - car.progress)) / 260,
  }));
}
