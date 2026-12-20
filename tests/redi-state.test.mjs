import test from "node:test";
import assert from "node:assert/strict";
import {
  REDI_CORNER_LABELS,
  REDI_EDGE_COORDS,
  applyRediAlgorithm,
  applyRediCornerTurn,
  applyRediMove,
  cloneRediState,
  createSolvedRediState,
  generateRediScramble,
  getRediCornerEdgeSlots,
  getRediCornerIndex,
  getRediCornerLabel,
  getRediStatus,
  invertRediAlgorithm,
  invertRediMove,
  isRediSolved,
  parseRediAlgorithm,
  rotateRediVector,
  tokenizeRediAlgorithm,
  validateRediState,
} from "../redi-state.js";

function assertStateClose(actual, expected, epsilon = 1e-6) {
  assert.deepEqual(actual.corners, expected.corners);
  assert.deepEqual(actual.edges, expected.edges);
  assert.equal(actual.edgeOrientations.length, expected.edgeOrientations.length);
  for (let piece = 0; piece < 12; piece += 1) {
    for (let component = 0; component < 4; component += 1) {
      assert.ok(
        Math.abs(actual.edgeOrientations[piece][component] - expected.edgeOrientations[piece][component]) < epsilon,
        "edge " + piece + " quaternion component " + component + " differs",
      );
    }
  }
}

test("solved Redi Cube has eight fixed corners, twelve edges and no centre pieces", () => {
  const state = createSolvedRediState();
  assert.equal(validateRediState(state), true);
  assert.equal(state.corners.length, 8);
  assert.equal(state.edges.length, 12);
  assert.equal(getRediStatus(state).centrePieceCount, 0);
  assert.equal(isRediSolved(state), true);
  assert.equal(getRediStatus(state).solvedEdges, 12);
});

test("all eight corner labels resolve to distinct physical corner positions", () => {
  assert.equal(new Set(REDI_CORNER_LABELS.map(getRediCornerIndex)).size, 8);
  assert.deepEqual(REDI_CORNER_LABELS.map((_, index) => getRediCornerLabel(index)), REDI_CORNER_LABELS);
  assert.equal(getRediCornerIndex("RUF"), getRediCornerIndex("URF"));
  assert.equal(getRediCornerIndex("FRU"), getRediCornerIndex("URF"));
  assert.equal(getRediCornerIndex("1"), getRediCornerIndex("URF"));
  assert.equal(getRediCornerIndex("8"), getRediCornerIndex("DRB"));
});

test("every corner turn moves exactly its three incident edge pieces", () => {
  for (let corner = 0; corner < 8; corner += 1) {
    const state = createSolvedRediState();
    const turned = applyRediCornerTurn(state, corner, 1);
    const changedEdges = turned.edges.filter((piece, slot) => piece !== state.edges[slot]);
    assert.equal(changedEdges.length, 3);
    assert.equal(turned.corners.filter((value) => value !== 0).length, 1);
    assert.equal(getRediCornerEdgeSlots(corner).length, 3);
    assert.equal(validateRediState(turned), true);
  }
});

test("a corner turn repeated three times restores its edges and orientation", () => {
  for (const corner of REDI_CORNER_LABELS) {
    const initial = createSolvedRediState();
    let state = initial;
    state = applyRediMove(state, corner);
    state = applyRediMove(state, corner);
    state = applyRediMove(state, corner);
    assertStateClose(state, initial);
    assert.equal(isRediSolved(state), true);
  }
});

test("each clockwise corner turn is exactly inverted by its prime move", () => {
  for (const corner of REDI_CORNER_LABELS) {
    const initial = createSolvedRediState();
    assertStateClose(
      applyRediMove(applyRediMove(initial, corner), corner + "'"),
      initial,
    );
    assertStateClose(
      applyRediMove(applyRediMove(initial, corner + "'"), corner),
      initial,
    );
  }
});

test("the Redi edge-cycling commutator preserves all corner orientations", () => {
  const initial = createSolvedRediState();
  const state = applyRediAlgorithm(initial, ["URF'", "ULF'", "URF", "ULF"]);
  assert.deepEqual(state.corners, initial.corners);
  assert.equal(state.edges.filter((piece, slot) => piece !== slot).length, 3);
  assert.equal(new Set(state.edges).size, 12);
  assert.equal(validateRediState(state), true);
});

