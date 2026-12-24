/**
 * Raycast against cubing.js's own legal-move control targets.
 *
 * Unlike reading a WebGL canvas, this works after the browser has presented
 * and discarded its drawing buffer. The exact same target meshes are used by
 * cubing.js when it resolves a native face press into a legal puzzle move.
 */
export function raycastTwistyTargets(raycaster, targets, camera, clientX, clientY, rect) {
  if (!raycaster || !Array.isArray(targets) || targets.length === 0 ||
      !camera || !rect || !rect.width || !rect.height) return null;
  const pointer = {
    x: ((clientX - rect.left) / rect.width) * 2 - 1,
    y: 1 - ((clientY - rect.top) / rect.height) * 2,
  };
  raycaster.setFromCamera(pointer, camera);
  return raycaster.intersectObjects(targets)[0] || false;
}

export function hitTestTwistyTargets(raycaster, targets, camera, clientX, clientY, rect) {
  const hit = raycastTwistyTargets(raycaster, targets, camera, clientX, clientY, rect);
  return hit === null ? null : hit !== false;
}

/**
 * Express pointer motion as a signed fraction of a complete projected turn.
 * `tangent` is the screen-space displacement for one full legal move.
 */
export function dragProgressAlongTangent(deltaX, deltaY, tangent) {
  if (!tangent || !Number.isFinite(tangent.x) || !Number.isFinite(tangent.y)) return 0;
  const lengthSquared = tangent.x * tangent.x + tangent.y * tangent.y;
  if (lengthSquared < 1e-8) return 0;
  return (deltaX * tangent.x + deltaY * tangent.y) / lengthSquared;
}

/**
 * Decide whether a drag belongs to the camera or a puzzle piece.
 *
 * Only a positive raycast hit is treated as a piece drag. A miss, unavailable
 * hit-test, or failed optional hit-test must not swallow a background orbit.
 * Clicks are handled separately, so this fallback does not disable click turns.
 */
export function shouldOrbitOnDrag(surfaceHit) {
  return surfaceHit !== true;
}

/** Returns cubing.js's rightClick flag for the drag around a specific vantage. */
export function dragRequestsInverse(startX, startY, endX, endY, rect) {
  const dx = endX - startX;
  const dy = endY - startY;
  const radialX = startX - (rect.left + rect.width / 2);
  const radialY = startY - (rect.top + rect.height / 2);
  const tangential = radialX * dy - radialY * dx;
  if (Math.abs(tangential) > 1e-4) return tangential < 0;
  return Math.abs(dx) >= Math.abs(dy) ? dx < 0 : dy > 0;
}

/**
 * Pixel distance for one quarter-turn. Larger viewers require a longer drag;
 * zooming in increases the drag distance in proportion to the visible puzzle.
 */
export function getDragPixelsPerQuarterTurn(viewportHeight, initialDistance, currentDistance) {
  const height = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 400;
  const initial = Number.isFinite(initialDistance) && initialDistance > 0 ? initialDistance : 1;
  const current = Number.isFinite(currentDistance) && currentDistance > 0 ? currentDistance : initial;
  const zoom = Math.max(0.55, Math.min(2.2, initial / current));
  return Math.max(height * 0.12, Math.min(height * 0.52, height * 0.22 * zoom));
}

/** Convert a projected pointer displacement into a bounded turn fraction. */
export function dragTurnProgress(distance, quarterTurnPixels) {
  if (!Number.isFinite(distance) || !Number.isFinite(quarterTurnPixels) ||
      quarterTurnPixels <= 0) return 0;
  return Math.max(0, Math.min(1, Math.abs(distance) / quarterTurnPixels));
}

export function normalizeCameraSensitivity(value) {
  const numeric = Number(value);
  return Math.max(0.5, Math.min(2, Number.isFinite(numeric) ? numeric : 1));
}

export function releasePointerCaptureSafely(target, pointerId) {
  if (!target || pointerId === undefined || pointerId === null ||
      typeof target.releasePointerCapture !== "function") return false;
  try {
    if (typeof target.hasPointerCapture === "function" &&
        !target.hasPointerCapture(pointerId)) return false;
    target.releasePointerCapture(pointerId);
    return true;
  } catch {
    // Pointer capture may already have been implicitly released by the browser.
    return false;
  }
}

export function orbitCameraFromDrag(current, deltaX, deltaY, sensitivity = 1) {
  const factor = normalizeCameraSensitivity(sensitivity);
  return {
    longitude: ((current.longitude - deltaX * 0.45 * factor) % 360 + 360) % 360,
    latitude: Math.max(-80, Math.min(80, current.latitude + deltaY * 0.4 * factor)),
  };
}

