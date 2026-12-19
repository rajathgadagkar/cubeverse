import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js";
import { parseCubeMove, parseCubeAlgorithm } from "./cube-notation.js";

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
function makeStickerList(x, y, z, size) {
  const stickers = [];
  if (x === size - 1) stickers.push({ normal: new THREE.Vector3(1, 0, 0), color: FACELET_COLORS.get("px") });
  if (x === 0) stickers.push({ normal: new THREE.Vector3(-1, 0, 0), color: FACELET_COLORS.get("nx") });
  if (y === size - 1) stickers.push({ normal: new THREE.Vector3(0, 1, 0), color: FACELET_COLORS.get("py") });
  if (y === 0) stickers.push({ normal: new THREE.Vector3(0, -1, 0), color: FACELET_COLORS.get("ny") });
  if (z === size - 1) stickers.push({ normal: new THREE.Vector3(0, 0, 1), color: FACELET_COLORS.get("pz") });
  if (z === 0) stickers.push({ normal: new THREE.Vector3(0, 0, -1), color: FACELET_COLORS.get("nz") });
  return stickers;
}

export class CubeRenderer {
  constructor(host, size) {
    if (!(host instanceof HTMLElement)) throw new TypeError("A viewer host element is required.");
    if (!Number.isInteger(size) || size < 2 || size > 20) throw new RangeError("Cube size must be between 2 and 20.");
    this.host = host;
    this.size = size;
    this.center = (size - 1) / 2;
    this.cubies = [];
    this.stickerMeshes = new Map();
    this.moveQueue = [];
    this.activeTurn = null;
    this.animationFrame = null;
    this.resizeObserver = null;
    this.disposed = false;
    this.dragState = null;
    this.theta = Math.PI / 4;
    this.phi = 1.04;
    this.initialDistance = size * 2.45;
    this.distance = this.initialDistance;

    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, size * 15);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.75));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.3);
    keyLight.position.set(size * 1.5, size * 2, size * 2.5);
    this.scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x8fc9ff, 0.65);
    fillLight.position.set(-size, size * 0.5, -size);
    this.scene.add(fillLight);

    this.renderer = new THREE.WebGLRenderer({
      alpha: true, antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);

    const canvas = this.renderer.domElement;
    canvas.dataset.engine = "three.js";
    canvas.dataset.puzzle = size + "x" + size + "x" + size;
    canvas.setAttribute("aria-label", size + " by " + size + " by " + size + " interactive cube");
    canvas.style.cssText = "width:100%;height:100%;display:block;touch-action:none";
    host.replaceChildren(canvas);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.createGeometry();
    this.createSolvedState();
    this.bindControls();
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.renderFrame = this.renderFrame.bind(this);
    this.animationFrame = requestAnimationFrame(this.renderFrame);
    host.dataset.rendererReady = "true";
    host.dataset.cubeSize = String(size);
    host.dataset.cubieCount = String(size ** 3);
    host.dataset.stickerCount = String(6 * size ** 2);
  }

  createGeometry() {
    this.cubieMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.94, 0.94, 0.94),
      new THREE.MeshStandardMaterial({ color: 0x101820, roughness: 0.68, metalness: 0.04 }),
      this.size ** 3,
    );
    this.cubieMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.root.add(this.cubieMesh);
    this.stickerMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false });
    this.stickerGeometry = new THREE.PlaneGeometry(0.78, 0.78);
    for (const face of FACE_DEFINITIONS) {
      const mesh = new THREE.InstancedMesh(this.stickerGeometry, this.stickerMaterial, this.size ** 2);
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.root.add(mesh);
      this.stickerMeshes.set(face.key, mesh);
    }
  }

  createSolvedState() {
    this.cubies = [];
    for (let x = 0; x < this.size; x += 1) {
      for (let y = 0; y < this.size; y += 1) {
        for (let z = 0; z < this.size; z += 1) {
          this.cubies.push({
            position: new THREE.Vector3(x - this.center, y - this.center, z - this.center),
            quaternion: new THREE.Quaternion(),
            stickers: makeStickerList(x, y, z, this.size),
          });
        }
      }
    }
    this.updateInstances();
  }

  updateInstances(active = null) {
    const scale = new THREE.Vector3(1, 1, 1);
    const matrix = new THREE.Matrix4();
    const activeQuaternion = active
      ? new THREE.Quaternion().setFromAxisAngle(active.axisVector, active.angle)
      : null;
    const counts = new Map(FACE_DEFINITIONS.map((face) => [face.key, 0]));

    for (let index = 0; index < this.cubies.length; index += 1) {
      const cubie = this.cubies[index];
      let position = cubie.position;
      let quaternion = cubie.quaternion;
      if (active && active.affected.has(index)) {
        position = cubie.position.clone().applyQuaternion(activeQuaternion);
        quaternion = activeQuaternion.clone().multiply(cubie.quaternion);
      }
      matrix.compose(position, quaternion, scale);
      this.cubieMesh.setMatrixAt(index, matrix);

      for (const sticker of cubie.stickers) {
        const worldNormal = roundedNormal(sticker.normal.clone().applyQuaternion(quaternion));
        const faceKey = faceKeyFromNormal(worldNormal);
        const mesh = this.stickerMeshes.get(faceKey);
        if (!mesh) continue;
        const worldPosition = position.clone().addScaledVector(worldNormal, 0.478);
        const stickerRotation = quaternion.clone().multiply(faceQuaternion(sticker.normal));
        matrix.compose(worldPosition, stickerRotation, scale);
        const stickerIndex = counts.get(faceKey);
        mesh.setMatrixAt(stickerIndex, matrix);
        mesh.setColorAt(stickerIndex, new THREE.Color(sticker.color));
        counts.set(faceKey, stickerIndex + 1);
      }
    }

    this.cubieMesh.instanceMatrix.needsUpdate = true;
    for (const face of FACE_DEFINITIONS) {
      const mesh = this.stickerMeshes.get(face.key);
      mesh.count = counts.get(face.key);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  layersForMove(spec) {
    const selected = new Set(spec.layers);
    const affected = new Set();
    for (let index = 0; index < this.cubies.length; index += 1) {
      const position = this.cubies[index].position;
      const coordinate = Math.round((spec.axis === 0 ? position.x : spec.axis === 1 ? position.y : position.z) + this.center);
      if (selected.has(coordinate)) affected.add(index);
    }
    return affected;
  }

  applyImmediate(spec) {
    const axisVector = new THREE.Vector3(spec.axis === 0 ? 1 : 0, spec.axis === 1 ? 1 : 0, spec.axis === 2 ? 1 : 0);
    const rotation = new THREE.Quaternion().setFromAxisAngle(axisVector, spec.quarterTurns * Math.PI / 2);
    for (const index of this.layersForMove(spec)) {
      const cubie = this.cubies[index];
      cubie.position.applyQuaternion(rotation);
      cubie.position.set(Math.round(cubie.position.x), Math.round(cubie.position.y), Math.round(cubie.position.z));
      cubie.quaternion.premultiply(rotation).normalize();
      cubie.quaternion.set(
        Math.round(cubie.quaternion.x * 1e8) / 1e8,
        Math.round(cubie.quaternion.y * 1e8) / 1e8,
        Math.round(cubie.quaternion.z * 1e8) / 1e8,
        Math.round(cubie.quaternion.w * 1e8) / 1e8,
      ).normalize();
    }
  }

  setAlgorithm(algorithm, { animate = false } = {}) {
    const tokens = parseCubeAlgorithm(algorithm, this.size);
    this.moveQueue = [];
    this.activeTurn = null;
    this.createSolvedState();
    if (animate) {
      this.moveQueue.push(...tokens.map((token) => parseCubeMove(token, this.size)));
    } else {
      for (const token of tokens) this.applyImmediate(parseCubeMove(token, this.size));
      this.updateInstances();
    }
  }

  applyMove(token) {
    this.moveQueue.push(parseCubeMove(token, this.size));
    return true;
  }

  reset() {
    this.moveQueue = [];
    this.activeTurn = null;
    this.createSolvedState();
  }

  startNextTurn() {
    if (this.activeTurn || !this.moveQueue.length) return;
    const spec = this.moveQueue.shift();
    const axisVector = new THREE.Vector3(spec.axis === 0 ? 1 : 0, spec.axis === 1 ? 1 : 0, spec.axis === 2 ? 1 : 0);
    this.activeTurn = {
      spec, affected: this.layersForMove(spec), axisVector,
      angle: 0, startedAt: performance.now(), duration: 170,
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

  bindControls() {
    const canvas = this.renderer.domElement;
    this.handlePointerDown = (event) => {
      if (event.button !== 0) return;
      this.dragState = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture?.(event.pointerId);
    };
    this.handlePointerMove = (event) => {
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      const dx = event.clientX - this.dragState.x;
      const dy = event.clientY - this.dragState.y;
      this.dragState.x = event.clientX;
      this.dragState.y = event.clientY;
      this.theta -= dx * 0.008;
      this.phi = Math.max(0.16, Math.min(Math.PI - 0.16, this.phi + dy * 0.008));
      this.updateCamera();
    };
    this.handlePointerUp = (event) => {
      if (!this.dragState || this.dragState.pointerId !== event.pointerId) return;
      this.dragState = null;
      canvas.releasePointerCapture?.(event.pointerId);
    };
    this.handleWheel = (event) => {
      event.preventDefault();
      this.distance = Math.max(this.size * 1.35, Math.min(this.size * 6, this.distance * Math.exp(event.deltaY * 0.001)));
      this.updateCamera();
    };
    canvas.addEventListener("pointerdown", this.handlePointerDown);
    canvas.addEventListener("pointermove", this.handlePointerMove);
    canvas.addEventListener("pointerup", this.handlePointerUp);
    canvas.addEventListener("pointercancel", this.handlePointerUp);
    canvas.addEventListener("wheel", this.handleWheel, { passive: false });
  }

  resetView() {
    this.theta = Math.PI / 4;
    this.phi = 1.04;
    this.distance = this.initialDistance;
    this.updateCamera();
  }

  renderFrame(now) {
    if (this.disposed) return;
    this.startNextTurn();
    if (this.activeTurn) {
      const progress = Math.min(1, (now - this.activeTurn.startedAt) / this.activeTurn.duration);
      const eased = progress * progress * (3 - 2 * progress);
      this.activeTurn.angle = this.activeTurn.spec.quarterTurns * Math.PI / 2 * eased;
      this.updateInstances(this.activeTurn);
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
    canvas.removeEventListener("pointercancel", this.handlePointerUp);
    canvas.removeEventListener("wheel", this.handleWheel);
    this.renderer.dispose();
    this.cubieMesh.geometry.dispose();
    this.cubieMesh.material.dispose();
    this.stickerGeometry.dispose();
    this.stickerMaterial.dispose();
    this.host.replaceChildren();
    delete this.host.dataset.rendererReady;
    delete this.host.dataset.cubeSize;
    delete this.host.dataset.cubieCount;
    delete this.host.dataset.stickerCount;
    this.moveQueue = [];
    this.activeTurn = null;
  }
}
