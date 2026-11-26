// plane.js — the flight model of the Merpati, a small island-hopper prop plane.
// One job: turn pilot input (throttle, pitch, bank) into speed, altitude,
// heading and position, with a stall that punishes slow flight before it kills.
export const STALL_SPEED_KT = 58;
export const MAX_SPEED_KT = 182;
export const CRUISE_SPEED_KT = 118;

export function createPlane() {
  return {
    // Position in world units: x = lateral metres from the course line,
    // y = altitude in feet, z = distance flown in metres along the course.
    x: 0, y: 320, z: 0,
    headingDeg: 0,      // 0 = straight down the course, + = right
    pitchDeg: 0,        // + = nose up
    bankDeg: 0,         // + = banked right
    speedKt: 0,
    throttle: 0.55,     // 0..1
    verticalSpeedFpm: 0,
    fuelPct: 100,
    damagePct: 0,
    gearDown: false,
    flaps: false,
    stalled: false,
    onGround: true,
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

export function lerp(a, b, t) { return a + (b - a) * t; }

/**
 * Advance the plane one tick.
 * input: { throttleUp, throttleDown, pitchUp, pitchDown, steer } where
 * steer is -1 (left) .. +1 (right); dt is seconds.
 * Returns a list of event strings ('stall', 'fuel-low', 'fuel-empty') for
 * the caller to sound and display.
 */
export function stepPlane(p, input, dt, mission) {
  const events = [];
  const wasStalled = p.stalled;

  // --- throttle: W/S move the lever, it stays where the pilot leaves it.
  if (input.throttleUp) p.throttle = clamp(p.throttle + 0.45 * dt, 0, 1);
  if (input.throttleDown) p.throttle = clamp(p.throttle - 0.45 * dt, 0, 1);

  // --- fuel: full throttle drinks; empty tanks mean a glide, not a fall.
  const burn = (0.10 + p.throttle * 0.55) * dt * (mission.fuelBurn ?? 1);
  p.fuelPct = Math.max(0, p.fuelPct - burn);
  if (p.fuelPct <= 0 && p.throttle > 0) { p.throttle = 0; events.push('fuel-empty'); }
  else if (p.fuelPct < 20 && p.fuelPct + burn >= 20) events.push('fuel-low');

  // --- speed chases the throttle, faster when light on the lever.
  const targetSpeed = p.fuelPct <= 0 ? 0 : 42 + p.throttle * (MAX_SPEED_KT - 42);
  const accel = p.speedKt < targetSpeed ? 26 : 34;
  p.speedKt += clamp(targetSpeed - p.speedKt, -accel * dt, accel * dt);
  if (p.onGround && p.speedKt < 62) p.speedKt = Math.max(p.speedKt, 0);

  // --- stall: below 58 kt the wing quits, the nose drops, controls go mushy.
  p.stalled = !p.onGround && p.speedKt < STALL_SPEED_KT;
  if (p.stalled && !wasStalled) events.push('stall');

  // --- bank and turn: bank follows the stick, heading follows the bank.
  const steerAuthority = p.stalled ? 0.35 : 1;
  const targetBank = clamp(input.steer * 42, -42, 42) * steerAuthority;
  p.bankDeg = lerp(p.bankDeg, targetBank, clamp(3.2 * dt, 0, 1));
  const turnRate = p.bankDeg * 0.055 * (p.speedKt / CRUISE_SPEED_KT);
  p.headingDeg = clamp(p.headingDeg + turnRate * dt, -38, 38);

  // --- pitch: arrows pull the nose up or push it down; the wing answers
  // with climb only while it has speed, and sinks when it does not.
  const targetPitch = clamp(input.pitch * 14, -14, 14) * steerAuthority;
  p.pitchDeg = lerp(p.pitchDeg, targetPitch, clamp(2.6 * dt, 0, 1));
  const lift = p.stalled ? -1 : 1;
  const climbRate = lift * Math.sin((p.pitchDeg * Math.PI) / 180) * p.speedKt * 1.9
    + (p.stalled ? -620 : 0);
  p.verticalSpeedFpm = lerp(p.verticalSpeedFpm, climbRate, clamp(2 * dt, 0, 1));

  // --- move: forward along the heading, sideways with it, up with the climb.
  const speedMs = (p.speedKt * 0.514444);
  const headingRad = (p.headingDeg * Math.PI) / 180;
  p.z += Math.cos(headingRad) * speedMs * dt;
  p.x += Math.sin(headingRad) * speedMs * dt;
  if (!p.onGround) p.y += (p.verticalSpeedFpm / 60) * dt;

  // --- takeoff roll: the plane leaves the ground once it has the speed.
  if (p.onGround) {
    p.y = 0;
    if (p.speedKt >= 66 && p.pitchDeg > 2) { p.onGround = false; p.y = 2; }
  }
  return events;
}

/** Damage the airframe by `amount` (0..100); returns true when it is lost. */
export function hurtPlane(p, amount) {
  p.damagePct = clamp(p.damagePct + amount, 0, 100);
  return p.damagePct >= 100;
}

/** A landing attempt: returns 'perfect' | 'hard' | 'crash' with a reason. */
export function judgeLanding(p, runway) {
  const lateral = Math.abs(p.x - runway.x);
  const sink = -p.verticalSpeedFpm;
  if (lateral > runway.halfWidth + 26) return { verdict: 'crash', reason: 'off the runway' };
  if (p.speedKt > 148) return { verdict: 'crash', reason: 'too fast to land' };
  if (sink > 900) return { verdict: 'crash', reason: 'slammed into the strip' };
  if (sink > 520 || lateral > runway.halfWidth) return { verdict: 'hard', reason: 'a hard, crooked touchdown' };
  return { verdict: 'perfect', reason: 'greased it on the centreline' };
}
