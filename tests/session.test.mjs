import test from "node:test";
import assert from "node:assert/strict";
import {
  formatTime,
  formatSolveResult,
  inspectionPenalty,
  trimmedAverage,
} from "../session.js";

test("inspection is unpenalized before 15 seconds", () => {
  assert.deepEqual(inspectionPenalty(14_999), { dnf: false, penaltyMs: 0 });
});

test("inspection at exactly 15 seconds receives +2", () => {
  assert.deepEqual(inspectionPenalty(15_000), { dnf: false, penaltyMs: 2000 });
});

test("inspection between 15 and 17 seconds receives +2", () => {
  assert.deepEqual(inspectionPenalty(16_999), { dnf: false, penaltyMs: 2000 });
});

test("inspection at exactly 17 seconds is a DNF", () => {
  assert.deepEqual(inspectionPenalty(17_000), { dnf: true, penaltyMs: 0 });
});

test("time formatting supports minute-long solves", () => {
  assert.equal(formatTime(12_340), "12.34");
  assert.equal(formatTime(62_340), "1:02.34");
  assert.equal(formatTime(59_999), "1:00.00");
  assert.equal(formatTime(59_994), "59.99");
});

test("solve display includes the inspection penalty", () => {
  assert.equal(formatSolveResult({ ms: 12_340, penaltyMs: 2000 }), "14.34 +2");
  assert.equal(formatSolveResult({ dnf: true }), "DNF");
});

test("Ao5 trims the fastest and slowest attempts", () => {
  const solves = [10, 11, 12, 13, 14].map((seconds) => ({
    ms: seconds * 1000,
    penaltyMs: 0,
  }));
  assert.deepEqual(trimmedAverage(solves, 5), {
    status: "ok",
    milliseconds: 12_000,
  });
});

test("one DNF is trimmed from Ao5 as the slowest attempt", () => {
  const solves = [
    { ms: 10_000 },
    { ms: 11_000 },
    { ms: 12_000 },
    { ms: 13_000 },
    { dnf: true },
  ];
  assert.deepEqual(trimmedAverage(solves, 5), {
    status: "ok",
    milliseconds: 12_000,
  });
});

test("two DNFs make the trimmed average a DNF", () => {
  const solves = [
    { ms: 10_000 },
    { ms: 11_000 },
    { ms: 12_000 },
    { dnf: true },
    { dnf: true },
  ];
  assert.deepEqual(trimmedAverage(solves, 5), {
    status: "dnf",
    milliseconds: null,
  });
});

test("average reports insufficient attempts until the set is complete", () => {
  assert.deepEqual(trimmedAverage([{ ms: 10_000 }], 5), {
    status: "insufficient",
    milliseconds: null,
  });
});
