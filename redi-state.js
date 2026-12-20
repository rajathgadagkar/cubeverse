export const REDI_CORNER_LABELS = Object.freeze([
  "URF", "URB", "ULB", "ULF", "DRF", "DRB", "DLB", "DLF",
]);
export const REDI_CORNER_COORDS = Object.freeze([
  [1, 1, 1], [1, 1, -1], [-1, 1, -1], [-1, 1, 1],
  [1, -1, 1], [1, -1, -1], [-1, -1, -1], [-1, -1, 1],
]);
export const REDI_EDGE_COORDS = Object.freeze([
  [0, 1, 1], [0, 1, -1], [0, -1, 1], [0, -1, -1],
  [1, 0, 1], [1, 0, -1], [-1, 0, 1], [-1, 0, -1],
  [1, 1, 0], [1, -1, 0], [-1, 1, 0], [-1, -1, 0],
]);
const FACE_AXIS_ORDER = "URFDLB";
const CORNER_BY_FACES = new Map(REDI_CORNER_LABELS.map((label, index) => [label, index]));
const EDGE_INDEX_BY_COORD = new Map(REDI_EDGE_COORDS.map((coord, index) => [coord.join(","), index]));
const IDENTITY_QUATERNION = Object.freeze([0, 0, 0, 1]);
const MOVE_RE = /^([URFDLB]{3})(['2]?)$/;
const NUMERIC_CORNER_ALIASES = Object.freeze({
  "1": "URF", "2": "ULF", "3": "DLF", "4": "DRF",
  "5": "URB", "6": "ULB", "7": "DLB", "8": "DRB",
});
const EPSILON = 1e-7;

function mod3(value) {
  return ((value % 3) + 3) % 3;
}

export function normalizeRediQuaternion(quaternion) {
  if (!Array.isArray(quaternion) || quaternion.length !== 4 ||
      quaternion.some((value) => !Number.isFinite(value))) {
    throw new TypeError("A Redi edge orientation must be a finite quaternion.");
  }
  const length = Math.hypot(...quaternion);
  if (length < EPSILON) throw new RangeError("A Redi edge orientation cannot be a zero quaternion.");
  const normalised = quaternion.map((value) => value / length);
  // q and -q encode the same 3D rotation. Keep one stable representation so
  // a full 360-degree corner cycle returns bitwise-close to the identity state.
  if (normalised[3] < 0) return normalised.map((value) => -value);
  return normalised;
}

export function multiplyRediQuaternions(left, right) {
  const [ax, ay, az, aw] = left;
  const [bx, by, bz, bw] = right;
  return normalizeRediQuaternion([
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ]);
}

export function conjugateRediQuaternion(quaternion) {
  return [-quaternion[0], -quaternion[1], -quaternion[2], quaternion[3]];
}

export function rediQuaternionFromAxisAngle(axis, angle) {
  if (!Array.isArray(axis) || axis.length !== 3 ||
      axis.some((value) => !Number.isFinite(value)) || !Number.isFinite(angle)) {
    throw new TypeError("A Redi rotation requires a finite 3D axis and angle.");
  }
  const length = Math.hypot(...axis);
  if (length < EPSILON) throw new RangeError("A Redi rotation axis cannot be zero.");
  const sine = Math.sin(angle / 2) / length;
  return normalizeRediQuaternion([
    axis[0] * sine, axis[1] * sine, axis[2] * sine, Math.cos(angle / 2),
  ]);
}

export function rotateRediVector(quaternion, vector) {
  const [x, y, z, w] = quaternion;
  const [vx, vy, vz] = vector;
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [
    vx + w * tx + (y * tz - z * ty),
    vy + w * ty + (z * tx - x * tz),
    vz + w * tz + (x * ty - y * tx),
  ];
}

function canonicalFaceLabel(source) {
  const faces = String(source).toUpperCase().split("");
  if (faces.length !== 3 || new Set(faces).size !== 3 ||
      faces.filter((face) => face === "U" || face === "D").length !== 1 ||
      faces.filter((face) => face === "R" || face === "L").length !== 1 ||
      faces.filter((face) => face === "F" || face === "B").length !== 1 ||
      faces.some((face) => !FACE_AXIS_ORDER.includes(face))) {
    throw new SyntaxError("A Redi corner must name one vertical, one horizontal and one front/back face.");
  }
  const label = [
    faces.find((face) => face === "U" || face === "D"),
    faces.find((face) => face === "R" || face === "L"),
    faces.find((face) => face === "F" || face === "B"),
  ].join("");
  if (!CORNER_BY_FACES.has(label)) throw new SyntaxError("Unknown Redi corner: " + source);
  return label;
}

export function getRediCornerIndex(corner) {
  const source = String(corner).toUpperCase();
  const expanded = NUMERIC_CORNER_ALIASES[source] || source;
  const label = canonicalFaceLabel(expanded);
  return CORNER_BY_FACES.get(label);
}

export function getRediCornerLabel(index) {
  if (!Number.isInteger(index) || index < 0 || index >= REDI_CORNER_LABELS.length) {
    throw new RangeError("Redi corner index must be between 0 and 7.");
  }
  return REDI_CORNER_LABELS[index];
}

export function getRediCornerEdgeSlots(corner) {
  const cornerIndex = Number.isInteger(corner) ? corner : getRediCornerIndex(corner);
  if (cornerIndex < 0 || cornerIndex >= 8) throw new RangeError("Unknown Redi corner index.");
  const coordinate = REDI_CORNER_COORDS[cornerIndex];
  return REDI_EDGE_COORDS.flatMap((edge, index) =>
    edge.reduce((count, value, axis) => count + (value === coordinate[axis] ? 1 : 0), 0) === 2
      ? [index] : []
  );
}

function edgeSlotForRotatedCoordinate(coordinate) {
  const rounded = coordinate.map((value) => Math.abs(value) < EPSILON ? 0 : Math.round(value));
  const index = EDGE_INDEX_BY_COORD.get(rounded.join(","));
  if (index === undefined) throw new Error("A Redi corner rotation did not land on an edge slot.");
  return index;
}

function getCornerTurnQuaternion(cornerIndex, amount) {
  const axis = REDI_CORNER_COORDS[cornerIndex];
  // Positive notation is clockwise when looking from the turned corner into the puzzle.
  return rediQuaternionFromAxisAngle(axis, -amount * (2 * Math.PI / 3));
}

export function createSolvedRediState() {
  return {
    corners: Array(8).fill(0),
    edges: Array.from({ length: 12 }, (_, index) => index),
    edgeOrientations: Array.from({ length: 12 }, () => [...IDENTITY_QUATERNION]),
  };
}

export function cloneRediState(state) {
  assertRediState(state);
  return {
    corners: [...state.corners],
    edges: [...state.edges],
    edgeOrientations: state.edgeOrientations.map((orientation) => [...orientation]),
  };
}

export function assertRediState(state) {
  if (!state || !Array.isArray(state.corners) || state.corners.length !== 8 ||
      state.corners.some((value) => !Number.isInteger(value) || value < 0 || value > 2)) {
    throw new TypeError("A Redi state must have eight corner orientations in the range 0–2.");
  }
  if (!Array.isArray(state.edges) || state.edges.length !== 12 ||
      state.edges.some((value) => !Number.isInteger(value) || value < 0 || value > 11) ||
      new Set(state.edges).size !== 12) {
    throw new TypeError("A Redi state must contain each of its twelve edge pieces exactly once.");
  }
  if (!Array.isArray(state.edgeOrientations) || state.edgeOrientations.length !== 12) {
    throw new TypeError("A Redi state must track the orientation of all twelve edge pieces.");
  }
  for (const orientation of state.edgeOrientations) {
    const normalised = normalizeRediQuaternion(orientation);
    if (Math.abs(Math.hypot(...orientation) - 1) > 1e-5 || normalised.some((value, index) =>
      Math.abs(value - orientation[index]) > 1e-5)) {
      throw new RangeError("Redi edge orientations must be unit quaternions.");
    }
  }
  return true;
}

export function applyRediCornerTurn(state, corner, amount = 1) {
  assertRediState(state);
  if (!Number.isInteger(amount) || ![1, 2, -1, -2].includes(amount)) {
    throw new RangeError("A Redi corner turn must be one or two 120-degree steps.");
  }
  const cornerIndex = Number.isInteger(corner) ? corner : getRediCornerIndex(corner);
  if (cornerIndex < 0 || cornerIndex >= 8) throw new RangeError("Unknown Redi corner index.");

  const normalAmount = mod3(amount);
  const rotation = getCornerTurnQuaternion(cornerIndex, normalAmount);
  const next = cloneRediState(state);
  next.corners[cornerIndex] = mod3(next.corners[cornerIndex] + normalAmount);

  const affectedSlots = getRediCornerEdgeSlots(cornerIndex);
  const edgePermutation = [...state.edges];
  const edgeOrientation = state.edgeOrientations.map((value) => [...value]);

  for (const sourceSlot of affectedSlots) {
    const destinationCoordinate = rotateRediVector(rotation, REDI_EDGE_COORDS[sourceSlot]);
    const destinationSlot = edgeSlotForRotatedCoordinate(destinationCoordinate);
    const pieceId = state.edges[sourceSlot];
    edgePermutation[destinationSlot] = pieceId;
    edgeOrientation[pieceId] = multiplyRediQuaternions(rotation, state.edgeOrientations[pieceId]);
  }

  next.edges = edgePermutation;
  next.edgeOrientations = edgeOrientation;
  return next;
}

export function tokenizeRediAlgorithm(algorithm) {
  if (Array.isArray(algorithm)) {
    return algorithm.map((token) => String(token).trim()).filter(Boolean);
  }
  const source = String(algorithm ?? "").trim();
  if (!source) return [];
  const tokens = source.split(/\s+/).filter(Boolean);
  return tokens;
}

export function describeRediMove(token) {
  const text = String(token).trim().toUpperCase();
  const match = MOVE_RE.exec(text);
  let cornerSource;
  let suffix;
  if (match) {
    cornerSource = match[1];
    suffix = match[2];
  } else {
    const numericMatch = /^([1-8])(['2]?)$/.exec(text);
    if (!numericMatch) {
      throw new SyntaxError("Use Redi corner notation such as URF, URF', URF2, or corner numbers 1–8.");
    }
    cornerSource = NUMERIC_CORNER_ALIASES[numericMatch[1]];
    suffix = numericMatch[2];
  }
  const cornerIndex = getRediCornerIndex(cornerSource);
  const amount = suffix === "'" ? 2 : suffix === "2" ? 2 : 1;
  return {
    cornerIndex,
    corner: REDI_CORNER_LABELS[cornerIndex],
    amount,
    token: REDI_CORNER_LABELS[cornerIndex] + suffix,
  };
}

export function applyRediMove(state, token) {
  const move = describeRediMove(token);
  return applyRediCornerTurn(state, move.cornerIndex, move.amount);
}

export function parseRediAlgorithm(algorithm, initialState = null) {
  const tokens = tokenizeRediAlgorithm(algorithm);
  let state = initialState ? cloneRediState(initialState) : createSolvedRediState();
  const normalised = [];
  for (const token of tokens) {
    const move = describeRediMove(token);
    state = applyRediCornerTurn(state, move.cornerIndex, move.amount);
    normalised.push(move.token);
  }
  return normalised;
}

export function applyRediAlgorithm(initialState, algorithm) {
  let state = cloneRediState(initialState);
  for (const token of tokenizeRediAlgorithm(algorithm)) state = applyRediMove(state, token);
  return state;
}

export function invertRediMove(token) {
  const move = describeRediMove(token);
  return move.corner + (move.amount === 1 ? "'" : "");
}

export function invertRediAlgorithm(algorithm) {
  return tokenizeRediAlgorithm(algorithm).reverse().map(invertRediMove);
}

export function isRediSolved(state) {
  assertRediState(state);
  if (state.corners.some((orientation) => orientation !== 0)) return false;
  if (state.edges.some((pieceId, slot) => pieceId !== slot)) return false;
  return state.edgeOrientations.every((orientation) =>
    Math.abs(orientation[0]) < 1e-6 &&
    Math.abs(orientation[1]) < 1e-6 &&
    Math.abs(orientation[2]) < 1e-6 &&
    Math.abs(Math.abs(orientation[3]) - 1) < 1e-6
  );
}

export function getRediStatus(state) {
  assertRediState(state);
  const edgePositions = Array(12);
  state.edges.forEach((pieceId, slot) => { edgePositions[pieceId] = slot; });
  return {
    solved: isRediSolved(state),
    corners: [...state.corners],
    edges: [...state.edges],
    edgePositions,
    cornerCount: 8,
    edgeCount: 12,
    centrePieceCount: 0,
    orientedCorners: state.corners.filter((orientation) => orientation === 0).length,
    solvedEdges: state.edges.filter((pieceId, slot) => pieceId === slot).length,
  };
}

export function generateRediScramble(random = Math.random, length = 25) {
  if (typeof random !== "function") throw new TypeError("A Redi scramble requires a random-number function.");
  if (!Number.isInteger(length) || length < 1 || length > 100) {
    throw new RangeError("A Redi scramble length must be between 1 and 100 corner turns.");
  }
  const tokens = [];
  let previousCorner = -1;
  for (let index = 0; index < length; index += 1) {
    let corner = Math.floor(random() * 8);
    if (!Number.isFinite(corner) || corner < 0 || corner > 7) corner = 0;
    if (corner === previousCorner) corner = (corner + 1 + Math.floor(random() * 7)) % 8;
    const amount = random() < 0.5 ? 1 : 2;
    tokens.push(REDI_CORNER_LABELS[corner] + (amount === 2 ? "'" : ""));
    previousCorner = corner;
  }
  return tokens;
}

export function validateRediState(state) {
  return assertRediState(state);
}
