// rings.js — the golden rings of a sortie. One job: lay a fair course the
// pilot can actually fly (gentle curves, generous gates) and call each pass.
import { mulberry32 } from './world.js';

export const RING_RADIUS_M = 46;

/**
 * Lay `count` rings along the course, ending just before the runway.
 * The first ring is dead ahead and level, so a new pilot's first seconds
 * already feel like flying; later rings wander in a smooth sine so the
 * pilot banks instead of sawing the stick.
 */
export function buildRings(seed, count, courseLengthM) {
  const rnd = mulberry32(seed + 77);
  const rings = [];
  const span = courseLengthM - 1400;
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const z = 900 + t * span;
    const wander = i === 0 ? 0 : Math.sin(t * Math.PI * 2.2 + rnd() * 0.6) * 210;
    const alt = 420 + Math.sin(t * Math.PI * 1.6) * 260 + (rnd() - 0.5) * 120;
    rings.push({
      index: i,
      x: wander,
      yFt: Math.max(220, alt),
      z,
      radiusM: RING_RADIUS_M,
      passed: false,
      perfect: false,
      lit: false,
    });
  }
  return rings;
}

/**
 * Check the plane against the next unpassed ring. A pass is called the
 * moment the plane's z crosses the ring's z: distance in the ring's plane
 * decides perfect (through the middle third) or plain, and a miss is just
 * a miss — the sortie goes on, the pilot chases the next one.
 * Returns 'perfect' | 'pass' | 'miss' | null.
 */
export function checkRingPass(plane, rings) {
  const next = rings.find((r) => !r.passed);
  if (!next) return null;
  if (plane.z < next.z) return null;
  next.passed = true;
  const dx = plane.x - next.x;
  const dy = plane.y - next.yFt;
  const dist = Math.hypot(dx, dy * 0.305); // feet -> metres for the y axis
  if (dist <= next.radiusM) {
    next.hit = true;
    next.perfect = dist <= next.radiusM * 0.34;
    return next.perfect ? 'perfect' : 'pass';
  }
  next.hit = false;
  return 'miss';
}

/** The next ring the pilot should chase, or null when the course is done. */
export function nextRing(rings) {
  return rings.find((r) => !r.passed) ?? null;
}

/** How many rings the pilot actually flew through (perfect counts too). */
export function ringsPassed(rings) {
  return rings.filter((r) => r.hit === true).length;
}
