// The five rivals. Each AI driver uses pure pursuit: aim at a point on the racing
// line a short distance ahead, brake for the tightest curvature in the braking
// zone, and keep a personal lateral offset so the field spreads across the road
// instead of queueing in single file. A gentle rubber band keeps the pack close:
// drivers far behind find a little extra pace, the leader eases off a touch, so a
// whole race stays a race. A spun car reverses out and rejoins instead of sitting
// on the racing line.

import { CAR, TRACK } from './config.js';
import { carSpeed } from './car.js';
import { pointAhead, worstCurveAhead } from './track.js';

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

function angleWrap(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

/** Cornering speed the tyres can hold at this curvature, in world units/second. */
export function cornerSpeed(curvature) {
  if (curvature < 0.0004) return CAR.topSpeed;
  // v = sqrt(lateral grip / curvature): a hairpin (curvature ~0.008) holds ~215,
  // a fast sweep (curvature ~0.0017) holds the top speed.
  return clamp(Math.sqrt(380 / (curvature * 1.25)), 85, CAR.topSpeed);
}

/**
 * Shared driving brain for rivals and the screenshot autopilot. `pace` scales the
 * cornering speeds (1 = flat out), `lineOffset` shifts the aim point sideways.
 */
function driveToward(car, track, pace, lineOffset) {
  const speed = carSpeed(car);
  const spacing = track.length / track.count;
  const lookaheadDist = 55 + speed * 0.5;
  const lookahead = Math.max(6, Math.round(lookaheadDist / spacing));
  const target = pointAhead(track, car.trackIndex, lookahead, lineOffset);
  const wanted = Math.atan2(target.y - car.y, target.x - car.x);
  const angleErr = angleWrap(wanted - car.heading);

  // Facing the wrong way after a spin: reverse and swing the nose back round.
  if (Math.abs(angleErr) > 1.9) {
    return { steer: -Math.sign(angleErr), throttle: 0, brake: 1, handbrake: false };
  }

  const steer = clamp(angleErr * 2.1, -1, 1);
  const brakeZone = Math.round((70 + speed * 0.85) / spacing);
  const curve = worstCurveAhead(track, car.trackIndex, brakeZone);
  let targetSpeed = cornerSpeed(curve) * pace;
  if (Math.abs(angleErr) > 0.85) targetSpeed = Math.min(targetSpeed, 130);

  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed + 18 ? clamp((speed - targetSpeed) / 90, 0.3, 1) : 0;
  return { steer, throttle, brake, handbrake: false };
}

/**
 * Decide one AI car's controls for this step. `gapToLeader` is world units of race
 * progress behind the leader (0 for the leader); `seedPhase` is a per-driver
 * constant that desynchronises their line choices.
 */
export function aiControl(car, track, gapToLeader, seedPhase, time) {
  const wander = Math.sin(time * 0.3 + seedPhase * 7.3) * 12;
  const lineOffset = clamp(
    wander + (car.spec.aggression - 0.6) * 20,
    -TRACK.roadHalfWidth * 0.5,
    TRACK.roadHalfWidth * 0.5,
  );
  // Rubber band: +-7% pace across a 900-unit gap keeps the field together.
  const band = clamp(gapToLeader / 900, 0, 1) * 0.07;
  const pace = car.spec.skill * (gapToLeader > 40 ? 1 + band : 0.985);
  return driveToward(car, track, pace, lineOffset);
}

/**
 * The screenshot autopilot: the same brain as the rivals but driving the player's
 * car at full skill on the centre line, so staged frames are honest mid-race action.
 */
export function autopilotControl(car, track, time) {
  return driveToward(car, track, 1.0, Math.sin(time * 0.45) * 6);
}
