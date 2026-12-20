import {
  formatTime,
  formatSolveResult,
  inspectionPenalty,
  trimmedAverage,
} from "./session.js";
import {
  parseCubeAlgorithm,
  invertCubeAlgorithm,
  generateRandomMoveScramble,
  generateRandomCuboidScramble,
} from "./cube-notation.js";

const CUBING_CDN = "https://cdn.cubing.net/v0/js/cubing/";
const puzzles = [
  ...Array.from({ length: 19 }, (_, i) => {
    const n = i + 2;
    return {
      id: n + "x",
      name: n + "×" + n + "×" + n + " Cube",
      subtitle: n === 3 ? "The classic. The place to begin." : "A " + n + "-layer NxN cube.",
      family: "cube",
      category: "cube",
      glyph: "▦",
      viewer: n + "x" + n + "x" + n,
      event: n <= 7 ? String(n).repeat(3) : null,
      status: "ready",
    };
  }),
  { id: "pyraminx", name: "Pyraminx", subtitle: "A tetrahedral twisty puzzle.", family: "Polyhedral", category: "poly", glyph: "△", viewer: "pyraminx", event: "pyram", status: "ready" },
  { id: "megaminx", name: "Megaminx", subtitle: "A dodecahedral challenge with twelve faces.", family: "Polyhedral", category: "poly", glyph: "⬟", viewer: "megaminx", event: "minx", status: "ready" },
  { id: "skewb", name: "Skewb", subtitle: "Corner-turning mechanics.", family: "Polyhedral", category: "poly", glyph: "◇", viewer: "skewb", event: "skewb", status: "ready" },
  { id: "square1", name: "Square-1", subtitle: "A shape-shifting 12-sector puzzle with piece-aware layer turns and a legal 180° slash operation.", family: "Shape-shifting", category: "shape", glyph: "◩", engine: "square1", event: "sq1", status: "ready" },
  { id: "clock", name: "Clock", subtitle: "A two-sided 18-dial puzzle with four linked pins, corner wheels and WCA notation.", family: "Other", category: "other", glyph: "◷", engine: "clock", event: "clock", status: "ready" },
  { id: "fto", name: "Face-Turning Octahedron", subtitle: "A face-turning octahedral puzzle.", family: "Polyhedral", category: "poly", glyph: "⬡", viewer: "fto", event: "fto", status: "ready" },
  { id: "babyfto", name: "Baby FTO", subtitle: "The two-layer Face-Turning Octahedron (Skewb Diamond): six corner pieces, eight triangular face centres and four 120° turn axes.", family: "Polyhedral", category: "poly", glyph: "⬡", engine: "baby-fto", event: "baby_fto", status: "ready" },
  { id: "kilominx", name: "Kilominx", subtitle: "A compact dodecahedral twisty puzzle.", family: "Polyhedral", category: "poly", glyph: "⬟", viewer: "kilominx", status: "ready" },
  { id: "gigaminx", name: "Gigaminx", subtitle: "A larger dodecahedral twisty puzzle.", family: "Polyhedral", category: "poly", glyph: "⬟", viewer: "gigaminx", status: "ready" },
  { id: "mastertetraminx", name: "Master Tetraminx", subtitle: "A higher-order tetrahedral puzzle; reliable rendering is in development.", family: "Polyhedral", category: "poly", glyph: "△", viewer: "master_tetraminx", status: "planned" },
  { id: "redicube", name: "Redi Cube", subtitle: "An eight-corner, twelve-edge corner-turning puzzle with animated 120° vertex turns.", family: "Corner-turning", category: "other", glyph: "◇", engine: "redi", status: "ready" },
  { id: "loopover", name: "Loopover", subtitle: "A cyclic sliding-tile puzzle; a dedicated viewer is in development.", family: "Other", category: "other", glyph: "▦", viewer: "loopover", status: "planned" },
  { id: "tri_quad", name: "Tri-Quad", subtitle: "A multi-orbit twisty puzzle; a reliable 3D viewer is in development.", family: "Other", category: "other", glyph: "✣", viewer: "tri_quad", status: "planned" },
  { id: "melindas", name: "Melinda's 2×2×2×2", subtitle: "A four-dimensional twisty puzzle projection; a dedicated renderer is in development.", family: "Other", category: "other", glyph: "✧", viewer: "melindas2x2x2x2", status: "planned" },
  { id: "mirror", name: "Mirror Cube", subtitle: "A metallic shape-mod cube with variable piece dimensions.", family: "Shape mod", category: "shape", glyph: "▧", engine: "mirror", event: "333", status: "ready" },
  { id: "axis", name: "Axis Cube", subtitle: "A shape-shifting 3×3 with a body-diagonal turning frame and convex-cut pieces.", family: "Shape mod", category: "shape", glyph: "✣", engine: "shape-mod", event: "333", status: "ready" },
  { id: "windmill", name: "Windmill Cube", subtitle: "A 3×3 with a 26.565° tilted internal grid and shape-shifting side turns.", family: "Shape mod", category: "shape", glyph: "✥", engine: "shape-mod", event: "333", status: "ready" },
  { id: "fisher", name: "Fisher Cube", subtitle: "A 3×3 shape mod with a 45° rotated internal cut grid.", family: "Shape mod", category: "shape", glyph: "✣", engine: "shape-mod", event: "333", status: "ready" },
  { id: "ghost", name: "Ghost Cube", subtitle: "Experimental offset-layer 3×3 model with angle-specific layer turns and alignment-gated side turns.", family: "Shape mod", category: "shape", glyph: "✧", engine: "ghost", status: "ready" },
  { id: "cuboid223", name: "2×2×3 Cuboid", subtitle: "A rectangular puzzle with axis-dependent legal turns.", family: "Cuboid", category: "other", glyph: "▰", engine: "cuboid", dimensions: [2, 2, 3], status: "ready" },
  { id: "cuboid323", name: "3×2×3 Cuboid", subtitle: "A rectangular puzzle with axis-dependent legal turns.", family: "Cuboid", category: "other", glyph: "▰", engine: "cuboid", dimensions: [3, 2, 3], status: "ready" },
  { id: "cuboid334", name: "3×3×4 Cuboid", subtitle: "A rectangular puzzle with axis-dependent legal turns.", family: "Cuboid", category: "other", glyph: "▰", engine: "cuboid", dimensions: [3, 3, 4], status: "ready" },
  { id: "gear", name: "Gear Cube", subtitle: "Interlocking gear-driven turns.", family: "Mechanical", category: "other", glyph: "⚙", status: "planned" },
  { id: "helicopter", name: "Helicopter Cube", subtitle: "Edge-turning mechanics.", family: "Mechanical", category: "other", glyph: "✥", status: "planned" },
  { id: "ivy", name: "Ivy Cube", subtitle: "A compact corner-turning puzzle.", family: "Other", category: "other", glyph: "❖", status: "planned" },
  { id: "rex", name: "Rex Cube", subtitle: "A corner-turning dodecahedral puzzle.", family: "Other", category: "other", glyph: "⬟", status: "planned" },
  { id: "mastermorphix", name: "Mastermorphix", subtitle: "A tetrahedral 3×3 shape mod.", family: "Shape mod", category: "shape", glyph: "△", status: "planned" },
];

