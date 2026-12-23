<div align="center">

# ◈ CUBEVERSE

### Twist. Learn. Master.

**A browser-based twisty-puzzle studio: 3D cubes, polyhedral puzzles, shape-shifting engines, shape mods, cuboids, tutorials, scrambles, and a speed timer.**

[Launch Cubeverse](https://rajathgadagkar.github.io/cubeverse/) · [View source on GitHub](https://github.com/rajathgadagkar/cubeverse)

[![GitHub Pages](https://github.com/rajathgadagkar/cubeverse/actions/workflows/deploy.yml/badge.svg)](https://github.com/rajathgadagkar/cubeverse/actions/workflows/deploy.yml)
[![MIT License](https://img.shields.io/badge/License-MIT-79d6b5.svg)](LICENSE)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-f1d36b.svg)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Live](https://img.shields.io/badge/Live-GitHub%20Pages-67b9f5.svg)](https://rajathgadagkar.github.io/cubeverse/)

</div>

---

## About

Cubeverse is a free, local-first twisty-puzzle studio. It brings interactive 3D puzzles, algorithm practice, scrambles, guided learning, and speedcubing sessions together in a responsive browser app.

The project uses a dedicated Three.js engine for NxN cubes, Mirror Cube, cuboids, and custom convex-piece geometry for Axis and Windmill shape mods; cubing.js provides supported polyhedral and specialist puzzle models. The studio waits for a real 3D canvas before reporting a cubing.js model as ready. A model that cannot render is surfaced as an error rather than silently labelled ready.

## What works now

| Puzzle family | Current implementation |
|---|---|
| **2×2–20×20 cubes** | Instanced Three.js rendering, orbit/zoom, outer turns, wide turns, depth turns, and odd-cube slices. |
| **Mirror Cube** | Metallic, variable-piece-size 3×3 model with tracked outer-layer moves and 3×3 event scrambles. |
| **Cuboids** | 2×2×3, 3×2×3, and 3×3×4 models, with axis-dependent legality checks and local legal-turn scrambles. |
| **Polyhedral models** | Pyraminx, Megaminx, Skewb, FTO, Kilominx, and Gigaminx have verified 3D rendering. Baby FTO / Skewb Diamond has its own 14-piece engine; Master Tetraminx remains planned. |
| **Shape-shifting models** | Square-1 has a dedicated sector-piece 3D renderer, legal 30° piece-boundary layer turns, a gated 180° slash, shape-state tracking, scrambles, and inverse playback. |
| **Clock** | Dedicated two-sided 18-dial model with 14 independent positions, four coupled pins, corner-wheel mechanics, WCA notation, scrambles, inverse solving and a 3D renderer. |
| **Shape mods** | Axis, Windmill and Fisher use clipped convex piece geometry with directional layer drags, algorithms, inverse-solve playback, and event scrambles. Ghost has an experimental offset-layer prototype with live drag previews, three custom horizontal turn increments and alignment-gated side/slice turns; exact manufacturer-specific piece-cut geometry is still under refinement. |
| **Other planned puzzles** | Gear, Helicopter, Ivy, Rex, Mastermorphix, and additional cuboids remain on the roadmap. |

Supported cubing.js models are validated in a browser test by waiting for their actual 3D canvas and screenshot output, not merely checking that a custom element exists. Puzzle IDs that do not render in the current CDN build are marked planned rather than ready. cubing.js publishes the supported TwistyPlayer puzzle IDs and 3D visualization API in its documentation: [TwistyPlayer](https://js.cubing.net/cubing/twisty/) · [API reference](https://js.cubing.net/cubing/api/interfaces/twisty.TwistyPlayerConfig.html).

## Features

- **Interactive 3D studio:** orbit, zoom, and reset the view.
- **Notation practice:** apply legal moves, enter algorithms, undo, and reverse tracked move sequences, including WCA Clock notation.
- **Scramble generation:** event-based random-state scrambles for supported WCA events, including Baby FTO and Clock where the connected scramble library supports them; dedicated piece-aware Square-1 scrambles; size-scaled 8×8–20×20 practice scrambles that mix outer, inner and wide turns; and cuboid practice scrambles generated only from dimension-legal turns.
- **Beginner academy:** seven guided 3×3 lessons with explanations and algorithms.
- **Speed timer:** optional 15-second inspection, +2/DNF rules, recent solves, personal bests, Ao5 and Ao12, plus named practice sessions with solve-count and average-time goals.
- **Local-first progress:** theme, lessons, solve records, and named practice sessions stay in browser storage. Group attempts into puzzle-specific sessions, set optional solve-count and average-time goals, review per-puzzle solve-time trends, export a versioned JSON backup, import and merge backups safely, or export solve records as CSV. Version 2 backups retain sessions and remain compatible with version 1 imports. No account is required.

## Baby FTO engine

Baby FTO is the two-layer Face-Turning Octahedron, also known as the Skewb Diamond. It has six corner pieces and eight triangular face-centre pieces, with four independent 120° face-turn axes. Opposite-face turns are redundant, so Cubeverse exposes the four fixed-face turns `L`, `R`, `D`, and `B`, each with an inverse. The renderer and piece transformations use cubing.js's dedicated `baby_fto` PuzzleGeometry definition (the Skewb Diamond geometry), not the standard three-layer FTO model. Cubeverse adds its own move validation, face controls, move history, algorithm entry, inverse playback, reset and random-state scramble integration via the `baby_fto` event.

## Redi Cube engine

Redi Cube is modeled as eight fixed corner pieces and twelve edge pieces, with no movable centres. A corner turn rotates one vertex mechanism by 120° or 240° and cycles its three adjacent edge pieces. The dedicated renderer shows corner and edge cubies, animates a turn around the vertex-to-opposite-vertex axis, and supports direct corner picking, corner controls, custom notation, scrambles, inverse playback and reset. Cubeverse notation uses face-based corner labels such as `URF`, `URF'`, `ULF`, and `DLB2`; the face letters identify the three faces meeting at the turned corner.

The displayed geometry is a stylised cubie approximation of the Redi mechanism, not a dimensionally exact reconstruction of a manufacturer's internal mould.

## Clock engine

Clock is a two-sided puzzle with nine visible dials on each face, four pins and four corner wheels. The engine stores the coupled front/back dial state, maps the visible pin layout across a y2 flip, and applies the 14-independent-dial wheel mechanism. WCA notation supports the nine pin presets (UR, DR, DL, UL, U, R, D, L, ALL), signed 0–6 hour turns, and y2. The 3D renderer shows both dial faces, hands, pins and corner wheels; controls expose pin presets and wheel-turn increments. Generated local Clock scrambles use valid two-sided WCA notation and are labelled practice scrambles when the installed scramble library does not provide an official random-state scramble.

## NxN cube engine

Cubeverse uses Three.js instanced geometry to render 2×2 through 20×20 cubes. The engine tracks cubelet positions, orientations, and stickers as turns are applied.

Notation includes:
- Outer turns: R U F L D B
- Inverse and half turns: R' and U2
- Wide turns: Rw, Uw, Fw
- Numbered wide turns: 3Rw, 4Uw
- Inner depth turns: 2R, 3U
- Odd-sized middle slices: M, E, S

For 8×8–20×20, Cubeverse generates size-scaled practice sequences that mix outer turns, individual inner-layer turns and variable-width turns. The generator avoids consecutive moves on the same axis and validates every token against the selected cube size. These are useful practice scrambles, but they are **not uniformly random states or official WCA random-state scrambles**.

## Cuboid engine

The cuboid engine supports three aspect ratios:

| Cuboid | Quarter-turn rule |
|---|---|
| 2×2×3 | Quarter turns around the 2×2 cross-section; other axes are half-turn only. |
| 3×2×3 | Quarter turns around the 3×3 cross-section; other axes are half-turn only. |
| 3×3×4 | Quarter turns around the 3×3 cross-section; other axes are half-turn only. |

The notation parser rejects a quarter turn whenever rotating the cross-section would exchange unequal dimensions. The cuboid scramble generator precomputes the legal face/turn choices for the selected dimensions, scales its sequence length with the cuboid size, and avoids consecutive turns on the same axis. These are legal-move practice scrambles, not uniformly random-state scrambles.

## Shape-mod status

Square-1 uses a dedicated shape-shifting engine with sixteen individually tracked corner/edge pieces, piece-aware layer turns, slash legality, a toggling equator, generated scrambles and inverse-sequence playback. The renderer displays 12 angular sectors per layer and changes the outer profile as pieces move. Its cut-piece geometry is a visual sector-prism approximation rather than a dimensionally certified reproduction of a specific manufacturer's mould.

Mirror Cube is implemented as a metallic 3×3 model with variable piece dimensions and tracked 3×3 turns. Axis, Windmill and Fisher now use a shared convex-clipping geometry builder. Axis tilts the mechanism frame so one turning axis follows a body diagonal; Windmill rotates the internal frame 26.565° around the vertical axis; Fisher rotates it 45° around the vertical axis. The renderer tracks piece positions in mechanism coordinates, animates layer turns, and supports standard 3×3 notation, random-state scrambles, undo/reset, and inverse-sequence playback. Ghost now has an experimental 27-piece offset-layer model. The prototype builds each piece as the convex intersection of a horizontal slice, two rotated in-layer grid cuts, and the cubic envelope. It starts with U45°, E30°, and D90° reference offsets; horizontal layer turns update those offsets, and ordinary R/L/F/B/M/S turns are only enabled when all three layers share an aligned orientation. This reproduces the distinctive setup/alignment mechanic as an explicit simulation, but it is not yet a certified replica of Meffert's exact proprietary cut profile.

## Quick start

Open the hosted app:

**[rajathgadagkar.github.io/cubeverse](https://rajathgadagkar.github.io/cubeverse/)**

Run locally:

~~~bash
git clone https://github.com/rajathgadagkar/cubeverse.git
cd cubeverse
python3 -m http.server 8000
~~~

Then open [http://localhost:8000](http://localhost:8000). Do not open index.html directly with a file URL; the app uses browser ES modules.

## Controls

| Input | Action |
|---|---|
| Drag in the viewer | Orbit the model |
| Scroll / trackpad | Zoom |
| R U F D L B | Outer-layer move |
| Shift + face key | Inverse face turn |
| Move pad | Common face turns and legal cuboid turns |
| Algorithm field | Enter a notation sequence |
| Space | Start, advance, or stop the timer |

Polyhedral players expose their own bottom-row playback controls. Their scramble button is enabled only when an event scramble is configured.

## Speed timer

With inspection enabled, inspection under 15 seconds has no penalty, 15 seconds to below 17 seconds receives +2 seconds, and 17 seconds or more is a DNF. Rolling averages of five and twelve solves trim the fastest and slowest attempt. Timer records are stored locally per puzzle.

This is a practice timer, not an official competition timing device.

Practice sessions are optional and local to the current browser. A session belongs to one puzzle and can set a target number of solves, a target average time, both, or neither. Each timed attempt is assigned to the session selected when the timer starts; personal best, Ao5, and Ao12 continue to reflect the full puzzle history. Session data is included in version 2 progress backups, while older version 1 backups can still be imported.

## Technology

- **HTML/CSS and JavaScript ES modules**
- **[Three.js 0.187.0](https://threejs.org/)** for NxN, Mirror Cube, cuboids, Axis Cube, and Windmill Cube geometry.
- **[cubing.js](https://js.cubing.net/cubing/)** for supported polyhedral/specialist puzzle models, algorithms, and event scrambles.
- **[GitHub Actions](https://github.com/features/actions)** for syntax, unit, backup-validation, and browser interaction tests.
- **[GitHub Pages](https://pages.github.com/)** for static hosting.

## Quality checks

~~~bash
node --check app.js
node --check session.js
node --check cube-notation.js
node --check cube-engine.js
node --check practice-analytics.js
node --test tests/session.test.mjs tests/cube-notation.test.mjs tests/practice-analytics.test.mjs
~~~

The deployment workflow also runs headless Chromium against the exact Pages package. It checks colored WebGL output, direct piece drags, Ghost Cube offset and aligned side turns, Square-1 wedge/slash gestures, cubing.js face-press routing across supported polyhedra, Baby FTO, Mirror Cube, Redi Cube and cuboids, plus the Node state, backup and notation contracts.

## Roadmap

### Phase 1 · Studio foundation
- [x] Responsive studio and light/dark themes.
- [x] NxN cube engine and 3×3 beginner academy.
- [x] Speed timer, inspection penalties, recent solves, Ao5, and Ao12.
- [x] GitHub Pages deployment and browser checks.

### Phase 2 · Puzzle engines
- [x] 2×2–20×20 cube rendering and tracked turns.
- [x] Mirror Cube model and tracked 3×3 moves.
- [x] Three cuboid aspect ratios with legal-turn validation.
- [x] Supported polyhedral puzzle models and canvas-readiness checks.
- [x] Axis Cube and Windmill Cube convex cut geometry and move engines.
- [x] Fisher Cube convex cut geometry and move engine.
- [x] Experimental Ghost Cube offset-layer geometry and alignment-gated move state.
- [x] Square-1 piece-aware state, 30° layer turns, slash legality and 3D sector renderer.
- [ ] Exact Ghost Cube manufacturer-specific cut profile and piece-identification model.
- [ ] Refine Square-1 sector geometry to match manufactured piece moulds.
- [x] Redi Cube 8-corner/12-edge state model and animated corner-turn renderer.
- [x] Baby FTO / Skewb Diamond dedicated two-layer puzzle model, legal four-axis move controls and random-state scrambles.
- [x] Size-scaled 8×8–20×20 practice scrambles with outer, inner and wide-layer turns.
- [x] Dimension-legal cuboid practice scrambles with axis-aware move selection.
- [ ] True uniformly random-state scrambles for 8×8–20×20 and cuboids.

### Phase 3 · Learning studio
- [x] Puzzle-family tutorials for Pyraminx, Megaminx, Skewb, Square-1, Clock, FTO, Baby FTO, Mirror Cube, shape mods, Ghost Cube, and cuboids.
- [x] Guided algorithm playback, lesson-to-trainer handoff, and adjustable step playback.
- [x] Shape-mod and cuboid learning paths.

### Phase 4 · Speedcubing
- [x] Inspection, +2/DNF, per-puzzle results, Ao5 and Ao12.
- [x] Named/configurable solve sessions with per-puzzle solve-count and average-time targets.
- [x] Shared mouse contract: drag a puzzle surface to turn it, drag the transparent stage to orbit, and use the wheel to zoom.
- [x] Cubing.js sticker/background detection raycasts its own legal-move control targets; clockwise/inverse direction uses the active front/back vantage pane.
- [x] Redi Cube background drags orbit automatically; Clock model drags orbit independently from its move-pad controls.
- [x] Per-puzzle solve-time trend charts, JSON progress backup import/export, and CSV solve export.
- [ ] Optional account sync without compromising guest-first use.

## License

The original Cubeverse application code is released under the [MIT License](LICENSE). Three.js, cubing.js, fonts, and all other third-party resources remain subject to their own licences and terms.
