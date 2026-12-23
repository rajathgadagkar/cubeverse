import { chromium } from "playwright";

const browser = await chromium.launch({
  headless: true,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
});

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:8000/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll(".puzzle-item").length > 0);

  const puzzles = [
    {
      id: "loopover",
      viewer: "loopover",
      move: "2U",
      inverse: "2U'",
      scrambleLength: 32,
      lessonName: "Loopover fundamentals",
    },
    {
      id: "tri_quad",
      viewer: "tri_quad",
      move: "U",
      inverse: "U'",
      scrambleLength: 24,
      lessonName: "Tri-Quad foundations",
    },
    {
      id: "melindas",
      viewer: "melindas2x2x2x2",
      move: "Rx",
      inverse: "Rx'",
      scrambleLength: 28,
      lessonName: "Melinda's 4D puzzle lab",
    },
  ];

  for (const puzzle of puzzles) {
    await page.locator('[data-puzzle="' + puzzle.id + '"]').click();
    // TwistyPlayer lazily creates its visualization after it intersects the viewport.
    await page.locator("#viewer-host twisty-player").scrollIntoViewIfNeeded();
    await page.waitForFunction(
      () => document.querySelector("#viewer-host")?.dataset.rendererReady === "true" ||
        Boolean(document.querySelector("#viewer-host .viewer-error-detail")),
      null,
      { timeout: 45_000 },
    );
    const model = await page.evaluate(() => {
      const host = document.querySelector("#viewer-host");
      const player = host?.querySelector("twisty-player");
      const scene = player?.shadow?.querySelector("twisty-2d-scene-wrapper");
      const nestedPuzzle = scene?.shadow?.querySelector("twisty-2d-puzzle");
      const svg = nestedPuzzle?.contentWrapper?.querySelector("svg");
      return {
        ready: host?.dataset.rendererReady,
        puzzleId: host?.dataset.puzzleId,
        renderer: host?.dataset.renderer,
        rendererOutputKind: host?.dataset.rendererOutputKind,
        mouseTurnMode: host?.dataset.mouseTurnMode,
        childTag: host?.firstElementChild?.tagName,
        svgPieces: svg ? Array.from(svg.querySelectorAll("[id]")).filter((node) => /-l\d+-o\d+$/.test(node.id)).length : 0,
        svgWidth: Math.round(svg?.getBoundingClientRect()?.width || 0),
        svgHeight: Math.round(svg?.getBoundingClientRect()?.height || 0),
        viewport: host?.dataset.rendererViewport,
        error: host?.querySelector(".viewer-error-detail")?.textContent || "",
      };
    });
    const expected2DPieces = { loopover: 25, tri_quad: 83, melindas: 64 }[puzzle.id];
    const validTwoDimensional = Boolean(expected2DPieces) &&
      model.rendererOutputKind === "svg" && model.svgPieces >= expected2DPieces &&
      model.svgWidth >= 200 && model.svgHeight >= 180 &&
      model.mouseTurnMode === "cubing.js-2d-controls";
    const validThreeDimensional = model.rendererOutputKind !== "svg" &&
      model.mouseTurnMode === "cubing.js-press-bridge";
    if (model.ready !== "true" || model.puzzleId !== puzzle.viewer ||
        model.renderer !== "cubing.js" || model.childTag !== "TWISTY-PLAYER" ||
        !(validTwoDimensional || validThreeDimensional)) {
      throw new Error(puzzle.id + " did not initialise as a usable cubing.js puzzle model: " + JSON.stringify(model));
    }

    const moveButton = page.locator('#move-grid [data-move="' + puzzle.move + '"]');
    if (await moveButton.count() !== 1) {
      throw new Error(puzzle.id + " is missing its documented " + puzzle.move + " move control.");
    }
    await moveButton.click();
    await page.waitForFunction(() =>
      Number(document.querySelector("#history-count")?.textContent || 0) >= 1
    );
    await page.waitForTimeout(250);
    const moveResult = await page.evaluate(() => ({
      count: document.querySelector("#history-count")?.textContent,
      log: document.querySelector("#move-log")?.textContent,
      toast: document.querySelector("#toast")?.textContent,
    }));
    if (moveResult.count !== "1" || !moveResult.log.includes(puzzle.move)) {
      throw new Error(puzzle.id + " failed to apply " + puzzle.move + ": " + JSON.stringify(moveResult));
    }

    const inverseButton = page.locator('#move-grid [data-move="' + puzzle.inverse + '"]');
    if (await inverseButton.count() !== 1) {
      throw new Error(puzzle.id + " is missing inverse control " + puzzle.inverse + ".");
    }
    await inverseButton.click();
    await page.waitForFunction(() => document.querySelector("#history-count")?.textContent === "2");

    if (puzzle.id === "loopover") {
      await page.locator("#viewer-host twisty-player").scrollIntoViewIfNeeded();
      const tileBounds = await page.locator("#viewer-host twisty-player").evaluate((player) => {
        const scene = player.shadow?.querySelector("twisty-2d-scene-wrapper");
        const puzzle = scene?.shadow?.querySelector("twisty-2d-puzzle");
        const tile = puzzle?.contentWrapper?.querySelector('svg use[id="SQUARES-l0-o0"]');
        const rect = tile?.getBoundingClientRect();
        return rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null;
      });
      if (!tileBounds || tileBounds.width < 20 || tileBounds.height < 20) {
        throw new Error("Loopover first tile does not expose a usable SVG pointer target: " + JSON.stringify(tileBounds));
      }
      const startX = tileBounds.x + tileBounds.width / 2;
      const startY = tileBounds.y + tileBounds.height / 2;
      await page.mouse.move(startX, startY);
      await page.mouse.down();
      await page.mouse.move(startX - 36, startY, { steps: 4 });
      await page.mouse.up();
      try {
        await page.waitForFunction(() =>
          document.querySelector("#viewer-host")?.dataset.loopoverLastDragMove === "U" &&
          Number(document.querySelector("#viewer-host")?.dataset.loopoverDragMoves || 0) === 1 &&
          document.querySelector("#history-count")?.textContent === "3",
          null,
          { timeout: 8_000 },
        );
      } catch {
        const diagnostics = await page.evaluate(() => {
          const host = document.querySelector("#viewer-host");
          return {
            pointerEventSeen: host?.dataset.loopoverPointerEventSeen,
            pointerRevisionMismatch: host?.dataset.loopoverPointerRevisionMismatch,
            revisionAtAttach: host?.dataset.loopoverRevisionAtAttach,
            revisionAtReady: host?.dataset.loopoverRevisionAtReady,
            pointerDown: host?.dataset.loopoverPointerDown,
            pointerTile: host?.dataset.loopoverPointerTile,
            pointerUp: host?.dataset.loopoverPointerUp,
            move: host?.dataset.loopoverLastDragMove,
            dragCount: host?.dataset.loopoverDragMoves,
            history: document.querySelector("#history-count")?.textContent,
            log: document.querySelector("#move-log")?.textContent,
          };
        });
        throw new Error("Loopover direct swipe did not commit a row move: " + JSON.stringify({ tileBounds, diagnostics }));
      }
      await page.locator('#move-grid [data-move="U\'"]').click();
      await page.waitForFunction(() => document.querySelector("#history-count")?.textContent === "4");
    }

    await page.locator("#reset-btn").click();
    await page.locator("#scramble-btn").click();
    await page.waitForFunction(
      (minimum) => !document.querySelector("#scramble-btn")?.textContent?.includes("Generating") &&
        Number(document.querySelector("#history-count")?.textContent || 0) >= minimum,
      puzzle.scrambleLength,
      { timeout: 20_000 },
    );
    const scrambleState = await page.evaluate(() => ({
      count: Number(document.querySelector("#history-count")?.textContent || 0),
      toast: document.querySelector("#toast")?.textContent || "",
      log: document.querySelector("#move-log")?.textContent || "",
    }));
    if (scrambleState.count < puzzle.scrambleLength ||
        !scrambleState.toast.includes("not a random-state scramble")) {
      throw new Error(puzzle.id + " did not create a clearly labelled local practice scramble: " +
        JSON.stringify(scrambleState));
    }

    await page.locator("#solve-btn").click();
    await page.waitForFunction(
      () => (document.querySelector("#move-log")?.textContent || "").includes("Inverse:"),
      null,
      { timeout: 10_000 },
    );
    await page.locator("#reset-btn").click();

    await page.locator("#academy-track").selectOption(puzzle.id);
    await page.waitForFunction((lessonName) =>
      document.querySelector("#academy-title")?.textContent === lessonName &&
      document.querySelectorAll("#lesson-list [data-lesson]").length === 4,
      puzzle.lessonName,
    );
    console.log(puzzle.id + " model, move controls, local practice scramble, inverse playback and learning path passed.");
  }

  if (errors.length) throw new Error("Specialist puzzle browser runtime errors: " + errors.join(" | "));
  console.log("Loopover, Tri-Quad and Melinda's 2×2×2×2 specialist puzzle checks passed.");
} finally {
  await browser.close();
}
