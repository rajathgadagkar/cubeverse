import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js";
import { parseCubeMove } from "./cube-notation.js";
import { buildGhostCubeGeometry, getGhostCubeInitialOffsets } from "./ghost-cube-geometry.js";
import { resolveCubeLayerDragToken } from "./turn-input.js";

const FACE_TURN_RE = /^([RLFBMS])([2']?)$/;
const LAYER_TURN_RE = /^(U45|E30|E60|D90)([']?)$/;
const ANGLE_EPSILON = 1e-6;

function normalizeDegrees(angle) {
  let result = angle % 360;
  if (result < 0) result += 360;
  return Math.abs(result) < ANGLE_EPSILON || Math.abs(result - 360) < ANGLE_EPSILON ? 0 : result;
}

function rotateGrid(grid, axis, quarterTurns) {
  const vector = new THREE.Vector3(grid[0] - 1, grid[1] - 1, grid[2] - 1);
  const rotationAxis = new THREE.Vector3(
    axis === 0 ? 1 : 0,
    axis === 1 ? 1 : 0,
    axis === 2 ? 1 : 0,
  );
  const quaternion = new THREE.Quaternion().setFromAxisAngle(
    rotationAxis,
    quarterTurns * Math.PI / 2,
  );
  vector.applyQuaternion(quaternion);
  return [
    Math.round(vector.x) + 1,
    Math.round(vector.y) + 1,
    Math.round(vector.z) + 1,
  ];
}

function invertGhostToken(token) {
  if (token.endsWith("2")) return token;
  return token.endsWith("'") ? token.slice(0, -1) : token + "'";
}

function polygonGeometry(vertices, centroid, normal = null, offset = 0) {
  const positions = [];
  const [first, ...rest] = vertices;
  for (let index = 0; index < rest.length - 1; index += 1) {
    for (const point of [first, rest[index], rest[index + 1]]) {
      positions.push(
        point[0] - centroid[0] + (normal ? normal[0] * offset : 0),
        point[1] - centroid[1] + (normal ? normal[1] * offset : 0),
        point[2] - centroid[2] + (normal ? normal[2] * offset : 0),
      );
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export class GhostCubeRenderer {
  constructor(host, { onStateChange = null, onMove = null } = {}) {
    if (!(host instanceof HTMLElement)) throw new TypeError("A viewer host element is required.");
    this.host = host;
    this.onStateChange = typeof onStateChange === "function" ? onStateChange : () => {};
    this.onMove = typeof onMove === "function" ? onMove : (move) => this.applyMove(move);
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.geometryData = buildGhostCubeGeometry();
    this.initialOffsets = getGhostCubeInitialOffsets();
    this.layerAngles = { ...this.initialOffsets };
    this.disposed = false;
    this.moveQueue = [];
    this.activeTurn = null;
    this.animationFrame = null;
    this.resizeObserver = null;
    this.dragState = null;
    this.pieces = [];
    this.theta = Math.PI / 4 + 0.12;
    this.phi = 1.02;
    this.initialDistance = 7.7;
    this.distance = this.initialDistance;

    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 70);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.9));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
    keyLight.position.set(5, 7, 8);
    this.scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x9dc7ef, 0.7);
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
    canvas.dataset.engine = "three.js-ghost-cube";
    canvas.dataset.puzzle = "ghost";
    canvas.setAttribute("aria-label", "Experimental Ghost Cube offset-layer 3D puzzle");
    canvas.style.cssText = "width:100%;height:100%;display:block;touch-action:none";
    host.replaceChildren(canvas);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.createMaterials();
    this.createPieces();
    this.bindControls();
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.renderFrame = this.renderFrame.bind(this);
    this.animationFrame = requestAnimationFrame(this.renderFrame);

    host.dataset.rendererReady = "true";
    host.dataset.mouseTurnMode = "face-drag";
    host.dataset.renderer = "three.js-ghost-cube";
    host.dataset.engineVariant = "ghost";
    host.dataset.ghostPieceCount = String(this.pieces.length);
    host.dataset.ghostVolume = String(this.geometryData.totalVolume);
    host.dataset.ghostGeometry = "offset-layer-convex-clipping";
    this.publishState();
  }

  createMaterials() {
    // The real Ghost Cube is monochrome. Dark cut faces and light outer panels
    // make piece boundaries legible without assigning misleading face colours.
    this.bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x171d24,
      roughness: 0.76,
      metalness: 0.02,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    this.edgeMaterial = new THREE.LineBasicMaterial({
      color: 0x090d12,
      transparent: true,
      opacity: 0.94,
    });
    this.stickerMaterial = new THREE.MeshStandardMaterial({
      color: 0xf1f0e9,
      roughness: 0.62,
      metalness: 0,
      side: THREE.DoubleSide,
    });
  }

  createPieces() {
    for (const descriptor of this.geometryData.pieces) {
      const group = new THREE.Group();
      const bodyPositions = [];
      for (const face of descriptor.faces) {
        const [first, ...rest] = face.vertices;
        for (let index = 0; index < rest.length - 1; index += 1) {
          for (const point of [first, rest[index], rest[index + 1]]) {
            bodyPositions.push(
              point[0] - descriptor.centroid[0],
              point[1] - descriptor.centroid[1],
              point[2] - descriptor.centroid[2],
            );
          }
        }
      }

      const bodyGeometry = new THREE.BufferGeometry();
      bodyGeometry.setAttribute("position", new THREE.Float32BufferAttribute(bodyPositions, 3));
      bodyGeometry.computeVertexNormals();
      group.add(new THREE.Mesh(bodyGeometry, this.bodyMaterial));
      group.add(new THREE.LineSegments(new THREE.EdgesGeometry(bodyGeometry, 18), this.edgeMaterial));

      for (const face of descriptor.faces) {
        if (face.kind !== "shell") continue;
        const stickerGeometry = polygonGeometry(face.vertices, descriptor.centroid, face.normal, 0.014);
        const sticker = new THREE.Mesh(stickerGeometry, this.stickerMaterial);
        sticker.renderOrder = 2;
        sticker.userData.pieceIndex = this.pieces.length;
        sticker.userData.faceNormal = [...face.normal];
        group.add(sticker);
      }

      group.position.set(...descriptor.centroid);
      this.root.add(group);
      this.pieces.push({
        group,
        grid: [...descriptor.grid],
        layer: descriptor.layer,
        homeCentroid: [...descriptor.centroid],
      });
    }
  }

  isAligned(angles = this.layerAngles) {
    const values = ["U", "E", "D"].map((key) => normalizeDegrees(angles[key]));
    return values.every((value) => Math.abs(value - values[0]) < ANGLE_EPSILON);
  }

  getStatus() {
    const angles = this.layerAngles;
    return {
      aligned: this.isAligned(),
      offsets: {
        U: normalizeDegrees(angles.U),
        E: normalizeDegrees(angles.E),
        D: normalizeDegrees(angles.D),
      },
    };
  }

  publishState() {
    const status = this.getStatus();
    this.host.dataset.ghostAligned = String(status.aligned);
    this.host.dataset.ghostOffsets = ["U", "E", "D"]
      .map((key) => key + ":" + status.offsets[key])
      .join(",");
    this.host.dataset.ghostLegalSideTurns = String(status.aligned);
    this.onStateChange(status);
  }

  getAvailableMoves() {
    const moves = ["U45", "U45'", "E30", "E30'", "E60", "E60'", "D90", "D90'"];
    if (this.isAligned(this.getPendingOffsets())) {
      moves.push(
        "R", "R'", "R2", "L", "L'", "L2",
        "F", "F'", "F2", "B", "B'", "B2",
        "M", "M'", "S", "S'",
      );
    }
    return moves;
  }

  parseMove(token, angles = this.layerAngles) {
    const value = String(token).trim();
    const layerMatch = LAYER_TURN_RE.exec(value);
    if (layerMatch) {
      const base = layerMatch[1];
      const sign = layerMatch[2] === "'" ? -1 : 1;
      const layer = base[0];
      const degrees = Number(base.slice(1)) * sign;
      return {
        kind: "layer",
        token: value,
        layer,
        degrees,
        axis: new THREE.Vector3(0, 1, 0),
        affected: this.pieces.filter((piece) =>
          piece.layer === (layer === "D" ? 0 : layer === "E" ? 1 : 2)
        ),
      };
    }

    if (!FACE_TURN_RE.test(value)) {
      throw new SyntaxError("Use Ghost Cube layer turns U45, E30, E60, D90, or aligned R/L/F/B/M/S turns.");
    }
    if (!this.isAligned(angles)) {
      throw new Error("Align the U, E and D layers before making a vertical side or slice turn.");
    }

    const spec = parseCubeMove(value, 3);
    if (![0, 2].includes(spec.axis)) {
      throw new SyntaxError("U and D face turns use the Ghost Cube's angle-specific U45/D90 controls.");
    }
    const commonAngle = normalizeDegrees(angles.U) * Math.PI / 180;
    const axis = spec.axis === 0
      ? new THREE.Vector3(Math.cos(commonAngle), 0, -Math.sin(commonAngle))
      : new THREE.Vector3(Math.sin(commonAngle), 0, Math.cos(commonAngle));
    const affected = this.pieces.filter((piece) => spec.layers.includes(piece.grid[spec.axis]));
    return {
      kind: "face",
      token: value,
      spec,
      axis,
      affected,
    };
  }

  getPendingOffsets() {
    const angles = { ...this.layerAngles };
    if (this.activeTurn?.spec?.kind === "layer") {
      angles[this.activeTurn.spec.layer] += this.activeTurn.spec.degrees;
    }
    for (const token of this.moveQueue) {
      const spec = this.parseMove(token, angles);
      if (spec.kind === "layer") angles[spec.layer] += spec.degrees;
    }
    return angles;
  }

  parseAlgorithm(algorithm) {
    const source = Array.isArray(algorithm) ? algorithm.join(" ") : String(algorithm ?? "");
    const tokens = source.trim().split(/\s+/).filter(Boolean);
    const angles = this.getPendingOffsets();
    for (const token of tokens) {
      const spec = this.parseMove(token, angles);
      if (spec.kind === "layer") angles[spec.layer] += spec.degrees;
    }
    return tokens;
  }

  applyAlgorithm(algorithm, { animate = true } = {}) {
    const tokens = this.parseAlgorithm(algorithm);
    this.moveQueue.push(...tokens);
  }

  applyMove(token) {
    this.parseMove(token, this.getPendingOffsets());
    this.moveQueue.push(String(token).trim());
    return true;
  }

  invertAlgorithm(tokens) {
    return [...tokens].reverse().map(invertGhostToken);
  }

  generateScramble(length = 24, random = Math.random) {
    if (!Number.isInteger(length) || length < 8 || length > 80) {
      throw new RangeError("Ghost Cube scramble length must be between 8 and 80 moves.");
    }
    const angles = { ...this.initialOffsets };
    const moves = [];
    const layerMoves = ["U45", "U45'", "E30", "E30'", "E60", "E60'", "D90", "D90'"];
    const sideMoves = ["R", "R'", "R2", "L", "L'", "L2", "F", "F'", "F2", "B", "B'", "B2", "M", "M'", "S", "S'"];
    let previousLayer = null;
    let previousAxis = null;

    for (let index = 0; index < length; index += 1) {
      const candidates = this.isAligned(angles) ? [...layerMoves, ...sideMoves] : layerMoves;
      let filtered = candidates.filter((move) => {
        const layer = LAYER_TURN_RE.exec(move)?.[1][0] ?? null;
        if (layer && layer === previousLayer) return false;
        if (!layer) {
          const axis = parseCubeMove(move, 3).axis;
          if (axis === previousAxis) return false;
        }
        return true;
      });
      if (!filtered.length) filtered = candidates;
      const move = filtered[Math.floor(random() * filtered.length)];
      moves.push(move);
      const spec = this.parseMove(move, angles);
      if (spec.kind === "layer") {
        angles[spec.layer] += spec.degrees;
        previousLayer = spec.layer;
        previousAxis = null;
      } else {
        previousAxis = spec.spec.axis;
        previousLayer = null;
      }
    }
    return moves;
  }

  reset() {
    this.resetPieces();
  }

  resetPieces() {
    this.dragState = null;
    this.pointerPreview = null;
    this.moveQueue = [];
    this.activeTurn = null;
    this.layerAngles = { ...this.initialOffsets };
    this.host.dataset.mousePreviewAngle = "0";
    this.host.dataset.mousePreviewProgress = "0";
    this.host.dataset.mouseLastPreviewMove = "";
    for (const piece of this.pieces) {
      piece.group.position.set(...piece.homeCentroid);
      piece.group.quaternion.identity();
      piece.grid = [
        piece.grid[0] === undefined ? 0 : piece.grid[0],
        piece.layer,
        piece.grid[2] === undefined ? 0 : piece.grid[2],
      ];
    }
    this.pieces.forEach((piece, index) => {
      const descriptor = this.geometryData.pieces[index];
      piece.grid = [...descriptor.grid];
    });
    this.publishState();
  }

  setAlgorithm(algorithm) {
    const source = Array.isArray(algorithm) ? algorithm.join(" ") : String(algorithm ?? "");
    const tokens = source.trim().split(/\s+/).filter(Boolean);
    const angles = { ...this.initialOffsets };
    for (const token of tokens) {
      const spec = this.parseMove(token, angles);
      if (spec.kind === "layer") angles[spec.layer] += spec.degrees;
    }
    this.resetPieces();
    for (const token of tokens) {
      const spec = this.parseMove(token);
      this.applyImmediate(spec);
    }
    this.publishState();
  }

  startNextTurn() {
    if (this.activeTurn || !this.moveQueue.length) return;
    const token = this.moveQueue.shift();
    const spec = this.parseMove(token);
    this.activeTurn = {
      spec,
      starts: spec.affected.map((piece) => ({
        piece,
        position: piece.group.position.clone(),
        quaternion: piece.group.quaternion.clone(),
      })),
      axis: spec.axis.clone(),
      angle: 0,
      startedAt: performance.now(),
      duration: 190,
    };
  }

  updateActiveTurn(angle) {
    if (!this.activeTurn) return;
    const rotation = new THREE.Quaternion().setFromAxisAngle(this.activeTurn.axis, angle);
    for (const start of this.activeTurn.starts) {
      start.piece.group.position.copy(start.position).applyQuaternion(rotation);
      start.piece.group.quaternion.copy(rotation).multiply(start.quaternion).normalize();
    }
  }

  applyImmediate(spec) {
    const rotation = new THREE.Quaternion().setFromAxisAngle(
      spec.axis,
      spec.kind === "layer"
        ? spec.degrees * Math.PI / 180
        : spec.spec.quarterTurns * Math.PI / 2,
    );
    for (const piece of spec.affected) {
      piece.group.position.applyQuaternion(rotation);
      piece.group.quaternion.premultiply(rotation).normalize();
      if (spec.kind === "face") {
        piece.grid = rotateGrid(piece.grid, spec.spec.axis, spec.spec.quarterTurns);
      }
    }
    if (spec.kind === "layer") {
      this.layerAngles[spec.layer] += spec.degrees;
    }
  }

  finishActiveTurn() {
    if (!this.activeTurn) return;
    const { spec, starts } = this.activeTurn;
    for (const start of starts) {
      start.piece.group.position.copy(start.position);
      start.piece.group.quaternion.copy(start.quaternion);
    }
    this.applyImmediate(spec);
    this.activeTurn = null;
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

  pickSticker(clientX, clientY) {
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
    const stickers = [];
    this.root.traverse((child) => {
      if (child.isMesh && Number.isInteger(child.userData.pieceIndex)) stickers.push(child);
    });
    const hit = this.raycaster.intersectObjects(stickers, false)[0];
    if (!hit) return null;
    const piece = this.pieces[hit.object.userData.pieceIndex];
    if (!piece) return null;
    const normal = new THREE.Vector3(...(hit.object.userData.faceNormal || [0, 1, 0]))
      .applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld))
      .normalize();
    return {
      pieceIndex: hit.object.userData.pieceIndex,
      layer: piece.layer,
      point: hit.point.clone(),
      normal,
    };
  }

  dragProjection(pick, deltaX, deltaY) {
    if (!pick || Math.hypot(deltaX, deltaY) < 10) return null;
    this.camera.updateMatrixWorld(true);
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    const dragWorld = right.multiplyScalar(deltaX).addScaledVector(up, -deltaY);

    // Once the mechanism layers share a cut frame, a drag on a side sticker
    // must turn that side/slice. Previously every drag collapsed into U45/E30/
    // D90, leaving the unlocked R/L/F/B/M/S turns inaccessible to the mouse.
    if (this.isAligned()) {
      const commonAngle = normalizeDegrees(this.layerAngles.U) * Math.PI / 180;
      const sideAxes = [
        new THREE.Vector3(Math.cos(commonAngle), 0, -Math.sin(commonAngle)),
        new THREE.Vector3(Math.sin(commonAngle), 0, Math.cos(commonAngle)),
      ];
      const normalScores = sideAxes.map((axis) => Math.abs(pick.normal.dot(axis)));
      const sideAxisIndex = normalScores[0] >= normalScores[1] ? 0 : 1;
      const sideAlignment = normalScores[sideAxisIndex];
      const verticalAlignment = Math.abs(pick.normal.y);
      const isSideSticker = sideAlignment >= 0.55 && sideAlignment > verticalAlignment * 1.15;

      if (isSideSticker) {
        const axis = sideAxes[sideAxisIndex];
        const projectedDrag = dragWorld.clone().addScaledVector(axis, -dragWorld.dot(axis));
        const radial = pick.point.clone().addScaledVector(axis, -pick.point.dot(axis));
        const tangent = axis.clone().cross(radial);
        if (projectedDrag.lengthSq() < 1e-8 || tangent.lengthSq() < 1e-8) return null;
        tangent.normalize();
        const tangentialDistance = projectedDrag.dot(tangent);
        if (Math.abs(tangentialDistance) < 12) return null;

        const piece = this.pieces[pick.pieceIndex];
        if (!piece) return null;
        const axisIndex = sideAxisIndex === 0 ? 0 : 2;
        const coordinate = piece.grid[axisIndex] - 1;
        const token = resolveCubeLayerDragToken(axisIndex, coordinate, tangentialDistance);
        if (!token) return null;
        this.host.dataset.mouseLastDragAction = "side";
        this.host.dataset.mouseLastSelectedAxis = axisIndex === 0 ? "x" : "z";
        this.host.dataset.mouseLastSelectedLayer = String(coordinate);
        this.host.dataset.mouseLastDragAlignment = Math.abs(
          projectedDrag.clone().normalize().dot(tangent),
        ).toFixed(3);
        this.host.dataset.mouseLastDragDot = tangentialDistance.toFixed(4);
        return { token, tangentialDistance, kind: "side" };
      }
    }

    // A top/bottom sticker (or any sticker before alignment) controls its
    // horizontal U/E/D layer. Resolve the tangent around the vertical axis.
    const layerDrag = dragWorld.clone();
    layerDrag.y = 0;
    const radial = pick.point.clone();
    radial.y = 0;
    const tangent = new THREE.Vector3(0, 1, 0).cross(radial).normalize();
    if (layerDrag.lengthSq() < 1e-8 || tangent.lengthSq() < 1e-8) return null;
    const tangentialDistance = layerDrag.dot(tangent);
    if (Math.abs(tangentialDistance) < 12) return null;
    const layer = pick.layer === 2 ? "U45" : pick.layer === 1 ? "E30" : "D90";
    const token = tangentialDistance < 0 ? layer + "'" : layer;
    this.host.dataset.mouseLastDragAction = "layer";
    this.host.dataset.mouseLastSelectedAxis = "y";
    this.host.dataset.mouseLastSelectedLayer = String(pick.layer - 1);
    this.host.dataset.mouseLastDragAlignment = Math.abs(
      layerDrag.clone().normalize().dot(tangent),
    ).toFixed(3);
    this.host.dataset.mouseLastDragDot = tangentialDistance.toFixed(4);
    return { token, tangentialDistance, kind: "layer" };
  }

  moveTokenFromDrag(pick, deltaX, deltaY) {
    return this.dragProjection(pick, deltaX, deltaY)?.token || null;
  }

  capturePointerTransforms() {
    return this.pieces.map((piece) => ({
      piece,
      position: piece.group.position.clone(),
      quaternion: piece.group.quaternion.clone(),
    }));
  }

  restorePointerPreview(drag) {
    for (const start of drag?.starts || []) {
      start.piece.group.position.copy(start.position);
      start.piece.group.quaternion.copy(start.quaternion);
    }
    this.pointerPreview = null;
    this.host.dataset.mousePreviewAngle = "0";
    this.host.dataset.mousePreviewProgress = "0";
    this.host.dataset.mouseLastPreviewMove = "";
  }

  updatePointerPreview(drag, clientX, clientY) {
    const projection = this.dragProjection(
      drag.pick,
      clientX - drag.startX,
      clientY - drag.startY,
    );
    if (!projection) {
      this.restorePointerPreview(drag);
      return null;
    }

    let spec;
    try {
      spec = this.parseMove(projection.token, this.layerAngles);
    } catch {
      this.restorePointerPreview(drag);
      return null;
    }

    const startsByPiece = new Map(drag.starts.map((start) => [start.piece, start]));
    const starts = spec.affected.map((piece) => startsByPiece.get(piece)).filter(Boolean);
    if (!starts.length) {
      this.restorePointerPreview(drag);
      return null;
    }
    this.restorePointerPreview(drag);

    const fraction = Math.min(1, Math.abs(projection.tangentialDistance) / 44);
    const targetAngle = spec.kind === "layer"
      ? spec.degrees * Math.PI / 180
      : spec.spec.quarterTurns * Math.PI / 2;
    const angle = targetAngle * fraction;
    const rotation = new THREE.Quaternion().setFromAxisAngle(spec.axis, angle);
    for (const start of starts) {
      start.piece.group.position.copy(start.position).applyQuaternion(rotation);
      start.piece.group.quaternion.copy(rotation).multiply(start.quaternion).normalize();
    }

    this.pointerPreview = {
      token: projection.token,
      spec,
      starts,
      angle,
      targetAngle,
      fraction,
    };
    this.host.dataset.mousePreviewAngle = angle.toFixed(4);
    this.host.dataset.mousePreviewProgress = fraction.toFixed(3);
    this.host.dataset.mouseLastPreviewMove = projection.token;
    return this.pointerPreview;
  }

  bindControls() {
    const canvas = this.renderer.domElement;
    this.handlePointerDown = (event) => {
      if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
      const orbit = event.button !== 0 || event.shiftKey ||
        this.host.dataset.interactionMode === "orbit";
      const pick = orbit ? null : this.pickSticker(event.clientX, event.clientY);
      this.pointerPreview = null;
      this.dragState = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        startX: event.clientX,
        startY: event.clientY,
        pick,
        starts: pick ? this.capturePointerTransforms() : [],
        mode: orbit || !pick ? "orbit" : "pending-turn",
      };
      this.host.dataset.mouseLastPointerPick = pick ? "picked" : "empty";
      if (pick) this.host.dataset.mouseLastPickedLayer = String(pick.layer);
      canvas.setPointerCapture?.(event.pointerId);
      if (event.button === 2) event.preventDefault();
    };
    this.handlePointerMove = (event) => {
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      const dx = event.clientX - this.dragState.x;
      const dy = event.clientY - this.dragState.y;
      if (this.dragState.mode === "pending-turn") {
        if (Math.hypot(event.clientX - this.dragState.startX, event.clientY - this.dragState.startY) < 8) return;
        this.dragState.mode = "turn";
      }
      if (this.dragState.mode === "turn" && this.dragState.pick) {
        this.updatePointerPreview(this.dragState, event.clientX, event.clientY);
      } else if (this.dragState.mode === "orbit") {
        this.theta -= dx * 0.008;
        this.phi = Math.max(0.16, Math.min(Math.PI - 0.16, this.phi + dy * 0.008));
        this.host.dataset.mouseOrbitMoves = String(Number(this.host.dataset.mouseOrbitMoves || 0) + 1);
        this.updateCamera();
      }
      this.dragState.x = event.clientX;
      this.dragState.y = event.clientY;
    };
    this.handlePointerUp = (event) => {
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      const drag = this.dragState;
      this.dragState = null;
      if (drag.mode === "turn" && drag.pick) {
        const preview = this.updatePointerPreview(drag, event.clientX, event.clientY);
        const token = preview && preview.fraction >= 0.2 ? preview.token : null;
        this.host.dataset.mouseLastGeneratedMove = token || "none";
        if (token && preview) {
          this.activeTurn = {
            spec: preview.spec,
            starts: preview.starts,
            axis: preview.spec.axis.clone(),
            angle: preview.angle,
            fromAngle: preview.angle,
            targetAngle: preview.targetAngle,
            startedAt: performance.now(),
            duration: 125,
          };
          this.pointerPreview = null;
          this.onMove(token, { rendererHandled: true });
        } else {
          this.restorePointerPreview(drag);
        }
      } else {
        this.restorePointerPreview(drag);
      }
      canvas.releasePointerCapture?.(event.pointerId);
    };
    this.handlePointerCancel = (event) => {
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      const drag = this.dragState;
      this.dragState = null;
      this.restorePointerPreview(drag);
      delete this.host.dataset.mouseLastGeneratedMove;
      canvas.releasePointerCapture?.(event.pointerId);
    };
    this.handleWheel = (event) => {
      event.preventDefault();
      this.distance = Math.max(4.7, Math.min(14, this.distance * Math.exp(event.deltaY * 0.001)));
      this.updateCamera();
    };
    canvas.addEventListener("pointerdown", this.handlePointerDown);
    canvas.addEventListener("pointermove", this.handlePointerMove);
    canvas.addEventListener("pointerup", this.handlePointerUp);
    canvas.addEventListener("pointercancel", this.handlePointerCancel);
    canvas.addEventListener("wheel", this.handleWheel, { passive: false });
    this.handleContextMenu = (event) => event.preventDefault();
    canvas.addEventListener("contextmenu", this.handleContextMenu);
  }

  resetView() {
    this.theta = Math.PI / 4 + 0.12;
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
      const targetAngle = Number.isFinite(this.activeTurn.targetAngle)
        ? this.activeTurn.targetAngle
        : (this.activeTurn.spec.kind === "layer"
          ? this.activeTurn.spec.degrees * Math.PI / 180
          : this.activeTurn.spec.spec.quarterTurns * Math.PI / 2);
      const fromAngle = Number.isFinite(this.activeTurn.fromAngle) ? this.activeTurn.fromAngle : 0;
      this.activeTurn.angle = fromAngle + (targetAngle - fromAngle) * eased;
      this.updateActiveTurn(this.activeTurn.angle);
      if (progress >= 1) this.finishActiveTurn();
    }
    this.renderer.render(this.scene, this.camera);
    this.animationFrame = requestAnimationFrame(this.renderFrame);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.animationFrame);
    this.resizeObserver?.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener("pointerdown", this.handlePointerDown);
    canvas.removeEventListener("pointermove", this.handlePointerMove);
    canvas.removeEventListener("pointerup", this.handlePointerUp);
    canvas.removeEventListener("pointercancel", this.handlePointerCancel);
    canvas.removeEventListener("wheel", this.handleWheel);
    canvas.removeEventListener("contextmenu", this.handleContextMenu);
    for (const piece of this.pieces) {
      piece.group.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
      });
    }
    this.bodyMaterial.dispose();
    this.edgeMaterial.dispose();
    this.stickerMaterial.dispose();
    this.renderer.dispose();
    this.host.replaceChildren();
    for (const key of [
      "rendererReady", "renderer", "engineVariant", "ghostPieceCount",
      "ghostVolume", "ghostGeometry", "ghostAligned", "ghostOffsets",
      "ghostLegalSideTurns", "mouseTurnMode", "mouseLastDragAction",
      "mouseLastSelectedAxis", "mouseLastSelectedLayer",
    ]) delete this.host.dataset[key];
    this.dragState = null;
    this.pointerPreview = null;
    this.moveQueue = [];
    this.activeTurn = null;
  }
}
