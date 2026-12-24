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
  createTouchCameraController,
  normalizeCameraSensitivity,
  releasePointerCaptureSafely,
  getDragPixelsPerQuarterTurn,
  dragTurnProgress,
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


test("camera sensitivity is clamped and scales orbit drag predictably", () => {
  assert.equal(normalizeCameraSensitivity(0.1), 0.5);
  assert.equal(normalizeCameraSensitivity(1.5), 1.5);
  assert.equal(normalizeCameraSensitivity(9), 2);
  assert.equal(normalizeCameraSensitivity("invalid"), 1);
  const normal = orbitCameraFromDrag({ longitude: 20, latitude: 10 }, 10, 10, 1);
  const fast = orbitCameraFromDrag({ longitude: 20, latitude: 10 }, 10, 10, 2);
  assert.equal(normal.longitude, 15.5);
  assert.equal(fast.longitude, 11);
  assert.equal(normal.latitude, 14);
  assert.equal(fast.latitude, 18);
});

test("face-turn drag distance scales with viewer size and current zoom", () => {
  const normal = getDragPixelsPerQuarterTurn(400, 8, 8);
  const zoomedIn = getDragPixelsPerQuarterTurn(400, 8, 4);
  const zoomedOut = getDragPixelsPerQuarterTurn(400, 8, 16);
  assert.equal(normal, 88);
  assert.ok(zoomedIn > normal);
  assert.ok(zoomedOut < normal);
  assert.equal(getDragPixelsPerQuarterTurn(0, 0, 0), 88);
  assert.equal(dragTurnProgress(44, 88), 0.5);
  assert.equal(dragTurnProgress(-120, 88), 1);
  assert.equal(dragTurnProgress(10, 0), 0);
});

test("pointer capture release is safe when the browser has already released the pointer", () => {
  const released = [];
  const target = {
    held: new Set([7]),
    hasPointerCapture(id) { return this.held.has(id); },
    releasePointerCapture(id) { released.push(id); this.held.delete(id); },
  };
  assert.equal(releasePointerCaptureSafely(target, 7), true);
  assert.deepEqual(released, [7]);
  assert.equal(releasePointerCaptureSafely(target, 7), false);
  assert.deepEqual(released, [7]);
  assert.equal(releasePointerCaptureSafely(target, 8), false);
});

test("custom renderer pinch zoom cancels a pending turn and transitions to one-finger orbit", () => {
  class PointerTarget extends EventTarget {
    constructor() {
      super();
      this.dataset = {};
      this.captured = new Set();
    }
    setPointerCapture(id) { this.captured.add(id); }
    releasePointerCapture(id) { this.captured.delete(id); }
  }
  const target = new PointerTarget();
  const observed = { cancelled: 0, orbit: [], sampled: [], released: 0, stopped: 0 };
  let distance = 8;
  const inertia = {
    sample(dx, dy, elapsed, sensitivity) {
      observed.sampled.push({ dx, dy, elapsed, sensitivity });
    },
    release() { observed.released += 1; },
    stop() { observed.stopped += 1; },
  };
  const controller = createTouchCameraController(target, {
    diagnosticsElement: target,
    getDistance: () => distance,
    setDistance: (next) => { distance = next; },
    getDistanceLimits: () => ({ min: 4, max: 12 }),
    getSensitivity: () => 1.4,
    inertia,
    cancelActiveGesture: () => { observed.cancelled += 1; },
    onOrbit: (dx, dy, sensitivity) => observed.orbit.push({ dx, dy, sensitivity }),
  });
  const dispatch = (type, pointerId, x, y) => {
    const event = new Event(type, { cancelable: true });
    for (const [key, value] of Object.entries({
      pointerType: "touch",
      pointerId,
      clientX: x,
      clientY: y,
    })) Object.defineProperty(event, key, { value });
    target.dispatchEvent(event);
    return event;
  };

  const firstDown = dispatch("pointerdown", 1, 100, 100);
  assert.equal(firstDown.defaultPrevented, false); // One finger stays with the puzzle renderer.
  dispatch("pointerdown", 2, 200, 100);
  assert.equal(observed.cancelled, 1);
  assert.equal(target.dataset.touchGesture, "pinch");
  dispatch("pointermove", 2, 270, 110);
  dispatch("pointermove", 1, 90, 120);
  assert.ok(distance < 8 && distance >= 4);
  assert.ok(Number(target.dataset.touchPinchMoves) >= 2);
  assert.ok(observed.orbit.length >= 2);
  assert.ok(observed.orbit.every((sample) => sample.sensitivity === 1.4));

  dispatch("lostpointercapture", 2, 270, 110);
  assert.equal(target.dataset.touchGesture, "orbit",
    "losing one captured pinch pointer must preserve the remaining one-finger orbit");
  dispatch("pointermove", 1, 120, 145);
  dispatch("pointerup", 1, 120, 145);
  assert.equal(target.dataset.touchGesture, undefined);
  assert.equal(observed.released, 1);
  assert.ok(observed.sampled.length >= 2);
  assert.ok(observed.sampled.every((sample) => sample.sensitivity === 1.4));
  controller.dispose();
  assert.equal(target.captured.size, 0);
});

