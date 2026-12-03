// Driver input: keyboard (arrows or WASD), mouse steering, and touch buttons.
// Everything funnels into one control object the physics reads each step:
// { steer, throttle, brake, handbrake }. Discrete keys (restart, pause) are
// exposed as one-shot flags the main loop consumes.

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    control: { steer: 0, throttle: 0, brake: 0, handbrake: false },
    restartPressed: false,
    pausePressed: false,
    anyPressed: false,
    mouse: { down: false, x: 0, y: 0 },
    touch: { left: false, right: false, gas: false, brake: false },
  };

  const down = (event) => {
    keys.add(event.code);
    input.anyPressed = true;
    if (event.code === 'KeyR') input.restartPressed = true;
    if (event.code === 'KeyP' || event.code === 'Escape') input.pausePressed = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  };
  const up = (event) => keys.delete(event.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    input.mouse.down = true;
    input.mouse.x = event.clientX;
    input.mouse.y = event.clientY;
    input.anyPressed = true;
  });
  canvas.addEventListener('pointermove', (event) => {
    input.mouse.x = event.clientX;
    input.mouse.y = event.clientY;
  });
  window.addEventListener('pointerup', () => { input.mouse.down = false; });

  const bindTouch = (id, field) => {
    const el = document.getElementById(id);
    if (!el) return;
    const on = (event) => { event.preventDefault(); input.touch[field] = true; input.anyPressed = true; };
    const off = (event) => { event.preventDefault(); input.touch[field] = false; };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('pointercancel', off);
  };
  bindTouch('btn-left', 'left');
  bindTouch('btn-right', 'right');
  bindTouch('btn-gas', 'gas');
  bindTouch('btn-brake', 'brake');
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
    document.body.classList.add('touch');
  }

  /** Fold every device into the control object. Call once per frame. */
  input.poll = (carScreenX, carScreenY) => {
    let steer = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA') || input.touch.left) steer -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD') || input.touch.right) steer += 1;
    // Mouse: while held, steer toward the pointer's side of the car and drive.
    if (input.mouse.down && steer === 0 && carScreenX !== undefined) {
      const dx = input.mouse.x - carScreenX;
      steer = Math.max(-1, Math.min(1, dx / 140));
    }
    const throttle = (keys.has('ArrowUp') || keys.has('KeyW') || input.touch.gas || input.mouse.down) ? 1 : 0;
    const brake = (keys.has('ArrowDown') || keys.has('KeyS') || input.touch.brake) ? 1 : 0;
    input.control = {
      steer,
      throttle: brake > 0 ? 0 : throttle,
      brake,
      handbrake: keys.has('Space'),
    };
    return input.control;
  };

  input.consumeFlags = () => {
    const flags = { restart: input.restartPressed, pause: input.pausePressed, any: input.anyPressed };
    input.restartPressed = false;
    input.pausePressed = false;
    input.anyPressed = false;
    return flags;
  };

  return input;
}
