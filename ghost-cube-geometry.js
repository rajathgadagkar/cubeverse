const EPSILON = 1e-8;

const SHELL_PLANES = [
  { normal: [1, 0, 0], offset: 1.5, face: "right" },
  { normal: [-1, 0, 0], offset: 1.5, face: "left" },
  { normal: [0, 1, 0], offset: 1.5, face: "top" },
  { normal: [0, -1, 0], offset: 1.5, face: "bottom" },
  { normal: [0, 0, 1], offset: 1.5, face: "front" },
  { normal: [0, 0, -1], offset: 1.5, face: "back" },
];

const INITIAL_LAYER_OFFSETS = Object.freeze({
  D: 90,
  E: 30,
  U: 45,
});
const GRID_BOUNDS = [-3, -0.5, 0.5, 3];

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
function normalize(vector) {
  const magnitude = Math.hypot(...vector);
  if (magnitude < EPSILON) throw new RangeError("Cannot normalize a zero-length vector.");
  return vector.map((value) => value / magnitude);
}
function intersectPlanes(first, second, third) {
  const bc = cross(second.normal, third.normal);
  const ca = cross(third.normal, first.normal);
  const ab = cross(first.normal, second.normal);
  const determinant = dot(first.normal, bc);
  if (Math.abs(determinant) < EPSILON) return null;
  const point = first.normal.map((_, index) =>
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
function buildCell(layer, layerAngle, xIndex, zIndex) {
  const radians = layerAngle * Math.PI / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const localX = [cosine, 0, -sine];
  const localZ = [sine, 0, cosine];
  const yCentre = layer - 1;
  const lowerY = yCentre - 0.5;
  const upperY = yCentre + 0.5;
  const planes = SHELL_PLANES.map((plane) => ({
    normal: plane.normal,
    offset: plane.offset,
    kind: "shell",
    face: plane.face,
  }));
  if (upperY < 1.5 - EPSILON) {
    planes.push({ normal: [0, 1, 0], offset: upperY, kind: "cut", face: null });
  }
  if (lowerY > -1.5 + EPSILON) {
    planes.push({ normal: [0, -1, 0], offset: -lowerY, kind: "cut", face: null });
  }

  const addGridPlanePair = (normal, index) => {
    const lower = GRID_BOUNDS[index];
    const upper = GRID_BOUNDS[index + 1];
    planes.push({ normal, offset: upper, kind: "cut", face: null });
    planes.push({
      normal: normal.map((value) => -value),
      offset: -lower,
      kind: "cut",
      face: null,
    });
  };
  addGridPlanePair(localX, xIndex);
  addGridPlanePair(localZ, zIndex);

  const candidates = [];
  for (let first = 0; first < planes.length - 2; first += 1) {
    for (let second = first + 1; second < planes.length - 1; second += 1) {
      for (let third = second + 1; third < planes.length; third += 1) {
        const point = intersectPlanes(planes[first], planes[second], planes[third]);
        if (!point) continue;
        if (planes.every((plane) => dot(plane.normal, point) <= plane.offset + 1e-7)) {
          candidates.push(point);
        }
      }
    }
  }

  const vertices = uniquePoints(candidates);
  if (vertices.length < 4) return null;
  const centroid = vertices.reduce(
    (sum, point) => addScaled(sum, point, 1 / vertices.length),
    [0, 0, 0],
  );
  const faces = [];
  for (const plane of planes) {
    const onPlane = vertices.filter((point) =>
      Math.abs(dot(plane.normal, point) - plane.offset) < 1e-6
    );
    const polygon = sortPolygon(onPlane, plane.normal);
    if (polygon.length >= 3) {
      faces.push({
        kind: plane.kind,
        face: plane.face,
        normal: [...plane.normal],
        vertices: polygon,
      });
    }
  }

  let volume = 0;
  for (const face of faces) {
    const [first, ...rest] = face.vertices;
    for (let index = 0; index < rest.length - 1; index += 1) {
      volume += dot(
        subtract(first, centroid),
        cross(subtract(rest[index], centroid), subtract(rest[index + 1], centroid)),
      ) / 6;
    }
  }

  return {
    layer,
    xIndex,
    zIndex,
    grid: [xIndex, layer, zIndex],
    centroid,
    vertices,
    faces,
    volume: Math.abs(volume),
    initialLayerAngle: layerAngle,
  };
}

/**
 * Builds a Ghost-style offset-layer prototype.
 *
 * Every one of the 27 pieces is the convex intersection of a horizontal
 * mechanism slice, two rotated in-slice grid cuts, and the visible cubic
 * envelope. Layer reference angles are explicit so the prototype can expose
 * the unusual U45 / E30,E60 / D90 setup moves without pretending these are
 * ordinary 90-degree cube turns.
 */
export function buildGhostCubeGeometry() {
  const pieces = [];
  const layers = [
    { key: "D", index: 0, angle: INITIAL_LAYER_OFFSETS.D },
    { key: "E", index: 1, angle: INITIAL_LAYER_OFFSETS.E },
    { key: "U", index: 2, angle: INITIAL_LAYER_OFFSETS.U },
  ];

  for (const layer of layers) {
    for (let xIndex = 0; xIndex < 3; xIndex += 1) {
      for (let zIndex = 0; zIndex < 3; zIndex += 1) {
        const piece = buildCell(layer.index, layer.angle, xIndex, zIndex);
        if (piece) pieces.push(piece);
      }
    }
  }

  return {
    pieceCount: pieces.length,
    pieces,
    layers,
    initialOffsets: { ...INITIAL_LAYER_OFFSETS },
    totalVolume: pieces.reduce((sum, piece) => sum + piece.volume, 0),
  };
}

export function getGhostCubeInitialOffsets() {
  return { ...INITIAL_LAYER_OFFSETS };
}
