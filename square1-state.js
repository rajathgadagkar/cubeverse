const CORNER_PIECES = new Set("ABCDEFGH");
const EDGE_PIECES = new Set("12345678");
const SOLVED_TOP = ["A", "1", "B", "2", "C", "3", "D", "4"];
const SOLVED_BOTTOM = ["5", "E", "6", "F", "7", "G", "8", "H"];
const MIN_TURN = -5;
const MAX_TURN = 6;
const PIECE_SYMBOLS = new Set([...CORNER_PIECES, ...EDGE_PIECES]);

export function square1PieceSize(piece) {
  if (CORNER_PIECES.has(piece)) return 2;
  if (EDGE_PIECES.has(piece)) return 1;
  throw new RangeError("Unknown Square-1 piece: " + piece);
}

export function createSolvedSquare1State() {
  return {
    top: [...SOLVED_TOP],
    bottom: [...SOLVED_BOTTOM],
    equatorFlipped: false,
  };
}

export function cloneSquare1State(state) {
  return {
    top: [...state.top],
    bottom: [...state.bottom],
    equatorFlipped: Boolean(state.equatorFlipped),
  };
}

export function getSquare1LayerUnits(layer) {
  return layer.reduce((total, piece) => total + square1PieceSize(piece), 0);
}

export function getSquare1LayerPieces(state, layerName) {
  if (!["top", "bottom"].includes(layerName)) {
    throw new RangeError("Square-1 layer must be 'top' or 'bottom'.");
  }
  const layer = state[layerName];
  let startUnit = 0;
  return layer.map((id) => {
    const size = square1PieceSize(id);
    const piece = { id, size, startUnit, endUnit: startUnit + size };
    startUnit += size;
    return piece;
  });
}

export function getSquare1CutIndex(layer, units = 6) {
  if (getSquare1LayerUnits(layer) !== 12) return -1;
  let accumulated = 0;
  for (let index = 0; index < layer.length; index += 1) {
    accumulated += square1PieceSize(layer[index]);
    if (accumulated === units) return index + 1;
    if (accumulated > units) return -1;
  }
  return units === 12 ? layer.length : -1;
}

export function isSquare1LayerSliceable(layer) {
  return getSquare1CutIndex(layer, 6) >= 0;
}

export function isSquare1SlashLegal(state) {
  return isSquare1LayerSliceable(state.top) && isSquare1LayerSliceable(state.bottom);
}

function validateTurnAmount(amount) {
  if (!Number.isInteger(amount) || amount < MIN_TURN || amount > MAX_TURN) {
    throw new RangeError("Square-1 turns must be integers from -5 through 6.");
  }
}

export function rotateSquare1Layer(layer, amount) {
  validateTurnAmount(amount);
  if (amount === 0) return [...layer];

  const next = [...layer];
  let remaining = Math.abs(amount);
  const moved = [];

  while (remaining > 0) {
    const piece = amount > 0 ? next[next.length - 1] : next[0];
    const size = square1PieceSize(piece);
    if (size > remaining) {
      throw new Error(
        "That Square-1 layer turn would split a piece. Stop on a piece boundary."
      );
    }
    remaining -= size;
    if (amount > 0) {
      moved.push(next.pop());
    } else {
      moved.push(next.shift());
    }
  }

  return amount > 0 ? [...moved.reverse(), ...next] : [...next, ...moved];
}

export function applySquare1Pair(state, topAmount, bottomAmount) {
  validateTurnAmount(topAmount);
  validateTurnAmount(bottomAmount);
  if (topAmount === 0 && bottomAmount === 0) {
    throw new SyntaxError("A Square-1 layer-turn pair cannot be (0,0).");
  }

  // Work transactionally: if either layer turn is illegal, neither is applied.
  const next = cloneSquare1State(state);
  next.top = rotateSquare1Layer(next.top, topAmount);
  next.bottom = rotateSquare1Layer(next.bottom, bottomAmount);
  return next;
}

