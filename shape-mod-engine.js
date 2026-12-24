import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js";
import { createOrbitInertiaDriver, createTouchCameraController, dragTurnProgress, getDragPixelsPerQuarterTurn, normalizeCameraSensitivity, releasePointerCaptureSafely } from "./viewer-input.js";
import { parseCubeMove, parseCubeAlgorithm } from "./cube-notation.js";
import { buildShapeModGeometry } from "./shape-mod-geometry.js";

function polygonGeometry(vertices, centroid, normal = null, offset = 0, inset = 0.9) {
  const points = [];
  const faceCentre = vertices.reduce((sum, point) => [
    sum[0] + point[0] / vertices.length,
    sum[1] + point[1] / vertices.length,
    sum[2] + point[2] / vertices.length,
  ], [0, 0, 0]);
  const insetVertices = vertices.map((point) => [
    faceCentre[0] + (point[0] - faceCentre[0]) * inset,
    faceCentre[1] + (point[1] - faceCentre[1]) * inset,
    faceCentre[2] + (point[2] - faceCentre[2]) * inset,
  ]);
  const [first, ...rest] = insetVertices;
  for (let index = 0; index < rest.length - 1; index += 1) {
    for (const point of [first, rest[index], rest[index + 1]]) {
      const x = point[0] - centroid[0] + (normal ? normal[0] * offset : 0);
      const y = point[1] - centroid[1] + (normal ? normal[1] * offset : 0);
      const z = point[2] - centroid[2] + (normal ? normal[2] * offset : 0);
      points.push(x, y, z);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export class ShapeModRenderer {
  constructor(host, variant, options = {}) {
    if (!(host instanceof HTMLElement)) throw new TypeError("A viewer host element is required.");
    if (!["axis", "windmill", "fisher"].includes(variant)) {
      throw new RangeError("The shape-mod engine supports Axis, Windmill and Fisher Cube.");
    }

    this.host = host;
    this.variant = variant;
    this.onMove = typeof options.onMove === "function" ? options.onMove : (move) => this.applyMove(move);
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pickTargets = [];
    this.disposed = false;
    this.moveQueue = [];
    this.activeTurn = null;
    this.animationFrame = null;
    this.resizeObserver = null;
    this.dragState = null;
    this.pointerTurn = null;
    this.theta = Math.PI / 4 + (variant === "axis" ? 0.18 : variant === "fisher" ? -0.12 : 0.05);
    this.phi = variant === "axis" ? 0.95 : 1.03;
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
    this.initialDistance = 7.5;
    this.distance = this.initialDistance;
    this.basisData = buildShapeModGeometry(variant);
    this.basis = this.basisData.basis.map((axis) => new THREE.Vector3(...axis));
    this.pieces = [];
    this.stickerMaterials = new Map();

    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 70);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.8));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(5, 7, 8);
    this.scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x8fc9ff, 0.72);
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
    canvas.dataset.engine = "three.js-shape-mod";
    canvas.dataset.puzzle = variant;
    canvas.setAttribute(
      "aria-label",
      (variant === "axis" ? "Axis Cube" : variant === "fisher" ? "Fisher Cube" : "Windmill Cube") +
        " interactive shape-mod puzzle",
    );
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
    host.dataset.engineVariant = variant;
    host.dataset.shapePieceCount = String(this.pieces.length);
    host.dataset.shapePickableStickerCount = String(this.pickTargets.length);
    host.dataset.shapeGeometry = "convex-cut-partition";
    host.dataset.shapeVolume = String(this.basisData.totalVolume);
    const surfacePatchCounts = Object.fromEntries(["px", "nx", "py", "ny", "pz", "nz"].map((key) => [
      key,
      this.basisData.pieces.reduce((count, piece) => count + piece.faces.filter((face) => face.kind === "shell" && face.faceKey === key).length, 0),
    ]));
    host.dataset.shapeSurfacePatchCounts = JSON.stringify(surfacePatchCounts);
    host.dataset.shapeStickerInset = "0.9";
    host.dataset.renderer = "three.js-shape-mod";
  }

  createMaterials() {
    this.bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x18222e,
      roughness: 0.78,
      metalness: 0.03,
      flatShading: true,
    });
    this.edgeMaterial = new THREE.LineBasicMaterial({ color: 0x08111b, transparent: true, opacity: 0.8 });
    for (const { key, color } of [
      { key: "px", color: 0xe84149 },
      { key: "nx", color: 0xf18b31 },
      { key: "py", color: 0xf4f5f0 },
      { key: "ny", color: 0xf5d12f },
      { key: "pz", color: 0x269b62 },
      { key: "nz", color: 0x286fbd },
    ]) {
      this.stickerMaterials.set(key, new THREE.MeshStandardMaterial({
        color,
        roughness: 0.42,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }));
    }
  }

  createPieces() {
    for (const descriptor of this.basisData.pieces) {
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
      const body = new THREE.Mesh(bodyGeometry, this.bodyMaterial);
      body.castShadow = false;
      body.receiveShadow = false;
      group.add(body);

      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(bodyGeometry, 20), this.edgeMaterial);
      group.add(edges);

      for (const face of descriptor.faces) {
        if (face.kind !== "shell" || !face.faceKey) continue;
        const stickerGeometry = polygonGeometry(face.vertices, descriptor.centroid, face.normal, 0.014);
        const sticker = new THREE.Mesh(stickerGeometry, this.stickerMaterials.get(face.faceKey));
        sticker.renderOrder = 2;
        sticker.userData.pieceIndex = this.pieces.length;
        sticker.userData.faceNormal = [...face.normal];
        this.pickTargets.push(sticker);
        group.add(sticker);
      }

      group.position.set(...descriptor.centroid);
      this.root.add(group);
      this.pieces.push({
        group,
        grid: [...descriptor.grid],
        gridPosition: new THREE.Vector3(...descriptor.gridPosition),
        homeCentroid: [...descriptor.centroid],
      });
    }
  }

  parseAlgorithm(algorithm) {
    return parseCubeAlgorithm(algorithm, 3);
  }

  parseMove(token) {
    return parseCubeMove(token, 3);
  }

  affectedPieces(spec) {
    const layers = new Set(spec.layers);
    return this.pieces.filter((piece) =>
      layers.has(Math.round(piece.gridPosition.getComponent(spec.axis) + 1))
    );
  }

  applyImmediate(spec) {
    const worldAxis = this.basis[spec.axis];
    const worldRotation = new THREE.Quaternion().setFromAxisAngle(
      worldAxis,
      spec.quarterTurns * Math.PI / 2,
    );
    const localAxis = new THREE.Vector3(
      spec.axis === 0 ? 1 : 0,
      spec.axis === 1 ? 1 : 0,
      spec.axis === 2 ? 1 : 0,
    );
    const localRotation = new THREE.Quaternion().setFromAxisAngle(
      localAxis,
      spec.quarterTurns * Math.PI / 2,
    );

    for (const piece of this.affectedPieces(spec)) {
      piece.group.position.applyQuaternion(worldRotation);
      piece.group.quaternion.premultiply(worldRotation).normalize();
      piece.gridPosition.applyQuaternion(localRotation);
      piece.gridPosition.set(
        Math.round(piece.gridPosition.x),
        Math.round(piece.gridPosition.y),
        Math.round(piece.gridPosition.z),
      );
    }
  }

  setAlgorithm(algorithm, { animate = false } = {}) {
    const tokens = this.parseAlgorithm(algorithm);
    this.moveQueue = [];
    this.activeTurn = null;
    this.resetPieces();
    if (animate) {
      this.moveQueue.push(...tokens.map((token) => this.parseMove(token)));
    } else {
      for (const token of tokens) this.applyImmediate(this.parseMove(token));
    }
  }

  applyMove(token) {
    this.moveQueue.push(this.parseMove(token));
    return true;
  }

  resetPieces() {
    this.pointerTurn = null;
    this.dragState = null;
    this.moveQueue = [];
    this.activeTurn = null;
    for (const piece of this.pieces) {
      piece.group.position.set(...piece.homeCentroid);
      piece.group.quaternion.identity();
      piece.gridPosition.set(...piece.grid.map((index) => index - 1));
    }
  }

  reset() {
    this.resetPieces();
  }

  startNextTurn() {
    if (this.activeTurn || !this.moveQueue.length) return;
    const spec = this.moveQueue.shift();
    const affected = this.affectedPieces(spec);
    this.activeTurn = {
      spec,
      affected,
      starts: affected.map((piece) => ({
        piece,
        position: piece.group.position.clone(),
        quaternion: piece.group.quaternion.clone(),
      })),
      axis: this.basis[spec.axis],
      angle: 0,
      startedAt: performance.now(),
      duration: 170,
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

  finishActiveTurn() {
    if (!this.activeTurn) return;
    const { spec, starts } = this.activeTurn;
    // The animated poses are temporary. Restore the pre-turn transforms and
    // commit the move once so the rendered and logical states stay identical.
    for (const start of starts) {
      start.piece.group.position.copy(start.position);
      start.piece.group.quaternion.copy(start.quaternion);
    }
    this.applyImmediate(spec);
    this.activeTurn = null;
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
    this.root.updateMatrixWorld(true);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.pickTargets, false)[0];
    if (!hit || !Number.isInteger(hit.object.userData.pieceIndex)) return null;
    const piece = this.pieces[hit.object.userData.pieceIndex];
    if (!piece) return null;
    const normal = new THREE.Vector3(...hit.object.userData.faceNormal)
      .applyQuaternion(piece.group.quaternion)
      .applyQuaternion(this.root.quaternion.clone().invert())
      .normalize();
    const point = this.root.worldToLocal(hit.point.clone());
    return { pieceIndex: hit.object.userData.pieceIndex, normal, point };
  }

  dragProjection(pick, deltaX, deltaY) {
    if (!pick || Math.hypot(deltaX, deltaY) < 6) return null;
    const piece = this.pieces[pick.pieceIndex];
    if (!piece) return null;
    this.camera.updateMatrixWorld(true);
    this.root.updateMatrixWorld(true);
    const rightWorld = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const upWorld = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    const worldDrag = rightWorld.multiplyScalar(deltaX).addScaledVector(upWorld, -deltaY);
    const origin = this.root.worldToLocal(new THREE.Vector3(0, 0, 0));
    const dragLocal = this.root.worldToLocal(worldDrag.clone()).sub(origin);
    const candidates = this.basis.map((axis, index) => {
      const projectedDrag = dragLocal.clone().addScaledVector(axis, -dragLocal.dot(axis));
      const radial = pick.point.clone().addScaledVector(axis, -pick.point.dot(axis));
      let tangent = axis.clone().cross(radial);
      if (tangent.lengthSq() < 1e-6) {
        const localRight = this.root.worldToLocal(rightWorld.clone()).sub(origin).projectOnPlane(axis);
        const localUp = this.root.worldToLocal(upWorld.clone()).sub(origin).projectOnPlane(axis);
        tangent = Math.abs(projectedDrag.dot(localRight)) >= Math.abs(projectedDrag.dot(localUp))
          ? localRight : localUp;
      }
      if (projectedDrag.lengthSq() < 1e-8 || tangent.lengthSq() < 1e-8) {
        return { index, alignment: 0, signedDot: 0, tangentialDistance: 0 };
      }
      const projectedDistance = projectedDrag.length();
      projectedDrag.normalize();
      tangent.normalize();
      const signedDot = projectedDrag.dot(tangent);
      return {
        index,
        alignment: Math.abs(signedDot),
        signedDot,
        tangentialDistance: signedDot * projectedDistance,
      };
    }).sort((a, b) => b.alignment - a.alignment);
    const axisMatch = candidates[0];
    if (!axisMatch || axisMatch.alignment < 0.2) return null;

    const axisIndex = axisMatch.index;
    const turnAxis = this.basis[axisIndex];
    const coordinate = Math.round(piece.gridPosition.getComponent(axisIndex));
    const side = coordinate === 0
      ? (pick.normal.dot(turnAxis) >= 0 ? 1 : -1)
      : Math.sign(coordinate);
    const face = coordinate === 0
      ? ["M", "E", "S"][axisIndex]
      : side > 0 ? ["R", "U", "F"][axisIndex] : ["L", "D", "B"][axisIndex];
    const depth = coordinate === 0 ? 2 : 1;
    const prime = (axisMatch.signedDot > 0) === (side > 0);
    const token = face + (prime ? "'" : "");
    this.host.dataset.mouseLastSelectedAxis = ["x", "y", "z"][axisIndex];
    this.host.dataset.mouseLastSelectedLayer = String(coordinate);
    this.host.dataset.mouseLastDragAlignment = axisMatch.alignment.toFixed(3);
    this.host.dataset.mouseLastDragDot = axisMatch.signedDot.toFixed(4);
    return {
      token,
      axisIndex,
      coordinate,
      signedDot: axisMatch.signedDot,
      alignment: axisMatch.alignment,
      tangentialDistance: axisMatch.tangentialDistance,
    };
  }

  moveTokenFromDrag(pick, deltaX, deltaY) {
    return this.dragProjection(pick, deltaX, deltaY)?.token || null;
  }

  restorePointerPreview(drag) {
    if (drag?.startTransforms) {
      for (const start of drag.startTransforms) {
        start.piece.group.position.copy(start.position);
        start.piece.group.quaternion.copy(start.quaternion);
      }
    }
    this.pointerTurn = null;
    this.host.dataset.mousePreviewAngle = "0";
    this.host.dataset.mouseLastPreviewMove = "";
  }

  updatePointerTurnPreview(drag, clientX, clientY) {
    const deltaX = clientX - drag.startX;
    const deltaY = clientY - drag.startY;
    const projection = this.dragProjection(drag.pick, deltaX, deltaY);
    if (!projection) {
      this.restorePointerPreview(drag);
      return null;
    }
    const spec = this.parseMove(projection.token);
    if (!drag.startTransforms) {
      drag.startTransforms = this.pieces.map((piece) => ({
        piece,
        position: piece.group.position.clone(),
        quaternion: piece.group.quaternion.clone(),
      }));
    }
    // Restore every piece to the pose from pointer-down. The user may cross
    // from one internal axis to another during the same gesture.
    this.restorePointerPreview(drag);
    const startsByPiece = new Map(drag.startTransforms.map((start) => [start.piece, start]));
    const starts = this.affectedPieces(spec).map((piece) => startsByPiece.get(piece));
    const quarterTurnPixels = getDragPixelsPerQuarterTurn(
      this.renderer.domElement.clientHeight, this.initialDistance, this.distance,
    ) * 0.45;
    const fraction = dragTurnProgress(projection.tangentialDistance, quarterTurnPixels);
    const angle = spec.quarterTurns * Math.PI / 2 * fraction;
    const rotation = new THREE.Quaternion().setFromAxisAngle(this.basis[spec.axis], angle);
    for (const start of starts) {
      start.piece.group.position.copy(start.position).applyQuaternion(rotation);
      start.piece.group.quaternion.copy(rotation).multiply(start.quaternion).normalize();
    }
    this.pointerTurn = { spec, angle };
    this.host.dataset.mousePreviewAngle = angle.toFixed(4);
    this.host.dataset.mouseLastPreviewMove = projection.token;
    return { ...projection, spec, angle, fraction, starts };
  }

  bindControls() {
    const canvas = this.renderer.domElement;
    this.handlePointerDown = (event) => {
      if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
      this.orbitInertia?.stop();
      const orbit = event.button !== 0 || event.shiftKey ||
        this.host.dataset.interactionMode === "orbit";
      const pick = orbit ? null : this.pickSticker(event.clientX, event.clientY);
      if (pick) {
        const pickedPiece = this.pieces[pick.pieceIndex];
        this.host.dataset.mouseLastPickedGrid = pickedPiece?.gridPosition.toArray()
          .map((value) => Math.round(value)).join(",") || "";
        this.host.dataset.mouseLastPickedNormal = [pick.normal.x, pick.normal.y, pick.normal.z]
          .map((value) => value.toFixed(3)).join(",");
      } else {
        delete this.host.dataset.mouseLastPickedGrid;
        delete this.host.dataset.mouseLastPickedNormal;
      }
      this.host.dataset.mouseLastPointerPick = pick ? "picked" : "empty";
      this.dragState = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        lastAt: performance.now(),
        startX: event.clientX,
        startY: event.clientY,
        pick,
        startTransforms: null,
        mode: orbit || !pick ? "orbit" : "pending-turn",
      };
      this.pointerTurn = null;
      canvas.setPointerCapture?.(event.pointerId);
      if (event.button === 2) event.preventDefault();
    };
    this.handlePointerMove = (event) => {
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      const dx = event.clientX - this.dragState.x;
      const dy = event.clientY - this.dragState.y;
      const now = performance.now();
      const elapsedMs = now - (this.dragState.lastAt || now);
      const total = Math.hypot(event.clientX - this.dragState.startX, event.clientY - this.dragState.startY);
      if (this.dragState.mode === "pending-turn" && total >= 6) this.dragState.mode = "turn";
      if (this.dragState.mode === "turn" && this.dragState.pick) {
        this.updatePointerTurnPreview(this.dragState, event.clientX, event.clientY);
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
        const preview = this.updatePointerTurnPreview(drag, event.clientX, event.clientY);
        const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
        const token = preview && preview.fraction >= 0.18 ? preview.token : null;
        this.host.dataset.mouseLastGeneratedMove = token || "none";
        this.pointerTurn = null;
        if (token && preview) {
          this.activeTurn = {
            spec: preview.spec,
            affected: this.affectedPieces(preview.spec),
            starts: preview.starts,
            axis: this.basis[preview.spec.axis],
            angle: preview.angle,
            fromAngle: preview.angle,
            targetAngle: preview.spec.quarterTurns * Math.PI / 2,
            startedAt: performance.now(),
            duration: 125,
          };
          this.onMove(token, { rendererHandled: true });
        } else {
          this.restorePointerPreview(drag);
        }
      } else {
        this.restorePointerPreview(drag);
      }
      if (drag.mode === "orbit") this.orbitInertia?.release();
      canvas.releasePointerCapture?.(event.pointerId);
    };
    this.handlePointerCancel = (event) => {
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      this.orbitInertia?.stop();
      const drag = this.dragState;
      this.dragState = null;
      this.restorePointerPreview(drag);
      releasePointerCaptureSafely(canvas, event.pointerId);
    };
    this.handleWheel = (event) => {
      event.preventDefault();
      this.distance = Math.max(4.7, Math.min(14, this.distance * Math.exp(event.deltaY * 0.001)));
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
      getDistanceLimits: () => ({ min: 4.7, max: 14 }),
      getSensitivity: () => this.host.dataset.cameraSensitivity,
      inertia: this.orbitInertia,
      cancelActiveGesture: () => {
        const drag = this.dragState;
        this.dragState = null;
        if (drag) this.restorePointerPreview(drag);
        else this.pointerTurn = null;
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
    canvas.addEventListener("contextmenu", this.handleContextMenu);
  }

  resetView() {
    this.orbitInertia?.stop();
    this.theta = Math.PI / 4 + (this.variant === "axis" ? 0.18 : this.variant === "fisher" ? -0.12 : 0.05);
    this.phi = this.variant === "axis" ? 0.95 : 1.03;
    this.distance = this.initialDistance;
    this.updateCamera();
  }

  renderFrame(now) {
    if (this.disposed) return;
    this.startNextTurn();
    if (this.activeTurn) {
      const progress = Math.min(1, (now - this.activeTurn.startedAt) / this.activeTurn.duration);
      const eased = progress * progress * (3 - 2 * progress);
      if (Number.isFinite(this.activeTurn.fromAngle)) {
        this.activeTurn.angle = this.activeTurn.fromAngle +
          (this.activeTurn.targetAngle - this.activeTurn.fromAngle) * eased;
      } else {
        this.activeTurn.angle = this.activeTurn.spec.quarterTurns * Math.PI / 2 * eased;
      }
      this.updateActiveTurn(this.activeTurn.angle);
      if (progress >= 1) this.finishActiveTurn();
    }
    this.renderer.render(this.scene, this.camera);
    this.animationFrame = requestAnimationFrame(this.renderFrame);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.touchCameraController?.dispose();
    this.dragState = null;
    this.pointerTurn = null;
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
    for (const piece of this.pieces) {
      piece.group.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
      });
    }
    this.bodyMaterial.dispose();
    this.edgeMaterial.dispose();
    for (const material of this.stickerMaterials.values()) material.dispose();
    this.renderer.dispose();
    this.host.replaceChildren();
    delete this.host.dataset.rendererReady;
    delete this.host.dataset.engineVariant;
    delete this.host.dataset.shapePieceCount;
    delete this.host.dataset.shapePickableStickerCount;
    delete this.host.dataset.shapeGeometry;
    delete this.host.dataset.shapeVolume;
    delete this.host.dataset.shapeSurfacePatchCounts;
    delete this.host.dataset.shapeStickerInset;
    delete this.host.dataset.mouseLastPreviewMove;
    delete this.host.dataset.mousePreviewAngle;
    delete this.host.dataset.mouseLastGeneratedMove;
    delete this.host.dataset.mouseLastPreviewMove;
    delete this.host.dataset.mousePreviewAngle;
    delete this.host.dataset.mouseLastGeneratedMove;
    delete this.host.dataset.mouseLastSelectedAxis;
    delete this.host.dataset.mouseLastSelectedLayer;
    delete this.host.dataset.mouseLastDragAlignment;
    delete this.host.dataset.mouseLastPickedGrid;
    delete this.host.dataset.mouseLastPickedNormal;
    delete this.host.dataset.mouseLastGeneratedMove;
    delete this.host.dataset.mouseLastPointerPick;
    delete this.host.dataset.renderer;
    delete this.host.dataset.mouseTurnMode;
    this.moveQueue = [];
    this.activeTurn = null;
  }
}
