import test from "node:test";
import assert from "node:assert/strict";
import { buildGhostCubeGeometry, getGhostCubeInitialOffsets } from "../ghost-cube-geometry.js";

test("Ghost Cube prototype constructs 27 clipped pieces across three horizontal layers", () => {
  const geometry = buildGhostCubeGeometry();
  assert.equal(geometry.pieceCount, 27);
  assert.deepEqual(
    geometry.layers.map((layer) => layer.key),
    ["D", "E", "U"],
  );
  for (const layer of geometry.layers) {
    assert.equal(geometry.pieces.filter((piece) => piece.layer === layer.index).length, 9);
  }
  assert.equal(new Set(geometry.pieces.map((piece) => piece.grid.join(","))).size, 27);
});

test("Ghost Cube offset-layer pieces partition the complete 3×3×3 envelope", () => {
  const geometry = buildGhostCubeGeometry();
  assert.ok(Math.abs(geometry.totalVolume - 27) < 1e-5,
    "The clipped pieces must fill the 3×3×3 envelope: " + geometry.totalVolume);

  for (const piece of geometry.pieces) {
    assert.ok(piece.vertices.length >= 4);
    assert.ok(piece.faces.length >= 5);
    assert.ok(piece.volume > 0);
    for (const vertex of piece.vertices) {
      assert.ok(vertex.every((coordinate) => Math.abs(coordinate) <= 1.5 + 1e-6),
        "A piece escaped the initial cubic silhouette.");
    }
  }
});

test("Ghost Cube layers start at the documented experimental reference offsets", () => {
  const geometry = buildGhostCubeGeometry();
  assert.deepEqual(getGhostCubeInitialOffsets(), { D: 90, E: 30, U: 45 });
  assert.deepEqual(
    geometry.layers.map((layer) => layer.angle),
    [90, 30, 45],
  );
});

test("different offset layers create distinct piece profiles", () => {
  const geometry = buildGhostCubeGeometry();
  const signatures = new Set(geometry.pieces.map((piece) =>
    piece.faces
      .filter((face) => face.kind === "shell")
      .map((face) => face.vertices.length)
      .sort((a, b) => a - b)
      .join(",")
  ));
  assert.ok(signatures.size >= 4, "Expected several distinct clipped face profiles.");
});


function vertexKey(point) {
  return point.map((value) => Math.round(value * 1e7)).join(",");
}

test("Ghost Cube clipped solids are closed, finite convex polyhedra with balanced layer volume", () => {
  const geometry = buildGhostCubeGeometry();
  const layerVolumes = new Map();

  for (const piece of geometry.pieces) {
    assert.ok(Number.isFinite(piece.volume) && piece.volume > 0);
    layerVolumes.set(piece.layer, (layerVolumes.get(piece.layer) || 0) + piece.volume);
    const edgeUse = new Map();

    for (const face of piece.faces) {
      assert.ok(face.vertices.length >= 3);
      const normalLength = Math.hypot(...face.normal);
      assert.ok(Math.abs(normalLength - 1) < 1e-7, "Face normals must be unit length.");
      const planeOffset = face.normal.reduce((sum, value, axis) =>
        sum + value * face.vertices[0][axis], 0);
      for (const vertex of face.vertices) {
        const offset = face.normal.reduce((sum, value, axis) => sum + value * vertex[axis], 0);
        assert.ok(Math.abs(offset - planeOffset) < 1e-6, "A face polygon must remain planar.");
      }

      for (let index = 0; index < face.vertices.length; index += 1) {
        const a = vertexKey(face.vertices[index]);
        const b = vertexKey(face.vertices[(index + 1) % face.vertices.length]);
        const edge = [a, b].sort().join("|");
        edgeUse.set(edge, (edgeUse.get(edge) || 0) + 1);
      }
    }

    for (const [edge, uses] of edgeUse) {
      assert.equal(uses, 2, "Every polyhedron edge must be shared by exactly two faces: " + edge);
    }
  }

  assert.equal(layerVolumes.size, 3);
  for (const [layer, volume] of layerVolumes) {
    assert.ok(Math.abs(volume - 9) < 1e-5,
      "Each one-unit mechanism layer must partition volume 9: layer " + layer + " = " + volume);
  }
});
