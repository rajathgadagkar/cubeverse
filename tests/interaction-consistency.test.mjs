import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const engines = [
  "cube-engine.js",
  "shape-mod-engine.js",
  "ghost-cube-engine.js",
  "square1-engine.js",
];

for (const engine of engines) {
  test(`${engine}: empty-space drags orbit in Turn mode`, async () => {
    const source = await readFile(new URL(`../${engine}`, import.meta.url), "utf8");
    assert.match(source, /mode: orbit \? "orbit" : pick \? "pending-turn" : "idle"/);
    assert.match(source, /mode === "idle"[\s\S]{0,180}mode = "orbit"/);
  });

  test(`${engine}: interrupted pointer gestures have a dedicated cancel path`, async () => {
    const source = await readFile(new URL(`../${engine}`, import.meta.url), "utf8");
    assert.match(source, /handlePointerCancel = \(event\) =>/);
    assert.match(source, /addEventListener\("pointercancel", this\.handlePointerCancel\)/);
    assert.match(source, /removeEventListener\("pointercancel", this\.handlePointerCancel\)/);
  });
  test(`${engine}: pointer move handler has no undeclared aggregate drag deltas`, async () => {
    const source = await readFile(new URL(`../${engine}`, import.meta.url), "utf8");
    const moveStart = source.indexOf("this.handlePointerMove =");
    const cancelStart = source.indexOf("this.handlePointerCancel =", moveStart);
    assert.ok(moveStart >= 0 && cancelStart > moveStart, "pointer handlers should be present");
    const moveHandler = source.slice(moveStart, cancelStart);
    const aggregateNames = [...moveHandler.matchAll(/\\b(totalX|totalY)\\b/g)].map((match) => match[1]);
    assert.deepEqual(aggregateNames, [], "move handler must not reference undeclared totalX/totalY variables");
  });

}
