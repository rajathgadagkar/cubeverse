export const INSPECTION_PLUS_TWO_MS = 15_000;
export const INSPECTION_DNF_MS = 17_000;

export function formatTime(milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return "—";
  // Round to hundredths before choosing the display format so a value such
  // as 59.999 seconds correctly rolls over to 1:00.00.
  const totalHundredths = Math.round(milliseconds / 10);
  if (totalHundredths >= 6000) {
    const minutes = Math.floor(totalHundredths / 6000);
    const seconds = ((totalHundredths % 6000) / 100).toFixed(2).padStart(5, "0");
    return minutes + ":" + seconds;
  }
  return (totalHundredths / 100).toFixed(2);
}

export function inspectionPenalty(inspectionMilliseconds) {
  const elapsed = Math.max(0, Number(inspectionMilliseconds) || 0);
  if (elapsed >= INSPECTION_DNF_MS) {
    return { dnf: true, penaltyMs: 0 };
  }
  return {
    dnf: false,
    penaltyMs: elapsed >= INSPECTION_PLUS_TWO_MS ? 2000 : 0,
  };
}

export function solveTimeMilliseconds(solve) {
  if (!solve || solve.dnf) return null;
  const raw = Number(solve.ms);
  if (!Number.isFinite(raw) || raw < 0) return null;
  const penalty = Number(solve.penaltyMs) || 0;
  return raw + Math.max(0, penalty);
}

export function formatSolveResult(solve) {
  if (!solve || solve.dnf) return "DNF";
  const adjusted = solveTimeMilliseconds(solve);
  if (adjusted === null) return "DNF";
  return formatTime(adjusted) + (solve.penaltyMs ? " +2" : "");
}

export function trimmedAverage(solves, count) {
  if (!Array.isArray(solves) || solves.length < count) {
    return { status: "insufficient", milliseconds: null };
  }

  const recent = solves.slice(-count);
  const ranked = recent.map((solve) => {
    const milliseconds = solveTimeMilliseconds(solve);
    return { milliseconds: milliseconds === null ? Infinity : milliseconds };
  });
  ranked.sort((a, b) => a.milliseconds - b.milliseconds);

  // A single DNF can be discarded as the slowest attempt. If another DNF
  // remains after trimming fastest and slowest, the average is a DNF.
  const counting = ranked.slice(1, -1);
  if (counting.some((entry) => !Number.isFinite(entry.milliseconds))) {
    return { status: "dnf", milliseconds: null };
  }

  const mean =
    counting.reduce((sum, entry) => sum + entry.milliseconds, 0) /
    counting.length;
  return { status: "ok", milliseconds: Math.round(mean) };
}
