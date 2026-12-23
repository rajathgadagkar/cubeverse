import test from "node:test";
import assert from "node:assert/strict";
import {
  generatePuzzlePracticeScramble,
  invertPuzzlePracticeAlgorithm,
  parsePuzzlePracticeAlgorithm,
  puzzlePracticeMoves,
} from "../puzzle-scrambles.js";

test("Loopover exposes the five row and five column cyclic move layers", () => {
  const moves = puzzlePracticeMoves("loopover");
  assert.equal(moves.length, 20);
  for (const move of ["U", "U'", "2U", "2U'", "5U", "5U'", "R", "R'", "5R", "5R'"]) {
    assert.ok(moves.includes(move), "missing " + move);
  }
});

test("Tri-Quad move set follows the two defined KPuzzle generators", () => {
  assert.deepEqual(puzzlePracticeMoves("tri_quad"), ["U", "U'", "R", "R'"]);
});

test("Melinda's 4D puzzle exposes outer, middle, gyro and long cell turns", () => {
  const moves = puzzlePracticeMoves("melindas");
  for (const move of [
    "Rx", "Rx'", "Ly", "Ly'", "Mz", "Mz'", "Ox", "Ox'", "Oy", "Oy'",
    "U2", "D2", "F2", "B2",
  ]) {
    assert.ok(moves.includes(move), "missing " + move);
  }
});

test("practice scrambles use legal puzzle tokens and avoid immediate same-move cancellation", () => {
  for (const [puzzleId, length] of [["loopover", 30], ["tri_quad", 24], ["melindas", 32]]) {
    let seed = 0.271;
    const random = () => {
      seed = (seed * 3.73 + 0.17) % 1;
      return seed;
    };
    const scramble = generatePuzzlePracticeScramble(puzzleId, length, random);
    assert.equal(scramble.length, length);
    assert.deepEqual(parsePuzzlePracticeAlgorithm(puzzleId, scramble.join(" ")), scramble);
    for (let index = 1; index < scramble.length; index += 1) {
      assert.notEqual(
        scramble[index].replace(/'$/, ""),
        scramble[index - 1].replace(/'$/, ""),
        puzzleId + " repeated the same layer on consecutive moves",
      );
    }
  }
});

test("practice algorithms invert by reversing order and move direction", () => {
  const source = parsePuzzlePracticeAlgorithm("loopover", "U 2R' 5U R'");
  const inverse = invertPuzzlePracticeAlgorithm(source);
  assert.deepEqual(inverse, ["R", "5U'", "2R", "U'"]);
  assert.deepEqual(
    invertPuzzlePracticeAlgorithm(inverse),
    source,
  );
  assert.deepEqual(
    invertPuzzlePracticeAlgorithm(parsePuzzlePracticeAlgorithm("melindas", "Rx Mz' U2")),
    ["U2", "Mz", "Rx'"],
  );
});

test("practice scramble validation rejects unknown puzzles, moves and lengths", () => {
  assert.throws(() => puzzlePracticeMoves("gear"), /Unsupported practice-scramble puzzle/);
  assert.throws(() => parsePuzzlePracticeAlgorithm("loopover", "U Q"), /Unsupported loopover move: Q/);
  assert.throws(() => generatePuzzlePracticeScramble("tri_quad", 0), /between 1 and 500/);
  assert.throws(() => generatePuzzlePracticeScramble("melindas", 2, () => 1), /\[0, 1\)/);
});
