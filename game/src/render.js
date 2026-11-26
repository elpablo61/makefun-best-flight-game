// render.js — everything the pilot sees. One job: draw the chase view over
// the archipelago, the Merpati in frame, the lit instruments and the HUD,
// in one consistent tropical style, so every screenshot reads at a glance.
import { project, horizonYFor, groundHeightFt } from './world.js';
import { RING_RADIUS_M, nextRing } from './rings.js';

const W = 1280;
const H = 720;
const CX = W / 2;

/** Pre-baked clouds and birds so the sky is stable frame to frame. */
export function buildSky(seed) {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const clouds = [];
  for (let i = 0; i < 34; i++) {
    clouds.push({
      x: (rnd() - 0.5) * 5200,
      z: 400 + rnd() * 14000,
      yFt: 1500 + rnd() * 1600,
      r: 90 + rnd() * 190,
      puffs: 3 + Math.floor(rnd() * 3),
    });
  }
  return { clouds };
}

function skyGradient(ctx, horizonY, storm) {
  const g = ctx.createLinearGradient(0, 0, 0, horizonY);
  if (storm) {
    g.addColorStop(0, '#3d4c63'); g.addColorStop(0.7, '#6d7d94'); g.addColorStop(1, '#9aa5b1');
  } else {
    g.addColorStop(0, '#1f6fb8'); g.addColorStop(0.55, '#5fb2e8'); g.addColorStop(1, '#cfeefb');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, horizonY + 2);
}

