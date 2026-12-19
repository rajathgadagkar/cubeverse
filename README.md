# Cubeverse

**Twist. Learn. Master.**

Cubeverse is a browser-first twisty-puzzle studio and beginner learning space. Explore a broad puzzle catalogue, inspect interactive 3D models, generate scrambles for supported events, practise notation, and learn the 3×3 beginner method — without owning a physical cube.

**Live site:** https://rajathgadagkar.github.io/cubeverse/

## What is in this release

- **Puzzle catalogue:** NxN cubes from 2×2 through 20×20, plus Pyraminx, Megaminx, Skewb, Square-1, Clock, FTO, shape mods, mechanical puzzles, and cuboids.
- **3D viewer:** puzzle rendering and camera controls provided by [cubing.js](https://js.cubing.net/cubing/).
- **Scrambles:** event-based random scrambles for the puzzle events currently enabled in the interface.
- **Move practice:** cube move pad, keyboard turns, and a custom algorithm input for the supported notation.
- **Solve action:** reverses the move sequence recorded in the current Cubeverse session. This is a reliable inverse-history action, **not** a general solver for arbitrary imported puzzle states.
- **Beginner academy:** seven guided 3×3 lessons, with move notation, short explanations, and diagrams.
- **Speed timer:** live timing, WCA-style 15-second inspection, +2/DNF thresholds, local solve history, rolling Ao5/Ao12, and per-puzzle personal bests.
- **Local-first settings:** theme, completed lessons, and practice records are stored in the current browser. There is no account or cloud sync.

## Puzzle support is explicit

The catalogue is intentionally broader than the current engine coverage. A catalogue entry marked **Engine ready** has an enabled viewer model in this release; scramble availability is a separate capability. Entries marked **Planned** are visible so the roadmap is discoverable, but their move engines and solvers are not presented as working.

The current build enables 2×2 through 7×7 cube models, plus selected non-cubic puzzle models. The 8×8 through 20×20 entries, shape mods (such as Mirror, Axis, Windmill, Fisher, and Ghost), mechanical variants (such as Gear and Helicopter), and cuboids are planned engine work. A displayed 3D model alone is not proof of correct move legality, scramble support, or a solver.

The Solve action works by inverting the scramble and manual move sequence Cubeverse itself recorded. It does not claim to solve a state that was changed outside that tracked sequence. Direct face-drag turns are not enabled in this phase because an untracked turn could desynchronise the viewer from the solve history.

## Run locally

This is a static browser application. The viewer, algorithm parser, and scramble generator are loaded independently from the cubing.js browser CDN. This keeps the studio shell available if one optional module fails, and the viewer provides a retry message when its module cannot be reached. An internet connection is required for cubing.js and the optional Google Fonts.

You can serve the repository with any static HTTP server. For example:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

Do not open `index.html` directly using a `file://` URL; browser module imports may be blocked.

## Deploy to GitHub Pages

The repository includes [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). Each push to `main` copies `index.html`, `app.js`, and `session.js` into the Pages artifact, then deploys the complete static app using GitHub Actions.

In the repository settings:

1. Open **Settings → Pages**.
2. Under **Build and deployment**, set the source to **GitHub Actions**.
3. Check the **Actions** tab for the workflow result.

The expected URL is https://rajathgadagkar.github.io/cubeverse/.

## Roadmap

### Phase 1 — Studio foundation
- [x] Responsive application shell and light/dark themes.
- [x] NxN and variant puzzle catalogue with capability labels.
- [x] cubing.js 3D viewer integration for enabled models.
- [x] Event-based scramble generation for enabled events.
- [x] Tracked move sequence and inverse-history solve.
- [x] Optional timer, WCA-style inspection penalties, solve history, Ao5/Ao12, and local practice records.
- [x] Seven-part 3×3 beginner academy.
- [x] GitHub Pages deployment workflow.

### Phase 2 — Puzzle engines
- [ ] Verified 8×8 through 20×20 models and move support.
- [ ] Cuboid geometries and legal-turn definitions.
- [ ] Shape-mod move models (Mirror, Axis, Windmill, Fisher, Ghost, and related puzzles).
- [ ] Gear, Helicopter, Ivy, and other mechanical puzzle engines.
- [ ] Puzzle-specific move pads, scramble validation, and tests.
- [ ] State validation and solver adapters where reliable solvers exist.

### Phase 3 — Learning studio
- [ ] Dedicated beginner-to-advanced learning paths for each puzzle family.
- [ ] Animated, piece-aware diagrams and guided move playback.
- [ ] Algorithm trainer and spaced repetition.
- [ ] 2×2, 4×4, Pyraminx, Megaminx, Skewb, Square-1, and FTO tutorials.

### Phase 4 — Speedcubing
- [x] Inspection timing with the 15-second +2 and 17-second DNF thresholds.
- [x] Per-puzzle rolling Ao5/Ao12 and recent solve history.
- [ ] Configurable timer modes, charts, and richer session management.
- [ ] Import/export of solves and scrambles.
- [ ] Optional cloud sync only if it can preserve guest-first use.

## Technology

- Vanilla JavaScript modules and semantic HTML
- Custom responsive CSS
- [cubing.js](https://github.com/cubing/cubing.js) for twisty-puzzle rendering, algorithms, and scramble generation
- GitHub Actions and GitHub Pages

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). New puzzle support should include a documented model identifier, legal move notation, tested scramble evidence, and capability-specific UI labels. Please do not mark a puzzle ready merely because a visual model can be rendered.

## License

The original Cubeverse application code is released under the MIT License. The cubing.js package and other third-party resources remain subject to their own licences and notices. See [LICENSE](LICENSE).


## Quality checks

Run the application syntax checks and timer-rule unit tests with:

```bash
node --check app.js
node --check session.js
node --test tests/session.test.mjs
```