/** Convert a wheel delta into a bounded camera distance. */
export function zoomCameraFromWheel(currentDistance, deltaY) {
  const distance = Number.isFinite(currentDistance) ? currentDistance : 6;
  return Math.max(3, Math.min(12, distance * Math.exp(deltaY * 0.001)));
}


/**
 * Estimate camera angular velocity from the latest pointer sample.
 * Velocity is measured in degrees/second and smoothed to avoid a single
 * unusually short browser event interval creating a violent fling.
 */
export function orbitVelocityFromDrag(previous, deltaX, deltaY, elapsedMs, options = {}) {
  const dt = Math.max(8, Math.min(80, Number.isFinite(elapsedMs) ? elapsedMs : 16)) / 1000;
  const horizontalSensitivity = Number.isFinite(options.horizontalSensitivity)
    ? options.horizontalSensitivity : 0.45;
  const verticalSensitivity = Number.isFinite(options.verticalSensitivity)
    ? options.verticalSensitivity : 0.4;
  const smoothing = Math.max(0, Math.min(1,
    Number.isFinite(options.smoothing) ? options.smoothing : 0.42));
  const maxSpeed = Number.isFinite(options.maxSpeed) ? Math.max(1, options.maxSpeed) : 900;
  const clampSpeed = (value) => Math.max(-maxSpeed, Math.min(maxSpeed, value));
  const target = {
    longitude: clampSpeed(-deltaX * horizontalSensitivity / dt),
    latitude: clampSpeed(deltaY * verticalSensitivity / dt),
  };
  const current = previous || {};
  return {
    longitude: (Number.isFinite(current.longitude) ? current.longitude : 0) * (1 - smoothing) +
      target.longitude * smoothing,
    latitude: (Number.isFinite(current.latitude) ? current.latitude : 0) * (1 - smoothing) +
      target.latitude * smoothing,
  };
}

/**
 * Advance a camera with exponential friction. The closed-form decay keeps
 * the feel almost frame-rate independent on 60 Hz and high-refresh displays.
 */
export function advanceOrbitWithInertia(current, velocity, elapsedSeconds, damping = 7.5) {
  const dt = Math.max(0, Math.min(0.05, Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0));
  const friction = Math.max(0, Number.isFinite(damping) ? damping : 7.5);
  const decay = Math.exp(-friction * dt);
  const travelFactor = friction > 1e-6 ? (1 - decay) / friction : dt;
  const longitudeVelocity = Number.isFinite(velocity?.longitude) ? velocity.longitude : 0;
  const latitudeVelocity = Number.isFinite(velocity?.latitude) ? velocity.latitude : 0;
  const longitude = Number.isFinite(current?.longitude) ? current.longitude : 0;
  const latitude = Number.isFinite(current?.latitude) ? current.latitude : 0;
  return {
    camera: {
      longitude: ((longitude + longitudeVelocity * travelFactor) % 360 + 360) % 360,
      latitude: Math.max(-80, Math.min(80, latitude + latitudeVelocity * travelFactor)),
    },
    velocity: {
      longitude: longitudeVelocity * decay,
      latitude: latitudeVelocity * decay,
    },
  };
}

/** Pinch outward to zoom in, pinch inward to zoom out. */
export function zoomCameraFromPinch(baseDistance, initialSpan, currentSpan, limits = {}) {
  const min = Number.isFinite(limits.min) ? limits.min : 3;
  const max = Number.isFinite(limits.max) ? Math.max(min, limits.max) : 12;
  const base = Number.isFinite(baseDistance) ? baseDistance : 6;
  if (!Number.isFinite(initialSpan) || !Number.isFinite(currentSpan) ||
      initialSpan <= 0 || currentSpan <= 0) {
    return Math.max(min, Math.min(max, base));
  }
  return Math.max(min, Math.min(max, base * initialSpan / currentSpan));
}


/**
 * Reusable inertial camera controller for the custom Three.js puzzle engines.
 * `onDelta` receives signed camera angles in degrees for each frame.
 */