const lessons = [
  { name: "White cross", time: "Beginner · 5 min", alg: "F R U R' U' F'", desc: "Find the four white edge pieces. Match each edge's other colour with its centre, then insert it so the white stickers form a cross on the bottom. Keep the side colours aligned with their centres." },
  { name: "First-layer corners", time: "Beginner · 8 min", alg: "R U R' U'", desc: "Place each white corner above its destination. Repeat the right-hand insertion until the corner is correctly oriented and seated. Rotate the cube to bring the next corner to the working position." },
  { name: "Second-layer edges", time: "Beginner · 8 min", alg: "U R U' R' U' F' U F", desc: "Keep the solved first layer on the bottom. Match a top-layer edge with its centre, then use the right or left insertion to move it into the middle layer without disturbing the first layer." },
  { name: "Yellow cross", time: "Beginner · 6 min", alg: "F R U R' U' F'", desc: "With yellow on top, identify the dot, L-shape, line or cross. Apply the algorithm with the correct orientation to form the yellow cross. The side stickers do not need to match yet." },
  { name: "Orient the last layer", time: "Intermediate · 8 min", alg: "R U R' U R U2 R'", desc: "Orient the remaining yellow corners. Learn the top-layer patterns and keep the cube's front face fixed while applying the algorithm. Check that all yellow stickers point upward." },
  { name: "Position last-layer corners", time: "Intermediate · 8 min", alg: "U R U' L' U R' U' L", desc: "Move the last-layer corners into their correct locations. A corner is positioned correctly when its three colours belong between the same three centres, even if it is twisted." },
  { name: "Position last-layer edges", time: "Intermediate · 10 min", alg: "R U' R U R U R U' R' U' R2", desc: "Finish by cycling the last-layer edges. Identify a solved face or edge pattern, hold it in the prescribed orientation and apply the corresponding permutation algorithm." },
];

const state = {
  selected: "3x",
  category: "all",
  history: [],
  player: null,
  cubeRenderer: null,
  playerRevision: 0,
  sessionMoves: 0,
  activeLesson: 0,
  timerMode: "idle",
  timerFrame: null,
  timerStart: 0,
  elapsed: 0,
  inspectionStart: 0,
  inspectionDuration: 0,
  inspectionPenaltyMs: 0,
  solutionApplied: false,
  pendingLessonAlgorithm: null,
};

let viewerModulePromise = null;
let cubeEngineModulePromise = null;
let shapeModEngineModulePromise = null;
let ghostCubeEngineModulePromise = null;
let square1EngineModulePromise = null;
let clockEngineModulePromise = null;
let rediEngineModulePromise = null;
let babyFTOEngineModulePromise = null;
let algModulePromise = null;
let scrambleModulePromise = null;
let toastTimer = null;

const $ = (id) => document.getElementById(id);
const currentPuzzle = () => puzzles.find((puzzle) => puzzle.id === state.selected) || puzzles[1];

function toast(message) {
  const node = $("toast");
  node.textContent = message;
  node.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove("show"), 2400);
}

