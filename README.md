# 🏮 Lanternfall Tactics — hold the drowned causeway

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/renprayoga/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/renprayoga/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

An original turn-based grid tactics game for the
[make.fun best turn-based tactics game bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
The tide took the causeway towns; five lantern-keepers hold the last lit
road against the Drowned, who come up out of the marsh at dusk.

## The game

- **Initiative turn order** — heroes and enemies act interleaved by speed,
  shown live in the top bar; slowed units slip down the order.
- **5 hero classes** — Warden, Lantern Archer, Tidecaller, Ember Alchemist,
  Skirmisher — each with a cooldown ability: Aegis Lantern shields, Flare
  Volley and Cinder Flask burn a 3×3, Tidal Push shoves enemies back,
  Second Wind heals and moves again.
- **Terrain that matters** — reedwood cover (−35% damage, costs 2 to enter),
  high stone (+1 range, +2 damage), lantern shrines that heal, deep water
  and ruined walls that block movement and line of sight.
- **4 enemy kinds + a boss** — Marsh Husks, ranged Gloam Spitters, Drowned
  Brutes, fast Lantern Wraiths and the Drowned King. The AI evaluates every
  reachable tile: it hunts wounded heroes, finishes kills, keeps its
  distance when ranged, and prefers cover and high ground.
- **3 missions that end** — clear the causeway, hold the shrine for 8
  rounds (or clear it), then slay the Drowned King. Win, lose, score,
  campaign carry-over of wounded keepers.
- **Readable tactics UI** — blue move range with path preview, red attack
  range with damage forecasts, unit card, both rosters with HP bars,
  battle log, floating damage, particles, generated sound.
- **Keyboard + mouse** — click tiles, or arrows + Enter; `A` attack,
  `Q` ability, `U` undo move, `Space` end turn, `H` help, `R` restart.

## Run it

Serve `game/` with any static server and open `index.html` — no build step,
no network requests, everything (art, sound) is generated in code.

```sh
npx serve game        # or: python3 -m http.server -d game
```

`main.ts` (Node 22) is the hand-in program: it copies `game/` and
`screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes
`dossier.json` via the kit's `vendor/makefun-game.ts`, copied unchanged.

## Layout

- `game/index.html` + `game/tactics.js` — the whole game, plain static files
- `screenshots/` — 4 real renders of the game (title, move range, ability
  targeting, victory)
- `main.ts`, `vendor/makefun-game.ts` — hand-in program and kit library

MIT licensed. All names, art, sounds and maps are original.
