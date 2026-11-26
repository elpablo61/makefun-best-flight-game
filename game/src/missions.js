// missions.js — the three sorties of Merpati Runway. One job: say what a
// sortie asks for, how long its course is, and what a flown ring or a good
// landing is worth. Same plane, same islands, three different decisions.

export const MISSIONS = [
  {
    id: 'coral-circuit',
    name: 'Coral Circuit',
    tagline: 'Eight rings over the lagoon, then grease it on the strip.',
    seed: 101,
    rings: 8,
    courseLengthM: 9800,
    fuelStartPct: 100,
    fuelBurn: 1.0,
    windKt: 0,
    weather: 'clear',
    briefing:
      'Take off from Merpati Field, thread all eight golden rings, and land ' +
      'on runway 09. Full tanks, calm air — a gentle first sortie.',
  },
  {
    id: 'twin-lagoon',
    name: 'Twin Lagoon Hop',
    tagline: 'Five rings between two big islands, on three-quarter tanks.',
    seed: 202,
    rings: 5,
    courseLengthM: 7600,
    fuelStartPct: 78,
    fuelBurn: 1.15,
    windKt: 12,
    weather: 'breeze',
    briefing:
      'Short tanks and a crosswind off the Twin Lagoon. Fly clean lines — ' +
      'every wasted turn is fuel you will want on final approach.',
  },
  {
    id: 'grey-squall',
    name: 'Grey Squall Landing',
    tagline: 'Four rings in rain and low cloud. Land it, or swim home.',
    seed: 303,
    rings: 4,
    courseLengthM: 6200,
    fuelStartPct: 62,
    fuelBurn: 1.3,
    windKt: 22,
    weather: 'storm',
    briefing:
      'A squall rolled in over the strip. Rings are low, the cloud base is ' +
      'lower, and the tanks are thin. Slow, steady, and on the centreline.',
  },
];

export function missionById(id) {
  return MISSIONS.find((m) => m.id === id) ?? MISSIONS[0];
}

/** A fresh score sheet for a sortie. */
export function createScore() {
  return { rings: 0, perfectRings: 0, missed: 0, points: 0, landings: 0 };
}

/** Points for a ring: a plain pass pays, a dead-centre pass pays half again. */
export function scoreRing(score, result) {
  if (result === 'perfect') { score.perfectRings++; score.rings++; score.points += 150; }
  else if (result === 'pass') { score.rings++; score.points += 100; }
  else if (result === 'miss') { score.missed++; }
  return score;
}

/** Landing bonus: smooth pays most, fuel left over pays the rest. */
export function scoreLanding(score, verdict, fuelPct, timeSec) {
  if (verdict === 'perfect') score.points += 250;
  else if (verdict === 'hard') score.points += 90;
  score.points += Math.round(fuelPct * 1.2);
  if (timeSec < 240) score.points += Math.round((240 - timeSec) / 4);
  score.landings++;
  return score;
}

/** Grade the sortie for the results screen. */
export function gradeSortie(score, ringsTotal, landed) {
  if (!landed) return 'DITCHED';
  const ratio = score.rings / Math.max(1, ringsTotal);
  if (score.perfectRings >= 3 && ratio >= 0.9) return 'ACE PILOT';
  if (ratio >= 0.75) return 'SOLID FLYER';
  if (ratio >= 0.5) return 'ROUGH BUT HOME';
  return 'LUCKY TO LAND';
}
