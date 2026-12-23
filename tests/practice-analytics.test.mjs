import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSessionSummary,
  buildSolveTrend,
  createProgressBackup,
  mergeProgress,
  normalizePracticeSession,
  normalizeProgress,
  parseProgressBackup,
} from "../practice-analytics.js";

const solve = (puzzle, date, ms, extra = {}) => ({
  puzzle, date, ms, penaltyMs: 0, inspectionMs: 0, dnf: false, ...extra,
});

const session = (overrides = {}) => ({
  id: "session-2026-01",
  name: "Sub-20 practice",
  puzzle: "3x",
  createdAt: "2026-12-20T08:00:00Z",
  targetSolves: 5,
  targetAverageMs: 20_000,
  ...overrides,
});

test("backup exports a versioned envelope and round-trips lessons, solves and sessions", () => {
  const progress = {
    completed: [0, { track: "pyraminx", index: 1 }],
    activeSessionId: "session-2026-01",
    sessions: [session()],
    solves: [
      solve("3x", "2026-12-20T06:00:00Z", 12_345, {
        penaltyMs: 2_000, inspectionMs: 15_123, sessionId: "session-2026-01",
      }),
      { puzzle: "pyraminx", date: "2026-12-20T07:00:00Z", ms: null, penaltyMs: 0, inspectionMs: 17_000, dnf: true },
    ],
  };
  const backup = JSON.parse(createProgressBackup(progress, "2026-12-21T00:00:00Z"));
  assert.equal(backup.app, "cubeverse");
  assert.equal(backup.version, 2);
  assert.equal(backup.progress.sessions.length, 1);
  assert.deepEqual(parseProgressBackup(JSON.stringify(backup)), normalizeProgress(progress));
});

test("version-1 backups remain importable without sessions", () => {
  const legacy = {
    app: "cubeverse",
    version: 1,
    exportedAt: "2026-12-21T00:00:00Z",
    progress: {
      completed: [0],
      solves: [solve("3x", "2026-12-20T06:00:00Z", 12_345)],
    },
  };
  const imported = parseProgressBackup(JSON.stringify(legacy));
  assert.deepEqual(imported.sessions, []);
  assert.equal(imported.activeSessionId, null);
  assert.equal(imported.solves.length, 1);
});

test("backup rejects invalid JSON, wrong app/version, missing arrays and oversized files", () => {
  assert.throws(() => parseProgressBackup("{bad"), /valid JSON/);
  assert.throws(() => parseProgressBackup(JSON.stringify({ app: "other", version: 1 })), /not a supported Cubeverse backup/);
  assert.throws(() => parseProgressBackup(JSON.stringify({ app: "cubeverse", version: 3 })), /not a supported Cubeverse backup/);
  assert.throws(() => parseProgressBackup(JSON.stringify({ app: "cubeverse", version: 2, progress: {} })), /missing its lesson or solve history/);
  assert.throws(() => parseProgressBackup("x".repeat(5_000_001)), /too large/);
  assert.throws(() => createProgressBackup({}, "not a date"), /Invalid time value/);
});

test("normalization filters malformed rows, deduplicates and validates session references", () => {
  const entry = solve("3x", "2026-12-20T06:00:00Z", 12_345, { sessionId: "session-2026-01" });
  const progress = normalizeProgress({
    completed: [0, 0, { track: "3x", index: 0 }, { track: "bad track", index: 2 }, { track: "clock", index: 1 }],
    sessions: [session(), session(), session({ id: "bad session id" })],
    activeSessionId: "session-2026-01",
    solves: [entry, entry, { puzzle: "3x", date: "bad", ms: 2 }],
  });
  assert.deepEqual(progress.completed, [0, { track: "clock", index: 1 }]);
  assert.equal(progress.sessions.length, 1);
  assert.equal(progress.activeSessionId, "session-2026-01");
  assert.equal(progress.solves.length, 1);
  assert.equal(progress.solves[0].sessionId, "session-2026-01");
});

test("session validation rejects empty names, invalid puzzle ids and out-of-range goals", () => {
  assert.equal(normalizePracticeSession(session({ name: " " })), null);
  assert.equal(normalizePracticeSession(session({ puzzle: "3 x" })), null);
  assert.equal(normalizePracticeSession(session({ targetSolves: 0 })), null);
  assert.equal(normalizePracticeSession(session({ targetSolves: 501 })), null);
  assert.equal(normalizePracticeSession(session({ targetAverageMs: 999 })), null);
  assert.equal(normalizePracticeSession(session({ targetAverageMs: 86_400_001 })), null);
  assert.equal(normalizePracticeSession(session({ targetSolves: null, targetAverageMs: null })).targetSolves, null);
});

