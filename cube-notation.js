const FACES = {
  R: { axis: 0, side: 1 }, L: { axis: 0, side: -1 },
  U: { axis: 1, side: 1 }, D: { axis: 1, side: -1 },
  F: { axis: 2, side: 1 }, B: { axis: 2, side: -1 },
  M: { axis: 0, side: 0, slice: true, direction: 1 },
  E: { axis: 1, side: 0, slice: true, direction: 1 },
  S: { axis: 2, side: 0, slice: true, direction: -1 },
};
const AXIS_NAMES = ["x", "y", "z"];

function randomIndex(length, random) {
  if (typeof random !== "function") throw new TypeError("A random-number function is required.");
  if (!Number.isInteger(length) || length < 1) throw new RangeError("A non-empty choice set is required.");
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError("The random-number function must return a finite value in [0, 1).");
  }
  return Math.floor(value * length);
}

function randomChoice(values, random) {
  return values[randomIndex(values.length, random)];
}

export function parseCubeMove(token, size) {
  if (!Number.isInteger(size) || size < 2 || size > 20) {
    throw new RangeError("Cube size must be an integer from 2 through 20.");
  }
  const match = /^(\d+)?([URFDLBMESurfdlb])([wW]?)(2|')?$/.exec(String(token).trim());
  if (!match) throw new SyntaxError("Unsupported cube move: " + token);

  const prefix = match[1] ? Number(match[1]) : null;
  const rawFace = match[2];
  const face = rawFace.toUpperCase();
  const hasWideSuffix = Boolean(match[3]);
  const suffix = match[4] || "";
  const faceData = FACES[face];
  if (!faceData) throw new SyntaxError("Unsupported cube face: " + face);

  const isLowercaseWide = rawFace !== face && "URFDLB".includes(face);
  const isWide = hasWideSuffix || isLowercaseWide;
  const axis = faceData.axis;
  let layers = [];
  let clockwiseSign = faceData.direction ?? -faceData.side;

  if (faceData.slice) {
    if (prefix !== null || hasWideSuffix || size % 2 === 0) {
      throw new SyntaxError(face + " slice moves are supported only on odd-sized cubes without a prefix.");
    }
    layers = [Math.floor((size - 1) / 2)];
  } else {
    const depth = prefix ?? 1;
    if (!Number.isInteger(depth) || depth < 1 || depth > size) {
      throw new SyntaxError("Layer depth must be between 1 and " + size + ".");
    }
    if (isWide) {
      const width = prefix ?? 2;
      if (width < 1 || width > size) throw new SyntaxError("Wide move width must be between 1 and " + size + ".");
      layers = faceData.side > 0
        ? Array.from({ length: width }, (_, i) => size - 1 - i)
        : Array.from({ length: width }, (_, i) => i);
    } else if (prefix !== null) {
      layers = [faceData.side > 0 ? size - depth : depth - 1];
    } else {
      layers = [faceData.side > 0 ? size - 1 : 0];
    }
  }

  if (suffix === "'") clockwiseSign *= -1;
  return {
    token: String(token).trim(),
    face,
    axis,
    axisName: AXIS_NAMES[axis],
    layers,
    quarterTurns: suffix === "2" ? clockwiseSign * 2 : clockwiseSign,
    wide: isWide,
    slice: Boolean(faceData.slice),
  };
}

export function parseCubeAlgorithm(algorithm, size) {
  const source = Array.isArray(algorithm) ? algorithm.join(" ") : String(algorithm ?? "");
  const tokens = source.trim().split(/\s+/).filter(Boolean);
  return tokens.map((token) => {
    parseCubeMove(token, size);
    return token;
  });
}

export function invertCubeMove(token) {
  const match = /^(.*?)(2|')?$/.exec(String(token).trim());
  if (!match || !match[1]) throw new SyntaxError("Cannot invert move: " + token);
  const base = match[1];
  const suffix = match[2] || "";
  if (suffix === "2") return base + "2";
  return suffix === "'" ? base : base + "'";
}

export function invertCubeAlgorithm(tokens) {
  return [...tokens].reverse().map(invertCubeMove);
}

export function generateRandomMoveScramble(size, random = Math.random) {
  if (!Number.isInteger(size) || size < 2 || size > 20) {
    throw new RangeError("Cube size must be an integer from 2 through 20.");
  }
  if (typeof random !== "function") throw new TypeError("A random-number function is required.");

  const length = size === 2 ? 11 : size === 3 ? 25 : Math.min(160, 20 + size * 4);
  const facesByAxis = [["R", "L"], ["U", "D"], ["F", "B"]];
  const moves = [];
  let previousAxis = -1;

  for (let index = 0; index < length; index += 1) {
    const availableAxes = [0, 1, 2].filter((axis) => axis !== previousAxis);
    const axis = randomChoice(availableAxes, random);
    const face = randomChoice(facesByAxis[axis], random);
    const suffix = randomChoice(["", "'", "2"], random);
    let base = face;

    if (size >= 8) {
      // Larger cubes need a mixture of outer, individual inner and wide-layer turns.
      const kind = randomIndex(100, random);
      const maximumDepth = Math.floor(size / 2);
      const maximumWide = Math.min(6, maximumDepth);

      if (kind < 34) {
        base = face;
      } else if (kind < 68) {
        const depth = 2 + randomIndex(maximumDepth - 1, random);
        base = depth + face;
      } else {
        const width = 2 + randomIndex(maximumWide - 1, random);
        base = width === 2 ? face + "w" : width + face + "w";
      }
    } else if (size >= 4) {
      const maximumWidth = Math.min(4, Math.max(1, Math.floor(size / 2)));
      const width = 1 + randomIndex(maximumWidth, random);
      base = width === 1 ? face : (width === 2 ? face + "w" : width + face + "w");
    }

    const token = base + suffix;
    parseCubeMove(token, size);
    moves.push(token);
    previousAxis = axis;
  }
  return moves;
}

export function parseCuboidMove(token, dimensions) {
  if (!Array.isArray(dimensions) || dimensions.length !== 3 ||
      dimensions.some((dimension) => !Number.isInteger(dimension) || dimension < 2 || dimension > 20)) {
    throw new RangeError("Cuboid dimensions must be three integers from 2 through 20.");
  }
  const match = /^(\d+)?([URFDLB])([wW]?)(2|')?$/.exec(String(token).trim());
  if (!match) throw new SyntaxError("Unsupported cuboid move: " + token);
  if (match[1] || match[3]) {
    throw new SyntaxError("This cuboid engine currently supports outer-layer turns only.");
  }
  const face = match[2];
  const suffix = match[4] || "";
  const axis = FACES[face].axis;
  const crossAxes = [0, 1, 2].filter((candidate) => candidate !== axis);
  const crossSectionIsSquare = dimensions[crossAxes[0]] === dimensions[crossAxes[1]];
  const spec = parseCubeMove(token, dimensions[axis]);

  if (Math.abs(spec.quarterTurns) % 2 === 1 && !crossSectionIsSquare) {
    throw new SyntaxError(
      face + " quarter turns are not legal on a " + dimensions.join("×") +
      " cuboid because the cross-section is rectangular. Use " + face + "2."
    );
  }
  return { ...spec, token: String(token).trim(), cuboid: true };
}

export function parseCuboidAlgorithm(algorithm, dimensions) {
  const source = Array.isArray(algorithm) ? algorithm.join(" ") : String(algorithm ?? "");
  const tokens = source.trim().split(/\s+/).filter(Boolean);
  return tokens.map((token) => {
    parseCuboidMove(token, dimensions);
    return token;
  });
}

export function generateRandomCuboidScramble(dimensions, random = Math.random) {
  if (!Array.isArray(dimensions) || dimensions.length !== 3 ||
      dimensions.some((dimension) => !Number.isInteger(dimension) || dimension < 2 || dimension > 20)) {
    throw new RangeError("Cuboid dimensions must be three integers from 2 through 20.");
  }
  if (typeof random !== "function") throw new TypeError("A random-number function is required.");

  const faces = ["R", "L", "U", "D", "F", "B"];
  const movesByAxis = [[], [], []];
  for (const face of faces) {
    for (const suffix of ["", "'", "2"]) {
      try {
        const move = face + suffix;
        const spec = parseCuboidMove(move, dimensions);
        movesByAxis[spec.axis].push(move);
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        // A quarter turn around a rectangular cross-section is not legal.
      }
    }
  }

  if (movesByAxis.some((moves) => moves.length === 0)) {
    throw new Error("The selected cuboid has an axis without any legal turns.");
  }

  const length = Math.max(24, dimensions.reduce((sum, dimension) => sum + dimension, 0) * 6);
  const result = [];
  let previousAxis = -1;

  for (let index = 0; index < length; index += 1) {
    const availableAxes = [0, 1, 2].filter((axis) => axis !== previousAxis);
    const axis = randomChoice(availableAxes, random);
    const move = randomChoice(movesByAxis[axis], random);
    parseCuboidMove(move, dimensions);
    result.push(move);
    previousAxis = axis;
  }
  return result;
}
