import test from "node:test";
import assert from "node:assert/strict";
import {
  applyClockAlgorithm,
  applyClockMove,
  cloneClockState,
  createSolvedClockState,
  formatClockMoveForSelectedPins,
  generateClockScramble,
  getClockAffectedDials,
  getClockPinPresets,
  getClockSelectedPinPreset,
  getClockStatus,
  getClockVisiblePins,
  invertClockAlgorithm,
  isClockSolved,
  parseClockAlgorithm,
  setClockPinPreset,
  setClockPins,
  turnClockWheel,
  tokenizeClockAlgorithm,
  validateClockState,
} from "../clock-state.js";

test("solved Clock has eighteen displayed dials and fourteen independent positions", () => {
  const state = createSolvedClockState();
  assert.equal(validateClockState(state), true);
  assert.equal(state.dials.length, 18);
  assert.equal(getClockStatus(state).dialCount, 18);
  assert.equal(getClockStatus(state).independentDialCount, 14);
  assert.equal(isClockSolved(state), true);
  assert.deepEqual(getClockVisiblePins(state), [false, false, false, false]);
});

test("four corner clocks on opposite faces are physically coupled", () => {
  const state = setClockPinPreset(createSolvedClockState(), "UL");
  const affected = getClockAffectedDials(state, 0);
  assert.deepEqual(affected, [0, 1, 3, 4, 11]);

  const turned = turnClockWheel(state, 0, 2).state;
  assert.deepEqual(turned.dials.slice(0, 9), [2, 2, 0, 2, 2, 0, 0, 0, 0]);
  assert.equal(turned.dials[11], 10);
  assert.equal(turned.dials.reduce((sum, value) => sum + (value !== 0), 0), 5);
});

test("pin presets map to the nine WCA corner, side and all-pin patterns", () => {
  assert.deepEqual(
    getClockPinPresets().map((preset) => preset.name),
    ["UR", "DR", "DL", "UL", "U", "R", "D", "L", "ALL"],
  );
  for (const preset of getClockPinPresets()) {
    const state = setClockPinPreset(createSolvedClockState(), preset.name);
    assert.equal(getClockSelectedPinPreset(state), preset.name);
    assert.deepEqual(getClockVisiblePins(state), preset.pins);
  }
});

test("back-side pin presets mirror left and right and invert the physical pin state", () => {
  const flipped = applyClockMove(createSolvedClockState(), "y2");
  assert.equal(flipped.side, "back");
  assert.deepEqual(getClockVisiblePins(flipped), [false, false, false, false]);

  const backUL = setClockPinPreset(flipped, "UL");
  assert.deepEqual(getClockVisiblePins(backUL), [true, false, false, false]);
  assert.equal(getClockSelectedPinPreset(backUL), "UL");
  assert.equal(backUL.pins[1], true);
  assert.equal(backUL.pins[0], false);
});

test("a WCA back-side turn advances visible back clocks clockwise", () => {
  const state = applyClockMove(createSolvedClockState(), "y2");
  const turned = applyClockMove(state, "UL2+");
  const status = getClockStatus(turned);
  assert.equal(status.side, "back");
  assert.deepEqual(status.backDials, [2, 2, 0, 2, 2, 0, 0, 0, 0]);
  assert.deepEqual(status.frontDials, [0, 0, 0, 0, 10, 0, 0, 0, 0]);
  assert.deepEqual(getClockVisiblePins(turned), [false, false, false, false]);
});

test("pin-only changes do not rotate any of the eighteen dials", () => {
  const state = createSolvedClockState();
  const pinned = setClockPinPreset(state, "ALL");
  assert.deepEqual(pinned.dials, state.dials);
  assert.equal(isClockSolved(pinned), true);
});

