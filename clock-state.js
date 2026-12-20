const PIN_ORDER = ["UL", "UR", "DL", "DR"];
const PIN_MIRROR = [1, 0, 3, 2];
const WCA_PIN_MASKS = Object.freeze({
  UR: [false, true, false, false],
  DR: [false, false, false, true],
  DL: [false, false, true, false],
  UL: [true, false, false, false],
  U: [true, true, false, false],
  R: [false, true, false, true],
  D: [false, false, true, true],
  L: [true, false, true, false],
  ALL: [true, true, true, true],
});
const CLOCK_MOVE_RE = /^(UR|DR|DL|UL|U|R|D|L|ALL)([0-6])([+-])$/;
const WHEEL_NAMES = ["UL", "UR", "DL", "DR"];
const PATTERN_NAMES = Object.keys(WCA_PIN_MASKS);

function mod12(value) {
  return ((value % 12) + 12) % 12;
}
function assertDialArray(dials) {
  if (!Array.isArray(dials) || dials.length !== 18 ||
      dials.some((value) => !Number.isInteger(value) || value < 0 || value > 11)) {
    throw new RangeError("A Clock state must contain eighteen dial positions from 0 through 11.");
  }
}
function mirrorGridIndex(index) {
  return Math.floor(index / 3) * 3 + (2 - index % 3);
}
function mirrorPinIndex(index) {
  return PIN_MIRROR[index];
}
function wheelHasVisibleUpPin(state, physicalWheel) {
  const visibleIndex = state.side === "front" ? physicalWheel : mirrorPinIndex(physicalWheel);
  const visibleUp = state.side === "front"
    ? state.pins[physicalWheel]
    : !state.pins[physicalWheel];
  return visibleUp && visibleIndex >= 0;
}
function viewPinMaskToPhysical(viewPins, side) {
  if (side === "front") return [...viewPins];
  const physical = [false, false, false, false];
  for (let viewIndex = 0; viewIndex < 4; viewIndex += 1) {
    physical[mirrorPinIndex(viewIndex)] = !viewPins[viewIndex];
  }
  return physical;
}
function physicalPinMaskToView(physicalPins, side) {
  if (side === "front") return [...physicalPins];
  const view = [false, false, false, false];
  for (let viewIndex = 0; viewIndex < 4; viewIndex += 1) {
    view[viewIndex] = !physicalPins[mirrorPinIndex(viewIndex)];
  }
  return view;
}
function firstTrue(values) {
  return values.findIndex(Boolean);
}
function dialMaskForFace(buttons, wheelIndex) {
  if (!Array.isArray(buttons) || buttons.length !== 4 ||
      buttons.some((value) => typeof value !== "boolean")) {
    throw new TypeError("Clock pin state must contain four Boolean values.");
  }
  if (!Number.isInteger(wheelIndex) || wheelIndex < 0 || wheelIndex > 3) {
    throw new RangeError("Clock wheel index must be between 0 and 3.");
  }

  const [b0, b1, b2, b3] = buttons;
  const t0 = wheelIndex === 2 || wheelIndex === 3;
  const t1 = wheelIndex === 1 || wheelIndex === 3;
  const equal = (left, right) => left === right;

  // These nine Boolean relations encode which dials are coupled to a corner
  // wheel for the current four-pin configuration.
  return [
    (!t0 && !t1) || (equal(b0, b1) && !t0) ||
      (equal(b0, b2) && t0 && !t1) || (equal(b0, b3) && t0 && t1),

    (((!t0 && !t1) || (b3 && t0 && t1)) && b0) ||
      ((b3 || !t0) && b1 && t1) ||
      (((!b0 && b1) || b0) && b2 && t0 && !t1),

    (!t0 && t1) || (equal(b1, b0) && !t0) ||
      (equal(b1, b2) && t0 && !t1) || (equal(b1, b3) && t1),

    ((!t1 || b1) && b0 && !t0) ||
      ((!t1 || b3) && b2 && t0) ||
      (((b1 && b2 && !t0) || (b0 && b3 && t0)) && t1),

    (((b3 && t1) || (b2 && !t1)) && t0) ||
      (((b1 && t1) || (b0 && !t1)) && !t0),

    (((b3 && t0) || (b1 && !t0)) && t1) ||
      (((b3 && !t1) || b1) && b0 && !t0) ||
      (((b1 && !t1) || b3) && b2 && t0),

    (t0 && !t1) || (equal(b2, b0) && !t0 && !t1) ||
      (equal(b2, b1) && !t0 && t1) || (equal(b2, b3) && t0),

    ((b1 || t0) && b3 && t1) ||
      (((b1 && !t0 && t1) || (t0 && !t1)) && b2) ||
      ((b2 || b3) && b0 && !t0 && !t1),

    (t0 && t1) || (equal(b3, b0) && !t0 && !t1) ||
      (equal(b3, b1) && t1) || (equal(b3, b2) && t0),
  ];
}

