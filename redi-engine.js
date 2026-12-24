import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js";
import { createOrbitInertiaDriver, createTouchCameraController, normalizeCameraSensitivity, releasePointerCaptureSafely } from "./viewer-input.js";
import {
  REDI_CORNER_COORDS,
  REDI_CORNER_LABELS,
  REDI_EDGE_COORDS,
  applyRediMove,
  createSolvedRediState,
  describeRediMove,
  generateRediScramble,
  getRediCornerEdgeSlots,
  getRediStatus,
  invertRediAlgorithm,
  multiplyRediQuaternions,
  parseRediAlgorithm,
} from "./redi-state.js";

const PIECE_SPACING = 0.68;
const PIECE_SIZE = 0.635;
const STICKER_SIZE = 0.555;
const STICKER_CHAMFER = 0.105;
const DEG = Math.PI / 180;

const FACE_COLORS = {
  R: 0xe34f48,
  L: 0xf29a4e,
  U: 0xf3f0e7,
  D: 0xf2d14f,
  F: 0x36b68a,
  B: 0x467ed1,
};
const FACE_NORMALS = {
  R: [1, 0, 0], L: [-1, 0, 0],
  U: [0, 1, 0], D: [0, -1, 0],
  F: [0, 0, 1], B: [0, 0, -1],
};
const IDENTITY_QUATERNION = [0, 0, 0, 1];

function makeOctagonStickerGeometry(size = STICKER_SIZE, chamfer = STICKER_CHAMFER) {
  const half = size / 2;
  const cut = Math.min(chamfer, half * 0.4);
  const shape = new THREE.Shape();
  shape.moveTo(-half + cut, -half);
  shape.lineTo(half - cut, -half);
  shape.lineTo(half, -half + cut);
  shape.lineTo(half, half - cut);
  shape.lineTo(half - cut, half);
  shape.lineTo(-half + cut, half);
  shape.lineTo(-half, half - cut);
  shape.lineTo(-half, -half + cut);
  shape.closePath();
  return new THREE.ShapeGeometry(shape, 1);
}

const STICKER_GEOMETRY = makeOctagonStickerGeometry();

function makeCubieBody() {
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(PIECE_SIZE, PIECE_SIZE, PIECE_SIZE),
    new THREE.MeshStandardMaterial({
      color: 0x17222b,
      roughness: 0.54,
      metalness: 0.08,
      flatShading: true,
    }),
  );
  body.castShadow = true;
  body.receiveShadow = true;
  return body;
}

function makeSticker(face) {
  const sticker = new THREE.Mesh(
    STICKER_GEOMETRY,
    new THREE.MeshStandardMaterial({
      color: FACE_COLORS[face],
      roughness: 0.54,
      metalness: 0.015,
      side: THREE.DoubleSide,
    }),
  );
  const normal = new THREE.Vector3(...FACE_NORMALS[face]);
  sticker.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  sticker.position.copy(normal).multiplyScalar(PIECE_SIZE / 2 + 0.004);
  sticker.renderOrder = 2;
  return sticker;
}

function faceNamesForCoordinate(coordinate) {
  const faces = [];
  if (coordinate[0] !== 0) faces.push(coordinate[0] > 0 ? "R" : "L");
  if (coordinate[1] !== 0) faces.push(coordinate[1] > 0 ? "U" : "D");
  if (coordinate[2] !== 0) faces.push(coordinate[2] > 0 ? "F" : "B");
  return faces;
}

function makePieceGroup(kind, pieceId, coordinate) {
  const group = new THREE.Group();
  group.add(makeCubieBody());
  for (const face of faceNamesForCoordinate(coordinate)) {
    group.add(makeSticker(face));
  }

  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(PIECE_SIZE + 0.002, PIECE_SIZE + 0.002, PIECE_SIZE + 0.002)),
    new THREE.LineBasicMaterial({ color: 0x080d12, transparent: true, opacity: 0.92 }),
  );
  group.add(outline);
  group.position.set(
    coordinate[0] * PIECE_SPACING,
    coordinate[1] * PIECE_SPACING,
    coordinate[2] * PIECE_SPACING,
  );
  group.userData.pieceKind = kind;
  group.userData.pieceId = pieceId;
  if (kind === "corner") {
    group.userData.cornerIndex = pieceId;
    group.userData.cornerLabel = REDI_CORNER_LABELS[pieceId];
  }
  return group;
}

