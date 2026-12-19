<div align="center">

# ◈ CUBEVERSE

### Twist. Learn. Master.

**A 3D twisty-puzzle studio for learning, experimenting, and practising — from 2×2 to 20×20.**

[Launch Cubeverse](https://rajathgadagkar.github.io/cubeverse/) · [View source on GitHub](https://github.com/rajathgadagkar/cubeverse)

[![GitHub Pages](https://github.com/rajathgadagkar/cubeverse/actions/workflows/deploy.yml/badge.svg)](https://github.com/rajathgadagkar/cubeverse/actions/workflows/deploy.yml)
[![MIT License](https://img.shields.io/badge/License-MIT-79d6b5.svg)](LICENSE)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-f1d36b.svg)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Live](https://img.shields.io/badge/Live-GitHub%20Pages-67b9f5.svg)](https://rajathgadagkar.github.io/cubeverse/)

</div>

---

## About

Cubeverse is a free, browser-based home for twisty puzzles. It combines an interactive 3D puzzle studio, a beginner learning space, scramble generation, and a speedcubing timer in one responsive app.

Pick a cube size, orbit and zoom the model, make face turns, enter algorithms, scramble, and reverse the move history. The learning academy introduces the 3×3 beginner method, while the timer stores practice results locally. No account is needed.

The NxN cube renderer is built specifically for Cubeverse using Three.js. Polyhedral puzzle models use cubing.js. Puzzle capabilities are labelled honestly: a visible catalogue entry is not presented as a fully implemented engine unless its controls and behaviour are actually available.

## Features

| Feature | Details |
|---|---|
| **NxN 3D cube studio** | Dedicated instanced 3D engine for every size from 2×2 to 20×20. |
| **Interactive camera** | Drag to orbit; scroll or trackpad to zoom; reset to the default view. |
| **Cube notation** | Outer turns, wide turns, depth turns, and odd-cube M/E/S slice turns. |
| **Scrambles** | cubing.js random-state event scrambles for 2×2–7×7; local move-based practice scrambles for 8×8–20×20. |
| **Move history** | Apply, undo, reset, and reverse the tracked sequence. |
| **Polyhedral models** | 3D models for Pyraminx, Megaminx, Skewb, Square-1, Clock, and FTO. |
| **3×3 academy** | Seven beginner lessons with explanations and example algorithms. |
| **Speed timer** | Optional 15-second inspection, +2/DNF handling, personal bests, recent solves, Ao5, and Ao12. |
| **Local-first progress** | Theme, lessons, and timer results remain in browser storage. |

## NxN cube engine

Cubeverse renders 2×2 through 20×20 cubes using Three.js instanced geometry. Each cubelet and sticker is part of the cube's logical state; turning a layer updates both its position and orientation.

Supported notation includes:

| Notation | Meaning |
|---|---|
| **R U F L D B** | Outer-face turns |
| **R'**, **U2** | Inverse and half turns |
| **Rw**, **Uw**, **Fw** | Two-layer wide turns |
| **3Rw**, **4Uw** | Numbered wide turns |
| **2R**, **3U** | Single inner-layer depth turns |
| **M**, **E**, **S** | Middle slices on odd-sized cubes |

The move history can be inverted to return a tracked cube to its solved state. This is an inverse-history feature, not a general solver for arbitrary imported or externally changed states.

### Scramble accuracy

For 2×2–7×7, Cubeverse requests event scrambles from cubing.js. For 8×8–20×20, the app currently generates local random-move practice scrambles. Those larger-cube scrambles are useful for turning practice, but are **not** advertised as official WCA random-state scrambles.

## Other puzzle families

The catalogue also includes Pyraminx, Megaminx, Skewb, Square-1, Clock, FTO, shape mods, mechanical puzzles, and cuboids. Selected polyhedral models are available through cubing.js. Dedicated move controls and validated solvers for every non-cubic puzzle are still roadmap work.

## Quick start

Open the hosted app:

**[rajathgadagkar.github.io/cubeverse](https://rajathgadagkar.github.io/cubeverse/)**

Or run it locally:

~~~bash
git clone https://github.com/rajathgadagkar/cubeverse.git
cd cubeverse
python3 -m http.server 8000
~~~

Then open [http://localhost:8000](http://localhost:8000).

Do not open index.html directly with a file URL. The app uses browser ES modules and must be served over HTTP.

## Controls

| Input | Action |
|---|---|
| Drag on the cube | Orbit the camera |
| Scroll / trackpad | Zoom |
| R U F D L B | Apply an outer-layer move |
| Shift + face key | Apply the inverse face move |
| Move pad | Apply common face and wide turns |
| Algorithm input | Enter a sequence such as R U R' U' |
| Space | Start, advance, or stop the timer |

## Speed timer

Enable inspection to use the 15-second window. An inspection time from 15 seconds to below 17 seconds adds +2 seconds; reaching 17 seconds records a DNF. The timer also calculates rolling averages of five and twelve solves, trimming the fastest and slowest attempt.

Timer data is grouped by puzzle and stored locally. This is a practice timer, not an official competition timing device.

## Technology

- **HTML and CSS** — semantic page structure, responsive layout, and themes.
- **JavaScript ES modules** — app state, notation, and puzzle interactions.
- **[Three.js 0.187.0](https://threejs.org/)** — instanced NxN cube rendering.
- **[cubing.js](https://js.cubing.net/cubing/)** — polyhedral models, algorithm parsing, and supported event scrambles.
- **[GitHub Actions](https://github.com/features/actions)** — unit tests, browser smoke tests, and deployment.
- **[GitHub Pages](https://pages.github.com/)** — public static hosting.

Three.js is pinned to a specific CDN version. cubing.js modules are loaded independently from its browser CDN. An internet connection is required for these libraries and the optional Google Fonts.

## Quality checks

Run the checks locally before publishing:

~~~bash
node --check app.js
node --check session.js
node --check cube-notation.js
node --check cube-engine.js
node --test tests/session.test.mjs tests/cube-notation.test.mjs
~~~

The GitHub Pages workflow runs these checks, launches headless Chromium against the exact dist package, checks rendered WebGL pixels, exercises a wide turn, and verifies that a 20×20 model initialises with the expected cubie and sticker counts.

## Roadmap

### Phase 1 · Studio foundation
- [x] Responsive studio and light/dark themes.
- [x] Puzzle catalogue with clear engine status.
- [x] Polyhedral 3D models using cubing.js.
- [x] 3×3 beginner academy and local lesson progress.
- [x] Speed timer, inspection penalties, recent solves, Ao5, and Ao12.
- [x] GitHub Pages deployment and automated browser checks.

### Phase 2 · Cube engines
- [x] Dedicated 2×2–20×20 cube renderer.
- [x] Outer, wide, depth, and odd-cube slice move notation.
- [x] Layer-aware cubelet/sticker state and inverse move sequences.
- [x] Local move-based scrambles for 8×8–20×20 practice.
- [ ] Validate additional move combinations with broader state/property tests.
- [ ] Random-state scramble generation for 8×8–20×20.

### Phase 3 · Puzzle families and learning
- [ ] Cuboid geometries and legal-turn definitions.
- [ ] Shape-mod engines (Mirror, Axis, Windmill, Fisher, Ghost, and related puzzles).
- [ ] Mechanical puzzle engines (Gear, Helicopter, Ivy, and related puzzles).
- [ ] Dedicated 2×2, 4×4, Pyraminx, Megaminx, Skewb, Square-1, and FTO learning paths.
- [ ] Piece-aware animated lessons and algorithm trainer.

### Phase 4 · Speedcubing
- [x] Inspection timing, +2/DNF, personal bests, Ao5 and Ao12.
- [ ] Configurable timer modes, charts, and session management.
- [ ] Solve and scramble import/export.
- [ ] Optional cloud sync without compromising guest-first use.

## License

The original Cubeverse application code is released under the [MIT License](LICENSE). Three.js, cubing.js, fonts, and other third-party resources remain subject to their respective licences and terms.
