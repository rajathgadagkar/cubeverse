const OUTER_FACES = Object.freeze([
  Object.freeze({ negative: "L", positive: "R" }),
  Object.freeze({ negative: "D", positive: "U" }),
  Object.freeze({ negative: "B", positive: "F" }),
]);
const SLICE_FACES = Object.freeze(["M", "E", "S"]);

// Sign of an unprimed quarter turn around the engine's positive local axis.
// M and E follow +axis; S follows -axis in standard cube notation.
const SLICE_DIRECTIONS = Object.freeze([1, 1, -1]);

/**
 * Resolve a layer drag into standard cube notation.
 * coordinate is the selected layer coordinate in {-1, 0, 1}; signedDirection
 * is a right-handed rotation around the positive local cut axis.
 */
export function resolveCubeLayerDragToken(axisIndex, coordinate, signedDirection) {
  if (!Number.isInteger(axisIndex) || axisIndex < 0 || axisIndex > 2) {
    throw new RangeError("A cube turn axis must be 0, 1 or 2.");
  }
  if (![-1, 0, 1].includes(coordinate)) {
    throw new RangeError("A cube layer coordinate must be -1, 0 or 1.");
  }
  if (!Number.isFinite(signedDirection) || signedDirection === 0) return null;

  let face;
  let unprimedDirection;
  if (coordinate === 0) {
    face = SLICE_FACES[axisIndex];
    unprimedDirection = SLICE_DIRECTIONS[axisIndex];
  } else {
    const side = Math.sign(coordinate);
    face = side > 0 ? OUTER_FACES[axisIndex].positive : OUTER_FACES[axisIndex].negative;
    unprimedDirection = -side;
  }
  return face + (Math.sign(signedDirection) !== unprimedDirection ? "'" : "");
}
