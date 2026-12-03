// Screenshot scenes behind ?shot=grid|race|finish|results. Each scene plays the
// real simulation forward from the grid with the autopilot driving the player's
// car, so every frame is honest gameplay — same physics, same rivals, same HUD —
// and the same scene always stages the same moment.

import { STEP } from './config.js';
import { autopilotControl } from './ai.js';
import { PHASE_FINISHED, createRace, stepRace } from './race.js';
import { makeCamera, updateCamera } from './render.js';

const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false };

function runSeconds(race, seconds, autopilot) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepRace(race, IDLE, autopilot);
    if (race.phase === PHASE_FINISHED) break;
  }
}

function placeCar(race, car, index, lateral, speed) {
  const p = race.track.points[((index % race.track.count) + race.track.count) % race.track.count];
  car.x = p.x + p.nx * lateral;
  car.y = p.y + p.ny * lateral;
  car.heading = Math.atan2(p.ty, p.tx);
  car.trackIndex = ((index % race.track.count) + race.track.count) % race.track.count;
  car.lastS = p.s;
  car.vx = p.tx * speed;
  car.vy = p.ty * speed;
}

/**
 * Stage the named scene and return { race, camera } ready to render once.
 * - grid: lights lit on the start grid, finish line and whole field in frame
 * - race: lap two through the hairpin, pack bunched, kerbs and cones in frame
 * - finish: final lap, three cars sprinting for the chequered line
 * - results: the classification screen after the chequered flag
 */
export function stageShot(name) {
  const race = createRace();
  const autopilot = (car) => autopilotControl(car, race.track, race.raceTime);
  const camera = makeCamera();

  if (name === 'grid') {
    runSeconds(race, 1.55, null); // two red lights lit, field on the grid
    camera.x = race.player.x + 60;
    camera.y = race.player.y - 130;
    camera.zoom = 0.88;
    camera.snapped = true;
    return { race, camera };
  }
  if (name === 'finish') {
    // Run a real opening, then stage the run to the flag: the whole field on
    // the final lap, the player leading two rivals into the last metres.
    runSeconds(race, 24, autopilot);
    const count = race.track.count;
    const order = [0, -11, -19, -29, -40, -52];
    race.cars.forEach((car, i) => {
      car.lap = 3;
      car.checkpoints = 0b1111;
      car.finished = false;
      car.lapStart = race.raceTime - 18.6;
      car.bestLapTime = 19.1;
      placeCar(race, car, count - 30 + order[i], i % 2 === 0 ? -14 : 16, 395 - i * 9);
    });
    race.banner = { text: 'FINAL LAP', sub: 'Lap 0:19.1', until: race.raceTime + 2 };
    runSeconds(race, 0.42, autopilot);
    updateCamera(camera, race, 1);
    camera.zoom = 0.9;
    return { race, camera };
  }
  if (name === 'results') {
    runSeconds(race, 400, autopilot);
    updateCamera(camera, race, 1);
    return { race, camera };
  }
  // Default: race — drive until the player is deep into the hairpin on lap two,
  // where the kerbs, cones and the bunched pack tell the story.
  for (let i = 0; i < 120 * 90; i += 1) {
    stepRace(race, IDLE, autopilot);
    const s = race.track.points[race.player.trackIndex].s;
    if (race.raceTime > 21 && s > 2350 && s < 2950) break;
    if (race.phase === PHASE_FINISHED) break;
  }
  updateCamera(camera, race, 1);
  return { race, camera };
}
