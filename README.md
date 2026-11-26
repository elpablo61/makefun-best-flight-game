# Merpati Runway — Island Hop Flight

[![best flight game](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/elpablo61/makefun-best-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/elpablo61/makefun-best-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A complete, original flight game that runs offline in a desktop browser from
static files — no build step, no network request, no library.

## The game

You are the pilot of the **Merpati**, a small coral-red island-hopper, flying
over a tropical archipelago of turquoise lagoons and green islands. Take off
from Merpati Field, thread the golden rings, mind your fuel and the wind, and
put her down on runway 09.

- **Three sorties, three decisions:** Coral Circuit (8 rings, calm air),
  Twin Lagoon Hop (5 rings, crosswind, three-quarter tanks), Grey Squall
  Landing (4 low rings in rain, thin tanks).
- **A flight model with teeth:** throttle discipline matters — too slow and
  the wing stalls, too fast and you overshoot the rings and the runway.
  Fuel, damage, wind, and a landing judged on speed, sink rate and
  centreline.
- **Chase view, lit cockpit:** the aircraft in frame over recognisable
  terrain, a runway or a target ring ahead, and altitude, speed, heading,
  vertical speed, fuel and throttle on the HUD — plus an artificial horizon
  and stall / fuel / gear lamps.
- **Procedural sound:** engine hum, ring chimes and warnings synthesised
  live with the Web Audio API. No audio files.

## Controls

- **W / S** — throttle up / down
- **Arrow Up / Down** — pitch up / down
- **Arrow Left / Right** or **A / D** — bank and turn (mouse steers too)
- **G** — landing gear · **P** — pause · **R** — restart · **M** — mute
- **1–3** — pick a sortie · **Space** — take off

## Play it

```sh
node serve.ts   # or: python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

Screenshot staging for the maker: `game/index.html?shot=1` (cover, mid-flight),
`?shot=2` (title), `?shot=3` (final approach), `?shot=4` (results), and
`?auto=1` hands the stick to a gentle autopilot for playtesting.

## Layout

- `game/index.html` — the page and canvas
- `game/src/main.js` — screen states, input, crash / ring / landing checks
- `game/src/plane.js` — the flight model (throttle, stall, bank, climb)
- `game/src/world.js` — seeded archipelago, ground height, projection
- `game/src/rings.js` — ring course and pass detection
- `game/src/missions.js` — the three sorties and scoring
- `game/src/render.js` — sky, sea, terrain, plane, cockpit, HUD
- `game/src/audio.js` — procedural Web Audio sounds
- `main.ts` — the hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## License

MIT — see [LICENSE](LICENSE).
