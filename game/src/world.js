// world.js — the Merpati archipelago: seeded islands, lagoon sea and the
// runway strip. One job: answer "how high is the ground here?" and "where
// does that world point land on the screen?" so the renderer and the crash
// checks agree about the same world.

/** Tiny deterministic RNG so every sortie flies the same islands. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Build the archipelago for a mission. Islands are gaussian bumps along the
 * course; the runway island sits at the end, flat and wide, so a landing is
 * always possible on something the pilot can see from far away.
 */
export function buildWorld(seed, courseLengthM) {
  const rnd = mulberry32(seed);
  const islands = [];
  // A scatter of small islets off the course line, for the eye.
  for (let i = 0; i < 26; i++) {
    const z = 300 + rnd() * (courseLengthM - 600);
    const side = rnd() < 0.5 ? -1 : 1;
    islands.push({
      x: side * (260 + rnd() * 900),
      z,
      radius: 90 + rnd() * 260,
      heightFt: 90 + rnd() * 420,
      hue: 96 + Math.floor(rnd() * 28),
    });
  }
  // Two big islands the course threads between, so the terrain reads.
  islands.push({ x: -420, z: courseLengthM * 0.38, radius: 520, heightFt: 640, hue: 108 });
  islands.push({ x: 460, z: courseLengthM * 0.62, radius: 560, heightFt: 720, hue: 100 });
  // The runway island: a long flat ridge the strip sits on.
  islands.push({ x: 0, z: courseLengthM, radius: 700, heightFt: 60, hue: 88 });
  return {
    seed,
    courseLengthM,
    islands,
    runway: {
      x: 0,
      zStart: courseLengthM - 60,
      zEnd: courseLengthM + 640,
      halfWidth: 34,
      headingDeg: 0,
    },
  };
}

/** Ground height in feet at world (x, z). Sea level is 0. */
export function groundHeightFt(world, x, z) {
  let h = 0;
  for (const isl of world.islands) {
    const dx = (x - isl.x) / isl.radius;
    const dz = (z - isl.z) / (isl.radius * 1.6);
    const d2 = dx * dx + dz * dz;
    if (d2 < 4) h += isl.heightFt * Math.exp(-d2 * 1.4);
  }
  return h;
}

/** Is the point over dry land (ground above a wading 4 ft)? */
export function isLand(world, x, z) {
  return groundHeightFt(world, x, z) > 4;
}

// ---------------------------------------------------------------- projection

export const FOCAL = 620; // perspective focal length in screen pixels

/**
 * Project a world point to the screen. cam is {x, y, z, headingDeg};
 * horizonY is the screen y of the horizon, cx the screen centre x.
 * Returns {sx, sy, scale, dz} or null when behind the camera.
 */
export function project(cam, wx, wyFt, wz, cx, horizonY) {
  const dz = wz - cam.z;
  if (dz < 8) return null;
  // Rotate the world offset by -heading: forward along the nose, lateral
  // across it. A turn swings the whole world sideways, as it should.
  const headingRad = (cam.headingDeg * Math.PI) / 180;
  const dx = wx - cam.x;
  const relX = dx * Math.cos(headingRad) - dz * Math.sin(headingRad);
  const forward = dz * Math.cos(headingRad) + dx * Math.sin(headingRad);
  if (forward < 8) return null;
  const scale = FOCAL / forward;
  // 1 foot of altitude = 0.55 screen px at scale 1; 1 metre lateral = 1.0.
  const sx = cx + relX * scale;
  const sy = horizonY - (wyFt - cam.y) * 0.55 * scale;
  return { sx, sy, scale, dz: forward };
}

/** Screen y of the horizon for a camera altitude (higher = horizon lower). */
export function horizonYFor(camYFt, canvasH) {
  return canvasH * 0.42 + clamp01(camYFt / 2600) * canvasH * 0.30;
}

export function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
