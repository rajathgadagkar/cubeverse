export function createAlgorithmTimeline(tokens) {
  if (!Array.isArray(tokens)) {
    throw new TypeError("Algorithm tokens must be an array.");
  }
  const normalized = tokens.map((token) => String(token).trim()).filter(Boolean);
  if (!normalized.length) {
    throw new RangeError("An algorithm must contain at least one move.");
  }
  return Object.freeze({ tokens: Object.freeze(normalized), index: 0 });
}

export function seekAlgorithmTimeline(timeline, requestedIndex) {
  if (!timeline || !Array.isArray(timeline.tokens)) {
    throw new TypeError("A valid algorithm timeline is required.");
  }
  if (!Number.isInteger(requestedIndex)) {
    throw new TypeError("The timeline index must be an integer.");
  }
  const index = Math.max(0, Math.min(timeline.tokens.length, requestedIndex));
  return Object.freeze({ tokens: timeline.tokens, index });
}

export function stepAlgorithmTimeline(timeline, direction = 1) {
  if (direction !== 1 && direction !== -1) {
    throw new RangeError("Timeline direction must be 1 or -1.");
  }
  return seekAlgorithmTimeline(timeline, timeline.index + direction);
}

export function getAlgorithmTimelineState(timeline) {
  if (!timeline) {
    return {
      total: 0,
      index: 0,
      percentage: 0,
      currentMove: null,
      previousMove: null,
      nextMove: null,
      complete: false,
      prefix: [],
    };
  }
  const { tokens, index } = timeline;
  return {
    total: tokens.length,
    index,
    percentage: tokens.length ? Math.round(index / tokens.length * 100) : 0,
    currentMove: index > 0 ? tokens[index - 1] : null,
    previousMove: index > 1 ? tokens[index - 2] : null,
    nextMove: index < tokens.length ? tokens[index] : null,
    complete: index === tokens.length,
    prefix: tokens.slice(0, index),
  };
}
