// Everything the player sees: the Ridge circuit from a chasing top-down camera,
// six cars told apart by silhouette, skid marks and drift smoke so speed reads
// without sound, and a HUD that stays off the road — lap and position top-left,
// minimap top-right, speedometer bottom-right.

import { CAR, PALETTE, RACE_LAPS, SPEEDO_KMH, TRACK } from './config.js';
import { carSpeed } from './car.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_GRID, classification, formatTime } from './race.js';

const VIEW = { width: 1280, height: 720 };

export function makeCamera() {
  return { x: 0, y: 0, zoom: 1.05, snapped: false };
}

export function updateCamera(camera, race, dt) {
  const car = race.player;
  const look = 90;
  const tx = car.x + Math.cos(car.heading) * look + car.vx * 0.22;
  const ty = car.y + Math.sin(car.heading) * look + car.vy * 0.22;
  if (!camera.snapped) {
    camera.x = tx; camera.y = ty; camera.snapped = true;
  } else {
    const k = Math.min(1, dt * 4.5);
    camera.x += (tx - camera.x) * k;
    camera.y += (ty - camera.y) * k;
  }
  const speed = carSpeed(car);
  const targetZoom = 1.12 - Math.min(0.3, speed / 1600);
  camera.zoom += (targetZoom - camera.zoom) * Math.min(1, dt * 2);
}

function worldToScreen(camera, canvas, x, y) {
  const scale = (canvas.height / VIEW.height) * camera.zoom;
  return [
    canvas.width / 2 + (x - camera.x) * scale,
    canvas.height / 2 + (y - camera.y) * scale,
    scale,
  ];
}

function drawGrass(ctx, camera, canvas) {
  const [, , scale] = worldToScreen(camera, canvas, 0, 0);
  ctx.fillStyle = PALETTE.grassDark;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Mowing stripes in world space so the ground itself shows the car moving.
  const stripe = 90;
  const left = camera.x - canvas.width / 2 / scale - stripe;
  const right = camera.x + canvas.width / 2 / scale + stripe;
  const top = camera.y - canvas.height / 2 / scale - stripe;
  const bottom = camera.y + canvas.height / 2 / scale + stripe;
  ctx.fillStyle = PALETTE.grassLight;
  for (let wx = Math.floor(left / stripe) * stripe; wx < right; wx += stripe * 2) {
    const [sx] = worldToScreen(camera, canvas, wx, 0);
    ctx.fillRect(sx, 0, stripe * scale, canvas.height);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.05)';
  for (let wy = Math.floor(top / stripe) * stripe; wy < bottom; wy += stripe * 2) {
    const [, sy] = worldToScreen(camera, canvas, 0, wy);
    ctx.fillRect(0, sy, canvas.width, stripe * scale * 0.5);
  }
}

function roadPath(ctx, camera, canvas, track, offsetA, offsetB) {
  const { points, count } = track;
  ctx.beginPath();
  for (let i = 0; i <= count; i += 1) {
    const p = points[i % count];
    const [sx, sy] = worldToScreen(camera, canvas, p.x + p.nx * offsetA, p.y + p.ny * offsetA);
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  }
  for (let i = count; i >= 0; i -= 1) {
    const p = points[i % count];
    const [sx, sy] = worldToScreen(camera, canvas, p.x + p.nx * offsetB, p.y + p.ny * offsetB);
    ctx.lineTo(sx, sy);
  }
  ctx.closePath();
}