test("corner labels, numeric aliases and 120/240 degree suffixes are parsed", () => {
  assert.deepEqual(
    tokenizeRediAlgorithm("RUF URB' 3 DLF2"),
    ["RUF", "URB'", "3", "DLF2"],
  );
  assert.deepEqual(
    parseRediAlgorithm("RUF URB' DLF2"),
    ["URF", "URB'", "DLF2"],
  );
  assert.equal(invertRediMove("URF"), "URF'");
  assert.equal(invertRediMove("URF'"), "URF");
  assert.equal(invertRediMove("URF2"), "URF");
  assert.deepEqual(
    invertRediAlgorithm(["URF", "ULF'", "DRB2"]),
    ["DRB", "ULF", "URF'"],
  );
  assert.throws(() => parseRediAlgorithm("URF3"), /Redi corner notation/);
  assert.throws(() => parseRediAlgorithm("UR"), /Redi corner notation/);
  assert.throws(() => parseRediAlgorithm("XYZ"), /Redi corner notation/);
});

test("an algorithm followed by its inverse restores the exact Redi state", () => {
  const algorithm = [
    "URF", "ULB'", "DRF2", "ULF", "DRB'", "URB",
    "DLF2", "DLB", "URF'", "DRB2", "ULB",
  ];
  const scrambled = applyRediAlgorithm(createSolvedRediState(), algorithm);
  assert.equal(isRediSolved(scrambled), false);
  const restored = applyRediAlgorithm(scrambled, invertRediAlgorithm(algorithm));
  assertStateClose(restored, createSolvedRediState());
  assert.equal(isRediSolved(restored), true);
});

test("generated corner scrambles preserve all pieces and inverse-solve", () => {
  let seed = 47;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  const scramble = generateRediScramble(random, 35);
  assert.equal(scramble.length, 35);
  for (let index = 1; index < scramble.length; index += 1) {
    assert.notEqual(scramble[index].replace("'", ""), scramble[index - 1].replace("'", ""));
  }
  const scrambled = applyRediAlgorithm(createSolvedRediState(), scramble);
  assert.equal(validateRediState(scrambled), true);
  assert.equal(isRediSolved(scrambled), false);
  assertStateClose(
    applyRediAlgorithm(scrambled, invertRediAlgorithm(scramble)),
    createSolvedRediState(),
  );
});

test("a long deterministic random walk preserves the 8-corner and 12-edge state invariants", () => {
  let seed = 11;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  let state = createSolvedRediState();
  for (const move of generateRediScramble(random, 100)) {
    state = applyRediMove(state, move);
    assert.equal(validateRediState(state), true);
    assert.equal(new Set(state.edges).size, 12);
    assert.equal(state.corners.length, 8);
  }
});

test("state cloning creates independent arrays and rejects invalid permutations", () => {
  const initial = createSolvedRediState();
  const copy = cloneRediState(initial);
  assert.notEqual(copy.corners, initial.corners);
  assert.notEqual(copy.edges, initial.edges);
  assert.notEqual(copy.edgeOrientations, initial.edgeOrientations);
  assert.throws(() => validateRediState({ ...initial, edges: Array(12).fill(0) }), /exactly once/);
  assert.throws(() => validateRediState({ ...initial, corners: Array(7).fill(0) }), /eight corner/);
  assert.throws(() => applyRediCornerTurn(initial, 0, 3), /one or two 120/);
});

test("edge slot coordinates cover twelve unique cube edges and rotate on 120-degree corner axes", () => {
  assert.equal(REDI_EDGE_COORDS.length, 12);
  assert.equal(new Set(REDI_EDGE_COORDS.map((coord) => coord.join(","))).size, 12);
  for (let corner = 0; corner < 8; corner += 1) {
    const slots = getRediCornerEdgeSlots(corner);
    assert.equal(new Set(slots).size, 3);
    const turned = applyRediCornerTurn(createSolvedRediState(), corner, 1);
    assert.equal(validateRediState(turned), true);
  }
});
