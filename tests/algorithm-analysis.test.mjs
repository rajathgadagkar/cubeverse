import test from "node:test";
import assert from "node:assert/strict";
import { analyzeAlgorithm, compareAlgorithmAnalyses } from "../algorithm-analysis.js";

test("basic face-turn algorithm reports tokens, QTM and face frequencies", () => {
  const result = analyzeAlgorithm("R U R' U'");
  assert.equal(result.moveCount, 4);
  assert.equal(result.qtm, 4);
  assert.equal(result.layerTurns, 4);
  assert.deepEqual(result.faceCounts, { R: 2, U: 2, F: 0, L: 0, D: 0, B: 0 });
  assert.equal(result.breakdown[2].direction, "counter-clockwise");
});

test("half turns cost two quarter turns and wide/slice/rotation moves are classified", () => {
  const result = analyzeAlgorithm("R2 3Rw' M x");
  assert.equal(result.moveCount, 4);
  assert.equal(result.qtm, 5);
  assert.equal(result.layerTurns, 3);
  assert.equal(result.wideTurns, 1);
  assert.equal(result.sliceTurns, 1);
  assert.equal(result.rotations, 1);
  assert.equal(result.breakdown[1].layer, "3 layers from the right face");
});

test("lowercase wide notation and layer-depth prefixes are understood", () => {
  const result = analyzeAlgorithm("r 2U F");
  assert.equal(result.wideTurns, 1);
  assert.equal(result.breakdown[0].kind, "Wide");
  assert.equal(result.breakdown[1].layer, "2nd layer from the top face");
});

test("empty and unsupported algorithms are rejected clearly", () => {
  assert.throws(() => analyzeAlgorithm("  "), /Enter an algorithm/);
  assert.throws(() => analyzeAlgorithm("R Q U"), /Unsupported move token: Q/);
  assert.throws(() => analyzeAlgorithm("2x"), /Whole-cube rotations/);
});

test("comparison computes transparent count deltas without claiming equivalence", () => {
  const result = compareAlgorithmAnalyses("R U R' U'", "R U2 R' U2");
  assert.equal(result.first.moveCount, 4);
  assert.equal(result.second.moveCount, 4);
  assert.equal(result.delta.moves, 0);
  assert.equal(result.delta.qtm, 2);
});