test("WCA Clock notation accepts pin presets, signed turns and y2", () => {
  assert.deepEqual(
    tokenizeClockAlgorithm("UR5+ DR2- DL0+ UL6- U4+ R1- D3+ L6- ALL2+ y2"),
    ["UR5+", "DR2-", "DL0+", "UL6-", "U4+", "R1-", "D3+", "L6-", "ALL2+", "y2"],
  );
  assert.deepEqual(parseClockAlgorithm("UR5+ DR2- y2"), ["UR5+", "DR2-", "y2"]);
  assert.throws(() => parseClockAlgorithm("UR7+"), /Clock notation/);
  assert.throws(() => parseClockAlgorithm("X4+"), /Clock notation/);
  assert.throws(() => parseClockAlgorithm("UR+"), /Clock notation/);
});

test("an algorithm followed by its inverse restores all dials and original side", () => {
  const algorithm = [
    "UR5+", "DR2-", "DL3+", "UL4-", "U1+", "R2-", "D5+", "L4-", "ALL6+", "y2",
    "UR2-", "DR6+", "DL4-", "UL1+", "U3-", "R5+", "D2-", "L6+", "ALL1-",
  ];
  const scrambled = applyClockAlgorithm(createSolvedClockState(), algorithm);
  const restored = applyClockAlgorithm(scrambled, invertClockAlgorithm(algorithm));
  assert.deepEqual(restored.dials, createSolvedClockState().dials);
  assert.equal(restored.side, "front");
  assert.deepEqual(getClockVisiblePins(restored), [false, false, false, false]);
});

test("the WCA y2 move is self-inverse and leaves all dial positions untouched", () => {
  const state = applyClockMove(createSolvedClockState(), "UR4+");
  const flipped = applyClockMove(state, "y2");
  assert.deepEqual(flipped.dials, state.dials);
  const restored = applyClockMove(flipped, "y2");
  assert.deepEqual(restored.dials, state.dials);
  assert.equal(restored.side, state.side);
});

test("manual preset selection formats the selected standard Clock move", () => {
  const selected = setClockPinPreset(createSolvedClockState(), "DR");
  assert.equal(formatClockMoveForSelectedPins(selected, 4), "DR4+");
  assert.equal(formatClockMoveForSelectedPins(selected, -2), "DR2-");
  assert.throws(() => formatClockMoveForSelectedPins(createSolvedClockState(), 2), /Choose one/);
});

test("generated practice scrambles contain both sides and inverse-solve", () => {
  let seed = 73;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  const scramble = generateClockScramble(random);
  assert.equal(scramble.length, 19);
  assert.equal(scramble[9], "y2");
  const scrambled = applyClockAlgorithm(createSolvedClockState(), scramble);
  const restored = applyClockAlgorithm(scrambled, invertClockAlgorithm(scramble));
  assert.deepEqual(restored.dials, createSolvedClockState().dials);
  assert.equal(restored.side, "front");
});

test("all canonical WCA pin presets produce deterministic opposite-face wheel coupling", () => {
  for (const preset of getClockPinPresets()) {
    const state = setClockPinPreset(createSolvedClockState(), preset.name);
    const viewPins = getClockVisiblePins(state);
    const wheel = viewPins.findIndex(Boolean);
    assert.notEqual(wheel, -1);
    assert.ok(getClockAffectedDials(state, wheel).length >= 1);
    const turned = applyClockMove(createSolvedClockState(), preset.name + "1+");
    assert.equal(validateClockState(turned), true);
    assert.ok(turned.dials.every((value) => value >= 0 && value < 12));
  }
});

test("state validation rejects invalid dial positions and incomplete pin arrays", () => {
  const state = createSolvedClockState();
  assert.throws(() => validateClockState({ ...state, dials: Array(17).fill(0) }), /eighteen dial/);
  assert.throws(() => validateClockState({ ...state, pins: [false, true] }), /four pins/);
  const copy = cloneClockState(state);
  assert.notEqual(copy.dials, state.dials);
  assert.notEqual(copy.pins, state.pins);
});