test("session summary counts only assigned solves for its puzzle and evaluates both goals", () => {
  const target = session();
  const records = [
    solve("3x", "2026-12-20T08:10:00Z", 18_000, { sessionId: target.id }),
    solve("3x", "2026-12-20T08:11:00Z", 20_000, { sessionId: target.id }),
    solve("3x", "2026-12-20T08:12:00Z", null, { sessionId: target.id, dnf: true }),
    solve("3x", "2026-12-20T08:13:00Z", 10_000),
    solve("pyraminx", "2026-12-20T08:14:00Z", 10_000, { sessionId: target.id }),
  ];
  const summary = buildSessionSummary(target, records);
  assert.equal(summary.solveCount, 3);
  assert.equal(summary.dnfCount, 1);
  assert.equal(summary.bestMs, 18_000);
  assert.equal(summary.averageMs, 19_000);
  assert.equal(summary.remainingSolves, 2);
  assert.equal(summary.targetSolvesMet, false);
  assert.equal(summary.targetAverageMet, true);
  assert.equal(summary.complete, false);
});

test("session summary completes a target after enough solves and a qualifying average", () => {
  const target = session({ targetSolves: 2, targetAverageMs: 20_000 });
  const summary = buildSessionSummary(target, [
    solve("3x", "2026-12-20T08:10:00Z", 18_000, { sessionId: target.id }),
    solve("3x", "2026-12-20T08:11:00Z", 20_000, { sessionId: target.id }),
  ]);
  assert.equal(summary.averageMs, 19_000);
  assert.equal(summary.remainingSolves, 0);
  assert.equal(summary.complete, true);
});

test("import merge preserves local data, deduplicates records and merges sessions idempotently", () => {
  const localSolve = solve("3x", "2026-12-20T06:00:00Z", 12_345, { sessionId: "session-2026-01" });
  const importedSolve = solve("pyraminx", "2026-12-20T07:00:00Z", 23_456, { sessionId: "session-pyraminx" });
  const local = {
    completed: [{ track: "3x", index: 0 }],
    solves: [localSolve],
    sessions: [session()],
    activeSessionId: "session-2026-01",
  };
  const imported = {
    completed: [{ track: "3x", index: 0 }, { track: "pyraminx", index: 1 }],
    solves: [localSolve, importedSolve],
    sessions: [session(), session({ id: "session-pyraminx", name: "Pyraminx drills", puzzle: "pyraminx" })],
    activeSessionId: "session-pyraminx",
  };
  const merged = mergeProgress(local, imported);
  assert.equal(merged.progress.completed.length, 2);
  assert.equal(merged.progress.solves.length, 2);
  assert.equal(merged.progress.sessions.length, 2);
  assert.equal(merged.progress.activeSessionId, "session-2026-01");
  assert.equal(merged.addedLessons, 1);
  assert.equal(merged.addedSolves, 1);
  assert.equal(merged.addedSessions, 1);
  assert.equal(local.solves.length, 1);
  const repeated = mergeProgress(merged.progress, imported);
  assert.equal(repeated.addedSolves, 0);
  assert.equal(repeated.addedSessions, 0);
});

test("solve trend filters by puzzle/range, excludes future solves and computes summaries", () => {
  const now = new Date("2026-12-21T12:00:00Z");
  const records = [
    solve("3x", "2026-12-10T10:00:00Z", 10_000),
    solve("3x", "2026-12-18T10:00:00Z", 12_000),
    solve("3x", "2026-12-20T10:00:00Z", 14_000),
    solve("pyraminx", "2026-12-20T11:00:00Z", 18_000),
    solve("3x", "2026-12-22T10:00:00Z", 9_000),
  ];
  const trend = buildSolveTrend(records, "3x", { range: "7d", now });
  assert.deepEqual(trend.records.map((record) => record.ms), [12_000, 14_000]);
  assert.equal(trend.bestMs, 12_000);
  assert.equal(trend.averageMs, 13_000);
});

test("solve trend includes DNF markers and caps visible history to twelve", () => {
  const now = new Date("2026-12-21T12:00:00Z");
  const records = Array.from({ length: 15 }, (_, i) => solve(
    "3x", new Date(Date.parse("2026-12-20T00:00:00Z") + i * 60_000).toISOString(), (i + 10) * 1000
  ));
  records[13] = { puzzle: "3x", date: records[13].date, ms: null, penaltyMs: 0, inspectionMs: 17_000, dnf: true };
  const trend = buildSolveTrend(records, "3x", { range: "12", now });
  assert.equal(trend.records.length, 12);
  assert.equal(trend.dnfCount, 1);
  assert.equal(trend.total, 15);
  assert.equal(trend.records.at(-2).dnf, true);
});

test("solve trend validates range and returns empty summaries for invalid rows", () => {
  assert.throws(() => buildSolveTrend([], "3x", { range: "month" }), /range must be 12, 7d or all/);
  const trend = buildSolveTrend([{ puzzle: "3x", date: "bad", ms: 1 }], "3x", { now: new Date() });
  assert.deepEqual(trend.records, []);
  assert.equal(trend.bestMs, null);
});
