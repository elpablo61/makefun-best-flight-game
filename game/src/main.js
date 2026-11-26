// main.js — Merpati Runway's conductor. One job: own the screen state
// (title, briefing, flying, result, crash), feed input into the flight
// model, and call the crash / ring / landing checks in the right order.
import { createPlane, stepPlane, judgeLanding, clamp, STALL_SPEED_KT } from './plane.js';
import { buildWorld, groundHeightFt, isLand } from './world.js';
import { buildRings, checkRingPass, nextRing, ringsPassed } from './rings.js';
import { MISSIONS, missionById, createScore, scoreRing, scoreLanding, gradeSortie } from './missions.js';
import { buildSky, drawFlight, drawTitle, drawBriefing, drawResult, drawCrash } from './render.js';
import { createAudio, unlockAudio, updateEngineSound, playRingChime, playWarning, playThud, playClick, setMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const game = {
  state: 'title', // title | briefing | flying | paused | result | crash
  missions: MISSIONS,
  selected: 0,
  mission: MISSIONS[0],
  world: null,
  rings: [],
  plane: createPlane(),
  score: createScore(),
  sky: buildSky(4242),
  timeSec: 0,
  flightTimeSec: 0,
  toast: null,
  result: null,
  audio: createAudio(),
  keys: {},
  mouseSteer: 0,
  lastWarnSec: -10,
  autopilot: false,
};

function showToast(text, color, secs = 2.2) {
  game.toast = { text, color: color || '#ffd76a', alpha: 1, ttl: secs };
}

function startMission(index) {
  const m = MISSIONS[index];
  game.mission = m;
  game.world = buildWorld(m.seed, m.courseLengthM);
  game.rings = buildRings(m.seed, m.rings, m.courseLengthM);
  game.plane = createPlane();
  game.plane.fuelPct = m.fuelStartPct;
  game.score = createScore();
  game.timeSec = 0;
  game.flightTimeSec = 0;
  game.result = null;
  game.state = 'briefing';
  playClick(game.audio);
}

function beginFlight() {
  game.state = 'flying';
  game.plane.onGround = true;
  game.plane.throttle = 0.55;
  showToast('Full throttle — rotate at 66 kt!', '#ffd76a', 3);
}

function endSortie(landed, reason) {
  const verdict = landed ? judgeLanding(game.plane, game.world.runway) : null;
  if (landed) {
    scoreLanding(game.score, verdict.verdict, game.plane.fuelPct, game.flightTimeSec);
    playThud(game.audio);
  }
  game.result = {
    landed,
    grade: gradeSortie(game.score, game.mission.rings, landed),
    reason: landed
      ? `${verdict.verdict === 'perfect' ? 'A perfect landing — ' : verdict.verdict === 'hard' ? 'A hard landing — ' : ''}${verdict.reason}.`
      : reason,
    verdict: verdict ? verdict.verdict : 'crash',
  };
  game.state = landed ? 'result' : 'crash';
}

function restart() {
  startMission(game.selected);
  beginFlight();
}

/** Autopilot: a gentle hand for the ?auto=1 demo and cold-playtest runs. */
function autopilotInput() {
  const p = game.plane;
  const n = nextRing(game.rings);
  const input = { throttleUp: false, throttleDown: false, pitch: 0, steer: 0 };
  if (!n && p.z < game.world.runway.zStart - 800) {
    input.pitch = p.y < 500 ? 0.5 : -0.2;
    input.steer = clamp(-p.x / 300, -1, 1);
    input.throttleUp = p.speedKt < 110;
    return input;
  }
  if (!n) {
    // Final approach: descend onto the centreline, slow down.
    const dist = game.world.runway.zStart - p.z;
    const wantAlt = Math.max(0, dist * 0.12);
    input.pitch = clamp((wantAlt - p.y) / 300, -1, 1) * 0.8;
    input.steer = clamp(-p.x / 200, -1, 1);
    input.throttleUp = p.speedKt < 95 && dist > 400;
    input.throttleDown = p.speedKt > 120;
    return input;
  }
  const dx = n.x - p.x;
  const dy = n.yFt - p.y;
  input.steer = clamp(dx / 260, -1, 1);
  input.pitch = clamp(dy / 320, -1, 1);
  input.throttleUp = p.speedKt < 118;
  input.throttleDown = p.speedKt > 140;
  return input;
}

function readInput() {
  const k = game.keys;
  const input = {
    throttleUp: !!k.KeyW,
    throttleDown: !!k.KeyS,
    pitch: 0,
    steer: 0,
  };
  // W/S throttle, Up/Down pitch, Left/Right or A/D steer.
  if (k.ArrowUp) input.pitch += 1;
  if (k.ArrowDown) input.pitch -= 1;
  if (k.ArrowLeft || k.KeyA) input.steer -= 1;
  if (k.ArrowRight || k.KeyD) input.steer += 1;
  if (game.mouseSteer !== 0) input.steer = clamp(input.steer + game.mouseSteer, -1, 1);
  return input;
}

function step(dt) {
  game.timeSec += dt;
  if (game.toast) {
    game.toast.ttl -= dt;
    game.toast.alpha = Math.min(1, game.toast.ttl / 0.6);
    if (game.toast.ttl <= 0) game.toast = null;
  }
  if (game.state !== 'flying') return;
  game.flightTimeSec += dt;
  const p = game.plane;
  const input = game.autopilot ? autopilotInput() : readInput();
  // Crosswind pushes the nose sideways, gently, every tick.
  const windPush = game.mission.windKt * 0.02;
  const events = stepPlane(p, input, dt, game.mission);
  p.x += windPush * dt * (p.speedKt / 100);
  for (const e of events) {
    if (e === 'stall' && game.timeSec - game.lastWarnSec > 4) {
      showToast('STALL! Push the nose down, add power!', '#ff6b5e');
      playWarning(game.audio);
      game.lastWarnSec = game.timeSec;
    }
    if (e === 'fuel-low') {
      showToast('FUEL LOW — the strip is your only friend now', '#ffb020');
      playWarning(game.audio);
    }
    if (e === 'fuel-empty') showToast('TANKS DRY — glide her in!', '#ff6b5e');
  }
  if (p.stalled && game.timeSec - game.lastWarnSec > 6) {
    playWarning(game.audio);
    game.lastWarnSec = game.timeSec;
  }

  // Rings first: the pass is judged the moment the plane crosses the gate.
  const ringResult = checkRingPass(p, game.rings);
  if (ringResult === 'perfect' || ringResult === 'pass') {
    scoreRing(game.score, ringResult);
    playRingChime(game.audio, ringResult === 'perfect');
    showToast(ringResult === 'perfect' ? 'PERFECT RING! +150' : 'RING! +100', '#3fd68c', 1.6);
  } else if (ringResult === 'miss') {
    scoreRing(game.score, 'miss');
    showToast('Ring missed — chase the next one', '#dfeef7', 1.4);
  }

  // Ground contact: runway, land, or water — each reads differently.
  const groundFt = groundHeightFt(game.world, p.x, p.z);
  const overRunway = p.z >= game.world.runway.zStart - 40 && p.z <= game.world.runway.zEnd
    && Math.abs(p.x - game.world.runway.x) <= game.world.runway.halfWidth + 30;
  if (!p.onGround && p.y <= groundFt + 2) {
    if (overRunway && p.speedKt < 150) {
      p.y = groundFt;
      p.onGround = true;
      endSortie(true, '');
      return;
    }
    if (overRunway) {
      endSortie(false, 'Too fast over the threshold — the Merpati ran off the far end.');
      return;
    }
    if (isLand(game.world, p.x, p.z)) {
      endSortie(false, `Into the hillside at ${Math.round(p.y)} ft — the island wins this one.`);
      return;
    }
    endSortie(false, 'Ditched in the lagoon — the sea is not a runway.');
    return;
  }
  // Flying past the runway with no landing is a missed approach, not a crash.
  if (p.z > game.world.runway.zEnd + 500 && !p.onGround) {
    endSortie(false, 'Flew past Merpati Field without landing — fuel for a go-around ran out.');
    return;
  }
  // Damage from a hard scare: brushing a ridge at speed.
  if (!p.onGround && p.y < groundFt + 60 && p.speedKt > 90) {
    p.damagePct = clamp(p.damagePct + 18 * dt, 0, 100);
    if (p.damagePct >= 100) {
      endSortie(false, 'Clipped a ridge one time too many — the airframe gave up.');
      return;
    }
  }
  updateEngineSound(game.audio, p.throttle, p.speedKt, true);
}

function draw() {
  ctx.clearRect(0, 0, 1280, 720);
  if (game.state === 'title') drawTitle(ctx, game, game.selected);
  else if (game.state === 'briefing') drawBriefing(ctx, game);
  else if (game.state === 'result') drawResult(ctx, game);
  else if (game.state === 'crash') drawCrash(ctx, game);
  else drawFlight(ctx, game); // flying | paused
  if (game.state === 'paused') {
    ctx.fillStyle = 'rgba(4, 20, 34, 0.6)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', 640, 340);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Press P to keep flying · R to restart', 640, 384);
  }
}

