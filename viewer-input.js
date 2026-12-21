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

export function orbitCameraFromDrag(current, deltaX, deltaY) {
  return {
    longitude: ((current.longitude - deltaX * 0.45) % 360 + 360) % 360,
    latitude: Math.max(-80, Math.min(80, current.latitude + deltaY * 0.4)),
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
export function zoomCameraFromPinch(baseDistance, initialSpan, currentSpan) {
  const base = Number.isFinite(baseDistance) ? baseDistance : 6;
  if (!Number.isFinite(initialSpan) || !Number.isFinite(currentSpan) ||
      initialSpan <= 0 || currentSpan <= 0) {
    return Math.max(3, Math.min(12, base));
  }
  return Math.max(3, Math.min(12, base * initialSpan / currentSpan));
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
  const sample = (deltaX, deltaY, elapsedMs) => {
    if (disposed) return;
    velocity = orbitVelocityFromDrag(velocity, deltaX, deltaY, elapsedMs, velocityOptions);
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
