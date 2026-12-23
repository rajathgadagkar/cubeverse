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


import {
  parseCuboidMove,
  parseCuboidAlgorithm,
  generateRandomCuboidScramble,
} from "../cube-notation.js";

test("2×2×3 cuboid permits quarter turns only around its square cross-section", () => {
  assert.deepEqual(parseCuboidMove("F", [2, 2, 3]).layers, [2]);
  assert.equal(parseCuboidMove("F'", [2, 2, 3]).quarterTurns, 1);
  assert.equal(parseCuboidMove("R2", [2, 2, 3]).quarterTurns, -2);
  assert.throws(() => parseCuboidMove("R", [2, 2, 3]), /cross-section is rectangular/);
  assert.throws(() => parseCuboidMove("U'", [2, 2, 3]), /cross-section is rectangular/);
});

test("3×2×3 cuboid permits quarter turns around the XZ square cross-section", () => {
  assert.deepEqual(parseCuboidMove("U", [3, 2, 3]).layers, [1]);
  assert.throws(() => parseCuboidMove("R", [3, 2, 3]), /cross-section is rectangular/);
  assert.throws(() => parseCuboidMove("F", [3, 2, 3]), /cross-section is rectangular/);
});

test("3×3×4 cuboid permits quarter turns around the XY square cross-section", () => {
  assert.deepEqual(parseCuboidMove("F", [3, 3, 4]).layers, [3]);
  assert.throws(() => parseCuboidMove("R", [3, 3, 4]), /cross-section is rectangular/);
  assert.throws(() => parseCuboidMove("U", [3, 3, 4]), /cross-section is rectangular/);
});

test("cuboid algorithm validates every turn", () => {
  assert.deepEqual(parseCuboidAlgorithm("F R2 F' U2", [2, 2, 3]), ["F", "R2", "F'", "U2"]);
  assert.throws(() => parseCuboidAlgorithm("F R U", [2, 2, 3]), /cross-section is rectangular/);
});

test("cuboid random scrambles contain only legal moves and avoid adjacent same-axis moves", () => {
  for (const dimensions of [[2, 2, 3], [3, 2, 3], [3, 3, 4]]) {
    const scramble = generateRandomCuboidScramble(dimensions, () => 0.37);
    assert.ok(scramble.length >= 16);
    const parsed = scramble.map((move) => parseCuboidMove(move, dimensions));
    for (let index = 1; index < parsed.length; index += 1) {
      assert.notEqual(parsed[index].axis, parsed[index - 1].axis);
    }
  }
});


function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 0x1_0000_0000;
  };
}

test("8×8–20×20 practice scrambles mix outer, inner and wide layers", () => {
  for (const size of [8, 12, 16, 20]) {
    const scramble = generateRandomMoveScramble(size, seededRandom(size * 101));
    assert.equal(scramble.length, 20 + size * 4);
    const parsed = scramble.map((move) => parseCubeMove(move, size));
    const axes = parsed.map((move) => move.axis);
    for (let index = 1; index < axes.length; index += 1) {
      assert.notEqual(axes[index], axes[index - 1], "adjacent moves must use different axes");
    }
    assert.ok(parsed.every((move) => move.layers.length >= 1 && move.layers.length <= size));
  }

  const sample = [8, 12, 16, 20].flatMap((size) =>
    generateRandomMoveScramble(size, seededRandom(size * 733))
      .map((move) => parseCubeMove(move, size))
  );
  assert.ok(sample.some((move) => move.layers.length === 1 && !move.wide && move.token.length === 1),
    "the combined sample should include outer turns");
  assert.ok(sample.some((move) => !move.wide && move.layers[0] > 0 && move.layers.length === 1 &&
    /^\d+[URFDLB]/.test(move.token)), "the combined sample should include individual inner turns");
  assert.ok(sample.some((move) => move.wide), "the combined sample should include wide turns");
});

test("practice scramble generators reject invalid random sources and invalid cuboid dimensions", () => {
  assert.throws(() => generateRandomMoveScramble(8, null), /random-number function/);
  assert.throws(() => generateRandomMoveScramble(8, () => 1), /in \[0, 1\)/);
  assert.throws(() => generateRandomMoveScramble(8, () => Number.NaN), /in \[0, 1\)/);
  assert.throws(() => generateRandomCuboidScramble([2, 2, 3], () => -0.1), /in \[0, 1\)/);
  assert.throws(() => generateRandomCuboidScramble([2, 2], seededRandom(1)), /three integers/);
  assert.throws(() => generateRandomCuboidScramble([2, 2, 21], seededRandom(1)), /three integers/);
});

test("cuboid practice scrambles scale with dimensions and precompute only legal turns", () => {
  const cases = [
    { dimensions: [2, 2, 3], expectedLength: 42 },
    { dimensions: [3, 2, 3], expectedLength: 48 },
    { dimensions: [3, 3, 4], expectedLength: 60 },
  ];
  for (const { dimensions, expectedLength } of cases) {
    const scramble = generateRandomCuboidScramble(dimensions, seededRandom(dimensions[0] * 100 + dimensions[2]));
    assert.equal(scramble.length, expectedLength);
    const parsed = parseCuboidAlgorithm(scramble, dimensions).map((move) =>
      parseCuboidMove(move, dimensions)
    );
    for (let index = 1; index < parsed.length; index += 1) {
      assert.notEqual(parsed[index].axis, parsed[index - 1].axis);
    }
    assert.ok(parsed.every((move) => move.cuboid));
  }
});