let lastTs = 0;
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  step(dt);
  draw();
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- input

window.addEventListener('keydown', (e) => {
  unlockAudio(game.audio);
  game.keys[e.code] = true;
  if (e.code === 'KeyM') { setMuted(game.audio, !game.audio.muted); return; }
  if (game.state === 'title') {
    if (e.code === 'Digit1') startMission(0);
    else if (e.code === 'Digit2') startMission(1);
    else if (e.code === 'Digit3') startMission(2);
    else if (e.code === 'ArrowDown') game.selected = (game.selected + 1) % 3;
    else if (e.code === 'ArrowUp') game.selected = (game.selected + 2) % 3;
    else if (e.code === 'Enter' || e.code === 'Space') startMission(game.selected);
    return;
  }
  if (game.state === 'briefing') {
    if (e.code === 'Space' || e.code === 'Enter') beginFlight();
    return;
  }
  if (game.state === 'flying') {
    if (e.code === 'KeyP') { game.state = 'paused'; return; }
    if (e.code === 'KeyR') { restart(); return; }
    if (e.code === 'KeyG') game.plane.gearDown = !game.plane.gearDown;
    return;
  }
  if (game.state === 'paused') {
    if (e.code === 'KeyP') game.state = 'flying';
    else if (e.code === 'KeyR') restart();
    return;
  }
  if (game.state === 'result' || game.state === 'crash') {
    if (e.code === 'KeyR') restart();
    else if (e.code === 'Digit1') startMission(0);
    else if (e.code === 'Digit2') startMission(1);
    else if (e.code === 'Digit3') startMission(2);
  }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
});

