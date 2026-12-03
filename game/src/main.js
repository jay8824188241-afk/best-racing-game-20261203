// Neon Ridge GP — boot and main loop. A fixed-step simulation (120 Hz) decoupled
// from the display refresh, so the car feels identical on any monitor. With a
// ?shot= query the page instead stages one deterministic screenshot scene and
// renders a single frame.

import { STEP } from './config.js';
import { createAudio } from './audio.js';
import { carSpeed } from './car.js';
import { createInput } from './input.js';
import { PHASE_FINISHED, PHASE_RACING, createRace, stepRace } from './race.js';
import { makeCamera, render, updateCamera } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

if (shot) {
  canvas.width = 1280;
  canvas.height = 720;
  const { race, camera } = stageShot(shot);
  render(ctx, canvas, race, camera);
  statusEl.textContent = `Neon Ridge GP screenshot scene: ${shot}`;
} else {
  const input = createInput(canvas);
  const audio = createAudio();
  let race = createRace();
  let camera = makeCamera();
  let paused = false;
  let accumulator = 0;
  let lastTime = performance.now();
  let announcedPhase = '';

  function announce() {
    const p = race.player;
    const text = race.phase === PHASE_FINISHED
      ? `Race finished. You placed P${p.position}. Press R to race again.`
      : `Lap ${p.lap} of 3, position ${p.position ?? 1} of ${race.cars.length}.`;
    if (text !== announcedPhase) {
      announcedPhase = text;
      statusEl.textContent = text;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - lastTime) / 1000;
    lastTime = now;
    if (dt > 0.25) dt = 0.25;

    const flags = input.consumeFlags();
    if (flags.any) audio.unlock();
    if (flags.pause) paused = !paused;
    if (flags.restart || (race.phase === PHASE_FINISHED && flags.any)) {
      race = createRace();
      camera = makeCamera();
      paused = false;
    }

    if (!paused) {
      const scale = (canvas.height / 720) * camera.zoom;
      const carScreenX = canvas.width / 2 + (race.player.x - camera.x) * scale;
      const carScreenY = canvas.height / 2 + (race.player.y - camera.y) * scale;
      const control = input.poll(carScreenX / (window.devicePixelRatio || 1), carScreenY / (window.devicePixelRatio || 1));
      accumulator += dt;
      let guard = 0;
      while (accumulator >= STEP && guard < 40) {
        stepRace(race, control);
        accumulator -= STEP;
        guard += 1;
      }
      updateCamera(camera, race, dt);
      for (const name of race.events.splice(0)) audio.play(name);
      audio.engine(
        Math.min(1, carSpeed(race.player) / 470),
        control.throttle,
        race.player.drifting,
        race.phase === PHASE_RACING,
      );
      announce();
    }

    render(ctx, canvas, race, camera);
    if (paused) {
      ctx.fillStyle = 'rgba(4,10,7,0.5)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#f4fff8';
      ctx.textAlign = 'center';
      ctx.font = '900 44px system-ui, sans-serif';
      ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
      ctx.font = '600 17px system-ui, sans-serif';
      ctx.fillText('Press P to resume', canvas.width / 2, canvas.height / 2 + 36);
    }
  }
  requestAnimationFrame(frame);
}
