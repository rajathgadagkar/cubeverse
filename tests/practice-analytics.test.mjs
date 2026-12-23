import test from "node:test";
import assert from "node:assert/strict";
import { buildSolveTrend, createProgressBackup, mergeProgress, normalizeProgress, parseProgressBackup } from "../practice-analytics.js";

const solve = (puzzle, date, ms, extra = {}) => ({
  puzzle, date, ms, penaltyMs: 0, inspectionMs: 0, dnf: false, ...extra,
});

test("backup exports a versioned Cubeverse envelope and round-trips solves and lessons", () => {
  const progress = {
    completed: [0, { track: "pyraminx", index: 1 }],
    solves: [
      solve("3x", "2026-12-20T06:00:00Z", 12345, { penaltyMs: 2000, inspectionMs: 15123 }),
      { puzzle: "pyraminx", date: "2026-12-20T07:00:00Z", ms: null, penaltyMs: 0, inspectionMs: 17000, dnf: true },
    ],
  };
  const backup = JSON.parse(createProgressBackup(progress, "2026-12-21T00:00:00Z"));
  assert.equal(backup.app, "cubeverse");
  assert.equal(backup.version, 1);
  assert.deepEqual(parseProgressBackup(JSON.stringify(backup)), normalizeProgress(progress));
});

test("backup rejects invalid JSON, wrong app/version, missing arrays and oversized files", () => {
  assert.throws(() => parseProgressBackup("{bad"), /valid JSON/);
  assert.throws(() => parseProgressBackup(JSON.stringify({ app: "other", version: 1 })), /not a supported Cubeverse backup/);
  assert.throws(() => parseProgressBackup(JSON.stringify({ app: "cubeverse", version: 2 })), /not a supported Cubeverse backup/);
  assert.throws(() => parseProgressBackup(JSON.stringify({ app: "cubeverse", version: 1, progress: {} })), /missing its lesson, solve or session history/);
  assert.throws(() => parseProgressBackup("x".repeat(5_000_001)), /too large/);
  assert.throws(() => createProgressBackup({}, "not a date"), /Invalid time value/);
});

test("normalization filters malformed rows and deduplicates local progress", () => {
  const entry = solve("3x", "2026-12-20T06:00:00Z", 12345);
  const progress = normalizeProgress({
    completed: [0, 0, { track: "3x", index: 0 }, { track: "bad track", index: 2 }, { track: "clock", index: 1 }],
    solves: [entry, entry, { puzzle: "3x", date: "bad", ms: 2 }],
  });
  assert.deepEqual(progress.completed, [0, { track: "clock", index: 1 }]);
  assert.equal(progress.solves.length, 1);
});

test("import merge preserves local data, deduplicates repeats and is idempotent", () => {
  const localSolve = solve("3x", "2026-12-20T06:00:00Z", 12345);
  const importedSolve = solve("pyraminx", "2026-12-20T07:00:00Z", 23456);
  const local = { completed: [{ track: "3x", index: 0 }], solves: [localSolve] };
  const imported = { completed: [{ track: "3x", index: 0 }, { track: "pyraminx", index: 1 }], solves: [localSolve, importedSolve] };
  const merged = mergeProgress(local, imported);
  assert.equal(merged.progress.completed.length, 2);
  assert.equal(merged.progress.solves.length, 2);
  assert.equal(merged.addedLessons, 1);
  assert.equal(merged.addedSolves, 1);
  assert.equal(local.solves.length, 1);
  assert.equal(mergeProgress(merged.progress, imported).addedSolves, 0);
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
  records[13] = { puzzle: "3x", date: records[13].date, ms: null, penaltyMs: 0, inspectionMs: 17000, dnf: true };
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


const practiceSession = (overrides = {}) => ({
  id: "session-20261223-a1",
  name: "Sub-20 practice",
  puzzle: "3x",
  targetSolves: 12,
  targetAverageMs: 20_000,
  createdAt: "2026-12-23T06:00:00.000Z",
  status: "active",
  completedAt: null,
  ...overrides,
});

test("progress normalization preserves named sessions and links recorded solves", () => {
  const progress = normalizeProgress({
    completed: [],
    sessions: [practiceSession()],
    activeSessionId: "session-20261223-a1",
    solves: [solve("3x", "2026-12-23T06:01:00Z", 18_500, {
      sessionId: "session-20261223-a1",
    })],
  });
  assert.equal(progress.sessions.length, 1);
  assert.equal(progress.activeSessionId, "session-20261223-a1");
  assert.equal(progress.solves[0].sessionId, "session-20261223-a1");
  assert.equal(progress.sessions[0].targetSolves, 12);
  assert.equal(progress.sessions[0].targetAverageMs, 20_000);
});

test("invalid sessions are dropped and an inactive session cannot remain selected", () => {
  const progress = normalizeProgress({
    completed: [],
    solves: [],
    sessions: [
      practiceSession({ id: "bad id" }),
      practiceSession({ id: "session-paused", status: "paused" }),
    ],
    activeSessionId: "session-paused",
  });
  assert.deepEqual(progress.sessions.map((session) => session.id), ["session-paused"]);
  assert.equal(progress.activeSessionId, null);
});

test("version 1 backups created before solve sessions remain importable", () => {
  const legacy = JSON.stringify({
    app: "cubeverse",
    version: 1,
    exportedAt: "2026-12-20T00:00:00.000Z",
    progress: { completed: [], solves: [] },
  });
  assert.deepEqual(parseProgressBackup(legacy), {
    completed: [],
    solves: [],
    sessions: [],
    activeSessionId: null,
  });
});

test("session records and solve links survive a backup round-trip", () => {
  const progress = {
    completed: [],
    sessions: [practiceSession()],
    activeSessionId: "session-20261223-a1",
    solves: [solve("3x", "2026-12-23T06:01:00Z", 18_500, {
      sessionId: "session-20261223-a1",
    })],
  };
  const restored = parseProgressBackup(createProgressBackup(progress, "2026-12-23T07:00:00Z"));
  assert.deepEqual(restored, normalizeProgress(progress));
});

test("backup merge combines sessions without duplicating existing IDs", () => {
  const existing = {
    completed: [],
    sessions: [practiceSession()],
    activeSessionId: "session-20261223-a1",
    solves: [],
  };
  const imported = {
    completed: [],
    sessions: [
      practiceSession(),
      practiceSession({
        id: "session-imported-b2",
        name: "Daily 5",
        targetSolves: 5,
        targetAverageMs: null,
        status: "paused",
      }),
    ],
    activeSessionId: null,
    solves: [solve("3x", "2026-12-23T06:01:00Z", 18_500, {
      sessionId: "session-imported-b2",
    })],
  };
  const merged = mergeProgress(existing, imported);
  assert.equal(merged.addedSessions, 1);
  assert.equal(merged.progress.sessions.length, 2);
  assert.equal(merged.progress.solves[0].sessionId, "session-imported-b2");
  assert.equal(merged.progress.activeSessionId, "session-20261223-a1");
});
