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
