# IRONWAKE — Overhaul contract ("four acts")

This document extends `ARCHITECTURE.md`. Where they disagree, this one wins.
Goal: move the whole game (stage structure, art direction, score, sound) up a class while keeping the
contracts that already work. Everything stays ORIGINAL IP (see AC6_BENCHMARK §5).

## 1. What was wrong with the previous version

1. One look for the whole mission: brown dusk, low contrast, everything the same value.
2. Stage = three kill counters in a row in the same yard. No escalation, no surprise, no landmark event.
3. Score and effects were synthesized live in the browser: thin, "chip-like", little dynamics.
4. HUD bars cover the player's legs; the weapon read-outs crowd the reticle.
5. Mech close-ups: plates look near-new, legs boxy, rival less detailed than the player.

## 2. Mission structure (single 500 m arena, four acts)

Stage ids are the contract. **Never compare stage NUMBERS for meaning; use `mission.logic.current.id`.**

| # | `def.id` | Act title (EN / JP) | Objective | Mood | What changes in the world |
|---|---|---|---|---|---|
| 0 | `mt_squad` | SLACK TIDE / 凪 | Destroy the PICKET squad (5 `mt`, drones harass) | `dusk` | Landing. Long orange raking light, calm sea. |
| 1 | `relays` | BLACKOUT / 灯火管制 | Destroy 3 relay generators (`turret`) | `storm` | The ash storm front arrives: cold blue-slate, wind, lightning. Every relay destroyed blacks out one sector of the port's floodlights. |
| 2 | `heavy` | BULWARK / 城塞 | Destroy the siege walker HV-9 "BULWARK" (`heavy`) | `night` | Grid is dead: near-dark, searchlights, emergency red beacons, muzzle flash carries the frame. |
| 3 | `boss` | CINDERHOUND / 燼の猟犬 | Destroy the rival rig (`boss`) | `furnace` | The blast furnace is tapped: molten slag runs down the channels, the sky glows red from below, telegraphed slag eruptions. |

- Act changes are EVENTS: 2-4 s, player keeps control, title card + radio + stinger + mood crossfade.
- **Checkpoints:** starting an act stores a checkpoint. After MISSION FAILED the results screen offers
  RETRY FROM CHECKPOINT (act start, AP at least 60 %, ammo refilled, kits at least 1) and RESTART MISSION.
  Using a checkpoint caps the rank at A and is shown on the results screen.
- Par time 420 s, time limit 1200 s. A competent first run is 7-10 minutes.

## 3. Shared API

| API | Owner | Meaning |
|---|---|---|
| `game.env.setMood(name, seconds = 4)` | render | `dusk`, `storm`, `night`, `furnace`. Crossfades sky, fog, key/fill light, IBL, grade, weather. `seconds = 0` snaps. Unknown name = `console.warn`, no change. |
| `game.env.mood` | render | name of the current (target) mood |
| `game.env.lightning(strength = 1, dir?)` | render | one lightning flash (sky + key light pulse). Thunder is audio's job, through the event below. |
| event `env:lightning` | render | `{strength, distance}` |
| event `mission:stage` | mission | `{stage, def, checkpoint}` — kept. `def` has `id, act, title, jp, objective, objectiveJp, mood, target, count` |
| event `mission:act` | mission | `{index, id, def}`, emitted once when the act title should appear |
| event `mission:relay-down` | mission | `{index, pos, remaining}` |
| `game.retryCheckpoint()` | mission | restarts at the stored act |
| `game.mission.checkpoint` | mission | `null` or `{stage}` |
| `game.hazards` (`src/world/hazards.js`) | stage | `setAct(id, seconds)`, `eruptions`: pooled, telegraphed ≥ 1.2 s, damages player AND enemies |
| event `hazard:warn` / `hazard:erupt` | stage | `{pos, radius, kind, seconds}`; `warn` with kind `melt` = the player's rig stands in an open slag channel |
| `game.arena.setPower(sector 0-2, on)` | arena | floodlight sector on/off with a flicker; `setSlag(0..1, seconds)` raises the molten-metal glow and flow |
| enemy type `heavy` | enemies | HV-9 "BULWARK" / バルワーク, manifest id `enemy_heavy` |
| events `heavy:intro`, `heavy:shield-break`, `heavy:phase` | enemies | `{enemy, phase?}` |

