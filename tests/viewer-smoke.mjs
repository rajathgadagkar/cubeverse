import { chromium } from "playwright";

const browser = await chromium.launch({
  headless: true,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const pageErrors = [];
  const moduleResponses = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("response", (response) => {
    const path = new URL(response.url()).pathname;
    if (path.endsWith("/app.js") || path.endsWith("/session.js") ||
        path.endsWith("/cube-engine.js") || path.endsWith("/cube-notation.js") ||
        path.endsWith("/three.module.js")) {
      moduleResponses.push({ path, status: response.status() });
    }
  });

  const response = await page.goto("http://127.0.0.1:8000/", { waitUntil: "domcontentloaded" });
  if (!response || !response.ok()) throw new Error("Cubeverse did not return a successful HTTP response.");

  await page.waitForFunction(() => {
    const host = document.querySelector("#viewer-host");
    const canvas = host?.querySelector('canvas[data-engine="three.js"]');
    return host?.dataset.rendererReady === "true" && canvas && canvas.width > 100 && canvas.height > 100;
  }, null, { timeout: 60_000 });
  await page.waitForTimeout(800);

  const result = await page.evaluate(() => {
    const host = document.querySelector("#viewer-host");
    const canvas = host.querySelector('canvas[data-engine="three.js"]');
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) throw new Error("The cube canvas has no WebGL context.");
    const width = gl.drawingBufferWidth;
    const height = gl.drawingBufferHeight;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const buckets = new Set();
    let saturatedPixels = 0;
    for (let i = 0; i < pixels.length; i += 16) {
      const red = pixels[i], green = pixels[i + 1], blue = pixels[i + 2];
      const high = Math.max(red, green, blue), low = Math.min(red, green, blue);
      if (high > 90 && high - low > 35) saturatedPixels += 1;
      buckets.add(Math.floor(red / 24) + ":" + Math.floor(green / 24) + ":" + Math.floor(blue / 24));
    }
    const rect = canvas.getBoundingClientRect();
    return {
      engine: canvas.dataset.engine,
      puzzle: canvas.dataset.puzzle,
      cubies: Number(host.dataset.cubieCount),
      stickers: Number(host.dataset.stickerCount),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      framebufferWidth: width,
      framebufferHeight: height,
      saturatedPixels,
      colorBuckets: buckets.size,
      status: document.querySelector("#engine-tag")?.textContent ?? null,
    };
  });

  const loaded = new Set(moduleResponses.filter((entry) => entry.status === 200).map((entry) => entry.path.split("/").pop()));
  for (const required of ["app.js", "session.js", "cube-engine.js", "cube-notation.js", "three.module.js"]) {
    if (!loaded.has(required)) throw new Error("Required browser module did not load: " + required + " / " + JSON.stringify(moduleResponses));
  }
  if (result.engine !== "three.js" || result.puzzle !== "3x3x3") throw new Error("NxN renderer did not mount: " + JSON.stringify(result));
  if (result.cubies !== 27 || result.stickers !== 54) throw new Error("Incorrect 3×3 geometry counts: " + JSON.stringify(result));
  if (result.width < 200 || result.height < 200 || result.saturatedPixels < 100 || result.colorBuckets < 5) {
    throw new Error("Canvas exists but contains no visible coloured cube: " + JSON.stringify(result));
  }
  if (!result.status?.includes("NXN ENGINE READY")) throw new Error("Engine status is not ready: " + result.status);
  if (pageErrors.length) throw new Error("Browser runtime errors: " + pageErrors.join(" | "));

  await page.screenshot({ path: "/tmp/cubeverse-viewer-smoke.png" });
  console.log("Visible 3×3 cube render test passed:", JSON.stringify(result));

  await page.locator('[data-move="Rw"]').click();
  await page.waitForTimeout(250);
  const afterMove = await page.evaluate(() => ({
    history: document.querySelector("#move-log")?.textContent,
    rendererReady: document.querySelector("#viewer-host")?.dataset.rendererReady,
  }));
  if (!afterMove.history?.includes("Rw") || afterMove.rendererReady !== "true") {
    throw new Error("Wide-turn interaction failed: " + JSON.stringify(afterMove));
  }

  await page.evaluate(() => document.querySelector('[data-puzzle="20x"]')?.click());
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.cubeSize === "20" &&
      document.querySelector("#viewer-host")?.dataset.rendererReady === "true",
    null,
    { timeout: 30_000 },
  );
  const largeCube = await page.evaluate(() => ({
    size: document.querySelector("#viewer-host")?.dataset.cubeSize,
    cubies: document.querySelector("#viewer-host")?.dataset.cubieCount,
    stickers: document.querySelector("#viewer-host")?.dataset.stickerCount,
    canvas: document.querySelector('#viewer-host canvas[data-engine="three.js"]')?.dataset.puzzle,
  }));
  if (largeCube.size !== "20" || largeCube.cubies !== "8000" ||
      largeCube.stickers !== "2400" || largeCube.canvas !== "20x20x20") {
    throw new Error("20×20 engine failed initialisation: " + JSON.stringify(largeCube));
  }
  console.log("20×20 cube engine test passed:", JSON.stringify(largeCube));
} finally {
  await browser.close();
}
