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

  for (const puzzle of [
    { id: "helicopter", description: "c e 0.707106781186547" },
    { id: "mastermorphix", description: "t e 0.346184634065199" },
  ]) {
    await page.locator('[data-puzzle="' + puzzle.id + '"]').click();
    await page.locator("#viewer-host twisty-player").scrollIntoViewIfNeeded();
    await page.waitForFunction(
      () => document.querySelector("#viewer-host")?.dataset.rendererReady === "true" ||
        Boolean(document.querySelector("#viewer-host .viewer-error-detail")),
      null,
      { timeout: 45_000 },
    );
    const details = await page.locator("#viewer-host twisty-player").evaluate(async (player) => {
      const kpuzzle = await player.experimentalModel.kpuzzle.get();
      const pattern = kpuzzle.defaultPattern();
      return {
        ready: document.querySelector("#viewer-host")?.dataset.rendererReady,
        puzzleId: document.querySelector("#viewer-host")?.dataset.puzzleId,
        renderer: document.querySelector("#viewer-host")?.dataset.renderer,
        outputKind: document.querySelector("#viewer-host")?.dataset.rendererOutputKind,
        canvasCount: document.querySelectorAll('#viewer-host canvas[data-engine="cubing.js"]').length,
        error: document.querySelector("#viewer-host .viewer-error-detail")?.textContent || "",
        kpuzzleName: kpuzzle.name(),
        moveNames: Object.keys(kpuzzle.definition.moves || {}),
        orbits: kpuzzle.definition.orbits.map((orbit) => ({
          name: orbit.orbitName,
          pieces: orbit.numPieces,
        })),
        patternSolved: pattern.isIdentical(kpuzzle.defaultPattern()),
      };
    });
    console.log(puzzle.id + " custom PG probe:", JSON.stringify(details));
    if (details.ready !== "true" || details.renderer !== "cubing.js" ||
        !details.outputKind || !details.moveNames.length || !details.orbits.length) {
      throw new Error(puzzle.id + " custom Puzzle Geometry loader did not initialise: " + JSON.stringify(details));
    }
    if (!details.patternSolved) throw new Error(puzzle.id + " default geometry state is not stable.");
  }
  if (errors.length) throw new Error("Custom PG browser runtime errors: " + errors.join(" | "));
  console.log("Helicopter Cube and Mastermorphix custom Puzzle Geometry model probes passed.");
} finally {
  await browser.close();
}
