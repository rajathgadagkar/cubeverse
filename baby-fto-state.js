const MOVE_FACES = Object.freeze(["L", "R", "D", "B"]);
const MOVE_PATTERN = /^(BL|BR|[LRDUFB])('?)(?:)$/;

export function tokenizeBabyFTOAlgorithm(algorithm) {
  const source = Array.isArray(algorithm)
    ? algorithm.map((token) => String(token).trim()).filter(Boolean).join(" ")
    : String(algorithm ?? "").trim();
  if (!source) return [];
  const tokens = source.split(/\s+/);
  return tokens.map((token) => {
    const match = MOVE_PATTERN.exec(token.toUpperCase());
    if (!match) {
      throw new SyntaxError(
        "Baby FTO uses the eight face names U, F, L, R, B, BL, BR and D, with an optional prime.",
      );
    }
    return match[1] + match[2];
  });
}

export function parseBabyFTOAlgorithm(algorithm) {
  return tokenizeBabyFTOAlgorithm(algorithm);
}

export function invertBabyFTOMove(token) {
  const [move] = tokenizeBabyFTOAlgorithm([token]);
  return move.endsWith("'") ? move.slice(0, -1) : move + "'";
}

export function invertBabyFTOAlgorithm(algorithm) {
  return tokenizeBabyFTOAlgorithm(algorithm).reverse().map(invertBabyFTOMove);
}

export function generateBabyFTOPreliminaryScramble(random = Math.random, length = 24) {
  if (typeof random !== "function") throw new TypeError("A random-number function is required.");
  if (!Number.isInteger(length) || length < 5 || length > 80) {
    throw new RangeError("Baby FTO practice scrambles must contain 5–80 moves.");
  }
  const tokens = [];
  let previousFace = "";
  for (let index = 0; index < length; index += 1) {
    let face = MOVE_FACES[Math.floor(random() * MOVE_FACES.length)] || "L";
    if (face === previousFace) {
      face = MOVE_FACES[(MOVE_FACES.indexOf(face) + 1 + Math.floor(random() * 3)) % 4];
    }
    tokens.push(face + (random() < 0.5 ? "'" : ""));
    previousFace = face;
  }
  return tokens;
}

export function getBabyFTOMoveFaces() {
  return [...MOVE_FACES];
}