function drawTrack(ctx, camera, canvas, track) {
  const half = TRACK.roadHalfWidth;
  const kerb = half + TRACK.kerbWidth;
  const [, , scale] = worldToScreen(camera, canvas, 0, 0);

  // Run-off apron and barrier shadow.
  roadPath(ctx, camera, canvas, track, kerb + TRACK.wallGap + 6, -(kerb + TRACK.wallGap + 6));
  ctx.fillStyle = PALETTE.grassDeep;
  ctx.fill();

  // Kerbs: red/white blocks painted where the road actually bends.
  const { points, count } = track;
  for (let i = 0; i < count; i += 2) {
    const p = points[i];
    if (Math.abs(p.curve) < 0.0016) continue;
    const side = p.curve > 0 ? 1 : -1;
    const q = points[(i + 2) % count];
    ctx.fillStyle = (Math.floor(i / 4) % 2 === 0) ? PALETTE.kerbRed : PALETTE.kerbWhite;
    ctx.beginPath();
    const corners = [
      [p.x + p.nx * side * half, p.y + p.ny * side * half],
      [p.x + p.nx * side * kerb, p.y + p.ny * side * kerb],
      [q.x + q.nx * side * kerb, q.y + q.ny * side * kerb],
      [q.x + q.nx * side * half, q.y + q.ny * side * half],
    ];
    corners.forEach(([wx, wy], k) => {
      const [sx, sy] = worldToScreen(camera, canvas, wx, wy);
      if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.fill();
  }

  roadPath(ctx, camera, canvas, track, half, -half);
  ctx.fillStyle = PALETTE.tarmac;
  ctx.fill();

  // Edge lines.
  ctx.lineWidth = Math.max(2, 3 * scale);
  ctx.strokeStyle = PALETTE.lineWhite;
  for (const off of [half - 2, -(half - 2)]) {
    ctx.beginPath();
    for (let i = 0; i <= count; i += 1) {
      const p = points[i % count];
      const [sx, sy] = worldToScreen(camera, canvas, p.x + p.nx * off, p.y + p.ny * off);
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  }

  // Centre dashes.
  ctx.strokeStyle = 'rgba(245,245,240,0.35)';
  ctx.lineWidth = Math.max(1.5, 2.4 * scale);
  ctx.setLineDash([14 * scale, 18 * scale]);
  ctx.beginPath();
  for (let i = 0; i <= count; i += 1) {
    const p = points[i % count];
    const [sx, sy] = worldToScreen(camera, canvas, p.x, p.y);
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  drawFinishLine(ctx, camera, canvas, track);
  drawBarriers(ctx, camera, canvas, track);
  drawScenery(ctx, camera, canvas, track);
}

function drawFinishLine(ctx, camera, canvas, track) {
  const p = track.points[0];
  const half = TRACK.roadHalfWidth;
  const rows = 3;
  const cols = 10;
  const depth = 16;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111318' : '#f5f5f0';
      const latA = -half + (c / cols) * half * 2;
      const latB = -half + ((c + 1) / cols) * half * 2;
      const alongA = (r / rows) * depth - depth / 2;
      const alongB = ((r + 1) / rows) * depth - depth / 2;
      ctx.beginPath();
      const corners = [
        [p.x + p.nx * latA + p.tx * alongA, p.y + p.ny * latA + p.ty * alongA],
        [p.x + p.nx * latB + p.tx * alongA, p.y + p.ny * latB + p.ty * alongA],
        [p.x + p.nx * latB + p.tx * alongB, p.y + p.ny * latB + p.ty * alongB],
        [p.x + p.nx * latA + p.tx * alongB, p.y + p.ny * latA + p.ty * alongB],
      ];
      corners.forEach(([wx, wy], k) => {
        const [sx, sy] = worldToScreen(camera, canvas, wx, wy);
        if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fill();
    }
  }
  // Gantry posts either side of the line.
  const [, , scale] = worldToScreen(camera, canvas, 0, 0);
  ctx.fillStyle = '#22262d';
  for (const side of [-1, 1]) {
    const [sx, sy] = worldToScreen(camera, canvas, p.x + p.nx * side * (half + 16), p.y + p.ny * side * (half + 16));
    ctx.beginPath();
    ctx.arc(sx, sy, 7 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBarriers(ctx, camera, canvas, track) {
  const limit = TRACK.roadHalfWidth + TRACK.kerbWidth + TRACK.wallGap;
  const { points, count } = track;
  const [, , scale] = worldToScreen(camera, canvas, 0, 0);
  for (const side of [1, -1]) {
    ctx.beginPath();
    for (let i = 0; i <= count; i += 1) {
      const p = points[i % count];
      const [sx, sy] = worldToScreen(camera, canvas, p.x + p.nx * side * limit, p.y + p.ny * side * limit);
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = PALETTE.barrier;
    ctx.lineWidth = Math.max(3, 5 * scale);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.barrierPost;
    ctx.lineWidth = Math.max(1, 1.6 * scale);
    ctx.stroke();
  }
}

function seededRandom(seed) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

function drawScenery(ctx, camera, canvas, track) {
  const rand = seededRandom(20261203);
  const [, , scale] = worldToScreen(camera, canvas, 0, 0);
  const { points, count } = track;
  // Trees planted off the racing surface, denser through the S-bend infield.
  for (let i = 0; i < 130; i += 1) {
    const idx = Math.floor(rand() * count);
    const p = points[idx];
    const side = rand() > 0.5 ? 1 : -1;
    const dist = TRACK.roadHalfWidth + TRACK.wallGap + 60 + rand() * 340;
    const wx = p.x + p.nx * side * dist + (rand() - 0.5) * 60;
    const wy = p.y + p.ny * side * dist + (rand() - 0.5) * 60;
    const [sx, sy] = worldToScreen(camera, canvas, wx, wy);
    if (sx < -60 || sy < -60 || sx > canvas.width + 60 || sy > canvas.height + 60) continue;
    const r = (13 + rand() * 12) * scale;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.arc(sx + 3 * scale, sy + 4 * scale, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.treeDark;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.treeLight;
    ctx.beginPath(); ctx.arc(sx - r * 0.25, sy - r * 0.25, r * 0.62, 0, Math.PI * 2); ctx.fill();
  }
  // Cones marking the hairpin apex.
  for (let i = 0; i < count; i += 6) {
    const p = points[i];
    if (Math.abs(p.curve) < 0.0042) continue;
    const side = p.curve > 0 ? 1 : -1;
    const [sx, sy] = worldToScreen(camera, canvas, p.x + p.nx * side * (TRACK.roadHalfWidth + 6), p.y + p.ny * side * (TRACK.roadHalfWidth + 6));
    if (sx < -30 || sy < -30 || sx > canvas.width + 30 || sy > canvas.height + 30) continue;
    ctx.fillStyle = PALETTE.cone;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 6 * scale);
    ctx.lineTo(sx - 5 * scale, sy + 5 * scale);
    ctx.lineTo(sx + 5 * scale, sy + 5 * scale);
    ctx.closePath();
    ctx.fill();
  }
}

function drawSkids(ctx, camera, canvas, race) {
  const [, , scale] = worldToScreen(camera, canvas, 0, 0);
  ctx.fillStyle = 'rgba(18,18,20,0.4)';
  for (const car of race.cars) {
    for (const mark of car.skid) {
      const [sx, sy] = worldToScreen(camera, canvas, mark.x, mark.y);
      if (sx < -20 || sy < -20 || sx > canvas.width + 20 || sy > canvas.height + 20) continue;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(mark.heading);
      ctx.fillRect(-7 * scale, -6 * scale, 5 * scale, 3 * scale);
      ctx.fillRect(-7 * scale, 3 * scale, 5 * scale, 3 * scale);
      ctx.restore();
    }
  }
}

function drawParticles(ctx, camera, canvas, race) {
  const [, , scale] = worldToScreen(camera, canvas, 0, 0);
  for (const p of race.particles) {
    const [sx, sy] = worldToScreen(camera, canvas, p.x, p.y);
    const fade = 1 - p.age / p.life;
    if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255,190,60,${0.9 * fade})`;
      ctx.fillRect(sx - 2 * scale, sy - 2 * scale, 4 * scale, 4 * scale);
    } else if (p.kind === 'dust') {
      ctx.fillStyle = `rgba(150,120,70,${0.4 * fade})`;
      ctx.beginPath(); ctx.arc(sx, sy, (5 + p.age * 14) * scale, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = `rgba(230,235,240,${0.45 * fade})`;
      ctx.beginPath(); ctx.arc(sx, sy, (4 + p.age * 16) * scale, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawCarShape(ctx, car, scale) {
  const L = CAR.length * scale;
  const W = CAR.width * scale;
  const { body, trim, shape } = car.spec;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(2 * scale, 3 * scale, L * 0.52, W * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wheels, front pair turned with the steering.
  ctx.fillStyle = '#14161a';
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    ctx.fillRect(-4.5 * scale, -2.6 * scale, 9 * scale, 5.2 * scale);
    ctx.restore();
  };
  wheel(L * 0.32, -W * 0.52, car.steerVisual * 0.45);
  wheel(L * 0.32, W * 0.52, car.steerVisual * 0.45);
  wheel(-L * 0.34, -W * 0.52, 0);
  wheel(-L * 0.34, W * 0.52, 0);

  // Body silhouette per shape.
  ctx.fillStyle = body;
  ctx.beginPath();
  if (shape === 'longnose') {
    ctx.moveTo(L * 0.58, 0);
    ctx.lineTo(L * 0.3, -W * 0.42);
    ctx.lineTo(-L * 0.1, -W * 0.5);
    ctx.lineTo(-L * 0.5, -W * 0.44);
    ctx.lineTo(-L * 0.5, W * 0.44);
    ctx.lineTo(-L * 0.1, W * 0.5);
    ctx.lineTo(L * 0.3, W * 0.42);
  } else if (shape === 'hatch') {
    ctx.moveTo(L * 0.42, -W * 0.3);
    ctx.lineTo(L * 0.5, 0);
    ctx.lineTo(L * 0.42, W * 0.3);
    ctx.lineTo(-L * 0.42, W * 0.5);
    ctx.lineTo(-L * 0.48, 0);
    ctx.lineTo(-L * 0.42, -W * 0.5);
  } else {
    ctx.moveTo(L * 0.52, 0);
    ctx.lineTo(L * 0.34, -W * 0.4);
    ctx.lineTo(-L * 0.2, -W * 0.5);
    ctx.lineTo(-L * 0.5, -W * 0.36);
    ctx.lineTo(-L * 0.5, W * 0.36);
    ctx.lineTo(-L * 0.2, W * 0.5);
    ctx.lineTo(L * 0.34, W * 0.4);
  }
  ctx.closePath();
  ctx.fill();

  if (shape === 'wing') {
    ctx.fillStyle = trim;
    ctx.fillRect(-L * 0.56, -W * 0.62, 5 * scale, W * 1.24);
  }
  // Cabin and racing stripe.
  ctx.fillStyle = 'rgba(16,24,32,0.88)';
  ctx.beginPath();
  ctx.ellipse(-L * 0.02, 0, L * 0.2, W * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.fillRect(-L * 0.48, -1.8 * scale, L * 0.96, 3.6 * scale);
  // Number roundel.
  ctx.fillStyle = '#f5f5f0';
  ctx.beginPath(); ctx.arc(-L * 0.28, 0, 5.4 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#14161a';
  ctx.font = `700 ${Math.max(7, 8 * scale)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.spec.number), -L * 0.28, 0.5 * scale);
}

function drawCars(ctx, camera, canvas, race) {
  const [, , scale] = worldToScreen(camera, canvas, 0, 0);
  const ordered = [...race.cars].sort((a, b) => a.y - b.y);
  for (const car of ordered) {
    const [sx, sy] = worldToScreen(camera, canvas, car.x, car.y);
    if (sx < -90 || sy < -90 || sx > canvas.width + 90 || sy > canvas.height + 90) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(car.heading);
    drawCarShape(ctx, car, scale);
    ctx.restore();
    if (car === race.player) {
      ctx.fillStyle = PALETTE.hudAccent;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 30 * scale);
      ctx.lineTo(sx - 7 * scale, sy - 42 * scale);
      ctx.lineTo(sx + 7 * scale, sy - 42 * scale);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.stroke();
}

function drawMinimap(ctx, canvas, race) {
  const w = 216;
  const h = 156;
  const x = canvas.width - w - 16;
  const y = 16;
  panel(ctx, x, y, w, h);
  const { points, count } = race.track;
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const pad = 14;
  const sx = (w - pad * 2) / (maxX - minX);
  const sy = (h - pad * 2) / (maxY - minY);
  const s = Math.min(sx, sy);
  const ox = x + (w - (maxX - minX) * s) / 2;
  const oy = y + (h - (maxY - minY) * s) / 2;
  ctx.beginPath();
  for (let i = 0; i <= count; i += 1) {
    const p = points[i % count];
    const px = ox + (p.x - minX) * s;
    const py = oy + (p.y - minY) * s;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = 'rgba(245,245,240,0.85)';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Finish tick on the minimap.
  const f = points[0];
  ctx.fillStyle = '#111318';
  ctx.fillRect(ox + (f.x - minX) * s - 4, oy + (f.y - minY) * s - 4, 8, 8);
  ctx.fillStyle = '#f5f5f0';
  ctx.fillRect(ox + (f.x - minX) * s - 4, oy + (f.y - minY) * s - 4, 4, 4);
  ctx.fillRect(ox + (f.x - minX) * s, oy + (f.y - minY) * s, 4, 4);
  for (const car of race.cars) {
    ctx.fillStyle = car.spec.body;
    ctx.strokeStyle = '#0b1410';
    ctx.beginPath();
    ctx.arc(ox + (car.x - minX) * s, oy + (car.y - minY) * s, car === race.player ? 5 : 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawHud(ctx, canvas, race) {
  const player = race.player;
  panel(ctx, 16, 16, 252, 104);
  ctx.fillStyle = PALETTE.hudText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, RACE_LAPS)} / ${RACE_LAPS}`, 30, 52);
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.fillText(`POS ${player.position ?? 1} / ${race.cars.length}`, 30, 80);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(formatTime(race.raceTime), 138, 80);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(244,255,248,0.75)';
  ctx.fillText(player.bestLapTime ? `Best ${formatTime(player.bestLapTime)}` : 'Best --:--.-', 30, 104);

  drawMinimap(ctx, canvas, race);

  // Speedometer, bottom-right: arc plus big digital readout.
  const cx = canvas.width - 108;
  const cy = canvas.height - 96;
  panel(ctx, cx - 86, cy - 74, 172, 140);
  const kmh = Math.round(carSpeed(player) * SPEEDO_KMH);
  const frac = Math.min(1, kmh / 300);
  ctx.beginPath();
  ctx.arc(cx, cy + 8, 56, Math.PI * 0.85, Math.PI * 0.85 + Math.PI * 1.3);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy + 8, 56, Math.PI * 0.85, Math.PI * 0.85 + Math.PI * 1.3 * frac);
  ctx.strokeStyle = frac > 0.82 ? PALETTE.hudWarn : PALETTE.hudAccent;
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudText;
  ctx.textAlign = 'center';
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.fillText(String(kmh), cx, cy + 22);
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(244,255,248,0.8)';
  ctx.fillText('km/h', cx, cy + 42);
  if (player.onGrass) {
    ctx.fillStyle = PALETTE.hudWarn;
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillText('OFF TRACK', cx, cy - 52);
  } else if (player.drifting) {
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillText('DRIFT', cx, cy - 52);
  }

  // Rival tower, left edge under the lap panel.
  const ordered = [...race.cars].sort((a, b) => (a.position ?? 9) - (b.position ?? 9));
  panel(ctx, 16, 132, 172, 24 + ordered.length * 21);
  ctx.textAlign = 'left';
  ordered.forEach((car, i) => {
    const y = 156 + i * 21;
    ctx.fillStyle = car.spec.body;
    ctx.fillRect(26, y - 10, 10, 10);
    ctx.fillStyle = car === player ? PALETTE.hudAccent : PALETTE.hudText;
    ctx.font = car === player ? '800 14px system-ui, sans-serif' : '600 14px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${car.spec.name}`, 42, y);
  });
}

function drawCountdown(ctx, canvas, race) {
  if (race.phase !== PHASE_COUNTDOWN && race.phase !== PHASE_GRID) return;
  const cx = canvas.width / 2;
  const cy = canvas.height * 0.3;
  panel(ctx, cx - 120, cy - 52, 240, 104);
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(cx - 56 + i * 56, cy - 8, 21, 0, Math.PI * 2);
    ctx.fillStyle = race.lights > i ? '#e8452c' : 'rgba(255,255,255,0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.hudText;
  ctx.textAlign = 'center';
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText('NEON RIDGE GP', cx, cy + 38);
}

function drawBanner(ctx, canvas, race) {
  if (!race.banner || race.raceTime > race.banner.until) return;
  ctx.textAlign = 'center';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillText(race.banner.text, canvas.width / 2 + 3, canvas.height * 0.3 + 3);
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText(race.banner.text, canvas.width / 2, canvas.height * 0.3);
  if (race.banner.sub) {
    ctx.font = '700 21px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.fillText(race.banner.sub, canvas.width / 2, canvas.height * 0.3 + 34);
  }
}

function drawTitle(ctx, canvas, race) {
  if (race.phase !== PHASE_GRID && race.phase !== PHASE_COUNTDOWN) return;
  const cx = canvas.width / 2;
  ctx.textAlign = 'center';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillText('NEON RIDGE GP', cx + 3, 83);
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText('NEON RIDGE GP', cx, 80);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(244,255,248,0.9)';
  ctx.fillText('3 laps · 6 cars · brake early for the hairpin', cx, 108);
}

function drawResults(ctx, canvas, race) {
  if (race.phase !== PHASE_FINISHED) return;
  const rows = classification(race);
  const w = 460;
  const h = 128 + rows.length * 34;
  const x = canvas.width / 2 - w / 2;
  const y = canvas.height / 2 - h / 2;
  ctx.fillStyle = 'rgba(4,10,7,0.55)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '900 30px system-ui, sans-serif';
  const playerRow = rows.findIndex((r) => r.car === race.player);
  ctx.fillText(playerRow === 0 ? 'YOU WIN THE RIDGE GP!' : `FINISHED P${playerRow + 1}`, canvas.width / 2, y + 44);
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(244,255,248,0.75)';
  ctx.fillText(`Your best lap ${formatTime(race.player.bestLapTime)}`, canvas.width / 2, y + 68);
  rows.forEach((row, i) => {
    const ry = y + 104 + i * 34;
    ctx.fillStyle = row.car.spec.body;
    ctx.fillRect(x + 34, ry - 13, 14, 14);
    ctx.textAlign = 'left';
    ctx.fillStyle = row.car === race.player ? PALETTE.hudAccent : PALETTE.hudText;
    ctx.font = row.car === race.player ? '800 18px system-ui, sans-serif' : '600 18px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${row.car.spec.driver}`, x + 58, ry);
    ctx.textAlign = 'right';
    ctx.fillText(formatTime(row.time), x + w - 34, ry);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(244,255,248,0.85)';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('Press R or tap to race again', canvas.width / 2, y + h - 18);
}

function drawHelp(ctx, canvas, race) {
  if (race.phase === PHASE_FINISHED) return;
  ctx.textAlign = 'left';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(244,255,248,0.78)';
  ctx.fillText('Arrows / WASD drive · Space drift · R restart · Mouse: hold to steer', 18, canvas.height - 14);
}

/** Draw one complete frame. */
export function render(ctx, canvas, race, camera) {
  ctx.save();
  if (race.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * race.shake, (Math.random() - 0.5) * race.shake);
  }
  drawGrass(ctx, camera, canvas);
  drawTrack(ctx, camera, canvas, race.track);
  drawSkids(ctx, camera, canvas, race);
  drawParticles(ctx, camera, canvas, race);
  drawCars(ctx, camera, canvas, race);
  ctx.restore();
  drawHud(ctx, canvas, race);
  drawTitle(ctx, canvas, race);
  drawCountdown(ctx, canvas, race);
  drawBanner(ctx, canvas, race);
  drawHelp(ctx, canvas, race);
  drawResults(ctx, canvas, race);
}
