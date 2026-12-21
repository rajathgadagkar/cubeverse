import test from "node:test";
import assert from "node:assert/strict";
import { withTimeout } from "../renderer-load-guard.js";

test("renderer module guard returns a module that loads before its deadline", async () => {
  const module = { CubeRenderer: class CubeRenderer {} };
  assert.equal(await withTimeout(() => Promise.resolve(module), 100, "Cube module"), module);
});

test("renderer module guard rejects a stalled import with a recoverable diagnostic", async () => {
  let resolveLate;
  const stalledImport = new Promise((resolve) => { resolveLate = resolve; });
  await assert.rejects(
    withTimeout(() => stalledImport, 5, "Polyhedral viewer module"),
    /Polyhedral viewer module timed out after 5 ms/,
  );
  // A late import result must not change the already rejected load attempt.
  resolveLate({ TwistyPlayer: class TwistyPlayer {} });
});

test("renderer module guard preserves the original import error", async () => {
  await assert.rejects(
    withTimeout(() => Promise.reject(new Error("CDN returned 503")), 100, "Ghost Cube module"),
    /CDN returned 503/,
  );
});

