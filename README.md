# Senja Corsair — Bajak Laut Nusantara

![best-pirate-game-20261130-1000](https://make.fun/badge/best-pirate-game-20261130-1000.svg)
[![rank](https://make.fun/badge/best-pirate-game-20261130-1000/dikafebrianyanto-a11y/best-pirate-game-01/rank.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000)
[![reward](https://make.fun/badge/best-pirate-game-20261130-1000/dikafebrianyanto-a11y/best-pirate-game-01/reward.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000)

A pirate game for the [make.fun best pirate game bounty](https://make.fun/bounty/best-pirate-game-20261130-1000): sail the charted Sea of Senja, fight enemy sails on the horizon, and trade cargo between three harbours.

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts` and visit http://localhost:8080). No network, no build step.

- **W / S** — raise or lower the sails
- **A / D** — rudder
- **Mouse** — aim the broadside (the dashed arc on the water shows where the balls will land)
- **Click / Space** — fire
- **E** — dock at a harbour to sell cargo, hire crew, and repair the hull
- **P** — pause · **M** — mute · **R** — restart

## The game

- **Wind that matters**: the breeze veers and gusts; running before it is fast, beating into it is a crawl. The wind rose in the corner tells you where it stands.
- **Cargo against speed**: every ton in the hold drags the hull slower and duller on the helm. Rum, rempah and sutra fetch different prices at each of the three ports — sail the triangle, sell high.
- **Crew against guns**: more hands aboard means faster reloads and slow repairs, but every port call pays their wages.
- **A sea worth exploring**: three harbours, reefs that tear hulls, drifting storms, floating barrels and treasure chests, and enemy sloops, galleons and ghost ships that close in as your plunder grows.
- **Ranks**: from Anak Buah to Legenda Senja as the gold piles up.

## Layout

- `game/index.html` — the page
- `game/src/config.js` — every tuning number, colour and name
- `game/src/random.js` — seeded random source
- `game/src/wind.js` — the wind and the point of sail
- `game/src/world.js` — the state and the step: ships, sea, economy
- `game/src/ai.js` — the autopilot that sails the staged screenshot scenes
- `game/src/render.js` — everything the eye sees: chart sea, ships, cannon arc, HUD
- `game/src/audio.js` — sound synthesized live with WebAudio
- `game/src/input.js` — keyboard and mouse, reduced to one helm
- `game/src/shots.js` — the staged scenes behind `?shot=sail|battle|port|storm`
- `game/src/main.js` — the loop: helm, world, paint
- `main.ts` — the entrypoint: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`

Screenshots are staged scenes played forward by the game's own rules and autopilot (`shots.json`), taken in a desktop browser.

## License

MIT — see [LICENSE](LICENSE).
