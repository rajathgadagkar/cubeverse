const APP = "cubeverse";
const VERSION = 1;
const MAX_CHARS = 5_000_000;
const MAX_SOLVES = 20_000;
const MAX_COMPLETED = 5_000;
const MAX_MS = 24 * 60 * 60 * 1000;

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function normalizeCompleted(entries) {
  if (!Array.isArray(entries)) return [];
  const values = [];
  for (const entry of entries.slice(0, MAX_COMPLETED)) {
    if (Number.isInteger(entry) && entry >= 0 && entry <= 1000) {
      values.push(entry);
      continue;
    }
    if (!isRecord(entry)) continue;
    const track = typeof entry.track === "string" ? entry.track.trim() : "";
    if (/^[a-z0-9_-]{1,48}$/i.test(track) &&
        Number.isInteger(entry.index) && entry.index >= 0 && entry.index <= 1000) {
      values.push({ track, index: entry.index });
    }
  }
  const seen = new Set();
  return values.filter((entry) => {
    const key = Number.isInteger(entry) ? "3x:" + entry : entry.track + ":" + entry.index;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizeSolve(record) {
  if (!isRecord(record)) return null;
  const puzzle = typeof record.puzzle === "string" ? record.puzzle.trim() : "";
  const timestamp = typeof record.date === "string" ? Date.parse(record.date) : NaN;
  const dnf = record.dnf === true;
  const ms = record.ms;
  const penaltyMs = record.penaltyMs === undefined ? 0 : record.penaltyMs;
  const inspectionMs = record.inspectionMs === undefined ? 0 : record.inspectionMs;
  const sessionId = record.sessionId === undefined || record.sessionId === null
    ? null
    : typeof record.sessionId === "string" ? record.sessionId.trim() : "";
  if (!/^[a-z0-9_-]{1,48}$/i.test(puzzle) || !Number.isFinite(timestamp) ||
      !Number.isFinite(penaltyMs) || penaltyMs < 0 || penaltyMs > 60_000 ||
      !Number.isFinite(inspectionMs) || inspectionMs < 0 || inspectionMs > 120_000 ||
      (sessionId !== null && !/^[a-z0-9_-]{1,100}$/i.test(sessionId))) return null;
  if (dnf ? (ms !== null && ms !== undefined) :
      (!Number.isFinite(ms) || ms < 0 || ms > MAX_MS)) return null;
  return {
    ms: dnf ? null : Math.round(ms),
    penaltyMs: Math.round(penaltyMs),
    dnf,
    inspectionMs: Math.round(inspectionMs),
    date: new Date(timestamp).toISOString(),
    puzzle,
    ...(sessionId ? { sessionId } : {}),
  };
}

function normalizeSolveSession(record) {
  if (!isRecord(record)) return null;
  const id = typeof record.id === "string" ? record.id.trim() : "";
  const name = typeof record.name === "string" ? record.name.trim().slice(0, 64) : "";
  const puzzle = typeof record.puzzle === "string" ? record.puzzle.trim() : "";
  const createdAt = typeof record.createdAt === "string" ? Date.parse(record.createdAt) : NaN;
  const targetSolves = Number(record.targetSolves);
  const targetAverageMs = record.targetAverageMs === null || record.targetAverageMs === undefined
    ? null : Number(record.targetAverageMs);
  const status = ["active", "paused", "completed"].includes(record.status) ? record.status : "paused";
  const completedAt = typeof record.completedAt === "string" && Number.isFinite(Date.parse(record.completedAt))
    ? new Date(record.completedAt).toISOString() : null;
  if (!/^[a-z0-9_-]{1,100}$/i.test(id) || !name ||
      !/^[a-z0-9_-]{1,48}$/i.test(puzzle) || !Number.isFinite(createdAt) ||
      !Number.isInteger(targetSolves) || targetSolves < 1 || targetSolves > 500 ||
      (targetAverageMs !== null && (!Number.isFinite(targetAverageMs) || targetAverageMs < 1_000 || targetAverageMs > 3_600_000))) {
    return null;
  }
  return {
    id,
    name,
    puzzle,
    targetSolves,
    targetAverageMs: targetAverageMs === null ? null : Math.round(targetAverageMs),
    createdAt: new Date(createdAt).toISOString(),
    status,
    completedAt: status === "completed" ? (completedAt || new Date(createdAt).toISOString()) : null,
  };
}

const solveKey = (solve) => [
  solve.puzzle, solve.date, solve.dnf ? "dnf" : solve.ms, solve.penaltyMs, solve.inspectionMs, solve.sessionId || "",
].join("|");

export function normalizeProgress(progress) {
  const source = isRecord(progress) ? progress : {};
  const completed = normalizeCompleted(source.completed);
  const solves = [];
  const seenSolves = new Set();
  for (const item of (Array.isArray(source.solves) ? source.solves.slice(-MAX_SOLVES) : [])) {
    const solve = normalizeSolve(item);
    if (!solve) continue;
    const key = solveKey(solve);
    if (!seenSolves.has(key)) {
      seenSolves.add(key);
      solves.push(solve);
    }
  }
  solves.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

  const sessions = [];
  const seenSessions = new Set();
  for (const item of (Array.isArray(source.sessions) ? source.sessions.slice(-200) : [])) {
    const session = normalizeSolveSession(item);
    if (!session || seenSessions.has(session.id)) continue;
    seenSessions.add(session.id);
    sessions.push(session);
  }
  const requestedActiveId = typeof source.activeSessionId === "string" ? source.activeSessionId : null;
  const active = sessions.find((session) => session.id === requestedActiveId && session.status === "active");
  return { completed, solves, sessions, activeSessionId: active ? active.id : null };
}

export function createProgressBackup(progress, exportedAt = new Date().toISOString()) {
  const timestamp = exportedAt instanceof Date ? exportedAt.toISOString() : new Date(exportedAt).toISOString();
  return JSON.stringify({
    app: APP,
    version: VERSION,
    exportedAt: timestamp,
    progress: normalizeProgress(progress),
  }, null, 2);
}

export function parseProgressBackup(text) {
  if (typeof text !== "string" || !text.trim()) throw new TypeError("Choose a Cubeverse backup file first.");
  if (text.length > MAX_CHARS) throw new RangeError("This backup is too large to import (5 MB maximum).");
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new SyntaxError("The selected file is not valid JSON."); }
  if (!isRecord(parsed) || parsed.app !== APP || parsed.version !== VERSION) {
    throw new Error("This is not a supported Cubeverse backup (expected version 1).");
  }
  if (!isRecord(parsed.progress) ||
      !Array.isArray(parsed.progress.completed) ||
      !Array.isArray(parsed.progress.solves) ||
      (parsed.progress.sessions !== undefined && !Array.isArray(parsed.progress.sessions))) {
    throw new Error("The backup is missing its lesson, solve or session history.");
  }
  if (parsed.exportedAt !== undefined &&
      (typeof parsed.exportedAt !== "string" || !Number.isFinite(Date.parse(parsed.exportedAt)))) {
    throw new Error("The backup export date is invalid.");
  }
  return normalizeProgress(parsed.progress);
}

export function mergeProgress(existing, imported) {
  const current = normalizeProgress(existing);
  const incoming = normalizeProgress(imported);
  const completed = normalizeCompleted([...current.completed, ...incoming.completed]);
  const seen = new Set(current.solves.map(solveKey));
  const solves = [...current.solves];
  let addedSolves = 0;
  for (const solve of incoming.solves) {
    const key = solveKey(solve);
    if (seen.has(key)) continue;
    seen.add(key);
    solves.push(solve);
    addedSolves += 1;
  }
  solves.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const sessionsById = new Map(current.sessions.map((session) => [session.id, session]));
  let addedSessions = 0;
  for (const session of incoming.sessions) {
    if (sessionsById.has(session.id)) continue;
    sessionsById.set(session.id, session);
    addedSessions += 1;
  }
  const sessions = [...sessionsById.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const activeSessionId = current.activeSessionId ||
    (incoming.activeSessionId && sessions.some((session) => session.id === incoming.activeSessionId && session.status === "active")
      ? incoming.activeSessionId : null);
  const currentKeys = new Set(current.completed.map((entry) =>
    Number.isInteger(entry) ? "3x:" + entry : entry.track + ":" + entry.index
  ));
  const addedLessons = completed.filter((entry) => {
    const key = Number.isInteger(entry) ? "3x:" + entry : entry.track + ":" + entry.index;
    return !currentKeys.has(key);
  }).length;
  return {
    progress: { completed, solves, sessions, activeSessionId },
    addedLessons,
    addedSolves,
    addedSessions,
  };
}

export function buildSolveTrend(solves, puzzleId, { range = "12", now = new Date() } = {}) {
  if (!["12", "7d", "all"].includes(range)) throw new RangeError("Solve trend range must be 12, 7d or all.");
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
  if (!Number.isFinite(nowMs)) throw new TypeError("A valid current date is required.");
  const valid = (Array.isArray(solves) ? solves : []).map(normalizeSolve)
    .filter((solve) => solve && solve.puzzle === puzzleId &&
      Date.parse(solve.date) <= nowMs &&
      (range !== "7d" || Date.parse(solve.date) >= nowMs - 7 * 86_400_000))
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const timed = valid.filter((solve) => !solve.dnf).map((solve) => solve.ms + solve.penaltyMs);
  return {
    range,
    records: (range === "12" ? valid.slice(-12) : valid.slice(-30)),
    total: valid.length,
    timedCount: timed.length,
    dnfCount: valid.filter((solve) => solve.dnf).length,
    bestMs: timed.length ? Math.min(...timed) : null,
    averageMs: timed.length ? Math.round(timed.reduce((sum, value) => sum + value, 0) / timed.length) : null,
  };
}
