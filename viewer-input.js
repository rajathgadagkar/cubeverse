/**
 * Shared pointer helpers for Cubeverse's cubing.js-backed puzzle surfaces.
 * cubing.js composes 3D output into transparent 2D canvases. Sampling alpha
 * distinguishes a puzzle face from the transparent stage around the puzzle.
 */
export function hitTestTwistyCanvas(canvases, clientX, clientY) {
  let coveredByCanvas = false;
  for (const canvas of canvases || []) {
    if (!canvas || typeof canvas.getBoundingClientRect !== "function") continue;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height ||
        clientX < rect.left || clientX > rect.right ||
        clientY < rect.top || clientY > rect.bottom) continue;
    coveredByCanvas = true;
    if (!canvas.width || !canvas.height || typeof canvas.getContext !== "function") continue;
    try {
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return null;
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const px = Math.max(0, Math.min(canvas.width - 1, Math.floor((clientX - rect.left) * scaleX)));
      const py = Math.max(0, Math.min(canvas.height - 1, Math.floor((clientY - rect.top) * scaleY)));
      const left = Math.max(0, px - 2);
      const top = Math.max(0, py - 2);
      const width = Math.min(canvas.width - left, 5);
      const height = Math.min(canvas.height - top, 5);
      const pixels = context.getImageData(left, top, width, height).data;
      let visibleSamples = 0;
      for (let offset = 3; offset < pixels.length; offset += 4) {
        if (pixels[offset] > 24) visibleSamples += 1;
      }
      if (visibleSamples >= 2) return true;
    } catch {
      return null;
    }
  }
  return coveredByCanvas ? false : null;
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
