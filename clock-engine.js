import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js";
import { createOrbitInertiaDriver, createTouchCameraController, normalizeCameraSensitivity, releasePointerCaptureSafely } from "./viewer-input.js";
import {
  applyClockMove,
  applyClockPinOnly,
  applyClockAlgorithm,
  createSolvedClockState,
  formatClockMoveForSelectedPins,
  generateClockScramble,
  getClockPinPresets,
  getClockStatus,
  getClockVisiblePins,
  invertClockAlgorithm,
  parseClockAlgorithm,
  setClockPinPreset,
  tokenizeClockAlgorithm,
} from "./clock-state.js";

const DEG = Math.PI / 180;
const BOARD_WIDTH = 4.0;
const DIAL_SPACING = 1.13;
const DIAL_RADIUS = 0.39;
const PIN_SPACING = 0.43;
const PIN_POSITIONS = [
  [-PIN_SPACING, PIN_SPACING],
  [PIN_SPACING, PIN_SPACING],
  [-PIN_SPACING, -PIN_SPACING],
  [PIN_SPACING, -PIN_SPACING],
];
const WHEEL_POSITIONS = [
  [-1.65, 1.65],
  [1.65, 1.65],
  [-1.65, -1.65],
  [1.65, -1.65],
];

function makeRoundedSquareShape(width, height, radius) {
  const left = -width / 2;
  const right = width / 2;
  const bottom = -height / 2;
  const top = height / 2;
  const shape = new THREE.Shape();
  shape.moveTo(left + radius, bottom);
  shape.lineTo(right - radius, bottom);
  shape.quadraticCurveTo(right, bottom, right, bottom + radius);
  shape.lineTo(right, top - radius);
  shape.quadraticCurveTo(right, top, right - radius, top);
  shape.lineTo(left + radius, top);
  shape.quadraticCurveTo(left, top, left, top - radius);
  shape.lineTo(left, bottom + radius);
  shape.quadraticCurveTo(left, bottom, left + radius, bottom);
  return shape;
}

function makeRoundedBoard() {
  const geometry = new THREE.ExtrudeGeometry(
    makeRoundedSquareShape(BOARD_WIDTH, BOARD_WIDTH, 0.28),
    {
      depth: 0.34,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.06,
      bevelThickness: 0.055,
      curveSegments: 12,
    },
  );
  geometry.translate(0, 0, -0.17);
  const material = new THREE.MeshStandardMaterial({
    color: 0x17232d,
    roughness: 0.58,
    metalness: 0.25,
    flatShading: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeFacePlate(z, back = false) {
  const plate = new THREE.Mesh(
    new THREE.ShapeGeometry(makeRoundedSquareShape(3.78, 3.78, 0.22)),
    new THREE.MeshStandardMaterial({
      color: back ? 0xd8d9d4 : 0xe7e8e2,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  plate.position.z = z;
  plate.renderOrder = 1;
  return plate;
}

function addLineCircle(parent, radius, color, z, tube = 0.016) {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 8, 72),
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.38,
      metalness: 0.28,
    }),
  );
  ring.position.z = z;
  parent.add(ring);
  return ring;
}

function makeHand(length, width, color, z, tail = 0) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, -tail);
  shape.lineTo(-width / 2, length * 0.62);
  shape.lineTo(0, length);
  shape.lineTo(width / 2, length * 0.62);
  shape.lineTo(width / 2, -tail);
  shape.closePath();
  const hand = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.42,
      metalness: 0.16,
      side: THREE.DoubleSide,
    }),
  );
  hand.position.z = z;
  return hand;
}

