const MOVE_PATTERN = /^(\\d+)?([URFDLBMESxyzurfdlb])([wW]?)(2|')?$/;
const FACE_NAMES = {
  R: "right", L: "left", U: "top", D: "bottom", F: "front", B: "back",
};
const FACE_AXES = { R: "x", L: "x", U: "y", D: "y", F: "z", B: "z" };
const SLICE_NAMES = { M: "middle (between L and R)", E: "equatorial (between U and D)", S: "standing (between F and B)" };
const ROTATION_NAMES = { x: "whole-cube x rotation", y: "whole-cube y rotation", z: "whole-cube z rotation" };

function ordinal(value) {
  const number = Number(value);
  const mod100 = number % 100;
  if (mod100 >= 11 && mod100 <= 13) return number + "th";
  return number + ({ 1: "st", 2: "nd", 3: "rd" }[number % 10] || "th");
}

export function analyzeAlgorithm(input) {
  const source = String(input ?? "").trim();
  if (!source) throw new SyntaxError("Enter an algorithm to analyse.");

  const tokens = source.split(/\\s+/);
  const breakdown = tokens.map((token, index) => {
    const match = MOVE_PATTERN.exec(token);
    if (!match) throw new SyntaxError("Unsupported move token: " + token);

    const prefix = match[1] ? Number(match[1]) : null;
    const rawFace = match[2];
    const face = rawFace.toUpperCase();
    const suffix = match[4] || "";
    const isRotation = "XYZ".includes(face);
    const isSlice = "MES".includes(face);
    const isLowercaseWide = rawFace !== face && "URFDLB".includes(face);
    const isWide = Boolean(match[3]) || isLowercaseWide;

    if (isRotation && (prefix !== null || isWide)) {
      throw new SyntaxError("Whole-cube rotations cannot have a layer prefix or wide suffix: " + token);
    }
    if (isSlice && (prefix !== null || isWide)) {
      throw new SyntaxError("Slice moves cannot have a layer prefix or wide suffix: " + token);
    }
    if (prefix !== null && prefix < 1) {
      throw new SyntaxError("Layer prefixes must be positive: " + token);
    }

    const kind = isRotation ? "Rotation" : isSlice ? "Slice" : isWide ? "Wide" : "Face";
    const layer = isRotation
      ? ROTATION_NAMES[face.toLowerCase()]
      : isSlice
        ? SLICE_NAMES[face]
        : isWide
          ? (prefix ?? 2) + " layers from the " + FACE_NAMES[face] + " face"
          : prefix !== null
            ? ordinal(prefix) + " layer from the " + FACE_NAMES[face] + " face"
            : FACE_NAMES[face] + " outer layer";
    const direction = suffix === "2"
      ? "half turn"
      : suffix === "'"
        ? "counter-clockwise"
        : "clockwise";

    return {
      index: index + 1,
      token,
      face,
      axis: FACE_AXES[face] || (isSlice ? ({ M: "x", E: "y", S: "z" })[face] : face.toLowerCase()),
      kind,
      layer,
      direction,
      qtm: suffix === "2" ? 2 : 1,
      isRotation,
      isSlice,
      isWide,
    };
  });

  const faceCounts = Object.fromEntries(["R", "U", "F", "L", "D", "B"].map((face) => [
    face,
    breakdown.filter((move) => move.face === face && !move.isRotation && !move.isSlice).length,
  ]));

  return {
    source,
    breakdown,
    moveCount: breakdown.length,
    qtm: breakdown.reduce((sum, move) => sum + move.qtm, 0),
    layerTurns: breakdown.filter((move) => !move.isRotation).length,
    wideTurns: breakdown.filter((move) => move.isWide).length,
    sliceTurns: breakdown.filter((move) => move.isSlice).length,
    rotations: breakdown.filter((move) => move.isRotation).length,
    faceCounts,
  };
}

export function compareAlgorithmAnalyses(firstInput, secondInput) {
  const first = analyzeAlgorithm(firstInput);
  const second = analyzeAlgorithm(secondInput);
  return {
    first,
    second,
    delta: {
      moves: second.moveCount - first.moveCount,
      qtm: second.qtm - first.qtm,
      layerTurns: second.layerTurns - first.layerTurns,
    },
  };
}
