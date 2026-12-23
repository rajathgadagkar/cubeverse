const MOVE_SETS = Object.freeze({
  loopover: Object.freeze([
    "U", "2U", "3U", "4U", "5U",
    "R", "2R", "3R", "4R", "5R",
  ]),
  tri_quad: Object.freeze(["U", "R"]),
  melindas: Object.freeze([
    "Rx", "Ry", "Rz", "Lx", "Ly", "Lz",
    "Mx", "My", "Mz", "Ox", "Oy", "Oz",
    "U2", "D2", "F2", "B2",
  ]),
});

function moveBase(token) {
  return token.endsWith("'") ? token.slice(0, -1) : token;
}

function validatePuzzleId(puzzleId) {
  if (!Object.hasOwn(MOVE_SETS, puzzleId)) {
    throw new RangeError("Unsupported practice-scramble puzzle: " + puzzleId);
  }
}

function validateRandomSource(random) {
  if (typeof random !== "function") throw new TypeError("A random-number function is required.");
}

export function puzzlePracticeMoves(puzzleId) {
  validatePuzzleId(puzzleId);
  return [...MOVE_SETS[puzzleId]].flatMap((move) =>
    move.endsWith("2") ? [move] : [move, move + "'"]
  );
}

export function parsePuzzlePracticeAlgorithm(puzzleId, algorithm) {
  validatePuzzleId(puzzleId);
  if (typeof algorithm !== "string") throw new TypeError("The algorithm must be a string.");
  const tokens = algorithm.trim() ? algorithm.trim().split(/\s+/) : [];
  const legal = new Set(puzzlePracticeMoves(puzzleId));
  const invalid = tokens.find((token) => !legal.has(token));
  if (invalid) throw new SyntaxError("Unsupported " + puzzleId + " move: " + invalid);
  return tokens;
}

export function invertPuzzlePracticeMove(move) {
  if (typeof move !== "string" || !move) throw new TypeError("A move token is required.");
  if (move.endsWith("2")) return move;
  return move.endsWith("'") ? move.slice(0, -1) : move + "'";
}

export function invertPuzzlePracticeAlgorithm(algorithm) {
  if (!Array.isArray(algorithm)) throw new TypeError("The algorithm must be an array of move tokens.");
  return [...algorithm].reverse().map(invertPuzzlePracticeMove);
}

export function generatePuzzlePracticeScramble(puzzleId, length = 30, random = Math.random) {
  validatePuzzleId(puzzleId);
  validateRandomSource(random);
  if (!Number.isInteger(length) || length < 1 || length > 500) {
    throw new RangeError("Practice scramble length must be between 1 and 500 moves.");
  }
  const moves = MOVE_SETS[puzzleId];
  const result = [];
  let previousBase = null;
  for (let index = 0; index < length; index += 1) {
    const candidates = moves.filter((move) => move !== previousBase);
    const sample = random();
    if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
      throw new RangeError("The random-number function must return a value in [0, 1).");
    }
    const base = candidates[Math.floor(sample * candidates.length)];
    const halfTurn = base.endsWith("2");
    const token = halfTurn || random() < 0.5 ? base : base + "'";
    result.push(token);
    previousBase = base;
  }
  return result;
}
