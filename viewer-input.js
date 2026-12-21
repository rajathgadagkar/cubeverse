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
