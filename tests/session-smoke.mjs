import { chromium } from "playwright";

const browser = await chromium.launch({
  headless: true,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
});

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto("http://127.0.0.1:8000/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() =>
    document.querySelector("#session-create") &&
    document.querySelector("#timer-start") &&
    document.querySelectorAll(".puzzle-item").length > 0,
    null,
    { timeout: 15_000 },
  );

  await page.locator("#session-name").fill("Session smoke test");
  await page.locator("#session-target-solves").selectOption("5");
  await page.locator("#session-target-average").fill("15");
  await page.locator("#session-create").click();
  await page.waitForFunction(() =>
    document.querySelector("#session-current")?.textContent?.includes("0 / 5 solves")
  );

  const created = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("cubeverse-progress") || "{}");
    const session = (data.sessions || []).find((item) => item.name === "Session smoke test");
    return { session, activeSessionId: data.activeSessionId };
  });
  if (!created.session || created.session.status !== "active" ||
      created.session.targetSolves !== 5 || created.session.targetAverageMs !== 15_000 ||
      created.activeSessionId !== created.session.id) {
    throw new Error("Session creation failed: " + JSON.stringify(created));
  }

  const quickSolve = async () => {
    await page.locator("#timer-start").click();
    await page.waitForTimeout(70);
    await page.locator("#timer-start").click();
  };
  await quickSolve();
  await page.waitForFunction(() =>
    document.querySelector("#session-current")?.textContent?.includes("1 / 5 solves")
  );

  await page.locator("#session-pause").click();
  await page.waitForFunction(() => {
    const data = JSON.parse(localStorage.getItem("cubeverse-progress") || "{}");
    return data.activeSessionId === null &&
      data.sessions.some((item) => item.name === "Session smoke test" && item.status === "paused");
  });
  await page.locator('#session-history [data-resume-session]').click();
  await page.waitForFunction(() =>
    document.querySelector("#session-current")?.textContent?.includes("1 / 5 solves")
  );

  for (let index = 0; index < 4; index += 1) await quickSolve();
  await page.waitForFunction(() => {
    const data = JSON.parse(localStorage.getItem("cubeverse-progress") || "{}");
    const session = data.sessions?.find((item) => item.name === "Session smoke test");
    return session?.status === "completed" && data.activeSessionId === null;
  }, null, { timeout: 10_000 });

  const completed = await page.evaluate((sessionId) => {
    const data = JSON.parse(localStorage.getItem("cubeverse-progress") || "{}");
    const session = data.sessions.find((item) => item.id === sessionId);
    const solves = data.solves.filter((item) => item.sessionId === sessionId);
    return {
      session,
      solves: solves.length,
      linkedToPuzzle: solves.every((item) => item.puzzle === session.puzzle),
      hasTimestamps: solves.every((item) => Number.isFinite(Date.parse(item.date))),
    };
  }, created.session.id);
  if (completed.solves !== 5 || completed.session.status !== "completed" ||
      !completed.session.completedAt || !completed.linkedToPuzzle || !completed.hasTimestamps ||
      !await page.locator("#session-history").textContent().then((value) => value.includes("5/5 solves"))) {
    throw new Error("Session completion or solve association failed: " + JSON.stringify(completed));
  }

  console.log("Named solve-session browser test passed:", JSON.stringify({
    session: completed.session.name,
    targetSolves: completed.session.targetSolves,
    linkedSolves: completed.solves,
    status: completed.session.status,
  }));
} finally {
  await browser.close();
}
