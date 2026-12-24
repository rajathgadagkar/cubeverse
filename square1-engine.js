import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js";
import { createOrbitInertiaDriver, createTouchCameraController, dragTurnProgress, getDragPixelsPerQuarterTurn, normalizeCameraSensitivity, releasePointerCaptureSafely } from "./viewer-input.js";
import {
  applySquare1Move,
  createSolvedSquare1State,
  generateSquare1Scramble,
  getSquare1LayerPieces,
  getSquare1AvailableMoves,
  getSquare1ShapeStatus,
  invertSquare1Algorithm,
  parseSquare1Algorithm,
  tokenizeSquare1Algorithm,
} from "./square1-state.js";

const SLOT_START_DEGREES = 15;
const LAYER_PIECE_HALF_HEIGHT = 0.49;
const LAYER_CENTRE_Y = 0.96;
const INNER_RADIUS = 0.20;
const OUTER_HALF_SIZE = 1.5;
// Leave a narrow dark body border around each sticker so individual wedge cuts
// remain legible from the top and bottom views, not only around the outer wall.
const STICKER_INSET = 0.965;
const DEG = Math.PI / 180;

const FACE_COLORS = {
  right: 0xe64b4b,
  left: 0xf18c43,
  front: 0x269e75,
  back: 0x3679c4,
};

function buildBufferGeometry(positions) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function pushTriangle(target, a, b, c) {
  target.push(...a, ...b, ...c);
}

function pushQuad(target, a, b, c, d) {
  pushTriangle(target, a, b, c);
  pushTriangle(target, a, c, d);
}

function insetQuadSurfacePositions(positions, inset) {
  // pushQuad emits two triangles (18 scalar coordinates). Inset each panel
  // around its own four corners; never shrink a whole collection of panels
  // around one shared centroid.
  if (!positions.length || positions.length % 18 !== 0) return positions;
  const insetPositions = positions.slice();
  const cornerOffsets = [0, 3, 6, 15];
  for (let start = 0; start < positions.length; start += 18) {
    const centre = [0, 0, 0];
    for (const offset of cornerOffsets) {
      for (let axis = 0; axis < 3; axis += 1) {
        centre[axis] += positions[start + offset + axis] / cornerOffsets.length;
      }
    }
    for (let offset = 0; offset < 18; offset += 3) {
      for (let axis = 0; axis < 3; axis += 1) {
        const index = start + offset + axis;
        insetPositions[index] = centre[axis] + (positions[index] - centre[axis]) * inset;
      }
    }
  }
  return insetPositions;
}

function anglePoint(angleDegrees, radius) {
  const angle = angleDegrees * DEG;
  const sine = Math.sin(angle);
  const cosine = Math.cos(angle);
  const boundaryRadius = OUTER_HALF_SIZE / Math.max(Math.abs(sine), Math.abs(cosine));
  const actualRadius = radius === "square" ? boundaryRadius : radius;
  return [actualRadius * sine, actualRadius * cosine];
}

function localPoint(point, centreAngle) {
  const angle = centreAngle * DEG;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return [
    point[0] * cosine - point[1] * sine,
    point[0] * sine + point[1] * cosine,
  ];
}

function sideNameForAngle(angleDegrees) {
  const point = anglePoint(angleDegrees, "square");
  if (Math.abs(point[0]) >= Math.abs(point[1])) {
    return point[0] >= 0 ? "right" : "left";
  }
  return point[1] >= 0 ? "front" : "back";
}

function addPosition(target, point, y) {
  target.push(point[0], y, point[1]);
}

