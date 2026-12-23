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

  await page.locator('[data-puzzle="mastertetraminx"]').click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.rendererReady === "true" ||
      Boolean(document.querySelector("#viewer-host .viewer-error-detail")),
    null,
    { timeout: 45_000 },
  );
  const model = await page.evaluate(() => ({
    ready: document.querySelector("#viewer-host")?.dataset.rendererReady,
    puzzleId: document.querySelector("#viewer-host")?.dataset.puzzleId,
    renderer: document.querySelector("#viewer-host")?.dataset.renderer,
    childTag: document.querySelector("#viewer-host")?.firstElementChild?.tagName,
    viewport: document.querySelector("#viewer-host")?.dataset.rendererViewport,
    error: document.querySelector("#viewer-host .viewer-error-detail")?.textContent || "",
  }));
  if (model.ready !== "true" || model.puzzleId !== "master_tetraminx" ||
      model.renderer !== "cubing.js" || model.childTag !== "TWISTY-PLAYER") {
    throw new Error("Master Tetraminx did not initialise as a real interactive 3D puzzle: " + JSON.stringify(model));
  }

  await page.locator('#move-grid [data-move="b"]').click();
  await page.waitForTimeout(350);
  const afterMove = await page.evaluate(() => ({
    count: document.querySelector("#history-count")?.textContent,
    log: document.querySelector("#move-log")?.textContent,
    toast: document.querySelector("#toast")?.textContent,
    algorithm: document.querySelector("#viewer-host twisty-player")?.alg?.toString?.() || "",
    controls: document.querySelector("#move-grid")?.innerText,
    renderer: document.querySelector("#viewer-host")?.dataset.renderer,
    ready: document.querySelector("#viewer-host")?.dataset.rendererReady,
  }));
  if (afterMove.count !== "1" || !afterMove.log.trim().includes("b")) {
    throw new Error("Master Tetraminx lowercase face move failed: " + JSON.stringify(afterMove));
  }

  await page.locator("#reset-btn").click();
  await page.locator("#scramble-btn").click();
  await page.waitForFunction(
    () => !document.querySelector("#scramble-btn")?.textContent?.includes("Generating") &&
      Number(document.querySelector("#history-count")?.textContent || 0) >= 5,
    null,
    { timeout: 60_000 },
  );
  const scramble = (await page.locator("#move-log").textContent()).trim();
  if (!scramble || scramble.length < 5) {
    throw new Error("Master Tetraminx event scramble was empty.");
  }

  await page.locator("#solve-btn").click();
  await page.waitForFunction(
    () => (document.querySelector("#move-log")?.textContent || "").includes("Inverse:"),
    null,
    { timeout: 10_000 },
  );
  await page.locator("#reset-btn").click();

  await page.locator("#academy-track").selectOption("mastertetraminx");
  await page.waitForFunction(() =>
    document.querySelector("#academy-title")?.textContent === "Master Tetraminx foundations" &&
    document.querySelectorAll("#lesson-list [data-lesson]").length === 4
  );
  if (errors.length) throw new Error("Master Tetraminx browser runtime errors: " + errors.join(" | "));

  console.log("Master Tetraminx smoke test passed:", JSON.stringify({
    renderer: model.renderer,
    puzzleId: model.puzzleId,
    move: "b",
    scrambleMoves: scramble.split(/\s+/).length,
    solution: "tracked inverse",
    lessons: 4,
  }));
} finally {
  await browser.close();
}