test("custom renderer touch controls can pinch repeatedly and release all captured pointers", () => {
  class PointerTarget extends EventTarget {
    constructor() {
      super();
      this.dataset = {};
      this.captured = new Set();
    }
    setPointerCapture(id) { this.captured.add(id); }
    releasePointerCapture(id) { this.captured.delete(id); }
  }
  const target = new PointerTarget();
  const observed = { cancelled: 0, orbit: [], released: 0, stopped: 0 };
  let distance = 8;
  const inertia = {
    sample(dx, dy, elapsed, sensitivity) {
      observed.orbit.push({ dx, dy, elapsed, sensitivity });
    },
    release() { observed.released += 1; },
    stop() { observed.stopped += 1; },
  };
  const controller = createTouchCameraController(target, {
    getDistance: () => distance,
    setDistance: (next) => { distance = next; },
    getDistanceLimits: () => ({ min: 4, max: 12 }),
    inertia,
    cancelActiveGesture: () => { observed.cancelled += 1; },
    onOrbit: (dx, dy, sensitivity) => observed.orbit.push({ dx, dy, sensitivity }),
  });
  const dispatch = (type, pointerId, x, y) => {
    const event = new Event(type, { cancelable: true });
    for (const [key, value] of Object.entries({
      pointerType: "touch",
      pointerId,
      clientX: x,
      clientY: y,
    })) Object.defineProperty(event, key, { value });
    target.dispatchEvent(event);
    return event;
  };

  dispatch("pointerdown", 1, 20, 20);
  dispatch("pointerdown", 2, 100, 20);
  assert.equal(target.dataset.touchGesture, "pinch");
  dispatch("pointermove", 2, 130, 20);
  const afterFirstPinch = distance;
  assert.ok(afterFirstPinch < 8);
  dispatch("pointerup", 2, 130, 20);
  assert.equal(target.dataset.touchGesture, "orbit");

  dispatch("pointermove", 1, 30, 30);
  const beforeSecondPinch = distance;
  dispatch("pointerdown", 3, 140, 30);
  assert.equal(target.dataset.touchGesture, "pinch",
    "a second finger should restart pinch after the one-finger orbit transition");
  assert.equal(observed.cancelled, 1,
    "the pending puzzle gesture should be cancelled only when the first pinch begins");
  assert.ok(target.captured.has(1) && target.captured.has(3));
  dispatch("pointermove", 3, 190, 30);
  assert.ok(distance < beforeSecondPinch);
  dispatch("pointerup", 3, 190, 30);
  assert.equal(target.dataset.touchGesture, "orbit");
  dispatch("pointerup", 1, 30, 30);
  assert.equal(target.dataset.touchGesture, undefined);
  assert.equal(observed.released, 1);
  assert.ok(observed.orbit.length >= 4);
  assert.equal(target.captured.size, 0);

  // Disposing during an active pinch must also release pointer capture.
  dispatch("pointerdown", 4, 20, 20);
  dispatch("pointerdown", 5, 100, 20);
  assert.ok(target.captured.has(4) && target.captured.has(5));
  controller.dispose();
  assert.equal(target.captured.size, 0);
  assert.equal(target.dataset.touchGesture, undefined);
});

test("custom renderer pinch zoom respects each renderer's own camera limits", () => {
  assert.equal(zoomCameraFromPinch(20, 100, 400, { min: 4.5, max: 13 }), 5);
  assert.equal(zoomCameraFromPinch(20, 100, 800, { min: 4.5, max: 13 }), 4.5);
  assert.equal(zoomCameraFromPinch(8, 100, 20, { min: 4.5, max: 13 }), 13);
});
