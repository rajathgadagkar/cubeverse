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
}