function makeDial(id, initialValue, back = false) {
  const group = new THREE.Group();
  const faceMaterial = new THREE.MeshStandardMaterial({
    color: back ? 0xf2eee2 : 0xfffdf4,
    roughness: 0.76,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  const face = new THREE.Mesh(new THREE.CircleGeometry(DIAL_RADIUS, 64), faceMaterial);
  face.position.z = 0.028;
  face.renderOrder = 2;
  group.add(face);
  addLineCircle(group, DIAL_RADIUS - 0.01, 0x303b43, 0.047, 0.018);
  addLineCircle(group, DIAL_RADIUS - 0.065, 0xaeb4ad, 0.05, 0.007);

  const tickPositions = [];
  for (let index = 0; index < 12; index += 1) {
    const angle = index * Math.PI / 6;
    const outer = DIAL_RADIUS - 0.095;
    const inner = DIAL_RADIUS - (index % 3 === 0 ? 0.16 : 0.125);
    tickPositions.push(
      Math.sin(angle) * inner, Math.cos(angle) * inner, 0.06,
      Math.sin(angle) * outer, Math.cos(angle) * outer, 0.06,
    );
  }
  const ticks = new THREE.BufferGeometry();
  ticks.setAttribute("position", new THREE.Float32BufferAttribute(tickPositions, 3));
  const tickMesh = new THREE.LineSegments(
    ticks,
    new THREE.LineBasicMaterial({ color: 0x46515a }),
  );
  tickMesh.renderOrder = 3;
  group.add(tickMesh);

  // A slightly longer 12-o'clock index keeps orientation legible at a glance.
  const twelveMarker = new THREE.Mesh(
    new THREE.BoxGeometry(0.035, 0.075, 0.012),
    new THREE.MeshStandardMaterial({ color: 0xd29c49, roughness: 0.38 }),
  );
  twelveMarker.position.set(0, DIAL_RADIUS - 0.115, 0.065);
  group.add(twelveMarker);

  const handGroup = new THREE.Group();
  handGroup.position.z = 0.075;
  const hand = makeHand(DIAL_RADIUS - 0.12, 0.045, 0xa33b37, 0.014, 0.055);
  const counterweight = new THREE.Mesh(
    new THREE.CircleGeometry(0.045, 20),
    new THREE.MeshStandardMaterial({ color: 0xa33b37 }),
  );
  counterweight.position.y = -0.035;
  counterweight.position.z = 0.012;
  handGroup.add(hand, counterweight);

  const pivot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.035, 24),
    new THREE.MeshStandardMaterial({ color: 0x3b4851, metalness: 0.38, roughness: 0.34 }),
  );
  pivot.rotation.x = Math.PI / 2;
  pivot.position.z = 0.1;
  group.add(handGroup, pivot);
  group.userData.dialId = id;
  group.userData.handGroup = handGroup;
  group.userData.back = back;
  group.userData.value = initialValue;
  return group;
}

function makePin(index, physicalUp, back = false) {
  const group = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.14, 0.055, 28),
    new THREE.MeshStandardMaterial({
      color: 0x495661,
      metalness: 0.42,
      roughness: 0.4,
    }),
  );
  base.rotation.x = Math.PI / 2;
  group.add(base);

  const postLength = physicalUp !== back ? 0.12 : 0.035;
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.085, postLength, 24),
    new THREE.MeshStandardMaterial({
      color: 0xd7a65d,
      metalness: 0.42,
      roughness: 0.32,
    }),
  );
  post.rotation.x = Math.PI / 2;
  post.position.z = back ? -postLength / 2 : postLength / 2;
  group.add(post);
  group.position.set(PIN_POSITIONS[index][0], PIN_POSITIONS[index][1], back ? -0.225 : 0.225);
  group.userData.pinIndex = index;
  group.userData.back = back;
  group.userData.post = post;
  group.userData.base = base;
  return group;
}

function makeWheel(index, back = false) {
  const group = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.TorusGeometry(0.155, 0.032, 8, 40),
    new THREE.MeshStandardMaterial({
      color: 0x9ba7ae,
      roughness: 0.34,
      metalness: 0.58,
    }),
  );
  group.add(outer);
  const inner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.1, 0.045, 32),
    new THREE.MeshStandardMaterial({
      color: 0x27333d,
      roughness: 0.42,
      metalness: 0.4,
    }),
  );
  inner.rotation.x = Math.PI / 2;
  group.add(inner);
  group.position.set(WHEEL_POSITIONS[index][0], WHEEL_POSITIONS[index][1], back ? -0.205 : 0.205);
  group.userData.wheelIndex = index;
  group.userData.back = back;
  return group;
}

