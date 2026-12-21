/**
 * Give lazy-loaded engines a bounded startup time so a stalled network/CDN
 * request becomes a recoverable viewer error instead of an infinite spinner.
 * The underlying import is not cancellable, but its late result is ignored by
 * the loader once this promise has timed out.
 */
export function withTimeout(task, timeoutMs, label = "Renderer module") {
  if (typeof task !== "function") {
    throw new TypeError("A loader function is required.");
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError("The load timeout must be a positive finite number.");
  }

  let timeoutId;
  const loading = Promise.resolve().then(task);
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(label + " timed out after " + timeoutMs + " ms. Check the connection and retry."));
    }, timeoutMs);
  });

  return Promise.race([loading, timeout]).finally(() => clearTimeout(timeoutId));
}
