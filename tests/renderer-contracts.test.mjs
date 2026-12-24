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
  assert.match(source, /if \(this\.activeMove \|\| this\.moveQueue\.length\) return null;/);
  assert.match(source, /setAlgorithm\(algorithm\)[\s\S]*?this\.dragState = null;/);
  assert.match(source, /reset\(\)[\s\S]*?this\.dragState = null;/);
});

test("cubing.js pointer cancellation is distinct from pointerup algorithm synchronization", async () => {
  const source = await read("app.js");
  const cancelStart = source.indexOf("const onPointerCancel =");
  const cancelEnd = source.indexOf('player.addEventListener("pointercancel", onPointerCancel', cancelStart);
  assert.ok(cancelStart >= 0 && cancelEnd > cancelStart);
  const cancel = source.slice(cancelStart, cancelEnd);
  assert.match(cancel, /turnPointer = null/);
  assert.match(cancel, /pendingNativeTurnSync = false/);
  assert.doesNotMatch(cancel, /dispatchPuzzlePress|syncNativeAlgorithm/);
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

test("cubing.js directional Turn mode uses the face-press bridge and not native orbit tracking", async () => {
  const source = await read("app.js");
  const start = source.indexOf("function setInteractionMode(mode)");
  const end = source.indexOf("\nfunction attachTwistyPlayerMouseOrbit", start);
  assert.ok(start >= 0 && end > start);
  const modeBlock = source.slice(start, end);
  assert.match(modeBlock, /embeddedPlayer\.experimentalDragInput = "none"/);
  assert.match(modeBlock, /embeddedPlayer\.experimentalMovePressInput = "none"/);
  assert.doesNotMatch(modeBlock, /mode === "turn" \? "auto"/);
  assert.doesNotMatch(modeBlock, /mode === "turn" \? "basic"/);

  const bridgeStart = source.indexOf("function attachTwistyPlayerMouseOrbit");
  const bridgeEnd = source.indexOf("\nfunction countMoves", bridgeStart);
  const bridge = source.slice(bridgeStart, bridgeEnd);
  assert.match(bridge, /dispatchPuzzlePress/);
  assert.match(bridge, /player\.experimentalDragInput = "none"/);
  assert.match(bridge, /player\.experimentalMovePressInput = "none"/);
  assert.match(bridge, /vantage\.dispatchEvent\(new CustomEvent\("press"/);
  assert.match(bridge, /split\(\/\\s\+\/\)/);
  assert.match(bridge, /pendingNativeTurnSync && isAppend/);
  assert.match(bridge, /state\.sessionMoves \+= appendedMoves/);
});

test("cubing.js pointercancel discards a pending face press", async () => {
  const source = await read("app.js");
  const cancelStart = source.indexOf("const onPointerCancel =");
  const cancelEnd = source.indexOf('player.addEventListener("pointercancel", onPointerCancel', cancelStart);
  assert.ok(cancelStart >= 0 && cancelEnd > cancelStart);
  const cancel = source.slice(cancelStart, cancelEnd);
  assert.match(cancel, /turnPointer = null/);
  assert.match(cancel, /pendingNativeTurnSync = false/);
  assert.doesNotMatch(cancel, /dispatchPuzzlePress|syncNativeAlgorithm/);
});

test("browser smoke checks require true polyhedral drags with native trackers disabled", async () => {
  const source = await read("tests/viewer-smoke.mjs");
  assert.match(source, /mouseTurnMode !== "cubing\.js-press-bridge"/);
  assert.match(source, /nativeInput\.dragInput !== "none"/);
  assert.match(source, /nativeInput\.movePressInput !== "none"/);
  assert.match(source, /nativeDrag\.gesture !== "drag"/);
  assert.match(source, /restoredNativeDrag\.gesture !== "drag"/);
  assert.match(source, /babyMouse\.gesture !== "drag"/);
});

test("Cubing.js puzzle hits use its native legal-move control targets", async () => {
  const source = await read("viewer-input.js");
  const app = await read("app.js");
  assert.match(source, /raycaster\.intersectObjects\(targets\)/);
  assert.match(source, /dragProgressAlongTangent/);
  assert.match(app, /experimentalCurrentThreeJSPuzzleObject\(\)/);
  assert.match(app, /experimentalGetControlTargets\?\.\(\)/);
  assert.match(app, /three\.Raycaster/);
});

test("cubing.js polyhedral face drags preview and commit a legal PG3D turn", async () => {
  const app = await read("app.js");
  assert.match(app, /puzzleObject\.getClosestMoveToAxis\(intersection\.point/);
  assert.match(app, /puzzleObject\.movingObj/);
  assert.match(app, /movingObject\.quaternion\.setFromAxisAngle/);
  assert.match(app, /dragProgressAlongTangent\(/);
  assert.match(app, /player\.experimentalAddMove\(move\)/);
  assert.match(app, /player\.jumpToEnd\(\)/);
  assert.match(app, /restoreCubingDragPreview\(gesture\)/);
  const smoke = await read("tests/viewer-smoke.mjs");
  assert.match(smoke, /nativeDrag\.preview\?\.mode !== "live-cubing-pg3d"/);
  assert.match(smoke, /babyMouse\.preview\?\.mode !== "live-cubing-pg3d"/);
});

test("Cubing.js face-press direction uses the selected front/back vantage", async () => {
  const source = await read("app.js");
  assert.match(source, /const vantage = vantageAt\(gesture\.startX, gesture\.startY\)/);
  assert.match(source, /dragRequestsInverse\([\s\S]*?rect/);
  assert.match(source, /raycastTwistyTargets\(/);
  assert.match(source, /hitTestPuzzleSurface\(/);
  assert.match(source, /activateOrbitFromTurnPointer\(gesture(?:,\s*[^)]*)?\)/);
});

test("Redi Cube auto-orbits on background drag but keeps corner turns click-based", async () => {
  const source = await read("redi-engine.js");
  assert.match(source, /pickCornerFromPointer\(clientX, clientY\)/);
  assert.match(source, /const pickedCorner = forceOrbit \? null :\s*this\.pickCornerFromPointer/);
  assert.match(source, /mode: forceOrbit \|\| !pickedCorner \? "orbit" : "corner-click"/);
  assert.match(source, /if \(mode === "corner-click" && !moved && pickedCorner\)/);
});

test("Clock canvas pointer cancellation clears its independent orbit gesture", async () => {
  const source = await read("clock-engine.js");
  assert.match(source, /mode: "orbit"/);
  assert.match(source, /this\.handlePointerCancel = \(event\) =>/);
  assert.match(source, /removeEventListener\("pointercancel", this\.handlePointerCancel\)/);
});

test("cubing.js turn and background gestures use one pointer bridge from initialisation", async () => {
  const source = await read("app.js");
  assert.match(source, /experimentalDragInput: "none"/);
  assert.match(source, /experimentalMovePressInput: "none"/);
  assert.match(source, /surfaceHit === false/);
  assert.match(source, /gesture\.hitPromise = hitTestPuzzleSurface/);
  assert.match(source, /host\.dataset\.mouseGestureTarget = "background"/);
  assert.match(source, /host\.dataset\.mouseGestureTarget = "puzzle"/);
  assert.match(source, /cameraCoordinates = await player\.experimentalModel/);
});

test("renderer loading and failure states expose accessible busy status", async () => {
  const app = await read("app.js");
  const html = await read("index.html");
  assert.match(app, /setAttribute\("aria-busy", "true"\)/);
  assert.match(app, /viewer-loading-caption/);
  assert.match(app, /setAttribute\("aria-busy", "false"\)/);
  assert.match(app, /setAttribute\("aria-busy", String\(puzzle\.status/);
  assert.match(html, /\.viewer-spinner/);
  assert.match(html, /prefers-reduced-motion:reduce/);
});

test("cubing.js viewer bridge zooms with wheel input and removes the listener on dispose", async () => {
  const source = await read("app.js");
  assert.match(source, /const onWheel = \(event\) =>/);
  assert.match(source, /player\.cameraDistance = cameraDistance/);
  assert.match(source, /addEventListener\("wheel", onWheel, \{ passive: false \}\)/);
  assert.match(source, /removeEventListener\("wheel", onWheel\)/);
});


test("cubing.js camera controls provide touch pinch zoom and damped orbit inertia", async () => {
  const app = await read("app.js");
  const input = await read("viewer-input.js");
  assert.match(app, /orbitVelocityFromDrag\(/);
  assert.match(app, /advanceOrbitWithInertia\(/);
  assert.match(app, /zoomCameraFromPinch\(/);
  assert.match(app, /const beginTouchPinch = \(event\) =>/);
  assert.match(app, /touchGesture\?\.mode === "pinch"/);
  assert.match(app, /touchGesture\?\.mode === "orbit"/);
  assert.match(app, /restoreCubingDragPreview\(turnPointer\)/);
  assert.match(app, /host\.dataset\.mouseOrbitInertiaFrames/);
  assert.match(app, /stopOrbitInertia\(\);[\s\S]*?touchPointers\.clear\(\)/);
  assert.match(input, /export function orbitVelocityFromDrag/);
  assert.match(input, /export function advanceOrbitWithInertia/);
  assert.match(input, /export function zoomCameraFromPinch/);
});


test("custom Three.js renderers share one bounded inertial orbit controller", async () => {
  const input = await read("viewer-input.js");
  assert.match(input, /export function createOrbitInertiaDriver/);
  for (const path of [
    "cube-engine.js",
    "shape-mod-engine.js",
    "ghost-cube-engine.js",
    "square1-engine.js",
    "clock-engine.js",
    "redi-engine.js",
  ]) {
    const source = await read(path);
    assert.match(source, /import \{[^}]*createOrbitInertiaDriver[^}]*\} from "\.\/viewer-input\.js";/);
    assert.match(source, /this\.orbitInertia = createOrbitInertiaDriver/);
    assert.match(source, /this\.orbitInertia\?\.sample\(dx, dy, elapsedMs, sensitivity\)/);
    assert.match(source, /this\.orbitInertia\?\.release\(\)/);
    assert.match(source, /this\.orbitInertia\?\.stop\(\)/);
    assert.match(source, /this\.orbitInertia\?\.dispose\(\)/);
    assert.match(source, /mouseOrbitInertiaFrames/);
  }
});


test("custom Three.js renderers recover from unexpected pointer-capture loss", async () => {
  const input = await read("viewer-input.js");
  assert.match(input, /export function releasePointerCaptureSafely/);
  assert.match(input, /target\.hasPointerCapture\(pointerId\)/);
  assert.match(input, /target\.addEventListener\("lostpointercapture", onPointerCancel, true\)/);
  assert.match(input, /target\.removeEventListener\("lostpointercapture", onPointerCancel, true\)/);
  for (const path of [
    "cube-engine.js", "shape-mod-engine.js", "ghost-cube-engine.js",
    "square1-engine.js", "clock-engine.js", "redi-engine.js",
  ]) {
    const renderer = await read(path);
    assert.match(renderer, /addEventListener\("lostpointercapture", this\.handlePointerCancel\)/);
    assert.match(renderer, /removeEventListener\("lostpointercapture", this\.handlePointerCancel\)/);
    assert.match(renderer, /releasePointerCaptureSafely\(canvas, event\.pointerId\)/);
  }
});

test("custom Three.js lost capture after pointerup does not cancel orbit inertia", async () => {
  for (const path of [
    "cube-engine.js", "shape-mod-engine.js", "ghost-cube-engine.js",
    "square1-engine.js", "clock-engine.js", "redi-engine.js",
  ]) {
    const source = await read(path);
    const start = source.indexOf("this.handlePointerCancel =");
    const end = source.indexOf("this.handleWheel =", start);
    assert.ok(start >= 0 && end > start, path + " must define pointer cancellation");
    const cancel = source.slice(start, end);
    assert.match(cancel, /if \(!this\.dragState \|\| this\.dragState\.pointerId !== event\.pointerId\) return;\s*this\.orbitInertia\?\.stop\(\)/,
      path + " must ignore a late lostpointercapture after pointerup");
  }
});

test("cubing.js recovers from capture loss without cancelling an async pointer-up", async () => {
  const app = await read("app.js");
  assert.match(app, /turnPointer\.pointerUp = true;[\s\S]*?if \(gesture\.hitPromise\) await gesture\.hitPromise/);
  assert.match(app, /const onLostPointerCapture = \(event\) => \{[\s\S]*?turnPointer\.pointerUp\) return;[\s\S]*?onPointerCancel\(event\)/);
  assert.match(app, /addEventListener\("lostpointercapture", onLostPointerCapture, true\)/);
  assert.match(app, /removeEventListener\("lostpointercapture", onLostPointerCapture, true\)/);
  assert.match(app, /releasePointerCaptureSafely\(player, event\.pointerId\)/);
});

test("NxN and Mirror Cube drag rotation uses a unit tangent at every sticker position", async () => {
  const source = await read("cube-engine.js");
  const start = source.indexOf("dragProjection(pick, deltaX, deltaY)");
  const end = source.indexOf("moveTokenFromDrag(", start);
  assert.ok(start >= 0 && end > start);
  const projection = source.slice(start, end);
  const normalize = projection.indexOf("tangent.normalize()");
  const dragDot = projection.indexOf("const dragDot = dragLocal.dot(tangent)");
  assert.ok(normalize >= 0 && dragDot > normalize,
    "the tangent must be normalized before measuring drag distance");
});

test("shape-mod drag uses projected tangential pixels instead of raw screen distance", async () => {
  const source = await read("shape-mod-engine.js");
  assert.match(source, /const projectedDistance = projectedDrag\.length\(\)/);
  assert.match(source, /tangentialDistance: signedDot \* projectedDistance/);
  assert.match(source, /tangentialDistance: axisMatch.tangentialDistance/);
  assert.match(source, /\) \* 0\.45;\s*const fraction = dragTurnProgress\(projection\.tangentialDistance, quarterTurnPixels\)/);
  assert.match(source, /preview\.fraction >= 0\.18/);
  assert.doesNotMatch(source, /Math\.abs\(projection\.signedDot\) \* Math\.hypot\(deltaX, deltaY\)/);
});

test("Mirror Cube face stickers match their physical rectangular face orientation", async () => {
  const source = await read("cube-engine.js");
  const xFaceStart = source.indexOf("if (axis === 0) {");
  const yFaceStart = source.indexOf("} else if (axis === 1) {", xFaceStart);
  const zFaceStart = source.indexOf("} else {", yFaceStart);
  assert.ok(xFaceStart >= 0 && yFaceStart > xFaceStart && zFaceStart > yFaceStart);
  assert.match(source.slice(xFaceStart, yFaceStart),
    /stickerScale\.set\(cubie\.scale\.z \* stickerInset, cubie\.scale\.y \* stickerInset, 1\)/);
  assert.match(source.slice(yFaceStart, zFaceStart),
    /stickerScale\.set\(cubie\.scale\.x \* stickerInset, cubie\.scale\.z \* stickerInset, 1\)/);
  assert.match(source.slice(zFaceStart, zFaceStart + 220),
    /stickerScale\.set\(cubie\.scale\.x \* stickerInset, cubie\.scale\.y \* stickerInset, 1\)/);
});

test("Square-1 insets every exterior sticker quad independently", async () => {
  const source = await read("square1-engine.js");
  assert.match(source, /function insetQuadSurfacePositions\(positions, inset\)/);
  assert.match(source, /positions\.length % 18/);
  assert.match(source, /for \(let start = 0; start < positions\.length; start \+= 18\)/);
  assert.match(source, /const cornerOffsets = \[0, 3, 6, 15\]/);
  assert.match(source, /buildBufferGeometry\(insetQuadSurfacePositions\(positions, STICKER_INSET\)\)/);
});

test("Square-1 slash drag remains a deliberate short vertical gesture", async () => {
  const source = await read("square1-engine.js");
  assert.match(source, /progress = dragTurnProgress\(deltaY, quarterTurnPixels \* 0\.38\)/);
  assert.match(source, /Math\.abs\(deltaY\) < quarterTurnPixels \* 0\.18/);
  assert.match(source, /preview\.progress >= 0\.2/);
});

test("face-turn drag distance is shared across NxN, shape-mod, Ghost Cube and Square-1", async () => {
  const input = await read("viewer-input.js");
  assert.match(input, /export function getDragPixelsPerQuarterTurn/);
  assert.match(input, /export function dragTurnProgress/);
  for (const path of ["cube-engine.js", "shape-mod-engine.js", "ghost-cube-engine.js", "square1-engine.js"]) {
    const renderer = await read(path);
    assert.match(renderer, /getDragPixelsPerQuarterTurn\(/, path + " must use zoom-aware drag distance");
    assert.match(renderer, /dragTurnProgress\(/, path + " must use shared drag progress");
  }
});

test("viewer error recovery disposes custom player input before removing the player", async () => {
  const app = await read("app.js");
  const start = app.indexOf("function showViewerError(");
  const end = app.indexOf("function loadCubeEngineModule(", start);
  assert.ok(start >= 0 && end > start);
  const errorHandler = app.slice(start, end);
  const wrappedPlayerCleanup = errorHandler.indexOf("state.cubeRenderer?.player?._cubeverseDisposeInteraction?.()");
  const playerRemove = errorHandler.indexOf("state.cubeRenderer?.dispose()");
  const nativeCleanup = errorHandler.indexOf("state.player?._cubeverseDisposeInteraction?.()");
  const nativeRemove = errorHandler.indexOf("state.player?.remove()");
  assert.ok(wrappedPlayerCleanup >= 0 && playerRemove > wrappedPlayerCleanup);
  assert.ok(nativeCleanup >= 0 && nativeRemove > nativeCleanup);
});

test("selecting another puzzle clears a stale asynchronous scramble button label", async () => {
  const app = await read("app.js");
  const start = app.indexOf("function selectPuzzle(id)");
  const ready = app.indexOf('$("puzzle-title").textContent = puzzle.name;', start);
  const controls = app.indexOf("updatePuzzleControls(false);", ready);
  assert.ok(start >= 0 && ready > start && controls > ready);
  const selection = app.slice(start, controls + "updatePuzzleControls(false);".length);
  assert.match(selection, /\$\("scramble-btn"\)\.innerHTML = "⤨ &nbsp; Scramble"/);
  assert.ok(selection.indexOf('$("scramble-btn").innerHTML') <
    selection.indexOf("updatePuzzleControls(false)"));
});

test("Baby FTO renderer is owned by the app before its first asynchronous render wait", async () => {
  const app = await read("app.js");
  const start = app.indexOf("const renderer = new module.BabyFTORenderer");
  const readyWait = app.indexOf("await waitForTwistyRender(renderer.player, revision)", start);
  const ownership = app.indexOf("state.cubeRenderer = renderer;", start);
  assert.ok(start >= 0 && ownership > start && readyWait > ownership,
    "Baby FTO must register its renderer before awaiting the first frame");
  const beforeWait = app.slice(start, readyWait);
  assert.match(beforeWait, /state\.player = null/);
});

test("viewer instruction strip is removed without breaking puzzle metadata updates", async () => {
  const html = await read("index.html");
  const app = await read("app.js");
  assert.doesNotMatch(html, /class="viewer-help"/);
  assert.match(html, /id="viewer-puzzle-code" hidden/);
  assert.match(app, /\$\("viewer-puzzle-code"\)\.textContent/);
});

test("custom renderer canvases attach the shared pinch controller and read live sensitivity", async () => {
  const input = await read("viewer-input.js");
  assert.match(input, /export function createTouchCameraController/);
  assert.match(input, /zoomCameraFromPinch\(/);
  assert.match(input, /options\.cancelActiveGesture\?\.\(\)/);
  assert.match(input, /options\.getDistanceLimits\(\)/);
  assert.match(input, /options\.inertia\?\.release\?\.\(\)/);
  for (const path of [
    "cube-engine.js",
    "shape-mod-engine.js",
    "ghost-cube-engine.js",
    "square1-engine.js",
    "clock-engine.js",
    "redi-engine.js",
  ]) {
    const source = await read(path);
    assert.match(source, /createTouchCameraController\(canvas/);
    assert.match(source, /getDistance: \(\) => this\.distance/);
    assert.match(source, /setDistance: \(distance\) =>/);
    assert.match(source, /getDistanceLimits: \(\) =>/);
    assert.match(source, /getSensitivity: \(\) => this\.host\.dataset\.cameraSensitivity/);
    assert.match(source, /cancelActiveGesture: \(\) =>/);
    assert.match(source, /touchCameraController\?\.dispose\(\)/);
    assert.match(source, /normalizeCameraSensitivity\(this\.host\.dataset\.cameraSensitivity\)/);
  }
});

test("camera sensitivity control persists and updates active camera gestures", async () => {
  const app = await read("app.js");
  const html = await read("index.html");
  assert.match(app, /cameraSensitivity: 1/);
  assert.match(app, /function setCameraSensitivity\(value, persist = true\)/);
  assert.match(app, /localStorage\.setItem\("cubeverse-camera-sensitivity"/);
  assert.match(app, /localStorage\.getItem\("cubeverse-camera-sensitivity"/);
  assert.match(app, /host\.dataset\.cameraSensitivity = String\(state\.cameraSensitivity\)/);
  assert.match(app, /camera\.cameraSensitivity|host\.dataset\.mouseOrbitSensitivity/);
  assert.match(html, /id="camera-sensitivity"/);
  assert.match(html, /id="camera-sensitivity-value"/);
});

test("cubing.js viewers use one full-stage viewport instead of a competing back-view inset", async () => {
  const app = await read("app.js");
  const baby = await read("baby-fto-engine.js");
  const smoke = await read("tests/viewer-smoke.mjs");
  const html = await read("index.html");
  assert.match(html, /\.viewer-host\{[^}]*min-width:0[^}]*overflow:hidden/);
  assert.match(html, /\.viewer-host twisty-player\{[^}]*min-width:0[^}]*overflow:hidden/);
  assert.match(app, /backView: "none"/);
  assert.match(baby, /backView: "none"/);
  assert.doesNotMatch(app, /backView: "top-right"/);
  assert.doesNotMatch(baby, /backView: "top-right"/);
  assert.match(smoke, /experimentalModel\.backView\.get\(\)/);
  assert.match(smoke, /experimentalModel\.controlPanel\.get\(\)/);
  assert.match(smoke, /experimentalModel\.viewerLink\.get\(\)/);
  assert.match(smoke, /model\.backView !== "none" \|\| model\.controlPanel !== "none"/);
  assert.match(smoke, /babyFto\.backView !== "none" \|\| babyFto\.controlPanel !== "none"/);
  assert.match(smoke, /model\.canvases !== 1/);
  assert.match(smoke, /babyFto\.canvasCount !== 1/);
});

test("puzzle-specific move pads bind controls only inside the active panel", async () => {
  const app = await read("app.js");
  const start = app.indexOf("function renderMovePad(puzzle)");
  const end = app.indexOf("\nfunction setAlgorithm(", start);
  assert.ok(start >= 0 && end > start);
  const movePad = app.slice(start, end);
  assert.doesNotMatch(movePad, /document\.querySelectorAll\("\[data-move\]"\)/);
  assert.match(movePad, /\$\("move-grid"\)\.querySelectorAll\("\[data-move\]"\)/);
});

test("cubing.js models are not marked ready until the hidden control row releases the full viewport", async () => {
  const app = await read("app.js");
  assert.match(app, /async function waitForTwistyViewportLayout\(player, revision/);
  assert.match(app, /wrapper\?\.classList\.contains\("controls-none"\)/);
  assert.match(app, /vantageBounds\[0\]\.height >= playerRect\.height \* 0\.9/);
  assert.match(app, /canvasBounds\[0\]\.height >= playerRect\.height \* 0\.9/);
  const babyReady = app.indexOf("const babyViewport = await waitForTwistyViewportLayout");
  const babyMarked = app.indexOf('host.dataset.rendererReady = "true"', babyReady);
  const standardReady = app.indexOf("const fullViewport = await waitForTwistyViewportLayout");
  const standardMarked = app.indexOf('host.dataset.rendererReady = "true"', standardReady);
  assert.ok(babyReady >= 0 && babyMarked > babyReady);
  assert.ok(standardReady >= 0 && standardMarked > standardReady);
});

test("NxN renderers publish deterministic turn-queue idle state for visual verification", async () => {
  const cube = await read("cube-engine.js");
  assert.match(cube, /publishMotionState\(\)/);
  assert.match(cube, /dataset\.rendererMotion = this\.activeTurn \|\| queued \? "busy" : "idle"/);
  assert.match(cube, /dataset\.rendererQueuedTurns = String\(queued\)/);
  assert.match(cube, /this\.publishMotionState\(\);\s*return true;/);
  assert.match(cube, /delete this\.host\.dataset\.rendererMotion/);
  const smoke = await read("tests/viewer-smoke.mjs");
  assert.match(smoke, /dataset\.rendererMotion === "busy"/);
  assert.match(smoke, /dataset\.rendererQueuedTurns === "0"/);
});


test("Square-1 face stickers are inset from each piece body to expose wedge boundaries", async () => {
  const source = await read("square1-engine.js");
  const smoke = await read("tests/viewer-smoke.mjs");
  assert.match(source, /const STICKER_INSET = 0\.965/);
  assert.match(source, /const stickerCentre = \[\.\.\.outer, \.\.\.inner\]\.reduce/);
  assert.match(source, /const stickerOuter = outer\.map\(insetPoint\)/);
  assert.match(source, /const stickerInner = inner\.map\(insetPoint\)/);
  assert.match(source, /function insetQuadSurfacePositions\(positions, inset\)/);
  assert.match(source, /buildBufferGeometry\(insetQuadSurfacePositions\(positions, STICKER_INSET\)\)/);
  assert.match(source, /group\.userData\.stickerInset = STICKER_INSET/);
  assert.match(source, /dataset\.square1StickerInset = String\(STICKER_INSET\)/);
  assert.match(smoke, /square1\.stickerInset/);
});


test("Square-1 move-pad legality is computed from the active and queued state", async () => {
  const source = await read("square1-engine.js");
  const state = await read("square1-state.js");
  const start = source.indexOf("getAvailableMoves() {");
  const end = source.indexOf("\n  targetTransforms(", start);
  assert.ok(start >= 0 && end > start);
  const method = source.slice(start, end);
  assert.match(method, /getSquare1AvailableMoves\(this\.getPendingState\(\)\)/);
  assert.match(state, /export function getSquare1AvailableMoves\(state\)/);
  assert.match(state, /if \(isSquare1SlashLegal\(state\)\) moves\.push\("\/"\)/);
});