export function createOrbitInertiaDriver(onDelta, options = {}) {
  if (typeof onDelta !== "function") throw new TypeError("An orbit delta callback is required.");
  const damping = Number.isFinite(options.damping) ? Math.max(0, options.damping) : 7.5;
  const threshold = Number.isFinite(options.threshold) ? Math.max(0, options.threshold) : 14;
  const velocityOptions = {
    horizontalSensitivity: Number.isFinite(options.horizontalSensitivity)
      ? options.horizontalSensitivity : 180 / Math.PI * 0.008,
    verticalSensitivity: Number.isFinite(options.verticalSensitivity)
      ? options.verticalSensitivity : 180 / Math.PI * 0.008,
    smoothing: Number.isFinite(options.smoothing) ? options.smoothing : 0.42,
    maxSpeed: Number.isFinite(options.maxSpeed) ? options.maxSpeed : 900,
  };
  let velocity = { longitude: 0, latitude: 0 };
  let frame = 0;
  let previousFrameAt = 0;
  let disposed = false;

  const stop = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    velocity = { longitude: 0, latitude: 0 };
  };
  const sample = (deltaX, deltaY, elapsedMs, sensitivity = 1) => {
    if (disposed) return;
    const factor = normalizeCameraSensitivity(sensitivity);
    velocity = orbitVelocityFromDrag(
      velocity, deltaX, deltaY, elapsedMs,
      {
        ...velocityOptions,
        horizontalSensitivity: velocityOptions.horizontalSensitivity * factor,
        verticalSensitivity: velocityOptions.verticalSensitivity * factor,
      },
    );
  };
  const release = () => {
    if (disposed || Math.hypot(velocity.longitude, velocity.latitude) < threshold) {
      stop();
      return false;
    }
    if (frame) cancelAnimationFrame(frame);
    previousFrameAt = performance.now();
    const tick = (now) => {
      frame = 0;
      if (disposed) return stop();
      const elapsed = Math.min(0.05, Math.max(0, (now - previousFrameAt) / 1000));
      previousFrameAt = now;
      const decay = Math.exp(-damping * elapsed);
      const travel = damping > 1e-6 ? (1 - decay) / damping : elapsed;
      const delta = {
        longitude: velocity.longitude * travel,
        latitude: velocity.latitude * travel,
      };
      velocity = {
        longitude: velocity.longitude * decay,
        latitude: velocity.latitude * decay,
      };
      if (Math.hypot(velocity.longitude, velocity.latitude) < threshold) {
        stop();
      } else {
        frame = requestAnimationFrame(tick);
      }
      onDelta(delta);
    };
    frame = requestAnimationFrame(tick);
    return true;
  };
  const dispose = () => {
    disposed = true;
    stop();
  };
  return { sample, release, stop, dispose };
}


/**
 * Attach a two-finger camera gesture controller to a custom Three.js canvas.
 * The first touch remains owned by the renderer (and may still turn a piece).
 * A second touch cancels that pending piece gesture and starts pinch/orbit mode.
 */
