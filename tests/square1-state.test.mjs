import test from "node:test";
import assert from "node:assert/strict";
import {
  applySquare1Algorithm,
  applySquare1Move,
  applySquare1Pair,
  applySquare1Slash,
  createSolvedSquare1State,
  generateSquare1Scramble,
  getSquare1CutIndex,
  getSquare1LayerPieces,
  getSquare1LayerUnits,
  getSquare1AvailableMoves,
  getSquare1ShapeStatus,
  invertSquare1Algorithm,
  isSquare1CubeShape,
  isSquare1LayerSliceable,
  isSquare1SlashLegal,
  parseSquare1Algorithm,
  rotateSquare1Layer,
  square1PieceSize,
  tokenizeSquare1Algorithm,
  validateSquare1State,
} from "../square1-state.js";

const sameState = (left, right) =>
  JSON.stringify(left) === JSON.stringify(right);

test("solved Square-1 has sixteen pieces, twelve units per layer and a cube silhouette", () => {
  const state = createSolvedSquare1State();
  assert.equal(validateSquare1State(state), true);
  assert.equal(state.top.length, 8);
  assert.equal(state.bottom.length, 8);
  assert.equal(getSquare1LayerUnits(state.top), 12);
  assert.equal(getSquare1LayerUnits(state.bottom), 12);
  assert.equal(isSquare1LayerSliceable(state.top), true);
  assert.equal(isSquare1LayerSliceable(state.bottom), true);
  assert.equal(isSquare1SlashLegal(state), true);
  assert.equal(isSquare1CubeShape(state), true);
  assert.equal(getSquare1ShapeStatus(state).cubeShape, true);
});

test("corner pieces occupy two 30-degree units and edges occupy one", () => {
  assert.equal(square1PieceSize("A"), 2);
  assert.equal(square1PieceSize("H"), 2);
  assert.equal(square1PieceSize("1"), 1);
  assert.equal(square1PieceSize("8"), 1);
  assert.deepEqual(
    getSquare1LayerPieces(createSolvedSquare1State(), "top").map((piece) => [
      piece.id, piece.size, piece.startUnit, piece.endUnit,
    ]),
    [
      ["A", 2, 0, 2], ["1", 1, 2, 3], ["B", 2, 3, 5], ["2", 1, 5, 6],
      ["C", 2, 6, 8], ["3", 1, 8, 9], ["D", 2, 9, 11], ["4", 1, 11, 12],
    ],
  );
});

test("Square-1 layer turns rotate only across complete piece boundaries", () => {
  const state = createSolvedSquare1State();
  assert.deepEqual(rotateSquare1Layer(state.top, 1), ["4", "A", "1", "B", "2", "C", "3", "D"]);
  assert.deepEqual(rotateSquare1Layer(state.top, -2), ["1", "B", "2", "C", "3", "D", "4", "A"]);
  assert.throws(() => rotateSquare1Layer(state.top, 2), /split a piece/);
  assert.throws(() => rotateSquare1Layer(state.top, -1), /split a piece/);
  assert.throws(() => rotateSquare1Layer(state.top, 7), /-5 through 6/);
});

test("layer turns are transactional and preserve all sixteen piece identities", () => {
  const state = createSolvedSquare1State();
  assert.throws(() => applySquare1Pair(state, 2, 0), /split a piece/);
  assert.deepEqual(state, createSolvedSquare1State());
  const turned = applySquare1Pair(state, 1, 0);
  assert.deepEqual(turned.top, ["4", "A", "1", "B", "2", "C", "3", "D"]);
  assert.deepEqual(turned.bottom, state.bottom);
  assert.equal(validateSquare1State(turned), true);
});

test("slash swaps the two right half-layers and flips the equator state", () => {
  const state = createSolvedSquare1State();
  assert.equal(getSquare1CutIndex(state.top), 4);
  assert.equal(getSquare1CutIndex(state.bottom), 4);
  const twisted = applySquare1Slash(state);
  assert.deepEqual(twisted.top, ["A", "1", "B", "2", "7", "G", "8", "H"]);
  assert.deepEqual(twisted.bottom, ["5", "E", "6", "F", "C", "3", "D", "4"]);
  assert.equal(twisted.equatorFlipped, true);
  assert.equal(isSquare1CubeShape(twisted), false);
  assert.deepEqual(applySquare1Slash(twisted), state);
});