function makePieceGeometry(startUnit, size, initialLayer) {
  const sign = initialLayer === "top" ? 1 : -1;
  const startAngle = sign * (SLOT_START_DEGREES + startUnit * 30);
  const endAngle = sign * (SLOT_START_DEGREES + (startUnit + size) * 30);
  const centreAngle = (startAngle + endAngle) / 2;
  const segments = size * 6;
  const outer = [];
  const inner = [];

  for (let index = 0; index <= segments; index += 1) {
    const angle = startAngle + ((endAngle - startAngle) * index) / segments;
    outer.push(localPoint(anglePoint(angle, "square"), centreAngle));
    inner.push(localPoint(anglePoint(angle, INNER_RADIUS), centreAngle));
  }

  const stickerCentre = [...outer, ...inner].reduce((sum, point) => [
    sum[0] + point[0] / (outer.length + inner.length),
    sum[1] + point[1] / (outer.length + inner.length),
  ], [0, 0]);
  const insetPoint = (point) => [
    stickerCentre[0] + (point[0] - stickerCentre[0]) * STICKER_INSET,
    stickerCentre[1] + (point[1] - stickerCentre[1]) * STICKER_INSET,
  ];
  const stickerOuter = outer.map(insetPoint);
  const stickerInner = inner.map(insetPoint);

  const body = [];
  const topSticker = [];
  const bottomSticker = [];
  const sideStickers = new Map(Object.keys(FACE_COLORS).map((name) => [name, []]));
  const low = -LAYER_PIECE_HALF_HEIGHT;
  const high = LAYER_PIECE_HALF_HEIGHT;
  const stickerY = 0.006;

  for (let index = 0; index < segments; index += 1) {
    const outerA = outer[index];
    const outerB = outer[index + 1];
    const innerA = inner[index];
    const innerB = inner[index + 1];

    pushQuad(body,
      [innerA[0], high, innerA[1]],
      [outerA[0], high, outerA[1]],
      [outerB[0], high, outerB[1]],
      [innerB[0], high, innerB[1]]);
    pushQuad(body,
      [innerB[0], low, innerB[1]],
      [outerB[0], low, outerB[1]],
      [outerA[0], low, outerA[1]],
      [innerA[0], low, innerA[1]]);
    pushQuad(body,
      [outerA[0], low, outerA[1]],
      [outerB[0], low, outerB[1]],
      [outerB[0], high, outerB[1]],
      [outerA[0], high, outerA[1]]);
    pushQuad(body,
      [innerB[0], low, innerB[1]],
      [innerA[0], low, innerA[1]],
      [innerA[0], high, innerA[1]],
      [innerB[0], high, innerB[1]]);

    const stickerOuterA = stickerOuter[index];
    const stickerOuterB = stickerOuter[index + 1];
    const stickerInnerA = stickerInner[index];
    const stickerInnerB = stickerInner[index + 1];
    pushQuad(topSticker,
      [stickerInnerA[0], high + stickerY, stickerInnerA[1]],
      [stickerOuterA[0], high + stickerY, stickerOuterA[1]],
      [stickerOuterB[0], high + stickerY, stickerOuterB[1]],
      [stickerInnerB[0], high + stickerY, stickerInnerB[1]]);
    pushQuad(bottomSticker,
      [stickerInnerB[0], low - stickerY, stickerInnerB[1]],
      [stickerOuterB[0], low - stickerY, stickerOuterB[1]],
      [stickerOuterA[0], low - stickerY, stickerOuterA[1]],
      [stickerInnerA[0], low - stickerY, stickerInnerA[1]]);

    const midAngle = startAngle + (size * 30 * (index + 0.5)) / segments;
    const side = sideNameForAngle(midAngle);
    const sideGeometry = sideStickers.get(side);
    pushQuad(sideGeometry,
      [outerA[0] * 1.004, low + 0.018, outerA[1] * 1.004],
      [outerB[0] * 1.004, low + 0.018, outerB[1] * 1.004],
      [outerB[0] * 1.004, high - 0.018, outerB[1] * 1.004],
      [outerA[0] * 1.004, high - 0.018, outerA[1] * 1.004]);
  }

  // Close the two radial cut faces of the wedge.
  for (const endpoint of [0, segments]) {
    const outerPoint = outer[endpoint];
    const innerPoint = inner[endpoint];
    pushQuad(body,
      [innerPoint[0], low, innerPoint[1]],
      [outerPoint[0], low, outerPoint[1]],
      [outerPoint[0], high, outerPoint[1]],
      [innerPoint[0], high, innerPoint[1]]);
  }

  const group = new THREE.Group();
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: 0x1a252e,
    roughness: 0.72,
    metalness: 0.03,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const topMaterial = new THREE.MeshStandardMaterial({
    color: initialLayer === "top" ? 0xf4f4ef : 0x4c535d,
    roughness: 0.48,
    side: THREE.DoubleSide,
  });
  const bottomMaterial = new THREE.MeshStandardMaterial({
    color: initialLayer === "bottom" ? 0xe3c332 : 0x4c535d,
    roughness: 0.48,
    side: THREE.DoubleSide,
  });

  group.add(new THREE.Mesh(buildBufferGeometry(body), bodyMaterial));
  group.add(new THREE.Mesh(buildBufferGeometry(topSticker), topMaterial));
  group.add(new THREE.Mesh(buildBufferGeometry(bottomSticker), bottomMaterial));

  for (const [side, positions] of sideStickers) {
    if (!positions.length) continue;
    group.add(new THREE.Mesh(
      buildBufferGeometry(insetQuadSurfacePositions(positions, STICKER_INSET)),
      new THREE.MeshStandardMaterial({
        color: FACE_COLORS[side],
        roughness: 0.45,
        side: THREE.DoubleSide,
      }),
    ));
  }

  group.userData.initialCentreAngle = centreAngle;
  group.userData.initialLayer = initialLayer;
  group.userData.stickerInset = STICKER_INSET;
  group.userData.pieceId = null;
  return group;
}

