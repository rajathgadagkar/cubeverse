import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("Ghost Cube validates against committed, active and queued layer offsets", async () => {
  const source = await read("ghost-cube-engine.js");
  assert.match(source, /getPendingOffsets\(\)\s*\{[\s\S]*?this\.activeTurn\?\.spec\?\.kind === "layer"/);
  assert.match(source, /for \(const token of this\.moveQueue\)[\s\S]*?this\.parseMove\(token, angles\)/);
  assert.match(source, /parseAlgorithm\(algorithm\)[\s\S]*?const angles = this\.getPendingOffsets\(\)/);
  assert.match(source, /applyMove\(token\)[\s\S]*?this\.parseMove\(token, this\.getPendingOffsets\(\)\)/);
  assert.match(source, /getAvailableMoves\(\)[\s\S]*?this\.isAligned\(this\.getPendingOffsets\(\)\)/);
});

test("Ghost Cube drag previews move live and pointer cancellation cannot commit", async () => {
  const source = await read("ghost-cube-engine.js");
  assert.match(source, /mode === "turn" && this\.dragState\.pick[\s\S]{0,180}updatePointerPreview/);
  assert.match(source, /dataset\.mousePreviewProgress/);
  assert.match(source, /this\.onMove\(token, \{ rendererHandled: true \}\)/);
  assert.match(source, /addEventListener\("pointercancel", this\.handlePointerCancel\)/);
  assert.match(source, /removeEventListener\("pointercancel", this\.handlePointerCancel\)/);
  const cancelStart = source.indexOf("this.handlePointerCancel =");
  const cancelEnd = source.indexOf("this.handleWheel =", cancelStart);
  assert.ok(cancelStart >= 0 && cancelEnd > cancelStart);
  assert.doesNotMatch(source.slice(cancelStart, cancelEnd), /this\.onMove\(/);
});

test("Redi Cube pointer cancellation never falls through to its click-to-turn handler", async () => {
  const source = await read("redi-engine.js");
  assert.match(source, /addEventListener\("pointercancel", this\.handlePointerCancel\)/);
  assert.match(source, /removeEventListener\("pointercancel", this\.handlePointerCancel\)/);
  const cancelStart = source.indexOf("this.handlePointerCancel =");
  const cancelEnd = source.indexOf("this.handleWheel =", cancelStart);
  assert.ok(cancelStart >= 0 && cancelEnd > cancelStart);
  assert.doesNotMatch(source.slice(cancelStart, cancelEnd), /applyCornerFromPointer|this\.onMove\(/);
  assert.match(source, /if \(this\.activeMove \|\| this\.moveQueue\.length\) return false;/);
  assert.match(source, /setAlgorithm\(algorithm\)[\s\S]*?this\.dragState = null;/);
  assert.match(source, /reset\(\)[\s\S]*?this\.dragState = null;/);
});

test("cubing.js pointer cancellation discards an unfinished app-owned turn gesture", async () => {
  const source = await read("app.js");
  const cancelStart = source.indexOf("const onPointerCancel =");
  const cancelEnd = source.indexOf('player.addEventListener("pointercancel", onPointerCancel', cancelStart);
  assert.ok(cancelStart >= 0 && cancelEnd > cancelStart);
  const cancelHandler = source.slice(cancelStart, cancelEnd);
  assert.doesNotMatch(cancelHandler, /dispatchPuzzlePress|syncNativeAlgorithm/);
  assert.match(cancelHandler, /turnPointer = null/);
  assert.match(cancelHandler, /pendingNativeTurnSync = false/);
  assert.match(source, /addEventListener\("pointercancel", onPointerCancel, true\)/);
  assert.match(source, /removeEventListener\("pointercancel", onPointerCancel, true\)/);
});

test("studio actions and the algorithm trainer wait for a validated renderer frame", async () => {
  const source = await read("app.js");
  assert.match(source, /function isViewerReady\(\)[\s\S]*?dataset\.rendererReady === "true"/);
  assert.match(source, /const enabled = Boolean\(ready && isViewerReady\(\)/);
  assert.match(source, /let ready = isViewerReady\(\) && Boolean\(state\.player \|\| state\.cubeRenderer\)/);
  assert.match(source, /const ready = isViewerReady\(\) && Boolean\(state\.player \|\| state\.cubeRenderer\)/);
  assert.match(source, /function applyMove\(move, options = \{\}\)[\s\S]*?!isViewerReady\(\)/);
});

test("session statistics count polyhedral scrambles and Baby FTO labels its local scramble accurately", async () => {
  const source = await read("app.js");
  assert.match(source, /state\.sessionMoves \+= countMoves\(scrambleText\)/);
  assert.match(source, /Baby FTO practice scramble generated \(local preliminary sequence\)/);
});

test("cube algorithm replacement clears an unfinished pointer drag", async () => {
  const source = await read("cube-engine.js");
  assert.match(source, /setAlgorithm\(algorithm[\s\S]*?this\.pointerTurn = null;\s*this\.dragState = null;/);
});

test("Redi Cube restores pivot-parented pieces before reset or algorithm replacement", async () => {
  const source = await read("redi-engine.js");
  assert.match(source, /cancelActiveMove\(\)\s*\{[\s\S]*?pivot\.remove\(piece\)[\s\S]*?this\.root\.add\(piece\)[\s\S]*?this\.root\.remove\(pivot\)/);
  assert.match(source, /setAlgorithm\(algorithm\)[\s\S]*?this\.cancelActiveMove\(\)/);
  assert.match(source, /reset\(\)[\s\S]*?this\.cancelActiveMove\(\)/);
  assert.match(source, /dispose\(\)[\s\S]*?this\.cancelActiveMove\(\)/);
});

test("shape-mod and Ghost Cube drags share canonical slice-direction mapping", async () => {
  const shape = await read("shape-mod-engine.js");
  const ghost = await read("ghost-cube-engine.js");
  const input = await read("turn-input.js");
  assert.match(shape, /resolveCubeLayerDragToken\(axisIndex, coordinate, axisMatch\.signedDot\)/);
  assert.match(shape, /normalAlignment = Math\.abs\(pick\.normal\.dot\(axis\)\)/);
  assert.match(ghost, /resolveCubeLayerDragToken\(axisIndex, coordinate, tangentialDistance\)/);
  assert.match(ghost, /if \(this\.isAligned\(\)\)[\s\S]*?isSideSticker/);
  assert.match(input, /const SLICE_DIRECTIONS = Object\.freeze\(\[1, 1, -1\]\)/);
});

test("cubing.js Turn mode resolves app-owned drags through the selected 3D vantage", async () => {
  const source = await read("app.js");
  const moveStart = source.indexOf("const onPointerMove =");
  const moveEnd = source.indexOf("const onPointerUp =", moveStart);
  assert.ok(moveStart >= 0 && moveEnd > moveStart);
  const moveHandler = source.slice(moveStart, moveEnd);
  const turnStart = moveHandler.indexOf("if (turnPointer && turnPointer.pointerId === event.pointerId)");
  assert.ok(turnStart >= 0);
  const turnBranch = moveHandler.slice(turnStart);
  assert.doesNotMatch(turnBranch, /stopPropagation|stopImmediatePropagation/);
  assert.match(source, /player\.experimentalDragInput = "none"/);
  assert.match(source, /player\.experimentalMovePressInput = "none"/);
  assert.match(source, /dispatchPuzzlePress\(\s*gesture\.startX/);
  assert.match(source, /vantage\.dispatchEvent\(new CustomEvent\("press"/);
  assert.match(source, /pendingNativeTurnSync && isAppend/);
  assert.match(source, /state\.sessionMoves \+= appendedMoves/);
  assert.match(source, /pendingNativeTurnSync\) return/);
});

test("shape-mod and Ghost Cube clear new drag diagnostics on disposal", async () => {
  const shape = await read("shape-mod-engine.js");
  const ghost = await read("ghost-cube-engine.js");
  assert.match(shape, /delete this\.host\.dataset\.mouseLastNormalAlignment/);
  assert.match(ghost, /"mouseLastDragAction"/);
});

test("Shape-mod renderer restores all pointer-down transforms before preview and cancellation", async () => {
  const source = await read("shape-mod-engine.js");
  assert.match(source, /restorePointerPreview\(drag\)\s*\{[\s\S]*?start\.piece\.group\.position\.copy\(start\.position\)[\s\S]*?start\.piece\.group\.quaternion\.copy\(start\.quaternion\)[\s\S]*?this\.pointerTurn = null/);
  assert.match(source, /this\.restorePointerPreview\(drag\);[\s\S]*?const startsByPiece = new Map/);
  assert.match(source, /handlePointerCancel = \(event\) => \{[\s\S]*?this\.restorePointerPreview\(drag\)/);
});

test("polyhedral Turn mode dispatches direction-aware native face presses without orbiting", async () => {
  const source = await read("app.js");
  assert.match(source, /player\.experimentalDragInput = "none"/);
  assert.match(source, /player\.experimentalMovePressInput = "none"/);
  assert.match(source, /player\.experimentalCurrentVantages\(\)/);
  assert.match(source, /vantage\.dispatchEvent\(new CustomEvent\("press"/);
  assert.match(source, /tangentialDirection = radialX \* dy - radialY \* dx/);
  assert.match(source, /const rightClick = gesture\.moved \? tangentialDirection < 0 : false/);
  assert.match(source, /player\.setPointerCapture\?\.\(event\.pointerId\)/);
});

test("switching back to Turn mode keeps cubing.js native drag and press trackers disabled", async () => {
  const source = await read("app.js");
  const start = source.indexOf("function setInteractionMode(mode)");
  const end = source.indexOf("\nfunction attachTwistyPlayerMouseOrbit", start);
  assert.ok(start >= 0 && end > start);
  const block = source.slice(start, end);
  assert.match(block, /embeddedPlayer\.experimentalDragInput = "none"/);
  assert.match(block, /embeddedPlayer\.experimentalMovePressInput = "none"/);
  assert.doesNotMatch(block, /mode === "turn" \? "auto"/);
  assert.doesNotMatch(block, /mode === "turn" \? "basic"/);
});
