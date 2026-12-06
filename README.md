# SimTown Web

A browser city builder in the style of SimCity BuildIt, with a GTA-style **Roam mode** where you
pick a character and walk or drive around the city you built.

Buildings and cars are Blender models (`public/models/*.glb`, generated headless by
`tools/make_heroes.py` and `tools/make_more.py`, e.g.
`blender -b -P tools/make_more.py -- cars`). The 8 Roam characters come from `tools/make_chars.py`.
Procedural three.js models remain as a fallback and for pedestrians, trees and terrain.

```powershell
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

## Builder mode

| Input | Action |
| --- | --- |
| Drag | pan |
| Wheel / pinch | zoom |
| Right-drag, Q / E | rotate and tilt |
| WASD / arrows | pan |
| R, Enter, Esc | rotate, confirm, cancel while placing |

Features: roads with auto-tiling, 3x3 to 4x4 footprints, 8 house levels (cottage to skyscraper),
10 factories making raw materials, 7 stores making goods from them, upgrade materials, a warehouse with
capacity, trade orders, power / water / sewage / waste, fire / police / health / education coverage,
parks and landmarks that raise happiness, pollution, land expansion by parcel, XP and levels with unlocks,
SimCash to skip timers, a goal chain, day and night, offline progress, autosave (localStorage).

**Trade & Vu** (build menu tab):
- Global Trade HQ: a 5-slot market stall to sell your goods, plus listings from other mayors to buy.
- Trade Depot: barter offers from travelling traders.
- Cargo Port (must touch the coast): a ship docks with 3 crates to fill before it leaves.
- Cargo Airport: send planes on 3 routes for rare rewards.
- Vu Tower: launch a meteor, tornado or giant lizard on your own city, repair the damage with
  materials and earn Vu Passes to spend in the Vu shop.

**Specializations** (Specialize tab): Entertainment, Education, Transportation and Beach buildings
that boost the population of nearby homes (capped per category).

**Expansion items:** new land needs Bulldozers, Road Rollers and Excavators; a bigger warehouse needs
Cameras, Locks and Bars. They drop from taxes, orders and missions, and missing ones can be bought with SimCash.
**Daily rewards** (7-day streak) and the **Mayor's Pass** (tasks give points, 25 reward tiers) are in the top bar.

**Production slots:** factories run all their slots at the same time (3, up to 6); stores make one item at a
time from a queue (4, up to 9). Extra slots cost Simoleons or SimCash.

**Contest of Mayors** (🏆, level 5+): a 2-day contest against 9 AI mayors. Take one timed task at a time
(12 per contest) to earn points. Prizes by rank; the top 3 move up a league (Bronze to Legends), the bottom 2 move down.

**City profile** (🏛️): rename your city, see its stats and claim 13 achievements with 5 tiers each.

**Weather and music:** clear, cloudy, rain and thunderstorms (snow in winter), with darker skies, lightning, rain
sound and generated background music that changes at night. All can be switched off in Settings.
Test link: `?weather=rain`, `storm`, `snow` or `cloudy`.

## Roam mode

Press **Roam**, choose one of 8 characters. WASD, Shift to run, Space to jump, mouse to look
(click to capture), **E** to enter or leave any car (parked or in traffic), **F** to inspect and use
the building next to you, **B** to go back. Walk up to a coin bubble to collect taxes by hand.
**Missions:** glowing markers appear around town. Walk or drive into one to take the job: Courier
(package from A to B), Taxi fare and Street race (both need a car), Tax rounds (visit homes for tips).
Each is timed, with an arrow, a beam and a minimap route. Pay scales with distance, level and time left,
and each character has a specialty type that pays 1.5x. **M** cancels.
Touch controls (joystick and look pad) appear on touch devices.

## Layout

- `src/data.js` building catalog, items, balance
- `src/game.js` rules, economy, save / load
- `src/city.js` 3D city, camera, placement tools, bubbles
- `src/buildings.js`, `src/models.js` procedural models, cars, humans
- `src/gfx.js` renderer, sky, day/night, terrain, water
- `src/roam.js`, `src/traffic.js` roam mode, AI traffic and pedestrians
- `src/ui.js`, `src/ui2.js`, `src/style.css` HUD, menus, trade / Vu / pass screens
- `src/features.js` trade, disasters, daily rewards, Mayor's Pass, item drops
- `src/fx.js` disaster effects, damage, port ship and airport plane
- `src/missions.js` roam missions
- `src/extras.js`, `src/ui3.js` Contest of Mayors, achievements, city profile, weather state
- `src/weather.js`, `src/music.js` rain / snow / lightning visuals, generated music and rain sound
- `tools/*.py` Blender scripts that generate `public/models/*.glb`

Debug hook: `window.__sim` exposes game state and a `step(dt)` function.

## Deploy (Cloudflare Pages from GitHub)

Workers & Pages, Create, Pages, Connect to Git, pick this repo, then:

- Framework preset: Vite (or None)
- Build command: `npm run build`
- Build output directory: `dist`

Every push to `main` redeploys.
