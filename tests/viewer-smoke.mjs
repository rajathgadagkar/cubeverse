import { chromium } from "playwright";

const browser = await chromium.launch({
  headless: true,
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
  ],
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const pageErrors = [];
  const moduleResponses = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("response", (response) => {
    const path = new URL(response.url()).pathname;
    if (path.endsWith("/app.js") || path.endsWith("/session.js")) {
      moduleResponses.push({ path, status: response.status() });
    }
  });

  const response = await page.goto("http://127.0.0.1:8000/", {
    waitUntil: "domcontentloaded",
  });
  if (!response || !response.ok()) {
    throw new Error("Cubeverse page did not return a successful HTTP response.");
  }

  await page.waitForFunction(() => {
    const player = document.querySelector("#viewer-host twisty-player");
    if (!player || !customElements.get("twisty-player")) return false;
    const rect = player.getBoundingClientRect();
    return rect.width > 100 && rect.height > 200;
  }, null, { timeout: 60_000 });

  const result = await page.evaluate(() => {
    const player = document.querySelector("#viewer-host twisty-player");
    return {
      customElementDefined: Boolean(customElements.get("twisty-player")),
      playerTag: player?.tagName ?? null,
      width: Math.round(player?.getBoundingClientRect().width ?? 0),
      height: Math.round(player?.getBoundingClientRect().height ?? 0),
      engineStatus: document.querySelector("#engine-tag")?.textContent ?? null,
      title: document.querySelector("#puzzle-title")?.textContent ?? null,
    };
  });

  if (!result.customElementDefined || result.playerTag !== "TWISTY-PLAYER") {
    throw new Error("The cube player custom element did not initialise.");
  }
  if (!result.engineStatus?.includes("ENGINE READY")) {
    throw new Error("The studio did not report the viewer as ready: " + result.engineStatus);
  }
  const loadedModules = new Set(moduleResponses.filter((entry) => entry.status === 200).map((entry) => entry.path.split("/").pop()));
  if (!loadedModules.has("app.js") || !loadedModules.has("session.js")) {
    throw new Error("The deployed artifact did not successfully load both app.js and session.js: " + JSON.stringify(moduleResponses));
  }
  if (pageErrors.length) {
    throw new Error("Browser runtime errors: " + pageErrors.join(" | "));
  }

  console.log("3D viewer smoke test passed:", JSON.stringify(result));
} finally {
  await browser.close();
}
