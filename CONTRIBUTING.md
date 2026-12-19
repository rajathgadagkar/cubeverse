# Contributing to Cubeverse

Thanks for helping make twisty puzzles easier to explore and learn.

## Local development

Cubeverse is currently a static browser application. Serve the repository over HTTP:

```bash
python3 -m http.server 8000
```

Open http://localhost:8000. The puzzle viewer and scramble modules load from the cubing.js CDN, so an internet connection is required.

## Adding a puzzle

1. Add a descriptive catalogue entry in the `puzzles` array in `index.html`.
2. Verify the model identifier against the installed/documented cubing.js API.
3. Add scramble generation only when the event is documented and tested.
4. Add move controls only when the notation is legal for that puzzle.
5. Keep unsupported capabilities visibly marked as planned.
6. Verify that the viewer and controls behave correctly on desktop and touch-sized screens.

A rendered model is not proof that legal turns, scrambling, or solving are supported.

## Solver correctness

The current Solve action reverses the move history recorded by Cubeverse. Do not describe it as a general solver for imported or externally modified states. A future state solver must validate the input state and verify that applying its solution reaches a solved state.

## Learning content

Keep each lesson beginner-friendly. Include setup/orientation instructions, explain the purpose of an algorithm, and test the move sequence on the intended puzzle.

## Pull requests

Please include a short summary, screenshots or a recording for UI changes, and the verification steps you ran. Avoid adding analytics, accounts, or backend services without discussion; the initial design is local-first.
