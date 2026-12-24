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
  await page.addInitScript(() => {
    window.__cubeversePointerDebug = [];
    for (const type of ["pointerdown", "pointermove", "pointerup"]) {
      document.addEventListener(type, (event) => {
        const path = event.composedPath?.() || [];
        if (!path.some((node) => node?.tagName?.toLowerCase() === "twisty-player")) return;
        window.__cubeversePointerDebug.push({
          type,
          tag: event.target?.tagName || null,
          id: event.target?.id || null,
          engine: event.target?.dataset?.engine || null,
          button: event.button,
          x: event.clientX,
          y: event.clientY,
          path: path.slice(0, 7).map((node) => node?.tagName?.toLowerCase?.() || node?.nodeName || ""),
        });
      }, true);
    }
  });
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

  await page.waitForFunction(() => document.querySelectorAll(".puzzle-item").length > 0);
  const viewerChrome = await page.locator(".viewer").evaluate((viewer) => ({
    helpStrip: Boolean(viewer.querySelector(".viewer-help")),
    hiddenPuzzleCode: viewer.querySelector("#viewer-puzzle-code")?.hidden ?? false,
  }));
  if (viewerChrome.helpStrip || !viewerChrome.hiddenPuzzleCode) {
    throw new Error("The bottom viewer instruction strip is still visible or puzzle metadata was removed: " +
      JSON.stringify(viewerChrome));
  }
  // Puzzle-family academy: preserve track-specific lessons and progress.
  await page.locator("#academy-track").selectOption("babyfto");
  await page.waitForFunction(() =>
    document.querySelector("#academy-title")?.textContent === "Baby FTO / Skewb Diamond" &&
    document.querySelectorAll("#lesson-list [data-lesson]").length === 4
  );
  if (!await page.locator("#academy-puzzle").textContent().then((value) => value.includes("BABY FTO"))) {
    throw new Error("Baby FTO academy track label was not updated.");
  }
  await page.locator("#lesson-list [data-lesson=\"2\"]").click();
  if (!(await page.locator("#lesson-name").textContent()).includes("inverse")) {
    throw new Error("Baby FTO lesson selection did not update the lesson panel.");
  }
  await page.locator("#lesson-complete").click();
  await page.waitForFunction(() =>
    document.querySelector("#lesson-complete")?.disabled === true &&
    document.querySelector("#lesson-progress")?.textContent === "1 / 4"
  );
  await page.locator("#academy-track").selectOption("3x");
  await page.waitForFunction(() =>
    document.querySelector("#academy-title")?.textContent === "3×3 Beginner academy" &&
    document.querySelectorAll("#lesson-list [data-lesson]").length === 7
  );
  if (await page.locator("#lesson-progress").textContent() !== "0 / 7") {
    throw new Error("Lesson completion leaked between puzzle-family tracks.");
  }
  await page.locator('[data-lesson="0"]').click();
  if (await page.locator("#lesson-step-count").textContent() !== "STEP 1 / 3" ||
      !(await page.locator("#lesson-steps li.active").textContent()).includes("Locate a white edge")) {
    throw new Error("Guided Academy did not highlight the first instruction.");
  }
  await page.locator("#lesson-step-next").click();
  if (await page.locator("#lesson-step-count").textContent() !== "STEP 2 / 3" ||
      !(await page.locator("#lesson-steps li.active").textContent()).includes("matching side centre")) {
    throw new Error("Guided Academy Next step did not advance the active instruction.");
  }
  await page.locator("#lesson-step-back").click();
  if (await page.locator("#lesson-step-count").textContent() !== "STEP 1 / 3") {
    throw new Error("Guided Academy Previous step did not rewind the active instruction.");
  }
  await page.waitForFunction(() => document.querySelector("#viewer-host")?.dataset.rendererReady === "true");
  await page.locator("#lesson-load-trainer").click();
  await page.waitForFunction(() => document.querySelector("#trainer-position")?.textContent === "0 / 6", null, { timeout: 15_000 });
  await page.locator("#trainer-next").click();
  if (await page.locator("#trainer-position").textContent() !== "1 / 6") {
    throw new Error("Academy lesson did not hand its sequence to the Algorithm Trainer.");
  }
  await page.locator("#trainer-back").click();
  if (await page.locator("#trainer-position").textContent() !== "0 / 6") {
    throw new Error("Algorithm Trainer did not rewind the Academy sequence.");
  }
  await page.locator("#academy-track").selectOption("pyraminx");
  await page.locator("#lesson-list [data-lesson=\"0\"]").click();
  await page.locator("#lesson-practice").click();
  await page.waitForFunction(() =>
    document.querySelector("#puzzle-title")?.textContent === "Pyraminx"
  );
  // The academy button is expected to select the right puzzle immediately.
  // Its 3D renderer is exercised by the dedicated family smoke tests below.
  await page.locator("#academy-track").selectOption("3x");

  const duplicateIds = await page.evaluate(() => {
    const ids = [...document.querySelectorAll(".puzzle-item")].map((button) => button.dataset.puzzle);
    return ids.filter((id, index) => ids.indexOf(id) !== index);
  });
  if (duplicateIds.length) throw new Error("Duplicate puzzle catalogue IDs: " + duplicateIds.join(", "));

  const invertMoveToken = (token) =>
    token.endsWith("2") ? token : token.endsWith("'") ? token.slice(0, -1) : token + "'";

  const attemptMouseLayerTurn = async () => {
    const canvas = page.locator('#viewer-host canvas[data-engine="three.js"], #viewer-host canvas[data-engine="three.js-shape-mod"]').first();
    await canvas.scrollIntoViewIfNeeded();
    const before = Number(await page.locator("#history-count").textContent());
    const fractions = [
      [0.25, 0.25], [0.5, 0.25], [0.75, 0.25],
      [0.25, 0.4], [0.4, 0.4], [0.5, 0.4], [0.6, 0.4], [0.75, 0.4],
      [0.25, 0.5], [0.4, 0.5], [0.5, 0.5], [0.6, 0.5], [0.75, 0.5],
      [0.25, 0.6], [0.4, 0.6], [0.5, 0.6], [0.6, 0.6], [0.75, 0.6],
      [0.25, 0.75], [0.5, 0.75], [0.75, 0.75],
    ];
    for (const [fx, fy] of fractions) {
      await canvas.scrollIntoViewIfNeeded();
      const bounds = await canvas.boundingBox();
      if (!bounds) return false;
      const x = bounds.x + bounds.width * fx;
      const y = bounds.y + bounds.height * fy;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 20, y, { steps: 3 });
      await page.waitForTimeout(45);
      const preview = await page.locator("#viewer-host").evaluate((host) => ({
        angle: Number(host.dataset.mousePreviewAngle || 0),
        token: host.dataset.mouseLastPreviewMove || "",
        historyBeforeRelease: Number(document.querySelector("#history-count")?.textContent || 0),
      }));
      await page.mouse.up();
      await page.waitForTimeout(210);
      if (Number(await page.locator("#history-count").textContent()) > before) {
        const result = await page.locator("#viewer-host").evaluate((host) => {
          const move = host.dataset.mouseLastGeneratedMove || "";
          const face = move.replace(/^\d+/, "").charAt(0).toUpperCase();
          const moveAxis = { R:"x", L:"x", M:"x", U:"y", D:"y", E:"y", F:"z", B:"z", S:"z" }[face] || "";
          return {
            move,
            axis: host.dataset.mouseLastSelectedAxis || "",
            layer: host.dataset.mouseLastSelectedLayer || "",
            dragDot: Number(host.dataset.mouseLastDragDot || 0),
            moveAxis,
            pickedGrid: host.dataset.mouseLastPickedGrid || "",
            pickedNormal: host.dataset.mouseLastPickedNormal || "",
          };
        });
        return { ...result, previewAngle: preview.angle, previewMove: preview.token,
          historyBeforeRelease: preview.historyBeforeRelease, historyBefore: before, fx, fy };
      }
      await page.locator("#reset-view").click();
    }
    return false;
  };

  const attemptTopLayerDrag = async () => {
    const canvas = page.locator('#viewer-host canvas[data-engine="three.js"]').first();
    await canvas.scrollIntoViewIfNeeded();
    const fractions = [
      [0.38, 0.25], [0.45, 0.25], [0.52, 0.25], [0.60, 0.25],
      [0.32, 0.32], [0.40, 0.32], [0.50, 0.32], [0.60, 0.32], [0.68, 0.32],
      [0.35, 0.40], [0.45, 0.40], [0.55, 0.40], [0.65, 0.40],
    ];
    for (const [fx, fy] of fractions) {
      await page.locator("#reset-btn").click();
      await page.waitForFunction(() => document.querySelector("#history-count")?.textContent === "0");
      const bounds = await canvas.boundingBox();
      if (!bounds) return false;
      const x = bounds.x + bounds.width * fx;
      const y = bounds.y + bounds.height * fy;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 26, y, { steps: 4 });
      await page.mouse.up();
      await page.waitForTimeout(230);
      const result = await page.locator("#viewer-host").evaluate((host) => {
        const normal = (host.dataset.mouseLastPickedNormal || "").split(",").map(Number);
        const grid = (host.dataset.mouseLastPickedGrid || "").split(",").map(Number);
        const move = host.dataset.mouseLastGeneratedMove || "";
        const face = move.replace(/^\d+/, "").charAt(0).toUpperCase();
        const moveAxis = { R:"x", L:"x", U:"y", D:"y", F:"z", B:"z", M:"x", E:"y", S:"z" }[face] || "";
        return {
          picked: host.dataset.mouseLastPointerPick === "picked",
          normal,
          grid,
          move,
          moveAxis,
          selectedAxis: host.dataset.mouseLastSelectedAxis || "",
          selectedLayer: host.dataset.mouseLastSelectedLayer || "",
        };
      });
      const history = Number(await page.locator("#history-count").textContent());
      if (result.picked && result.normal.length === 3 && result.normal[1] > 0.75) {
        if (history > 0 && (result.moveAxis !== "y" || result.grid[1] !== 2)) {
          throw new Error("A top-face sticker drag selected a different layer: " + JSON.stringify(result));
        }
        if (history > 0 && result.moveAxis === "y" && result.grid[1] === 2) return result;
      }
    }
    return false;
  };
  const attemptSquare1LayerDrag = async () => {
    const canvas = page.locator('#viewer-host canvas[data-engine="three.js-square1"]').first();
    await canvas.scrollIntoViewIfNeeded();
    const fractions = [
      [0.30, 0.30], [0.40, 0.30], [0.50, 0.30], [0.60, 0.30], [0.70, 0.30],
      [0.28, 0.42], [0.38, 0.42], [0.50, 0.42], [0.62, 0.42], [0.72, 0.42],
      [0.30, 0.58], [0.40, 0.58], [0.50, 0.58], [0.60, 0.58], [0.70, 0.58],
    ];
    for (const [fx, fy] of fractions) {
      await page.locator("#reset-btn").click();
      await page.waitForFunction(() => document.querySelector("#history-count")?.textContent === "0");
      const bounds = await canvas.boundingBox();
      if (!bounds) return false;
      const x = bounds.x + bounds.width * fx;
      const y = bounds.y + bounds.height * fy;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 34, y, { steps: 4 });
      await page.waitForTimeout(45);
      const preview = await page.locator("#viewer-host").getAttribute("data-mouse-preview-progress");
      const previewMove = await page.locator("#viewer-host").getAttribute("data-mouse-preview-move");
      await page.mouse.up();
      await page.waitForTimeout(240);
      const result = await page.locator("#viewer-host").evaluate((host) => ({
        picked: host.dataset.mouseLastPointerPick === "picked",
        kind: host.dataset.mouseLastPickedKind || "",
        layer: host.dataset.mouseLastPickedLayer || "",
        move: host.dataset.mouseLastGeneratedMove || "",
      }));
      result.previewProgress = Number(preview || 0);
      result.previewMove = previewMove || "";
      if (Number(await page.locator("#history-count").textContent()) > 0) return result;
    }
    return false;
  };

  const attemptSquare1SlashDrag = async () => {
    const canvas = page.locator('#viewer-host canvas[data-engine="three.js-square1"]').first();
    await canvas.scrollIntoViewIfNeeded();
    const fractions = [
      [0.25, 0.44], [0.75, 0.44], [0.25, 0.50], [0.75, 0.50],
      [0.30, 0.56], [0.70, 0.56], [0.36, 0.48], [0.64, 0.48],
    ];
    for (const [fx, fy] of fractions) {
      await page.locator("#reset-btn").click();
      await page.waitForFunction(() => document.querySelector("#history-count")?.textContent === "0");
      const bounds = await canvas.boundingBox();
      if (!bounds) return false;
      const x = bounds.x + bounds.width * fx;
      const y = bounds.y + bounds.height * fy;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + 34, { steps: 4 });
      await page.waitForTimeout(45);
      const preview = await page.locator("#viewer-host").getAttribute("data-mouse-preview-progress");
      const previewMove = await page.locator("#viewer-host").getAttribute("data-mouse-preview-move");
      await page.mouse.up();
      await page.waitForTimeout(240);
      const result = await page.locator("#viewer-host").evaluate((host) => ({
        picked: host.dataset.mouseLastPointerPick === "picked",
        kind: host.dataset.mouseLastPickedKind || "",
        move: host.dataset.mouseLastGeneratedMove || "",
        equator: host.dataset.square1Equator || "",
      }));
      result.previewProgress = Number(preview || 0);
      result.previewMove = previewMove || "";
      if (Number(await page.locator("#history-count").textContent()) > 0) return result;
    }
    return false;
  };

  const attemptGhostLayerDrag = async () => {
    const canvas = page.locator('#viewer-host canvas[data-engine="three.js-ghost-cube"]').first();
    await canvas.scrollIntoViewIfNeeded();
    const fractions = [
      [0.25, 0.25], [0.40, 0.25], [0.55, 0.25], [0.70, 0.25],
      [0.25, 0.40], [0.40, 0.40], [0.55, 0.40], [0.70, 0.40],
      [0.25, 0.55], [0.40, 0.55], [0.55, 0.55], [0.70, 0.55],
      [0.25, 0.70], [0.40, 0.70], [0.55, 0.70], [0.70, 0.70],
    ];
    for (const [fx, fy] of fractions) {
      await page.locator("#reset-btn").click();
      await page.waitForFunction(() => document.querySelector("#history-count")?.textContent === "0");
      const bounds = await canvas.boundingBox();
      if (!bounds) return false;
      const x = bounds.x + bounds.width * fx;
      const y = bounds.y + bounds.height * fy;
      await page.mouse.move(x, y);
      const historyBefore = Number(await page.locator("#history-count").textContent());
      await page.mouse.down();
      await page.mouse.move(x + 32, y + 4, { steps: 4 });
      await page.waitForTimeout(55);
      const preview = await page.locator("#viewer-host").evaluate((host) => ({
        progress: Number(host.dataset.mousePreviewProgress || 0),
        move: host.dataset.mouseLastPreviewMove || "",
        angle: Number(host.dataset.mousePreviewAngle || 0),
        history: Number(document.querySelector("#history-count")?.textContent || 0),
      }));
      await page.mouse.up();
      await page.waitForTimeout(240);
      const result = await page.locator("#viewer-host").evaluate((host) => ({
        picked: host.dataset.mouseLastPointerPick === "picked",
        layer: Number(host.dataset.mouseLastPickedLayer),
        move: host.dataset.mouseLastGeneratedMove || "",
        alignment: Number(host.dataset.mouseLastDragAlignment || 0),
      }));
      result.previewProgress = preview.progress;
      result.previewMove = preview.move;
      result.previewAngle = preview.angle;
      result.historyBeforeRelease = preview.history;
      if (Number(await page.locator("#history-count").textContent()) > historyBefore) return result;
    }
    return false;
  };

  const attemptPolyhedralStickerDrag = async () => {
    await page.locator("#interaction-turn").click();
    const player = page.locator("#viewer-host twisty-player");
    await player.scrollIntoViewIfNeeded();
    const bounds = await player.boundingBox();
    if (!bounds) return false;
    const playerDiagnostics = await player.evaluate(async (element) => {
      const vantages = Array.from(await element.experimentalCurrentVantages());
      const vantageBounds = vantages.map((vantage) => {
        const rect = vantage.getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      });
      const canvases = typeof element.experimentalCurrentCanvases === "function"
        ? await element.experimentalCurrentCanvases()
        : [];
      const canvasBounds = canvases.map((canvas) => {
        const rect = canvas.getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, pixels: [canvas.width, canvas.height] };
      });
      return {
        vantageBounds,
        canvasBounds,
        movePressInput: await element.experimentalModel.twistySceneModel.movePressInput.get(),
        dragInput: await element.experimentalModel.twistySceneModel.dragInput.get(),
      };
    });
    const vantageBounds = playerDiagnostics.vantageBounds;
    const canvasBounds = playerDiagnostics.canvasBounds;
    const targetBounds = canvasBounds.find((rect) => rect.width > 200 && rect.height > 100) ||
      vantageBounds.find((rect) => rect.width > 200 && rect.height > 100) || bounds;
    const points = [
      [0.50, 0.42], [0.43, 0.40], [0.57, 0.40],
      [0.40, 0.50], [0.60, 0.50], [0.50, 0.58],
      [0.30, 0.32], [0.70, 0.32], [0.30, 0.68], [0.70, 0.68],
    ];
    const readAlgorithm = async () => player.evaluate(async (element) =>
      (await element.experimentalGet.alg()).toString()
    );
    const attempts = [];
    for (const [fx, fy] of points) {
      const before = await readAlgorithm();
      const historyCountBefore = Number(await page.locator("#history-count").textContent());
      const x = targetBounds.x + targetBounds.width * fx;
      const y = targetBounds.y + targetBounds.height * fy;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 26, y + 3, { steps: 4 });
      const preview = await page.locator("#viewer-host").evaluate((host, historyCountBefore) => ({
        mode: host.dataset.mousePreviewMode || "",
        progress: Number(host.dataset.mousePreviewProgress || 0),
        move: host.dataset.mousePreviewMove || "",
        angle: Number(host.dataset.mousePreviewAngle || 0),
        historyBeforeRelease: Number(document.querySelector("#history-count")?.textContent || 0),
        historyCountBefore,
      }), historyCountBefore);
      await page.mouse.up();
      await page.waitForTimeout(350);
      const after = await readAlgorithm();
      const gestureDebug = await page.locator("#viewer-host").evaluate((host) => ({
        surfaceHit: host.dataset.mouseLastSurfaceHit || null,
        target: host.dataset.mouseGestureTarget || null,
        orbitMoves: Number(host.dataset.mouseOrbitMoves || 0),
        hitTestError: host.dataset.puzzleHitTestError || null,
        syncError: host.dataset.nativeMoveSyncError || null,
      }));
      attempts.push({ x: Math.round(x), y: Math.round(y), before, after, ...gestureDebug });
      if (after !== before) {
        return {
          changed: true,
          gesture: "drag",
          before,
          after,
          preview,
          x: Math.round(fx * 100),
          y: Math.round(fy * 100),
          targetBounds,
          vantageBounds,
          ...gestureDebug,
        };
      }
    }
    return {
      changed: false,
      playerBounds: bounds,
      targetBounds,
      playerDiagnostics,
      finalGestureDebug: await page.locator("#viewer-host").evaluate((host) => ({
        surfaceHit: host.dataset.mouseLastSurfaceHit || null,
        target: host.dataset.mouseGestureTarget || null,
        orbitMoves: Number(host.dataset.mouseOrbitMoves || 0),
        syncError: host.dataset.nativeMoveSyncError || null,
      })),
      vantageBounds,
      canvasBounds,
      attempts,
      pointerEvents: await page.evaluate(() => window.__cubeversePointerDebug?.slice(-30) || []),
    };
  };

  const attemptRediCornerClick = async () => {
    const canvas = page.locator('#viewer-host canvas[data-engine="three.js-redi"]').first();
    await canvas.scrollIntoViewIfNeeded();
    const fractions = [
      [0.28, 0.27], [0.38, 0.27], [0.50, 0.27], [0.62, 0.27], [0.72, 0.27],
      [0.28, 0.40], [0.40, 0.40], [0.60, 0.40], [0.72, 0.40],
      [0.28, 0.57], [0.40, 0.57], [0.60, 0.57], [0.72, 0.57],
      [0.32, 0.70], [0.50, 0.70], [0.68, 0.70],
    ];
    for (const [fx, fy] of fractions) {
      const bounds = await canvas.boundingBox();
      if (!bounds) return false;
      const x = bounds.x + bounds.width * fx;
      const y = bounds.y + bounds.height * fy;
      await page.mouse.click(x, y);
      await page.waitForTimeout(250);
      const result = await page.locator("#viewer-host").evaluate((host) => ({
        token: host.dataset.mouseLastCornerMove || "",
        picked: host.dataset.mouseLastPointerPick === "picked",
        corners: host.dataset.rediCorners || "",
      }));
      if (Number(await page.locator("#history-count").textContent()) > 0) return { ...result, x, y };
    }
    return false;
  };

  const verifyOrbitMode = async (canvasLocator) => {
    await page.locator("#interaction-orbit").click();
    const before = Number(await page.locator("#viewer-host").getAttribute("data-mouse-orbit-moves") || 0);
    const bounds = await canvasLocator.boundingBox();
    if (!bounds) return false;
    const x = bounds.x + bounds.width * 0.5;
    const y = bounds.y + bounds.height * 0.5;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 24, y + 18, { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    const after = Number(await page.locator("#viewer-host").getAttribute("data-mouse-orbit-moves") || 0);
    const mode = await page.locator("#viewer-host").getAttribute("data-interaction-mode");
    await page.locator("#interaction-turn").click();
    return after > before && mode === "orbit";
  };

  const verifyWheelZoom = async (playerLocator) => {
    const before = await playerLocator.evaluate(async (player) =>
      (await player.experimentalModel.twistySceneModel.orbitCoordinates.get()).distance
    );
    const bounds = await playerLocator.boundingBox();
    if (!bounds) return false;
    await page.mouse.move(bounds.x + bounds.width * 0.5, bounds.y + bounds.height * 0.5);
    await page.mouse.wheel(0, -180);
    await page.waitForFunction(async (previous) => {
      const player = document.querySelector("#viewer-host twisty-player");
      const distance = (await player?.experimentalModel.twistySceneModel.orbitCoordinates.get())?.distance;
      return Number.isFinite(distance) && distance < previous - 0.01;
    }, before, { timeout: 5_000 });
    const after = await playerLocator.evaluate(async (player) =>
      (await player.experimentalModel.twistySceneModel.orbitCoordinates.get()).distance
    );
    return after < before;
  };

  const verifyTouchPinchAndInertia = async (playerLocator) => {
    await page.locator("#interaction-turn").click();
    const bounds = await playerLocator.boundingBox();
    if (!bounds) return false;
    const before = await playerLocator.evaluate(async (player) => ({
      distance: (await player.experimentalModel.twistySceneModel.orbitCoordinates.get()).distance,
      history: document.querySelector("#history-count")?.textContent || "0",
    }));
    await playerLocator.evaluate((element, rect) => {
      const originalSetCapture = element.setPointerCapture;
      const originalReleaseCapture = element.releasePointerCapture;
      element.setPointerCapture = () => {};
      element.releasePointerCapture = () => {};
      const firstId = 71;
      const secondId = 72;
      const centerX = rect.x + rect.width / 2;
      const centerY = rect.y + rect.height / 2;
      const dispatch = (type, pointerId, x, y) => {
        element.dispatchEvent(new PointerEvent(type, {
          pointerId,
          pointerType: "touch",
          isPrimary: pointerId === firstId,
          button: 0,
          buttons: type === "pointerup" || type === "pointercancel" ? 0 : 1,
          clientX: x,
          clientY: y,
          bubbles: true,
          composed: true,
          cancelable: true,
        }));
      };
      try {
        // A second finger must cancel a pending piece gesture, not commit it.
        dispatch("pointerdown", firstId, centerX - 50, centerY);
        dispatch("pointerdown", secondId, centerX + 50, centerY);
        dispatch("pointermove", secondId, centerX + 120, centerY + 6);
        dispatch("pointermove", firstId, centerX - 60, centerY + 18);
        dispatch("pointermove", secondId, centerX + 140, centerY + 18);
        dispatch("pointerup", secondId, centerX + 140, centerY + 18);
        // The remaining finger becomes a camera-orbit gesture, never a piece turn.
        dispatch("pointermove", firstId, centerX - 30, centerY + 42);
        dispatch("pointerup", firstId, centerX - 30, centerY + 42);
      } finally {
        element.setPointerCapture = originalSetCapture;
        element.releasePointerCapture = originalReleaseCapture;
      }
    }, bounds);
    await page.waitForTimeout(120);
    const after = await playerLocator.evaluate(async (player) => {
      const host = document.querySelector("#viewer-host");
      return {
        distance: (await player.experimentalModel.twistySceneModel.orbitCoordinates.get()).distance,
        history: document.querySelector("#history-count")?.textContent || "0",
        pinchUpdates: Number(host.dataset.touchZoomMoves || 0),
        inertiaFrames: Number(host.dataset.mouseOrbitInertiaFrames || 0),
        touchGesture: host.dataset.touchGesture || "",
      };
    });
    return after.distance < before.distance - 0.02 &&
      after.history === before.history &&
      after.pinchUpdates > 0 &&
      after.inertiaFrames > 0 &&
      after.touchGesture === "";
  };

  const verifyCustomTouchPinch = async (canvasLocator) => {
    await page.locator("#interaction-turn").click();
    const bounds = await canvasLocator.boundingBox();
    if (!bounds) return false;
    const beforeHistory = await page.locator("#history-count").textContent();
    await canvasLocator.evaluate((element, rect) => {
      const originalSetCapture = element.setPointerCapture;
      const originalReleaseCapture = element.releasePointerCapture;
      element.setPointerCapture = () => {};
      element.releasePointerCapture = () => {};
      const firstId = 81;
      const secondId = 82;
      const centerX = rect.x + rect.width / 2;
      const centerY = rect.y + rect.height / 2;
      const dispatch = (type, pointerId, x, y) => {
        element.dispatchEvent(new PointerEvent(type, {
          pointerId,
          pointerType: "touch",
          isPrimary: pointerId === firstId,
          button: 0,
          buttons: type === "pointerup" || type === "pointercancel" ? 0 : 1,
          clientX: x,
          clientY: y,
          bubbles: true,
          composed: true,
          cancelable: true,
        }));
      };
      try {
        // The first touch may begin a piece drag. The second cancels it and
        // moves this gesture into camera-only pinch/orbit mode.
        dispatch("pointerdown", firstId, centerX - 50, centerY);
        dispatch("pointerdown", secondId, centerX + 50, centerY);
        dispatch("pointermove", secondId, centerX + 125, centerY + 8);
        dispatch("pointermove", firstId, centerX - 65, centerY + 18);
        dispatch("pointermove", secondId, centerX + 140, centerY + 18);
        dispatch("pointerup", secondId, centerX + 140, centerY + 18);
        dispatch("pointermove", firstId, centerX - 25, centerY + 48);
        dispatch("pointerup", firstId, centerX - 25, centerY + 48);
      } finally {
        element.setPointerCapture = originalSetCapture;
        element.releasePointerCapture = originalReleaseCapture;
      }
    }, bounds);
    await page.waitForFunction(() => {
      const host = document.querySelector("#viewer-host");
      return Number(host?.dataset.mouseOrbitInertiaFrames || 0) > 0 &&
        Number(host?.dataset.touchPinchMoves || 0) > 0;
    }, null, { timeout: 4_000 });
    const after = await page.locator("#viewer-host").evaluate((host) => ({
      startDistance: Number(host.dataset.touchCameraStartDistance || 0),
      distance: Number(host.dataset.touchCameraDistance || 0),
      pinchUpdates: Number(host.dataset.touchPinchMoves || 0),
      inertiaFrames: Number(host.dataset.mouseOrbitInertiaFrames || 0),
      touchGesture: host.dataset.touchGesture || "",
      history: document.querySelector("#history-count")?.textContent || "0",
    }));
    return after.startDistance > after.distance &&
      after.pinchUpdates > 0 &&
      after.inertiaFrames > 0 &&
      after.touchGesture === "" &&
      after.history === beforeHistory;
  };

  const verifyAutoBackgroundOrbit = async (stageLocator) => {
    await page.locator("#interaction-turn").click();
    const beforeOrbit = Number(await page.locator("#viewer-host").getAttribute("data-mouse-orbit-moves") || 0);
    const beforeInertiaFrames = Number(await page.locator("#viewer-host").getAttribute("data-mouse-orbit-inertia-frames") || 0);
    const beforeHistory = await page.locator("#history-count").textContent();
    const bounds = await stageLocator.boundingBox();
    if (!bounds || bounds.width < 100 || bounds.height < 100) return false;
    const x = bounds.x + Math.min(8, bounds.width * 0.02);
    const y = bounds.y + Math.min(8, bounds.height * 0.02);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 32, y + 22, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    const afterOrbit = Number(await page.locator("#viewer-host").getAttribute("data-mouse-orbit-moves") || 0);
    const afterInertiaFrames = Number(await page.locator("#viewer-host").getAttribute("data-mouse-orbit-inertia-frames") || 0);
    const afterHistory = await page.locator("#history-count").textContent();
    const mode = await page.locator("#viewer-host").getAttribute("data-interaction-mode");
    return afterOrbit > beforeOrbit && afterInertiaFrames > beforeInertiaFrames &&
      afterHistory === beforeHistory && mode === "turn";
  };

  const waitForLocalRenderer = async (id, timeout = 30_000) => {
    await page.locator('[data-puzzle="' + id + '"]').click();
    await page.waitForFunction(
      () => document.querySelector("#viewer-host twisty-player") ||
        document.querySelector("#viewer-host canvas") ||
        document.querySelector("#viewer-host .viewer-error-detail"),
      null,
      { timeout: 20_000 },
    );
    const lifecyclePlayer = page.locator("#viewer-host twisty-player");
    if (await lifecyclePlayer.count()) await lifecyclePlayer.scrollIntoViewIfNeeded();
    else await page.locator("#viewer-host").scrollIntoViewIfNeeded();
    await page.waitForFunction(
      () => document.querySelector("#viewer-host")?.dataset.rendererReady === "true",
      null,
      { timeout },
    );
    return page.evaluate(() => {
      const host = document.querySelector("#viewer-host");
      const canvas = host.querySelector('canvas[data-engine="three.js"]');
      return {
        renderer: host.dataset.renderer,
        rendererOutputKind: host.dataset.rendererOutputKind,
        variant: host.dataset.engineVariant,
        puzzle: canvas?.dataset.puzzle,
        dimensions: host.dataset.cubeDimensions,
        cubies: Number(host.dataset.cubieCount),
        stickers: Number(host.dataset.stickerCount),
        width: Math.round(canvas?.getBoundingClientRect().width ?? 0),
        height: Math.round(canvas?.getBoundingClientRect().height ?? 0),
        status: document.querySelector("#engine-tag")?.textContent ?? null,
        ariaBusy: host.getAttribute("aria-busy"),
      };
    });
  };

  const waitForShapeMod = async (id) => {
    await page.locator('[data-puzzle="' + id + '"]').click();
    await page.waitForFunction(
      (variant) => {
        const host = document.querySelector("#viewer-host");
        return host?.dataset.rendererReady === "true" &&
          host.dataset.renderer === "three.js-shape-mod" &&
          host.dataset.engineVariant === variant;
      },
      id,
      { timeout: 30_000 },
    );
    return page.evaluate(() => {
      const host = document.querySelector("#viewer-host");
      const canvas = host.querySelector('canvas[data-engine="three.js-shape-mod"]');
      return {
        variant: host.dataset.engineVariant,
        rendererOutputKind: host.dataset.rendererOutputKind,
        mouseTurnMode: host.dataset.mouseTurnMode,
        pickableStickers: Number(host.dataset.shapePickableStickerCount),
        pieceCount: Number(host.dataset.shapePieceCount),
        volume: Number(host.dataset.shapeVolume),
        geometry: host.dataset.shapeGeometry,
        stickerInset: Number(host.dataset.shapeStickerInset),
        surfacePatchCounts: JSON.parse(host.dataset.shapeSurfacePatchCounts || "{}"),
        width: Math.round(canvas?.getBoundingClientRect().width ?? 0),
        height: Math.round(canvas?.getBoundingClientRect().height ?? 0),
        status: document.querySelector("#engine-tag")?.textContent ?? null,
      };
    });
  };


  const waitForGhostRenderer = async () => {
    await page.locator('[data-puzzle="ghost"]').click();
    await page.waitForFunction(
      () => {
        const host = document.querySelector("#viewer-host");
        return host?.dataset.rendererReady === "true" &&
          host.dataset.renderer === "three.js-ghost-cube";
      },
      null,
      { timeout: 30_000 },
    );
    return page.evaluate(() => {
      const host = document.querySelector("#viewer-host");
      const canvas = host.querySelector('canvas[data-engine="three.js-ghost-cube"]');
      return {
        pieceCount: Number(host.dataset.ghostPieceCount),
        mouseTurnMode: host.dataset.mouseTurnMode,
        volume: Number(host.dataset.ghostVolume),
        geometry: host.dataset.ghostGeometry,
        aligned: host.dataset.ghostAligned === "true",
        offsets: host.dataset.ghostOffsets,
        width: Math.round(canvas?.getBoundingClientRect().width ?? 0),
        height: Math.round(canvas?.getBoundingClientRect().height ?? 0),
        status: document.querySelector("#engine-tag")?.textContent ?? null,
      };
    });
  };


  const waitForSquare1Renderer = async () => {
    await page.locator('[data-puzzle="square1"]').click();
    await page.waitForFunction(
      () => {
        const host = document.querySelector("#viewer-host");
        return host?.dataset.rendererReady === "true" &&
          host.dataset.renderer === "three.js-square1";
      },
      null,
      { timeout: 30_000 },
    );
    return page.evaluate(() => {
      const host = document.querySelector("#viewer-host");
      const canvas = host.querySelector('canvas[data-engine="three.js-square1"]');
      return {
        pieceCount: Number(host.dataset.square1PieceCount),
        geometry: host.dataset.square1Geometry,
        stickerInset: Number(host.dataset.square1StickerInset),
        slashLegal: host.dataset.square1SlashLegal === "true",
        cubeShape: host.dataset.square1CubeShape === "true",
        equator: host.dataset.square1Equator,
        topPieces: Number(host.dataset.square1TopPieces),
        bottomPieces: Number(host.dataset.square1BottomPieces),
        width: Math.round(canvas?.getBoundingClientRect().width ?? 0),
        height: Math.round(canvas?.getBoundingClientRect().height ?? 0),
        status: document.querySelector("#engine-tag")?.textContent ?? null,
      };
    });
  };


  const waitForClockRenderer = async () => {
    await page.locator('[data-puzzle="clock"]').click();
    await page.waitForFunction(
      () => {
        const host = document.querySelector("#viewer-host");
        return host?.dataset.rendererReady === "true" &&
          host.dataset.renderer === "three.js-clock" &&
          host.dataset.clockDialCount === "18";
      },
      null,
      { timeout: 30_000 },
    );
    return page.evaluate(() => {
      const host = document.querySelector("#viewer-host");
      const canvas = host.querySelector('canvas[data-engine="three.js-clock"]');
      return {
        dialCount: Number(host.dataset.clockDialCount),
        independentDials: Number(host.dataset.clockIndependentDialCount),
        side: host.dataset.clockSide,
        solved: host.dataset.clockSolved === "true",
        pins: host.dataset.clockPins,
        dials: host.dataset.clockDials,
        width: Math.round(canvas?.getBoundingClientRect().width ?? 0),
        height: Math.round(canvas?.getBoundingClientRect().height ?? 0),
        status: document.querySelector("#engine-tag")?.textContent ?? null,
      };
    });
  };


  const waitForRediRenderer = async () => {
    await page.locator('[data-puzzle="redicube"]').click();
    await page.waitForFunction(
      () => {
        const host = document.querySelector("#viewer-host");
        return host?.dataset.rendererReady === "true" &&
          host.dataset.renderer === "three.js-redi" &&
          host.dataset.rediCornerCount === "8";
      },
      null,
      { timeout: 30_000 },
    );
    return page.evaluate(() => {
      const host = document.querySelector("#viewer-host");
      const canvas = host.querySelector('canvas[data-engine="three.js-redi"]');
      return {
        corners: Number(host.dataset.rediCornerCount),
        edges: Number(host.dataset.rediEdgeCount),
        centres: Number(host.dataset.rediCentreCount),
        solved: host.dataset.rediSolved === "true",
        cornerOrientations: host.dataset.rediCorners,
        edgePermutation: host.dataset.rediEdges,
        width: Math.round(canvas?.getBoundingClientRect().width ?? 0),
        height: Math.round(canvas?.getBoundingClientRect().height ?? 0),
        status: document.querySelector("#engine-tag")?.textContent ?? null,
      };
    });
  };


  const waitForBabyFTORenderer = async () => {
    await page.locator('[data-puzzle="babyfto"]').click();
    await page.waitForFunction(
      () => {
        const host = document.querySelector("#viewer-host");
        return host?.dataset.rendererReady === "true" &&
          host.dataset.renderer === "cubing.js-baby-fto" &&
          host.dataset.puzzleId === "baby_fto";
      },
      null,
      { timeout: 60_000 },
    );
    await page.waitForTimeout(350);
    return page.evaluate(async () => {
      const host = document.querySelector("#viewer-host");
      const player = host.querySelector("twisty-player");
      const canvases = player && typeof player.experimentalCurrentCanvases === "function"
        ? await player.experimentalCurrentCanvases()
        : [];
      return {
        puzzleId: host.dataset.puzzleId,
        rendererOutputKind: host.dataset.rendererOutputKind,
        visiblePixels: Number(host.dataset.rendererVisiblePixels),
        colourBuckets: Number(host.dataset.rendererColourBuckets),
        viewerControlPanel: host.dataset.viewerControlPanel,
        mouseTurnMode: host.dataset.mouseTurnMode,
        pieceCount: Number(host.dataset.babyFtoPieceCount),
        corners: Number(host.dataset.babyFtoCornerCount),
        faceCentres: Number(host.dataset.babyFtoFaceCentreCount),
        moves: Number(host.dataset.babyFtoMoveCount),
        algorithm: host.dataset.babyFtoAlgorithm,
        backView: await player.experimentalModel.backView.get(),
        controlPanel: await player.experimentalModel.controlPanel.get(),
        viewerLink: await player.experimentalModel.viewerLink.get(),
        canvasCount: canvases.filter((canvas) => canvas.width > 100 && canvas.height > 100).length,
        canvasViewports: canvases.filter((canvas) => canvas.width > 100 && canvas.height > 100)
          .map((canvas) => {
            const rect = canvas.getBoundingClientRect();
            return [Math.round(rect.width), Math.round(rect.height)];
          }),
        playerViewport: [
          Math.round(player.getBoundingClientRect().width),
          Math.round(player.getBoundingClientRect().height),
        ],
        rendererOutputKind: host.dataset.rendererOutputKind,
        visiblePixels: Number(host.dataset.rendererVisiblePixels),
        colourBuckets: Number(host.dataset.rendererColourBuckets),
        screenshotLength: player && typeof player.experimentalScreenshot === "function"
          ? (await player.experimentalScreenshot({ width: 480, height: 320 })).length
          : 0,
        player: Boolean(player),
        width: Math.round(player?.getBoundingClientRect().width ?? 0),
        height: Math.round(player?.getBoundingClientRect().height ?? 0),
        status: document.querySelector("#engine-tag")?.textContent ?? null,
      };
    });
  };




  const initial = await page.evaluate(() => document.querySelector('[data-puzzle="3x"]')?.click());
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.rendererReady === "true",
    null,
    { timeout: 60_000 },
  );
  await page.locator("#trainer-alg-input").fill("R U R' U'");
  await page.locator("#trainer-load").click();
  await page.waitForFunction(() => document.querySelector("#trainer-position")?.textContent === "0 / 4");
  await page.locator("#trainer-next").click();
  await page.waitForFunction(() => document.querySelector("#trainer-position")?.textContent === "1 / 4");
  await page.locator("#trainer-next").click();
  await page.waitForFunction(() => document.querySelector("#trainer-position")?.textContent === "2 / 4" && document.querySelector("#move-log")?.textContent?.includes("R U"));
  await page.locator("#trainer-back").click();
  await page.waitForFunction(() => document.querySelector("#trainer-position")?.textContent === "1 / 4");
  await page.locator("#trainer-seek").evaluate((element) => { element.value = "3"; element.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForFunction(() => document.querySelector("#trainer-position")?.textContent === "3 / 4");
  await page.locator("#trainer-seek").evaluate((element) => { element.value = "0"; element.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.locator("#trainer-speed").selectOption("350");
  await page.locator("#trainer-play").click();
  await page.waitForFunction(() => document.querySelector("#trainer-position")?.textContent === "4 / 4", null, { timeout: 5_000 });
  if (!(await page.locator("#trainer-explanation").textContent()).includes("complete")) throw new Error("Algorithm trainer did not report completion.");
  await page.locator("#trainer-reset").click();
  await page.waitForFunction(() => document.querySelector("#trainer-position")?.textContent === "0 / 4");
  if (!await verifyOrbitMode(page.locator('#viewer-host canvas[data-engine="three.js"]').first())) {
    throw new Error("3×3 Orbit mode did not rotate the camera independently of puzzle turns.");
  }
  if (await page.locator("#interaction-coach-status").textContent() !== "TURN PIECES") {
    throw new Error("Interaction Coach did not return to Turn pieces mode.");
  }
  console.log("Interactive algorithm trainer and explicit Turn/Orbit mouse modes passed.");

  // The analysis lab compares notation cost and expands each token into a layer/direction description.
  await page.locator("#analysis-compare").click();
  await page.waitForFunction(() =>
    document.querySelector("#analysis-a-moves")?.textContent === "4" &&
    document.querySelector("#analysis-b-qtm")?.textContent === "6"
  );
  const analysisSummary = await page.evaluate(() => ({
    firstMoves: document.querySelector("#analysis-a-moves")?.textContent,
    firstQtm: document.querySelector("#analysis-a-qtm")?.textContent,
    secondQtm: document.querySelector("#analysis-b-qtm")?.textContent,
    breakdown: document.querySelector("#analysis-a-breakdown")?.textContent,
  }));
  if (!analysisSummary.breakdown.includes("top outer layer") ||
      analysisSummary.firstMoves !== "4" || analysisSummary.firstQtm !== "4" ||
      analysisSummary.secondQtm !== "6") {
    throw new Error("Algorithm analysis metrics or move descriptions are incorrect: " + JSON.stringify(analysisSummary));
  }
  await page.locator("#analysis-library").selectOption("R U R' U R U2 R'");
  await page.waitForFunction(() => document.querySelector("#analysis-a-moves")?.textContent === "7");
  await page.locator("#analysis-use-a").click();
  await page.locator("#trainer-load").click();
  await page.waitForFunction(() => document.querySelector("#trainer-position")?.textContent === "0 / 7");
  await page.locator("#trainer-reset").click();
  await page.locator("#analysis-alg-b").fill("R Q U");
  await page.locator("#analysis-compare").click();
  if (!(await page.locator("#analysis-feedback").textContent()).includes("Unsupported move token") ||
      await page.locator("#analysis-results").isVisible()) {
    throw new Error("Algorithm analysis should reject unsupported notation without showing stale results.");
  }
  await page.locator("#analysis-alg-b").fill("R U2 R' U2");
  await page.locator("#analysis-compare").click();
  console.log("Algorithm analysis comparison, library selection, trainer handoff and notation validation passed.");


  await page.waitForTimeout(500);
  const cube = await page.evaluate(() => {
    const host = document.querySelector("#viewer-host");
    const canvas = host.querySelector('canvas[data-engine="three.js"]');
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) throw new Error("The NxN canvas has no WebGL context.");
    const width = gl.drawingBufferWidth;
    const height = gl.drawingBufferHeight;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let saturatedPixels = 0;
    const buckets = new Set();
    for (let i = 0; i < pixels.length; i += 16) {
      const red = pixels[i], green = pixels[i + 1], blue = pixels[i + 2];
      if (Math.max(red, green, blue) > 90 &&
          Math.max(red, green, blue) - Math.min(red, green, blue) > 35) saturatedPixels += 1;
      buckets.add(Math.floor(red / 24) + ":" + Math.floor(green / 24) + ":" + Math.floor(blue / 24));
    }
    return {
      puzzle: canvas.dataset.puzzle,
      rendererOutputKind: host.dataset.rendererOutputKind,
      cubies: Number(host.dataset.cubieCount),
      stickers: Number(host.dataset.stickerCount),
      width: Math.round(canvas.getBoundingClientRect().width),
      height: Math.round(canvas.getBoundingClientRect().height),
      saturatedPixels,
      colorBuckets: buckets.size,
      status: document.querySelector("#engine-tag")?.textContent ?? null,
    };
  });
  if (cube.rendererOutputKind !== "webgl-frame" || cube.puzzle !== "3x3x3" || cube.cubies !== 27 || cube.stickers !== 54 ||
      cube.width < 200 || cube.height < 200 || cube.saturatedPixels < 100 || cube.colorBuckets < 5 ||
      !cube.status?.includes("NXN ENGINE READY")) {
    throw new Error("The 3×3 cube is not visibly rendered: " + JSON.stringify(cube));
  }
  console.log("3×3 visible cube test passed:", JSON.stringify(cube));

  await page.locator("#reset-view").click();
  const topLayerDrag = await attemptTopLayerDrag();
  if (!topLayerDrag || topLayerDrag.moveAxis !== "y" || topLayerDrag.grid[1] !== 2) {
    throw new Error("Top-face mouse drag must select the top layer, not a neighbouring slice: " + JSON.stringify(topLayerDrag));
  }
  await page.locator("#reset-btn").click();
  await page.waitForFunction(() => document.querySelector("#history-count")?.textContent === "0");
  console.log("Top-face drag maps to the picked top layer:", JSON.stringify(topLayerDrag));

  const cubeCanvas = page.locator('#viewer-host canvas[data-engine="three.js"]').first();
  await page.locator("#camera-sensitivity").evaluate((slider) => {
    slider.value = "1.7";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
  });
  if (await page.locator("#camera-sensitivity-value").textContent() !== "170%" ||
      await page.locator("#viewer-host").getAttribute("data-camera-sensitivity") !== "1.7" ||
      !await verifyAutoBackgroundOrbit(cubeCanvas) ||
      await page.locator("#viewer-host").getAttribute("data-mouse-orbit-sensitivity") !== "1.70") {
    throw new Error("Camera sensitivity slider did not update live mouse orbit: " +
      JSON.stringify(await page.locator("#viewer-host").evaluate((host) => ({
        sensitivity: host.dataset.cameraSensitivity,
        activeSensitivity: host.dataset.mouseOrbitSensitivity,
      }))));
  }
  await page.locator("#camera-sensitivity").evaluate((slider) => {
    slider.value = "1";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
  });
  if (!await verifyCustomTouchPinch(cubeCanvas)) {
    throw new Error("Custom Three.js canvas pinch did not zoom/orbit cleanly without committing a puzzle turn: " +
      JSON.stringify(await page.locator("#viewer-host").evaluate((host) => ({
        startDistance: host.dataset.touchCameraStartDistance,
        distance: host.dataset.touchCameraDistance,
        pinchUpdates: host.dataset.touchPinchMoves,
        inertiaFrames: host.dataset.mouseOrbitInertiaFrames,
        touchGesture: host.dataset.touchGesture,
        history: document.querySelector("#history-count")?.textContent,
      }))));
  }
  await page.locator("#reset-view").click();
  await page.locator("#reset-btn").click();
  console.log("Camera sensitivity, custom-canvas pinch zoom and touch-to-orbit tests passed.");

  // Mirror Cube keeps its variable physical layer widths but uses a near-full sticker inset.
  await page.locator('[data-puzzle="mirror"]').click();
  await page.waitForFunction(() => document.querySelector("#viewer-host")?.dataset.rendererReady === "true" &&
    document.querySelector("#viewer-host")?.dataset.engineVariant === "mirror");
  const mirrorFit = await page.locator("#viewer-host").evaluate((host) => ({
    inset: Number(host.dataset.mirrorStickerInset),
    widths: (host.dataset.mirrorLayerWidths || "").split(",").map(Number),
    centres: (host.dataset.mirrorLayerCentres || "").split(",").map(Number),
  }));
  if (mirrorFit.inset !== 0.94 || mirrorFit.widths.join(",") !== "0.68,1.22,0.68" ||
      mirrorFit.centres.join(",") !== "-0.97,0,0.97") {
    throw new Error("Mirror Cube piece dimensions or sticker coverage are incorrect: " + JSON.stringify(mirrorFit));
  }
  const mirrorDrag = await attemptMouseLayerTurn();
  if (!mirrorDrag || !mirrorDrag.move || Math.abs(mirrorDrag.previewAngle) < 0.1 ||
      mirrorDrag.historyBeforeRelease !== mirrorDrag.historyBefore) {
    throw new Error("Mirror Cube must preview the picked metallic layer before release: " + JSON.stringify(mirrorDrag));
  }
  await page.locator("#solve-btn").click();
  await page.waitForTimeout(250);
  if (!(await page.locator("#move-log").textContent()).includes("Inverse:")) {
    throw new Error("Mirror Cube drag-generated move could not be reversed.");
  }
  await page.locator("#reset-btn").click();
  const reverseMirror = await (async () => {
    const canvas = page.locator('#viewer-host canvas[data-engine="three.js"]').first();
    const bounds = await canvas.boundingBox();
    const x = bounds.x + bounds.width * mirrorDrag.fx;
    const y = bounds.y + bounds.height * mirrorDrag.fy;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 20, y, { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(240);
    return page.locator("#viewer-host").getAttribute("data-mouse-last-generated-move");
  })();
  if (reverseMirror !== invertMoveToken(mirrorDrag.move)) {
    throw new Error("Mirror Cube opposite drag did not produce the inverse move: " +
      JSON.stringify({ forward: mirrorDrag.move, reverse: reverseMirror }));
  }
  await page.locator("#solve-btn").click();
  await page.waitForTimeout(240);
  await page.locator("#reset-btn").click();
  console.log("Mirror Cube dimension, sticker coverage and mouse-turn tests passed:", JSON.stringify(mirrorFit));

  await page.locator("#wide-face").selectOption("R");
  await page.locator("#wide-width").selectOption("2");
  await page.locator('[data-layer-action="wide"][data-turn="cw"]').click();
  await page.waitForFunction(
    () => (document.querySelector("#move-log")?.textContent || "").includes("2Rw"),
    null,
    { timeout: 5_000 },
  );
  const wideTurn = await page.locator("#move-log").textContent();
  if (!wideTurn?.includes("2Rw")) throw new Error("The 3×3 wide-turn selector did not enter 2Rw into move history.");
  const standardDrag = await attemptMouseLayerTurn();
  if (!standardDrag || !standardDrag.move || Math.abs(standardDrag.previewAngle) < 0.1 ||
      standardDrag.historyBeforeRelease !== standardDrag.historyBefore) {
    throw new Error("Mouse drag on a 3×3 sticker must preview a layer turn before release: " + JSON.stringify(standardDrag) + " / " + JSON.stringify(await page.evaluate(() => {
      const canvas = document.querySelector('#viewer-host canvas[data-engine="three.js"]');
      const rect = canvas?.getBoundingClientRect();
      const x = rect ? rect.left + rect.width * 0.5 : 0;
      const y = rect ? rect.top + rect.height * 0.5 : 0;
      const underMouse = document.elementFromPoint(x, y);
      return {
        host: { ...document.querySelector("#viewer-host").dataset },
        pointerEvents: window.__cubeversePointerDebug?.slice(-8) || [],
        canvasRect: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null,
        underMouse: underMouse ? { tag: underMouse.tagName, id: underMouse.id, className: typeof underMouse.className === "string" ? underMouse.className : "", engine: underMouse.dataset?.engine, pointerEvents: getComputedStyle(underMouse).pointerEvents } : null,
      };
    })));
  }
  await page.locator("#reset-btn").click();
  if (!await verifyAutoBackgroundOrbit(page.locator('#viewer-host canvas[data-engine="three.js"]').first())) {
    throw new Error("3×3 empty-stage drag should orbit automatically without changing puzzle history.");
  }
  console.log("Mouse sticker-drag and automatic background-orbit tests passed.");

  // A quarter turn followed by its inverse must restore the same rendered cubie geometry.
  await page.locator("#reset-btn").click();
  await page.waitForFunction(() => document.querySelector("#history-count")?.textContent === "0");
  const captureCubeSamples = () => page.evaluate(() => {
    const canvas = document.querySelector('#viewer-host canvas[data-engine="three.js"]');
    const gl = canvas?.getContext("webgl2") || canvas?.getContext("webgl");
    if (!gl) throw new Error("Could not read the NxN renderer frame for the turn round-trip check.");
    const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const samples = [];
    for (let index = 0; index < pixels.length; index += 96) {
      samples.push(pixels[index], pixels[index + 1], pixels[index + 2]);
    }
    return samples;
  });
  await page.locator("#reset-view").click(); // Stop any residual orbit inertia before comparing identical frames.
  await page.waitForFunction(() =>
    document.querySelector("#viewer-host")?.dataset.rendererMotion === "idle"
  );
  await page.evaluate(() => new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  )); // Read the frame after the camera reset has actually been rendered.
  const solvedCubeSamples = await captureCubeSamples();
  await page.locator('#move-grid [data-move="R"]').click();
  await page.locator('#move-grid [data-move="R' + String.fromCharCode(39) + '"]').click();
  await page.waitForFunction(() =>
    document.querySelector("#history-count")?.textContent === "2" &&
    document.querySelector("#viewer-host")?.dataset.rendererMotion === "busy"
  );
  await page.waitForFunction(() =>
    document.querySelector("#viewer-host")?.dataset.rendererMotion === "idle" &&
    document.querySelector("#viewer-host")?.dataset.rendererQueuedTurns === "0",
    null,
    { timeout: 5_000 },
  );
  await page.evaluate(() => new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  )); // Compare only after both queued animations have reached their canonical states.
  const restoredCubeSamples = await captureCubeSamples();
  const roundTripDifference = solvedCubeSamples.length === restoredCubeSamples.length
    ? solvedCubeSamples.reduce((sum, value, index) => sum + Math.abs(value - restoredCubeSamples[index]), 0) /
      solvedCubeSamples.length
    : Infinity;
  if (roundTripDifference > 0.75) {
    throw new Error("R followed by R' did not restore the rendered 3×3 geometry: mean sampled pixel difference " +
      roundTripDifference.toFixed(3));
  }
  await page.locator("#reset-btn").click();
  console.log("3×3 turn/inverse visual round-trip passed:", roundTripDifference.toFixed(3));

  await page.locator('[data-puzzle="20x"]').click();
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
    mouseTurnMode: document.querySelector("#viewer-host")?.dataset.mouseTurnMode,
  }));
  if (largeCube.size !== "20" || largeCube.cubies !== "8000" ||
      largeCube.stickers !== "2400" || largeCube.canvas !== "20x20x20") {
    throw new Error("20×20 engine failed initialisation: " + JSON.stringify(largeCube));
  }
  console.log("20×20 cube test passed:", JSON.stringify(largeCube));
  if (largeCube.mouseTurnMode !== "face-drag") throw new Error("20×20 cube does not expose face-drag turning.");
  const innerDepthOptions = await page.locator("#inner-depth option").count();
  if (innerDepthOptions !== 18) throw new Error("20×20 should offer all 18 inner slice depths, got " + innerDepthOptions);
  await page.locator("#inner-depth").selectOption("10");
  await page.locator("#inner-face").selectOption("R");
  await page.locator("[data-layer-action='inner'][data-turn='cw']").click();
  await page.waitForFunction(() => (document.querySelector("#move-log")?.textContent || "").includes("10R"));
  await page.locator("#wide-width").selectOption("10");
  await page.locator("#wide-face").selectOption("U");
  await page.locator("[data-layer-action='wide'][data-turn='ccw']").click();
  await page.waitForFunction(() => (document.querySelector("#move-log")?.textContent || "").includes("10Uw'"));
  console.log("20×20 arbitrary-depth inner and wide-slice controls passed.");

  // Verify that the actual studio button uses the size-aware practice generator.
  await page.locator("#scramble-btn").click();
  await page.waitForFunction(
    () => document.querySelector("#history-count")?.textContent === "100" &&
      document.querySelector("#toast")?.textContent?.includes("Local move scramble generated"),
    null,
    { timeout: 10_000 },
  );
  const highOrderScramble = await page.evaluate(async () => {
    const { parseCubeMove } = await import("./cube-notation.js");
    const size = 20;
    const tokens = (document.querySelector("#scramble-text")?.textContent || "").trim().split(/\s+/).filter(Boolean);
    const moves = tokens.map((token) => parseCubeMove(token, size));
    return {
      count: tokens.length,
      allValid: moves.length === tokens.length && moves.every((move) =>
        move.layers.length > 0 && move.layers.length <= size),
      axes: moves.map((move) => move.axis),
      hasInner: tokens.some((token) => /^\d+[URFDLB](?:2|')?$/.test(token)),
      hasWide: tokens.some((token) => /w/.test(token)),
    };
  });
  if (highOrderScramble.count !== 100 || !highOrderScramble.allValid ||
      highOrderScramble.axes.some((axis, index) => index > 0 && axis === highOrderScramble.axes[index - 1])) {
    throw new Error("20×20 practice scramble failed its end-to-end legality/length checks: " + JSON.stringify(highOrderScramble));
  }

  // Cuboid practice scrambles must obey the current aspect ratio's legal turns.
  await page.locator('[data-puzzle="cuboid223"]').click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.rendererReady === "true" &&
      document.querySelector("#viewer-host")?.dataset.engineVariant === "cuboid",
    null,
    { timeout: 30_000 },
  );
  await page.locator("#scramble-btn").click();
  await page.waitForFunction(
    () => document.querySelector("#history-count")?.textContent === "42" &&
      document.querySelector("#toast")?.textContent?.includes("Legal cuboid practice scramble generated"),
    null,
    { timeout: 10_000 },
  );
  const cuboidScramble = await page.evaluate(async () => {
    const { parseCuboidMove } = await import("./cube-notation.js");
    const dimensions = [2, 2, 3];
    const tokens = (document.querySelector("#scramble-text")?.textContent || "").trim().split(/\s+/).filter(Boolean);
    const moves = tokens.map((token) => parseCuboidMove(token, dimensions));
    return { count: tokens.length, axes: moves.map((move) => move.axis), allLegal: moves.length === tokens.length };
  });
  if (cuboidScramble.count !== 42 || !cuboidScramble.allLegal ||
      cuboidScramble.axes.some((axis, index) => index > 0 && axis === cuboidScramble.axes[index - 1])) {
    throw new Error("2×2×3 cuboid practice scramble emitted an illegal sequence: " + JSON.stringify(cuboidScramble));
  }
  console.log("High-order cube and cuboid scramble UI tests passed:", JSON.stringify({
    highOrder: highOrderScramble,
    cuboid: cuboidScramble,
  }));

  // Every supported NxN size must initialise and produce its expected geometry.
  for (let size = 2; size <= 19; size += 1) {
    const model = await waitForLocalRenderer(size + "x");
    const expectedPieces = size ** 3;
    const expectedStickers = 6 * size ** 2;
    if (model.rendererOutputKind !== "webgl-frame" ||
        model.puzzle !== size + "x" + size + "x" + size ||
        model.cubies !== expectedPieces ||
        model.stickers !== expectedStickers ||
        model.ariaBusy !== "false" ||
        model.width < 200 || model.height < 200) {
      throw new Error(size + "×" + size + " failed its full catalogue load check: " + JSON.stringify(model));
    }
  }
  console.log("NxN size sweep passed for 2×2 through 20×20 (including the dedicated 20×20 control test).");

  // Mirror Cube is an interactive metallic 3×3 shape mod.
  await page.locator('[data-puzzle="mirror"]').click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.engineVariant === "mirror" &&
      document.querySelector("#viewer-host")?.dataset.rendererReady === "true",
    null,
    { timeout: 30_000 },
  );
  const mirrorGeometry = await page.evaluate(() => {
    const host = document.querySelector("#viewer-host");
    const widths = (host.dataset.mirrorLayerWidths || "").split(",").map(Number);
    const centres = (host.dataset.mirrorLayerCentres || "").split(",").map(Number);
    return {
      widths, centres,
      gaps: widths.slice(0, -1).map((width, index) =>
        centres[index + 1] - centres[index] - (width + widths[index + 1]) / 2
      ),
    };
  });
  if (mirrorGeometry.widths.join(",") !== "0.68,1.22,0.68" ||
      mirrorGeometry.gaps.some((gap) => gap < 0 || gap > 0.05)) {
    throw new Error("Mirror Cube physical piece widths should meet with narrow, consistent seams: " + JSON.stringify(mirrorGeometry));
  }
  await page.locator('[data-move="R"]').click();
  await page.waitForTimeout(220);
  if (!(await page.locator("#move-log").textContent()).includes("R")) {
    throw new Error("Mirror Cube outer turn did not update move history.");
  }
  console.log("Mirror Cube interactive model test passed.");

  // Rectangular models must build with the right geometry and only expose legal turns.
  const cuboidCases = [
    { id: "cuboid223", dimensions: "2x2x3", cubies: 12, stickers: 32, quarter: "F", forbidden: "R" },
    { id: "cuboid323", dimensions: "3x2x3", cubies: 18, stickers: 42, quarter: "U", forbidden: "R" },
    { id: "cuboid334", dimensions: "3x3x4", cubies: 36, stickers: 66, quarter: "F", forbidden: "R" },
  ];
  for (const expected of cuboidCases) {
    const cuboid = await waitForLocalRenderer(expected.id);
    if (cuboid.dimensions !== expected.dimensions ||
        cuboid.cubies !== expected.cubies ||
        cuboid.stickers !== expected.stickers ||
        cuboid.width < 200 || cuboid.height < 200) {
      throw new Error("Cuboid geometry is incorrect: " + JSON.stringify({ expected, cuboid }));
    }
    if (!(await page.locator('[data-move="' + expected.quarter + '"]').count())) {
      throw new Error("Expected legal quarter-turn button is missing for " + expected.id);
    }
    if (await page.locator('[data-move="' + expected.forbidden + '"]').count()) {
      throw new Error("An illegal cuboid quarter turn was exposed for " + expected.id);
    }
    await page.locator('[data-move="' + expected.forbidden + '2"]').click();
    await page.waitForTimeout(220);
    if (!(await page.locator("#move-log").textContent()).includes(expected.forbidden + "2")) {
      throw new Error("Cuboid half-turn did not update move history for " + expected.id);
    }
    console.log("Cuboid model and legal-turn test passed:", JSON.stringify(cuboid));
  }

  // Axis and Windmill use actual clipped convex pieces and a tracked turning frame.
  for (const id of ["axis", "windmill", "fisher"]) {
    const model = await waitForShapeMod(id);
    if (model.rendererOutputKind !== "webgl-frame" || model.mouseTurnMode !== "face-drag" || model.pickableStickers < 1 || model.pieceCount < 24 || model.pieceCount > 27 ||
        Math.abs(model.volume - 27) > 1e-5 || model.stickerInset !== 0.9 ||
        Object.values(model.surfacePatchCounts).length !== 6 || Object.values(model.surfacePatchCounts).some((count) => count < 2) ||
        model.geometry !== "convex-cut-partition" ||
        model.width < 200 || model.height < 200 ||
        !model.status?.includes("SHAPE-MOD ENGINE READY")) {
      throw new Error("Shape-mod geometry did not initialise correctly: " + JSON.stringify(model));
    }
    for (const move of ["R", "U", "F", "M"]) {
      if (!await page.locator('[data-move="' + move + '"]').count()) {
        throw new Error("Shape-mod notation control is missing: " + id + " / " + move);
      }
    }
    await page.locator('[data-move="R"]').click();
    await page.waitForTimeout(210);
    await page.locator('[data-move="U"]').click();
    await page.waitForTimeout(210);
    await page.locator("#solve-btn").click();
    await page.waitForTimeout(300);
    const log = await page.locator("#move-log").textContent();
    if (!log?.includes("R U") || !log?.includes("U'") || !log?.includes("R'")) {
      throw new Error("Shape-mod tracked turns could not be reversed: " + id + " / " + log);
    }
    await page.locator("#reset-btn").click();
    await page.waitForTimeout(80);
    if (id === "axis") {
      await page.locator("#scramble-btn").click();
      await page.waitForFunction(
        () => !document.querySelector("#scramble-btn")?.textContent?.includes("Generating") &&
          Number(document.querySelector("#history-count")?.textContent || 0) > 0,
        null,
        { timeout: 30_000 },
      );
      await page.locator("#solve-btn").click();
      await page.waitForTimeout(250);
      if (!(await page.locator("#move-log").textContent()).includes("Inverse:")) {
        throw new Error("Axis Cube scramble could not be reversed.");
      }
      await page.locator("#reset-btn").click();
    }
    const shapeDrag = await attemptMouseLayerTurn();
    if (!shapeDrag || shapeDrag.axis !== shapeDrag.moveAxis || Number(shapeDrag.alignment) < 0.2) {
      throw new Error(id + " sticker drag did not follow the best-aligned mechanism layer: " + JSON.stringify(shapeDrag));
    }
    await page.locator("#solve-btn").click();
    await page.waitForTimeout(250);
    if (!(await page.locator("#move-log").textContent()).includes("Inverse:")) {
      throw new Error(id + " mouse turn could not be reversed.");
    }
    await page.locator("#reset-btn").click();
    console.log("Shape-mod geometry, move-engine and mouse-turn test passed:", JSON.stringify(model));
  }

  // Ghost Cube is an experimental offset-layer engine with an alignment gate.
  const ghost = await waitForGhostRenderer();
  const ghostDrag = await attemptGhostLayerDrag();
  if (!ghostDrag || !ghostDrag.picked ||
      !["U45", "E30", "D90"].includes(ghostDrag.move.replace(/'/g, "")) ||
      Number.isNaN(ghostDrag.layer) ||
      (ghostDrag.layer === 2 && !ghostDrag.move.startsWith("U45")) ||
      (ghostDrag.layer === 1 && !ghostDrag.move.startsWith("E30")) ||
      (ghostDrag.layer === 0 && !ghostDrag.move.startsWith("D90")) ||
      ghostDrag.previewProgress < 0.2 || ghostDrag.previewMove !== ghostDrag.move ||
      ghostDrag.historyBeforeRelease !== 0 || Math.abs(ghostDrag.previewAngle) < 0.05) {
    throw new Error("Ghost Cube drag must follow the picked offset layer and its rotational tangent: " + JSON.stringify(ghostDrag));
  }
  await page.locator("#reset-btn").click();
  if (ghost.mouseTurnMode !== "face-drag" || ghost.pieceCount !== 27 || Math.abs(ghost.volume - 27) > 1e-5 ||
      ghost.geometry !== "offset-layer-convex-clipping" || ghost.aligned ||
      ghost.offsets !== "U:45,E:30,D:90" || ghost.width < 200 || ghost.height < 200 ||
      !ghost.status?.includes("EXPERIMENTAL GHOST ENGINE")) {
    throw new Error("Ghost Cube offset geometry did not initialise: " + JSON.stringify(ghost));
  }
  if (await page.locator('[data-move="R"]').count()) {
    throw new Error("Ghost Cube exposed a vertical side turn before its layers were aligned.");
  }
  for (const [move, expectedOffsets] of [
    ["U45'", "U:0,E:30,D:90"],
    ["E30'", "U:0,E:0,D:90"],
    ["D90'", "U:0,E:0,D:0"],
  ]) {
    await page.locator("[data-move=\"" + move + "\"]").click();
    await page.waitForFunction(
      (expected) => document.querySelector("#viewer-host")?.dataset.ghostOffsets === expected,
      expectedOffsets,
      { timeout: 5_000 },
    );
  }
  if (await page.locator("#viewer-host").getAttribute("data-ghost-aligned") !== "true" ||
      !(await page.locator('[data-move="R"]').count())) {
    throw new Error("Ghost Cube did not unlock vertical turns after U/E/D alignment.");
  }
  await page.locator('[data-move="R"]').click();
  await page.waitForTimeout(230);
  await page.locator("#solve-btn").click();
  await page.waitForFunction(
    () => document.querySelector("#move-log")?.textContent?.includes("Inverse:"),
    null,
    { timeout: 5_000 },
  );
  if (await page.locator("#viewer-host").getAttribute("data-ghost-aligned") !== "false" ||
      !(await page.locator("#move-log").textContent()).includes("D90")) {
    throw new Error("Ghost Cube custom-angle inverse sequence did not restore the offset start state.");
  }

  await page.locator("#reset-btn").click();
  await page.locator("#scramble-btn").click();
  await page.waitForFunction(
    () => !document.querySelector("#scramble-btn")?.textContent?.includes("Generating") &&
      Number(document.querySelector("#history-count")?.textContent || 0) === 24,
    null,
    { timeout: 30_000 },
  );
  await page.locator("#solve-btn").click();
  await page.waitForFunction(
    () => document.querySelector("#move-log")?.textContent?.includes("Inverse:"),
    null,
    { timeout: 10_000 },
  );
  await page.locator("#reset-btn").click();
  if (await page.locator("#viewer-host").getAttribute("data-ghost-offsets") !== "U:45,E:30,D:90") {
    throw new Error("Ghost Cube reset did not restore its initial offset state.");
  }
  await page.locator("#alg-input").fill("U45' E30' D90' R");
  await page.locator("#apply-alg").click();
  await page.waitForFunction(
    () => document.querySelector("#history-count")?.textContent === "4",
    null,
    { timeout: 5_000 },
  );
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.ghostAligned === "true",
    null,
    { timeout: 8_000 },
  );
  await page.waitForTimeout(850);
  await page.locator("#solve-btn").click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.ghostOffsets === "U:45,E:30,D:90",
    null,
    { timeout: 8_000 },
  );
  await page.locator("#reset-btn").click();
  console.log("Ghost Cube live drag preview, queued offset validation, alignment gate, scramble and inverse-solve tests passed:", JSON.stringify({ ghost, ghostDrag }));

    // Square-1: sixteen sector pieces, legal 30-degree turns and a gated slash.
  const square1 = await waitForSquare1Renderer();
  if (square1.pieceCount !== 16 || square1.geometry !== "30-degree-sector-prisms" ||
      !(square1.stickerInset > 0.9 && square1.stickerInset < 1) ||
      !square1.slashLegal || !square1.cubeShape || square1.equator !== "square" ||
      square1.topPieces !== 8 || square1.bottomPieces !== 8 ||
      square1.width < 200 || square1.height < 200 ||
      !square1.status?.includes("SQUARE-1 ENGINE READY")) {
    throw new Error("Square-1 renderer did not initialise in solved shape: " + JSON.stringify(square1));
  }
  for (const move of ["(1,0)", "(0,-1)", "/"]) {
    if (!await page.locator('[data-move="' + move + '"]').count()) {
      throw new Error("Square-1 move control missing: " + move);
    }
  }
  await page.locator('[data-move="(1,0)"]').click();
  await page.waitForFunction(
    () => document.querySelector("#move-log")?.textContent?.includes("(1,0)"),
    null,
    { timeout: 5_000 },
  );
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.square1SlashLegal === "true",
    null,
    { timeout: 5_000 },
  );
  await page.locator('[data-move="/"]').click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.square1Equator === "flipped",
    null,
    { timeout: 5_000 },
  );
  if (await page.locator("#viewer-host").getAttribute("data-square1-cube-shape") !== "false") {
    throw new Error("Square-1 slash did not change the equator/shape state.");
  }
  await page.locator("#solve-btn").click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.square1CubeShape === "true" &&
      document.querySelector("#viewer-host")?.dataset.square1Equator === "square",
    null,
    { timeout: 5_000 },
  );
  await page.locator("#reset-btn").click();

  const square1Drag = await attemptSquare1LayerDrag();
  if (!square1Drag || !square1Drag.picked || !["top", "bottom"].includes(square1Drag.layer) ||
      !/^\(([-+]?\d+),0\)$|^\(0,([-+]?\d+)\)$/.test(square1Drag.move) ||
      square1Drag.previewProgress < 0.2 || square1Drag.previewMove !== square1Drag.move) {
    throw new Error("Square-1 sticker drag must rotate the picked top or bottom wedge layer: " + JSON.stringify(square1Drag));
  }
  if (square1Drag.layer === "top" && !/^\((-?[1-6]),0\)$/.test(square1Drag.move)) {
    throw new Error("Square-1 top wedge did not generate a top-layer rotation: " + JSON.stringify(square1Drag));
  }
  if (square1Drag.layer === "bottom" && !/^\(0,(-?[1-6])\)$/.test(square1Drag.move)) {
    throw new Error("Square-1 bottom wedge did not generate a bottom-layer rotation: " + JSON.stringify(square1Drag));
  }
  await page.locator("#solve-btn").click();
  await page.waitForFunction(() => document.querySelector("#viewer-host")?.dataset.square1CubeShape === "true" &&
    document.querySelector("#viewer-host")?.dataset.square1Equator === "square", null, { timeout: 5_000 });
  await page.locator("#reset-btn").click();
  if (!await verifyOrbitMode(page.locator('#viewer-host canvas[data-engine="three.js-square1"]').first())) {
    throw new Error("Square-1 Orbit mode did not rotate its camera.");
  }
  const square1SlashDrag = await attemptSquare1SlashDrag();
  if (!square1SlashDrag || !square1SlashDrag.picked ||
      square1SlashDrag.kind !== "equator" || square1SlashDrag.move !== "/" ||
      square1SlashDrag.previewProgress < 0.2 || square1SlashDrag.previewMove !== "/") {
    throw new Error("Square-1 vertical equator drag did not generate the legal slash operation: " + JSON.stringify(square1SlashDrag));
  }
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.square1Equator === "flipped",
    null,
    { timeout: 5_000 },
  );
  await page.locator("#solve-btn").click();
  await page.waitForFunction(() => document.querySelector("#viewer-host")?.dataset.square1Equator === "square", null, { timeout: 5_000 });
  await page.locator("#reset-btn").click();
  console.log("Square-1 wedge turns, drag-to-slash, inverse and orbit mode tests passed:", JSON.stringify({ square1Drag, square1SlashDrag }));

  await page.locator("#scramble-btn").click();
  await page.waitForFunction(
    () => !document.querySelector("#scramble-btn")?.textContent?.includes("Generating") &&
      Number(document.querySelector("#history-count")?.textContent || 0) === 36,
    null,
    { timeout: 30_000 },
  );
  await page.locator("#solve-btn").click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.square1CubeShape === "true" &&
      document.querySelector("#viewer-host")?.dataset.square1Equator === "square",
    null,
    { timeout: 10_000 },
  );
  await page.locator("#reset-btn").click();
  if (await page.locator("#viewer-host").getAttribute("data-square1-slash-legal") !== "true") {
    throw new Error("Square-1 reset failed to restore the solved slash alignment.");
  }
  console.log("Square-1 16-piece renderer, layer turn, slash, scramble and inverse-solve tests passed:", JSON.stringify(square1));

  // Supported cubing.js models must produce a real 3D canvas before the app marks them ready.
  const cubingModels = [
    ["pyraminx", "3D"], ["megaminx", "3D"], ["skewb", "3D"],
    ["fto", "3D"], ["kilominx", "3D"], ["gigaminx", "3D"],
  ];
  const unsupportedModels = [];
  for (const [id, expectedVisualization] of cubingModels) {
    await page.locator('[data-puzzle="' + id + '"]').click();
    await page.waitForFunction(
      () => document.querySelector("#viewer-host")?.dataset.rendererReady === "true" ||
        document.querySelector("#engine-tag")?.textContent?.includes("VIEWER UNAVAILABLE"),
      null,
      { timeout: 35_000 },
    );

    const readiness = await page.evaluate(() => ({
      ready: document.querySelector("#viewer-host")?.dataset.rendererReady === "true",
      status: document.querySelector("#engine-tag")?.textContent ?? null,
      error: document.querySelector(".viewer-error-detail")?.textContent ?? null,
    }));
    if (!readiness.ready) {
      unsupportedModels.push({ id, reason: readiness.error || readiness.status });
      console.log("cubing.js model unavailable in this build:", JSON.stringify({ id, ...readiness }));
      continue;
    }

    const model = await page.evaluate(async () => {
      const host = document.querySelector("#viewer-host");
      const player = host.querySelector("twisty-player");
      const canvases = typeof player?.experimentalCurrentCanvases === "function"
        ? await player.experimentalCurrentCanvases().catch(() => [])
        : [];
      const valid = canvases.filter((canvas) => canvas.width > 100 && canvas.height > 100);
      let screenshotLength = 0;
      try {
        if (typeof player.experimentalScreenshot === "function") {
          const screenshot = await player.experimentalScreenshot({ width: 480, height: 320 });
          screenshotLength = typeof screenshot === "string" ? screenshot.length : 0;
        }
      } catch {
        screenshotLength = 0;
      }
      if (screenshotLength < 1000 && valid[0]) {
        try {
          screenshotLength = valid[0].toDataURL("image/png").length;
        } catch {
          screenshotLength = 0;
        }
      }
      return {
        puzzle: host.dataset.puzzleId,
        rendererOutputKind: host.dataset.rendererOutputKind,
        viewerControlPanel: host.dataset.viewerControlPanel,
        mouseTurnMode: host.dataset.mouseTurnMode,
        nativeInput: {
          dragInput: await player.experimentalModel.twistySceneModel.dragInput.get(),
          movePressInput: await player.experimentalModel.twistySceneModel.movePressInput.get(),
        },
        movePadButtons: document.querySelectorAll("#move-grid [data-move]").length,
        backView: await player.experimentalModel.backView.get(),
        controlPanel: await player.experimentalModel.controlPanel.get(),
        viewerLink: await player.experimentalModel.viewerLink.get(),
        playerViewport: [
          Math.round(player.getBoundingClientRect().width),
          Math.round(player.getBoundingClientRect().height),
        ],
        canvases: valid.length,
        canvasSizes: valid.map((canvas) => [canvas.width, canvas.height]),
        canvasViewports: valid.map((canvas) => {
          const rect = canvas.getBoundingClientRect();
          return [Math.round(rect.width), Math.round(rect.height)];
        }),
        screenshotLength,
        status: document.querySelector("#engine-tag")?.textContent ?? null,
      };
    });
    if (!["canvas", "screenshot"].includes(model.rendererOutputKind) ||
        model.visiblePixels < 100 || model.colourBuckets < 5 ||
        model.viewerControlPanel !== "none" || model.mouseTurnMode !== "cubing.js-press-bridge" ||
        model.nativeInput.dragInput !== "none" || model.nativeInput.movePressInput !== "none" ||
        model.backView !== "none" || model.controlPanel !== "none" ||
        model.viewerLink !== "none" || model.canvases !== 1 ||
        model.canvasViewports[0]?.[0] < model.playerViewport[0] * 0.9 ||
        model.canvasViewports[0]?.[1] < model.playerViewport[1] * 0.9 ||
        model.movePadButtons < 2) {
      throw new Error("Polyhedral model must use Cubeverse move pads and hide the native viewer toolbar: " + JSON.stringify(model));
    }
    if (model.screenshotLength < 2_000 ||
        !model.status?.includes(expectedVisualization + " MODEL READY")) {
      throw new Error("Puzzle was marked ready without a usable rendered model: " + JSON.stringify(model));
    }
    if (!await verifyAutoBackgroundOrbit(page.locator("#viewer-host twisty-player"))) {
      throw new Error(id + " transparent-stage drag did not orbit in default Turn mode.");
    }
    if (!await verifyWheelZoom(page.locator("#viewer-host twisty-player"))) {
      throw new Error(id + " wheel input did not zoom the polyhedral camera.");
    }
    const nativeDrag = await attemptPolyhedralStickerDrag();
    if (!nativeDrag || !nativeDrag.changed || nativeDrag.gesture !== "drag" ||
        nativeDrag.preview?.mode !== "live-cubing-pg3d" ||
        nativeDrag.preview.progress < 0.08 ||
        nativeDrag.preview.historyBeforeRelease !== nativeDrag.preview.historyCountBefore ||
        !nativeDrag.preview.move ||
        Math.abs(nativeDrag.preview.angle) < 0.02) {
      throw new Error(id + " native Turn mode did not preview and commit a live legal layer drag: " + JSON.stringify(nativeDrag));
    }
    if (!await verifyOrbitMode(page.locator("#viewer-host twisty-player"))) {
      throw new Error(id + " did not enter explicit Orbit mode or update the cubing.js camera.");
    }
    if (id === "pyraminx" && !await verifyTouchPinchAndInertia(page.locator("#viewer-host twisty-player"))) {
      throw new Error("Touch pinch did not zoom, release did not start camera inertia, or history changed.");
    }
    const restoredNativeDrag = await attemptPolyhedralStickerDrag();
    if (!restoredNativeDrag || !restoredNativeDrag.changed || restoredNativeDrag.gesture !== "drag") {
      throw new Error(id + " did not restore native sticker turning after Orbit mode was exited.");
    }
    console.log("cubing.js " + expectedVisualization + " Turn/Orbit input test passed:", JSON.stringify(model));
  }
  if (unsupportedModels.length) {
    throw new Error("Supported polyhedral models failed to render: " + JSON.stringify(unsupportedModels));
  }
  console.log("All supported cubing.js polyhedral models rendered successfully.");

  // Clock has 18 displayed dials, 14 independent positions and four linked pins.
  const clock = await waitForClockRenderer();
  if (clock.dialCount !== 18 || clock.independentDials !== 14 ||
      clock.side !== "front" || !clock.solved || clock.pins !== "0000" ||
      clock.dials !== "0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0" ||
      clock.width < 200 || clock.height < 200 ||
      !clock.status?.includes("CLOCK ENGINE READY")) {
    throw new Error("Clock renderer did not initialise in its solved state: " + JSON.stringify(clock));
  }
  for (const preset of ["UR", "DR", "DL", "UL", "U", "R", "D", "L", "ALL"]) {
    if (!await page.locator('[data-clock-preset="' + preset + '"]').count()) {
      throw new Error("Clock WCA pin preset is missing: " + preset);
    }
  }
  for (const amount of ["-6", "-1", "1", "6"]) {
    if (!await page.locator('[data-clock-turn="' + amount + '"]').count()) {
      throw new Error("Clock hour-turn control is missing: " + amount);
    }
  }
  await page.locator('[data-clock-preset="UL"]').click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.clockPins === "1000",
    null,
    { timeout: 5_000 },
  );
  await page.locator('[data-clock-turn="2"]').click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.clockDials ===
      "2,2,0,2,2,0,0,0,0,0,0,10,0,0,0,0,0,0",
    null,
    { timeout: 5_000 },
  );
  if (await page.locator("#viewer-host").getAttribute("data-clock-solved") !== "false" ||
      await page.locator("#viewer-host").getAttribute("data-clock-pins") !== "0000" ||
      !(await page.locator("#move-log").textContent()).includes("UL2+")) {
    throw new Error("Clock corner-wheel turn did not update the coupled front/back dials.");
  }

  const beforeFlip = await page.locator("#viewer-host").getAttribute("data-clock-dials");
  await page.locator('[data-move="y2"]').click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.clockSide === "back",
    null,
    { timeout: 5_000 },
  );
  if (await page.locator("#viewer-host").getAttribute("data-clock-dials") !== beforeFlip) {
    throw new Error("Clock y2 changed dial positions instead of only flipping the viewed side.");
  }
  await page.locator("#solve-btn").click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.clockSolved === "true" &&
      document.querySelector("#viewer-host")?.dataset.clockSide === "front",
    null,
    { timeout: 5_000 },
  );
  await page.locator("#reset-btn").click();

  await page.locator("#scramble-btn").click();
  await page.waitForFunction(
    () => !document.querySelector("#scramble-btn")?.textContent?.includes("Generating") &&
      Number(document.querySelector("#history-count")?.textContent || 0) > 0 &&
      document.querySelector("#viewer-host")?.dataset.clockSolved === "false",
    null,
    { timeout: 30_000 },
  );
  await page.locator("#solve-btn").click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.clockSolved === "true" &&
      document.querySelector("#viewer-host")?.dataset.clockSide === "front",
    null,
    { timeout: 10_000 },
  );
  await page.locator("#reset-btn").click();
  if (await page.locator("#viewer-host").getAttribute("data-clock-dials") !==
      "0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0") {
    throw new Error("Clock reset did not restore all eighteen dial positions.");
  }
  if (!await verifyAutoBackgroundOrbit(page.locator('#viewer-host canvas[data-engine="three.js-clock"]').first())) {
    throw new Error("Clock should orbit on a normal canvas drag while Turn mode is active.");
  }
  const clockOrbit = await verifyOrbitMode(page.locator('#viewer-host canvas[data-engine="three.js-clock"]').first());
  if (!clockOrbit) throw new Error("Clock Orbit mode did not rotate the model.");
  console.log("Clock two-sided 18-dial engine, WCA pin/wheel controls, explicit Orbit mode, scramble and inverse-solve tests passed:", JSON.stringify(clock));

    // Redi Cube has eight fixed corner pieces and twelve movable edge pieces.
  const redi = await waitForRediRenderer();
  if (redi.corners !== 8 || redi.edges !== 12 || redi.centres !== 0 ||
      !redi.solved || redi.cornerOrientations !== "0,0,0,0,0,0,0,0" ||
      redi.edgePermutation !== "0,1,2,3,4,5,6,7,8,9,10,11" ||
      redi.width < 200 || redi.height < 200 ||
      !redi.status?.includes("REDI CUBE ENGINE READY")) {
    throw new Error("Redi Cube renderer did not initialise in solved state: " + JSON.stringify(redi));
  }
  for (const corner of ["URF", "URB", "ULB", "ULF", "DRF", "DRB", "DLB", "DLF"]) {
    const inverseMove = corner + String.fromCharCode(39);
    if (!await page.locator('[data-move="' + corner + '"]').count() ||
        !await page.locator('[data-move="' + inverseMove + '"]').count()) {
      throw new Error("Redi corner or inverse control is missing: " + corner);
    }
  }

  await page.locator('[data-move="URF"]').click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.rediCorners === "1,0,0,0,0,0,0,0",
    null,
    { timeout: 5_000 },
  );
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.rediSolved === "false" &&
      document.querySelector("#viewer-host")?.dataset.rediSolvedEdges === "9",
    null,
    { timeout: 5_000 },
  );
  await page.locator('[data-move="URF' + String.fromCharCode(39) + '"]').click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.rediSolved === "true" &&
      document.querySelector("#viewer-host")?.dataset.rediCorners === "0,0,0,0,0,0,0,0",
    null,
    { timeout: 5_000 },
  );

  await page.locator("#scramble-btn").click();
  await page.waitForFunction(
    () => !document.querySelector("#scramble-btn")?.textContent?.includes("Generating") &&
      Number(document.querySelector("#history-count")?.textContent || 0) === 25 &&
      document.querySelector("#viewer-host")?.dataset.rediSolved === "false",
    null,
    { timeout: 30_000 },
  );
  await page.locator("#solve-btn").click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.rediSolved === "true" &&
      document.querySelector("#viewer-host")?.dataset.rediCorners === "0,0,0,0,0,0,0,0" &&
      document.querySelector("#viewer-host")?.dataset.rediEdges === "0,1,2,3,4,5,6,7,8,9,10,11",
    null,
    { timeout: 10_000 },
  );
  await page.locator("#reset-btn").click();
  const rediMouse = await attemptRediCornerClick();
  if (!rediMouse || !rediMouse.picked || !/^(URF|URB|ULB|ULF|DRF|DRB|DLB|DLF)$/.test(rediMouse.token)) {
    throw new Error("Redi Cube corner click did not generate a tracked 120-degree turn: " + JSON.stringify(rediMouse));
  }
  await page.locator("#solve-btn").click();
  await page.waitForFunction(() => document.querySelector("#viewer-host")?.dataset.rediSolved === "true", null, { timeout: 5_000 });
  await page.locator("#reset-btn").click();
  const rediHistoryBeforeCancel = Number(await page.locator("#history-count").textContent());
  const rediCanvas = page.locator('#viewer-host canvas[data-engine="three.js-redi"]').first();
  await page.mouse.move(rediMouse.x, rediMouse.y);
  await page.mouse.down();
  await page.evaluate(({ x, y }) => {
    const canvas = document.querySelector('#viewer-host canvas[data-engine="three.js-redi"]');
    canvas.dispatchEvent(new PointerEvent("pointercancel", {
      pointerId: 1, button: 0, bubbles: true, clientX: x, clientY: y,
    }));
  }, { x: rediMouse.x, y: rediMouse.y });
  await page.mouse.up();
  await page.waitForTimeout(180);
  if (Number(await page.locator("#history-count").textContent()) !== rediHistoryBeforeCancel) {
    throw new Error("Redi Cube pointer cancellation must not commit a corner click.");
  }
  if (!await verifyAutoBackgroundOrbit(rediCanvas)) {
    throw new Error("Redi Cube should orbit when the user drags the empty canvas in Turn mode.");
  }
  if (!await verifyOrbitMode(rediCanvas)) {
    throw new Error("Redi Cube Orbit mode did not rotate the camera.");
  }
  console.log("Redi Cube geometry, corner-click turn history/inverse and Orbit mode tests passed:", JSON.stringify({ redi, rediMouse }));

  // Baby FTO is the two-layer Skewb Diamond model, not the standard three-layer FTO.
  const babyFto = await waitForBabyFTORenderer();
  if (babyFto.puzzleId !== "baby_fto" || babyFto.pieceCount !== 14 ||
      babyFto.corners !== 6 || babyFto.faceCentres !== 8 ||
      !["canvas", "screenshot"].includes(babyFto.rendererOutputKind) ||
      babyFto.visiblePixels < 100 || babyFto.colourBuckets < 5 ||
      babyFto.viewerControlPanel !== "none" || babyFto.mouseTurnMode !== "cubing.js-press-bridge" ||
      babyFto.backView !== "none" || babyFto.controlPanel !== "none" ||
      babyFto.viewerLink !== "none" || babyFto.canvasCount !== 1 ||
      babyFto.canvasViewports[0]?.[0] < babyFto.playerViewport[0] * 0.9 ||
      babyFto.canvasViewports[0]?.[1] < babyFto.playerViewport[1] * 0.9 ||
      babyFto.moves !== 0 || babyFto.algorithm !== "" || !babyFto.player ||
      babyFto.width < 200 || babyFto.height < 200 ||
      !babyFto.status?.includes("BABY FTO ENGINE READY")) {
    throw new Error("Baby FTO dedicated model did not initialise: " + JSON.stringify(babyFto));
  }
  for (const face of ["L", "R", "D", "B"]) {
    if (!await page.locator('[data-move="' + face + '"]').count() ||
        !await page.locator('[data-move="' + face + String.fromCharCode(39) + '"]').count()) {
      throw new Error("Baby FTO face turn or inverse control is missing: " + face);
    }
  }

  if (!await verifyAutoBackgroundOrbit(page.locator("#viewer-host twisty-player"))) {
    throw new Error("Baby FTO transparent-stage drag did not orbit in Turn mode.");
  }
  if (!await verifyWheelZoom(page.locator("#viewer-host twisty-player"))) {
    throw new Error("Baby FTO wheel input did not zoom the camera.");
  }
  const babyMouse = await attemptPolyhedralStickerDrag();
  if (!babyMouse || !babyMouse.changed || babyMouse.gesture !== "drag" ||
      babyMouse.preview?.mode !== "live-cubing-pg3d" ||
      babyMouse.preview.progress < 0.08 ||
      babyMouse.preview.historyBeforeRelease !== babyMouse.preview.historyCountBefore ||
      !babyMouse.preview.move ||
      Math.abs(babyMouse.preview.angle) < 0.02) {
    throw new Error("Baby FTO native drag did not preview and commit a live legal turn: " + JSON.stringify(babyMouse));
  }
  await page.waitForFunction(() =>
    Number(document.querySelector("#viewer-host")?.dataset.babyFtoMoveCount || 0) >= 1 &&
    Number(document.querySelector("#history-count")?.textContent || 0) >= 1,
    null,
    { timeout: 5_000 },
  );
  await page.locator("#undo-btn").click();
  await page.waitForFunction(() =>
    document.querySelector("#viewer-host")?.dataset.babyFtoMoveCount === "0" &&
    document.querySelector("#history-count")?.textContent === "0",
    null,
    { timeout: 5_000 },
  );
  console.log("Baby FTO native mouse move synchronizes history and undo:", JSON.stringify(babyMouse));

  await page.locator('[data-move="L"]').click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.babyFtoAlgorithm === "L" &&
      document.querySelector("#viewer-host")?.dataset.babyFtoMoveCount === "1" &&
      document.querySelector("#history-count")?.textContent === "1",
    null,
    { timeout: 5_000 },
  );
  await page.locator('[data-move="L' + String.fromCharCode(39) + '"]').click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.babyFtoAlgorithm === "L L'" &&
      document.querySelector("#viewer-host")?.dataset.babyFtoMoveCount === "2" &&
      document.querySelector("#history-count")?.textContent === "2",
    null,
    { timeout: 5_000 },
  );
  await page.locator("#solve-btn").click();
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.babyFtoAlgorithm === "L L' L L'" &&
      document.querySelector("#viewer-host")?.dataset.babyFtoMoveCount === "4",
    null,
    { timeout: 5_000 },
  );
  await page.locator("#reset-btn").click();
  if (await page.locator("#viewer-host").getAttribute("data-baby-fto-move-count") !== "0") {
    throw new Error("Baby FTO reset did not clear the tracked algorithm.");
  }

  await page.locator("#scramble-btn").click();
  await page.waitForFunction(
    () => !document.querySelector("#scramble-btn")?.textContent?.includes("Generating") &&
      Number(document.querySelector("#history-count")?.textContent || 0) >= 5 &&
      Number(document.querySelector("#viewer-host")?.dataset.babyFtoMoveCount || 0) >= 5,
    null,
    { timeout: 60_000 },
  );
  const babyScramble = await page.locator("#move-log").textContent();
  await page.locator("#solve-btn").click();
  await page.waitForFunction(
    () => Number(document.querySelector("#viewer-host")?.dataset.babyFtoMoveCount || 0) >= 10 &&
      (document.querySelector("#move-log")?.textContent || "").includes("Inverse:"),
    null,
    { timeout: 15_000 },
  );
  await page.locator("#reset-btn").click();
  console.log("Baby FTO native Skewb Diamond model, 4 face axes, inverse playback and random-state scramble tests passed:", JSON.stringify({
    ...babyFto,
    scrambleLength: babyScramble.trim().split(/\s+/).length,
  }));

    const expectedPlanned = ["mastertetraminx", "loopover", "tri_quad", "melindas"];
  for (const id of expectedPlanned) {
    await page.locator('[data-puzzle="' + id + '"]').click();
    const planned = await page.evaluate(() => ({
      tag: document.querySelector("#engine-tag")?.textContent ?? "",
      player: Boolean(document.querySelector("#viewer-host twisty-player")),
      canvas: Boolean(document.querySelector("#viewer-host canvas")),
    }));
    if (!planned.tag.includes("ENGINE PLANNED") || planned.player || planned.canvas) {
      throw new Error("Unsupported puzzle is not honestly marked planned: " + id + " / " + JSON.stringify(planned));
    }
  }
  console.log("Planned model labels verified:", JSON.stringify(expectedPlanned));

  // Phase 4: session trends, versioned backup export, safe merge import and CSV.
  const backupSeed = {
    completed: [{ track: "3x", index: 0 }],
    solves: [
      {
        puzzle: "3x", date: "2026-12-20T06:00:00.000Z", ms: 12_340,
        penaltyMs: 0, inspectionMs: 0, dnf: false,
      },
      {
        puzzle: "3x", date: "2026-12-20T06:05:00.000Z", ms: null,
        penaltyMs: 0, inspectionMs: 17_000, dnf: true,
      },
    ],
  };
  await page.evaluate((data) => {
    localStorage.setItem("cubeverse-progress", JSON.stringify(data));
  }, backupSeed);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => document.querySelector("#viewer-host")?.dataset.rendererReady === "true" &&
      Boolean(document.querySelector("#solve-trend-chart svg")),
    null,
    { timeout: 20_000 },
  );
  const seededTrend = await page.locator("#solve-trend-summary").textContent();
  if (!seededTrend?.includes("2 shown") || !seededTrend.includes("1 DNF") ||
      !seededTrend.includes("best 12.34")) {
    throw new Error("Per-puzzle solve trend did not summarise the selected puzzle correctly: " + seededTrend);
  }
  await page.locator("#trend-range").selectOption("7d");
  if (!(await page.locator("#solve-trend-chart svg").count())) {
    throw new Error("Changing the solve trend range removed its chart.");
  }

  // Named sessions capture both the puzzle and active session when an attempt starts.
  await page.locator("#practice-session-name").fill("Sub-20 practice");
  await page.locator("#practice-session-target-solves").fill("2");
  await page.locator("#practice-session-target-average").fill("20");
  await page.locator("#practice-session-create").click();
  const createdSession = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("cubeverse-progress") || "{}");
    return {
      session: data.sessions?.[0] || null,
      activeSessionId: data.activeSessionId || null,
      selected: document.querySelector("#practice-session-select")?.value || "",
    };
  });
  if (!createdSession.session || createdSession.session.name !== "Sub-20 practice" ||
      createdSession.session.targetSolves !== 2 || createdSession.session.targetAverageMs !== 20_000 ||
      createdSession.activeSessionId !== createdSession.session.id ||
      createdSession.selected !== createdSession.session.id) {
    throw new Error("Creating a named practice session did not persist its settings: " + JSON.stringify(createdSession));
  }

  await page.locator("#timer-start").click();
  if (!(await page.locator("#practice-session-select").isDisabled())) {
    throw new Error("The active session selector remained editable during a timer attempt.");
  }
  await page.waitForTimeout(120);
  await page.locator("#timer-start").click();
  await page.waitForFunction((sessionId) => {
    const data = JSON.parse(localStorage.getItem("cubeverse-progress") || "{}");
    return data.solves?.some((solve) => solve.sessionId === sessionId && solve.puzzle === "3x");
  }, createdSession.session.id);
  const attributedSolve = await page.evaluate((sessionId) => {
    const data = JSON.parse(localStorage.getItem("cubeverse-progress") || "{}");
    return data.solves?.find((solve) => solve.sessionId === sessionId) || null;
  }, createdSession.session.id);
  if (!attributedSolve || attributedSolve.dnf || attributedSolve.puzzle !== "3x") {
    throw new Error("The completed timer solve was not attributed to the active practice session: " + JSON.stringify(attributedSolve));
  }

  const [backupDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#export-progress").click(),
  ]);
  if (!backupDownload.suggestedFilename().endsWith(".json")) {
    throw new Error("Full progress export did not produce a JSON backup.");
  }
  const backupStream = await backupDownload.createReadStream();
  const backupChunks = [];
  for await (const chunk of backupStream) backupChunks.push(chunk);
  const exportedBackup = JSON.parse(Buffer.concat(backupChunks).toString("utf8"));
  if (exportedBackup.app !== "cubeverse" || exportedBackup.version !== 2 ||
      exportedBackup.progress.solves.length !== 3 ||
      exportedBackup.progress.sessions?.length !== 1 ||
      exportedBackup.progress.solves.filter((solve) => solve.sessionId).length !== 1) {
    throw new Error("Downloaded progress backup has an invalid v2 session envelope: " + JSON.stringify(exportedBackup));
  }

  const [csvDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#export-solves-csv").click(),
  ]);
  if (!csvDownload.suggestedFilename().endsWith("-solves.csv")) {
    throw new Error("Solve export did not produce a CSV file.");
  }

  const importBackup = {
    app: "cubeverse",
    version: 1,
    exportedAt: "2026-12-21T06:00:00.000Z",
    progress: {
      completed: [
        { track: "3x", index: 0 },
        { track: "pyraminx", index: 1 },
      ],
      solves: [
        backupSeed.solves[0],
        {
          puzzle: "3x", date: "2026-12-21T05:00:00.000Z", ms: 11_900,
          penaltyMs: 2_000, inspectionMs: 15_100, dnf: false,
        },
      ],
    },
  };
  await page.locator("#import-progress-file").setInputFiles({
    name: "cubeverse-import.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(importBackup)),
  });
  await page.waitForFunction(
    () => document.querySelector("#toast")?.textContent?.includes("Backup merged: +1 lessons, +1 solves"),
    null,
    { timeout: 5_000 },
  );
  const mergedProgress = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("cubeverse-progress") || "{}")
  );
  if (mergedProgress.completed.length !== 2 || mergedProgress.solves.length !== 4 ||
      mergedProgress.sessions?.length !== 1 ||
      !mergedProgress.solves.some((solve) => solve.sessionId === createdSession.session.id)) {
    throw new Error("Backup import replaced or duplicated local progress or removed a named session: " + JSON.stringify(mergedProgress));
  }

  await page.locator("#import-progress-file").setInputFiles({
    name: "cubeverse-import-again.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(importBackup)),
  });
  await page.waitForFunction(
    () => document.querySelector("#toast")?.textContent?.includes("Backup merged: +0 lessons, +0 solves"),
    null,
    { timeout: 5_000 },
  );
  const repeatedProgress = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("cubeverse-progress") || "{}")
  );
  if (repeatedProgress.completed.length !== 2 || repeatedProgress.solves.length !== 4 ||
      repeatedProgress.sessions?.length !== 1) {
    throw new Error("Re-importing the same backup is not idempotent or removed a local practice session.");
  }
  console.log("Phase 4 solve trend, JSON backup, safe merge import and CSV export tests passed.");

  // Renderer lifecycle regression: quick family changes must not leave stale
  // canvases or multiple puzzle hosts behind.
  const rendererSwitches = [
    ["3x", "cube"],
    ["megaminx", "cubing.js"],
    ["ghost", "ghost"],
    ["square1", "square1"],
    ["clock", "clock"],
    ["redicube", "redi"],
    ["babyfto", "babyfto"],
    ["axis", "shape-mod"],
    ["3x", "cube"],
  ];
  for (const [id, expectedRenderer] of rendererSwitches) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.locator('[data-puzzle="' + id + '"]').click();
    await page.waitForFunction(
      () => {
        const host = document.querySelector("#viewer-host");
        return host?.dataset.rendererReady === "true" ||
          Boolean(host?.querySelector(".viewer-error-detail")) ||
          document.querySelector("#engine-tag")?.textContent?.includes("VIEWER UNAVAILABLE");
      },
      null,
      { timeout: 45_000 },
    );
    const lifecycleState = await page.locator("#viewer-host").evaluate((host) => ({
      directChildren: host.children.length,
      childTag: host.firstElementChild?.tagName ?? "",
      ready: host.dataset.rendererReady,
      busy: host.getAttribute("aria-busy"),
      playerCount: host.querySelectorAll("twisty-player").length,
      canvasCount: host.querySelectorAll(":scope > canvas").length,
      renderer: host.dataset.renderer || host.dataset.engineVariant || host.dataset.puzzleId || "",
      error: host.querySelector(".viewer-error-detail")?.textContent || "",
      loading: host.querySelector(".viewer-loading h3")?.textContent || "",
    }));
    if (lifecycleState.ready !== "true" || lifecycleState.busy !== "false") {
      throw new Error("Puzzle renderer failed during lifecycle switch for " + id + ": " + JSON.stringify(lifecycleState));
    }
    if (lifecycleState.directChildren !== 1 ||
        !["CANVAS", "TWISTY-PLAYER"].includes(lifecycleState.childTag) ||
        lifecycleState.ready !== "true" || lifecycleState.busy !== "false" ||
        lifecycleState.playerCount > 1 || lifecycleState.canvasCount > 1) {
      throw new Error("Renderer switch left stale or duplicate viewer content for " + id + ": " + JSON.stringify(lifecycleState));
    }
    console.log("Renderer lifecycle switch passed:", id, expectedRenderer, JSON.stringify(lifecycleState));
  }
  // Exercise the actual app layout at a phone viewport, not just desktop canvas loading.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-puzzle="3x"]').click();
  await page.waitForFunction(() => document.querySelector("#viewer-host")?.dataset.rendererReady === "true");
  await page.waitForTimeout(250);
  const mobileLayout = await page.evaluate(() => {
    const host = document.querySelector("#viewer-host");
    const viewer = document.querySelector(".viewer");
    const canvas = host?.querySelector('canvas[data-engine="three.js"]');
    const hostRect = host?.getBoundingClientRect();
    const canvasRect = canvas?.getBoundingClientRect();
    return {
      viewport: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      viewer: viewer ? [Math.round(viewer.clientWidth), Math.round(viewer.clientHeight)] : [],
      host: hostRect ? [Math.round(hostRect.width), Math.round(hostRect.height)] : [],
      canvas: canvasRect ? [Math.round(canvasRect.width), Math.round(canvasRect.height)] : [],
      rendererReady: host?.dataset.rendererReady,
    };
  });
  if (mobileLayout.documentWidth > mobileLayout.viewport + 1 ||
      mobileLayout.rendererReady !== "true" ||
      mobileLayout.canvas[0] < 300 ||
      Math.abs(mobileLayout.canvas[0] - mobileLayout.host[0]) > 2 ||
      Math.abs(mobileLayout.canvas[1] - mobileLayout.host[1]) > 2) {
    throw new Error("Phone layout clipped the studio or stretched its 3D canvas: " + JSON.stringify(mobileLayout));
  }
  console.log("Mobile 390px layout and canvas aspect sizing passed:", JSON.stringify(mobileLayout));

  if (pageErrors.length) throw new Error("Browser runtime errors: " + pageErrors.join(" | "));
  console.log("All studio-family browser checks passed.");
} finally {
  await browser.close();
}