Any consumer must tolerate a missing API (`game.env.setMood?.(…)`): lanes land at different times.
New radio keys (text in `src/ui/radio.js`, voice in `assets/audio/vo`): `storm`, `relay_first`, `heavy`,
`heavy_shield`, `heavy_down`, `furnace`, `checkpoint`.

## 4. Art direction per mood

| | key light | fill | haze | accent | contrast target |
|---|---|---|---|---|---|
| `dusk` | #FFB070 low sun, strong | #5C6E84 | warm sun side / slate storm side | safety orange | bright sky, long shadows, clear value separation |
| `storm` | #9FB4C8 weak, soft | #3C4A5A | dense, blue-slate, fast ash | sodium lamps #FFB347 | silhouettes in layers, lightning reveals depth |
| `night` | #6F8FB8 thin moon rim | #1A222C | thin, near-black | searchlight #DCE8F0, beacon #FF2A2A | darkest act; rigs always readable by rim + lamps |
| `furnace` | #FF6A2A from the furnace side feel | #3A1A14 | ember-filled, red-orange low, black high | molten #FFD27A | hot vs. black, the most saturated act |

The sun DIRECTION is constant in every mood (the far shadow cascade is baked once): moods change colour,
intensity, fog, sky and grade. Gameplay readability beats mood: enemies and the player rig must separate
from the background by ≥ 25 display-luma levels at 60 m in every mood.

## 5. Sound direction

- **Score "PIER SEVEN"**: original, hybrid orchestral-industrial, D minor/phrygian home key. One 4-note
  motif (the "WAKE motif") must appear, transformed, in every cue. Cues: title, briefing, act 1-4,
  boss phase 2, victory, defeat, results. Composed in Python, rendered offline from sampled instruments
  (MIT/CC0 soundfonts) + custom synthesis, mixed with convolution reverb, mastered.
- Loops must be sample-exact; combat cues have at least a calm and a full-intensity version of the SAME
  length and tempo so they crossfade in sync.
- Loudness: music −18 ±1 LUFS integrated per combat cue, true peak ≤ −1 dBTP. SFX peaks sit above the score.
- **SFX**: rendered offline too, layered (transient / body / mechanical / tail), 2-4 variants for
  frequent sounds. The live synth remains the fallback when a sample cannot be decoded.

## 6. Budgets (updated)

- Single-file build: **warn > 36 MB, fail > 42 MB** (the game is opened from disk). New raw bytes: music ≤ 13 MB, SFX ≤ 3 MB, VO ≤ 0.2 MB,
  heavy ≤ 1.0 MB, mech re-bake ≤ +2.0 MB total, arena ≤ +0.8 MB.
- Unchanged: ≤ 600 draw calls, ≤ 3.0 M triangles in the scene pass, constant light count, no per-frame
  allocations, no `Math.random` / `Date.now` in `src/`, leak-free restarts, determinism.
- Decoded audio in memory ≤ 180 MB.

## 7. Files per lane

| Lane | Owns |
|---|---|
| render | `src/render/*` (new `moods.js`) |
| stage | `src/game/*`, `src/world/hazards.js`, `src/core/engine.js` (`retryCheckpoint` only), `src/ui/radio.js`, `tools/smoke.mjs`, `tests/mission.test.mjs` |
| heavy | `src/enemies/heavy.js`, `src/enemies/*`, `blender/enemies/build_heavy.py`, `assets/enemies/*` |
| arena | `src/world/*` except hazards, `blender/arena/*`, `assets/arena/*` |
| mech | `blender/mech/*`, `assets/mech/*`, `src/mech/rig.js` visuals |
| vfx | `src/fx/*`, `src/weapons/*`, `src/player/*` |
| ui | `src/ui/*` except radio, `css/*` |
| music | `assets/audio/score/*`, `src/audio/music.js`, `src/audio/score.js` |
| sfx | `assets/audio/sfx/*`, `src/audio/*` except music/score, `assets/audio/vo/*` |
| shared, append-only | `src/manifest.js`, `src/main.js`, `src/scenes/shots.js` |