function saved() {
  try {
    const value = JSON.parse(localStorage.getItem("cubeverse-progress") || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function saveProgress(patch) {
  const data = Object.assign(saved(), patch);
  try {
    localStorage.setItem("cubeverse-progress", JSON.stringify(data));
  } catch {
    toast("Browser storage is unavailable; this change may not persist.");
  }
  renderProgress();
}

function countMoves(algorithm) {
  if (!algorithm || !algorithm.trim()) return 0;
  const matches = algorithm.match(/(?:\d+)?(?:[URFDLBMESxyzurfdlb])w?(?:2|')?/g);
  return matches ? matches.length : 0;
}

function renderProgress() {
  const data = saved();
  const completed = Array.isArray(data.completed) ? data.completed : [];
  const solves = Array.isArray(data.solves) ? data.solves : [];
  $("lesson-progress").textContent = completed.length + " / 7";
  $("solve-count").textContent = solves.length;
  $("session-moves").textContent = state.sessionMoves;
  renderTimerStats();
}

function renderTimerStats() {
  const solves = (Array.isArray(saved().solves) ? saved().solves : [])
    .filter((solve) => solve && solve.puzzle === state.selected);
  const valid = solves
    .map((solve) => ({ solve, milliseconds: solve.dnf ? null : (Number(solve.ms) + (Number(solve.penaltyMs) || 0)) }))
    .filter((entry) => Number.isFinite(entry.milliseconds) && entry.milliseconds >= 0);
  const best = valid.length ? Math.min(...valid.map((entry) => entry.milliseconds)) : null;
  $("best-time").textContent = best === null ? "—" : formatTime(best);
  $("last-time").textContent = solves.length ? formatSolveResult(solves[solves.length - 1]) : "—";

  const ao5 = trimmedAverage(solves, 5);
  const ao12 = trimmedAverage(solves, 12);
  $("ao5-time").textContent = ao5.status === "ok" ? formatTime(ao5.milliseconds) : (ao5.status === "dnf" ? "DNF" : "—");
  $("ao12-time").textContent = ao12.status === "ok" ? formatTime(ao12.milliseconds) : (ao12.status === "dnf" ? "DNF" : "—");
  renderRecentSolves(solves);
}

function renderRecentSolves(solves) {
  const host = $("recent-solves");
  host.replaceChildren();
  const recent = solves.slice(-5).reverse();
  if (!recent.length) {
    host.textContent = "No solves recorded for this puzzle yet.";
    return;
  }
  for (const solve of recent) {
    const row = document.createElement("div");
    row.className = "recent-solve";
    const date = document.createElement("span");
    date.textContent = solve.date ? new Date(solve.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "Saved solve";
    const result = document.createElement("strong");
    result.textContent = formatSolveResult(solve);
    row.append(date, result);
    host.appendChild(row);
  }
}

function renderCatalog() {
  const term = $("puzzle-search").value.toLowerCase().trim();
  const list = puzzles.filter((puzzle) =>
    (state.category === "all" || puzzle.category === state.category) &&
    (puzzle.name.toLowerCase().includes(term) || puzzle.family.toLowerCase().includes(term))
  );
  $("catalog-count").textContent = list.length + " PUZZLES";
  $("catalog-list").innerHTML = list.map((puzzle) =>
    '<button class="puzzle-item ' + (puzzle.id === state.selected ? "active" : "") + '" data-puzzle="' + puzzle.id + '">' +
    '<span class="puzzle-glyph">' + puzzle.glyph + '</span><span><span class="puzzle-name">' + puzzle.name +
    '</span><span class="puzzle-type">' + puzzle.family + (puzzle.status === "preview" ? " · 3D preview" : "") + '</span></span><i class="status-dot ' +
    (puzzle.status === "ready" ? "" : puzzle.status === "preview" ? "preview" : "planned") + '"></i></button>'
  ).join("");
  document.querySelectorAll("[data-puzzle]").forEach((button) => {
    button.addEventListener("click", () => selectPuzzle(button.dataset.puzzle));
  });
}

function renderLibrary() {
  const items = puzzles.filter((puzzle) =>
    puzzle.category !== "cube" || ["2x", "3x", "4x", "5x"].includes(puzzle.id)
  );
  $("library-grid").innerHTML = items.map((puzzle) =>
    '<button class="library-card" data-library-puzzle="' + puzzle.id + '">' +
    '<span class="g">' + puzzle.glyph + '</span><strong>' + puzzle.name + '</strong><small>' +
    (puzzle.status === "ready" ? "Interactive 3D engine" : puzzle.status === "preview" ? "3D preview · move engine in progress" : "Coming in a future phase") + '</small></button>'
  ).join("");
  document.querySelectorAll("[data-library-puzzle]").forEach((button) => {
    button.addEventListener("click", () => {
      selectPuzzle(button.dataset.libraryPuzzle);
      window.scrollTo({ top: $("studio").offsetTop - 12, behavior: "smooth" });
    });
  });
}

function renderLessons() {
  const completed = Array.isArray(saved().completed) ? saved().completed : [];
  $("lesson-list").innerHTML = lessons.map((lesson, index) =>
    '<div class="lesson"><span class="lesson-num">' + String(index + 1).padStart(2, "0") +
    '</span><span><strong>' + lesson.name + '</strong><small>' + lesson.time +
    '</small></span><button data-lesson="' + index + '">' +
    (completed.includes(index) ? "✓ Done" : "Open") + '</button></div>'
  ).join("");
  document.querySelectorAll("[data-lesson]").forEach((button) => {
    button.addEventListener("click", () => showLesson(Number(button.dataset.lesson)));
  });
}

function showLesson(index) {
  if (!Number.isInteger(index) || index < 0 || index >= lessons.length) return;
  state.activeLesson = index;
  const lesson = lessons[index];
  $("lesson-heading").textContent = "Lesson " + (index + 1) + " of 7";
  $("lesson-name").textContent = lesson.name;
  $("lesson-description").textContent = lesson.desc;
  $("lesson-alg").textContent = lesson.alg;
  const completed = Array.isArray(saved().completed) ? saved().completed : [];
  $("lesson-complete").textContent = completed.includes(index) ? "Completed ✓" : "Mark complete ✓";
}

function loadViewerModule() {
  if (!viewerModulePromise) {
    viewerModulePromise = import(CUBING_CDN + "twisty").then((module) => {
      if (typeof module.TwistyPlayer !== "function") {
        throw new Error("The cubing.js viewer module did not expose TwistyPlayer.");
      }
      return module;
    }).catch((error) => {
      viewerModulePromise = null;
      throw error;
    });
  }
  return viewerModulePromise;
}

function loadAlgModule() {
  if (!algModulePromise) {
    algModulePromise = import(CUBING_CDN + "alg").then((module) => {
      if (typeof module.Alg !== "function") throw new Error("The algorithm module did not expose Alg.");
      return module;
    }).catch((error) => {
      algModulePromise = null;
      throw error;
    });
  }
  return algModulePromise;
}

function loadScrambleModule() {
  if (!scrambleModulePromise) {
    scrambleModulePromise = import(CUBING_CDN + "scramble").then((module) => {
      if (typeof module.randomScrambleForEvent !== "function") {
        throw new Error("The scramble module did not expose randomScrambleForEvent.");
      }
      return module;
    }).catch((error) => {
      scrambleModulePromise = null;
      throw error;
    });
  }
  return scrambleModulePromise;
}

function loadShapeModEngineModule() {
  if (!shapeModEngineModulePromise) {
    shapeModEngineModulePromise = import("./shape-mod-engine.js").then((module) => {
      if (typeof module.ShapeModRenderer !== "function") {
        throw new Error("The shape-mod renderer module did not expose ShapeModRenderer.");
      }
      return module;
    }).catch((error) => {
      shapeModEngineModulePromise = null;
      throw error;
    });
  }
  return shapeModEngineModulePromise;
}

function loadBabyFTOEngineModule() {
  if (!babyFTOEngineModulePromise) {
    babyFTOEngineModulePromise = import("./baby-fto-engine.js").then((module) => {
      if (typeof module.BabyFTORenderer !== "function") {
        throw new Error("The Baby FTO module did not expose BabyFTORenderer.");
      }
      return module;
    }).catch((error) => {
      babyFTOEngineModulePromise = null;
      throw error;
    });
  }
  return babyFTOEngineModulePromise;
}

function loadRediEngineModule() {
  if (!rediEngineModulePromise) {
    rediEngineModulePromise = import("./redi-engine.js").then((module) => {
      if (typeof module.RediCubeRenderer !== "function") {
        throw new Error("The Redi Cube module did not expose RediCubeRenderer.");
      }
      return module;
    }).catch((error) => {
      rediEngineModulePromise = null;
      throw error;
    });
  }
  return rediEngineModulePromise;
}

function loadClockEngineModule() {
  if (!clockEngineModulePromise) {
    clockEngineModulePromise = import("./clock-engine.js").then((module) => {
      if (typeof module.ClockRenderer !== "function") {
        throw new Error("The Clock engine module did not expose ClockRenderer.");
      }
      return module;
    }).catch((error) => {
      clockEngineModulePromise = null;
      throw error;
    });
  }
  return clockEngineModulePromise;
}

function loadSquare1EngineModule() {
  if (!square1EngineModulePromise) {
    square1EngineModulePromise = import("./square1-engine.js").then((module) => {
      if (typeof module.Square1Renderer !== "function") {
        throw new Error("The Square-1 engine module did not expose Square1Renderer.");
      }
      return module;
    }).catch((error) => {
      square1EngineModulePromise = null;
      throw error;
    });
  }
  return square1EngineModulePromise;
}

function loadGhostCubeEngineModule() {
  if (!ghostCubeEngineModulePromise) {
    ghostCubeEngineModulePromise = import("./ghost-cube-engine.js").then((module) => {
      if (typeof module.GhostCubeRenderer !== "function") {
        throw new Error("The Ghost Cube engine module did not expose GhostCubeRenderer.");
      }
      return module;
    }).catch((error) => {
      ghostCubeEngineModulePromise = null;
      throw error;
    });
  }
  return ghostCubeEngineModulePromise;
}

function updatePuzzleControls(ready) {
  const puzzle = currentPuzzle();
  const hasEngine = Boolean(state.player || state.cubeRenderer);
  const enabled = Boolean(ready && hasEngine && puzzle.status === "ready");
  const scrambleSupported = puzzle.category === "cube" ||
    puzzle.engine === "mirror" || puzzle.engine === "cuboid" ||
    puzzle.engine === "ghost" || puzzle.engine === "square1" ||
    puzzle.engine === "clock" || puzzle.engine === "redi" || Boolean(puzzle.event);
  $("scramble-btn").disabled = !enabled || !scrambleSupported;
  $("solve-btn").disabled = !enabled || state.history.length === 0 || state.solutionApplied;
  $("reset-btn").disabled = !enabled;
  $("apply-alg").disabled = !enabled;
  $("alg-input").disabled = !enabled;
  $("copy-scramble").disabled = !enabled || state.history.length === 0;
}

function showViewerError(puzzle, error, revision) {
  if (revision !== state.playerRevision) return;
  state.player = null;
  state.cubeRenderer = null;
  $("viewer-host").dataset.rendererReady = "false";
  $("engine-tag").textContent = "VIEWER UNAVAILABLE";
  $("engine-tag").classList.remove("live");
  const host = $("viewer-host");
  host.innerHTML = '<div class="viewer-empty"><div class="cube-icon">⚠</div><h3>3D model could not load</h3>' +
    '<p>The selected puzzle did not produce a rendered 3D view. Check the connection and retry.</p>' +
    '<button class="btn small primary" id="retry-viewer">Retry model</button></div>';
  const detail = document.createElement("div");
  detail.className = "viewer-error-detail";
  detail.textContent = error && error.message ? error.message : "Unknown renderer error";
  host.querySelector(".viewer-empty").appendChild(detail);
  $("retry-viewer").addEventListener("click", () => {
    viewerModulePromise = null;
    cubeEngineModulePromise = null;
    selectPuzzle(puzzle.id);
  });
  updatePuzzleControls(false);
}

function loadCubeEngineModule() {
  if (!cubeEngineModulePromise) {
    cubeEngineModulePromise = import("./cube-engine.js").then((module) => {
      if (typeof module.CubeRenderer !== "function" || typeof module.CuboidRenderer !== "function") {
        throw new Error("The local puzzle renderer module is missing required renderer classes.");
      }
      return module;
    }).catch((error) => {
      cubeEngineModulePromise = null;
      throw error;
    });
  }
  return cubeEngineModulePromise;
}

async function waitForTwistyCanvas(player, revision) {
  if (typeof player.experimentalCurrentCanvases !== "function") {
    throw new Error("This cubing.js build does not expose its 3D canvas readiness API.");
  }
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (revision !== state.playerRevision) return null;
    const canvases = await player.experimentalCurrentCanvases();
    const rendered = canvases.find((canvas) => canvas.width > 100 && canvas.height > 100);
    if (rendered) return rendered;
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  throw new Error("The puzzle player was created but did not produce a visible 3D canvas.");
}

async function makePlayer(puzzle, revision) {
  const host = $("viewer-host");
  host.innerHTML = '<div class="viewer-empty"><div class="cube-icon">◈</div><h3>Loading ' +
    puzzle.name + '</h3><p>Initialising the interactive 3D puzzle engine…</p></div>';
  $("engine-tag").textContent = "LOADING ENGINE";
  $("engine-tag").classList.remove("live");
  updatePuzzleControls(false);

  try {
    if (puzzle.engine === "baby-fto") {
      const [module, viewerModule] = await Promise.all([
        loadBabyFTOEngineModule(),
        loadViewerModule(),
      ]);
      if (revision !== state.playerRevision) return;
      const renderer = new module.BabyFTORenderer(host, {
        TwistyPlayer: viewerModule.TwistyPlayer,
        onStateChange: () => {
          if (revision === state.playerRevision && state.selected === puzzle.id) {
            renderMovePad(puzzle);
          }
        },
      });
      if (revision !== state.playerRevision) {
        renderer.dispose();
        return;
      }
      const canvas = await waitForTwistyCanvas(renderer.player, revision);
      if (revision !== state.playerRevision) {
        renderer.dispose();
        return;
      }
      if (!canvas) throw new Error("Baby FTO did not produce a visible 3D canvas.");
      host.dataset.rendererReady = "true";
      state.cubeRenderer = renderer;
      state.player = null;
      $("engine-tag").textContent = "● BABY FTO ENGINE READY";
      $("engine-tag").classList.add("live");
      $("viewer-puzzle-code").textContent = "2 LAYERS · 6 CORNERS · 8 FACE CENTRES";
      $("family-tag").textContent = "OCTAHEDRAL";
      renderMovePad(puzzle);
      updatePuzzleControls(true);
      updateHistory();
    } else if (puzzle.engine === "redi") {
      const module = await loadRediEngineModule();
      if (revision !== state.playerRevision) return;
      const renderer = new module.RediCubeRenderer(host, {
        onStateChange: () => {
          if (revision === state.playerRevision && state.selected === puzzle.id) {
            renderMovePad(puzzle);
          }
        },
      });
      if (revision !== state.playerRevision) {
        renderer.dispose();
        return;
      }
      state.cubeRenderer = renderer;
      state.player = null;
      $("engine-tag").textContent = "● REDI CUBE ENGINE READY";
      $("engine-tag").classList.add("live");
      $("viewer-puzzle-code").textContent = "8 CORNERS · 12 EDGES · 120° TURNS";
      $("family-tag").textContent = "CORNER-TURNING";
      renderMovePad(puzzle);
      updatePuzzleControls(true);
      updateHistory();
    } else if (puzzle.engine === "clock") {
      const module = await loadClockEngineModule();
      if (revision !== state.playerRevision) return;
      const renderer = new module.ClockRenderer(host, {
        onStateChange: () => {
          if (revision === state.playerRevision && state.selected === puzzle.id) {
            renderMovePad(puzzle);
          }
        },
      });
      if (revision !== state.playerRevision) {
        renderer.dispose();
        return;
      }
      state.cubeRenderer = renderer;
      state.player = null;
      $("engine-tag").textContent = "● CLOCK ENGINE READY";
      $("engine-tag").classList.add("live");
      $("viewer-puzzle-code").textContent = "18 DIALS · 14 INDEPENDENT · TWO SIDES";
      $("family-tag").textContent = "CLOCK";
      renderMovePad(puzzle);
      updatePuzzleControls(true);
      updateHistory();
    } else if (puzzle.engine === "square1") {
      const module = await loadSquare1EngineModule();
      if (revision !== state.playerRevision) return;
      const renderer = new module.Square1Renderer(host, {
        onStateChange: () => {
          if (revision === state.playerRevision && state.selected === puzzle.id) {
            renderMovePad(puzzle);
          }
        },
      });
      if (revision !== state.playerRevision) {
        renderer.dispose();
        return;
      }
      state.cubeRenderer = renderer;
      state.player = null;
      $("engine-tag").textContent = "● SQUARE-1 ENGINE READY";
      $("engine-tag").classList.add("live");
      $("viewer-puzzle-code").textContent = "12 SECTORS · CORNER 60° · EDGE 30°";
      $("family-tag").textContent = "SHAPE-SHIFTING";
      renderMovePad(puzzle);
      updatePuzzleControls(true);
      updateHistory();
    } else if (puzzle.engine === "ghost") {
      const module = await loadGhostCubeEngineModule();
      if (revision !== state.playerRevision) return;
      const renderer = new module.GhostCubeRenderer(host, {
        onStateChange: () => {
          if (revision === state.playerRevision && state.selected === puzzle.id) {
            renderMovePad(puzzle);
          }
        },
      });
      if (revision !== state.playerRevision) {
        renderer.dispose();
        return;
      }
      state.cubeRenderer = renderer;
      state.player = null;
      $("engine-tag").textContent = "● EXPERIMENTAL GHOST ENGINE";
      $("engine-tag").classList.add("live");
      $("viewer-puzzle-code").textContent = "OFFSET LAYERS · U45 / E30 / D90";
      $("family-tag").textContent = "SHAPE MOD";
      renderMovePad(puzzle);
      updatePuzzleControls(true);
      updateHistory();
    } else if (puzzle.engine === "shape-mod") {
      const module = await loadShapeModEngineModule();
      if (revision !== state.playerRevision) return;
      const renderer = new module.ShapeModRenderer(host, puzzle.id);
      if (revision !== state.playerRevision) {
        renderer.dispose();
        return;
      }
      state.cubeRenderer = renderer;
      state.player = null;
      $("engine-tag").textContent = "● SHAPE-MOD ENGINE READY";
      $("engine-tag").classList.add("live");
      $("viewer-puzzle-code").textContent = puzzle.id === "axis"
        ? "BODY-DIAGONAL GRID"
        : puzzle.id === "fisher" ? "45° CUT GRID" : "26.565° GRID";
      $("family-tag").textContent = "SHAPE MOD";
      renderMovePad(puzzle);
      updatePuzzleControls(true);
      updateHistory();
    } else if (puzzle.category === "cube" || puzzle.engine === "mirror" ||
        puzzle.engine === "shape-preview" || puzzle.engine === "cuboid") {
      const module = await loadCubeEngineModule();
      if (revision !== state.playerRevision) return;
      let renderer;
      if (puzzle.engine === "cuboid") {
        renderer = new module.CuboidRenderer(host, puzzle.dimensions);
      } else if (puzzle.engine === "mirror") {
        renderer = new module.CubeRenderer(host, 3, { variant: "mirror" });
      } else if (puzzle.engine === "shape-preview") {
        renderer = new module.CubeRenderer(host, 3, { variant: puzzle.id, previewOnly: true });
      } else {
        const size = Number.parseInt(puzzle.id, 10);
        renderer = new module.CubeRenderer(host, size);
      }
      if (revision !== state.playerRevision) {
        renderer.dispose();
        return;
      }
      state.cubeRenderer = renderer;
      state.player = null;
      const isPreview = puzzle.status === "preview";
      $("engine-tag").textContent = isPreview ? "● 3D PREVIEW" :
        puzzle.engine === "mirror" ? "● MIRROR ENGINE READY" :
        puzzle.engine === "cuboid" ? "● CUBOID ENGINE READY" : "● NXN ENGINE READY";
      $("engine-tag").classList.toggle("live", !isPreview);
      $("viewer-puzzle-code").textContent = puzzle.dimensions
        ? puzzle.dimensions.join("×")
        : puzzle.engine === "shape-preview" ? "SHAPE PREVIEW"
        : puzzle.engine === "mirror" ? "MIRROR 3×3"
        : puzzle.category === "cube"
          ? Number.parseInt(puzzle.id, 10) + "×" + Number.parseInt(puzzle.id, 10) + "×" + Number.parseInt(puzzle.id, 10)
          : puzzle.id.toUpperCase();
      $("family-tag").textContent = puzzle.family.toUpperCase();
      renderMovePad(puzzle);
      updatePuzzleControls(puzzle.status === "ready");
      updateHistory();
    } else {
      const module = await loadViewerModule();
      if (revision !== state.playerRevision) return;
      const player = new module.TwistyPlayer({
        puzzle: puzzle.viewer,
        alg: "",
        visualization: puzzle.visualization || "3D",
        hintFacelets: "none",
        backView: "top-right",
        background: "none",
        controlPanel: "bottom-row",
        viewerLink: "none",
      });
      player.style.width = "100%";
      player.style.height = "100%";
      player.style.minHeight = "100%";
      player.style.display = "block";
      player.style.flex = "1 1 auto";
      host.replaceChildren(player);
      state.player = player;
      const renderedCanvas = await waitForTwistyCanvas(player, revision);
      if (revision !== state.playerRevision) {
        player.remove();
        return;
      }
      if (!renderedCanvas) throw new Error("No 3D canvas was returned for " + puzzle.viewer + ".");
      host.dataset.rendererReady = "true";
      host.dataset.renderer = "cubing.js";
      host.dataset.puzzleId = puzzle.viewer;
      $("engine-tag").textContent = puzzle.visualization === "2D" ? "● 2D MODEL READY" : "● 3D MODEL READY";
      $("engine-tag").classList.add("live");
      renderMovePad(puzzle);
      updatePuzzleControls(true);
      updateHistory();
    }

    if (state.pendingLessonAlgorithm && puzzle.id === "3x") {
      const pending = state.pendingLessonAlgorithm;
      state.pendingLessonAlgorithm = null;
      $("alg-input").value = pending;
      applyCustom();
    }
  } catch (error) {
    showViewerError(puzzle, error, revision);
  }
}

function selectPuzzle(id) {
  const puzzle = puzzles.find((candidate) => candidate.id === id);
  if (!puzzle) return;
  state.selected = id;
  if (id !== "3x") state.pendingLessonAlgorithm = null;
  state.playerRevision += 1;
  const revision = state.playerRevision;
  if (state.cubeRenderer) state.cubeRenderer.dispose();
  if (state.player) state.player.remove();
  state.cubeRenderer = null;
  state.player = null;
  state.history = [];
  state.solutionApplied = false;

  $("puzzle-title").textContent = puzzle.name;
  $("puzzle-subtitle").textContent = puzzle.subtitle;
  $("family-tag").textContent = puzzle.family.toUpperCase();
  $("viewer-puzzle-code").textContent = puzzle.dimensions
    ? puzzle.dimensions.join("×")
    : puzzle.category === "cube"
      ? Number.parseInt(puzzle.id, 10) + "×" + Number.parseInt(puzzle.id, 10) + "×" + Number.parseInt(puzzle.id, 10)
      : puzzle.viewer || puzzle.id.toUpperCase();
  $("move-grid").replaceChildren();
  $("move-count").textContent = "0 MOVES";
  $("scramble-text").textContent = puzzle.status === "planned"
    ? "This puzzle is listed in the catalogue and its dedicated 3D engine is planned."
    : puzzle.status === "preview"
      ? "This is a 3D shape preview. Accurate piece cuts and legal move simulation are still in development."
      : "Choose Scramble to get started.";
  $("move-log").textContent = "Your moves will appear here.";
  $("history-count").textContent = "0";
  $("engine-tag").textContent = puzzle.status === "planned" ? "ENGINE PLANNED" : "LOADING ENGINE";
  $("engine-tag").classList.toggle("live", false);
  $("viewer-host").replaceChildren();
  delete $("viewer-host").dataset.rendererReady;
  delete $("viewer-host").dataset.renderer;
  delete $("viewer-host").dataset.puzzleId;
  renderCatalog();
  renderTimerStats();
  updatePuzzleControls(false);

  if (puzzle.status === "ready" || puzzle.status === "preview") {
    makePlayer(puzzle, revision);
  } else {
    $("viewer-host").innerHTML = '<div class="viewer-empty"><div class="cube-icon">' + puzzle.glyph +
      '</div><h3>On the roadmap</h3><p>' + puzzle.name +
      ' is in the Cubeverse catalogue. Its geometry, legal turns, scramble generator and solver adapter are planned for a later phase.</p>' +
      '<span class="tag">ENGINE NOT YET AVAILABLE</span></div>';
  }
}

function renderMovePad(puzzle) {
  if (puzzle.engine === "baby-fto") {
    const renderer = state.cubeRenderer;
    const status = renderer?.getStatus?.() || { moveCount: 0 };
    const axes = ["L", "R", "D", "B"];
    $("move-grid").innerHTML =
      '<div class="baby-fto-move-status tag">' +
      'TWO-LAYER FTO · SKEWB DIAMOND' +
      '<small>6 corner pieces · 8 triangular face centres · ' +
      status.moveCount + ' tracked turns · clockwise is viewed from the turned face</small></div>' +
      '<div class="baby-fto-moves">' +
      axes.map((face) =>
        '<div class="baby-fto-face-control"><span>' + face + '</span>' +
        '<button class="move-key" data-move="' + face + '">' + face + '</button>' +
        '<button class="move-key" data-move="' + face + '\u0027">' + face + '\u0027</button></div>'
      ).join("") +
      '</div>';
    document.querySelectorAll("[data-move]").forEach((button) => {
      button.addEventListener("click", () => applyMove(button.dataset.move));
    });
    return;
  }
  if (puzzle.engine === "redi") {
    const renderer = state.cubeRenderer;
    const status = renderer?.getStatus?.() || {
      solved: true,
      orientedCorners: 8,
      solvedEdges: 12,
    };
    const corners = ["URF", "URB", "ULB", "ULF", "DRF", "DRB", "DLB", "DLF"];
    $("move-grid").innerHTML =
      '<div class="redi-move-status tag">' +
      (status.solved ? "SOLVED" : "CORNER STATE ACTIVE") +
      '<small>' + status.orientedCorners + '/8 oriented corners · ' +
      status.solvedEdges + '/12 solved edge slots · tap a 3D corner to turn it</small></div>' +
      '<div class="redi-corners">' +
      corners.map((corner) =>
        '<div class="redi-corner-control"><span>' + corner + '</span>' +
        '<button class="move-key" data-move="' + corner + '">' + corner + '</button>' +
        '<button class="move-key" data-move="' + corner + '\u0027">' + corner + '\u0027</button></div>'
      ).join("") +
      '</div>';
    document.querySelectorAll("[data-move]").forEach((button) => {
      button.addEventListener("click", () => applyMove(button.dataset.move));
    });
    return;
  }
  if (puzzle.engine === "clock") {
    const renderer = state.cubeRenderer;
    const status = renderer?.getStatus?.() || {
      side: "front",
      solved: true,
      pins: [false, false, false, false],
      selectedPreset: null,
      visibleDials: Array(9).fill(0),
      independentDialCount: 14,
    };
    const presets = renderer?.getAvailablePinPresets?.() ||
      ["UR", "DR", "DL", "UL", "U", "R", "D", "L", "ALL"].map((name) => ({ name }));
    const turnAmounts = [-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6];
    const visibleDials = status.visibleDials.map((value) => value === 0 ? "12" : String(value)).join(" · ");
    const pinsText = status.pins.map((up) => up ? "UP" : "DOWN").join(" / ");
    const statusText = status.solved ? "ALL DIALS AT 12" : "CLOCK STATE ACTIVE";
    $("move-grid").innerHTML =
      '<div class="clock-move-status tag">' + status.side.toUpperCase() + ' · ' + statusText +
      '<small>Visible dials: ' + visibleDials + ' · Pins UL/UR/DL/DR: ' + pinsText + '</small></div>' +
      '<div class="clock-presets">' +
      presets.map((preset) =>
        '<button class="move-key clock-pin-key' +
        (status.selectedPreset === preset.name ? ' active' : '') +
        '" data-clock-preset="' + preset.name + '">' + preset.name + '</button>'
      ).join("") +
      '</div><div class="clock-turns">' +
      turnAmounts.map((amount) =>
        '<button class="move-key clock-turn-key" data-clock-turn="' + amount + '">' +
        (amount > 0 ? "+" : "−") + Math.abs(amount) + '</button>'
      ).join("") +
      '<button class="move-key clock-flip-key" data-move="y2">y2 · Flip</button></div>';
    document.querySelectorAll("[data-clock-preset]").forEach((button) => {
      button.addEventListener("click", () => {
        try {
          renderer.setPinPreset(button.dataset.clockPreset);
          renderMovePad(puzzle);
        } catch (error) {
          toast("Could not set Clock pins: " + error.message);
        }
      });
    });
    document.querySelectorAll("[data-clock-turn]").forEach((button) => {
      button.addEventListener("click", () => {
        try {
          applyMove(renderer.makeMoveToken(Number(button.dataset.clockTurn)));
        } catch (error) {
          toast("Choose a Clock pin preset first: " + error.message);
        }
      });
    });
    document.querySelectorAll("[data-move]").forEach((button) => {
      button.addEventListener("click", () => applyMove(button.dataset.move));
    });
    return;
  }
  if (puzzle.engine === "square1") {
    const renderer = state.cubeRenderer;
    const status = renderer?.getStatus?.() || {
      cubeShape: true,
      slashLegal: true,
      equatorFlipped: false,
      topPieceCount: 8,
      bottomPieceCount: 8,
    };
    const moves = renderer?.getAvailableMoves?.() || ["(1,0)", "(-1,0)", "(0,1)", "(0,-1)", "/"];
    const shapeText = status.cubeShape ? "CUBE SHAPE" : "SHAPE SHIFTED";
    const slashText = status.slashLegal
      ? "SLASH CUT CLEAR"
      : "SLASH BLOCKED · TURN TO A PIECE BOUNDARY";
    const equatorText = status.equatorFlipped ? "MIDDLE · FLIPPED" : "MIDDLE · SQUARE ORIENTATION";
    $("move-grid").innerHTML =
      '<div class="square1-move-status tag">' + shapeText + ' · ' + slashText +
      '<small>Top ' + status.topPieceCount + ' pieces · Bottom ' + status.bottomPieceCount +
      ' pieces · ' + equatorText + '</small></div>' +
      moves.map((move) => '<button class="move-key" data-move="' + move + '">' + move + '</button>').join("");
    document.querySelectorAll("[data-move]").forEach((button) => {
      button.addEventListener("click", () => applyMove(button.dataset.move));
    });
    return;
  }
  if (puzzle.engine === "ghost") {
    const renderer = state.cubeRenderer;
    const status = renderer?.getStatus?.() || {
      aligned: false,
      offsets: { U: 45, E: 30, D: 90 },
    };
    const moves = renderer?.getAvailableMoves?.() ||
      ["U45", "U45'", "E30", "E30'", "E60", "E60'", "D90", "D90'"];
    const statusText = status.aligned
      ? "LAYERS ALIGNED · SIDE TURNS UNLOCKED"
      : "OFFSET SETUP · ALIGN U, E AND D TO UNLOCK SIDE TURNS";
    $("move-grid").innerHTML =
      '<div class="ghost-move-status tag">' + statusText +
      '<small>U ' + status.offsets.U + '° · E ' + status.offsets.E + '° · D ' + status.offsets.D + '°</small></div>' +
      moves.map((move) => '<button class="move-key" data-move="' + move + '">' + move + '</button>').join("");
    document.querySelectorAll("[data-move]").forEach((button) => {
      button.addEventListener("click", () => applyMove(button.dataset.move));
    });
    return;
  } else if (puzzle.status === "preview") {
    $("move-grid").innerHTML = '<div class="tag">3D shape preview only · exact cuts and legal turns are in development.</div>';
    return;
  }
  if (puzzle.category === "cube" || puzzle.engine === "mirror" || puzzle.engine === "shape-mod") {
    const size = puzzle.engine === "mirror" || puzzle.engine === "shape-mod" ? 3 : Number.parseInt(puzzle.id, 10);
    const moves = [
      "U", "U'", "U2", "D", "D'", "D2",
      "R", "R'", "R2", "L", "L'", "L2",
      "F", "F'", "F2", "B", "B'", "B2",
    ];
    if (size >= 3) moves.push("Rw", "Rw'", "Uw", "Uw'", "Fw", "Fw'");
    if (size >= 5) moves.push("3Rw", "3Rw'", "3Uw", "3Uw'", "3Fw", "3Fw'");
    if (size >= 8) moves.push("4Rw", "4Rw'", "4Uw", "4Uw'", "4Fw", "4Fw'");
    if (size >= 3 && size % 2 === 1) moves.push("M", "M'", "E", "E'", "S", "S'");
    $("move-grid").innerHTML = moves.map((move) =>
      '<button class="move-key" data-move="' + move + '">' + move + '</button>'
    ).join("");
  } else if (puzzle.engine === "cuboid") {
    const [x, y, z] = puzzle.dimensions;
    const moves = [];
    const addFace = (face, quarterLegal) => {
      if (quarterLegal) moves.push(face, face + "'", face + "2");
      else moves.push(face + "2");
    };
    addFace("R", y === z);
    addFace("L", y === z);
    addFace("U", x === z);
    addFace("D", x === z);
    addFace("F", x === y);
    addFace("B", x === y);
    $("move-grid").innerHTML = moves.map((move) =>
      '<button class="move-key" data-move="' + move + '">' + move + '</button>'
    ).join("");
  } else {
    $("move-grid").innerHTML = '<div class="tag">Use the model controls for this puzzle. Custom notation and scramble support depend on the puzzle event.</div>';
    return;
  }

  document.querySelectorAll("[data-move]").forEach((button) => {
    button.addEventListener("click", () => applyMove(button.dataset.move));
  });
}

function setAlgorithm(algorithm, options = {}) {
  if (state.cubeRenderer) {
    try {
      state.cubeRenderer.setAlgorithm(algorithm, options);
    } catch (error) {
      toast("Unsupported puzzle notation: " + error.message);
    }
    return;
  }
  if (!state.player) return;
  try {
    state.player.alg = algorithm || "";
  } catch {
    toast("The viewer rejected that algorithm.");
  }
}

function updateHistory() {
  const algorithm = state.history.join(" ");
  const moves = state.cubeRenderer
    ? currentPuzzle().engine === "clock"
      ? state.history.filter((token) => token !== "y2").length
      : state.history.length
    : countMoves(algorithm);
  $("scramble-text").textContent = algorithm || "No moves yet. Choose Scramble or add a move.";
  $("move-count").textContent = moves + (moves === 1 ? " MOVE" : " MOVES");
  $("move-log").textContent = algorithm || "Your moves will appear here.";
  $("history-count").textContent = moves;
  updatePuzzleControls(Boolean(state.player || state.cubeRenderer));
}

function applyMove(move) {
  if (!state.cubeRenderer || currentPuzzle().status !== "ready") return;
  try {
    state.cubeRenderer.applyMove(move);
    state.history.push(move);
    state.solutionApplied = false;
    updateHistory();
    if (["ghost", "square1", "clock", "redi", "baby-fto"].includes(currentPuzzle().engine)) renderMovePad(currentPuzzle());
    if (!(currentPuzzle().engine === "clock" && move === "y2")) state.sessionMoves += 1;
    renderProgress();
  } catch (error) {
    toast("Move not supported for this cube: " + error.message);
  }
}

async function scramble() {
  const puzzle = currentPuzzle();
  const scrambleSupported = puzzle.category === "cube" ||
    puzzle.engine === "mirror" || puzzle.engine === "cuboid" ||
    puzzle.engine === "ghost" || puzzle.engine === "square1" ||
    puzzle.engine === "clock" || puzzle.engine === "redi" || Boolean(puzzle.event);
  if ((!state.cubeRenderer && !state.player) || puzzle.status !== "ready" || !scrambleSupported) return;
  const revision = state.playerRevision;
  const button = $("scramble-btn");
  button.disabled = true;
  button.textContent = "◌  Generating";
  try {
    if (state.cubeRenderer) {
      let tokens;
      let usedOfficialClockScramble = false;
      if (puzzle.engine === "clock") {
        try {
          const module = await loadScrambleModule();
          if (revision !== state.playerRevision || !state.cubeRenderer) return;
          const algorithm = await module.randomScrambleForEvent("clock");
          tokens = state.cubeRenderer.parseAlgorithm(algorithm.toString());
          usedOfficialClockScramble = true;
        } catch {
          if (revision !== state.playerRevision || !state.cubeRenderer) return;
          tokens = state.cubeRenderer.generateScramble();
        }
      } else if (puzzle.engine === "redi") {
        tokens = state.cubeRenderer.generateScramble(25);
      } else if (puzzle.engine === "square1") {
        tokens = state.cubeRenderer.generateScramble(18);
      } else if (puzzle.engine === "ghost") {
        tokens = state.cubeRenderer.generateScramble(24);
      } else if (puzzle.engine === "cuboid") {
        tokens = generateRandomCuboidScramble(puzzle.dimensions);
      } else if (puzzle.event) {
        const module = await loadScrambleModule();
        if (revision !== state.playerRevision || !state.cubeRenderer) return;
        const algorithm = await module.randomScrambleForEvent(puzzle.event);
        tokens = state.cubeRenderer.parseAlgorithm(algorithm.toString());
      } else {
        tokens = generateRandomMoveScramble(Number.parseInt(puzzle.id, 10));
      }
      if (revision !== state.playerRevision || !state.cubeRenderer) return;
      state.history = tokens;
      state.solutionApplied = false;
      state.cubeRenderer.setAlgorithm(tokens);
      state.sessionMoves += puzzle.engine === "clock"
        ? tokens.filter((token) => token !== "y2").length
        : tokens.length;
      updateHistory();
      if (puzzle.engine === "clock") renderMovePad(puzzle);
      renderProgress();
      toast(puzzle.engine === "clock"
        ? usedOfficialClockScramble
          ? "Official Clock random-state scramble generated."
          : "Clock WCA-notation practice scramble generated; random-state support was unavailable."
        : puzzle.engine === "redi"
        ? "Redi Cube corner-turn scramble generated."
        : puzzle.engine === "square1"
        ? "Legal Square-1 piece-aware scramble generated."
        : puzzle.engine === "ghost"
          ? "Experimental Ghost Cube scramble generated. Side turns unlock only when the layers align."
          : puzzle.engine === "cuboid"
          ? "Legal cuboid practice scramble generated."
          : puzzle.engine === "mirror"
          ? "Mirror Cube scramble generated."
          : puzzle.event
            ? "Random-state scramble generated."
            : "Local move scramble generated. This is not an official random-state scramble.");
    } else {
      const module = await loadScrambleModule();
      if (revision !== state.playerRevision || !state.player) return;
      const algorithm = await module.randomScrambleForEvent(puzzle.event);
      if (revision !== state.playerRevision || !state.player) return;
      const scrambleText = algorithm.toString();
      state.history = [scrambleText];
      state.solutionApplied = false;
      setAlgorithm(scrambleText);
      updateHistory();
      toast("Fresh " + puzzle.name + " scramble ready.");
    }
  } catch (error) {
    if (revision === state.playerRevision) {
      toast("Scramble generation failed: " + (error.message || "check the connection and retry."));
    }
  } finally {
    if (revision === state.playerRevision) {
      button.innerHTML = "⤨ &nbsp; Scramble";
      updatePuzzleControls(Boolean(state.player || state.cubeRenderer));
    }
  }
}

async function solve() {
  if ((!state.player && !state.cubeRenderer) || state.history.length === 0 || state.solutionApplied) {
    toast("Scramble or apply a move first.");
    return;
  }
  const revision = state.playerRevision;
  const source = state.history.join(" ");
  try {
    if (state.cubeRenderer) {
      const inverse = typeof state.cubeRenderer.invertAlgorithm === "function"
        ? state.cubeRenderer.invertAlgorithm(state.history)
        : invertCubeAlgorithm(state.history);
      if (!inverse.length) return;
      state.history = [...state.history, ...inverse];
      state.solutionApplied = true;
      state.cubeRenderer.setAlgorithm(state.history);
      updateHistory();
      $("scramble-text").textContent = "Solution applied: " + inverse.join(" ");
      $("move-log").textContent = "Original: " + source + "\nInverse: " + inverse.join(" ");
      if (["ghost", "square1", "clock", "redi", "baby-fto"].includes(currentPuzzle().engine)) renderMovePad(currentPuzzle());
      toast("The tracked cube moves have been reversed.");
      return;
    }
    const player = state.player;
    const module = await loadAlgModule();
    if (revision !== state.playerRevision || player !== state.player) return;
    const inverse = new module.Alg(source).invert().toString();
    if (!inverse) return toast("The current algorithm is already empty.");
    state.history.push(inverse);
    state.solutionApplied = true;
    setAlgorithm(state.history.join(" "));
    updateHistory();
    $("scramble-text").textContent = "Solution applied: " + inverse;
    $("move-log").textContent = "Original: " + source + "\nInverse: " + inverse;
    toast("The tracked move sequence has been reversed.");
  } catch (error) {
    toast("Could not generate the inverse solution: " + (error.message || "invalid algorithm."));
  }
}

function resetCube() {
  state.history = [];
  state.solutionApplied = false;
  if (state.cubeRenderer) state.cubeRenderer.reset();
  else setAlgorithm("");
  $("alg-input").value = "";
  updateHistory();
  if (["ghost", "square1", "clock", "redi", "baby-fto"].includes(currentPuzzle().engine)) renderMovePad(currentPuzzle());
  toast("Puzzle state reset.");
}

function undo() {
  if (!state.history.length || (!state.player && !state.cubeRenderer)) return;
  state.history.pop();
  state.solutionApplied = false;
  if (state.cubeRenderer) state.cubeRenderer.setAlgorithm(state.history);
  else setAlgorithm(state.history.join(" "));
  updateHistory();
  if (["ghost", "square1", "clock", "redi", "baby-fto"].includes(currentPuzzle().engine)) renderMovePad(currentPuzzle());
}

async function applyCustom() {
  const text = $("alg-input").value.trim();
  if (!text || (!state.player && !state.cubeRenderer)) return;
  const revision = state.playerRevision;

  if (state.cubeRenderer) {
    try {
      const tokens = state.cubeRenderer.parseAlgorithm(text);
      if (typeof state.cubeRenderer.applyAlgorithm === "function") {
        state.cubeRenderer.applyAlgorithm(tokens);
        state.history.push(...tokens);
      } else {
        for (const token of tokens) {
          state.cubeRenderer.applyMove(token);
          state.history.push(token);
        }
      }
      state.solutionApplied = false;
      state.sessionMoves += currentPuzzle().engine === "clock"
        ? tokens.filter((token) => token !== "y2").length
        : tokens.length;
      updateHistory();
      if (["ghost", "square1", "clock", "redi", "baby-fto"].includes(currentPuzzle().engine)) renderMovePad(currentPuzzle());
      renderProgress();
      $("alg-input").value = "";
    } catch (error) {
      toast("Invalid puzzle algorithm: " + error.message);
    }
    return;
  }

  const player = state.player;
  try {
    const module = await loadAlgModule();
    if (revision !== state.playerRevision || player !== state.player) return;
    const parsed = new module.Alg(text);
    const normalized = parsed.toString();
    if (!normalized) return;
    state.history.push(normalized);
    state.solutionApplied = false;
    state.sessionMoves += countMoves(normalized);
    setAlgorithm(state.history.join(" "));
    updateHistory();
    renderProgress();
    $("alg-input").value = "";
  } catch (error) {
    toast("Invalid or unavailable algorithm notation: " + (error.message || "try R U R' U'."));
  }
}

function stopAnimation() {
  if (state.timerFrame !== null) {
    cancelAnimationFrame(state.timerFrame);
    state.timerFrame = null;
  }
}

function setTimerStatus(message, tone) {
  const status = $("timer-status");
  status.textContent = message;
  status.classList.remove("warning", "danger");
  if (tone) status.classList.add(tone);
}

function updateTimerButton() {
  const button = $("timer-start");
  const toggle = $("inspection-toggle");
  button.textContent =
    state.timerMode === "inspection" ? "Start solve" :
    state.timerMode === "solve" ? "Stop" :
    (toggle.checked ? "Start inspection" : "Start");
  toggle.disabled = state.timerMode !== "idle";
}

function timerAction() {
  if (state.timerMode === "idle") {
    startAttempt();
  } else if (state.timerMode === "inspection") {
    beginSolve();
  } else if (state.timerMode === "solve") {
    stopSolve();
  }
}

function startAttempt() {
  stopAnimation();
  state.elapsed = 0;
  state.inspectionPenaltyMs = 0;
  state.inspectionDuration = 0;
  if ($("inspection-toggle").checked) {
    state.timerMode = "inspection";
    state.inspectionStart = performance.now();
    $("timer-display").textContent = "15.00";
    setTimerStatus("INSPECTION · START BEFORE 15.00", null);
  } else {
    state.timerMode = "solve";
    state.timerStart = performance.now();
    $("timer-display").textContent = "0.00";
    setTimerStatus("SOLVING", null);
  }
  updateTimerButton();
  state.timerFrame = requestAnimationFrame(renderTimer);
}

function beginSolve() {
  const now = performance.now();
  const inspectionMs = now - state.inspectionStart;
  const penalty = inspectionPenalty(inspectionMs);
  if (penalty.dnf) {
    recordDNF(inspectionMs);
    return;
  }
  state.inspectionDuration = Math.round(inspectionMs);
  state.inspectionPenaltyMs = penalty.penaltyMs;
  state.timerMode = "solve";
  state.timerStart = now;
  $("timer-display").textContent = "0.00";
  setTimerStatus(penalty.penaltyMs ? "SOLVING · +2 PENALTY" : "SOLVING", penalty.penaltyMs ? "warning" : null);
  updateTimerButton();
}

function renderTimer() {
  const now = performance.now();
  if (state.timerMode === "inspection") {
    const inspectionMs = now - state.inspectionStart;
    if (inspectionMs >= 17_000) {
      recordDNF(inspectionMs);
      return;
    }
    const remainingMs = inspectionMs < 15_000 ? 15_000 - inspectionMs : 17_000 - inspectionMs;
    $("timer-display").textContent = formatTime(remainingMs);
    if (inspectionMs >= 15_000) {
      setTimerStatus("INSPECTION · +2 WINDOW", "danger");
    } else if (inspectionMs >= 12_000) {
      setTimerStatus("12 SECONDS · START NOW", "warning");
    } else if (inspectionMs >= 8_000) {
      setTimerStatus("8 SECONDS", "warning");
    } else {
      setTimerStatus("INSPECTION · START BEFORE 15.00", null);
    }
  } else if (state.timerMode === "solve") {
    state.elapsed = now - state.timerStart;
    $("timer-display").textContent = formatTime(state.elapsed);
  } else {
    state.timerFrame = null;
    return;
  }
  state.timerFrame = requestAnimationFrame(renderTimer);
}

function recordDNF(inspectionMs) {
  stopAnimation();
  const record = {
    ms: null,
    penaltyMs: 0,
    dnf: true,
    inspectionMs: Math.round(inspectionMs),
    date: new Date().toISOString(),
    puzzle: state.selected,
  };
  appendSolve(record);
  state.timerMode = "idle";
  state.elapsed = 0;
  $("timer-display").textContent = "DNF";
  setTimerStatus("DNF · INSPECTION REACHED 17 SECONDS", "danger");
  updateTimerButton();
}

function stopSolve() {
  if (state.timerMode !== "solve") return;
  stopAnimation();
  const elapsed = Math.max(0, performance.now() - state.timerStart);
  state.elapsed = elapsed;
  const record = {
    ms: Math.round(elapsed),
    penaltyMs: state.inspectionPenaltyMs,
    dnf: false,
    inspectionMs: state.inspectionDuration,
    date: new Date().toISOString(),
    puzzle: state.selected,
  };
  appendSolve(record);
  state.timerMode = "idle";
  $("timer-display").textContent = formatSolveResult(record);
  setTimerStatus(record.penaltyMs ? "STOPPED · +2 PENALTY INCLUDED" : "STOPPED", record.penaltyMs ? "warning" : null);
  updateTimerButton();
}

function appendSolve(record) {
  const data = saved();
  const solves = Array.isArray(data.solves) ? data.solves.slice() : [];
  solves.push(record);
  saveProgress({ solves });
}

function resetTimer() {
  stopAnimation();
  state.timerMode = "idle";
  state.timerStart = 0;
  state.inspectionStart = 0;
  state.elapsed = 0;
  state.inspectionDuration = 0;
  state.inspectionPenaltyMs = 0;
  $("timer-display").textContent = "0.00";
  setTimerStatus("READY", null);
  updateTimerButton();
}

function changeTheme() {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("cubeverse-theme", next);
  } catch {
    toast("Theme changed, but browser storage is unavailable.");
  }
  $("theme-toggle").textContent = next === "light" ? "☾" : "☼";
}

function handleKeyboard(event) {
  const target = event.target;
  const typing = target instanceof HTMLElement &&
    (target.matches("input, textarea, select, button") || target.isContentEditable);
  if (event.code === "Space" && !typing && !event.repeat) {
    event.preventDefault();
    timerAction();
    return;
  }
  if (typing || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  const key = event.key.toUpperCase();
  if (state.cubeRenderer && currentPuzzle().status === "ready" && "URFDLB".includes(key)) {
    applyMove(event.shiftKey ? key + "'" : key);
  }
}

function init() {
  let theme = "dark";
  try {
    const storedTheme = localStorage.getItem("cubeverse-theme");
    if (storedTheme === "light" || storedTheme === "dark") theme = storedTheme;
  } catch {
    // The app remains usable when storage is disabled.
  }
  document.documentElement.dataset.theme = theme;
  $("theme-toggle").textContent = theme === "light" ? "☾" : "☼";

  renderCatalog();
  renderLibrary();
  renderLessons();
  showLesson(0);
  selectPuzzle("3x");
  renderProgress();

  $("puzzle-search").addEventListener("input", renderCatalog);
  $("category-tabs").querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => {
      state.category = button.dataset.category;
      $("category-tabs").querySelectorAll("button").forEach((tab) => {
        tab.classList.toggle("active", tab === button);
      });
      renderCatalog();
    });
  });
  $("scramble-btn").addEventListener("click", scramble);
  $("solve-btn").addEventListener("click", solve);
  $("reset-btn").addEventListener("click", resetCube);
  $("apply-alg").addEventListener("click", applyCustom);
  $("alg-input").addEventListener("keydown", (event) => {
    if (event.key === "Enter") applyCustom();
  });
  $("copy-scramble").addEventListener("click", async () => {
    const text = state.history.join(" ");
    if (!text) return toast("Nothing to copy yet.");
    try {
      await navigator.clipboard.writeText(text);
      toast("Algorithm copied.");
    } catch {
      toast("Clipboard permission unavailable.");
    }
  });
  $("undo-btn").addEventListener("click", undo);
  $("clear-history").addEventListener("click", resetCube);
  $("theme-toggle").addEventListener("click", changeTheme);
  $("timer-start").addEventListener("click", timerAction);
  $("timer-reset").addEventListener("click", resetTimer);
  $("inspection-toggle").addEventListener("change", () => updateTimerButton());
  $("lesson-practice").addEventListener("click", () => {
    const algorithm = lessons[state.activeLesson].alg;
    window.scrollTo({ top: $("studio").offsetTop - 12, behavior: "smooth" });
    if (state.selected === "3x" && state.player) {
      $("alg-input").value = algorithm;
      applyCustom();
    } else {
      state.pendingLessonAlgorithm = algorithm;
      selectPuzzle("3x");
    }
  });
  $("lesson-complete").addEventListener("click", () => {
    const data = saved();
    const completed = Array.isArray(data.completed) ? data.completed.slice() : [];
    if (!completed.includes(state.activeLesson)) completed.push(state.activeLesson);
    saveProgress({ completed });
    renderLessons();
    showLesson(state.activeLesson);
    toast("Lesson progress saved on this device.");
  });
  $("reset-view").addEventListener("click", () => {
    if (state.cubeRenderer) {
      state.cubeRenderer.resetView();
      toast("View reset.");
    } else if (state.player) {
      state.player.backView = "top-right";
      toast("View reset.");
    }
  });
  document.querySelectorAll("[data-scroll]").forEach((button) => {
    button.addEventListener("click", () => {
      const section = document.getElementById(button.dataset.scroll);
      if (section) section.scrollIntoView({ behavior: "smooth" });
    });
  });
  window.addEventListener("keydown", handleKeyboard);
}

init();
