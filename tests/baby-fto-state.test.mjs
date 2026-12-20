import test from "node:test";
import assert from "node:assert/strict";
import {
  generateBabyFTOPreliminaryScramble,
  getBabyFTOMoveFaces,
  invertBabyFTOAlgorithm,
  invertBabyFTOMove,
  parseBabyFTOAlgorithm,
  tokenizeBabyFTOAlgorithm,
} from "../baby-fto-state.js";

test("Baby FTO exposes the four independent fixed-face turn axes", () => {
  assert.deepEqual(getBabyFTOMoveFaces(), ["L", "R", "D", "B"]);
});

test("Baby FTO notation accepts all eight triangular faces and inverse 120-degree turns", () => {
  assert.deepEqual(
    parseBabyFTOAlgorithm("U F L R B BL BR D U' F' L' R' B' BL' BR' D'"),
    ["U", "F", "L", "R", "B", "BL", "BR", "D", "U'", "F'", "L'", "R'", "B'", "BL'", "BR'", "D'"],
  );
  assert.deepEqual(
    parseBabyFTOAlgorithm("L R D B L' R' D' B'"),
    ["L", "R", "D", "B", "L'", "R'", "D'", "B'"],
  );
  assert.deepEqual(
    tokenizeBabyFTOAlgorithm(["l", "r'", "D", "b'"]),
    ["L", "R'", "D", "B'"],
  );
});

test("opposite face turns are not exposed as separate axes", () => {
  for (const invalid of ["x", "y", "L2", "R3", "UR", "Lw"]) {
    assert.throws(() => parseBabyFTOAlgorithm(invalid), /Baby FTO uses the eight face names/);
  }
});

test("each 120-degree turn is inverted by its prime and vice versa", () => {
  for (const face of getBabyFTOMoveFaces()) {
    assert.equal(invertBabyFTOMove(face), face + "'");
    assert.equal(invertBabyFTOMove(face + "'"), face);
  }
  for (const face of ["U", "F", "BL", "BR"]) {
    assert.equal(invertBabyFTOMove(face), face + "'");
    assert.equal(invertBabyFTOMove(face + "'"), face);
  }
});

test("algorithm inversion reverses order and direction", () => {
  assert.deepEqual(
    invertBabyFTOAlgorithm(["L", "R'", "D", "B'"]),
    ["B", "D'", "R", "L'"],
  );
  assert.deepEqual(
    invertBabyFTOAlgorithm(invertBabyFTOAlgorithm("L R' D B'")),
    ["L", "R'", "D", "B'"],
  );
});

test("practice scramble generation emits legal, non-repeating axes and inverse", () => {
  let seed = 119;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  const scramble = generateBabyFTOPreliminaryScramble(random, 36);
  assert.equal(scramble.length, 36);
  assert.deepEqual(scramble, parseBabyFTOAlgorithm(scramble));
  for (let index = 1; index < scramble.length; index += 1) {
    assert.notEqual(scramble[index][0], scramble[index - 1][0]);
  }
  assert.equal(invertBabyFTOAlgorithm(invertBabyFTOAlgorithm(scramble)).join(" "), scramble.join(" "));
});

test("practice scramble validates bounds and random source", () => {
  assert.throws(() => generateBabyFTOPreliminaryScramble(Math.random, 4), /5–80/);
  assert.throws(() => generateBabyFTOPreliminaryScramble(Math.random, 81), /5–80/);
  assert.throws(() => generateBabyFTOPreliminaryScramble(null, 24), /random-number/);
});
