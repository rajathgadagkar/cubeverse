import test from "node:test";
import assert from "node:assert/strict";
import {
  parseCubeMove, parseCubeAlgorithm, invertCubeMove, invertCubeAlgorithm,
  generateRandomMoveScramble,
} from "../cube-notation.js";

test("outer-face moves select the correct outer layers", () => {
  assert.deepEqual(parseCubeMove("R", 5).layers, [4]);
  assert.deepEqual(parseCubeMove("L", 5).layers, [0]);
  assert.deepEqual(parseCubeMove("U", 5).layers, [4]);
  assert.deepEqual(parseCubeMove("D", 5).layers, [0]);
  assert.deepEqual(parseCubeMove("F", 5).layers, [4]);
  assert.deepEqual(parseCubeMove("B", 5).layers, [0]);
});
test("wide moves select two layers by default", () => {
  assert.deepEqual(parseCubeMove("Rw", 7).layers, [6, 5]);
  assert.deepEqual(parseCubeMove("Lw", 7).layers, [0, 1]);
  assert.deepEqual(parseCubeMove("r", 7).layers, [6, 5]);
});
test("numbered wide turns select the requested layers", () => {
  assert.deepEqual(parseCubeMove("3Rw", 20).layers, [19, 18, 17]);
  assert.deepEqual(parseCubeMove("4Uw", 20).layers, [19, 18, 17, 16]);
});
test("depth notation selects a single inner layer", () => {
  assert.deepEqual(parseCubeMove("2R", 7).layers, [5]);
  assert.deepEqual(parseCubeMove("3L", 7).layers, [2]);
});
test("turn directions and half turns are consistent", () => {
  assert.equal(parseCubeMove("R", 3).quarterTurns, -1);
  assert.equal(parseCubeMove("R'", 3).quarterTurns, 1);
  assert.equal(parseCubeMove("R2", 3).quarterTurns, -2);
  assert.equal(parseCubeMove("L", 3).quarterTurns, 1);
  assert.equal(parseCubeMove("M", 3).quarterTurns, 1);
  assert.equal(parseCubeMove("S", 3).quarterTurns, -1);
});
test("slice moves are rejected for even cubes", () => {
  assert.throws(() => parseCubeMove("M", 4), /odd-sized/);
});
test("algorithm parsing rejects unknown notation", () => {
  assert.deepEqual(parseCubeAlgorithm("R U R' U'", 3), ["R", "U", "R'", "U'"]);
  assert.throws(() => parseCubeAlgorithm("R Q", 3), /Unsupported cube move/);
});
test("inverse turns are correct", () => {
  assert.equal(invertCubeMove("R"), "R'");
  assert.equal(invertCubeMove("R'"), "R");
  assert.equal(invertCubeMove("3Rw"), "3Rw'");
  assert.equal(invertCubeMove("U2"), "U2");
});
test("inverse algorithm reverses and inverts the sequence", () => {
  assert.deepEqual(invertCubeAlgorithm(["R", "U", "R'", "U'"]), ["U", "R", "U'", "R'"]);
});
test("local scrambles produce valid turns and avoid consecutive same-axis turns", () => {
  const sequence = generateRandomMoveScramble(20, () => 0.37);
  assert.equal(sequence.length, 100);
  sequence.forEach((move) => parseCubeMove(move, 20));
  const axes = sequence.map((move) => parseCubeMove(move, 20).axis);
  for (let i = 1; i < axes.length; i += 1) assert.notEqual(axes[i], axes[i - 1]);
});