test("slash is rejected when either half-cut passes through a corner", () => {
  const state = {
    top: ["H", "4", "B", "6", "3", "A", "8", "D"],
    bottom: ["F", "C", "7", "1", "5", "G", "2", "E"],
    equatorFlipped: false,
  };
  assert.equal(validateSquare1State(state), true);
  assert.equal(isSquare1SlashLegal(state), true);
  const turned = applySquare1Pair(state, -5, 0);
  assert.equal(isSquare1LayerSliceable(turned.top), false);
  assert.equal(isSquare1SlashLegal(turned), false);
  assert.throws(() => applySquare1Slash(turned), /Slash is blocked/);
});

test("standard notation tokenises and validates tuple and slash moves", () => {
  assert.deepEqual(
    tokenizeSquare1Algorithm("(1,0) / (0,-3) /"),
    ["(1,0)", "/", "(0,-3)", "/"],
  );
  assert.deepEqual(
    tokenizeSquare1Algorithm([" ( 1, 0 ) ", "/"]),
    ["( 1, 0 )", "/"],
  );
  assert.throws(() => parseSquare1Algorithm("(0,0) /"), /\(0,0\)/);
  assert.throws(() => parseSquare1Algorithm("(7,0) /"), /-5 through 6/);
  assert.throws(() => tokenizeSquare1Algorithm("(1,0) nonsense /"), /Invalid Square-1 notation/);
  assert.throws(() => parseSquare1Algorithm("(1,0) / (2,1) /"), /split a piece|Slash is blocked/);
});

test("an algorithm followed by its inverse restores the exact piece and equator state", () => {
  const algorithm = ["(1,0)", "/"];
  const state = applySquare1Algorithm(createSolvedSquare1State(), algorithm);
  const restored = applySquare1Algorithm(state, invertSquare1Algorithm(algorithm));
  assert.deepEqual(restored, createSolvedSquare1State());
  assert.deepEqual(
    invertSquare1Algorithm(["(1,-2)", "/", "(0,3)"]),
    ["(0,-3)", "/", "(-1,2)"],
  );
});

test("scramble generator emits legal pair/slash sequences and inverse-solves", () => {
  let seed = 37;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  const algorithm = generateSquare1Scramble(18, random);
  assert.equal(algorithm.length, 36);
  assert.equal(algorithm.filter((token) => token === "/").length, 18);
  assert.ok(algorithm.every((token, index) => index % 2 === 1 ? token === "/" : /^\(-?\d+,-?\d+\)$/.test(token)));
  const scrambled = applySquare1Algorithm(createSolvedSquare1State(), algorithm);
  assert.equal(validateSquare1State(scrambled), true);
  assert.equal(isSquare1SlashLegal(scrambled), true);
  const restored = applySquare1Algorithm(scrambled, invertSquare1Algorithm(algorithm));
  assert.deepEqual(restored, createSolvedSquare1State());
});

test("piece count, size and unit invariants survive a long deterministic random walk", () => {
  let seed = 1;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  let state = createSolvedSquare1State();
  for (const token of generateSquare1Scramble(50, random)) {
    state = applySquare1Move(state, token);
    assert.equal(validateSquare1State(state), true);
    assert.equal(getSquare1LayerUnits(state.top), 12);
    assert.equal(getSquare1LayerUnits(state.bottom), 12);
  }
});


test("Square-1 available moves are computed from the supplied state without mutating it", () => {
  const solved = createSolvedSquare1State();
  const solvedSnapshot = structuredClone(solved);
  const solvedMoves = getSquare1AvailableMoves(solved);
  assert.ok(solvedMoves.includes("/"));
  assert.ok(solvedMoves.includes("(1,0)"));
  assert.ok(solvedMoves.includes("(0,-1)"));
  assert.deepEqual(solved, solvedSnapshot);

  const slashBlockedStart = {
    top: ["H", "4", "B", "6", "3", "A", "8", "D"],
    bottom: ["F", "C", "7", "1", "5", "G", "2", "E"],
    equatorFlipped: false,
  };
  const slashBlocked = applySquare1Pair(slashBlockedStart, -5, 0);
  const blockedMoves = getSquare1AvailableMoves(slashBlocked);
  assert.equal(blockedMoves.includes("/"), false);
  assert.ok(blockedMoves.length > 0);
  assert.deepEqual(slashBlockedStart.top, ["H", "4", "B", "6", "3", "A", "8", "D"]);
});