function quaternionForCorner(index, amount) {
  const coordinate = REDI_CORNER_COORDS[index];
  const axis = new THREE.Vector3(...coordinate).normalize();
  const quaternion = new THREE.Quaternion().setFromAxisAngle(axis, -amount * 2 * Math.PI / 3);
  return quaternion.normalize();
}

function quaternionFromArray(values) {
  return new THREE.Quaternion(values[0], values[1], values[2], values[3]).normalize();
}

function arrayFromQuaternion(quaternion) {
  const normalized = quaternion.clone().normalize();
  return [normalized.x, normalized.y, normalized.z, normalized.w];
}

function findEdgeSlotForPiece(state, pieceId) {
  return state.edges.indexOf(pieceId);
}

function edgePosition(state, pieceId) {
  const slot = findEdgeSlotForPiece(state, pieceId);
  if (slot < 0) throw new Error("A Redi edge piece has no valid slot.");
  const coordinate = REDI_EDGE_COORDS[slot];
  return new THREE.Vector3(
    coordinate[0] * PIECE_SPACING,
    coordinate[1] * PIECE_SPACING,
    coordinate[2] * PIECE_SPACING,
  );
}

export class RediCubeRenderer {
  constructor(host, { onStateChange = null, onMove = null } = {}) {
    if (!(host instanceof HTMLElement)) throw new TypeError("A viewer host element is required.");
    this.host = host;
    this.onStateChange = typeof onStateChange === "function" ? onStateChange : () => {};
    this.onMove = typeof onMove === "function" ? onMove : (move) => this.applyMove(move);
    this.initialState = createSolvedRediState();
    this.state = createSolvedRediState();
    this.moveQueue = [];
    this.activeMove = null;
    this.animationFrame = null;
    this.resizeObserver = null;
    this.dragState = null;
    this.disposed = false;
    this.cornerMeshes = [];
    this.edgeMeshes = [];
    this.theta = Math.PI / 4 + 0.08;
    this.phi = 1.02;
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
    this.initialDistance = 6.6;
    this.distance = this.initialDistance;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 80);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.72));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(4.5, 6.5, 8);
    this.scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x92bde0, 0.68);
    fillLight.position.set(-6, 2, -5);
    this.scene.add(fillLight);
    const rimLight = new THREE.DirectionalLight(0xffdca7, 0.38);
    rimLight.position.set(1, -5, 5);
    this.scene.add(rimLight);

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
    canvas.dataset.engine = "three.js-redi";
    canvas.dataset.puzzle = "redicube";
    canvas.setAttribute("aria-label", "Interactive 3D Redi Cube corner-turning puzzle");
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
    host.dataset.renderer = "three.js-redi";
    host.dataset.engineVariant = "redi";
    host.dataset.rediCornerCount = "8";
    host.dataset.rediEdgeCount = "12";
    host.dataset.rediCentreCount = "0";
    this.syncTransforms();
    this.publishState();
  }

  createModel() {
    // The dark internal shell is the non-piece core; the puzzle has no movable centres.
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(1.97, 1.97, 1.97),
      new THREE.MeshStandardMaterial({
        color: 0x111a22,
        roughness: 0.7,
        metalness: 0.02,
      }),
    );
    core.castShadow = true;
    core.receiveShadow = true;
    this.root.add(core);

    for (let index = 0; index < 8; index += 1) {
      const piece = makePieceGroup("corner", index, REDI_CORNER_COORDS[index]);
      this.root.add(piece);
      this.cornerMeshes.push(piece);
    }
    for (let index = 0; index < 12; index += 1) {
      const piece = makePieceGroup("edge", index, REDI_EDGE_COORDS[index]);
      piece.userData.solvedSlot = index;
      this.root.add(piece);
      this.edgeMeshes.push(piece);
    }
  }

  getPendingState() {
    let pending = this.activeMove ? this.activeMove.nextState : this.state;
    pending = {
      corners: [...pending.corners],
      edges: [...pending.edges],
      edgeOrientations: pending.edgeOrientations.map((value) => [...value]),
    };
    for (const token of this.moveQueue) pending = applyRediMove(pending, token);
    return pending;
  }

  parseAlgorithm(algorithm) {
    return parseRediAlgorithm(algorithm, this.getPendingState());
  }

  applyAlgorithm(algorithm) {
    const tokens = this.parseAlgorithm(algorithm);
    this.moveQueue.push(...tokens);
    return tokens;
  }

  applyMove(token) {
    const parsed = this.parseAlgorithm([token]);
    this.moveQueue.push(...parsed);
    return true;
  }

  setAlgorithm(algorithm) {
    const tokens = this.parseAlgorithmFromSolved(algorithm);
    this.dragState = null;
    this.cancelActiveMove();
    let next = createSolvedRediState();
    for (const token of tokens) next = applyRediMove(next, token);
    this.state = next;
    this.moveQueue = [];
    this.syncTransforms();
    this.publishState();
  }

  parseAlgorithmFromSolved(algorithm) {
    return parseRediAlgorithm(algorithm, this.initialState);
  }

  reset() {
    this.dragState = null;
    this.cancelActiveMove();
    this.state = createSolvedRediState();
    this.moveQueue = [];
    this.syncTransforms();
    this.publishState();
  }

  invertAlgorithm(tokens) {
    return invertRediAlgorithm(tokens);
  }

  generateScramble(length = 25, random = Math.random) {
    return generateRediScramble(random, length);
  }

  getStatus() {
    return getRediStatus(this.state);
  }

  getAvailableMoves() {
    return REDI_CORNER_LABELS.flatMap((corner) => [corner, corner + "'"]);
  }

  publishState() {
    const status = this.getStatus();
    this.host.dataset.rediSolved = String(status.solved);
    this.host.dataset.rediCorners = status.corners.join(",");
    this.host.dataset.rediEdges = status.edges.join(",");
    this.host.dataset.rediOrientedCorners = String(status.orientedCorners);
    this.host.dataset.rediSolvedEdges = String(status.solvedEdges);
    this.onStateChange(status);
  }

  getTargets(state) {
    const targets = new Map();
    for (let index = 0; index < 8; index += 1) {
      targets.set("corner:" + index, {
        position: new THREE.Vector3(
          REDI_CORNER_COORDS[index][0] * PIECE_SPACING,
          REDI_CORNER_COORDS[index][1] * PIECE_SPACING,
          REDI_CORNER_COORDS[index][2] * PIECE_SPACING,
        ),
        quaternion: quaternionForCorner(index, state.corners[index]),
      });
    }

    for (let pieceId = 0; pieceId < 12; pieceId += 1) {
      targets.set("edge:" + pieceId, {
        position: edgePosition(state, pieceId),
        quaternion: quaternionFromArray(state.edgeOrientations[pieceId]),
      });
    }
    return targets;
  }

  syncTransforms() {
    const targets = this.getTargets(this.state);
    for (const piece of this.cornerMeshes) {
      const target = targets.get("corner:" + piece.userData.pieceId);
      piece.position.copy(target.position);
      piece.quaternion.copy(target.quaternion);
    }
    for (const piece of this.edgeMeshes) {
      const target = targets.get("edge:" + piece.userData.pieceId);
      piece.position.copy(target.position);
      piece.quaternion.copy(target.quaternion);
    }
  }

  startNextMove() {
    if (this.activeMove || !this.moveQueue.length) return;
    const token = this.moveQueue.shift();
    const descriptor = describeRediMove(token);
    const nextState = applyRediMove(this.state, token);
    const movingEdgeIds = getRediCornerEdgeSlots(descriptor.cornerIndex)
      .map((slot) => this.state.edges[slot]);
    const pivot = new THREE.Group();
    this.root.add(pivot);

    const movingPieces = [
      this.cornerMeshes[descriptor.cornerIndex],
      ...movingEdgeIds.map((pieceId) => this.edgeMeshes[pieceId]),
    ];
    for (const piece of movingPieces) {
      this.root.remove(piece);
      pivot.add(piece);
    }

    const corner = REDI_CORNER_COORDS[descriptor.cornerIndex];
    const axis = new THREE.Vector3(...corner).normalize();
    const targetQuaternion = new THREE.Quaternion().setFromAxisAngle(
      axis,
      -descriptor.amount * 2 * Math.PI / 3,
    ).normalize();

    this.activeMove = {
      token,
      descriptor,
      nextState,
      pivot,
      movingPieces,
      targetQuaternion,
      startedAt: performance.now(),
      duration: 280,
    };
  }

  updateActiveMove(progress) {
    if (!this.activeMove) return;
    this.activeMove.pivot.quaternion.identity().slerp(this.activeMove.targetQuaternion, progress).normalize();
  }

  cancelActiveMove() {
    if (!this.activeMove) return;
    const { pivot, movingPieces } = this.activeMove;
    // A turn animation temporarily reparents the corner and its three incident
    // edges under a rotating pivot. Reparent before dropping the active move,
    // otherwise a reset/algorithm replacement leaves the pieces trapped there.
    for (const piece of movingPieces) {
      pivot.remove(piece);
      this.root.add(piece);
    }
    this.root.remove(pivot);
    this.activeMove = null;
  }

  finishActiveMove() {
    if (!this.activeMove) return;
    const { pivot, movingPieces, nextState } = this.activeMove;
    for (const piece of movingPieces) {
      pivot.remove(piece);
      this.root.add(piece);
    }
    this.root.remove(pivot);
    this.state = nextState;
    this.activeMove = null;
    this.syncTransforms();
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

  pickCornerFromPointer(clientX, clientY) {
    if (this.activeMove || this.moveQueue.length) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.camera.updateMatrixWorld(true);
    this.scene.updateMatrixWorld(true);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const intersections = this.raycaster.intersectObjects(this.cornerMeshes, true);
    if (!intersections.length) return null;
    let object = intersections[0].object;
    while (object && object.userData.cornerIndex === undefined) object = object.parent;
    return object?.userData?.cornerLabel || null;
  }

  applyCornerFromPointer(event) {
    const token = this.pickCornerFromPointer(event.clientX, event.clientY);
    if (!token) return false;
    this.host.dataset.mouseLastPointerPick = "picked";
    this.host.dataset.mouseLastCornerMove = token;
    this.onMove(token);
    return true;
  }
  bindControls() {
    const canvas = this.renderer.domElement;
    this.handlePointerDown = (event) => {
      if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
      this.orbitInertia?.stop();
      const forceOrbit = event.button !== 0 || event.shiftKey ||
        this.host.dataset.interactionMode === "orbit";
      const pickedCorner = forceOrbit ? null :
        this.pickCornerFromPointer(event.clientX, event.clientY);
      this.dragState = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        lastAt: performance.now(),
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
        mode: forceOrbit || !pickedCorner ? "orbit" : "corner-click",
        pickedCorner,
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
      if (Math.hypot(event.clientX - this.dragState.startX, event.clientY - this.dragState.startY) > 4) {
        this.dragState.moved = true;
      }
      this.dragState.x = event.clientX;
      this.dragState.y = event.clientY;
      this.dragState.lastAt = now;
      if (this.dragState.mode === "orbit" && this.dragState.moved) {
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
      const moved = this.dragState.moved;
      const mode = this.dragState.mode;
      const pickedCorner = this.dragState.pickedCorner;
      this.dragState = null;
      canvas.releasePointerCapture?.(event.pointerId);
      if (mode === "corner-click" && !moved && pickedCorner) {
        this.host.dataset.mouseLastPointerPick = "picked";
        this.host.dataset.mouseLastCornerMove = pickedCorner;
        this.onMove(pickedCorner);
      }
      if (mode === "orbit") this.orbitInertia?.release();
    };
    this.handlePointerCancel = (event) => {
      this.orbitInertia?.stop();
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      this.dragState = null;
      delete this.host.dataset.mouseLastCornerMove;
      releasePointerCaptureSafely(canvas, event.pointerId);
    };
    this.handleWheel = (event) => {
      event.preventDefault();
      this.distance = Math.max(4.5, Math.min(13, this.distance * Math.exp(event.deltaY * 0.001)));
      this.updateCamera();
    };
    this.touchCameraController = createTouchCameraController(canvas, {
      diagnosticsElement: this.host,
      getDistance: () => this.distance,
      setDistance: (distance) => {
        this.distance = distance;
        this.updateCamera();
      },
      getDistanceLimits: () => ({ min: 4.5, max: 13 }),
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
    this.theta = Math.PI / 4 + 0.08;
    this.phi = 1.02;
    this.distance = this.initialDistance;
    this.updateCamera();
  }

  renderFrame(now) {
    if (this.disposed) return;
    this.startNextMove();
    if (this.activeMove) {
      const progress = Math.min(1, (now - this.activeMove.startedAt) / this.activeMove.duration);
      const eased = progress * progress * (3 - 2 * progress);
      this.updateActiveMove(eased);
      if (progress >= 1) this.finishActiveMove();
    }
    this.renderer.render(this.scene, this.camera);
    this.animationFrame = requestAnimationFrame(this.renderFrame);
  }

  dispose() {
    if (this.disposed) return;
    this.cancelActiveMove();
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
      "rendererReady", "renderer", "engineVariant", "rediCornerCount",
      "rediEdgeCount", "rediCentreCount", "rediSolved", "rediCorners",
      "rediEdges", "rediOrientedCorners", "rediSolvedEdges",
    ]) delete this.host.dataset[key];
    this.moveQueue = [];
    this.activeMove = null;
  }
}