export function createSolvedClockState() {
  return {
    dials: Array(18).fill(0),
    pins: [false, false, false, false],
    side: "front",
  };
}

export function validateClockState(state) {
  return assertClockState(state);
}

export function cloneClockState(state) {
  assertClockState(state);
  return {
    dials: [...state.dials],
    pins: [...state.pins],
    side: state.side,
  };
}

export function assertClockState(state) {
  if (!state || !Array.isArray(state.dials) || !Array.isArray(state.pins) ||
      state.pins.length !== 4 || state.pins.some((value) => typeof value !== "boolean") ||
      !["front", "back"].includes(state.side)) {
    throw new TypeError("Clock state requires eighteen dials, four pins, and a front/back orientation.");
  }
  assertDialArray(state.dials);
  return true;
}

export function getClockPinPresets() {
  return PATTERN_NAMES.map((name) => ({ name, pins: [...WCA_PIN_MASKS[name]] }));
}

export function getClockVisiblePins(state) {
  assertClockState(state);
  return physicalPinMaskToView(state.pins, state.side);
}

export function setClockPins(state, visiblePins) {
  assertClockState(state);
  if (!Array.isArray(visiblePins) || visiblePins.length !== 4 ||
      visiblePins.some((value) => typeof value !== "boolean")) {
    throw new TypeError("Clock pin patterns must contain four Boolean values.");
  }
  return {
    ...cloneClockState(state),
    pins: viewPinMaskToPhysical(visiblePins, state.side),
  };
}

export function setClockPinPreset(state, presetName) {
  const name = String(presetName).toUpperCase();
  const preset = WCA_PIN_MASKS[name];
  if (!preset) throw new SyntaxError("Unknown Clock pin preset: " + presetName);
  return setClockPins(state, preset);
}

export function getClockSelectedPinPreset(state) {
  const visible = getClockVisiblePins(state);
  return PATTERN_NAMES.find((name) =>
    visible.every((value, index) => value === WCA_PIN_MASKS[name][index])
  ) ?? null;
}

export function getClockAffectedDials(state, physicalWheel) {
  assertClockState(state);
  if (!wheelHasVisibleUpPin(state, physicalWheel)) {
    throw new Error("The selected Clock wheel has no adjacent up pin.");
  }
  const frontMask = dialMaskForFace(state.pins, physicalWheel);
  const backButtons = state.pins.map((value) => !value);
  const backMask = dialMaskForFace(backButtons, physicalWheel);
  const result = [];
  frontMask.forEach((affected, index) => {
    if (affected) result.push(index);
  });
  backMask.forEach((affected, index) => {
    if (affected) result.push(9 + mirrorGridIndex(index));
  });
  return result;
}

export function turnClockWheel(state, physicalWheel, physicalDelta) {
  assertClockState(state);
  if (!Number.isInteger(physicalDelta) || physicalDelta < -6 || physicalDelta > 6) {
    throw new RangeError("Clock wheel turns must be integers from -6 through 6.");
  }
  const affected = getClockAffectedDials(state, physicalWheel);
  if (physicalDelta === 0) return { state: cloneClockState(state), affected };
  const next = cloneClockState(state);
  const frontMask = dialMaskForFace(state.pins, physicalWheel);
  const backMask = dialMaskForFace(state.pins.map((value) => !value), physicalWheel);

  frontMask.forEach((isAffected, index) => {
    if (isAffected) next.dials[index] = mod12(next.dials[index] + physicalDelta);
  });
  backMask.forEach((isAffected, index) => {
    if (isAffected) {
      const physicalIndex = 9 + mirrorGridIndex(index);
      next.dials[physicalIndex] = mod12(next.dials[physicalIndex] - physicalDelta);
    }
  });
  return { state: next, affected };
}

function visiblePinToPhysicalWheel(side, viewPinIndex) {
  return side === "front" ? viewPinIndex : mirrorPinIndex(viewPinIndex);
}

