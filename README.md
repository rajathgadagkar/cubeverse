<div align="center">

# ◈ CUBEVERSE

### Twist. Learn. Master.

**An interactive home for twisty puzzles — from your first turn to your next personal best.**

[Launch Cubeverse](https://rajathgadagkar.github.io/cubeverse/) · [Explore the source](https://github.com/rajathgadagkar/cubeverse)

[![GitHub Pages](https://github.com/rajathgadagkar/cubeverse/actions/workflows/deploy.yml/badge.svg)](https://github.com/rajathgadagkar/cubeverse/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-79d6b5.svg)](LICENSE)
[![Made with JavaScript](https://img.shields.io/badge/Made%20with-JavaScript-f1d36b.svg)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Live on GitHub Pages](https://img.shields.io/badge/Live-GitHub%20Pages-67b9f5.svg)](https://rajathgadagkar.github.io/cubeverse/)

</div>

---

## About

Cubeverse is a free, browser-based twisty-puzzle studio built for curious beginners and experienced cubers alike. It brings a virtual puzzle desk, a learning space, and a speedcubing timer together in one responsive application.

Choose a puzzle, inspect it in 3D, generate a scramble, practise notation, and work through guided 3×3 lessons. Your preferences and practice history stay in your browser. No account is required.

The catalogue is intentionally broader than the currently implemented engines: every puzzle is labelled according to its actual support so that a planned model is never mistaken for a working simulator.

## Explore

| Area | What you can do |
|---|---|
| **Virtual puzzle studio** | View and interact with supported twisty puzzles in 3D. |
| **Puzzle catalogue** | Browse NxN cubes from 2×2 to 20×20, plus polyhedral, shape-mod, mechanical, and cuboid families. |
| **Scramble generator** | Generate event-based scrambles for supported puzzle events. |
| **Move practice** | Use the cube move pad, keyboard shortcuts, or enter an algorithm in standard notation. |
| **Beginner academy** | Learn the 3×3 beginner method through seven guided lessons. |
| **Speed timer** | Practise with optional inspection, +2/DNF handling, recent solves, personal bests, Ao5, and Ao12. |
| **Local-first progress** | Save theme preferences, lesson progress, and solve records in browser storage. |

## Puzzle support

A puzzle being visible in the catalogue does not automatically mean its move engine or solver is implemented.

| Puzzle family | Current status |
|---|---|
| 2×2–7×7 cubes | 3D models and cube move practice enabled; event scrambles available where supported by the scramble library. |
| 8×8–20×20 cubes | Catalogue entries; engine work planned. |
| Pyraminx, Megaminx, Skewb, Square-1, Clock, FTO | 3D models enabled; puzzle-specific move controls and solver depth remain limited. |
| Shape mods, mechanical puzzles, cuboids | Catalogue entries; dedicated engines planned. |

**Important solver limitation:** the current **Solve** action reverses the sequence Cubeverse recorded in the current session. It is not a general-purpose solver for arbitrary states, imported scrambles, or moves performed outside the app's tracked history.

## Quick start

Cubeverse is a static browser application. The easiest way to try it is to open the live site:

**[rajathgadagkar.github.io/cubeverse](https://rajathgadagkar.github.io/cubeverse/)**

To run it locally, clone the repository and serve it over HTTP:

\`\`\`bash
git clone https://github.com/rajathgadagkar/cubeverse.git
cd cubeverse
python3 -m http.server 8000
\`\`\`

Then visit [http://localhost:8000](http://localhost:8000).

> Do not open index.html directly with a file URL. Browser module imports require an HTTP server or the deployed website.

## Controls

| Input | Action |
|---|---|
| Drag inside the 3D viewer | Orbit the camera |
| Scroll / trackpad | Zoom |
| R U F D L B | Apply a face turn |
| Shift + face key | Apply the inverse face turn |
| Space | Start / advance / stop the timer |
| Move pad or algorithm field | Apply notation manually |

## Speed timer

The timer supports a 15-second inspection window and records a +2 penalty for inspection times from 15 seconds up to (but not including) 17 seconds. Reaching 17 seconds results in a DNF. It also calculates rolling averages over the most recent five and twelve solves, trimming the fastest and slowest attempt in each average.

Timer records are stored locally and grouped by puzzle. This is a practice timer, not an official competition timing device.

## Technology

- **HTML and CSS** — semantic static page and responsive interface.
- **JavaScript ES modules** — application state and interactions.
- **[cubing.js](https://js.cubing.net/cubing/)** — 3D puzzle rendering, algorithm notation, and scramble generation.
- **[GitHub Actions](https://github.com/features/actions)** — syntax checks, timer-rule tests, and deployment.
- **[GitHub Pages](https://pages.github.com/)** — public static hosting.

The viewer, algorithm parser, and scramble generator are loaded independently from the cubing.js CDN. The independent loading keeps one optional feature failure from preventing the rest of the page from starting. A connection is required for cubing.js and the optional Google Fonts.

## Quality checks

Run these checks before publishing changes:

\`\`\`bash
node --check app.js
node --check session.js
node --test tests/session.test.mjs
\`\`\`

The GitHub Pages workflow runs the same checks, launches a headless Chromium browser to verify the 3D player initialises, and verifies that the HTML page and both JavaScript modules are included in the deployment artifact.

## Roadmap

### Phase 1 · Studio foundation
- [x] Responsive studio and light/dark themes.
- [x] Puzzle catalogue with explicit capability labels.
- [x] cubing.js 3D viewer integration for enabled models.
- [x] Event-based scramble generation for supported events.
- [x] Tracked move history and inverse-history solve.
- [x] 3×3 beginner academy and local progress.
- [x] Speed timer, inspection penalties, recent solves, Ao5 and Ao12.
- [x] Automated checks and GitHub Pages deployment.

### Phase 2 · Puzzle engines
- [ ] Verify 8×8–20×20 cube rendering, legal moves, and scramble handling.
- [ ] Add cuboid geometries and legal-turn definitions.
- [ ] Implement shape-mod engines (Mirror, Axis, Windmill, Fisher, Ghost, and related puzzles).
- [ ] Implement mechanical engines (Gear, Helicopter, Ivy, and related puzzles).
- [ ] Add puzzle-specific move controls, state validation, and regression tests.
- [ ] Add solver adapters only where correctness can be verified.

### Phase 3 · Learning studio
- [ ] Add dedicated learning paths for 2×2, 4×4, Pyraminx, Megaminx, Skewb, Square-1, and FTO.
- [ ] Add guided, piece-aware algorithm playback.
- [ ] Build an algorithm trainer with spaced repetition.

### Phase 4 · Speedcubing
- [x] Inspection and +2/DNF handling.
- [x] Per-puzzle solve history, personal bests, Ao5, and Ao12.
- [ ] Add configurable timer modes, charts, and session management.
- [ ] Add solve and scramble import/export.
- [ ] Consider optional sync without compromising guest-first use.

## License

The original Cubeverse application code is released under the [MIT License](LICENSE). cubing.js, fonts, and other third-party resources remain subject to their respective licences and terms.
