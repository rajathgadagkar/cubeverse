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
  orbitVelocityFromDrag,
  advanceOrbitWithInertia,
  zoomCameraFromPinch,
  createOrbitInertiaDriver,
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


test("two-finger pinch zooms smoothly and remains within camera distance bounds", () => {
  assert.equal(zoomCameraFromPinch(6, 100, 150), 4);
  assert.equal(zoomCameraFromPinch(6, 100, 50), 12);
  assert.equal(zoomCameraFromPinch(6, 100, 300), 3);
  assert.equal(zoomCameraFromPinch(6, 0, 50), 6);
});

test("camera inertia estimates a bounded angular velocity from pointer samples", () => {
  const velocity = orbitVelocityFromDrag(
    { longitude: 0, latitude: 0 }, 20, 10, 20, { smoothing: 1 },
  );
  assert.equal(velocity.longitude, -450);
  assert.equal(velocity.latitude, 200);
  const bounded = orbitVelocityFromDrag(
    { longitude: 0, latitude: 0 }, 1000, 1000, 8, { smoothing: 1, maxSpeed: 720 },
  );
  assert.equal(bounded.longitude, -720);
  assert.equal(bounded.latitude, 720);
});

test("camera inertia decays exponentially and clamps elevation near the poles", () => {
  const start = { longitude: 350, latitude: 78 };
  const velocity = { longitude: 120, latitude: 1000 };
  const step = advanceOrbitWithInertia(start, velocity, 0.016);
  assert.ok(step.camera.longitude > 350 || step.camera.longitude < 5);
  assert.equal(step.camera.latitude, 80);
  assert.ok(Math.abs(step.velocity.longitude) < Math.abs(velocity.longitude));
  assert.ok(Math.abs(step.velocity.latitude) < Math.abs(velocity.latitude));
});

test("camera inertia integration is effectively frame-rate independent", () => {
  const start = { longitude: 30, latitude: 10 };
  const velocity = { longitude: 180, latitude: -90 };
  const single = advanceOrbitWithInertia(start, velocity, 0.032);
  const first = advanceOrbitWithInertia(start, velocity, 0.016);
  const second = advanceOrbitWithInertia(first.camera, first.velocity, 0.016);
  assert.ok(Math.abs(single.camera.longitude - second.camera.longitude) < 1e-8);
  assert.ok(Math.abs(single.camera.latitude - second.camera.latitude) < 1e-8);
  assert.ok(Math.abs(single.velocity.longitude - second.velocity.longitude) < 1e-8);
  assert.ok(Math.abs(single.velocity.latitude - second.velocity.latitude) < 1e-8);
});


test("shared inertia driver streams camera deltas and cancels its animation safely", () => {
  const originalRequest = globalThis.requestAnimationFrame;
  const originalCancel = globalThis.cancelAnimationFrame;
  let nextId = 1;
  const callbacks = new Map();
  const deltas = [];
  globalThis.requestAnimationFrame = (callback) => {
    const id = nextId++;
    callbacks.set(id, callback);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => callbacks.delete(id);
  try {
    const driver = createOrbitInertiaDriver((delta) => deltas.push(delta), {
      smoothing: 1,
      threshold: 1,
    });
    driver.sample(18, 8, 16);
    assert.equal(driver.release(), true);
    assert.equal(callbacks.size, 1);
    const [id, tick] = callbacks.entries().next().value;
    callbacks.delete(id);
    tick(performance.now() + 16);
    assert.equal(deltas.length, 1);
    assert.ok(deltas[0].longitude < 0);
    assert.ok(deltas[0].latitude > 0);
    assert.equal(callbacks.size, 1);
    driver.stop();
    assert.equal(callbacks.size, 0);
    driver.dispose();
    assert.equal(driver.release(), false);
  } finally {
    globalThis.requestAnimationFrame = originalRequest;
    globalThis.cancelAnimationFrame = originalCancel;
  }
});
