import test from "node:test";
import assert from "node:assert/strict";
import {
  createAlgorithmTimeline,
  getAlgorithmTimelineState,
  seekAlgorithmTimeline,
  stepAlgorithmTimeline,
} from "../algorithm-trainer.js";

test("timeline starts at the solved position and exposes the first move", () => {
  const timeline = createAlgorithmTimeline(["R", "U", "R'", "U'"]);
  const state = getAlgorithmTimelineState(timeline);
  assert.equal(state.total, 4);
  assert.equal(state.index, 0);
  assert.equal(state.percentage, 0);
  assert.equal(state.currentMove, null);
  assert.equal(state.nextMove, "R");
  assert.deepEqual(state.prefix, []);
});

test("forward and backward stepping stay within timeline boundaries", () => {
  let timeline = createAlgorithmTimeline(["R", "U", "F"]);
  timeline = stepAlgorithmTimeline(timeline, 1);
  timeline = stepAlgorithmTimeline(timeline, 1);
  assert.equal(getAlgorithmTimelineState(timeline).currentMove, "U");
  timeline = stepAlgorithmTimeline(timeline, -1);
  assert.equal(getAlgorithmTimelineState(timeline).currentMove, "R");
  timeline = stepAlgorithmTimeline(timeline, -1);
  timeline = stepAlgorithmTimeline(timeline, -1);
  assert.equal(timeline.index, 0);
  timeline = seekAlgorithmTimeline(timeline, 99);
  assert.equal(timeline.index, 3);
  assert.equal(getAlgorithmTimelineState(timeline).complete, true);
  assert.equal(getAlgorithmTimelineState(timeline).percentage, 100);
  timeline = stepAlgorithmTimeline(timeline, 1);
  assert.equal(timeline.index, 3);
});

test("timeline copies and freezes input tokens", () => {
  const source = [" R ", "", "U", "R'"];
  const timeline = createAlgorithmTimeline(source);
  source[0] = "F";
  assert.deepEqual(timeline.tokens, ["R", "U", "R'"]);
  assert.ok(Object.isFrozen(timeline));
  assert.ok(Object.isFrozen(timeline.tokens));
});

test("invalid timeline inputs and directions are rejected", () => {
  assert.throws(() => createAlgorithmTimeline("R U"), /array/);
  assert.throws(() => createAlgorithmTimeline([" ", ""]), /at least one move/);
  assert.throws(() => stepAlgorithmTimeline(createAlgorithmTimeline(["R"]), 0), /direction/);
  assert.throws(() => seekAlgorithmTimeline(createAlgorithmTimeline(["R"]), 0.5), /integer/);
});

test("state helpers handle an unloaded timeline", () => {
  assert.deepEqual(getAlgorithmTimelineState(null), {
    total: 0,
    index: 0,
    percentage: 0,
    currentMove: null,
    previousMove: null,
    nextMove: null,
    complete: false,
    prefix: [],
  });
});