function makeMiddleLayer() {
  const group = new THREE.Group();
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: 0x18232d,
    roughness: 0.76,
    metalness: 0.04,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.76, 2.98), bodyMaterial);
  group.add(body);

  const edgeMaterial = new THREE.LineBasicMaterial({
    color: 0x080d13,
    transparent: true,
    opacity: 0.95,
  });
  group.add(new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry), edgeMaterial));

  const panels = [
    { position: [0, 0, 1.496], rotation: [0, 0, 0], colors: [FACE_COLORS.front, FACE_COLORS.front] },
    { position: [0, 0, -1.496], rotation: [0, Math.PI, 0], colors: [FACE_COLORS.back, FACE_COLORS.back] },
    { position: [1.496, 0, 0], rotation: [0, Math.PI / 2, 0], colors: [FACE_COLORS.right, FACE_COLORS.right] },
    { position: [-1.496, 0, 0], rotation: [0, -Math.PI / 2, 0], colors: [FACE_COLORS.left, FACE_COLORS.left] },
  ];
  for (const panel of panels) {
    const face = new THREE.Group();
    face.position.set(...panel.position);
    face.rotation.set(...panel.rotation);
    for (let side = 0; side < 2; side += 1) {
      const sticker = new THREE.Mesh(
        new THREE.PlaneGeometry(1.45, 0.64),
        new THREE.MeshStandardMaterial({
          color: panel.colors[side],
          roughness: 0.5,
          side: THREE.DoubleSide,
        }),
      );
      sticker.position.x = side === 0 ? -0.74 : 0.74;
      face.add(sticker);
    }
    group.add(face);
  }

  const seamMaterial = new THREE.LineBasicMaterial({ color: 0x070b10, linewidth: 2 });
  const seamPoints = [
    new THREE.Vector3(-1.5, 0.385, -0.3),
    new THREE.Vector3(0, 0.385, 1.5),
    new THREE.Vector3(1.5, 0.385, 0.3),
  ];
  const seamGeometry = new THREE.BufferGeometry().setFromPoints(seamPoints);
  group.add(new THREE.Line(seamGeometry, seamMaterial));
  return group;
}

function makeLayerPlacementMap(state) {
  const map = new Map();
  for (const layerName of ["top", "bottom"]) {
    const sign = layerName === "top" ? 1 : -1;
    for (const piece of getSquare1LayerPieces(state, layerName)) {
      const centreAngle = sign * (
        SLOT_START_DEGREES + (piece.startUnit + piece.size / 2) * 30
      );
      map.set(piece.id, {
        layer: layerName,
        startUnit: piece.startUnit,
        size: piece.size,
        centreAngle,
        y: sign * LAYER_CENTRE_Y,
      });
    }
  }
  return map;
}

