import test from "node:test";
import assert from "node:assert/strict";
import {
  dragProgressAlongTangent,
  dragRequestsInverse,
  hitTestTwistyTargets,
  raycastTwistyTargets,
  orbitCameraFromDrag,
  shouldOrbitOnDrag,
  zoomCameraFromWheel,
} from "../viewer-input.js";

test("cubing.js raycast hit-testing converts page coordinates to the correct view-local ray", () => {
  const seen = {};
  const raycaster = {
    setFromCamera(pointer, camera) { seen.pointer = pointer; seen.camera = camera; },
    intersectObjects(targets) { seen.targets = targets; return [{ distance: 2 }]; },
  };
  const camera = { id: "back-vantage" };
  const targets = [{ id: "legal-move-control" }];
  const rect = { left: 220, top: 40, width: 80, height: 80 };
  assert.equal(hitTestTwistyTargets(raycaster, targets, camera, 260, 60, rect), true);
  assert.deepEqual(seen.pointer, { x: 0, y: 0.5 });
  assert.equal(seen.camera, camera);
  assert.equal(seen.targets, targets);
});

test("cubing.js raycast hit-testing distinguishes transparent/background rays", () => {
  const raycaster = {
    setFromCamera() {},
    intersectObjects() { return []; },
  };
  assert.equal(
    hitTestTwistyTargets(raycaster, [{ id: "piece" }], {}, 15, 25,
      { left: 0, top: 0, width: 100, height: 100 }),
    false,
  );
  assert.equal(hitTestTwistyTargets(raycaster, [], {}, 15, 25,
    { left: 0, top: 0, width: 100, height: 100 }), null);
});


test("unconfirmed cubing.js drags orbit the camera instead of becoming inert turns", () => {
  assert.equal(shouldOrbitOnDrag(false), true, "a confirmed background ray should orbit");
  assert.equal(shouldOrbitOnDrag(null), true, "an unavailable hit-test should fall back to orbit");
  assert.equal(shouldOrbitOnDrag(undefined), true, "a missing hit result should fall back to orbit");
  assert.equal(shouldOrbitOnDrag(true), false, "a confirmed puzzle-surface drag must remain a turn gesture");
});

test("inverse drag direction is measured from the selected back-view pane", () => {
  const backVantage = { left: 220, top: 0, width: 80, height: 80 };
  const wholePlayer = { left: 0, top: 0, width: 300, height: 300 };
  const localDirection = dragRequestsInverse(240, 20, 240, 40, backVantage);
  const wholePlayerDirection = dragRequestsInverse(240, 20, 240, 40, wholePlayer);
  assert.equal(localDirection, true);
  assert.equal(wholePlayerDirection, false);
  assert.equal(dragRequestsInverse(240, 20, 240, 0, backVantage), false);
});

test("camera drag updates are reversible and keep latitude away from a pole", () => {
  const next = orbitCameraFromDrag({ longitude: 350, latitude: 78 }, 40, 30);
  assert.equal(next.longitude, 332);
  assert.equal(next.latitude, 80);
  const reverse = orbitCameraFromDrag(next, -40, -30);
  assert.equal(reverse.longitude, 350);
  assert.equal(reverse.latitude, 68);
});

test("wheel zoom is smooth, bounded and reversible", async () => {
  const { zoomCameraFromWheel } = await import("../viewer-input.js");
  const initial = 6;
  const zoomIn = zoomCameraFromWheel(initial, -120);
  const zoomOut = zoomCameraFromWheel(zoomIn, 120);
  assert.ok(zoomIn < initial);
  assert.ok(Math.abs(zoomOut - initial) < 1e-9);
  assert.equal(zoomCameraFromWheel(3.1, -1200), 3);
  assert.equal(zoomCameraFromWheel(11.9, 1200), 12);
});

test("polyhedral move previews project pointer travel onto the face-turn tangent", () => {
  const tangent = { x: 48, y: -12 };
  assert.ok(dragProgressAlongTangent(24, -6, tangent) > 0.49);
  assert.ok(dragProgressAlongTangent(-24, 6, tangent) < -0.49);
  assert.ok(Math.abs(dragProgressAlongTangent(3, 12, tangent)) < 0.01);
  assert.equal(dragProgressAlongTangent(20, 20, { x: 0, y: 0 }), 0);
});

test("cubing.js raycast returns the closest control target intersection for previews", () => {
  const seen = {};
  const first = { point: { x: 1, y: 2, z: 3 }, distance: 1 };
  const second = { point: { x: 4, y: 5, z: 6 }, distance: 2 };
  const raycaster = {
    setFromCamera(pointer, camera) { seen.pointer = pointer; seen.camera = camera; },
    intersectObjects(targets) { seen.targets = targets; return [first, second]; },
  };
  const camera = { id: "front-vantage" };
  const targets = [{ id: "face-control" }];
  const rect = { left: 10, top: 20, width: 100, height: 100 };
  assert.equal(raycastTwistyTargets(raycaster, targets, camera, 60, 70, rect), first);
  assert.deepEqual(seen.pointer, { x: 0, y: 0 });
  assert.equal(seen.targets, targets);
});