function shortestDialDelta(from, to) {
  let delta = ((to - from + 18) % 12) - 6;
  if (delta === -6 && to - from > 0) delta = 6;
  return delta;
}

export class ClockRenderer {
  constructor(host, { onStateChange = null } = {}) {
    if (!(host instanceof HTMLElement)) throw new TypeError("A viewer host element is required.");
    this.host = host;
    this.onStateChange = typeof onStateChange === "function" ? onStateChange : () => {};
    this.initialState = createSolvedClockState();
    this.state = createSolvedClockState();
    this.moveQueue = [];
    this.activeMove = null;
    this.animationFrame = null;
    this.resizeObserver = null;
    this.dragState = null;
    this.disposed = false;
    this.pieces = [];
    this.dialGroups = Array(18);
    this.pinGroups = [[], []];
    this.wheelGroups = [[], []];
    this.theta = Math.PI / 4 + 0.06;
    this.phi = 1.06;
    this.orbitInertia = createOrbitInertiaDriver((delta) => {
      if (this.disposed) return;
      this.theta += delta.longitude * Math.PI / 180;
      this.phi = Math.max(0.16, Math.min(
        Math.PI - 0.16, this.phi + delta.latitude * Math.PI / 180,
      ));
      this.updateCamera();
      this.host.dataset.mouseOrbitInertiaFrames = String(
        Number(this.host.dataset.mouseOrbitInertiaFrames || 0) + 1,
      );
    });
    this.initialDistance = 7.6;
    this.distance = this.initialDistance;

    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.72));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.35);
    keyLight.position.set(4.5, 6.5, 8);
    this.scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x8ebbdc, 0.62);
    fillLight.position.set(-5, 2, -6);
    this.scene.add(fillLight);

    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);

    const canvas = this.renderer.domElement;
    canvas.dataset.engine = "three.js-clock";
    canvas.dataset.puzzle = "clock";
    canvas.setAttribute("aria-label", "Interactive two-sided eighteen-dial Clock puzzle");
    canvas.style.cssText = "width:100%;height:100%;display:block;touch-action:none";
    host.replaceChildren(canvas);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.createModel();
    this.bindControls();
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.renderFrame = this.renderFrame.bind(this);
    this.animationFrame = requestAnimationFrame(this.renderFrame);

    host.dataset.rendererReady = "true";
    host.dataset.renderer = "three.js-clock";
    host.dataset.engineVariant = "clock";
    host.dataset.clockDialCount = "18";
    host.dataset.clockIndependentDialCount = "14";
    host.dataset.clockSide = "front";
    host.dataset.clockSolved = "true";
    host.dataset.clockPins = "0000";
    this.publishState();
  }

  createModel() {
    this.root.add(makeRoundedBoard());
    this.root.add(makeFacePlate(0.205, false));
    this.root.add(makeFacePlate(-0.205, true));

    for (let index = 0; index < 18; index += 1) {
      const back = index >= 9;
      const visibleIndex = back ? index - 9 : index;
      const row = Math.floor(visibleIndex / 3);
      const column = visibleIndex % 3;
      const x = (column - 1) * DIAL_SPACING;
      const y = (1 - row) * DIAL_SPACING;
      const group = makeDial(index, 0, back);
      group.position.set(x, y, back ? -0.235 : 0.235);
      this.root.add(group);
      this.dialGroups[index] = group;
    }

    for (let index = 0; index < 4; index += 1) {
      const frontPin = makePin(index, this.state.pins[index], false);
      const backPin = makePin(index, this.state.pins[index], true);
      this.root.add(frontPin, backPin);
      this.pinGroups[0].push(frontPin);
      this.pinGroups[1].push(backPin);

      const frontWheel = makeWheel(index, false);
      const backWheel = makeWheel(index, true);
      this.root.add(frontWheel, backWheel);
      this.wheelGroups[0].push(frontWheel);
      this.wheelGroups[1].push(backWheel);
    }

    const frontBadge = new THREE.Mesh(
      new THREE.CircleGeometry(0.13, 32),
      new THREE.MeshStandardMaterial({ color: 0xb9c2c5, roughness: 0.5, metalness: 0.15 }),
    );
    frontBadge.position.set(0, 0, 0.18);
    this.root.add(frontBadge);
    const backBadge = frontBadge.clone();
    backBadge.material = frontBadge.material.clone();
    backBadge.position.z = -0.18;
    this.root.add(backBadge);
    this.syncVisuals();
  }

  getPendingState() {
    let pending = this.activeMove ? this.activeMove.nextState : this.state;
    pending = {
      dials: [...pending.dials],
      pins: [...pending.pins],
      side: pending.side,
    };
    for (const token of this.moveQueue) pending = applyClockMove(pending, token);
    return pending;
  }

  parseAlgorithm(algorithm) {
    return parseClockAlgorithm(algorithm, this.getPendingState());
  }

  applyAlgorithm(algorithm) {
    const tokens = this.parseAlgorithm(algorithm);
    this.moveQueue.push(...tokens);
    return tokens;
  }

  applyMove(token) {
    const move = tokenizeClockAlgorithm([token])[0];
    parseClockAlgorithm([move], this.getPendingState());
    this.moveQueue.push(move);
    return true;
  }

  applyImmediate(token) {
    this.state = applyClockMove(this.state, token);
  }

  setAlgorithm(algorithm) {
    const tokens = tokenizeClockAlgorithm(algorithm);
    let next = createSolvedClockState();
    for (const token of tokens) next = applyClockMove(next, token);
    this.state = next;
    this.moveQueue = [];
    this.activeMove = null;
    this.syncVisuals();
    this.publishState();
  }

  reset() {
    this.state = createSolvedClockState();
    this.moveQueue = [];
    this.activeMove = null;
    this.syncVisuals();
    this.publishState();
  }

  invertAlgorithm(tokens) {
    return invertClockAlgorithm(tokens);
  }

  generateScramble(random = Math.random) {
    return generateClockScramble(random, 9);
  }

  getStatus() {
    const status = getClockStatus(this.state);
    return {
      ...status,
      visibleDials: this.state.side === "front" ? status.frontDials : status.backDials,
    };
  }

  getAvailablePinPresets() {
    return getClockPinPresets();
  }

  setPinPreset(name) {
    if (this.activeMove || this.moveQueue.length) {
      throw new Error("Wait for the current Clock move sequence to finish before changing pins.");
    }
    this.state = setClockPinPreset(this.state, name);
    this.publishState();
    return this.getStatus();
  }

  makeMoveToken(amount) {
    return formatClockMoveForSelectedPins(this.state, amount);
  }

  createModelStatus() {
    const status = this.getStatus();
    this.host.dataset.clockSide = status.side;
    this.host.dataset.clockSolved = String(status.solved);
    this.host.dataset.clockPins = status.pins.map((value) => value ? "1" : "0").join("");
    this.host.dataset.clockDials = this.state.dials.join(",");
    this.host.dataset.clockVisibleDials = status.visibleDials.join(",");
    this.host.dataset.clockSelectedPreset = status.selectedPreset || "";
  }

  publishState() {
    this.createModelStatus();
    this.syncPinVisuals();
    this.onStateChange(this.getStatus());
  }

  syncPinVisuals() {
    const visiblePins = getClockVisiblePins(this.state);
    for (let index = 0; index < 4; index += 1) {
      const physicalUp = this.state.pins[index];
      const backUp = !physicalUp;
      const frontPost = this.pinGroups[0][index].userData.post;
      const backPost = this.pinGroups[1][index].userData.post;
      frontPost.scale.y = physicalUp ? 1 : 0.42;
      backPost.scale.y = backUp ? 1 : 0.42;
      frontPost.position.z = physicalUp ? 0.07 : 0.018;
      backPost.position.z = backUp ? -0.07 : -0.018;
    }
  }

  syncVisuals() {
    for (let index = 0; index < 18; index += 1) {
      const back = index >= 9;
      const value = this.state.dials[index];
      const hand = this.dialGroups[index]?.userData.handGroup;
      if (hand) {
        hand.rotation.z = (back ? 1 : -1) * value * Math.PI / 6;
      }
    }
    const target = this.state.side === "front" ? 0 : Math.PI;
    this.root.rotation.y = target;
    this.syncPinVisuals();
    this.createModelStatus();
  }

  updateAnimatedVisuals(progress) {
    if (!this.activeMove) return;
    const { fromState, nextState } = this.activeMove;
    for (let index = 0; index < 18; index += 1) {
      const delta = shortestDialDelta(fromState.dials[index], nextState.dials[index]);
      const value = fromState.dials[index] + delta * progress;
      const hand = this.dialGroups[index].userData.handGroup;
      const back = index >= 9;
      hand.rotation.z = (back ? 1 : -1) * value * Math.PI / 6;
    }
    const fromRotation = fromState.side === "front" ? 0 : Math.PI;
    const toRotation = nextState.side === "front" ? 0 : Math.PI;
    this.root.rotation.y = fromRotation + (toRotation - fromRotation) * progress;
  }

  startNextMove() {
    if (this.activeMove || !this.moveQueue.length) return;
    const token = this.moveQueue.shift();
    const nextState = applyClockMove(this.state, token);
    this.activeMove = {
      token,
      fromState: {
        dials: [...this.state.dials],
        pins: [...this.state.pins],
        side: this.state.side,
      },
      nextState,
      startedAt: performance.now(),
      duration: token === "y2" ? 390 : 260,
    };
    this.syncPinVisuals();
  }

  finishActiveMove() {
    if (!this.activeMove) return;
    this.state = this.activeMove.nextState;
    this.activeMove = null;
    this.syncVisuals();
    this.publishState();
  }

  updateCamera() {
    const sinPhi = Math.sin(this.phi);
    this.camera.position.set(
      this.distance * sinPhi * Math.sin(this.theta),
      this.distance * Math.cos(this.phi),
      this.distance * sinPhi * Math.cos(this.theta),
    );
    this.camera.lookAt(0, 0, 0);
  }

  resize() {
    if (this.disposed) return;
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.updateCamera();
  }

  bindControls() {
    const canvas = this.renderer.domElement;
    this.handlePointerDown = (event) => {
      if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
      this.orbitInertia?.stop();
      // Clock's pin and hour controls live in the move pad. A canvas drag is
      // always a camera gesture, including when Turn pieces mode is selected.
      this.dragState = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        lastAt: performance.now(),
        mode: "orbit",
      };
      canvas.setPointerCapture?.(event.pointerId);
      if (event.button === 2) event.preventDefault();
    };
    this.handlePointerMove = (event) => {
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      const dx = event.clientX - this.dragState.x;
      const dy = event.clientY - this.dragState.y;
      const now = performance.now();
      const elapsedMs = now - (this.dragState.lastAt || now);
      this.dragState.x = event.clientX;
      this.dragState.y = event.clientY;
      this.dragState.lastAt = now;
      if (this.dragState.mode === "orbit") {
        const sensitivity = normalizeCameraSensitivity(this.host.dataset.cameraSensitivity);
        this.host.dataset.mouseOrbitSensitivity = sensitivity.toFixed(2);
        this.orbitInertia?.sample(dx, dy, elapsedMs, sensitivity);
        this.theta -= dx * 0.008 * sensitivity;
        this.phi = Math.max(0.16, Math.min(
          Math.PI - 0.16, this.phi + dy * 0.008 * sensitivity,
        ));
        this.host.dataset.mouseOrbitMoves = String(Number(this.host.dataset.mouseOrbitMoves || 0) + 1);
        this.updateCamera();
      }
    };
    this.handlePointerUp = (event) => {
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      this.dragState = null;
      canvas.releasePointerCapture?.(event.pointerId);
      this.orbitInertia?.release();
    };
    this.handlePointerCancel = (event) => {
      this.orbitInertia?.stop();
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      this.dragState = null;
      releasePointerCaptureSafely(canvas, event.pointerId);
    };
    this.handleWheel = (event) => {
      event.preventDefault();
      this.distance = Math.max(4.7, Math.min(14, this.distance * Math.exp(event.deltaY * 0.001)));
      this.updateCamera();
    };
    this.touchCameraController = createTouchCameraController(canvas, {
      diagnosticsElement: this.host,
      getDistance: () => this.distance,
      setDistance: (distance) => {
        this.distance = distance;
        this.updateCamera();
      },
      getDistanceLimits: () => ({ min: 4.7, max: 14 }),
      getSensitivity: () => this.host.dataset.cameraSensitivity,
      inertia: this.orbitInertia,
      cancelActiveGesture: () => {
        this.dragState = null;
      },
      onOrbit: (dx, dy, sensitivity) => {
        this.theta -= dx * 0.008 * sensitivity;
        this.phi = Math.max(0.16, Math.min(
          Math.PI - 0.16, this.phi + dy * 0.008 * sensitivity,
        ));
        this.host.dataset.mouseOrbitMoves = String(
          Number(this.host.dataset.mouseOrbitMoves || 0) + 1,
        );
        this.updateCamera();
      },
    });
    canvas.addEventListener("pointerdown", this.handlePointerDown);
    canvas.addEventListener("pointermove", this.handlePointerMove);
    canvas.addEventListener("pointerup", this.handlePointerUp);
    canvas.addEventListener("pointercancel", this.handlePointerCancel);
    canvas.addEventListener("lostpointercapture", this.handlePointerCancel);
    canvas.addEventListener("wheel", this.handleWheel, { passive: false });
    this.handleContextMenu = (event) => event.preventDefault();
    canvas.addEventListener("contextmenu", this.handleContextMenu);
  }

  resetView() {
    this.orbitInertia?.stop();
    this.theta = Math.PI / 4 + 0.06;
    this.phi = 1.06;
    this.distance = this.initialDistance;
    this.updateCamera();
  }

  renderFrame(now) {
    if (this.disposed) return;
    this.startNextMove();
    if (this.activeMove) {
      const progress = Math.min(1, (now - this.activeMove.startedAt) / this.activeMove.duration);
      const eased = progress * progress * (3 - 2 * progress);
      this.updateAnimatedVisuals(eased);
      if (progress >= 1) this.finishActiveMove();
    }
    this.renderer.render(this.scene, this.camera);
    this.animationFrame = requestAnimationFrame(this.renderFrame);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.touchCameraController?.dispose();
    this.orbitInertia?.dispose();
    cancelAnimationFrame(this.animationFrame);
    this.resizeObserver?.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener("pointerdown", this.handlePointerDown);
    canvas.removeEventListener("pointermove", this.handlePointerMove);
    canvas.removeEventListener("pointerup", this.handlePointerUp);
    canvas.removeEventListener("pointercancel", this.handlePointerCancel);
    canvas.removeEventListener("lostpointercapture", this.handlePointerCancel);
    canvas.removeEventListener("wheel", this.handleWheel);
    canvas.removeEventListener("contextmenu", this.handleContextMenu);
    this.root.traverse((child) => {
      child.geometry?.dispose();
      if (Array.isArray(child.material)) child.material.forEach((material) => material.dispose());
      else child.material?.dispose();
    });
    this.renderer.dispose();
    this.host.replaceChildren();
    for (const key of [
      "rendererReady", "renderer", "engineVariant", "clockDialCount",
      "clockIndependentDialCount", "clockSide", "clockSolved", "clockPins",
      "clockDials", "clockVisibleDials", "clockSelectedPreset",
    ]) delete this.host.dataset[key];
    this.moveQueue = [];
    this.activeMove = null;
  }
}
