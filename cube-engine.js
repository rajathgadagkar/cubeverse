import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js";
import { createOrbitInertiaDriver, createTouchCameraController, dragTurnProgress, getDragPixelsPerQuarterTurn, normalizeCameraSensitivity, releasePointerCaptureSafely } from "./viewer-input.js";
import {
  parseCubeMove,
  parseCubeAlgorithm,
  parseCuboidMove,
  parseCuboidAlgorithm,
} from "./cube-notation.js";

const FACE_DEFINITIONS = [
  { key: "px", axis: 0, side: 1, color: 0xe84149 },
  { key: "nx", axis: 0, side: -1, color: 0xf18b31 },
  { key: "py", axis: 1, side: 1, color: 0xf4f5f0 },
  { key: "ny", axis: 1, side: -1, color: 0xf5d12f },
  { key: "pz", axis: 2, side: 1, color: 0x269b62 },
  { key: "nz", axis: 2, side: -1, color: 0x286fbd },
];
const FACE_KEY_BY_NORMAL = new Map(FACE_DEFINITIONS.map((face) => [face.axis + ":" + face.side, face.key]));
const FACELET_COLORS = new Map(FACE_DEFINITIONS.map((face) => [face.key, face.color]));
const MIRROR_STEEL = 0xb7c3cc;
const PREVIEW_PALETTES = {
  axis: [0x41a7a0, 0xe3b65e, 0xede8dc, 0xd96d56, 0x4e729e, 0x9d78b8],
  windmill: [0xe2a344, 0x4d8796, 0xe9dfc9, 0xa8534c, 0x5b8e69, 0x6c6b9c],
  fisher: [0x3a8e89, 0xd9a441, 0xf0e8d7, 0xbf655a, 0x5575a4, 0x8f6ea8],
  ghost: [0xb7c3cc, 0x8d9aa8, 0xe4e8eb, 0x6f7a86, 0x9caab5, 0x56616c],
};

function roundedNormal(vector) {
  return new THREE.Vector3(Math.round(vector.x), Math.round(vector.y), Math.round(vector.z));
}
function faceKeyFromNormal(normal) {
  const axis = Math.abs(normal.x) > 0.5 ? 0 : Math.abs(normal.y) > 0.5 ? 1 : 2;
  const side = Math.sign(axis === 0 ? normal.x : axis === 1 ? normal.y : normal.z);
  return FACE_KEY_BY_NORMAL.get(axis + ":" + side);
}
function faceQuaternion(normal) {
  return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
}
function stickerCapacity(face, dimensions) {
  if (face.axis === 0) return dimensions[1] * dimensions[2];
  if (face.axis === 1) return dimensions[0] * dimensions[2];
  return dimensions[0] * dimensions[1];
}
function axisVector(axis) {
  return new THREE.Vector3(axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0);
}