export function createTouchCameraController(target, options = {}) {
  if (!target?.addEventListener || !target?.removeEventListener) {
    throw new TypeError("A pointer-event target is required.");
  }
  const diagnostics = options.diagnosticsElement || target;
  const pointers = new Map();
  const captured = new Set();
  let gesture = null;
  let disposed = false;

  const consume = (event) => {
    event.preventDefault?.();
    event.stopPropagation?.();
    event.stopImmediatePropagation?.();
  };
  const pointFrom = (event) => ({ x: event.clientX, y: event.clientY });
  const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const spanBetween = (a, b) => Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
  const now = () => performance.now();
  const sensitivity = () => normalizeCameraSensitivity(
    typeof options.getSensitivity === "function" ? options.getSensitivity() : 1,
  );
  const capturePointer = (pointerId) => {
    if (captured.has(pointerId)) return;
    try {
      target.setPointerCapture?.(pointerId);
      captured.add(pointerId);
    } catch { /* The pointer may already have been released by the browser. */ }
  };
  const releasePointer = (pointerId) => {
    if (!captured.has(pointerId)) return;
    try { target.releasePointerCapture?.(pointerId); } catch { /* The browser may have released it. */ }
    captured.delete(pointerId);
  };
  const beginPinch = () => {
    const ids = [...pointers.keys()].slice(0, 2);
    if (ids.length < 2) return false;
    const first = pointers.get(ids[0]);
    const second = pointers.get(ids[1]);
    const center = midpoint(first, second);
    const distance = Math.max(0.01, Number(options.getDistance?.()) || 6);
    gesture = {
      mode: "pinch",
      pointerIds: ids,
      startSpan: spanBetween(first, second),
      startDistance: distance,
      lastCenter: center,
      lastAt: now(),
    };
    diagnostics.dataset.touchGesture = "pinch";
    diagnostics.dataset.touchPinchMoves = diagnostics.dataset.touchPinchMoves || "0";
    for (const pointerId of ids) capturePointer(pointerId);
    return true;
  };
  const beginOrbit = (pointerId) => {
    const point = pointers.get(pointerId);
    if (!point) return false;
    gesture = {
      mode: "orbit",
      pointerId,
      lastPoint: pointFrom(point),
      lastAt: now(),
    };
    diagnostics.dataset.touchGesture = "orbit";
    capturePointer(pointerId);
    options.inertia?.stop?.();
    return true;
  };
  const finishGesture = (cancelled) => {
    gesture = null;
    delete diagnostics.dataset.touchGesture;
    if (cancelled) options.inertia?.stop?.();
    else options.inertia?.release?.();
  };
  const applyOrbit = (dx, dy, elapsedMs) => {
    const factor = sensitivity();
    diagnostics.dataset.mouseOrbitSensitivity = factor.toFixed(2);
    options.onOrbit?.(dx, dy, factor);
    options.inertia?.sample?.(dx, dy, elapsedMs, factor);
  };
  const onPointerDown = (event) => {
    if (disposed || event.pointerType !== "touch" || pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, pointFrom(event));
    if (pointers.size === 1) {
      options.inertia?.stop?.();
      if (!gesture) return; // Allow the renderer's normal one-finger turn/orbit logic.
    }
    if (pointers.size >= 2) {
      options.inertia?.stop?.();
      if (!gesture) {
        // A second finger cancels the renderer's pending one-finger piece gesture.
        options.cancelActiveGesture?.();
      }
      // Also allow a fresh pinch after a previous pinch transitioned to one-finger orbit.
      // Do not rebase an active pinch merely because a third finger touched the canvas.
      if (gesture?.mode !== "pinch") beginPinch();
    }
    if (gesture) consume(event);
  };
  const onPointerMove = (event) => {
    if (disposed || event.pointerType !== "touch" || !pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, pointFrom(event));
    if (!gesture) return; // Single touch remains with the renderer until a second finger arrives.
    const time = now();
    if (gesture.mode === "pinch" && gesture.pointerIds.includes(event.pointerId)) {
      const first = pointers.get(gesture.pointerIds[0]);
      const second = pointers.get(gesture.pointerIds[1]);
      if (first && second) {
        const center = midpoint(first, second);
        const span = spanBetween(first, second);
        const limits = typeof options.getDistanceLimits === "function"
          ? options.getDistanceLimits()
          : {};
        const distance = zoomCameraFromPinch(
          gesture.startDistance, gesture.startSpan, span, limits,
        );
        options.setDistance?.(distance);
        diagnostics.dataset.touchCameraDistance = String(distance.toFixed(3));
        diagnostics.dataset.touchCameraStartDistance = String(gesture.startDistance.toFixed(3));
        applyOrbit(center.x - gesture.lastCenter.x, center.y - gesture.lastCenter.y,
          time - gesture.lastAt);
        gesture.lastCenter = center;
        gesture.lastAt = time;
        diagnostics.dataset.touchPinchMoves = String(
          Number(diagnostics.dataset.touchPinchMoves || 0) + 1,
        );
      }
    } else if (gesture.mode === "orbit" && gesture.pointerId === event.pointerId) {
      const dx = event.clientX - gesture.lastPoint.x;
      const dy = event.clientY - gesture.lastPoint.y;
      applyOrbit(dx, dy, time - gesture.lastAt);
      gesture.lastPoint = pointFrom(event);
      gesture.lastAt = time;
    }
    consume(event);
  };
  const finishPointer = (event, cancelled = false) => {
    if (disposed || event.pointerType !== "touch" || !pointers.has(event.pointerId)) return;
    if (!gesture) {
      pointers.delete(event.pointerId);
      return; // Let the renderer complete/cancel an ordinary one-finger gesture.
    }
    const tracked = gesture.mode === "pinch"
      ? gesture.pointerIds.includes(event.pointerId)
      : gesture.pointerId === event.pointerId;
    consume(event);
    pointers.delete(event.pointerId);
    releasePointer(event.pointerId);
    if (cancelled) options.inertia?.stop?.();
    if (!tracked) return; // Ignore an extra finger that was not part of the active gesture.
    if (pointers.size >= 2) {
      beginPinch(); // Rebase on two remaining fingers if a tracked pointer leaves.
    } else if (pointers.size === 1) {
      const [pointerId] = pointers.keys();
      beginOrbit(pointerId); // The remaining finger can orbit, never turn a piece.
    } else {
      finishGesture(cancelled);
    }
  };
  const onPointerUp = (event) => finishPointer(event, false);
  const onPointerCancel = (event) => finishPointer(event, true);

  target.addEventListener("pointerdown", onPointerDown, true);
  target.addEventListener("pointermove", onPointerMove, true);
  target.addEventListener("pointerup", onPointerUp, true);
  target.addEventListener("pointercancel", onPointerCancel, true);
  target.addEventListener("lostpointercapture", onPointerCancel, true);

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    target.removeEventListener("pointerdown", onPointerDown, true);
    target.removeEventListener("pointermove", onPointerMove, true);
    target.removeEventListener("pointerup", onPointerUp, true);
    target.removeEventListener("pointercancel", onPointerCancel, true);
    target.removeEventListener("lostpointercapture", onPointerCancel, true);
    for (const pointerId of [...captured]) releasePointer(pointerId);
    pointers.clear();
    gesture = null;
    delete diagnostics.dataset.touchGesture;
    options.inertia?.stop?.();
  };
  return { dispose };
}