export function applySquare1Slash(state) {
  if (!isSquare1SlashLegal(state)) {
    throw new Error("Slash is blocked: both layers need a piece boundary at the six-unit cut.");
  }

  const next = cloneSquare1State(state);
  const topSplit = getSquare1CutIndex(next.top, 6);
  const bottomSplit = getSquare1CutIndex(next.bottom, 6);
  const topLeft = next.top.slice(0, topSplit);
  const topRight = next.top.slice(topSplit);
  const bottomLeft = next.bottom.slice(0, bottomSplit);
  const bottomRight = next.bottom.slice(bottomSplit);

  next.top = [...topLeft, ...bottomRight];
  next.bottom = [...bottomLeft, ...topRight];
  next.equatorFlipped = !next.equatorFlipped;
  return next;
}

export function applySquare1Move(state, token) {
  if (token === "/") return applySquare1Slash(state);
  const match = /^\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)$/.exec(String(token));
  if (!match) throw new SyntaxError("Unsupported Square-1 move: " + token);
  return applySquare1Pair(state, Number(match[1]), Number(match[2]));
}

export function tokenizeSquare1Algorithm(algorithm) {
  if (Array.isArray(algorithm)) {
    return algorithm.map((token) => String(token).trim()).filter(Boolean);
  }

  const source = String(algorithm ?? "").trim();
  if (!source) return [];
  const tokens = [];
  const matcher = /\(\s*-?\d+\s*,\s*-?\d+\s*\)|\//g;
  let offset = 0;
  let match;
  while ((match = matcher.exec(source)) !== null) {
    const gap = source.slice(offset, match.index);
    if (gap.trim()) throw new SyntaxError("Invalid Square-1 notation near: " + gap.trim());
    tokens.push(match[0].replace(/\s+/g, ""));
    offset = matcher.lastIndex;
  }
  if (source.slice(offset).trim()) {
    throw new SyntaxError("Invalid Square-1 notation near: " + source.slice(offset).trim());
  }
  return tokens;
}

export function parseSquare1Algorithm(algorithm, initialState = null) {
  const tokens = tokenizeSquare1Algorithm(algorithm);
  let state = initialState ? cloneSquare1State(initialState) : createSolvedSquare1State();
  for (const token of tokens) state = applySquare1Move(state, token);
  return tokens;
}

export function applySquare1Algorithm(initialState, algorithm) {
  const tokens = tokenizeSquare1Algorithm(algorithm);
  let state = cloneSquare1State(initialState);
  for (const token of tokens) state = applySquare1Move(state, token);
  return state;
}

export function invertSquare1Algorithm(algorithm) {
  const tokens = tokenizeSquare1Algorithm(algorithm);
  return [...tokens].reverse().map((token) => {
    if (token === "/") return "/";
    const match = /^\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)$/.exec(token);
    if (!match) throw new SyntaxError("Unsupported Square-1 move: " + token);
    const inverseAmount = (amount) => {
      let value = -Number(amount);
      while (value < -5) value += 12;
      while (value > 6) value -= 12;
      return value;
    };
    return "(" + inverseAmount(match[1]) + "," + inverseAmount(match[2]) + ")";
  });
}

export function isSquare1CubeShape(state) {
  if (state.equatorFlipped) return false;
  const alternating = (layer) => {
    if (layer.length !== 8 || getSquare1LayerUnits(layer) !== 12) return false;
    if (layer.filter((piece) => CORNER_PIECES.has(piece)).length !== 4) return false;
    if (layer.filter((piece) => EDGE_PIECES.has(piece)).length !== 4) return false;
    return layer.every((piece, index) =>
      CORNER_PIECES.has(piece) !== CORNER_PIECES.has(layer[(index + 1) % layer.length])
    );
  };
  return alternating(state.top) && alternating(state.bottom);
}

export function getSquare1ShapeStatus(state) {
  return {
    topPieceCount: state.top.length,
    bottomPieceCount: state.bottom.length,
    slashLegal: isSquare1SlashLegal(state),
    cubeShape: isSquare1CubeShape(state),
    equatorFlipped: Boolean(state.equatorFlipped),
    topUnits: getSquare1LayerUnits(state.top),
    bottomUnits: getSquare1LayerUnits(state.bottom),
  };
}