window.addEventListener('keyup', (e) => { game.keys[e.code] = false; });

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  game.mouseSteer = Math.abs(nx) < 0.12 ? 0 : clamp(nx, -1, 1);
});

canvas.addEventListener('click', (e) => {
  unlockAudio(game.audio);
  if (game.state === 'title') {
    const rect = canvas.getBoundingClientRect();
    const my = ((e.clientY - rect.top) / rect.height) * 720;
    for (let i = 0; i < 3; i++) {
      if (my >= 268 + i * 96 && my <= 346 + i * 96) { startMission(i); return; }
    }
    return;
  }
  if (game.state === 'briefing') beginFlight();
});

canvas.addEventListener('mouseleave', () => { game.mouseSteer = 0; });

// ------------------------------------------------------- screenshot staging
// ?shot=1..4 poses the game for its own screenshots: real renders of the
// same code, frozen at a chosen moment. ?auto=1 hands the stick to the
// autopilot so a headless run can prove the sortie is flyable.
function stageScreenshot(shot) {
  startMission(0);
  const p = game.plane;
  if (shot === 1) {
    // Cover: mid-flight, the next ring dead ahead, instruments lit.
    game.state = 'flying';
    p.onGround = false; p.z = 2350; p.y = 980; p.speedKt = 124; p.throttle = 0.72;
    p.x = -40; p.headingDeg = 2; p.bankDeg = 6; p.pitchDeg = 1;
    game.score.points = 250; game.score.rings = 2; game.score.perfectRings = 1;
    game.rings[0].hit = true; game.rings[0].passed = true; game.rings[0].perfect = true;
    game.rings[1].hit = true; game.rings[1].passed = true;
    game.flightTimeSec = 74;
    showToast('RING! +100', '#3fd68c', 2.5);
  } else if (shot === 2) {
    game.state = 'title';
  } else if (shot === 3) {
    // Final approach: runway ahead, gear down, low and slow.
    game.state = 'flying';
    p.onGround = false; p.z = game.world.runway.zStart - 1450; p.y = 210; p.speedKt = 102;
    p.throttle = 0.5; p.x = 8; p.headingDeg = 0; p.bankDeg = 0; p.pitchDeg = -3;
    p.gearDown = true; p.fuelPct = 71; p.verticalSpeedFpm = -320;
    game.score.points = 700; game.score.rings = 7; game.score.perfectRings = 2;
    game.rings.forEach((r, i) => { if (i < 7) { r.hit = true; r.passed = true; } });
    game.flightTimeSec = 186;
    showToast('FINAL — runway 09 ahead', '#ffd76a', 2.5);
  } else if (shot === 4) {
    // Mission complete: the results screen after a landed sortie.
    game.state = 'flying';
    p.onGround = false; p.z = game.world.runway.zStart - 60; p.y = 8; p.speedKt = 88;
    p.throttle = 0.3; p.x = 2; p.gearDown = true;
    game.score.points = 1120; game.score.rings = 8; game.score.perfectRings = 3;
    game.rings.forEach((r) => { r.hit = true; r.passed = true; });
    game.flightTimeSec = 212;
    endSortie(true, '');
  }
  draw();
}

const params = new URLSearchParams(window.location.search);
game.autopilot = params.get('auto') === '1';
if (params.get('shot')) {
  // Freeze the frame: the shot is the render, not the flight after it,
  // so no animation loop starts and the staged state stays put.
  stageScreenshot(Number(params.get('shot')));
} else {
  requestAnimationFrame(frame);
}
// Expose the game for headless playtests (read-only inspection).
window.__merpati = game;
