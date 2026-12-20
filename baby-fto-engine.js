import {
  generateBabyFTOPreliminaryScramble,
  getBabyFTOMoveFaces,
  invertBabyFTOAlgorithm,
  parseBabyFTOAlgorithm,
  tokenizeBabyFTOAlgorithm,
} from "./baby-fto-state.js";

/**
 * Baby FTO is the two-layer Face-Turning Octahedron / Skewb Diamond.
 *
 * The official cubing.js Baby FTO puzzle definition supplies the exact
 * octahedral geometry, 6 corner + 8 face-centre piece orbits, and the legal
 * four-axis move transformations. This adapter gives that dedicated model
 * Cubeverse's common move-history, scramble, inverse and reset interface.
 */
export class BabyFTORenderer {
  constructor(host, { TwistyPlayer, onStateChange = null } = {}) {
    if (!(host instanceof HTMLElement)) throw new TypeError("A viewer host element is required.");
    if (typeof TwistyPlayer !== "function") {
      throw new TypeError("The cubing.js TwistyPlayer constructor is required.");
    }

    this.host = host;
    this.onStateChange = typeof onStateChange === "function" ? onStateChange : () => {};
    this.tokens = [];
    this.disposed = false;
    this.player = new TwistyPlayer({
      puzzle: "baby_fto",
      alg: "",
      visualization: "3D",
      hintFacelets: "none",
      backView: "top-right",
      background: "none",
      controlPanel: "bottom-row",
      viewerLink: "none",
    });
    // Keep the dedicated Baby FTO state adapter synchronized with moves that
    // cubing.js adds through its native 3D press/raycast input.
    this.player.experimentalModel?.alg?.addFreshListener?.((algorithm) => {
      if (this.disposed) return;
      const nextTokens = tokenizeBabyFTOAlgorithm(algorithm?.toString?.() || "");
      if (nextTokens.join(" ") !== this.tokens.join(" ")) {
        this.tokens = nextTokens;
        this.publishState();
      }
    });

    this.player.style.width = "100%";
    this.player.style.height = "100%";
    this.player.style.minHeight = "100%";
    this.player.style.display = "block";
    this.player.style.flex = "1 1 auto";
    if (this.player.contentWrapper?.style) {
      this.player.contentWrapper.style.width = "100%";
      this.player.contentWrapper.style.height = "100%";
      this.player.contentWrapper.style.minWidth = "0";
      this.player.contentWrapper.style.minHeight = "0";
    }
    host.replaceChildren(this.player);

    host.dataset.renderer = "cubing.js-baby-fto";
    host.dataset.viewerControlPanel = "none";
    host.dataset.mouseTurnMode = "cubing.js-drag";
    host.dataset.engineVariant = "baby-fto";
    host.dataset.puzzleId = "baby_fto";
    host.dataset.babyFtoPieceCount = "14";
    host.dataset.babyFtoCornerCount = "6";
    host.dataset.babyFtoFaceCentreCount = "8";
    host.dataset.babyFtoMoveCount = "0";
    host.dataset.babyFtoAlgorithm = "";
    host.dataset.babyFtoSolved = "true";
    this.publishState();
  }

  parseAlgorithm(algorithm) {
    return parseBabyFTOAlgorithm(algorithm);
  }

  updateAlgorithm() {
    if (this.disposed) return;
    const algorithm = this.tokens.join(" ");
    this.player.alg = algorithm;
    this.host.dataset.babyFtoMoveCount = String(this.tokens.length);
    this.host.dataset.babyFtoAlgorithm = algorithm;
    this.publishState();
  }

  applyMove(token) {
    const move = tokenizeBabyFTOAlgorithm([token])[0];
    this.tokens.push(move);
    this.updateAlgorithm();
    return true;
  }

  applyAlgorithm(algorithm) {
    const tokens = this.parseAlgorithm(algorithm);
    this.tokens.push(...tokens);
    this.updateAlgorithm();
    return tokens;
  }

  setAlgorithm(algorithm) {
    this.tokens = tokenizeBabyFTOAlgorithm(algorithm);
    this.updateAlgorithm();
  }

  invertAlgorithm(algorithm) {
    return invertBabyFTOAlgorithm(algorithm);
  }

  generateScramble(length = 24, random = Math.random) {
    return generateBabyFTOPreliminaryScramble(random, length);
  }

  getAvailableMoves() {
    return getBabyFTOMoveFaces().flatMap((face) => [face, face + "'"]);
  }

  getStatus() {
    return {
      puzzle: "Baby FTO",
      pieceCount: 14,
      cornerCount: 6,
      faceCentreCount: 8,
      moveCount: this.tokens.length,
      algorithm: [...this.tokens],
    };
  }

  publishState() {
    this.onStateChange(this.getStatus());
  }

  reset() {
    this.tokens = [];
    this.updateAlgorithm();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.player.remove();
    this.host.replaceChildren();
    for (const key of [
      "renderer", "engineVariant", "puzzleId", "rendererReady",
      "babyFtoPieceCount", "babyFtoCornerCount", "babyFtoFaceCentreCount",
      "babyFtoMoveCount", "babyFtoAlgorithm", "viewerControlPanel", "mouseTurnMode",
    ]) delete this.host.dataset[key];
    this.tokens = [];
  }
}