function parseClockMove(token) {
  const text = String(token).trim();
  if (text === "y2") return { type: "flip", token: text };
  const match = CLOCK_MOVE_RE.exec(text);
  if (!match) {
    throw new SyntaxError("Use Clock notation such as UR3+, DR2-, ALL5+, or y2.");
  }
  return {
    type: "turn",
    token: text,
    preset: match[1],
    amount: (match[3] === "+" ? 1 : -1) * Number(match[2]),
  };
}

export function tokenizeClockAlgorithm(algorithm) {
  if (Array.isArray(algorithm)) {
    return algorithm.map((token) => String(token).trim()).filter(Boolean);
  }
  const source = String(algorithm ?? "").trim();
  if (!source) return [];
  return source.split(/\s+/).filter(Boolean);
}

export function applyClockMove(state, token) {
  const move = parseClockMove(token);
  if (move.type === "flip") {
    const next = cloneClockState(state);
    next.side = next.side === "front" ? "back" : "front";
    next.pins = viewPinMaskToPhysical([false, false, false, false], next.side);
    return next;
  }

  let next = setClockPinPreset(state, move.preset);
  const visiblePins = getClockVisiblePins(next);
  const viewPinIndex = firstTrue(visiblePins);
  if (viewPinIndex < 0) throw new Error("A Clock wheel turn needs at least one pin up.");
  const physicalWheel = visiblePinToPhysicalWheel(next.side, viewPinIndex);
  const physicalDelta = next.side === "front" ? move.amount : -move.amount;
  next = turnClockWheel(next, physicalWheel, physicalDelta).state;
  next.pins = viewPinMaskToPhysical([false, false, false, false], next.side);
  return next;
}

export function parseClockAlgorithm(algorithm, initialState = null) {
  const tokens = tokenizeClockAlgorithm(algorithm);
  let state = initialState ? cloneClockState(initialState) : createSolvedClockState();
  for (const token of tokens) state = applyClockMove(state, token);
  return tokens;
}

export function applyClockAlgorithm(initialState, algorithm) {
  const tokens = tokenizeClockAlgorithm(algorithm);
  let state = cloneClockState(initialState);
  for (const token of tokens) state = applyClockMove(state, token);
  return state;
}

export function invertClockMove(token) {
  const move = parseClockMove(token);
  if (move.type === "flip") return "y2";
  const amount = -move.amount;
  return move.preset + Math.abs(amount) + (amount > 0 ? "+" : "-");
}

export function invertClockAlgorithm(algorithm) {
  return tokenizeClockAlgorithm(algorithm).reverse().map(invertClockMove);
}

export function isClockSolved(state) {
  assertClockState(state);
  return state.dials.every((value) => value === 0);
}

export function getClockStatus(state) {
  assertClockState(state);
  const visible = getClockVisiblePins(state);
  return {
    side: state.side,
    solved: isClockSolved(state),
    pins: visible,
    selectedPreset: getClockSelectedPinPreset(state),
    dialCount: 18,
    independentDialCount: 14,
    frontDials: [...state.dials.slice(0, 9)],
    backDials: Array.from({ length: 9 }, (_, index) =>
      state.dials[9 + mirrorGridIndex(index)]
    ),
  };
}

export function formatClockMoveForSelectedPins(state, amount) {
  assertClockState(state);
  if (!Number.isInteger(amount) || amount < -6 || amount > 6 || amount === 0) {
    throw new RangeError("Clock practice turns must be non-zero integers from -6 through 6.");
  }
  const preset = getClockSelectedPinPreset(state);
  if (!preset) {
    throw new Error("Choose one of the nine WCA pin presets before turning a wheel.");
  }
  return preset + Math.abs(amount) + (amount > 0 ? "+" : "-");
}

export function generateClockScramble(random = Math.random, turnsPerSide = 9) {
  if (typeof random !== "function") throw new TypeError("A random-number function is required.");
  if (!Number.isInteger(turnsPerSide) || turnsPerSide < 1 || turnsPerSide > 18) {
    throw new RangeError("Clock scramble length per side must be between 1 and 18.");
  }
  const patterns = ["UR", "DR", "DL", "UL", "U", "R", "D", "L", "ALL"];
  const moves = [];
  for (let side = 0; side < 2; side += 1) {
    if (side === 1) moves.push("y2");
    for (let index = 0; index < turnsPerSide; index += 1) {
      const preset = patterns[index % patterns.length];
      const amount = 1 + Math.floor(random() * 6);
      const sign = random() < 0.5 ? "+" : "-";
      moves.push(preset + amount + sign);
    }
  }
  return moves;
}

export function applyClockPinOnly(state, presetName) {
  return setClockPinPreset(state, presetName);
}
