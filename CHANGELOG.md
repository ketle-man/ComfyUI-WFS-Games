# Changelog

The pack version (`pyproject.toml`) changes with every release. Each game also has its own `version` in its `game.json`, which changes only when that game changes. Games keep being improved after release; each entry below lists the games it touched with their new game versions.

## v0.9.0 — Flick Heart & Vector Horizon (games 12-13)

- **Flick Heart** (`flick`, game 0.8.1) — new: a supercar eraser battle from the late-1970s supercar boom.
  - Kaede flicks little rubber supercars with the back of a click pen across 5 tables (candy shop bench, round cafe table, lecture hall desk, L-shaped office desk, championship final). Knock every rival off the desk; falling off costs a spare eraser.
  - 6 original eraser cars with their own weight and slide, and a tune-up after each win (staple runners, glued tires, lead weight, stronger pen spring, hollowed-out body). Rivals read the physics before every shot.
  - Two modes: CLASSIC with plain one-color rubber erasers, and SPECIAL with full-color painted cars and desk items (WARP, DOUBLE SHOT, WEIGHT, PITFALL).
  - Every car, prop and the pen is drawn with sprite stacking; the cars' slice strips are made by `tools/flick_cars.py`. Kaede's faces are drawn with ComfyUI (`tools/flick_faces/`).
  - Chiptune BGM written for this game (`songs.js`); `tools/song_overlap.mjs` checks that a game's songs are not too close to the songs of the other games.
  - Images: Kaede at every win (a private photo when no spare was lost), the ending and a defeat scene.
- **Vector Horizon** (`vector-horizon`, game 0.3.0) — new: a 3D neon wireframe shooter built with three.js, ported from a standalone React + three.js project to a native ES-module WFS game.
  - Pilot Mio flies the VX-84 interceptor through six sectors — Synthwave Horizon, Cyber Metropolis, Orbital Matrix, Crimson Wasteland, Verdant Ruins and Stratosphere Range — each ending with its own boss. The ship AI VEGA briefs her before each sector and talks after each clear.
  - The last three sectors are ground wars: tank columns, four-legged walkers and missile pods fire shells, bursts and homing missiles.
  - Mouse aiming with `WASD` / arrow steering, a lock-on homing volley (up to 6 targets), barrel roll and combos. Menus work with the keyboard; a gamepad also works.
  - 5 pink hearts per sector: collect all 5 for a private photo of Mio instead of the victory shot.
  - On game over: continue from the sector start (score back to the sector start) or give up (generates the defeat scene).
  - Mio's faces for the dialogue box are drawn with ComfyUI (`tools/vector_faces/`).
  - Fixes from the port: meshes and GPU buffers are freed when enemies leave, rendering stops while paused, keys are released when the window loses focus.
  - three.js r186 post-processing addons (EffectComposer, RenderPass, UnrealBloomPass, RoomEnvironment) are vendored in `web/vendor/three/addons/`.
- README: Flick Heart and Vector Horizon rows, controls and screenshots; a three.js third-party note.

## v0.8.0 — Lucky Heart (game 11)

- **Lucky Heart** (`slot`, game 0.1.5) — new: a casino slot machine with dealer Cecile.
  - 3 reels, 5 paylines (BET 1-3). The result is drawn when the lever is pulled; reach slows the last reel. Lever and round stop buttons on the machine, auto play and cash out on keys.
  - Every line-up of 3 symbols generates an image of Cecile themed on that symbol (7 symbols). Collecting all 7 gives the ending; cashing out a farewell; running out of coins a closing-time scene.
  - Cecile is drawn with ComfyUI and animates: she breathes and blinks, dances while the reels spin and reacts to reach, wins and losses. Her expressions redraw only the eyes and mouth, so her face never changes size.
  - Modern blue machine graphics: chrome frames, backlit reels, LED rings that follow the game state, 7-segment digits, glowing buttons, a double flash on every win. Only the reel symbols are pixel art.
  - Generated BGM for each scene (title, play, jackpot fanfare, ending, closing time) and sound effects (lever, reel spin, stop, reach, coins and more).
  - The generation workflows and scripts for Cecile's frames are in `tools/slot_cecile/`.
- README: a screenshot of every game (`docs/images/`).

## v0.7.0 — Tarot Heart (game 10)

- **Tarot Heart** (`tarot`, game 0.2.0) — new: a one-on-one fighting game with the 22 Major Arcana as fighters.
  - All 22 fighters are pixel-art chibi sprites (41 poses each), drawn with ComfyUI from the game's joint-angle puppet; held weapons are drawn into the art.
  - Arcade (ladder), versus (CPU / 2 players) and practice modes; move list; character voices; generated BGM; images of the winner generated with ComfyUI.
  - Graphics are fixed to the chibi pixel sprites. The experimental styles (hand-drawn, pixelated puppet, tall pixel art, high-resolution puppet) and their data were removed before release.

## v0.6.1 — Variant Heart card title fix

- **Variant Heart** — fixed the title on its Game-tab card.

## v0.6.0 — Variant Heart (game 9)

- **Variant Heart** — new: an all-direction shooter with transforming mechs drawn with sprite stacking.

## v0.5.0 — Shutter Heart redesign, Dungeon Heart

- **Shutter Heart** — redesigned.
- **Dungeon Heart** — new: a 3D maze RPG (three.js).

## v0.4.1 — Knight Heart title screen fix

- **Knight Heart** — fixed the title screen.

## v0.4.0 — Smash Heart & Knight Heart (games 5 and 6)

- **Smash Heart**, **Knight Heart** — new.

## v0.3.0 — Prompt Typer & Sky Heart (games 3 and 4)

- **Prompt Typer**, **Sky Heart** — new.

## v0.2.0 — Turbo Heart (game 2)

- **Turbo Heart** — new.

## v0.1.0 — Star Formation

- First release with **Star Formation**.