export class CubeRenderer {
  constructor(host, size, options = {}) {
    if (!(host instanceof HTMLElement)) throw new TypeError("A viewer host element is required.");
    if (!Number.isInteger(size) || size < 2 || size > 20) {
      throw new RangeError("Cube size must be between 2 and 20.");
    }

    this.host = host;
    this.size = size;
    this.dimensions = options.dimensions ? [...options.dimensions] : [size, size, size];
    if (this.dimensions.length !== 3 || this.dimensions.some((dimension) =>
      !Number.isInteger(dimension) || dimension < 2 || dimension > 20
    )) {
      throw new RangeError("Puzzle dimensions must contain three integers from 2 through 20.");
    }
    this.isCuboid = !(this.dimensions[0] === this.dimensions[1] &&
      this.dimensions[1] === this.dimensions[2]);
    this.variant = options.variant || "standard";
    this.onMove = typeof options.onMove === "function" ? options.onMove : (move) => this.applyMove(move);
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.stickerPickInfo = new Map();
    this.isMirror = this.variant === "mirror";
    this.previewOnly = Boolean(options.previewOnly);
    this.maxDimension = Math.max(...this.dimensions);
    this.centers = this.dimensions.map((dimension) => (dimension - 1) / 2);
    this.layerWidths = this.dimensions.map((dimension) => Array(dimension).fill(0.94));
    this.layerCenters = this.dimensions.map((dimension) =>
      Array.from({ length: dimension }, (_, index) => index - (dimension - 1) / 2)
    );

    if (this.isMirror) {
      const widths = [0.68, 1.22, 0.68];
      this.layerWidths = this.dimensions.map(() => widths.slice());
      this.layerCenters = this.dimensions.map(() => [-0.97, 0, 0.97]);
    }

    this.cubies = [];
    this.stickerMeshes = new Map();
    this.moveQueue = [];
    this.activeTurn = null;
    this.animationFrame = null;
    this.resizeObserver = null;
    this.disposed = false;
    this.dragState = null;
    this.pointerTurn = null;
    this.theta = this.variant === "fisher" ? Math.PI / 4 + 0.25 : Math.PI / 4;
    this.phi = this.variant === "axis" ? 0.82 : 1.04;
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
    this.initialDistance = this.maxDimension * (this.isCuboid ? 2.9 : 2.45);
    this.distance = this.initialDistance;

    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, this.maxDimension * 15);
    this.scene.add(new THREE.AmbientLight(0xffffff, this.isMirror ? 1.9 : 1.75));
    const keyLight = new THREE.DirectionalLight(0xffffff, this.isMirror ? 2.8 : 2.3);
    keyLight.position.set(this.maxDimension * 1.5, this.maxDimension * 2, this.maxDimension * 2.5);
    this.scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x8fc9ff, 0.65);
    fillLight.position.set(-this.maxDimension, this.maxDimension * 0.5, -this.maxDimension);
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
    canvas.dataset.engine = "three.js";
    canvas.dataset.puzzle = this.isCuboid
      ? this.dimensions.join("x")
      : this.dimensions.join("x");
    canvas.dataset.variant = this.variant;
    canvas.setAttribute("aria-label", this.isCuboid
      ? this.dimensions.join(" by ") + " interactive cuboid"
      : this.variant === "standard"
        ? size + " by " + size + " by " + size + " interactive cube"
        : this.variant + " cube 3D model");
    canvas.style.cssText = "width:100%;height:100%;display:block;touch-action:none";
    host.replaceChildren(canvas);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.createGeometry();
    this.stickerFaceByMesh = new Map([...this.stickerMeshes.entries()].map(([key, mesh]) => [mesh, key]));
    this.createSolvedState();
    this.bindControls();
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.renderFrame = this.renderFrame.bind(this);
    this.animationFrame = requestAnimationFrame(this.renderFrame);

    host.dataset.rendererReady = "true";
    host.dataset.rendererMotion = "idle";
    host.dataset.rendererQueuedTurns = "0";
    host.dataset.mouseTurnMode = "face-drag";
    host.dataset.cubeSize = String(size);
    host.dataset.cubeDimensions = this.dimensions.join("x");
    host.dataset.cubieCount = String(this.dimensions.reduce((product, dimension) => product * dimension, 1));
    host.dataset.stickerCount = String(
      2 * (this.dimensions[0] * this.dimensions[1] +
      this.dimensions[1] * this.dimensions[2] +
      this.dimensions[0] * this.dimensions[2])
    );
    host.dataset.engineVariant = this.variant;
    if (this.isMirror) {
      host.dataset.mirrorLayerWidths = this.layerWidths[0].join(",");
      host.dataset.mirrorLayerCentres = this.layerCenters[0].join(",");
      host.dataset.mirrorStickerInset = "0.94";
    }
  }

  createGeometry() {
    const cubieCount = this.dimensions.reduce((product, dimension) => product * dimension, 1);
    const cubieColor = this.isMirror ? 0x29323a : 0x101820;
    const cubieRoughness = this.isMirror ? 0.25 : 0.68;
    const cubieMetalness = this.isMirror ? 0.68 : 0.04;
    // Use unit geometry: layerWidths already encode the intended physical cubie dimensions.
    // Applying 0.94 here as well squashed every mirror piece and created the large gaps in the supplied screenshot.
    this.cubieGeometry = new THREE.BoxGeometry(1, 1, 1);
    this.cubieMaterial = new THREE.MeshStandardMaterial({
      color: cubieColor,
      roughness: cubieRoughness,
      metalness: cubieMetalness,
    });
    this.cubieMesh = new THREE.InstancedMesh(this.cubieGeometry, this.cubieMaterial, cubieCount);
    this.cubieMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.root.add(this.cubieMesh);

    this.stickerMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.stickerGeometry = new THREE.PlaneGeometry(1, 1);
    for (const face of FACE_DEFINITIONS) {
      const mesh = new THREE.InstancedMesh(
        this.stickerGeometry,
        this.stickerMaterial,
        stickerCapacity(face, this.dimensions),
      );
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.root.add(mesh);
      this.stickerMeshes.set(face.key, mesh);
    }

    if (this.variant === "axis") this.root.rotation.set(0.14, 0.18, Math.PI / 4);
    if (this.variant === "windmill") this.root.rotation.set(0.22, 0.13, 0.18);
    if (this.variant === "fisher") this.root.rotation.set(0.08, Math.PI / 4, 0.06);
    if (this.variant === "ghost") this.root.rotation.set(0.24, Math.PI / 4, -0.16);
  }

  stickerColor(face, stickerIndex) {
    if (this.isMirror) return MIRROR_STEEL;
    const palette = PREVIEW_PALETTES[this.variant];
    if (palette) return palette[FACE_DEFINITIONS.findIndex((entry) => entry.key === face.key)];
    return stickerIndex;
  }

  makeStickerList(x, y, z) {
    const stickers = [];
    const palette = PREVIEW_PALETTES[this.variant];
    const push = (axis, side, faceKey) => {
      const face = FACE_DEFINITIONS.find((entry) => entry.key === faceKey);
      const color = this.isMirror
        ? MIRROR_STEEL
        : palette ? palette[FACE_DEFINITIONS.indexOf(face)] : FACELET_COLORS.get(faceKey);
      stickers.push({ normal: axisVector(axis).multiplyScalar(side), color, faceKey });
    };
    if (x === this.dimensions[0] - 1) push(0, 1, "px");
    if (x === 0) push(0, -1, "nx");
    if (y === this.dimensions[1] - 1) push(1, 1, "py");
    if (y === 0) push(1, -1, "ny");
    if (z === this.dimensions[2] - 1) push(2, 1, "pz");
    if (z === 0) push(2, -1, "nz");
    return stickers;
  }

  createSolvedState() {
    this.cubies = [];
    for (let x = 0; x < this.dimensions[0]; x += 1) {
      for (let y = 0; y < this.dimensions[1]; y += 1) {
        for (let z = 0; z < this.dimensions[2]; z += 1) {
          this.cubies.push({
            grid: [x, y, z],
            position: new THREE.Vector3(
              this.layerCenters[0][x],
              this.layerCenters[1][y],
              this.layerCenters[2][z],
            ),
            scale: new THREE.Vector3(
              this.layerWidths[0][x],
              this.layerWidths[1][y],
              this.layerWidths[2][z],
            ),
            quaternion: new THREE.Quaternion(),
            stickers: this.makeStickerList(x, y, z),
          });
        }
      }
    }
    this.updateInstances();
  }

  updateInstances(active = null) {
    const matrix = new THREE.Matrix4();
    const activeQuaternion = active
      ? new THREE.Quaternion().setFromAxisAngle(active.axisVector, active.angle)
      : null;
    const counts = new Map(FACE_DEFINITIONS.map((face) => [face.key, 0]));
    const pickInfo = new Map(FACE_DEFINITIONS.map((face) => [face.key, []]));

    for (let index = 0; index < this.cubies.length; index += 1) {
      const cubie = this.cubies[index];
      let position = cubie.position;
      let quaternion = cubie.quaternion;
      if (active && active.affected.has(index)) {
        position = cubie.position.clone().applyQuaternion(activeQuaternion);
        quaternion = activeQuaternion.clone().multiply(cubie.quaternion);
      }
      matrix.compose(position, quaternion, cubie.scale);
      this.cubieMesh.setMatrixAt(index, matrix);

      for (const sticker of cubie.stickers) {
        const worldNormal = roundedNormal(sticker.normal.clone().applyQuaternion(quaternion));
        const faceKey = faceKeyFromNormal(worldNormal);
        const mesh = this.stickerMeshes.get(faceKey);
        if (!mesh) continue;

        const axis = Math.abs(sticker.normal.x) > 0.5 ? 0 : Math.abs(sticker.normal.y) > 0.5 ? 1 : 2;
        const tangentAxes = [0, 1, 2].filter((candidate) => candidate !== axis);
        const stickerInset = this.isMirror ? 0.94 : 0.82;
        const stickerScale = new THREE.Vector3(
          Math.max(0.08, cubie.scale.x * stickerInset),
          Math.max(0.08, cubie.scale.y * stickerInset),
          1,
        );
        if (axis === 0) {
          stickerScale.set(cubie.scale.z * stickerInset, cubie.scale.y * stickerInset, 1);
        } else if (axis === 1) {
          stickerScale.set(cubie.scale.x * stickerInset, cubie.scale.z * stickerInset, 1);
        } else {
          stickerScale.set(cubie.scale.x * stickerInset, cubie.scale.y * stickerInset, 1);
        }
        const normalHalfSize = cubie.scale.getComponent(axis) * 0.5 + 0.018;
        const worldPosition = position.clone().addScaledVector(worldNormal, normalHalfSize);
        const stickerRotation = quaternion.clone().multiply(faceQuaternion(sticker.normal));
        matrix.compose(worldPosition, stickerRotation, stickerScale);
        const stickerIndex = counts.get(faceKey);
        pickInfo.get(faceKey)[stickerIndex] = { cubieIndex: index, normal: worldNormal.clone() };
        mesh.setMatrixAt(stickerIndex, matrix);
        mesh.setColorAt(stickerIndex, new THREE.Color(sticker.color));
        counts.set(faceKey, stickerIndex + 1);
      }
    }

    this.stickerPickInfo = pickInfo;
    this.cubieMesh.instanceMatrix.needsUpdate = true;
    for (const face of FACE_DEFINITIONS) {
      const mesh = this.stickerMeshes.get(face.key);
      mesh.count = counts.get(face.key);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  layerIndexForPosition(axis, coordinate) {
    const centers = this.layerCenters[axis];
    let bestIndex = 0;
    let bestDistance = Infinity;
    for (let index = 0; index < centers.length; index += 1) {
      const distance = Math.abs(centers[index] - coordinate);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    }
    return bestIndex;
  }

  parseMove(token) {
    return this.isCuboid
      ? parseCuboidMove(token, this.dimensions)
      : parseCubeMove(token, this.size);
  }

  parseAlgorithm(algorithm) {
    return this.isCuboid
      ? parseCuboidAlgorithm(algorithm, this.dimensions)
      : parseCubeAlgorithm(algorithm, this.size);
  }

  layersForMove(spec) {
    const selected = new Set(spec.layers);
    const affected = new Set();
    for (let index = 0; index < this.cubies.length; index += 1) {
      const cubie = this.cubies[index];
      if (selected.has(this.layerIndexForPosition(spec.axis, cubie.position.getComponent(spec.axis)))) {
        affected.add(index);
      }
    }
    return affected;
  }

  applyImmediate(spec) {
    const rotation = new THREE.Quaternion().setFromAxisAngle(
      axisVector(spec.axis),
      spec.quarterTurns * Math.PI / 2,
    );
    for (const index of this.layersForMove(spec)) {
      const cubie = this.cubies[index];
      cubie.position.applyQuaternion(rotation);
      const snapped = [0, 1, 2].map((axis) => {
        const centers = this.layerCenters[axis];
        return centers.reduce((best, value) =>
          Math.abs(value - cubie.position.getComponent(axis)) <
          Math.abs(best - cubie.position.getComponent(axis)) ? value : best
        , centers[0]);
      });
      cubie.position.set(snapped[0], snapped[1], snapped[2]);
      cubie.quaternion.premultiply(rotation).normalize();
      cubie.quaternion.set(
        Math.round(cubie.quaternion.x * 1e8) / 1e8,
        Math.round(cubie.quaternion.y * 1e8) / 1e8,
        Math.round(cubie.quaternion.z * 1e8) / 1e8,
        Math.round(cubie.quaternion.w * 1e8) / 1e8,
      ).normalize();
      cubie.grid = [0, 1, 2].map((axis) =>
        this.layerIndexForPosition(axis, cubie.position.getComponent(axis))
      );
    }
  }

  setAlgorithm(algorithm, { animate = false } = {}) {
    const tokens = this.parseAlgorithm(algorithm);
    this.moveQueue = [];
    this.activeTurn = null;
    this.pointerTurn = null;
    this.dragState = null;
    this.createSolvedState();
    if (animate) {
      this.moveQueue.push(...tokens.map((token) => this.parseMove(token)));
    } else {
      for (const token of tokens) this.applyImmediate(this.parseMove(token));
      this.updateInstances();
    }
    this.publishMotionState();
  }

  publishMotionState() {
    const queued = this.moveQueue.length;
    this.host.dataset.rendererMotion = this.activeTurn || queued ? "busy" : "idle";
    this.host.dataset.rendererQueuedTurns = String(queued);
  }

  applyMove(token) {
    this.moveQueue.push(this.parseMove(token));
    this.publishMotionState();
    return true;
  }

  reset() {
    this.moveQueue = [];
    this.activeTurn = null;
    this.pointerTurn = null;
    this.dragState = null;
    this.createSolvedState();
    this.publishMotionState();
  }

  startNextTurn() {
    if (this.activeTurn || !this.moveQueue.length) return;
    const spec = this.moveQueue.shift();
    this.activeTurn = {
      spec,
      affected: this.layersForMove(spec),
      axisVector: axisVector(spec.axis),
      angle: 0,
      startedAt: performance.now(),
      duration: 170,
    };
  }

  finishActiveTurn() {
    if (!this.activeTurn) return;
    this.applyImmediate(this.activeTurn.spec);
    this.activeTurn = null;
    this.updateInstances();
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
    if (this.activeTurn || this.moveQueue.length) {
      this.host.dataset.mousePickResolution = "busy";
      return null;
    }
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
    const hits = this.raycaster.intersectObjects([...this.stickerMeshes.values()], false);
    this.host.dataset.mouseRaycastHits = String(hits.length);
    for (const hit of hits) {
      const faceKey = this.stickerFaceByMesh.get(hit.object);
      const owner = this.stickerPickInfo.get(faceKey)?.[hit.instanceId];
      if (owner) {
        this.host.dataset.mousePickResolution = "picked";
        // Sticker normals and turn axes are stored in puzzle-root coordinates.
        // Convert the hit point into that same frame (important for tilted
        // Axis / Windmill / Fisher geometry).
        const point = this.root.worldToLocal(hit.point.clone());
        return {
          cubieIndex: owner.cubieIndex,
          normal: owner.normal.clone(),
          point,
          faceKey,
        };
      }
    }
    this.host.dataset.mousePickResolution = hits.length ? "unmapped-hit" : "no-hit";
    return null;
  }

  dragProjection(pick, deltaX, deltaY) {
    if (!pick || Math.hypot(deltaX, deltaY) < 6) return null;
    const axis = [0, 1, 2]
      .map((index) => ({ index, score: Math.abs(pick.normal.getComponent(index)) }))
      .sort((a, b) => b.score - a.score)[0];
    if (!axis || axis.score < 0.7) return null;
    const cubie = this.cubies[pick.cubieIndex];
    if (!cubie) return null;
    const dimension = this.dimensions[axis.index];
    const coordinate = cubie.grid[axis.index];
    const side = pick.normal.getComponent(axis.index) >= 0 ? 1 : -1;
    const depth = side > 0 ? dimension - coordinate : coordinate + 1;
    if (this.isCuboid && depth !== 1) return null;
    const face = side > 0 ? ["R", "U", "F"][axis.index] : ["L", "D", "B"][axis.index];

    this.camera.updateMatrixWorld(true);
    this.root.updateMatrixWorld(true);
    const rightWorld = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const upWorld = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    const dragWorld = rightWorld.multiplyScalar(deltaX).addScaledVector(upWorld, -deltaY);

    // Project the screen-space drag into the puzzle's local layer plane.
    // Use two points so translated/rotated roots are handled correctly.
    const localOrigin = this.root.worldToLocal(new THREE.Vector3(0, 0, 0));
    const localEnd = this.root.worldToLocal(dragWorld.clone());
    const dragLocal = localEnd.sub(localOrigin);
    const turnAxis = axisVector(axis.index);
    dragLocal.addScaledVector(turnAxis, -dragLocal.dot(turnAxis));

    const radial = pick.point.clone().addScaledVector(turnAxis, -pick.point.dot(turnAxis));
    let tangent = turnAxis.clone().cross(radial);
    // A user can start a drag on the centre sticker, where the radial vector is
    // parallel to the face axis. Fall back to the screen basis projected onto
    // the face; never silently reject a valid central-sticker drag.
    if (tangent.lengthSq() < 1e-6) {
      const localRight = this.root.worldToLocal(rightWorld.clone())
        .sub(localOrigin).projectOnPlane(turnAxis);
      const localUp = this.root.worldToLocal(upWorld.clone())
        .sub(localOrigin).projectOnPlane(turnAxis);
      tangent = Math.abs(dragLocal.dot(localRight)) >= Math.abs(dragLocal.dot(localUp))
        ? localRight : localUp;
    }
    tangent.normalize();
    if (dragLocal.lengthSq() < 1e-8 || tangent.lengthSq() < 1e-8) return null;
    const dragDot = dragLocal.dot(tangent);
    if (Math.abs(dragDot) < 6) return null;
    return {
      axis: axis.index,
      coordinate,
      side,
      depth,
      face,
      dragDot,
      cubieIndex: pick.cubieIndex,
    };
  }

  moveTokenFromDrag(pick, deltaX, deltaY) {
    const projection = this.dragProjection(pick, deltaX, deltaY);
    if (!projection) return null;
    const positiveRotation = projection.dragDot > 0;
    const prime = positiveRotation === (projection.side > 0);
    const token = (projection.depth > 1 ? String(projection.depth) : "") +
      projection.face + (prime ? "'" : "");
    this.host.dataset.mouseLastSelectedAxis = ["x", "y", "z"][projection.axis];
    this.host.dataset.mouseLastSelectedLayer = String(projection.coordinate);
    this.host.dataset.mouseLastDragDot = projection.dragDot.toFixed(4);
    return token;
  }

  updatePointerTurnPreview(drag, clientX, clientY) {
    if (!drag?.pick) return null;
    const deltaX = clientX - drag.startX;
    const deltaY = clientY - drag.startY;
    const projection = this.dragProjection(drag.pick, deltaX, deltaY);
    if (!projection) {
      if (this.pointerTurn) {
        this.pointerTurn = null;
        this.updateInstances();
      }
      this.host.dataset.mousePreviewAngle = "0";
      return null;
    }
    const prime = (projection.dragDot > 0) === (projection.side > 0);
    const token = (projection.depth > 1 ? String(projection.depth) : "") +
      projection.face + (prime ? "'" : "");
    const spec = this.parseMove(token);
    const quarterAngle = Math.PI / 2;
    const quarterTurnPixels = getDragPixelsPerQuarterTurn(
      this.renderer.domElement.clientHeight, this.initialDistance, this.distance,
    );
    const fraction = dragTurnProgress(projection.dragDot, quarterTurnPixels);
    const angle = Math.sign(spec.quarterTurns) * quarterAngle * fraction;
    this.pointerTurn = {
      spec,
      affected: this.layersForMove(spec),
      axisVector: axisVector(spec.axis),
      angle,
    };
    this.updateInstances(this.pointerTurn);
    this.host.dataset.mousePreviewAngle = angle.toFixed(4);
    this.host.dataset.mouseLastPreviewMove = token;
    this.host.dataset.mouseLastDragDot = projection.dragDot.toFixed(4);
    this.host.dataset.mouseLastSelectedAxis = ["x", "y", "z"][projection.axis];
    this.host.dataset.mouseLastSelectedLayer = String(projection.coordinate);
    return { token, spec, angle, fraction, projection };
  }

  bindControls() {
    const canvas = this.renderer.domElement;
    this.handlePointerDown = (event) => {
      if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
      this.orbitInertia?.stop();
      const orbit = event.button !== 0 || event.shiftKey ||
        this.host.dataset.interactionMode === "orbit";
      const pick = orbit ? null : this.pickSticker(event.clientX, event.clientY);
      this.host.dataset.mouseLastPointerPick = pick ? "picked" : "empty";
      if (pick) {
        const pickedCubie = this.cubies[pick.cubieIndex];
        this.host.dataset.mouseLastPickedGrid = pickedCubie?.grid.join(",") || "";
        this.host.dataset.mouseLastPickedNormal = [pick.normal.x, pick.normal.y, pick.normal.z]
          .map((value) => value.toFixed(3)).join(",");
        this.host.dataset.mouseLastPickedFace = pick.faceKey || "";
      } else {
        delete this.host.dataset.mouseLastPickedGrid;
        delete this.host.dataset.mouseLastPickedNormal;
        delete this.host.dataset.mouseLastPickedFace;
      }
      this.pointerTurn = null;
      this.dragState = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        lastAt: performance.now(),
        startX: event.clientX,
        startY: event.clientY,
        pick,
        mode: orbit || !pick ? "orbit" : "pending-turn",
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
      const totalX = event.clientX - this.dragState.startX;
      const totalY = event.clientY - this.dragState.startY;
      if (this.dragState.mode === "pending-turn" && Math.hypot(totalX, totalY) >= 6) {
        this.dragState.mode = "turn";
      }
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
        const token = preview && preview.fraction >= 0.16 ? preview.token : null;
        this.host.dataset.mouseLastGeneratedMove = token || "none";
        this.pointerTurn = null;
        if (token) {
          const spec = this.parseMove(token);
          const finalAngle = spec.quarterTurns * Math.PI / 2;
          this.activeTurn = {
            spec,
            affected: this.layersForMove(spec),
            axisVector: axisVector(spec.axis),
            angle: preview.angle,
            fromAngle: preview.angle,
            targetAngle: finalAngle,
            startedAt: performance.now(),
            duration: 125,
          };
          this.onMove(token, { rendererHandled: true });
        } else {
          this.updateInstances();
        }
      } else {
        this.pointerTurn = null;
        this.updateInstances();
      }
      if (drag.mode === "orbit") this.orbitInertia?.release();
      canvas.releasePointerCapture?.(event.pointerId);
    };
    this.handlePointerCancel = (event) => {
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      this.orbitInertia?.stop();
      this.dragState = null;
      this.pointerTurn = null;
      this.updateInstances();
      releasePointerCaptureSafely(canvas, event.pointerId);
    };
    this.handleWheel = (event) => {
      event.preventDefault();
      this.distance = Math.max(
        this.maxDimension * 1.35,
        Math.min(this.maxDimension * 6, this.distance * Math.exp(event.deltaY * 0.001)),
      );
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
      getDistanceLimits: () => ({
        min: this.maxDimension * 1.35,
        max: this.maxDimension * 6,
      }),
      getSensitivity: () => this.host.dataset.cameraSensitivity,
      inertia: this.orbitInertia,
      cancelActiveGesture: () => {
        const drag = this.dragState;
        this.dragState = null;
        this.pointerTurn = null;
        if (drag) this.updateInstances();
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
    this.theta = this.variant === "fisher" ? Math.PI / 4 + 0.25 : Math.PI / 4;
    this.phi = this.variant === "axis" ? 0.82 : 1.04;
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
      this.updateInstances(this.activeTurn);
      if (progress >= 1) this.finishActiveTurn();
    }
    this.publishMotionState();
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
    delete this.host.dataset.rendererMotion;
    delete this.host.dataset.rendererQueuedTurns;
    const canvas = this.renderer.domElement;
    canvas.removeEventListener("pointerdown", this.handlePointerDown);
    canvas.removeEventListener("pointermove", this.handlePointerMove);
    canvas.removeEventListener("pointerup", this.handlePointerUp);
    canvas.removeEventListener("pointercancel", this.handlePointerCancel);
    canvas.removeEventListener("lostpointercapture", this.handlePointerCancel);
    canvas.removeEventListener("wheel", this.handleWheel);
    canvas.removeEventListener("contextmenu", this.handleContextMenu);
    this.renderer.dispose();
    this.cubieGeometry.dispose();
    this.cubieMaterial.dispose();
    this.stickerGeometry.dispose();
    this.stickerMaterial.dispose();
    this.host.replaceChildren();
    delete this.host.dataset.rendererReady;
    delete this.host.dataset.cubeSize;
    delete this.host.dataset.cubeDimensions;
    delete this.host.dataset.cubieCount;
    delete this.host.dataset.stickerCount;
    delete this.host.dataset.engineVariant;
    delete this.host.dataset.mirrorLayerWidths;
    delete this.host.dataset.mirrorLayerCentres;
    delete this.host.dataset.mirrorStickerInset;
    delete this.host.dataset.mouseLastPointerPick;
    delete this.host.dataset.mouseLastPickedFace;
    delete this.host.dataset.mousePreviewAngle;
    delete this.host.dataset.mouseLastPreviewMove;
    delete this.host.dataset.mouseLastPickedGrid;
    delete this.host.dataset.mouseLastPickedNormal;
    delete this.host.dataset.mouseLastSelectedAxis;
    delete this.host.dataset.mouseLastSelectedLayer;
    delete this.host.dataset.mouseLastDragDot;
    delete this.host.dataset.mouseLastGeneratedMove;
    delete this.host.dataset.mouseTurnMode;
    this.moveQueue = [];
    this.activeTurn = null;
    this.pointerTurn = null;
    this.dragState = null;
  }
}

export class CuboidRenderer extends CubeRenderer {
  constructor(host, dimensions, options = {}) {
    if (!Array.isArray(dimensions) || dimensions.length !== 3) {
      throw new TypeError("Cuboid dimensions must be [x, y, z].");
    }
    super(host, Math.max(...dimensions), { ...options, dimensions, variant: "cuboid" });
  }
}