function drawSun(ctx, horizonY, storm) {
  if (storm) return;
  const x = W - 190, y = 96;
  const glow = ctx.createRadialGradient(x, y, 8, x, y, 130);
  glow.addColorStop(0, 'rgba(255, 244, 190, 0.95)');
  glow.addColorStop(0.35, 'rgba(255, 226, 120, 0.55)');
  glow.addColorStop(1, 'rgba(255, 226, 120, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, 130, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff6c8';
  ctx.beginPath(); ctx.arc(x, y, 34, 0, Math.PI * 2); ctx.fill();
}

function drawCloud(ctx, cam, cloud, horizonY, storm) {
  const p = project(cam, cloud.x, cloud.yFt, cloud.z, CX, horizonY);
  if (!p || p.scale < 0.02) return;
  const r = cloud.r * p.scale;
  if (r < 4) return;
  ctx.fillStyle = storm ? 'rgba(70, 80, 96, 0.85)' : 'rgba(255, 255, 255, 0.92)';
  for (let i = 0; i < cloud.puffs; i++) {
    const ox = (i - cloud.puffs / 2) * r * 0.85;
    ctx.beginPath();
    ctx.ellipse(p.sx + ox, p.sy, r * 0.62, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function seaGradient(ctx, horizonY, storm) {
  const g = ctx.createLinearGradient(0, horizonY, 0, H);
  if (storm) { g.addColorStop(0, '#4d6478'); g.addColorStop(1, '#22384c'); }
  else { g.addColorStop(0, '#3fd2c8'); g.addColorStop(0.35, '#1d9ec4'); g.addColorStop(1, '#0a5e8f'); }
  ctx.fillStyle = g;
  ctx.fillRect(0, horizonY, W, H - horizonY);
  // Sun glitter: a bright lane on the water under the sun.
  if (!storm) {
    ctx.fillStyle = 'rgba(255, 246, 200, 0.20)';
    const laneW = 120 + (H - horizonY) * 0.25;
    ctx.beginPath();
    ctx.moveTo(W - 190 - laneW / 2, horizonY);
    ctx.lineTo(W - 190 + laneW / 2, horizonY);
    ctx.lineTo(W - 190 + laneW, H);
    ctx.lineTo(W - 190 - laneW, H);
    ctx.closePath(); ctx.fill();
  }
}

function drawIsland(ctx, cam, isl, horizonY) {
  const groundY = groundHeightFt({ islands: [isl] }, isl.x, isl.z);
  const p = project(cam, isl.x, groundY, isl.z, CX, horizonY);
  if (!p || p.scale <= 0.015) return;
  const rw = isl.radius * p.scale;
  const rh = Math.max(3, rw * 0.30);
  if (p.sx + rw < -50 || p.sx - rw > W + 50 || p.sy + rh < horizonY - 4) return;
  // Sand rim, then green body, then a darker crest for depth.
  ctx.fillStyle = '#f2e3b3';
  ctx.beginPath(); ctx.ellipse(p.sx, p.sy, rw, rh, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `hsl(${isl.hue}, 52%, 42%)`;
  ctx.beginPath(); ctx.ellipse(p.sx, p.sy - rh * 0.22, rw * 0.88, rh * 0.82, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `hsl(${isl.hue + 8}, 58%, 30%)`;
  ctx.beginPath(); ctx.ellipse(p.sx, p.sy - rh * 0.42, rw * 0.5, rh * 0.45, 0, 0, Math.PI * 2); ctx.fill();
  // A few palm dots on the big islands.
  if (rw > 60) {
    ctx.fillStyle = '#1e4d2a';
    for (let i = 0; i < 5; i++) {
      const px = p.sx + (i - 2) * rw * 0.28;
      ctx.beginPath(); ctx.arc(px, p.sy - rh * 0.5, 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawRunway(ctx, cam, runway, horizonY, world) {
  const corners = [
    [runway.x - runway.halfWidth, runway.zStart],
    [runway.x + runway.halfWidth, runway.zStart],
    [runway.x + runway.halfWidth, runway.zEnd],
    [runway.x - runway.halfWidth, runway.zEnd],
  ];
  const pts = corners.map(([x, z]) => {
    const gy = groundHeightFt(world, x, z);
    return project(cam, x, gy + 2, z, CX, horizonY);
  });
  if (pts.some((p) => !p)) return;
  ctx.fillStyle = '#3a3f46';
  ctx.beginPath();
  ctx.moveTo(pts[0].sx, pts[0].sy);
  for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
  ctx.closePath(); ctx.fill();
  // Centreline dashes and the "09" threshold numbers, drawn in perspective.
  ctx.strokeStyle = '#f5f5f5';
  ctx.lineWidth = Math.max(1, pts[0].scale * 2);
  ctx.beginPath();
  const near = project(cam, runway.x, groundHeightFt(world, runway.x, runway.zStart) + 2, runway.zStart, CX, horizonY);
  const far = project(cam, runway.x, groundHeightFt(world, runway.x, runway.zEnd) + 2, runway.zEnd, CX, horizonY);
  if (near && far) {
    ctx.moveTo(near.sx, near.sy); ctx.lineTo(far.sx, far.sy);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${Math.max(10, Math.round(near.scale * 26))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('09', near.sx, near.sy - 8);
  }
  // Threshold bars at the near end.
  ctx.fillStyle = '#fff';
  const t0 = project(cam, runway.x - 22, groundHeightFt(world, runway.x, runway.zStart) + 2, runway.zStart + 8, CX, horizonY);
  if (t0) ctx.fillRect(t0.sx - 14 * t0.scale, t0.sy - 3, 28 * t0.scale, 6);
}

function drawRing(ctx, cam, ring, isNext, horizonY, timeSec) {
  const p = project(cam, ring.x, ring.yFt, ring.z, CX, horizonY);
  if (!p) return;
  const rx = RING_RADIUS_M * p.scale;
  const ry = rx * 0.62;
  if (rx < 2 || p.sx + rx < -40 || p.sx - rx > W + 40) return;
  const pulse = isNext ? 1 + Math.sin(timeSec * 4) * 0.08 : 1;
  ctx.save();
  ctx.lineWidth = Math.max(2, rx * 0.10 * pulse);
  if (ring.hit) {
    ctx.strokeStyle = 'rgba(80, 220, 120, 0.9)';
  } else if (isNext) {
    ctx.strokeStyle = '#ffc21c';
    ctx.shadowColor = '#ff9d00';
    ctx.shadowBlur = 18;
  } else {
    ctx.strokeStyle = 'rgba(255, 194, 28, 0.55)';
  }
  ctx.beginPath(); ctx.ellipse(p.sx, p.sy, rx * pulse, ry * pulse, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  if (isNext) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const distM = Math.max(0, Math.round(ring.z - cam.z));
    ctx.fillText(`RING ${ring.index + 1} · ${distM}m`, p.sx, p.sy - ry - 12);
  }
}

/** The Merpati herself, chase view, banking with the stick. */
function drawPlane(ctx, plane, timeSec) {
  const px = CX;
  const py = 470 + plane.pitchDeg * -2.2;
  const scale = 1 + plane.y / 9000;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate((plane.bankDeg * Math.PI) / 180 * 0.85);
  ctx.scale(scale, scale);
  // Prop blur + spinner (nose points away from us; we see the tail).
  // Wings: broad, tapered, coral-red with cream tips.
  ctx.fillStyle = '#e8483f';
  ctx.beginPath();
  ctx.moveTo(-190, 6); ctx.lineTo(-34, -14); ctx.lineTo(34, -14); ctx.lineTo(190, 6);
  ctx.lineTo(178, 22); ctx.lineTo(30, 16); ctx.lineTo(-30, 16); ctx.lineTo(-178, 22);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.fillRect(-190, 4, 26, 14);
  ctx.fillRect(164, 4, 26, 14);
  // Wingtip nav lights: red left, green right, blinking strobe.
  ctx.fillStyle = '#ff2d2d';
  ctx.beginPath(); ctx.arc(-192, 12, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2dff5e';
  ctx.beginPath(); ctx.arc(192, 12, 5, 0, Math.PI * 2); ctx.fill();
  if (Math.floor(timeSec * 2) % 2 === 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(0, -46, 4, 0, Math.PI * 2); ctx.fill();
  }
  // Fuselage: cream body with a teal cheatline, seen from behind-above.
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath(); ctx.ellipse(0, 0, 46, 66, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0f7d8c';
  ctx.fillRect(-46, -8, 92, 12);
  // Tail fin + stabilisers, with the Merpati bird mark.
  ctx.fillStyle = '#e8483f';
  ctx.beginPath(); ctx.moveTo(-8, -58); ctx.lineTo(0, -108); ctx.lineTo(10, -58); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('M', 0, -68);
  ctx.fillStyle = '#e8483f';
  ctx.fillRect(-58, -52, 116, 10);
  // Cockpit windows glinting at the nose (top of the drawing).
  ctx.fillStyle = '#12283d';
  ctx.beginPath(); ctx.ellipse(0, -52, 26, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(160, 220, 255, 0.7)';
  ctx.beginPath(); ctx.ellipse(-6, -55, 12, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawArtificialHorizon(ctx, plane, x, y, r) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate((-plane.bankDeg * Math.PI) / 180);
  const pitchPx = plane.pitchDeg * 1.6;
  ctx.fillStyle = '#3f9be0';
  ctx.fillRect(-r, -r + pitchPx - r, r * 2, r * 2);
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(-r, pitchPx, r * 2, r * 2);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, pitchPx); ctx.lineTo(r, pitchPx); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#d8e6f0';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffc21c';
  ctx.beginPath();
  ctx.moveTo(x - 16, y); ctx.lineTo(x - 4, y); ctx.lineTo(x, y - 5); ctx.lineTo(x + 4, y); ctx.lineTo(x + 16, y);
  ctx.closePath(); ctx.fill();
}

function gauge(ctx, label, value, unit, x, y, w, warn) {
  ctx.fillStyle = 'rgba(10, 26, 40, 0.82)';
  roundRect(ctx, x, y, w, 62, 8); ctx.fill();
  ctx.strokeStyle = warn ? '#ff5a4e' : 'rgba(120, 200, 255, 0.5)';
  ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#8fb8d8';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 10, y + 16);
  ctx.fillStyle = warn ? '#ff6b5e' : '#eaf6ff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(String(value), x + 10, y + 46);
  ctx.fillStyle = '#8fb8d8';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(unit, x + 10 + ctx.measureText(String(value)).width + 6, y + 46);
}

function drawCockpit(ctx, plane, score, mission, rings, timeSec) {
  // Dashboard panel across the bottom, instruments glowing amber/green.
  const grad = ctx.createLinearGradient(0, 592, 0, H);
  grad.addColorStop(0, '#16283a');
  grad.addColorStop(1, '#0a1826');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 620);
  ctx.quadraticCurveTo(CX, 592, W, 620);
  ctx.lineTo(W, H); ctx.lineTo(0, H);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255, 194, 28, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 620); ctx.quadraticCurveTo(CX, 592, W, 620); ctx.stroke();

  // Artificial horizon, left.
  drawArtificialHorizon(ctx, plane, 78, 664, 42);
  ctx.fillStyle = '#8fb8d8';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', 78, 722 - 6);

  // Big lit gauges: altitude, speed, heading.
  gauge(ctx, 'ALTITUDE', Math.max(0, Math.round(plane.y)), 'FT', 150, 632, 150, plane.y < 120 && !plane.onGround);
  gauge(ctx, 'AIRSPEED', Math.round(plane.speedKt), 'KT', 312, 632, 150, plane.stalled);
  const hdg = Math.round(((plane.headingDeg % 360) + 360) % 360);
  gauge(ctx, 'HEADING', String(hdg).padStart(3, '0'), '°', 474, 632, 130, false);

  // Vertical speed + fuel + throttle, right side.
  const vs = Math.round(plane.verticalSpeedFpm);
  gauge(ctx, 'VERT SPEED', (vs >= 0 ? '+' : '') + vs, 'FPM', 616, 632, 150, vs < -700);
  ctx.fillStyle = 'rgba(10, 26, 40, 0.82)';
  roundRect(ctx, 778, 632, 190, 62, 8); ctx.fill();
  ctx.fillStyle = '#8fb8d8';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('FUEL', 788, 648);
  const fuelW = 170 * (plane.fuelPct / 100);
  ctx.fillStyle = plane.fuelPct < 20 ? '#ff5a4e' : '#3fd68c';
  roundRect(ctx, 788, 654, fuelW, 14, 4); ctx.fill();
  ctx.fillStyle = '#eaf6ff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`${Math.round(plane.fuelPct)}%`, 788, 686);

  // Throttle lever.
  ctx.fillStyle = 'rgba(10, 26, 40, 0.82)';
  roundRect(ctx, 980, 632, 90, 62, 8); ctx.fill();
  ctx.fillStyle = '#8fb8d8';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('THROTTLE', 990, 648);
  ctx.fillStyle = '#23415c';
  ctx.fillRect(1018, 654, 10, 34);
  ctx.fillStyle = '#ffc21c';
  const leverY = 688 - plane.throttle * 34;
  ctx.fillRect(1012, leverY, 22, 8);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`${Math.round(plane.throttle * 100)}%`, 1040 - 62, 686);

  // Warning lamps.
  const lamp = (x, label, on, color) => {
    ctx.fillStyle = on ? color : 'rgba(120, 130, 140, 0.35)';
    ctx.beginPath(); ctx.arc(x, 646, 8, 0, Math.PI * 2); ctx.fill();
    if (on) { ctx.shadowColor = color; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(x, 646, 8, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; }
    ctx.fillStyle = '#8fb8d8';
    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, 668);
  };
  const blink = Math.floor(timeSec * 3) % 2 === 0;
  lamp(1108, 'STALL', plane.stalled && blink, '#ff3b30');
  lamp(1152, 'FUEL', plane.fuelPct < 20 && blink, '#ffb020');
  lamp(1196, 'GEAR', plane.gearDown, '#3fd68c');

  // Compass strip across the top of the panel.
  ctx.fillStyle = 'rgba(10, 26, 40, 0.55)';
  ctx.fillRect(0, 596, W, 22);
  ctx.fillStyle = '#cfe6f5';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const labels = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let i = -2; i <= 2; i++) {
    const deg = Math.round(plane.headingDeg) + i * 45;
    const norm = ((deg % 360) + 360) % 360;
    const lx = CX + i * 130 - plane.headingDeg * 1.4;
    ctx.fillText(labels[Math.round(norm / 45) % 8] + ' ' + String(norm).padStart(3, '0'), lx, 612);
  }
  ctx.fillStyle = '#ffc21c';
  ctx.beginPath(); ctx.moveTo(CX - 7, 596); ctx.lineTo(CX + 7, 596); ctx.lineTo(CX, 606); ctx.closePath(); ctx.fill();
}

function drawHud(ctx, mission, score, rings, timeSec, state) {
  // Top bar: mission, rings, score, clock.
  ctx.fillStyle = 'rgba(6, 30, 48, 0.72)';
  ctx.fillRect(0, 0, W, 44);
  ctx.fillStyle = '#ffc21c';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MERPATI RUNWAY', 16, 28);
  ctx.fillStyle = '#dfeef7';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('·  ' + mission.name, 190, 28);
  ctx.textAlign = 'right';
  const passed = rings.filter((r) => r.hit).length;
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(`RINGS ${passed}/${rings.length}    SCORE ${score.points}`, W - 150, 28);
  const mm = Math.floor(timeSec / 60);
  const ss = String(Math.floor(timeSec % 60)).padStart(2, '0');
  ctx.fillStyle = '#9fc6de';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`${mm}:${ss}`, W - 16, 28);
  // Next-ring hint under the bar when the ring is off to a side.
  const n = nextRing(rings);
  if (n && state === 'flying') {
    ctx.fillStyle = 'rgba(6, 30, 48, 0.6)';
    ctx.textAlign = 'center';
    ctx.font = '14px system-ui, sans-serif';
  }
}

function drawToast(ctx, toast) {
  if (!toast || !toast.text) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, toast.alpha));
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(toast.text).width + 48;
  ctx.fillStyle = 'rgba(6, 30, 48, 0.78)';
  roundRect(ctx, CX - w / 2, 84, w, 52, 10); ctx.fill();
  ctx.fillStyle = toast.color || '#ffd76a';
  ctx.fillText(toast.text, CX, 120);
  ctx.restore();
}

function drawRain(ctx, timeSec) {
  ctx.strokeStyle = 'rgba(200, 220, 235, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 90; i++) {
    const x = ((i * 137 + timeSec * 900) % (W + 60)) - 30;
    const y = ((i * 89 + timeSec * 1400) % (H + 40)) - 20;
    ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 22);
  }
  ctx.stroke();
}

/** The whole frame for the flying state. */
export function drawFlight(ctx, game) {
  const { plane, world, rings, score, mission, sky, timeSec, toast } = game;
  const storm = mission.weather === 'storm';
  const horizonY = horizonYFor(plane.y, H);
  const cam = { x: plane.x, y: plane.y, z: plane.z, headingDeg: plane.headingDeg };
  skyGradient(ctx, horizonY, storm);
  drawSun(ctx, horizonY, storm);
  for (const cloud of sky.clouds) drawCloud(ctx, cam, cloud, horizonY, storm);
  seaGradient(ctx, horizonY, storm);
  // Islands far to near, runway after them, rings after that.
  const sorted = [...world.islands].sort((a, b) => b.z - a.z);
  for (const isl of sorted) drawIsland(ctx, cam, isl, horizonY);
  drawRunway(ctx, cam, world.runway, horizonY, world);
  const ringSorted = [...rings].sort((a, b) => b.z - a.z);
  const n = nextRing(rings);
  for (const ring of ringSorted) drawRing(ctx, cam, ring, ring === n, horizonY, timeSec);
  drawPlane(ctx, plane, timeSec);
  if (storm) drawRain(ctx, timeSec);
  drawCockpit(ctx, plane, score, mission, rings, timeSec);
  drawHud(ctx, mission, score, rings, timeSec, 'flying');
  drawToast(ctx, toast);
}

/** Title screen: the game sells itself before a key is pressed. */
export function drawTitle(ctx, game, selected) {
  const { sky, timeSec } = game;
  const horizonY = H * 0.62;
  const cam = { x: Math.sin(timeSec * 0.05) * 120, y: 700, z: timeSec * 40, headingDeg: 0 };
  skyGradient(ctx, horizonY, false);
  drawSun(ctx, horizonY, false);
  for (const cloud of sky.clouds) drawCloud(ctx, cam, cloud, horizonY, false);
  seaGradient(ctx, horizonY, false);
  // A hero plane, big and banking gently, over the water.
  const hero = { x: 0, y: 700, z: 0, headingDeg: 0, pitchDeg: 0, bankDeg: Math.sin(timeSec * 0.6) * 10, speedKt: 120, throttle: 0.7, verticalSpeedFpm: 0, fuelPct: 100, damagePct: 0, gearDown: false, stalled: false, onGround: false };
  drawPlane(ctx, hero, timeSec);
  ctx.fillStyle = 'rgba(6, 30, 48, 0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('MERPATI RUNWAY', CX, 150);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Island Hop Flight  ·  rings, fuel, and one good landing', CX, 192);
  ctx.fillStyle = '#dfeef7';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Fly the golden rings over the archipelago, mind your fuel, and put her down on runway 09.', CX, 226);
  // Mission cards.
  game.missions.forEach((m, i) => {
    const y = 268 + i * 96;
    const sel = i === selected;
    ctx.fillStyle = sel ? 'rgba(255, 194, 28, 0.92)' : 'rgba(8, 34, 54, 0.82)';
    roundRect(ctx, CX - 330, y, 660, 78, 12); ctx.fill();
    ctx.fillStyle = sel ? '#12283d' : '#fff';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${m.name}`, CX - 306, y + 32);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = sel ? '#3a2f10' : '#bcd8ea';
    ctx.fillText(m.tagline, CX - 306, y + 58);
    ctx.textAlign = 'right';
    ctx.fillStyle = sel ? '#12283d' : '#ffd76a';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`${m.rings} rings`, CX + 306, y + 32);
  });
  ctx.fillStyle = '#fff';
  ctx.font = '16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Click a mission or press 1–3 ·  W/S throttle ·  Arrows / A D steer ·  Mouse steers too', CX, 596);
  ctx.fillStyle = '#9fc6de';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('A complete flight game: takeoff, rings, fuel, wind, and a landing that has to be earned.', CX, 624);
}

/** Briefing card shown between title and takeoff. */
export function drawBriefing(ctx, game) {
  drawFlight(ctx, game);
  ctx.fillStyle = 'rgba(4, 20, 34, 0.72)';
  ctx.fillRect(0, 0, W, H);
  const m = game.mission;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(m.name, CX, 190);
  ctx.fillStyle = '#fff';
  ctx.font = '19px system-ui, sans-serif';
  const words = m.briefing.split(' ');
  let line = '';
  let y = 240;
  for (const w of words) {
    if ((line + ' ' + w).length > 62) { ctx.fillText(line.trim(), CX, y); y += 30; line = w; }
    else line += ' ' + w;
  }
  ctx.fillText(line.trim(), CX, y);
  ctx.fillStyle = '#bcd8ea';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(`${m.rings} rings  ·  fuel ${m.fuelStartPct}%  ·  wind ${m.windKt} kt  ·  ${m.weather}`, CX, y + 56);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press SPACE or click to take off', CX, y + 110);
  ctx.fillStyle = '#9fc6de';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('W/S throttle · Arrow keys steer · R restart · P pause', CX, y + 142);
}

/** Results screen after a landing or a ditching. */
export function drawResult(ctx, game) {
  drawFlight(ctx, game);
  ctx.fillStyle = 'rgba(4, 20, 34, 0.78)';
  ctx.fillRect(0, 0, W, H);
  const { score, mission, result } = game;
  ctx.textAlign = 'center';
  ctx.fillStyle = result.landed ? '#3fd68c' : '#ff6b5e';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(result.landed ? 'LANDED AT MERPATI FIELD' : 'DITCHED IN THE LAGOON', CX, 170);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(result.grade, CX, 222);
  ctx.fillStyle = '#dfeef7';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText(result.reason || '', CX, 258);
  const rows = [
    ['Rings flown', `${score.rings} / ${mission.rings}  (${score.perfectRings} perfect)`],
    ['Rings missed', `${score.missed}`],
    ['Fuel left', `${Math.round(game.plane.fuelPct)}%`],
    ['Flight time', `${Math.floor(game.timeSec / 60)}:${String(Math.floor(game.timeSec % 60)).padStart(2, '0')}`],
    ['TOTAL SCORE', `${score.points}`],
  ];
  rows.forEach(([k, v], i) => {
    const y = 310 + i * 40;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9fc6de';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(k, CX - 20, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = i === rows.length - 1 ? '#ffd76a' : '#fff';
    ctx.font = (i === rows.length - 1 ? 'bold ' : '') + '18px system-ui, sans-serif';
    ctx.fillText(v, CX + 20, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('Press R to fly again · 1–3 to pick another sortie', CX, 560);
}

/** Crash screen: what happened, in one plain line. */
export function drawCrash(ctx, game) {
  drawFlight(ctx, game);
  ctx.fillStyle = 'rgba(40, 8, 6, 0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a7a';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('THE MERPATI IS DOWN', CX, 220);
  ctx.fillStyle = '#fff';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(game.result.reason || 'The sea took her.', CX, 268);
  ctx.fillStyle = '#ffd76a';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(`Score ${game.score.points} · Rings ${game.score.rings}/${game.mission.rings}`, CX, 310);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('Press R to climb back in', CX, 380);
}
