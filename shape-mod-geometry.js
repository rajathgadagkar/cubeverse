const EPSILON = 1e-8;

const WORLD_FACES = [
  { key: "px", normal: [1, 0, 0], offset: 1.5, color: 0xe84149 },
  { key: "nx", normal: [-1, 0, 0], offset: 1.5, color: 0xf18b31 },
  { key: "py", normal: [0, 1, 0], offset: 1.5, color: 0xf4f5f0 },
  { key: "ny", normal: [0, -1, 0], offset: 1.5, color: 0xf5d12f },
  { key: "pz", normal: [0, 0, 1], offset: 1.5, color: 0x269b62 },
  { key: "nz", normal: [0, 0, -1], offset: 1.5, color: 0x286fbd },
];

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function subtract(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function addScaled(a, b, scale) {
  return [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale];
}
function length(vector) {
  return Math.hypot(vector[0], vector[1], vector[2]);
}
function normalize(vector) {
  const magnitude = length(vector);
  if (magnitude < EPSILON) throw new RangeError("Cannot normalize a zero-length vector.");
  return vector.map((component) => component / magnitude);
}

function basisFor(variant) {
  if (variant === "windmill" || variant === "fisher") {
    const angle = (variant === "fisher" ? 45 : 26.56505117707799) * Math.PI / 180;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    return [
      [cosine, 0, -sine],
      [0, 1, 0],
      [sine, 0, cosine],
    ];
  }
  if (variant === "axis") {
    // The Axis Cube's underlying 3×3 grid is tilted onto a body diagonal.
    const x = normalize([1, -1, 0]);
    const z = normalize([1, 1, 1]);
    const y = normalize(cross(z, x));
    return [x, y, z];
  }
  throw new RangeError("Unsupported shape-mod geometry: " + variant);
}

function layerBounds(shellHalf) {
  // Divide the mechanism frame into three equal bands. Scale the cut planes
  // with the outer shell so non-default geometry sizes remain a true partition.
  const third = shellHalf / 3;
  return [-Infinity, -third, third, Infinity];
}

function intersectPlanes(first, second, third) {
  const bc = cross(second.normal, third.normal);
  const ca = cross(third.normal, first.normal);
  const ab = cross(first.normal, second.normal);
  const determinant = dot(first.normal, bc);
  if (Math.abs(determinant) < EPSILON) return null;
  let point = first.normal.map((_, index) =>
    (first.offset * bc[index] + second.offset * ca[index] + third.offset * ab[index]) / determinant
  );
  return point.every(Number.isFinite) ? point : null;
}

function uniquePoints(points) {
  const unique = new Map();
  for (const point of points) {
    const key = point.map((value) => Math.round(value * 1e7)).join(":");
    if (!unique.has(key)) unique.set(key, point);
  }
  return [...unique.values()];
}

function sortPolygon(vertices, normal) {
  if (vertices.length < 3) return [];
  const centre = vertices.reduce((sum, point) => addScaled(sum, point, 1 / vertices.length), [0, 0, 0]);
  const reference = Math.abs(normal[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
  const u = normalize(cross(reference, normal));
  const v = normalize(cross(normal, u));
  return [...vertices].sort((left, right) => {
    const a = subtract(left, centre);
    const b = subtract(right, centre);
    return Math.atan2(dot(a, v), dot(a, u)) - Math.atan2(dot(b, v), dot(b, u));
  });
}

function makePlanes(basis, bounds, shellHalf, grid) {
  const planes = WORLD_FACES.map((face) => ({
    normal: face.normal,
    offset: shellHalf,
    kind: "shell",
    faceKey: face.key,
    color: face.color,
  }));
  for (let axis = 0; axis < 3; axis += 1) {
    const normal = basis[axis];
    const lower = bounds[axis][grid[axis]];
    const upper = bounds[axis][grid[axis] + 1];
    if (Number.isFinite(upper)) {
      planes.push({ normal, offset: upper, kind: "cut", faceKey: null, color: null });
    }
    if (Number.isFinite(lower)) {
      planes.push({
        normal: normal.map((value) => -value),
        offset: -lower,
        kind: "cut",
        faceKey: null,
        color: null,
      });
    }
  }
  return planes;
}

function buildPiece(basis, bounds, shellHalf, grid) {
  const planes = makePlanes(basis, bounds, shellHalf, grid);
  const candidates = [];
  for (let first = 0; first < planes.length - 2; first += 1) {
    for (let second = first + 1; second < planes.length - 1; second += 1) {
      for (let third = second + 1; third < planes.length; third += 1) {
        const point = intersectPlanes(planes[first], planes[second], planes[third]);
        if (!point) continue;
        if (planes.every((plane) => dot(plane.normal, point) <= plane.offset + 1e-6)) {
          candidates.push(point);
        }
      }
    }
  }
  const vertices = uniquePoints(candidates);
  if (vertices.length < 4) return null;

  const centre = vertices.reduce((sum, point) => addScaled(sum, point, 1 / vertices.length), [0, 0, 0]);
  const faces = [];
  for (const plane of planes) {
    const onPlane = vertices.filter((point) =>
      Math.abs(dot(plane.normal, point) - plane.offset) < 1e-6
    );
    const polygon = sortPolygon(onPlane, plane.normal);
    if (polygon.length >= 3) {
      faces.push({
        kind: plane.kind,
        faceKey: plane.faceKey,
        color: plane.color,
        normal: [...plane.normal],
        vertices: polygon,
      });
    }
  }

  return {
    grid: [...grid],
    gridPosition: grid.map((index) => index - 1),
    centroid: centre,
    vertices,
    faces,
  };
}

function volumeOfPiece(piece) {
  let signedVolume = 0;
  for (const face of piece.faces) {
    const [first, ...rest] = face.vertices;
    for (let index = 0; index < rest.length - 1; index += 1) {
      const a = subtract(first, piece.centroid);
      const b = subtract(rest[index], piece.centroid);
      const c = subtract(rest[index + 1], piece.centroid);
      signedVolume += dot(a, cross(b, c)) / 6;
    }
  }
  return Math.abs(signedVolume);
}

export function buildShapeModGeometry(variant, shellHalf = 1.5) {
  if (!Number.isFinite(shellHalf) || shellHalf <= 0) {
    throw new RangeError("The shell half-size must be a positive finite number.");
  }
  const basis = basisFor(variant);
  const bounds = basis.map(() => layerBounds(shellHalf));
  const pieces = [];

  for (let x = 0; x < 3; x += 1) {
    for (let y = 0; y < 3; y += 1) {
      for (let z = 0; z < 3; z += 1) {
        const piece = buildPiece(basis, bounds, shellHalf, [x, y, z]);
        if (piece) {
          piece.volume = volumeOfPiece(piece);
          pieces.push(piece);
        }
      }
    }
  }

  return {
    variant,
    shellHalf,
    basis,
    bounds,
    pieces,
    pieceCount: pieces.length,
    totalVolume: pieces.reduce((sum, piece) => sum + piece.volume, 0),
  };
}

export function getShapeModFaceColors() {
  return WORLD_FACES.map(({ key, color }) => ({ key, color }));
}