export function getSquare1AvailableMoves(state) {
  const moves = [];
  for (let amount = MIN_TURN; amount <= MAX_TURN; amount += 1) {
    if (amount === 0) continue;
    const tokenTop = "(" + amount + ",0)";
    const tokenBottom = "(0," + amount + ")";
    try {
      applySquare1Move(state, tokenTop);
      moves.push(tokenTop);
    } catch {
      // The turn must stop on a complete piece boundary.
    }
    try {
      applySquare1Move(state, tokenBottom);
      moves.push(tokenBottom);
    } catch {
      // The turn must stop on a complete piece boundary.
    }
  }
  if (isSquare1SlashLegal(state)) moves.push("/");
  return moves;
}

function legalTurnAmounts(layer) {
  const candidates = [];
  for (let amount = MIN_TURN; amount <= MAX_TURN; amount += 1) {
    if (amount === 0) {
      candidates.push(0);
      continue;
    }
    try {
      rotateSquare1Layer(layer, amount);
      candidates.push(amount);
    } catch {
      // A legal turn must land on a complete piece boundary.
    }
  }
  return candidates;
}

export function generateSquare1Scramble(slashCount = 18, random = Math.random, initialState = null) {
  if (!Number.isInteger(slashCount) || slashCount < 1 || slashCount > 60) {
    throw new RangeError("Square-1 scramble length must be between 1 and 60 slash moves.");
  }
  if (typeof random !== "function") throw new TypeError("A random-number function is required.");

  let state = initialState ? cloneSquare1State(initialState) : createSolvedSquare1State();
  const tokens = [];
  let previousPair = null;

  for (let step = 0; step < slashCount; step += 1) {
    const topTurns = legalTurnAmounts(state.top);
    const bottomTurns = legalTurnAmounts(state.bottom);
    const candidates = [];
    const allCandidates = [];

    for (const top of topTurns) {
      for (const bottom of bottomTurns) {
        if (top === 0 && bottom === 0) continue;
        try {
          const turned = applySquare1Pair(state, top, bottom);
          if (!isSquare1SlashLegal(turned)) continue;
          const pair = "(" + top + "," + bottom + ")";
          const candidate = { pair, state: applySquare1Slash(turned) };
          allCandidates.push(candidate);
          if (previousPair && pair === "(" + -previousPair[0] + "," + -previousPair[1] + ")") continue;
          candidates.push(candidate);
        } catch {
          // Keep only legal piece-boundary turns that admit a slash.
        }
      }
    }

    if (!candidates.length && allCandidates.length) candidates.push(...allCandidates);
    if (!candidates.length) {
      throw new Error("No legal Square-1 turn-and-slash sequence was found from this state.");
    }
    const sample = Math.max(0, Math.min(candidates.length - 1, Math.floor(random() * candidates.length)));
    const chosen = candidates[sample];
    tokens.push(chosen.pair, "/");
    previousPair = chosen.pair.slice(1, -1).split(",").map(Number);
    state = chosen.state;
  }

  return tokens;
}

export function validateSquare1State(state) {
  if (!state || !Array.isArray(state.top) || !Array.isArray(state.bottom)) {
    throw new TypeError("A Square-1 state must contain top and bottom piece arrays.");
  }
  if (getSquare1LayerUnits(state.top) !== 12 || getSquare1LayerUnits(state.bottom) !== 12) {
    throw new RangeError("Each Square-1 layer must contain exactly twelve 30-degree units.");
  }
  const allPieces = [...state.top, ...state.bottom];
  if (allPieces.length !== 16 || allPieces.some((piece) => !PIECE_SYMBOLS.has(piece)) ||
      new Set(allPieces).size !== 16) {
    throw new RangeError("A Square-1 state must contain each of its sixteen pieces exactly once.");
  }
  return true;
}
