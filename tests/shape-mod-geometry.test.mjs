import test from "node:test";
import assert from "node:assert/strict";
import { buildShapeModGeometry } from "../shape-mod-geometry.js";

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function polygonArea(face) {
  const vertices = face.vertices;
  const normal = face.normal;
  let areaVector = [0, 0, 0];
  for (let index = 0; index < vertices.length; index += 1) {
    const a = vertices[index];
    const b = vertices[(index + 1) % vertices.length];
    const product = cross(a, b);
    areaVector = areaVector.map((value, axis) => value + product[axis]);
  }
  return Math.abs(areaVector[0] * normal[0] + areaVector[1] * normal[1] + areaVector[2] * normal[2]) / 2;
}
function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

for (const variant of ["axis", "windmill", "fisher"]) {
  test(variant + " builds a complete, non-overlapping convex partition of a 3×3 shell", () => {
    const model = buildShapeModGeometry(variant);
    assert.ok(model.pieceCount >= 24 && model.pieceCount <= 27,
      "Expected 24–27 visible mechanism pieces, received " + model.pieceCount);
    assert.equal(new Set(model.pieces.map((piece) => piece.grid.join(","))).size, model.pieceCount);
    assert.ok(Math.abs(model.totalVolume - 27) < 1e-5,
      "Piece volumes must fill the 3×3×3 shell: " + model.totalVolume);

    for (const piece of model.pieces) {
      assert.ok(piece.vertices.length >= 4, "Every piece needs at least four vertices.");
      assert.ok(piece.faces.length >= 4, "Every piece needs at least four polygon faces.");
      for (const vertex of piece.vertices) {
        assert.ok(vertex.every((coordinate) => Math.abs(coordinate) <= 1.5 + 1e-6),
          "A solved-state vertex escaped the cubic shell.");
      }
    }
  });

  test(variant + " uses an orthonormal, right-handed cut frame", () => {
    const { basis } = buildShapeModGeometry(variant);
    for (const axis of basis) {
      assert.ok(Math.abs(dot(axis, axis) - 1) < 1e-8);
    }
    assert.ok(Math.abs(dot(basis[0], basis[1])) < 1e-8);
    assert.ok(Math.abs(dot(basis[0], basis[2])) < 1e-8);
    assert.ok(Math.abs(dot(basis[1], basis[2])) < 1e-8);
    const handed = cross(basis[0], basis[1]);
    assert.ok(dot(handed, basis[2]) > 0.999999);
  });
}

test("Axis Cube tilts all three turning axes", () => {
  const { basis } = buildShapeModGeometry("axis");
  for (const axis of basis) {
    const largest = Math.max(...axis.map(Math.abs));
    assert.ok(largest < 0.95, "Axis Cube must not retain an axis-aligned layer.");
  }
});

test("Windmill Cube preserves its vertical turning axis and tilts side axes", () => {
  const { basis } = buildShapeModGeometry("windmill");
  assert.deepEqual(basis[1], [0, 1, 0]);
  assert.ok(Math.abs(basis[0][1]) < 1e-10);
  assert.ok(Math.abs(basis[2][1]) < 1e-10);
  assert.ok(Math.abs(basis[0][2]) > 0.1);
  assert.ok(Math.abs(basis[2][0]) > 0.1);
});

test("Fisher Cube uses a 45-degree vertical turning frame", () => {
  const { basis } = buildShapeModGeometry("fisher");
  const expected = Math.SQRT1_2;
  assert.ok(Math.abs(basis[0][0] - expected) < 1e-8);
  assert.ok(Math.abs(basis[0][2] + expected) < 1e-8);
  assert.deepEqual(basis[1], [0, 1, 0]);
});

test("unknown shape-mod variants and invalid shell dimensions are rejected", () => {
  assert.throws(() => buildShapeModGeometry("ghost"), /Unsupported shape-mod/);
  assert.throws(() => buildShapeModGeometry("axis", 0), /positive finite/);
});


test("shape-mod shell surfaces are completely tiled by coloured stickers", () => {
  for (const variant of ["axis", "windmill", "fisher"]) {
    const model = buildShapeModGeometry(variant);
    for (const faceKey of ["px", "nx", "py", "ny", "pz", "nz"]) {
      const area = model.pieces.flatMap((piece) => piece.faces)
        .filter((face) => face.kind === "shell" && face.faceKey === faceKey)
        .reduce((sum, face) => sum + polygonArea(face), 0);
      assert.ok(Math.abs(area - 9) < 1e-5,
        variant + " " + faceKey + " sticker coverage should be 9 square units; got " + area);
      const patches = model.pieces.flatMap((piece) => piece.faces)
        .filter((face) => face.kind === "shell" && face.faceKey === faceKey).length;
      assert.ok(patches > 1,
        variant + " " + faceKey + " must be visibly split into separate piece stickers.");
    }
  }
});

test("shape-mod geometry scales proportionally for non-default shell sizes", () => {
  for (const variant of ["axis", "windmill", "fisher"]) {
    const model = buildShapeModGeometry(variant, 2);
    assert.ok(Math.abs(model.totalVolume - 64) < 1e-5,
      variant + " pieces should fill a 4×4×4 shell");
    for (const piece of model.pieces) {
      for (const vertex of piece.vertices) {
        assert.ok(vertex.every((coordinate) => Math.abs(coordinate) <= 2 + 1e-6));
      }
    }
  }
});