export class Square1Renderer {
  constructor(host, { onStateChange = null, onMove = null } = {}) {
    if (!(host instanceof HTMLElement)) throw new TypeError("A viewer host element is required.");
    this.host = host;
    this.onStateChange = typeof onStateChange === "function" ? onStateChange : () => {};
    this.onMove = typeof onMove === "function" ? onMove : () => {};
    this.initialState = createSolvedSquare1State();
    this.state = createSolvedSquare1State();
    this.initialPieces = new Map();
    this.pieces = new Map();
    this.moveQueue = [];
    this.activeTurn = null;
    this.animationFrame = null;
    this.resizeObserver = null;
    this.dragState = null;
    this.pointerPreview = null;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.disposed = false;
    this.theta = Math.PI / 4 + 0.10;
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
    this.initialDistance = 7.6;
    this.distance = this.initialDistance;

    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 70);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.85));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
    keyLight.position.set(5, 7, 8);
    this.scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x9ac9eb, 0.72);
    fillLight.position.set(-6, 2, -5);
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
    canvas.dataset.engine = "three.js-square1";
    canvas.dataset.puzzle = "square1";
    canvas.setAttribute("aria-label", "Interactive Square-1 shape-shifting twisty puzzle");
    canvas.style.cssText = "width:100%;height:100%;display:block;touch-action:none";
    host.replaceChildren(canvas);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.middle = makeMiddleLayer();
    this.middle.userData.square1Control = "equator-slash";
    this.root.add(this.middle);
    this.hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 3.0, 24),
      new THREE.MeshStandardMaterial({ color: 0x080d13, roughness: 0.8 }),
    );
    this.root.add(this.hub);
    this.createPieces();
    this.bindControls();
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.renderFrame = this.renderFrame.bind(this);
    this.animationFrame = requestAnimationFrame(this.renderFrame);

    host.dataset.rendererReady = "true";
    host.dataset.renderer = "three.js-square1";
    host.dataset.engineVariant = "square1";
    host.dataset.square1PieceCount = String(this.pieces.size);
    host.dataset.square1Geometry = "30-degree-sector-prisms";
    host.dataset.square1StickerInset = String(STICKER_INSET);
    this.syncTransforms();
    this.publishState();
  }

  createPieces() {
    for (const layerName of ["top", "bottom"]) {
      for (const descriptor of getSquare1LayerPieces(this.initialState, layerName)) {
        const group = makePieceGeometry(descriptor.startUnit, descriptor.size, layerName);
        group.userData.pieceId = descriptor.id;
        group.position.y = descriptor.y ?? (layerName === "top" ? LAYER_CENTRE_Y : -LAYER_CENTRE_Y);
        this.root.add(group);
        this.pieces.set(descriptor.id, group);
        this.initialPieces.set(descriptor.id, {
          layer: layerName,
          centreAngle: group.userData.initialCentreAngle,
        });
      }
    }
  }

  getPendingState() {
    let pending = this.activeTurn ? this.activeTurn.nextState : this.state;
    if (pending !== this.state) {
      pending = {
        top: [...pending.top],
        bottom: [...pending.bottom],
        equatorFlipped: pending.equatorFlipped,
      };
    } else {
      pending = {
        top: [...this.state.top],
        bottom: [...this.state.bottom],
        equatorFlipped: this.state.equatorFlipped,
      };
    }
    for (const token of this.moveQueue) pending = applySquare1Move(pending, token);
    return pending;
  }

  parseAlgorithm(algorithm) {
    return parseSquare1Algorithm(algorithm, this.getPendingState());
  }

  applyAlgorithm(algorithm) {
    const tokens = this.parseAlgorithm(algorithm);
    this.moveQueue.push(...tokens);
    return tokens;
  }

  applyMove(token) {
    const move = tokenizeSquare1Algorithm([token])[0];
    applySquare1Move(this.getPendingState(), move);
    this.moveQueue.push(move);
    return true;
  }

  invertAlgorithm(tokens) {
    return invertSquare1Algorithm(tokens);
  }

  generateScramble(slashCount = 18, random = Math.random) {
    return generateSquare1Scramble(slashCount, random, this.initialState);
  }

  setAlgorithm(algorithm) {
    this.dragState = null;
    this.pointerPreview = null;
    const tokens = tokenizeSquare1Algorithm(algorithm);
    let next = createSolvedSquare1State();
    for (const token of tokens) next = applySquare1Move(next, token);
    this.state = next;
    this.moveQueue = [];
    this.activeTurn = null;
    this.syncTransforms();
    this.publishState();
  }

  reset() {
    this.dragState = null;
    this.pointerPreview = null;
    this.state = createSolvedSquare1State();
    this.moveQueue = [];
    this.activeTurn = null;
    this.syncTransforms();
    this.publishState();
  }

  getStatus() {
    return getSquare1ShapeStatus(this.state);
  }

  getAvailableMoves() {
    // Use the same pending state as algorithm parsing so the move pad agrees
    // with active animations and moves already waiting in the queue.
    return getSquare1AvailableMoves(this.getPendingState());
  }

  targetTransforms(state) {
    const placementMap = makeLayerPlacementMap(state);
    const targets = new Map();
    for (const [id, group] of this.pieces) {
      const placement = placementMap.get(id);
      const initial = this.initialPieces.get(id);
      const delta = (placement.centreAngle - initial.centreAngle) * DEG;
      const yRotation = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        delta,
      );
      const flipped = placement.layer !== initial.layer;
      const flipRotation = flipped
        ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI)
        : new THREE.Quaternion();
      targets.set(id, {
        position: new THREE.Vector3(0, placement.y, 0),
        quaternion: yRotation.multiply(flipRotation).normalize(),
      });
    }
    return targets;
  }

  syncTransforms() {
    const targets = this.targetTransforms(this.state);
    for (const [id, group] of this.pieces) {
      const target = targets.get(id);
      group.position.copy(target.position);
      group.quaternion.copy(target.quaternion);
    }
    this.middle.rotation.y = this.state.equatorFlipped ? Math.PI / 2 : 0;
  }

  publishState() {
    const status = this.getStatus();
    this.host.dataset.square1SlashLegal = String(status.slashLegal);
    this.host.dataset.square1CubeShape = String(status.cubeShape);
    this.host.dataset.square1Equator = status.equatorFlipped ? "flipped" : "square";
    this.host.dataset.square1TopPieces = String(status.topPieceCount);
    this.host.dataset.square1BottomPieces = String(status.bottomPieceCount);
    this.onStateChange(status);
  }

  startNextTurn() {
    if (this.activeTurn || !this.moveQueue.length) return;
    const token = this.moveQueue.shift();
    const nextState = applySquare1Move(this.state, token);
    const targets = this.targetTransforms(nextState);
    this.activeTurn = {
      token,
      nextState,
      starts: [...this.pieces].map(([id, group]) => ({
        id,
        group,
        position: group.position.clone(),
        quaternion: group.quaternion.clone(),
        target: targets.get(id),
      })),
      middleStart: this.middle.rotation.y,
      middleTarget: nextState.equatorFlipped ? Math.PI / 2 : 0,
      startedAt: performance.now(),
      duration: token === "/" ? 300 : 190,
    };
  }

  updateActiveTurn(progress) {
    if (!this.activeTurn) return;
    for (const start of this.activeTurn.starts) {
      start.group.position.copy(start.position).lerp(start.target.position, progress);
      start.group.quaternion.copy(start.quaternion).slerp(start.target.quaternion, progress).normalize();
    }
    this.middle.rotation.y = this.activeTurn.middleStart +
      (this.activeTurn.middleTarget - this.activeTurn.middleStart) * progress;
  }

  finishActiveTurn() {
    if (!this.activeTurn) return;
    this.state = this.activeTurn.nextState;
    this.activeTurn = null;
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

  pickControl(clientX, clientY) {
    if (this.activeTurn || this.moveQueue.length) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    this.pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.camera.updateMatrixWorld(true);
    this.scene.updateMatrixWorld(true);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const targets = [this.middle, ...this.pieces.values()];
    const hit = this.raycaster.intersectObjects(targets, true)[0];
    if (!hit) return null;
    let owner = hit.object;
    while (owner && owner !== this.root &&
        owner !== this.middle && !owner.userData.pieceId) {
      owner = owner.parent;
    }
    if (owner === this.middle) {
      return { kind: "equator", point: hit.point.clone() };
    }
    if (!owner?.userData.pieceId) return null;
    return {
      kind: "layer",
      pieceId: owner.userData.pieceId,
      layer: owner.position.y >= 0 ? "top" : "bottom",
      point: hit.point.clone(),
    };
  }

  moveTokenFromDrag(pick, deltaX, deltaY) {
    if (!pick || Math.hypot(deltaX, deltaY) < 12) return null;
    if (pick.kind === "equator") {
      const quarterTurnPixels = getDragPixelsPerQuarterTurn(
        this.renderer.domElement.clientHeight, this.initialDistance, this.distance,
      );
      if (!this.getStatus().slashLegal || Math.abs(deltaY) < quarterTurnPixels * 0.18) return null;
      this.host.dataset.mouseLastDragAction = "slash";
      return "/";
    }

    this.camera.updateMatrixWorld(true);
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    const dragWorld = right.multiplyScalar(deltaX).addScaledVector(up, -deltaY);
    dragWorld.y = 0;
    const radial = pick.point.clone();
    radial.y = 0;
    const tangent = new THREE.Vector3(0, 1, 0).cross(radial).normalize();
    if (dragWorld.lengthSq() < 1e-8 || tangent.lengthSq() < 1e-8) return null;
    const tangentialDistance = dragWorld.dot(tangent);
    if (Math.abs(tangentialDistance) < 12) return null;
    const quarterTurnPixels = getDragPixelsPerQuarterTurn(
      this.renderer.domElement.clientHeight, this.initialDistance, this.distance,
    );
    const requestedStepProgress = Math.abs(tangentialDistance) / quarterTurnPixels * 3;
    const requestedSteps = Math.max(1, Math.min(6, Math.round(requestedStepProgress)));
    const worldSign = Math.sign(tangentialDistance);
    const notationSign = pick.layer === "top" ? worldSign : -worldSign;
    const layerPrefix = pick.layer === "top"
      ? (amount) => "(" + amount + ",0)"
      : (amount) => "(0," + amount + ")";
    // A Square-1 layer can only stop at complete piece boundaries. Select the
    // nearest legal boundary for the picked layer instead of emitting a move
    // that splits a corner/edge piece.
    const legalAmounts = [];
    for (let amount = -5; amount <= 6; amount += 1) {
      if (!amount || Math.sign(amount) !== notationSign) continue;
      try {
        applySquare1Move(this.state, layerPrefix(amount));
        legalAmounts.push(amount);
      } catch {
        // Not a piece boundary in the current layer ordering.
      }
    }
    if (!legalAmounts.length) return null;
    const chosen = legalAmounts.sort((a, b) =>
      Math.abs(Math.abs(a) - requestedSteps) - Math.abs(Math.abs(b) - requestedSteps)
    )[0];
    this.host.dataset.mouseLastDragAction = pick.layer + "-layer";
    this.host.dataset.mouseLastPickedLayer = pick.layer;
    this.host.dataset.mouseLastDragDot = tangentialDistance.toFixed(4);
    this.host.dataset.mouseLastDragSteps = String(Math.abs(chosen));
    this.host.dataset.mouseLastRequestedSteps = String(requestedSteps);
    this.host.dataset.mouseLastRequestedStepProgress = requestedStepProgress.toFixed(3);
    return layerPrefix(chosen);
  }

  capturePointerTransforms() {
    return {
      starts: [...this.pieces].map(([id, group]) => ({
        id,
        group,
        position: group.position.clone(),
        quaternion: group.quaternion.clone(),
      })),
      middleStart: this.middle.rotation.y,
    };
  }

  applyPointerPreview(drag, token, progress) {
    if (!token) {
      this.pointerPreview = null;
      for (const start of drag.starts) {
        start.group.position.copy(start.position);
        start.group.quaternion.copy(start.quaternion);
      }
      this.middle.rotation.y = drag.middleStart;
      this.host.dataset.mousePreviewProgress = "0";
      this.host.dataset.mousePreviewMove = "";
      return null;
    }
    let nextState;
    try {
      nextState = applySquare1Move(this.state, token);
    } catch {
      this.applyPointerPreview(drag, null, 0);
      return null;
    }
    const targets = this.targetTransforms(nextState);
    const boundedProgress = Math.max(0, Math.min(1, progress));
    for (const start of drag.starts) {
      const target = targets.get(start.id);
      start.group.position.copy(start.position).lerp(target.position, boundedProgress);
      start.group.quaternion.copy(start.quaternion).slerp(target.quaternion, boundedProgress).normalize();
    }
    const middleTarget = nextState.equatorFlipped ? Math.PI / 2 : 0;
    this.middle.rotation.y = drag.middleStart + (middleTarget - drag.middleStart) * boundedProgress;
    this.pointerPreview = {
      token,
      nextState,
      targets,
      progress: boundedProgress,
    };
    this.host.dataset.mousePreviewProgress = boundedProgress.toFixed(3);
    this.host.dataset.mousePreviewMove = token;
    return this.pointerPreview;
  }

  updatePointerPreview(drag, clientX, clientY) {
    if (!drag?.pick) return null;
    const deltaX = clientX - drag.startX;
    const deltaY = clientY - drag.startY;
    const token = this.moveTokenFromDrag(drag.pick, deltaX, deltaY);
    if (!token) {
      this.applyPointerPreview(drag, null, 0);
      return null;
    }
    let progress;
    const quarterTurnPixels = getDragPixelsPerQuarterTurn(
      this.renderer.domElement.clientHeight, this.initialDistance, this.distance,
    );
    if (token === "/") {
      // The equator's visible quarter rotation completes the slash action;
      // retain the short, deliberate vertical gesture used by the move control.
      progress = dragTurnProgress(deltaY, quarterTurnPixels * 0.38);
    } else {
      const distance = Math.abs(Number(this.host.dataset.mouseLastDragDot || 0));
      const steps = Math.max(1, Number(this.host.dataset.mouseLastDragSteps || 1));
      progress = dragTurnProgress(distance * 3, quarterTurnPixels * steps);
    }
    return this.applyPointerPreview(drag, token, progress);
  }

  bindControls() {
    const canvas = this.renderer.domElement;
    this.handlePointerDown = (event) => {
      if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
      this.orbitInertia?.stop();
      const orbit = event.button !== 0 || event.shiftKey ||
        this.host.dataset.interactionMode === "orbit";
      const pick = orbit ? null : this.pickControl(event.clientX, event.clientY);
      const starts = this.capturePointerTransforms();
      this.pointerPreview = null;
      this.dragState = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        lastAt: performance.now(),
        startX: event.clientX,
        startY: event.clientY,
        pick,
        starts: starts.starts,
        middleStart: starts.middleStart,
        mode: orbit || !pick ? "orbit" : "pending-turn",
      };
      this.host.dataset.mouseLastPointerPick = pick ? "picked" : "empty";
      this.host.dataset.mouseLastPickedKind = pick?.kind || "";
      if (pick?.layer) this.host.dataset.mouseLastPickedLayer = pick.layer;
      canvas.setPointerCapture?.(event.pointerId);
      if (event.button === 2) event.preventDefault();
    };
    this.handlePointerMove = (event) => {
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      const dx = event.clientX - this.dragState.x;
      const dy = event.clientY - this.dragState.y;
      const now = performance.now();
      const elapsedMs = now - (this.dragState.lastAt || now);
      const totalX = event.clientX - this.dragState.startX;
      const totalY = event.clientY - this.dragState.startY;
      if (this.dragState.mode === "pending-turn" && Math.hypot(totalX, totalY) >= 6) {
        this.dragState.mode = "turn";
      }
      if (this.dragState.mode === "turn" && this.dragState.pick) {
        this.updatePointerPreview(this.dragState, event.clientX, event.clientY);
      } else if (this.dragState.mode === "orbit") {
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
      this.dragState.x = event.clientX;
      this.dragState.y = event.clientY;
      this.dragState.lastAt = now;
    };
    this.handlePointerUp = (event) => {
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      const drag = this.dragState;
      this.dragState = null;
      if (drag.mode === "turn" && drag.pick) {
        const preview = this.updatePointerPreview(drag, event.clientX, event.clientY);
        const token = preview && preview.progress >= 0.2 ? preview.token : null;
        this.host.dataset.mouseLastGeneratedMove = token || "none";
        if (token && preview) {
          const starts = [...this.pieces].map(([id, group]) => ({
            id,
            group,
            position: group.position.clone(),
            quaternion: group.quaternion.clone(),
            target: preview.targets.get(id),
          }));
          this.activeTurn = {
            token,
            nextState: preview.nextState,
            starts,
            middleStart: this.middle.rotation.y,
            middleTarget: preview.nextState.equatorFlipped ? Math.PI / 2 : 0,
            startedAt: performance.now(),
            duration: token === "/" ? 135 : 115,
          };
          this.pointerPreview = null;
          this.onMove(token, { rendererHandled: true });
        } else {
          this.pointerPreview = null;
          this.syncTransforms();
        }
      } else {
        this.pointerPreview = null;
        this.syncTransforms();
      }
      if (drag.mode === "orbit") this.orbitInertia?.release();
      canvas.releasePointerCapture?.(event.pointerId);
    };
    this.handlePointerCancel = (event) => {
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      this.orbitInertia?.stop();
      this.dragState = null;
      this.pointerPreview = null;
      this.syncTransforms();
      releasePointerCaptureSafely(canvas, event.pointerId);
    };
    this.handleWheel = (event) => {
      event.preventDefault();
      this.distance = Math.max(4.8, Math.min(14, this.distance * Math.exp(event.deltaY * 0.001)));
      this.updateCamera();
    };
    this.handleContextMenu = (event) => event.preventDefault();
    this.touchCameraController = createTouchCameraController(canvas, {
      diagnosticsElement: this.host,
      getDistance: () => this.distance,
      setDistance: (distance) => {
        this.distance = distance;
        this.updateCamera();
      },
      getDistanceLimits: () => ({ min: 4.8, max: 14 }),
      getSensitivity: () => this.host.dataset.cameraSensitivity,
      inertia: this.orbitInertia,
      cancelActiveGesture: () => {
        this.dragState = null;
        this.pointerPreview = null;
        this.syncTransforms();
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
    canvas.addEventListener("contextmenu", this.handleContextMenu);
    canvas.addEventListener("wheel", this.handleWheel, { passive: false });
  }

  resetView() {
    this.orbitInertia?.stop();
    this.theta = Math.PI / 4 + 0.10;
    this.phi = 1.02;
    this.distance = this.initialDistance;
    this.updateCamera();
  }

  renderFrame(now) {
    if (this.disposed) return;
    this.startNextTurn();
    if (this.activeTurn) {
      const progress = Math.min(1, (now - this.activeTurn.startedAt) / this.activeTurn.duration);
      const eased = progress * progress * (3 - 2 * progress);
      this.updateActiveTurn(eased);
      if (progress >= 1) this.finishActiveTurn();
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
    canvas.removeEventListener("contextmenu", this.handleContextMenu);
    canvas.removeEventListener("wheel", this.handleWheel);
    this.root.traverse((child) => {
      child.geometry?.dispose();
      if (Array.isArray(child.material)) child.material.forEach((material) => material.dispose());
      else child.material?.dispose();
    });
    this.renderer.dispose();
    this.host.replaceChildren();
    for (const key of [
      "rendererReady", "renderer", "engineVariant", "square1PieceCount",
      "square1Geometry", "square1SlashLegal", "square1CubeShape",
      "square1Equator", "square1TopPieces", "square1BottomPieces",
      "mouseLastPointerPick", "mouseLastPickedKind", "mouseLastPickedLayer",
      "mouseLastDragAction", "mouseLastDragSteps", "mouseLastGeneratedMove", "mouseOrbitMoves",
      "mousePreviewProgress", "mousePreviewMove",
    ]) delete this.host.dataset[key];
    this.moveQueue = [];
    this.activeTurn = null;
  }
}
