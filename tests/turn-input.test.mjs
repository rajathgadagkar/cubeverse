import test from "node:test";
import assert from "node:assert/strict";
import { resolveCubeLayerDragToken } from "../turn-input.js";

test("outer layer drag direction maps to the correct face and prime for every axis", () => {
  const faces = [
    { positive: ["R", "R'"], negative: ["L", "L'"] },
    { positive: ["U", "U'"], negative: ["D", "D'"] },
    { positive: ["F", "F'"], negative: ["B", "B'"] },
  ];
  for (let axis = 0; axis < 3; axis += 1) {
    assert.equal(resolveCubeLayerDragToken(axis, 1, -1), faces[axis].positive[0]);
    assert.equal(resolveCubeLayerDragToken(axis, 1, 1), faces[axis].positive[1]);
    assert.equal(resolveCubeLayerDragToken(axis, -1, 1), faces[axis].negative[0]);
    assert.equal(resolveCubeLayerDragToken(axis, -1, -1), faces[axis].negative[1]);
  }
});

test("middle-slice direction follows canonical M/E/S notation", () => {
  assert.equal(resolveCubeLayerDragToken(0, 0, 1), "M");
  assert.equal(resolveCubeLayerDragToken(0, 0, -1), "M'");
  assert.equal(resolveCubeLayerDragToken(1, 0, 1), "E");
  assert.equal(resolveCubeLayerDragToken(1, 0, -1), "E'");
  assert.equal(resolveCubeLayerDragToken(2, 0, -1), "S");
  assert.equal(resolveCubeLayerDragToken(2, 0, 1), "S'");
});

test("zero tangential movement does not generate a turn", () => {
  assert.equal(resolveCubeLayerDragToken(0, 1, 0), null);
  assert.equal(resolveCubeLayerDragToken(2, 0, Number.NaN), null);
});

test("turn resolver rejects invalid axes and layer coordinates", () => {
  assert.throws(() => resolveCubeLayerDragToken(3, 0, 1), /axis must be 0, 1 or 2/);
  assert.throws(() => resolveCubeLayerDragToken(0, 2, 1), /coordinate must be -1, 0 or 1/);
});
