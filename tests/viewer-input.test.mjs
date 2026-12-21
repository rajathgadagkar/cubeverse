import test from "node:test";
import assert from "node:assert/strict";
import {
  dragRequestsInverse,
  hitTestTwistyCanvas,
  orbitCameraFromDrag,
} from "../viewer-input.js";

const canvasAt = (getContext) => ({
  width: 100,
  height: 100,
  getBoundingClientRect: () => ({ left: 10, top: 20, width: 100, height: 100 }),
  getContext,
});

test("transparent 2D canvas pixels route a drag to camera orbit", () => {
  const canvas = canvasAt(() => ({
    getImageData: (_x, _y, width, height) => ({
      data: new Uint8ClampedArray(width * height * 4),
    }),
  }));
  assert.equal(hitTestTwistyCanvas([canvas], 60, 70), false);
});

test("opaque 2D canvas pixels route a drag to the puzzle turn bridge", () => {
  const canvas = canvasAt(() => ({
    getImageData: (_x, _y, width, height) => {
      const data = new Uint8ClampedArray(width * height * 4);
      for (let i = 3; i < data.length; i += 4) data[i] = 255;
      return { data };
    },
  }));
  assert.equal(hitTestTwistyCanvas([canvas], 60, 70), true);
});

test("dedicated WebGL canvases use a browser 2D snapshot of their displayed pixels", () => {
  let drawCalls = 0;
  const canvas = canvasAt((kind) => kind === "2d" ? null : {});
  canvas.ownerDocument = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        drawImage: () => { drawCalls += 1; },
        getImageData: (_x, _y, width, height) => {
          const data = new Uint8ClampedArray(width * height * 4);
          for (let i = 3; i < data.length; i += 4) data[i] = 255;
          return { data };
        },
      }),
    }),
  };
  assert.equal(hitTestTwistyCanvas([canvas], 60, 70), true);
  assert.equal(drawCalls, 1);
});

test("dedicated cubing.js WebGL canvases are hit-tested by alpha readback", () => {
  const gl = {
    RGBA: 0x1908,
    UNSIGNED_BYTE: 0x1401,
    getContextAttributes: () => ({ alpha: true }),
    readPixels: (_x, _y, width, height, _format, _type, data) => {
      for (let i = 3; i < width * height * 4; i += 4) data[i] = 255;
    },
  };
  const canvas = canvasAt((kind) => kind === "2d" ? null : gl);
  assert.equal(hitTestTwistyCanvas([canvas], 60, 70), true);
});

test("canvas security/readback failures preserve the turn path instead of breaking input", () => {
  const canvas = canvasAt(() => ({
    getImageData: () => { throw new Error("readback blocked"); },
  }));
  assert.equal(hitTestTwistyCanvas([canvas], 60, 70), null);
});

test("points outside the player canvases are reported as an unknown hit", () => {
  const canvas = canvasAt(() => null);
  assert.equal(hitTestTwistyCanvas([canvas], 500, 500), null);
});

test("inverse drag direction is measured from the selected back-view pane", () => {
  const backVantage = { left: 220, top: 0, width: 80, height: 80 };
  const wholePlayer = { left: 0, top: 0, width: 300, height: 300 };
  const localDirection = dragRequestsInverse(240, 20, 240, 40, backVantage);
  const wholePlayerDirection = dragRequestsInverse(240, 20, 240, 40, wholePlayer);
  assert.equal(localDirection, true);
  assert.equal(wholePlayerDirection, false);
  assert.equal(dragRequestsInverse(240, 20, 240, 0, backVantage), false);
});

test("camera drag updates are reversible and keep latitude away from a pole", () => {
  const next = orbitCameraFromDrag({ longitude: 350, latitude: 78 }, 40, 30);
  assert.equal(next.longitude, 332);
  assert.equal(next.latitude, 80);
  const reverse = orbitCameraFromDrag(next, -40, -30);
  assert.equal(reverse.longitude, 350);
  assert.equal(reverse.latitude, 68);
});

test("wheel zoom is smooth, bounded and reversible", async () => {
  const { zoomCameraFromWheel } = await import("../viewer-input.js");
  const initial = 6;
  const zoomIn = zoomCameraFromWheel(initial, -120);
  const zoomOut = zoomCameraFromWheel(zoomIn, 120);
  assert.ok(zoomIn < initial);
  assert.ok(Math.abs(zoomOut - initial) < 1e-9);
  assert.equal(zoomCameraFromWheel(3.1, -1200), 3);
  assert.equal(zoomCameraFromWheel(11.9, 1200), 12);
});
