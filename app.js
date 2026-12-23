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
import {
  createAlgorithmTimeline,
  getAlgorithmTimelineState,
  seekAlgorithmTimeline,
  stepAlgorithmTimeline,
} from "./algorithm-trainer.js";
import { analyzeAlgorithm, compareAlgorithmAnalyses } from "./algorithm-analysis.js";
import { buildSolveTrend, createProgressBackup, mergeProgress, normalizeProgress, parseProgressBackup } from "./practice-analytics.js";
import { advanceOrbitWithInertia, dragProgressAlongTangent, dragRequestsInverse, normalizeCameraSensitivity, orbitCameraFromDrag, orbitVelocityFromDrag, raycastTwistyTargets, shouldOrbitOnDrag, zoomCameraFromPinch, zoomCameraFromWheel } from "./viewer-input.js";
import { withTimeout } from "./renderer-load-guard.js";
import { generatePuzzlePracticeScramble } from "./puzzle-scrambles.js";

const CUBING_CDN = "https://cdn.cubing.net/v0/js/cubing/";
const ENGINE_MODULE_TIMEOUT_MS = 20_000;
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
  { id: "mastertetraminx", name: "Master Tetraminx", subtitle: "A higher-order tetrahedral puzzle with independently tracked face and inner-layer turns.", family: "Polyhedral", category: "poly", glyph: "△", viewer: "master_tetraminx", event: "master_tetraminx", status: "ready" },
  { id: "redicube", name: "Redi Cube", subtitle: "An eight-corner, twelve-edge corner-turning puzzle with animated 120° vertex turns.", family: "Corner-turning", category: "other", glyph: "◇", engine: "redi", status: "ready" },
  { id: "loopover", name: "Loopover", subtitle: "A 5×5 cyclic sliding-tile puzzle with five independently shiftable rows and columns.", family: "Other", category: "other", glyph: "▦", viewer: "loopover", status: "ready" },
  { id: "tri_quad", name: "Tri-Quad", subtitle: "A multi-orbit twisty puzzle with two tracked turn axes and a native animated 2D SVG state view.", family: "Other", category: "other", glyph: "✣", viewer: "tri_quad", visualization: "2D", status: "ready" },
  { id: "melindas", name: "Melinda's 2×2×2×2", subtitle: "A four-dimensional twisty puzzle with outer, middle, gyro and 180° face turns shown in a 2D projection.", family: "Other", category: "other", glyph: "✧", viewer: "melindas2x2x2x2", visualization: "2D", status: "ready" },
  { id: "mirror", name: "Mirror Cube", subtitle: "A metallic shape-mod cube with variable piece dimensions.", family: "Shape mod", category: "shape", glyph: "▧", engine: "mirror", event: "333", status: "ready" },
  { id: "axis", name: "Axis Cube", subtitle: "A shape-shifting 3×3 with a body-diagonal turning frame and convex-cut pieces.", family: "Shape mod", category: "shape", glyph: "✣", engine: "shape-mod", event: "333", status: "ready" },
  { id: "windmill", name: "Windmill Cube", subtitle: "A 3×3 with a 26.565° tilted internal grid and shape-shifting side turns.", family: "Shape mod", category: "shape", glyph: "✥", engine: "shape-mod", event: "333", status: "ready" },
  { id: "fisher", name: "Fisher Cube", subtitle: "A 3×3 shape mod with a 45° rotated internal cut grid.", family: "Shape mod", category: "shape", glyph: "✣", engine: "shape-mod", event: "333", status: "ready" },
  { id: "ghost", name: "Ghost Cube", subtitle: "Experimental offset-layer 3×3 model with angle-specific layer turns and alignment-gated side turns.", family: "Shape mod", category: "shape", glyph: "✧", engine: "ghost", status: "ready" },
  { id: "cuboid223", name: "2×2×3 Cuboid", subtitle: "A rectangular puzzle with axis-dependent legal turns.", family: "Cuboid", category: "other", glyph: "▰", engine: "cuboid", dimensions: [2, 2, 3], status: "ready" },
  { id: "cuboid323", name: "3×2×3 Cuboid", subtitle: "A rectangular puzzle with axis-dependent legal turns.", family: "Cuboid", category: "other", glyph: "▰", engine: "cuboid", dimensions: [3, 2, 3], status: "ready" },
  { id: "cuboid334", name: "3×3×4 Cuboid", subtitle: "A rectangular puzzle with axis-dependent legal turns.", family: "Cuboid", category: "other", glyph: "▰", engine: "cuboid", dimensions: [3, 3, 4], status: "ready" },
  { id: "gear", name: "Gear Cube", subtitle: "Interlocking gear-driven turns.", family: "Mechanical", category: "other", glyph: "⚙", status: "planned" },
  { id: "helicopter", name: "Helicopter Cube", subtitle: "A puzzle with corner-cutting edge turns, rendered from cubing.js puzzle geometry.", family: "Mechanical", category: "other", glyph: "✥", viewer: "helicopter", experimentalPuzzleDescription: "c e 0.707106781186547", practiceScrambleLength: 24, status: "ready" },
  { id: "ivy", name: "Ivy Cube", subtitle: "A compact corner-turning puzzle.", family: "Other", category: "other", glyph: "❖", status: "planned" },
  { id: "rex", name: "Rex Cube", subtitle: "A corner-turning dodecahedral puzzle.", family: "Other", category: "other", glyph: "⬟", status: "planned" },
  { id: "mastermorphix", name: "Mastermorphix", subtitle: "A tetrahedral 3×3 shape-mod geometry rendered by cubing.js.", family: "Shape mod", category: "shape", glyph: "△", viewer: "mastermorphix", experimentalPuzzleDescription: "t e 0.346184634065199", practiceScrambleLength: 24, status: "ready" },
];

const lessonTracks = {
  "3x": {
    title: "3×3 Beginner academy", description: "A guided path from the first cross to a complete last layer.", notation: "Singmaster notation",
    lessons: [
      ["White cross","Beginner · 5 min","F R U R' U' F'","Find the four white edge pieces. Match each edge's other colour with its centre, then insert it so the white stickers form a cross on the bottom. Keep side colours aligned with their centres.","Build a correctly aligned white cross on the bottom face.",["Locate a white edge and identify its second colour.","Find the matching side centre.","Move the edge above its destination and insert it without breaking solved edges."]],
      ["First-layer corners","Beginner · 8 min","R U R' U'","Place each white corner above its destination. Repeat the right-hand insertion until the corner is correctly oriented and seated. Rotate the cube to bring the next corner to the working position.","Complete the first layer with all side colours aligned.",["Find a white corner in the top layer.","Match its other two colours to the destination slot.","Use the insertion sequence until the corner is correctly placed."]],
      ["Second-layer edges","Beginner · 8 min","U R U' R' U' F' U F","Keep the solved first layer on the bottom. Match a top-layer edge with its centre, then use the right or left insertion to move it into the middle layer without disturbing the first layer.","Place all four non-yellow edges into the middle layer.",["Find a top edge with no yellow sticker.","Align its front colour with the front centre.","Choose the left or right insertion for its destination."]],
      ["Yellow cross","Beginner · 6 min","F R U R' U' F'","With yellow on top, identify the dot, L-shape, line or cross. Apply the algorithm with the correct orientation to form the yellow cross. The side stickers do not need to match yet.","Orient all four yellow edge stickers upward.",["Identify the top pattern.","Hold the pattern in the prescribed orientation.","Apply the algorithm and inspect the top face."]],
      ["Orient the last layer","Intermediate · 8 min","R U R' U R U2 R'","Orient the remaining yellow corners. Learn the top-layer patterns and keep the cube's front face fixed while applying the algorithm. Check that all yellow stickers point upward.","Make the entire last face yellow.",["Keep yellow on top.","Recognise the corner orientation pattern.","Apply the algorithm and re-check the top face."]],
      ["Position last-layer corners","Intermediate · 8 min","U R U' L' U R' U' L","Move the last-layer corners into their correct locations. A corner is positioned correctly when its three colours belong between the same three centres, even if it is twisted.","Place all four last-layer corners in their correct slots.",["Identify a correctly positioned corner.","Hold it in the recommended reference position.","Cycle the remaining corners until all locations match."]],
      ["Position last-layer edges","Intermediate · 10 min","R U' R U R U R U' R' U' R2","Finish by cycling the last-layer edges. Identify a solved face or edge pattern, hold it in the prescribed orientation and apply the corresponding permutation algorithm.","Finish the cube by permuting the last-layer edges.",["Inspect the side stickers to identify the edge cycle.","Choose the matching permutation and hold the cube correctly.","Apply the algorithm and verify all six faces."]]
    ]
  },
  pyraminx: { title:"Pyraminx fundamentals", description:"Understand the tetrahedral puzzle, its tips, edges and simple layer cycles.", notation:"Pyraminx face notation", lessons:[
    ["Orient the four tips","Beginner · 3 min","u l r b","The four small tips turn independently. Rotate each tip until its colour matches the centre beneath it. Tip turns do not change the larger puzzle structure.","Match all four tips to their adjacent centres.",["Identify each tip and its neighbouring face.","Turn the tip until its colour matches the centre.","Check all four tips."]],
    ["Build a first V","Beginner · 6 min","R U R'","Choose a colour as your base. Pair two matching edge pieces around one vertex, keeping their adjacent colours aligned with the centres.","Create a solved two-edge V around one vertex.",["Choose a base colour.","Find the two edges containing that colour.","Pair them around a common vertex."]],
    ["Insert the final edges","Beginner · 8 min","U' L' U L","Use top-layer turns to bring the remaining edges above their slots. Insert each without breaking the solved V.","Complete the three edges surrounding the base.",["Keep the solved V together.","Bring a matching edge above its slot.","Use a short insertion and check the side colours."]],
    ["Cycle the last three edges","Intermediate · 8 min","R U R' U R U R'","When the first layer is complete, inspect the remaining top edges. Learn how a short sequence cycles pieces while preserving the solved layer.","Recognise and solve a final three-edge cycle.",["Keep the solved layer on the bottom.","Identify the direction of the edge cycle.","Apply the matching sequence and verify the puzzle."]]
  ]},
  megaminx: { title:"Megaminx foundations", description:"Build confidence with a twelve-faced dodecahedral puzzle.", notation:"Megaminx notation · verify face orientation before turns", lessons:[
    ["Read the dodecahedron","Beginner · 4 min","—","A Megaminx has twelve pentagonal faces. Each face has a centre, five edges and five corners. Choose a starting colour and map the neighbouring centres before moving pieces.","Identify the five neighbours of your starting face.",["Choose a starting centre.","Trace its five adjacent faces.","Locate matching edge and corner pieces."]],
    ["Build the first star","Beginner · 8 min","R++ D-- R-- D++","Place the five edges around your starting face to form a star. Match each edge's second colour with the neighbouring face centre.","Complete a five-edge star around the chosen centre.",["Find an edge containing the starting colour.","Match its second colour to a neighbouring centre.","Insert it without displacing placed star edges."]],
    ["Complete the first face","Beginner · 10 min","R U R'","Insert the five corners around the star. Check that each corner's three colours match the three centres meeting at its slot.","Solve all five corners around the first face.",["Locate an unsolved corner.","Identify its destination using three centres.","Insert and orient it while preserving the star."]],
    ["Extend the solved layers","Intermediate · 12 min","U R U' R' U' F' U F","Work outward from the solved face, placing matching edge and corner pairs in adjacent layers. Keep the solved region intact as a reference.","Solve a complete neighbouring ring of pieces.",["Choose one adjacent face.","Pair an edge and corner with their destination slots.","Insert the pair and repeat around the ring."]]
  ]},
  skewb: { title:"Skewb fundamentals", description:"Learn the corner-turning mechanism and its four axes.", notation:"Skewb face notation", lessons:[
    ["Understand the turning axes","Beginner · 4 min","R L","Unlike a face-turning cube, a Skewb turns around its corners. Each turn moves a group of neighbouring pieces together. Observe which centre and corner pieces travel with a turn.","Identify the four corner-turning axes.",["Inspect the visible corner pivots.","Make one turn and observe the moving group.","Return the puzzle and compare the opposite axis."]],
    ["Solve one face","Beginner · 8 min","R' L R L'","Choose a face colour and bring its centre and four surrounding corners together. Use short turns and check adjacent side colours after every insertion.","Make one complete face with matching side corners.",["Choose a target face colour.","Locate its four corner pieces.","Place them around the matching centre."]],
    ["Position the centres","Intermediate · 8 min","R L' R' L","Once a face is solved, use the corner axes to move the remaining centres into their correct relationships while preserving the solved face where possible.","Recognise how a corner turn cycles centre positions.",["Keep the solved face as a reference.","Identify a misplaced centre.","Choose an axis that moves it toward its destination."]],
    ["Explore the last layer","Intermediate · 10 min","R' L R L' R' L R","Inspect the remaining corners and centres, then use a suitable last-layer cycle. This sequence is an exploration exercise, not a universal solution algorithm.","Practise recognising the final Skewb case.",["Identify the remaining unsolved pieces.","Try the sequence and observe the cycle.","Reverse it if needed and compare the resulting case."]]
  ]},
  square1: { title:"Square-1 shape-shifting lab", description:"Explore legal layer turns, shape changes and the slash operation.", notation:"Square-1 notation · (top,bottom) /", lessons:[
    ["Read the twelve sectors","Beginner · 4 min","—","Each layer contains twelve 30-degree sectors. Corners occupy two sectors and edges occupy one. Piece boundaries determine which layer turns are legal. In Turn pieces mode, drag a wedge tangentially around its layer; the layer follows the pointer before snapping to a legal boundary.","Distinguish corner and edge pieces by their widths and identify where a legal layer drag can stop.",["Count the sectors around the top layer.","Compare one-sector edges with two-sector corners.","Orbit the model, then switch back to Turn pieces and drag a wedge around its circular path."]],
    ["Make a legal layer turn","Beginner · 6 min","(3,0)","A Square-1 turn specifies a top and bottom rotation in 30-degree units. Drag a top or bottom wedge tangentially; the preview follows your pointer and the release snaps to the nearest legal piece boundary. Shift-drag or Orbit view rotates the camera instead.","Perform and reverse a legal layer turn without splitting a piece.",["Select Turn pieces mode.","Drag a top or bottom wedge along its circular tangent and inspect the live preview.","Release to commit the legal move, then use the inverse to restore the layer."]],
    ["Understand the slash","Beginner · 6 min","/","The slash exchanges the lower portions of the two layers. It is legal only when both cut lines pass between pieces. When legal, drag the middle equator vertically to preview and perform the slash; a horizontal drag on a wedge rotates that layer instead.","Recognise when the slash is legal and perform it with the equator drag.",["Check the top cut boundary.","Check the bottom cut boundary and the slash-legal indicator.","Drag the middle equator vertically and watch the layer exchange preview before releasing."]],
    ["Return to cube shape","Intermediate · 10 min","(1,0) / (0,-1)","Use controlled layer turns and legal slashes to explore how shape changes accumulate. Work toward aligning piece boundaries into the familiar cube profile.","Plan a short sequence that changes and restores the profile.",["Record the current shape.","Apply one legal turn and inspect the profile.","Reverse the move sequence to verify state tracking."]]
  ]},
  clock: { title:"Clock mechanics workshop", description:"Learn coupled dials, pins, wheel turns and two-sided notation.", notation:"WCA Clock notation", lessons:[
    ["Meet the dials and pins","Beginner · 4 min","UR","Clock has nine visible dials on each side and four pins that select which wheels affect which dials. The pin pattern determines the active dial group.","Identify the four pins and nine front dials.",["Inspect the front face and locate its nine dials.","Find the four corner pins.","Toggle one pin and observe selected dials."]],
    ["Turn a wheel","Beginner · 6 min","UR3+","A wheel turn advances several linked dials together. The sign and number indicate direction and number of hour steps. Watch the coupled dials rather than expecting only one hand to move.","Observe a wheel turn and its coupled dial group.",["Select a pin preset.","Apply a small positive wheel turn.","Compare affected dials before and after."]],
    ["Flip to the back","Beginner · 5 min","y2","The y2 notation flips the puzzle to its opposite side. Pin labels and displayed dial positions are mapped to the new viewing orientation.","Switch between front and back and identify corresponding pins.",["Record a front pin pattern.","Apply y2.","Inspect the mapped pattern from the reverse side."]],
    ["Build a solve plan","Intermediate · 10 min","UR DR DL UL U R D L ALL","A solve plan uses pin presets to control dial groups and bring each hand to the target position. This lesson introduces the controls; it does not claim to be a complete solution method.","Plan a sequence of pin selections and small wheel turns.",["Choose one dial group.","Predict which dials its wheel controls.","Apply a small adjustment and compare the result."]]
  ]},
  fto: { title:"FTO orientation", description:"Explore an octahedral face-turning puzzle and its triangular faces.", notation:"FTO face notation · follow the displayed puzzle controls", lessons:[
    ["Map the octahedron","Beginner · 4 min","—","The Face-Turning Octahedron has eight triangular faces. Each face turn rotates a layer around the selected face axis. Start by naming faces consistently and observing adjacent faces.","Identify all eight triangular faces and their neighbours.",["Rotate the model to see the top and bottom.","Count the triangular faces.","Choose a face and trace its neighbours."]],
    ["Explore one face turn","Beginner · 6 min","U","Apply a single face turn and observe the pieces carried around that face. Compare affected and unaffected regions before applying another turn.","Describe which pieces move in one face turn.",["Choose a face control.","Apply one turn.","Orbit the model and inspect the moved pieces."]],
    ["Recognise face relationships","Intermediate · 8 min","U R U' R'","Use adjacent face turns to see how piece positions interact. The sequence is an exploration exercise, not a universal solving algorithm.","Track one piece through a short sequence.",["Pick a distinctive piece.","Apply one face turn and note its location.","Apply the next turn and follow it again."]],
    ["Plan a piece cycle","Intermediate · 10 min","U R U' R'","Practise describing a short cycle of pieces and reversing the sequence to restore the initial state. This builds observation skills for a full FTO method.","Use inverse playback to verify a tracked piece cycle.",["Record a piece's initial location.","Apply a short sequence.","Reverse it and verify the initial state returns."]]
  ]},
  babyfto: { title:"Baby FTO / Skewb Diamond", description:"Learn the two-layer octahedron, its six corners, eight face centres and four independent axes.", notation:"Baby FTO notation · L R D B and primes", lessons:[
    ["Identify the 14 pieces","Beginner · 4 min","—","Baby FTO has six corner pieces and eight triangular face-centre pieces. It is a two-layer octahedral puzzle, not the standard three-layer FTO.","Distinguish six corners from eight face-centre pieces.",["Orbit the model until all faces are visible.","Identify the six corner pieces.","Identify the eight triangular face centres."]],
    ["Meet the four turn axes","Beginner · 5 min","L R D B","The dedicated model exposes four independent 120-degree turning axes. Opposite-face turns are redundant, so Cubeverse uses L, R, D and B with inverse turns.","Identify the four fixed move faces.",["Locate the L, R, D and B controls.","Apply one turn at a time.","Observe the pieces that move."]],
    ["Use inverse turns","Beginner · 5 min","L L'","Every face turn has an inverse. Applying a move followed by its prime restores the original state. Use the controls to verify that move history and the model stay in sync.","Return to the starting state with a move and its inverse.",["Apply L.","Apply L'.","Check that the tracked algorithm contains both turns."]],
    ["Track a short sequence","Intermediate · 8 min","L R D B","Choose a short sequence, inspect how the 14 pieces move, then use inverse playback to return to the start. This is a mechanics exercise, not a complete speed-solving method.","Apply a sequence and reverse it exactly.",["Apply L R D B using the face controls.","Orbit the model to inspect the new arrangement.","Use Solve to apply the inverse sequence."]]
  ]},
  mirror: { title:"Mirror Cube workshop", description:"Learn to solve by shape and piece size instead of sticker colour.", notation:"3×3 Singmaster notation", lessons:[
    ["Read piece height","Beginner · 4 min","R U R'","Mirror Cube pieces are distinguished by dimensions rather than colours. The solved puzzle forms a cuboid; a turn creates an uneven silhouette. Drag any visible metallic sticker in Turn pieces mode to preview its layer turn. The selected cubie determines the layer; the direction follows its rotational tangent.","Identify pieces by their height and shape, then make a controlled mouse turn.",["Inspect the solved model silhouette and compare adjacent piece heights.","Select Turn pieces and drag a metallic sticker; observe the layer move with the pointer.","Reverse the drag direction to make the inverse turn, or choose Orbit view to rotate the camera."]],
    ["Build a shape cross","Beginner · 8 min","F R U R' U' F'","Use the smallest or reference face as a starting point. Match edge-piece dimensions to the centre and build a cross whose outer profile is consistent. Keep the camera fixed while dragging a layer so your hand movement is interpreted as a turn, not an orbit.","Build a cross using dimensions as the matching clue.",["Choose a reference face and inspect its piece heights.","Drag a sticker on the selected layer; confirm the layer preview follows the pointer.","Release to commit the turn, then inspect the silhouette and matching slots."]],
    ["Solve by dimensions","Intermediate · 10 min","R U R' U'","Treat each piece's dimensions as its identity. Compare the silhouette of the unsolved layer with the solved portion, and use familiar 3×3 layer logic once pieces are correctly identified. Use the live drag preview to see which layer is about to move before releasing.","Practise a layer insertion using shape recognition.",["Identify the destination slot by piece size.","Choose a visible sticker on the layer and drag it along the tangent to preview the turn.","Release to commit, then inspect the new silhouette and verify the history entry."]]
  ]},
  axis: { title:"Axis Cube orientation lab", description:"Explore a 3×3 mechanism whose turning frame follows a body diagonal.", notation:"3×3 Singmaster-style turns", lessons:[
    ["Understand shifted axes","Beginner · 5 min","R U","The Axis Cube's internal grid is tilted so a corner-oriented frame becomes important. The outside shape changes dramatically even though the mechanism follows 3×3-style layers.","Identify the tilted turning frame.",["Orbit the solved model.","Compare the body diagonal with the vertical viewing axis.","Locate the layers that move together."]],
    ["Make one controlled turn","Beginner · 6 min","R","Apply one legal layer turn and observe the new silhouette. Track a distinctive piece to understand how the mechanism frame differs from a conventional cube.","Track one piece through a single turn.",["Choose R from the move pad.","Apply the turn.","Orbit the model and locate the tracked piece."]],
    ["Restore the shape","Intermediate · 8 min","R R'","Use an inverse move to restore the initial state. Compare the silhouette before and after to understand how the puzzle's shape changes with layer positions.","Verify a move and inverse return to the same state.",["Apply R.","Apply R'.","Check the restored geometry and history."]]
  ]},
  windmill: { title:"Windmill Cube orientation lab", description:"Explore the rotated internal grid and shape-shifting turns.", notation:"3×3 Singmaster-style turns", lessons:[
    ["Find the rotated grid","Beginner · 5 min","R U","The Windmill Cube uses a rotated internal cut grid. Its solved state looks unusual, and turns create offset layers. Orbit the model and identify repeated piece sizes.","Recognise the rotated mechanism frame.",["Orbit the model to inspect each side.","Look for the repeated slanted cut pattern.","Choose a face and identify its layer."]],
    ["Practise a layer turn","Beginner · 6 min","U","Apply a single turn and observe how the silhouette changes. Notice how asymmetric pieces still move as a legal layer in the internal frame.","Observe a legal layer turn and its effect.",["Apply U.","Inspect the new profile.","Undo the move and compare."]],
    ["Use inverse playback","Intermediate · 8 min","U U'","A move followed by its inverse restores the original state. Use this to explore the puzzle without losing track of the initial shape.","Restore the original shape with an inverse move.",["Apply U.","Apply U'.","Confirm that the model returns to its original geometry."]]
  ]},
  fisher: { title:"Fisher Cube orientation lab", description:"Understand how a rotated 3×3 cut frame creates a shape-mod puzzle.", notation:"3×3 Singmaster-style turns", lessons:[
    ["Read the diagonal cuts","Beginner · 5 min","R U","Fisher Cube's internal grid is rotated relative to the outer cube. Visible cuts make the puzzle appear asymmetrical even though its layer mechanics are related to a 3×3.","Identify the diagonal cut orientation.",["Orbit the model.","Compare cut lines across adjacent faces.","Identify a layer that can turn."]],
    ["Observe a quarter turn","Beginner · 6 min","R","Apply a quarter turn and inspect how diagonal pieces move as one layer. Use piece boundaries rather than silhouette alone to understand the mechanism.","Observe one legal quarter turn.",["Apply R.","Follow one diagonal piece.","Undo and verify the original state."]],
    ["Practise inverse moves","Intermediate · 8 min","R R'","Use a move and its inverse to check that shape-mod state tracking remains consistent. The same 3×3-style notation describes the internal mechanism.","Apply and reverse a move sequence.",["Apply R.","Apply R'.","Compare the restored model and move history."]]
  ]},
  ghost: { title:"Ghost Cube experimental lab", description:"Explore offset layers and the alignment-gated turning mechanism.", notation:"Experimental Ghost notation · angle-qualified turns", lessons:[
    ["Understand the offsets","Beginner · 5 min","U45 E30 D90","The prototype starts with three differently offset horizontal layers. Its unusual silhouette makes ordinary face labels unreliable until the layers are aligned.","Recognise the initial U, E and D offsets.",["Inspect the top, middle and bottom layer offsets.","Note the reference angles.","Orbit the model to compare shifted cuts."]],
    ["Turn an offset layer","Beginner · 6 min","U45","A horizontal layer turn changes its offset angle. Observe the shape before and after the turn; this prototype uses explicit angle-specific moves.","Observe an offset-layer turn.",["Choose the U45 control.","Apply one turn.","Inspect the updated offset values."]],
    ["Unlock aligned side turns","Intermediate · 8 min","U45 E30 D90","Ordinary side turns are gated until all three layers are aligned. Explore how horizontal offsets change and why a side move may be unavailable in an unaligned state.","Understand the alignment gate.",["Inspect the alignment indicator.","Apply legal horizontal turns.","Try a side turn only after alignment is reported."]]
  ]},
  mastertetraminx: { title:"Master Tetraminx foundations", description:"Explore a higher-order tetrahedral puzzle and its face-layer notation.", notation:"Master Tetraminx notation · uppercase and lowercase face turns", lessons:[
    ["Map the four vertices","Beginner · 4 min","—","A Master Tetraminx has four tetrahedral vertices and nested turning layers. Keep one vertex as your reference while identifying the four large faces and the smaller pieces that travel with each turn.","Identify all four vertices and the face layers that meet at each one.",["Choose a reference vertex and keep it in view.","Trace the three faces that meet at the vertex.","Orbit the model and identify the opposite vertex."]],
    ["Distinguish large and small turns","Beginner · 6 min","—","The notation distinguishes different turning layers. Uppercase and lowercase moves are not interchangeable: read the notation carefully and observe which group of pieces follows each axis.","Explain which layer a selected move rotates.",["Choose one uppercase face move and apply it.","Undo it, then apply the corresponding lowercase move.","Compare the pieces carried by the two turns."]],
    ["Build a tetrahedral face","Intermediate · 8 min","—","Work from one face outward. Match the pieces around its vertex before moving on to an adjacent face; use short move sequences and inspect the shared edges after each turn.","Bring one face region into a consistent solved arrangement.",["Select one target face.","Identify pieces that belong to its face region.","Use the move pad or a legal face drag, checking adjacent colours after each turn."]],
    ["Track and reverse a scramble","Intermediate · 8 min","—","A random-state scramble is a setup, not a solution. Cubeverse records the notation so you can inspect, undo, and reverse the exact sequence after practising a solve method.","Return the puzzle to its starting arrangement by reversing the tracked sequence.",["Generate a fresh random-state scramble.","Inspect the notation and identify repeated axes.","Use Solve to apply the inverse, then verify the original arrangement."]]
  ]},
  loopover: { title:"Loopover fundamentals", description:"Learn the five cyclic rows and five cyclic columns of the 5×5 sliding puzzle.", notation:"Loopover notation · U / 2U / … / 5U and R / 2R / … / 5R", lessons:[
    ["Read the 5×5 board","Beginner · 4 min","—","Loopover has twenty-five tiles arranged in five rows and five columns. Each move shifts one entire row or column cyclically by one place; the tile that leaves one edge re-enters at the other edge.","Identify the five rows and five columns and explain how a cyclic shift works.",["Choose one row and trace all five tiles from left to right.","Choose one column and trace all five tiles from top to bottom.","Notice that every tile remains on the board after a shift."]],
    ["Shift rows","Beginner · 6 min","U 2U 3U 4U 5U","U names the top row and the numbered forms select the next rows from top to bottom. A prime reverses the direction. Each row shift is a five-cycle of its tiles.","Perform a row shift and its inverse without changing any other row.",["Select a row with the move pad.","Apply its shift and inspect the tile order.","Apply the inverse and verify that the row returns."]],
    ["Shift columns","Beginner · 6 min","R 2R 3R 4R 5R","R names the rightmost column and the numbered forms select columns from right to left. Column shifts move the whole stack cyclically; they do not rotate individual tiles.","Perform a column shift and restore it with the inverse.",["Choose a column layer.","Apply a clockwise shift and inspect the new top and bottom tiles.","Apply the inverse and check the original column."]],
    ["Plan a solve sequence","Intermediate · 10 min","U 2R 3U' R'","Rows and columns interact: a row move can place a tile in the right column, and a column move can move it toward its target row. Treat the generated sequence as a practice setup, then reverse it to inspect the tracked state.","Use row and column moves to reposition tiles and reverse a tracked sequence.",["Generate a local practice scramble.","Identify one tile and plan the row/column moves that would move it closer to its target.","Use Solve to reverse the exact tracked sequence and verify restoration."]]
  ]},
  tri_quad: { title:"Tri-Quad foundations", description:"Explore the linked corner, edge and centre orbits of the Tri-Quad puzzle.", notation:"Tri-Quad notation · U and R generators with inverse turns", lessons:[
    ["Understand the piece orbits","Beginner · 4 min","—","Tri-Quad is not a simple cube: its state includes several linked orbits, including corners, edges, large centres and small centres. A single turn moves pieces from several orbits together.","Identify how one turn affects more than one piece family.",["Orbit the model and identify its large and small centre pieces.","Apply U once and compare the corners, edges and centres.","Reset the puzzle before trying the other axis."]],
    ["Explore the U axis","Beginner · 6 min","U U'","The U generator cycles a group of corners, edges and centres. Its inverse returns those orbits to their previous arrangement. Use the model to follow the linked movement rather than treating stickers as independent tiles.","Apply U and U' and verify that the linked piece groups return.",["Apply U.","Inspect the corners, edges and centres that moved.","Apply U' and check the solved pattern."]],
    ["Explore the R axis","Beginner · 6 min","R R'","The R generator changes a different linked set of orbits and also changes corner orientation. Compare it with U to understand why the puzzle has multiple interacting turning mechanisms.","Recognise how the R turn differs from U.",["Apply R and inspect the affected corners and centres.","Compare the result with the U turn.","Apply R' to restore the starting state."]],
    ["Reverse a practice sequence","Intermediate · 8 min","U R U' R'","Use a tracked practice scramble to explore how the two generators interact. The local scramble is a move sequence, not a claim of a uniformly sampled random state.","Reverse a tracked sequence and verify the original pattern.",["Generate a practice scramble.","Inspect the move log and observe the mixed orbit changes.","Use Solve to apply the inverse and reset."]]
  ]},
  melindas: { title:"Melinda's 4D puzzle lab", description:"Explore the 2×2×2×2 hypercube through its canonical four-dimensional turns.", notation:"4D canonical notation · Rx / Lx, Mx, Ox and 180° cell turns", lessons:[
    ["Visualise the four dimensions","Beginner · 5 min","—","Melinda's 2×2×2×2 is a four-dimensional analogue of a 2×2×2 cube. Its KPuzzle state contains sixty-four corner-like vertices. The 3D view is a projection: pieces that appear separated in the projection can still be neighbours in four dimensions.","Understand that the visible model is a projection of a four-dimensional puzzle.",["Orbit the projected model and inspect the nested cells.","Compare the projected arrangement before and after one turn.","Remember that apparent 3D proximity does not define 4D adjacency."]],
    ["Turn an outer 4D face","Beginner · 7 min","Rx Rx'","Rx and its related Lx / Ry / Rz moves are quarter-turns of outer 4D faces in different axes. The inverse restores the original orientation and permutation.","Apply an outer face turn and its inverse.",["Choose Rx from the move pad.","Inspect how the projected cells move.","Apply Rx' and compare with the starting projection."]],
    ["Explore middle and gyro turns","Intermediate · 8 min","Mx Ox","Mx / My / Mz are central axial turns, while Ox / Oy / Oz are gyro turns. These are distinct transformations; they are not ordinary rotations of the camera.","Distinguish a central turn from a gyro turn.",["Apply Mx and inspect the moved cells.","Reset, then apply Ox.","Compare the two patterns and reverse each turn."]],
    ["Use long 180° cell turns","Intermediate · 8 min","U2 D2 F2 B2","The long cell turns rotate a side face by 180°. Try each axis, inspect the projection, and use the inverse sequence to restore the puzzle after a practice scramble.","Track 180° turns and reverse a mixed 4D sequence.",["Apply U2 and inspect the result.","Try a different long cell turn such as F2.","Generate a local practice scramble and use Solve to reverse it."]]
  ]},
  cuboid223: { title:"Cuboid mechanics", description:"Learn why rectangular dimensions constrain legal turns.", notation:"Cuboid notation · legal turns vary by axis", lessons:[
    ["Read the dimensions","Beginner · 4 min","—","A cuboid has unequal side lengths. A quarter turn is legal only when the rotated cross-section preserves its dimensions; otherwise the puzzle permits only a half turn on that axis.","Identify the three dimensions and unequal axes.",["Orbit the cuboid.","Compare width, height and depth.","Predict which axes can quarter-turn."]],
    ["Try a legal quarter turn","Beginner · 6 min","R","Choose an axis whose cross-section is square. Apply a quarter turn and inspect how the dimensions map back to the same shape.","Apply a legal quarter turn.",["Identify a square cross-section.","Apply the corresponding face turn.","Inspect the cuboid dimensions."]],
    ["Understand half-turn constraints","Intermediate · 7 min","U2","When a quarter turn would exchange unequal dimensions, a half turn can still be legal. Compare the available turns on each axis.","Distinguish quarter-turn and half-turn-only axes.",["Choose an axis with unequal cross-section dimensions.","Apply its half turn.","Try the quarter turn and inspect the legality feedback."]]
  ]}
};
const DEFAULT_TRACK = "3x";
function lessonsForPuzzle(puzzleId) { return lessonTracks[puzzleId] || lessonTracks[DEFAULT_TRACK]; }

const state = {
  selected: "3x",
  category: "all",
  history: [],
  player: null,
  cubeRenderer: null,
  playerRevision: 0,
  sessionMoves: 0,
  activeLesson: 0,
  activeLessonStep: 0,
  activeLessonPuzzle: "3x",
  timerMode: "idle",
  timerFrame: null,
  timerStart: 0,
  elapsed: 0,
  inspectionStart: 0,
  inspectionDuration: 0,
  inspectionPenaltyMs: 0,
  solutionApplied: false,
  pendingLessonAlgorithm: null,
  trainer: { timeline: null, playing: false, timer: null, speedMs: 650, repeat: false },
  interactionMode: "turn",
  cameraSensitivity: 1,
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

function isViewerReady() {
  return $("viewer-host")?.dataset.rendererReady === "true";
}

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
    return normalizeProgress(value && typeof value === "object" && !Array.isArray(value) ? value : {});
  } catch {
    return normalizeProgress({});
  }
}

function saveProgress(patch) {
  const data = normalizeProgress(Object.assign(saved(), patch));
  try {
    localStorage.setItem("cubeverse-progress", JSON.stringify(data));
  } catch {
    toast("Browser storage is unavailable; this change may not persist.");
  }
  renderProgress();
}

function interactionCoachCopy(puzzle, mode) {
  if (mode === "orbit") {
    return "Orbit mode is active. Drag anywhere on the puzzle stage to rotate the camera; use the wheel or trackpad to zoom. Switch back to Turn pieces for puzzle moves.";
  }
  if (puzzle.engine === "clock") {
    return "Clock turns use the pin and hour controls below the model. In Turn mode, drag anywhere on the model or its empty stage to orbit; scroll to zoom.";
  }
  if (puzzle.engine === "redi") {
    return "Click a visible corner to make its 120° Redi turn. Drag the empty background to orbit the model; Shift-drag always orbits. Scroll to zoom.";
  }
  if (puzzle.engine === "square1") {
    return "Drag a top or bottom wedge tangentially to rotate that layer. Drag the middle equator vertically to perform / when legal. Drag empty space to orbit; Shift-drag always orbits.";
  }
  if (puzzle.engine === "ghost") {
    return "Drag tangentially to turn a U, E or D offset layer. Once aligned, drag a side sticker to turn its face or slice. Drag empty space to orbit; Shift-drag always orbits.";
  }
  if (puzzle.engine === "mirror") {
    return "Drag a metallic sticker along its rotational tangent to turn the selected layer. Drag the empty background to orbit; Shift-drag always orbits.";
  }
  if (puzzle.category === "poly") {
    return "Drag a visible facelet to turn that puzzle layer; the drag direction chooses clockwise or inverse. Drag the transparent background to orbit the whole puzzle. Shift-drag always orbits.";
  }
  if (puzzle.engine === "shape-mod") {
    return "Drag tangentially across a sticker to turn its nearest cut layer. The picked sticker chooses the axis; drag direction chooses clockwise or inverse. Drag empty space to orbit.";
  }
  return "Drag a visible sticker along its natural rotational tangent to turn its layer. Drag the empty background to orbit the whole puzzle; Shift-drag always orbits. Scroll to zoom.";
}
function renderInteractionCoach() {
  const puzzle = currentPuzzle();
  const mode = state.interactionMode || "turn";
  const tip = $("interaction-coach-tip");
  const status = $("interaction-coach-status");
  if (tip) tip.textContent = interactionCoachCopy(puzzle, mode) + " Use two fingers to pinch-zoom; adjust camera sensitivity below.";
  if (status) status.textContent = mode === "turn" ? "TURN PIECES" : "ORBIT VIEW";
}

function setCameraSensitivity(value, persist = true) {
  state.cameraSensitivity = normalizeCameraSensitivity(value);
  const host = $("viewer-host");
  if (host) host.dataset.cameraSensitivity = String(state.cameraSensitivity);
  const slider = $("camera-sensitivity");
  if (slider) slider.value = String(state.cameraSensitivity);
  const output = $("camera-sensitivity-value");
  if (output) output.textContent = Math.round(state.cameraSensitivity * 100) + "%";
  if (persist) {
    try {
      localStorage.setItem("cubeverse-camera-sensitivity", String(state.cameraSensitivity));
    } catch {
      // Camera control remains available even when browser storage is disabled.
    }
  }
}

function setInteractionMode(mode) {
  if (mode !== "turn" && mode !== "orbit") return;
  state.interactionMode = mode;
  const host = $("viewer-host");
  host.dataset.interactionMode = mode;
  $("interaction-turn")?.classList.toggle("active", mode === "turn");
  $("interaction-orbit")?.classList.toggle("active", mode === "orbit");
  $("interaction-turn")?.setAttribute("aria-pressed", String(mode === "turn"));
  $("interaction-orbit")?.setAttribute("aria-pressed", String(mode === "orbit"));
  const embeddedPlayer = state.player || state.cubeRenderer?.player || null;
  if (embeddedPlayer) {
    // The app owns both Turn and Orbit gestures for cubing.js models. Keeping
    // its native trackers disabled prevents switching back to Turn mode from
    // silently restoring camera-orbit drags or swallowing our face-press bridge.
    embeddedPlayer.experimentalDragInput = "none";
    embeddedPlayer.experimentalMovePressInput = "none";
  }
  renderInteractionCoach();
}

function attachTwistyPlayerMouseOrbit(player, host, onNativeAlgorithm = null, renderContext = {}) {
  let orbitDrag = null;
  let turnPointer = null;
  let pendingNativeTurnSync = false;
  let orbitVelocity = { longitude: 0, latitude: 0 };
  let orbitInertiaFrame = 0;
  const touchPointers = new Map();
  let touchGesture = null;
  const vantages = Array.from(renderContext.vantages || []);
  const initialOrbit = renderContext.cameraCoordinates || {};
  const puzzleHitTestPromise = Promise.all([
    import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js"),
    player.experimentalCurrentThreeJSPuzzleObject(),
  ]).then(([three, puzzleObject]) => {
    const targets = puzzleObject?.experimentalGetControlTargets?.();
    if (!Array.isArray(targets) || targets.length === 0) return null;
    return { raycaster: new three.Raycaster(), targets, puzzleObject, three };
  }).catch((error) => {
    host.dataset.puzzleHitTestError = error?.message || "Puzzle hit-testing unavailable.";
    return null;
  });
  let longitude = Number.isFinite(initialOrbit.longitude) ? initialOrbit.longitude : 26.565;
  let latitude = Number.isFinite(initialOrbit.latitude) ? initialOrbit.latitude : 41.81;
  let cameraDistance = Number.isFinite(initialOrbit.distance) ? initialOrbit.distance : 6;
  player.style.touchAction = "none";

  const stopOrbitInertia = () => {
    if (orbitInertiaFrame) cancelAnimationFrame(orbitInertiaFrame);
    orbitInertiaFrame = 0;
    orbitVelocity = { longitude: 0, latitude: 0 };
    delete host.dataset.mouseOrbitInertia;
  };

  const startOrbitInertia = () => {
    if (!player.isConnected || orbitDrag || turnPointer || touchGesture ||
        Math.hypot(orbitVelocity.longitude, orbitVelocity.latitude) < 18) {
      orbitVelocity = { longitude: 0, latitude: 0 };
      return;
    }
    if (orbitInertiaFrame) cancelAnimationFrame(orbitInertiaFrame);
    let previousFrameAt = performance.now();
    host.dataset.mouseOrbitInertia = "active";
    const tick = (now) => {
      orbitInertiaFrame = 0;
      if (!player.isConnected || orbitDrag || turnPointer || touchGesture) {
        stopOrbitInertia();
        return;
      }
      const elapsed = Math.min(0.05, Math.max(0, (now - previousFrameAt) / 1000));
      previousFrameAt = now;
      const next = advanceOrbitWithInertia(
        { longitude, latitude }, orbitVelocity, elapsed,
      );
      longitude = next.camera.longitude;
      latitude = next.camera.latitude;
      orbitVelocity = next.velocity;
      player.cameraLongitude = longitude;
      player.cameraLatitude = latitude;
      host.dataset.mouseOrbitInertiaFrames = String(
        Number(host.dataset.mouseOrbitInertiaFrames || 0) + 1,
      );
      if (Math.hypot(orbitVelocity.longitude, orbitVelocity.latitude) < 10) {
        stopOrbitInertia();
        return;
      }
      orbitInertiaFrame = requestAnimationFrame(tick);
    };
    orbitInertiaFrame = requestAnimationFrame(tick);
  };

  const readNativeAlgorithm = async () =>
    (await player.experimentalGet.alg()).toString();

  const syncNativeAlgorithm = async () => {
    await new Promise((resolve) => requestAnimationFrame(() =>
      requestAnimationFrame(resolve)
    ));
    if (!player.isConnected) {
      pendingNativeTurnSync = false;
      return;
    }
    try {
      const algorithm = await player.experimentalGet.alg();
      const text = algorithm?.toString?.() || "";
      const tokens = text.trim() ? text.trim().split(/\s+/).filter(Boolean) : [];
      const previous = [...state.history];
      const isAppend = tokens.length > previous.length &&
        previous.every((token, index) => tokens[index] === token);
      const appendedMoves = pendingNativeTurnSync && isAppend
        ? countMoves(tokens.slice(previous.length).join(" "))
        : 0;
      if (appendedMoves) state.sessionMoves += appendedMoves;
      if (typeof onNativeAlgorithm === "function") {
        onNativeAlgorithm(tokens);
      } else if (state.player === player && tokens.join(" ") !== previous.join(" ")) {
        state.history = tokens;
        state.solutionApplied = false;
        updateHistory();
      }
      if (appendedMoves) renderProgress();
    } catch (error) {
      host.dataset.nativeMoveSyncError = error?.message || "Unable to read native algorithm.";
    } finally {
      pendingNativeTurnSync = false;
    }
  };

  const vantageAt = (clientX, clientY) => {
    const match = vantages.find((candidate) => {
      const rect = candidate.getBoundingClientRect();
      return clientX >= rect.left && clientX <= rect.right &&
        clientY >= rect.top && clientY <= rect.bottom;
    });
    return match || vantages[0] || null;
  };

  const dispatchPuzzlePress = async (clientX, clientY, rightClick, keys = {}) => {
    const vantage = vantageAt(clientX, clientY) ||
      Array.from(await player.experimentalCurrentVantages())[0];
    if (!vantage) throw new Error("The 3D puzzle view did not expose an interactive vantage.");
    const rect = vantage.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      throw new Error("The selected 3D puzzle view has zero dimensions.");
    }
    const pressInfo = {
      normalizedX: ((clientX - rect.left) / rect.width) * 2 - 1,
      normalizedY: 1 - ((clientY - rect.top) / rect.height) * 2,
      rightClick: Boolean(rightClick),
      keys: {
        altKey: Boolean(keys.altKey),
        ctrlOrMetaKey: Boolean(keys.ctrlOrMetaKey),
        shiftKey: Boolean(keys.shiftKey),
      },
    };
    const before = await readNativeAlgorithm();
    vantage.dispatchEvent(new CustomEvent("press", {
      detail: { pressInfo, cameraPromise: vantage.camera() },
    }));
    const deadline = performance.now() + 450;
    while (performance.now() < deadline) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const current = await readNativeAlgorithm();
      if (current !== before) return true;
    }
    return false;
  };

  const setOrbit = (dx, dy, elapsedMs = 0) => {
    const sensitivity = normalizeCameraSensitivity(host.dataset.cameraSensitivity);
    const next = orbitCameraFromDrag(
      { longitude, latitude }, dx, dy, sensitivity,
    );
    longitude = next.longitude;
    latitude = next.latitude;
    host.dataset.mouseOrbitSensitivity = sensitivity.toFixed(2);
    player.cameraLongitude = longitude;
    player.cameraLatitude = latitude;
    if (elapsedMs > 0) {
      orbitVelocity = orbitVelocityFromDrag(
        orbitVelocity, dx, dy, elapsedMs, {
          horizontalSensitivity: 0.45 * sensitivity,
          verticalSensitivity: 0.4 * sensitivity,
        },
      );
    }
    host.dataset.mouseOrbitMoves = String(Number(host.dataset.mouseOrbitMoves || 0) + 1);
  };

  const applyPlayerInputMode = () => {
    player.experimentalDragInput = "none";
    player.experimentalMovePressInput = "none";
  };
  player._cubeverseStopOrbitInertia = stopOrbitInertia;
  const onWheel = (event) => {
    event.preventDefault();
    cameraDistance = zoomCameraFromWheel(cameraDistance, event.deltaY);
    player.cameraDistance = cameraDistance;
    host.dataset.mouseZoomMoves = String(Number(host.dataset.mouseZoomMoves || 0) + 1);
  };
  applyPlayerInputMode();
  player.addEventListener("wheel", onWheel, { passive: false });

  const beginOrbit = (event) => {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?.();
    stopOrbitInertia();
    turnPointer = null;
    orbitDrag = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      lastAt: performance.now(),
    };
    host.dataset.mouseGestureTarget = "background";
    player.setPointerCapture?.(event.pointerId);
  };

  const hitTestPuzzleSurface = async (clientX, clientY) => {
    const hitTester = await puzzleHitTestPromise;
    if (!hitTester) return null;
    const vantage = vantageAt(clientX, clientY);
    if (!vantage) return null;
    const rect = vantage.getBoundingClientRect();
    const camera = await vantage.camera();
    const intersection = raycastTwistyTargets(
      hitTester.raycaster,
      hitTester.targets,
      camera,
      clientX,
      clientY,
      rect,
    );
    if (intersection === null) return null;
    return {
      surfaceHit: intersection !== false,
      intersection: intersection || null,
      vantage,
      camera,
      rect,
      puzzleObject: hitTester.puzzleObject,
      three: hitTester.three,
    };
  };

  // cubing.js PG3D keeps the moving pieces in one mesh. These internals are
  // capability-checked; renderers without them retain the legal press fallback.
  const createCubingDragPreview = (hitResult) => {
    const puzzleObject = hitResult?.puzzleObject;
    const three = hitResult?.three;
    const intersection = hitResult?.intersection;
    const camera = hitResult?.camera;
    const rect = hitResult?.rect;
    const vantage = hitResult?.vantage;
    if (!puzzleObject || !three?.Quaternion || !intersection?.point ||
        typeof puzzleObject.getClosestMoveToAxis !== "function") return null;
    try {
      puzzleObject.updateMatrixWorld?.(true);
      camera.updateMatrixWorld?.(true);
      const candidate = puzzleObject.getClosestMoveToAxis(intersection.point, {
        invert: false,
        depth: "none",
      });
      const baseMove = candidate?.move;
      const unswizzled = baseMove && puzzleObject.stickerDat?.unswizzle?.(baseMove);
      const axisInfo = unswizzled && puzzleObject.axesInfo?.[unswizzled.family];
      const movingObject = puzzleObject.movingObj;
      if (!baseMove || typeof baseMove.invert !== "function" ||
          !axisInfo?.axis || !Number.isFinite(axisInfo.order) ||
          !movingObject?.quaternion || typeof puzzleObject.getWorldQuaternion !== "function") {
        return null;
      }
      const startQuaternion = movingObject.quaternion.clone();
      if (startQuaternion.angleTo(new three.Quaternion()) > 0.025) return null;
      const axisLocal = axisInfo.axis.clone().normalize();
      const worldQuaternion = puzzleObject.getWorldQuaternion(new three.Quaternion());
      const axisWorld = axisLocal.clone().applyQuaternion(worldQuaternion).normalize();
      const origin = puzzleObject.getWorldPosition(new three.Vector3());
      const epsilon = 0.002;
      const point = intersection.point.clone();
      const startNdc = point.clone().project(camera);
      const rotatedNdc = point.clone().sub(origin)
        .applyAxisAngle(axisWorld, epsilon)
        .add(origin)
        .project(camera);
      const tangentPerRadian = {
        x: ((rotatedNdc.x - startNdc.x) * rect.width) / (2 * epsilon),
        y: -((rotatedNdc.y - startNdc.y) * rect.height) / (2 * epsilon),
      };
      const baseAngle = -(Number(unswizzled.amount) || 1) * Math.PI * 2 / axisInfo.order;
      const tangent = {
        x: tangentPerRadian.x * baseAngle,
        y: tangentPerRadian.y * baseAngle,
      };
      if (!Number.isFinite(tangent.x) || !Number.isFinite(tangent.y) ||
          tangent.x * tangent.x + tangent.y * tangent.y < 0.25) return null;
      return {
        puzzleObject,
        three,
        movingObject,
        axisLocal,
        baseMove,
        startQuaternion,
        tangent,
        vantage,
        move: null,
        fraction: 0,
        angle: 0,
      };
    } catch (error) {
      host.dataset.mousePreviewError = error?.message || "cubing.js drag preview unavailable.";
      return null;
    }
  };

  const updateCubingDragPreview = (gesture, clientX, clientY) => {
    if (!gesture.hitResult?.surfaceHit) return false;
    gesture.preview ||= createCubingDragPreview(gesture.hitResult);
    const preview = gesture.preview;
    if (!preview) return false;
    const signedFraction = dragProgressAlongTangent(
      clientX - gesture.startX,
      clientY - gesture.startY,
      preview.tangent,
    );
    const fraction = Math.min(1, Math.abs(signedFraction));
    const move = signedFraction < 0 ? preview.baseMove.invert() : preview.baseMove;
    const unswizzled = preview.puzzleObject.stickerDat.unswizzle(move);
    const axisInfo = preview.puzzleObject.axesInfo[unswizzled.family];
    const angle = -(Number(unswizzled.amount) || 1) * Math.PI * 2 /
      axisInfo.order * fraction;
    preview.movingObject.quaternion.setFromAxisAngle(preview.axisLocal, angle);
    preview.movingObject.updateMatrix?.();
    preview.puzzleObject.updateMatrixWorld?.(true);
    preview.move = move;
    preview.fraction = fraction;
    preview.angle = angle;
    preview.vantage?.scheduleRender?.();
    host.dataset.mousePreviewMode = "live-cubing-pg3d";
    host.dataset.mousePreviewProgress = fraction.toFixed(3);
    host.dataset.mousePreviewMove = move.toString();
    host.dataset.mousePreviewAngle = angle.toFixed(4);
    return true;
  };

  const restoreCubingDragPreview = (gesture) => {
    const preview = gesture?.preview;
    if (!preview) return;
    preview.movingObject.quaternion.copy(preview.startQuaternion);
    preview.movingObject.updateMatrix?.();
    preview.puzzleObject.updateMatrixWorld?.(true);
    preview.vantage?.scheduleRender?.();
    delete host.dataset.mousePreviewMode;
    delete host.dataset.mousePreviewProgress;
    delete host.dataset.mousePreviewMove;
    delete host.dataset.mousePreviewAngle;
  };

  const commitCubingDragPreview = async (move) => {
    const before = await readNativeAlgorithm();
    player.experimentalAddMove(move);
    const deadline = performance.now() + 900;
    let current = before;
    while (performance.now() < deadline && current === before) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      current = await readNativeAlgorithm();
    }
    if (current === before) throw new Error("cubing.js did not append the previewed legal move.");
    // The preview already showed the move. Commit at the completed timeline
    // position so it is not replayed from zero after the pointer is released.
    player.jumpToEnd();
    // PG3D models the temporary move catch-up as an in-progress reverse turn.
    // Clear it after jumping to the committed algorithm endpoint.
    player.experimentalModel?.catchUpMove?.set?.({ move: null, amount: 0 });
    return true;
  };

  const activateOrbitFromTurnPointer = (gesture, hitTestUnavailable = false) => {
    if (turnPointer !== gesture) return;
    turnPointer = null;
    stopOrbitInertia();
    orbitDrag = {
      pointerId: gesture.pointerId,
      x: gesture.lastX,
      y: gesture.lastY,
      lastAt: gesture.lastAt || performance.now(),
    };
    host.dataset.mouseGestureTarget = "background";
    if (hitTestUnavailable) {
      host.dataset.mouseOrbitFallback = "hit-test-unavailable";
    } else {
      delete host.dataset.mouseOrbitFallback;
    }
    // Replay the movement buffered while the asynchronous puzzle raycast was
    // resolving. This prevents the first part of a background drag being lost.
    setOrbit(
      gesture.lastX - gesture.startX,
      gesture.lastY - gesture.startY,
      (gesture.lastAt || performance.now()) - gesture.startedAt,
    );
  };

  const finishOrbit = (event) => {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?.();
    orbitDrag = null;
    player.releasePointerCapture?.(event.pointerId);
    startOrbitInertia();
  };

  const beginTouchPinch = (event) => {
    const pointerIds = [...touchPointers.keys()].slice(0, 2);
    if (pointerIds.length < 2) return false;
    const first = touchPointers.get(pointerIds[0]);
    const second = touchPointers.get(pointerIds[1]);
    const centerX = (first.x + second.x) / 2;
    const centerY = (first.y + second.y) / 2;
    stopOrbitInertia();
    if (turnPointer) restoreCubingDragPreview(turnPointer);
    turnPointer = null;
    orbitDrag = null;
    pendingNativeTurnSync = false;
    touchGesture = {
      mode: "pinch",
      pointerIds,
      startDistance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
      startCameraDistance: cameraDistance,
      lastCenterX: centerX,
      lastCenterY: centerY,
      lastAt: performance.now(),
    };
    host.dataset.mouseGestureTarget = "touch-pinch";
    host.dataset.touchGesture = "pinch";
    for (const pointerId of pointerIds) {
      try { player.setPointerCapture?.(pointerId); } catch { /* synthetic or already released pointer */ }
    }
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?.();
    return true;
  };

  const onPointerDown = (event) => {
    if (event.pointerType === "touch") {
      touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touchPointers.size >= 2) {
        beginTouchPinch(event);
        return;
      }
      if (touchGesture) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        return;
      }
    }
    if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
    stopOrbitInertia();
    const forceOrbit = state.interactionMode === "orbit" || event.shiftKey ||
      event.button === 1 || event.button === 2;
    if (forceOrbit) {
      host.dataset.mouseLastSurfaceHit = "forced-orbit";
      beginOrbit(event);
      return;
    }

    const gesture = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      moved: false,
      surfaceHit: null,
      hitResolved: false,
      startedAt: performance.now(),
      lastAt: performance.now(),
      shiftKey: event.shiftKey,
      altKey: event.altKey,
      ctrlOrMetaKey: event.ctrlKey || event.metaKey,
      hitPromise: null,
    };
    turnPointer = gesture;
    orbitDrag = null;
    host.dataset.mouseGestureTarget = "resolving";
    host.dataset.mouseLastSurfaceHit = "unknown";
    delete host.dataset.mouseOrbitFallback;
    player.setPointerCapture?.(event.pointerId);

    // Raycasting may need one async camera/module lookup on first use. Buffer
    // pointer movement while it resolves so a blank-stage drag still begins
    // orbiting from the exact original pointer-down position.
    gesture.hitPromise = hitTestPuzzleSurface(event.clientX, event.clientY)
      .then((surfaceHitResult) => {
        if (turnPointer !== gesture) return;
        const surfaceHit = surfaceHitResult?.surfaceHit ?? null;
        gesture.surfaceHit = surfaceHit;
        gesture.hitResult = surfaceHitResult;
        gesture.hitResolved = true;
        host.dataset.mouseLastSurfaceHit = surfaceHit === true
          ? "puzzle" : surfaceHit === false ? "background" : "unknown";
        if (shouldOrbitOnDrag(surfaceHit) && gesture.moved) {
          activateOrbitFromTurnPointer(gesture, surfaceHit === null);
        } else if (surfaceHit === true) {
          host.dataset.mouseGestureTarget = "puzzle";
          if (gesture.moved) updateCubingDragPreview(gesture, gesture.lastX, gesture.lastY);
        }
      })
      .catch((error) => {
        if (turnPointer !== gesture) return;
        gesture.hitResolved = true;
        gesture.surfaceHit = null;
        host.dataset.mouseLastSurfaceHit = "unknown";
        host.dataset.puzzleHitTestError = error?.message || "Puzzle hit-test failed.";
        if (gesture.moved) {
          activateOrbitFromTurnPointer(gesture, true);
        } else {
          // Keep clicks usable: cubing.js performs its own move raycast when
          // the press is dispatched on pointer-up.
          host.dataset.mouseGestureTarget = "puzzle";
        }
      });
  };

  const onPointerMove = (event) => {
    if (event.pointerType === "touch" && touchPointers.has(event.pointerId)) {
      touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touchGesture?.mode === "pinch") {
        const first = touchPointers.get(touchGesture.pointerIds[0]);
        const second = touchPointers.get(touchGesture.pointerIds[1]);
        if (first && second) {
          const now = performance.now();
          const centerX = (first.x + second.x) / 2;
          const centerY = (first.y + second.y) / 2;
          const span = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
          cameraDistance = zoomCameraFromPinch(
            touchGesture.startCameraDistance, touchGesture.startDistance, span,
          );
          player.cameraDistance = cameraDistance;
          host.dataset.touchZoomMoves = String(Number(host.dataset.touchZoomMoves || 0) + 1);
          setOrbit(
            centerX - touchGesture.lastCenterX,
            centerY - touchGesture.lastCenterY,
            now - touchGesture.lastAt,
          );
          touchGesture.lastCenterX = centerX;
          touchGesture.lastCenterY = centerY;
          touchGesture.lastAt = now;
        }
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        return;
      }
      if (touchGesture?.mode === "orbit" && touchGesture.pointerId === event.pointerId) {
        const now = performance.now();
        const dx = event.clientX - touchGesture.x;
        const dy = event.clientY - touchGesture.y;
        touchGesture.x = event.clientX;
        touchGesture.y = event.clientY;
        setOrbit(dx, dy, now - touchGesture.lastAt);
        touchGesture.lastAt = now;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        return;
      }
    }
    if (orbitDrag && orbitDrag.pointerId === event.pointerId) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      const now = performance.now();
      const dx = event.clientX - orbitDrag.x;
      const dy = event.clientY - orbitDrag.y;
      orbitDrag.x = event.clientX;
      orbitDrag.y = event.clientY;
      setOrbit(dx, dy, now - orbitDrag.lastAt);
      orbitDrag.lastAt = now;
      return;
    }
    if (turnPointer && turnPointer.pointerId === event.pointerId) {
      const gesture = turnPointer;
      gesture.lastX = event.clientX;
      gesture.lastY = event.clientY;
      const distance = Math.hypot(
        event.clientX - gesture.startX,
        event.clientY - gesture.startY,
      );
      if (distance >= 4) {
        gesture.moved = true;
        host.dataset.nativeGesture = "drag";
      }
      event.preventDefault();
      if (gesture.hitResolved && shouldOrbitOnDrag(gesture.surfaceHit) && gesture.moved) {
        activateOrbitFromTurnPointer(gesture, gesture.surfaceHit === null);
      } else if (gesture.hitResolved && gesture.surfaceHit === true && gesture.moved) {
        updateCubingDragPreview(gesture, event.clientX, event.clientY);
      }
    }
  };

  const onPointerUp = async (event) => {
    if (event.pointerType === "touch" && touchPointers.has(event.pointerId)) {
      touchPointers.delete(event.pointerId);
      if (touchGesture) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        try { player.releasePointerCapture?.(event.pointerId); } catch { /* pointer already released */ }
        if (touchPointers.size >= 2) {
          const pointerIds = [...touchPointers.keys()].slice(0, 2);
          const first = touchPointers.get(pointerIds[0]);
          const second = touchPointers.get(pointerIds[1]);
          touchGesture = {
            mode: "pinch",
            pointerIds,
            startDistance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
            startCameraDistance: cameraDistance,
            lastCenterX: (first.x + second.x) / 2,
            lastCenterY: (first.y + second.y) / 2,
            lastAt: performance.now(),
          };
          host.dataset.touchGesture = "pinch";
        } else if (touchPointers.size === 1) {
          const [pointerId, point] = [...touchPointers.entries()][0];
          touchGesture = {
            mode: "orbit",
            pointerId,
            x: point.x,
            y: point.y,
            lastAt: performance.now(),
          };
          orbitVelocity = { longitude: 0, latitude: 0 };
          host.dataset.touchGesture = "orbit";
        } else {
          touchGesture = null;
          delete host.dataset.touchGesture;
          startOrbitInertia();
        }
        return;
      }
    }
    if (orbitDrag && orbitDrag.pointerId === event.pointerId) {
      finishOrbit(event);
      return;
    }
    if (!turnPointer || turnPointer.pointerId !== event.pointerId) return;

    const gesture = turnPointer;
    if (gesture.hitPromise) await gesture.hitPromise;
    if (orbitDrag && orbitDrag.pointerId === event.pointerId) {
      finishOrbit(event);
      return;
    }
    if (turnPointer !== gesture) return;

    turnPointer = null;
    host.dataset.nativeGesture = gesture.moved ? "drag" : "press";
    pendingNativeTurnSync = true;
    const vantage = vantageAt(gesture.startX, gesture.startY);
    const rect = vantage?.getBoundingClientRect?.() || player.getBoundingClientRect();
    const rightClick = gesture.moved
      ? dragRequestsInverse(
          gesture.startX, gesture.startY,
          event.clientX, event.clientY,
          rect,
        )
      : false;

    if (gesture.preview) {
      if (gesture.preview.fraction >= 0.12 && gesture.preview.move) {
        host.dataset.mouseLastGeneratedMove = gesture.preview.move.toString();
        void commitCubingDragPreview(gesture.preview.move)
          .then(() => syncNativeAlgorithm())
          .catch((error) => {
            host.dataset.nativeMoveSyncError = error?.message || "Unable to commit the previewed turn.";
            restoreCubingDragPreview(gesture);
            return dispatchPuzzlePress(
              gesture.startX, gesture.startY, rightClick, gesture,
            ).then(() => syncNativeAlgorithm());
          })
          .finally(() => player.releasePointerCapture?.(event.pointerId));
      } else {
        restoreCubingDragPreview(gesture);
        pendingNativeTurnSync = false;
        player.releasePointerCapture?.(event.pointerId);
      }
      return;
    }

    void dispatchPuzzlePress(
      gesture.startX,
      gesture.startY,
      rightClick,
      gesture,
    ).then(() => syncNativeAlgorithm()).catch((error) => {
      host.dataset.nativeMoveSyncError = error?.message || "Unable to resolve the puzzle drag.";
      return syncNativeAlgorithm();
    }).finally(() => {
      player.releasePointerCapture?.(event.pointerId);
    });
  };
  const onContextMenu = (event) => event.preventDefault();
  player.addEventListener("pointerdown", onPointerDown, true);
  player.addEventListener("pointermove", onPointerMove, true);
  player.addEventListener("pointerup", onPointerUp, true);
  const onPointerCancel = (event) => {
    if (event.pointerType === "touch" && touchPointers.has(event.pointerId)) {
      touchPointers.delete(event.pointerId);
      if (touchGesture) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        try { player.releasePointerCapture?.(event.pointerId); } catch { /* pointer already released */ }
        stopOrbitInertia();
        if (touchPointers.size === 1) {
          const [pointerId, point] = [...touchPointers.entries()][0];
          touchGesture = {
            mode: "orbit",
            pointerId,
            x: point.x,
            y: point.y,
            lastAt: performance.now(),
          };
          host.dataset.touchGesture = "orbit";
        } else {
          touchGesture = null;
          delete host.dataset.touchGesture;
        }
        return;
      }
    }
    if (orbitDrag && orbitDrag.pointerId === event.pointerId) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      orbitDrag = null;
      player.releasePointerCapture?.(event.pointerId);
      applyPlayerInputMode();
      return;
    }
    if (turnPointer && turnPointer.pointerId === event.pointerId) {
      const gesture = turnPointer;
      turnPointer = null;
      restoreCubingDragPreview(gesture);
      pendingNativeTurnSync = false;
      player.releasePointerCapture?.(event.pointerId);
    }
  };
  player.addEventListener("pointercancel", onPointerCancel, true);
  player.addEventListener("contextmenu", onContextMenu);

  const algorithmProp = player.experimentalModel?.alg;
  if (algorithmProp && typeof algorithmProp.addFreshListener === "function") {
    algorithmProp.addFreshListener(() => {
      if (state.player !== player || pendingNativeTurnSync) return;
      // Read the canonical Alg through TwistyPlayer's async getter. The
      // experimental prop listener value is not consistently an Alg object
      // across puzzle implementations (some expose a wrapper object).
      void syncNativeAlgorithm();
    });
  }

  player._cubeverseDisposeInteraction = () => {
    player.removeEventListener("pointerdown", onPointerDown, true);
    player.removeEventListener("pointermove", onPointerMove, true);
    player.removeEventListener("pointerup", onPointerUp, true);
    player.removeEventListener("pointercancel", onPointerCancel, true);
    player.removeEventListener("contextmenu", onContextMenu);
    player.removeEventListener("wheel", onWheel);
    stopOrbitInertia();
    restoreCubingDragPreview(turnPointer);
    turnPointer = null;
    orbitDrag = null;
    touchPointers.clear();
    touchGesture = null;
    delete host.dataset.touchGesture;
    pendingNativeTurnSync = false;
  };
}
function countMoves(algorithm) {
  if (!algorithm || !algorithm.trim()) return 0;
  const matches = algorithm.match(/(?:[RLMO][xyz](?:')?|[UDFB]2|(?:BL|BR)(?:w|v|s)?(?:\+\+|--|2|')?|(?:\d+)?[URFDLBMESxyzurfdlb](?:w|v|s)?(?:\+\+|--|2|')?)/g);
  return matches ? matches.length : 0;
}

function renderProgress() {
  const data = saved();
  const completed = Array.isArray(data.completed) ? data.completed : [];
  const solves = Array.isArray(data.solves) ? data.solves : [];
  const trackId = state.activeLessonPuzzle || "3x";
  const completedInTrack = completed.filter((entry) =>
    entry && typeof entry === "object" && entry.track === trackId
  ).length + (trackId === "3x" ? completed.filter(Number.isInteger).length : 0);
  $("lesson-progress").textContent = completedInTrack + " / " + lessonsForPuzzle(trackId).lessons.length;
  $("solve-count").textContent = solves.length;
  $("session-moves").textContent = state.sessionMoves;
  renderTimerStats();
}

function renderSolveTrend(solves) {
  const host = $("solve-trend-chart");
  const summary = $("solve-trend-summary");
  if (!host || !summary) return;
  host.replaceChildren();
  const range = $("trend-range")?.value || "12";
  let trend;
  try {
    trend = buildSolveTrend(solves, state.selected, { range });
  } catch (error) {
    host.textContent = error.message || "Unable to build the solve trend.";
    summary.textContent = "";
    return;
  }

  if (!trend.records.length) {
    host.textContent = "Complete a timed solve to see your trend for this puzzle.";
    summary.textContent = "No recorded attempts in this range.";
    host.setAttribute("aria-label", "No solve history is available for this puzzle in the selected range.");
    return;
  }

  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  svg.setAttribute("viewBox", "0 0 320 126");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Solve time trend with " + trend.records.length + " plotted attempts.");
  svg.classList.add("solve-trend-svg");

  const left = 12, right = 308, top = 14, bottom = 96;
  const times = trend.records.filter((record) => !record.dnf)
    .map((record) => record.ms + record.penaltyMs);
  let low = times.length ? Math.min(...times) : 0;
  let high = times.length ? Math.max(...times) : 1;
  if (high - low < 500) {
    low = Math.max(0, low - 250);
    high += 250;
  }
  const xAt = (index) => trend.records.length === 1
    ? (left + right) / 2
    : left + index * (right - left) / (trend.records.length - 1);
  const yAt = (value) => bottom - ((value - low) / (high - low || 1)) * (bottom - top);

  for (const ratio of [0, 0.5, 1]) {
    const y = top + ratio * (bottom - top);
    const grid = document.createElementNS(namespace, "line");
    grid.setAttribute("x1", String(left));
    grid.setAttribute("x2", String(right));
    grid.setAttribute("y1", String(y));
    grid.setAttribute("y2", String(y));
    grid.setAttribute("class", "solve-trend-grid");
    svg.appendChild(grid);
  }

  let segment = [];
  const flushSegment = () => {
    if (segment.length > 1) {
      const line = document.createElementNS(namespace, "polyline");
      line.setAttribute("points", segment.map((point) => point.join(",")).join(" "));
      line.setAttribute("class", "solve-trend-line");
      svg.appendChild(line);
    }
    segment = [];
  };

  trend.records.forEach((record, index) => {
    const x = xAt(index);
    if (record.dnf) {
      flushSegment();
      const marker = document.createElementNS(namespace, "path");
      const y = top + 4;
      marker.setAttribute("d", `M ${x-3} ${y-3} L ${x+3} ${y+3} M ${x+3} ${y-3} L ${x-3} ${y+3}`);
      marker.setAttribute("class", "solve-trend-dnf");
      svg.appendChild(marker);
      return;
    }
    const value = record.ms + record.penaltyMs;
    const y = yAt(value);
    segment.push([x, y]);
    const dot = document.createElementNS(namespace, "circle");
    dot.setAttribute("cx", String(x));
    dot.setAttribute("cy", String(y));
    dot.setAttribute("r", "3.2");
    dot.setAttribute("class", "solve-trend-dot");
    const title = document.createElementNS(namespace, "title");
    title.textContent = new Date(record.date).toLocaleString() + " · " + formatTime(value);
    dot.appendChild(title);
    svg.appendChild(dot);
  });
  flushSegment();

  const latest = trend.records[trend.records.length - 1];
  const dateLabel = document.createElementNS(namespace, "text");
  dateLabel.setAttribute("x", String(left));
  dateLabel.setAttribute("y", "117");
  dateLabel.setAttribute("class", "solve-trend-axis");
  dateLabel.textContent = new Date(trend.records[0].date).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  svg.appendChild(dateLabel);
  const finalLabel = document.createElementNS(namespace, "text");
  finalLabel.setAttribute("x", String(right));
  finalLabel.setAttribute("y", "117");
  finalLabel.setAttribute("text-anchor", "end");
  finalLabel.setAttribute("class", "solve-trend-axis");
  finalLabel.textContent = new Date(latest.date).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  svg.appendChild(finalLabel);
  host.appendChild(svg);

  const best = trend.bestMs === null ? "—" : formatTime(trend.bestMs);
  const average = trend.averageMs === null ? "—" : formatTime(trend.averageMs);
  const shownText = range === "all" && trend.total > trend.records.length
    ? `showing latest ${trend.records.length} of ${trend.total}`
    : `${trend.records.length} shown`;
  summary.textContent = `${shownText} · ${trend.dnfCount} DNF · best ${best} · avg ${average}`;
}

function downloadTextFile(filename, contents, mimeType) {
  const blob = new Blob([contents], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportProgressBackup() {
  try {
    const backup = createProgressBackup(saved());
    const date = new Date().toISOString().slice(0, 10);
    downloadTextFile(`cubeverse-progress-${date}.json`, backup, "application/json;charset=utf-8");
    toast("Progress backup exported.");
  } catch (error) {
    toast("Could not export progress: " + (error.message || "backup error."));
  }
}

function exportSolveCsv() {
  const solves = (Array.isArray(saved().solves) ? saved().solves : [])
    .filter((solve) => solve && solve.puzzle === state.selected);
  if (!solves.length) return toast("There are no solves to export for this puzzle yet.");
  const rows = [
    ["date", "puzzle", "time_ms", "penalty_ms", "inspection_ms", "dnf", "session_id"],
    ...solves.map((solve) => [
      solve.date || "",
      solve.puzzle || state.selected,
      solve.dnf ? "" : String(solve.ms ?? ""),
      String(solve.penaltyMs || 0),
      String(solve.inspectionMs || 0),
      solve.dnf ? "true" : "false",
      solve.sessionId || "",
    ]),
  ];
  const csv = rows.map((row) => row.map((value) =>
    '"' + String(value).replace(/"/g, '""') + '"'
  ).join(",")).join("\r\n");
  downloadTextFile(`cubeverse-${state.selected}-solves.csv`, csv, "text/csv;charset=utf-8");
  toast("Solve history exported as CSV.");
}

async function importProgressBackup(file) {
  if (!file) return;
  try {
    if (file.size > 5_000_000) throw new RangeError("This backup is too large to import (5 MB maximum).");
    const imported = parseProgressBackup(await file.text());
    const merged = mergeProgress(saved(), imported);
    saveProgress(merged.progress);
    toast(`Backup merged: +${merged.addedLessons} lessons, +${merged.addedSolves} solves.`);
  } catch (error) {
    toast("Could not import backup: " + (error.message || "invalid backup."));
  }
}

function renderTimerStats() {
  const solves = saved().solves.filter((solve) => solve && solve.puzzle === state.selected);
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
  renderSolveTrend(solves);
  renderSolveSessions();
}

function sessionAverage(solves) {
  const timed = solves.filter((solve) => !solve.dnf && Number.isFinite(solve.ms))
    .map((solve) => solve.ms + (Number(solve.penaltyMs) || 0));
  return {
    timedCount: timed.length,
    dnfCount: solves.filter((solve) => solve.dnf).length,
    averageMs: timed.length ? Math.round(timed.reduce((sum, value) => sum + value, 0) / timed.length) : null,
  };
}

function renderSolveSessions() {
  const data = saved();
  const host = $("session-current");
  const history = $("session-history");
  if (!host || !history) return;
  host.replaceChildren();
  history.replaceChildren();

  const active = data.sessions.find((session) =>
    session.id === data.activeSessionId && session.status === "active" && session.puzzle === state.selected
  );
  if (active) {
    const solves = data.solves.filter((solve) => solve.sessionId === active.id);
    const stats = sessionAverage(solves);
    const progress = Math.min(100, Math.round(solves.length / active.targetSolves * 100));
    const heading = document.createElement("strong");
    heading.className = "session-current-name";
    heading.textContent = active.name;
    const count = document.createElement("span");
    count.className = "session-count";
    count.textContent = solves.length + " / " + active.targetSolves + " solves";
    const bar = document.createElement("div");
    bar.className = "session-progress-track";
    const fill = document.createElement("span");
    fill.style.width = progress + "%";
    bar.appendChild(fill);
    const details = document.createElement("p");
    details.className = "session-stats";
    const averageTargetStatus = active.targetAverageMs === null || stats.averageMs === null
      ? ""
      : stats.averageMs <= active.targetAverageMs ? " · target met" : " · target to beat";
    details.textContent = "Mean " + (stats.averageMs === null ? "—" : formatTime(stats.averageMs)) +
      (active.targetAverageMs === null ? "" : " · target " + formatTime(active.targetAverageMs)) +
      averageTargetStatus + " · " + stats.dnfCount + " DNF";
    const pause = document.createElement("button");
    pause.type = "button";
    pause.className = "btn small quiet";
    pause.id = "session-pause";
    pause.textContent = "Pause session";
    host.append(heading, count, bar, details, pause);
  } else {
    const empty = document.createElement("p");
    empty.className = "session-empty";
    empty.textContent = data.activeSessionId
      ? "Your active session belongs to another puzzle. Resume a session for this puzzle or create a new one."
      : "No active session for this puzzle. Create one below to track a focused practice block.";
    host.appendChild(empty);
  }

  const past = data.sessions.filter((session) =>
    session.puzzle === state.selected && session.id !== active?.id
  ).slice().reverse().slice(0, 6);
  if (!past.length) {
    const empty = document.createElement("p");
    empty.className = "session-history-empty";
    empty.textContent = "Previous sessions will appear here.";
    history.appendChild(empty);
    return;
  }
  for (const session of past) {
    const solves = data.solves.filter((solve) => solve.sessionId === session.id);
    const stats = sessionAverage(solves);
    const row = document.createElement("div");
    row.className = "session-history-row";
    const copy = document.createElement("div");
    copy.className = "session-history-copy";
    const name = document.createElement("strong");
    name.textContent = session.name;
    const meta = document.createElement("small");
    meta.textContent = solves.length + "/" + session.targetSolves + " solves · " +
      (stats.averageMs === null ? "no timed average" : "mean " + formatTime(stats.averageMs)) +
      (session.status === "completed" ? " · completed" : " · paused");
    copy.append(name, meta);
    row.appendChild(copy);
    if (session.status === "paused") {
      const resume = document.createElement("button");
      resume.type = "button";
      resume.className = "btn small quiet";
      resume.dataset.resumeSession = session.id;
      resume.textContent = "Resume";
      row.appendChild(resume);
    }
    history.appendChild(row);
  }
}

function createSolveSession() {
  const name = $("session-name").value.trim();
  const targetSolves = Number($("session-target-solves").value);
  const averageText = $("session-target-average").value.trim();
  const averageSeconds = averageText === "" ? null : Number(averageText);
  if (!name) {
    toast("Give this practice session a name.");
    $("session-name").focus();
    return;
  }
  if (!Number.isInteger(targetSolves) || targetSolves < 1 || targetSolves > 500) {
    toast("Choose a valid solve-count target.");
    return;
  }
  if (averageSeconds !== null &&
      (!Number.isFinite(averageSeconds) || averageSeconds < 1 || averageSeconds > 3600)) {
    toast("Average target must be between 1 and 3600 seconds.");
    $("session-target-average").focus();
    return;
  }
  const data = saved();
  const sessions = data.sessions.map((session) =>
    session.status === "active" ? { ...session, status: "paused" } : session
  );
  const id = "s-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const session = {
    id,
    name: name.slice(0, 64),
    puzzle: state.selected,
    targetSolves,
    targetAverageMs: averageSeconds === null ? null : Math.round(averageSeconds * 1000),
    createdAt: new Date().toISOString(),
    status: "active",
    completedAt: null,
  };
  sessions.push(session);
  saveProgress({ sessions, activeSessionId: id });
  $("session-name").value = "";
  toast('Started "' + session.name + '".');
}

function pauseSolveSession() {
  const data = saved();
  const sessions = data.sessions.map((session) =>
    session.id === data.activeSessionId && session.status === "active"
      ? { ...session, status: "paused" }
      : session
  );
  saveProgress({ sessions, activeSessionId: null });
  toast("Practice session paused.");
}

function resumeSolveSession(id) {
  const data = saved();
  const selected = data.sessions.find((session) =>
    session.id === id && session.puzzle === state.selected && session.status === "paused"
  );
  if (!selected) return;
  const sessions = data.sessions.map((session) => {
    if (session.status !== "active") return session;
    return { ...session, status: "paused" };
  }).map((session) => session.id === selected.id ? { ...session, status: "active" } : session);
  saveProgress({ sessions, activeSessionId: selected.id });
  toast('Resumed "' + selected.name + '".');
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
    '</span><span class="puzzle-type">' + puzzle.family + (puzzle.loadError ? " · renderer unavailable" : puzzle.status === "preview" ? " · 3D preview" : "") + '</span></span><i class="status-dot ' +
    (puzzle.loadError ? "error" : puzzle.status === "ready" ? "" : puzzle.status === "preview" ? "preview" : "planned") + '"></i></button>'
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
    (puzzle.loadError ? "Renderer unavailable · retry in studio" : puzzle.status === "ready" ? "Interactive 3D engine" : puzzle.status === "preview" ? "3D preview · move engine in progress" : "Coming in a future phase") + '</small></button>'
  ).join("");
  document.querySelectorAll("[data-library-puzzle]").forEach((button) => {
    button.addEventListener("click", () => {
      selectPuzzle(button.dataset.libraryPuzzle);
      window.scrollTo({ top: $("studio").offsetTop - 12, behavior: "smooth" });
    });
  });
}

function isLessonComplete(trackId, index) {
  const completed = Array.isArray(saved().completed) ? saved().completed : [];
  return completed.some((entry) =>
    entry && typeof entry === "object" && entry.track === trackId && entry.index === index
  ) || (trackId === "3x" && completed.includes(index));
}

function renderLessonSteps(trackId = state.activeLessonPuzzle || "3x", index = state.activeLessonStep || 0) {
  const track = lessonsForPuzzle(trackId);
  const lesson = track.lessons[state.activeLesson];
  const steps = lesson?.[5] || [];
  const safeIndex = Math.max(0, Math.min(steps.length - 1, index));
  state.activeLessonStep = safeIndex;
  $("lesson-steps").innerHTML = steps.map((step, stepIndex) =>
    '<li class="' + (stepIndex === safeIndex ? "active" : "") +
    '" data-lesson-step="' + stepIndex + '" aria-current="' +
    (stepIndex === safeIndex ? "step" : "false") + '">' + step + '</li>'
  ).join("");
  $("lesson-step-count").textContent = "STEP " + (safeIndex + 1) + " / " + steps.length;
  $("lesson-step-back").disabled = safeIndex === 0;
  $("lesson-step-next").disabled = safeIndex >= steps.length - 1;
  $("lesson-step-next").textContent = safeIndex >= steps.length - 1 ? "Steps complete" : "Next step";
  const algorithm = lesson?.[2] || "";
  const genericSequences = ["", "—", "(0,0)"];
  $("lesson-load-trainer").disabled = genericSequences.includes(algorithm);
  $("lesson-load-trainer").textContent = genericSequences.includes(algorithm)
    ? "No algorithm for this lesson"
    : "Load sequence into Trainer";
}

function renderLessons() {
  const trackId = state.activeLessonPuzzle || "3x";
  const track = lessonsForPuzzle(trackId);
  $("academy-title").textContent = track.title;
  $("academy-description").textContent = track.description;
  $("academy-count").textContent = track.lessons.length + " LESSONS";
  $("academy-puzzle").textContent = (puzzles.find((p) => p.id === trackId)?.name || "3×3 Cube").toUpperCase();
  $("academy-track").value = trackId;
  $("lesson-list").innerHTML = track.lessons.map((lesson, index) =>
    '<div class="lesson"><span class="lesson-num">' + String(index + 1).padStart(2, "0") +
    '</span><span><strong>' + lesson[0] + '</strong><small>' + lesson[1] + '</small></span>' +
    '<button data-lesson="' + index + '">' + (isLessonComplete(trackId, index) ? "✓ Done" : "Open") + '</button></div>'
  ).join("");
  document.querySelectorAll("[data-lesson]").forEach((button) => {
    button.addEventListener("click", () => showLesson(Number(button.dataset.lesson), trackId));
  });
  showLesson(Math.min(state.activeLesson, track.lessons.length - 1), trackId);
}

function showLesson(index, trackId = state.activeLessonPuzzle || "3x") {
  const track = lessonsForPuzzle(trackId);
  if (!Number.isInteger(index) || index < 0 || index >= track.lessons.length) return;
  state.activeLesson = index;
  state.activeLessonPuzzle = trackId;
  state.activeLessonStep = 0;
  const lesson = track.lessons[index];
  $("lesson-heading").textContent = "Lesson " + (index + 1) + " of " + track.lessons.length;
  $("lesson-name").textContent = lesson[0];
  $("lesson-description").textContent = lesson[3];
  $("lesson-objective").textContent = lesson[4];
  $("lesson-alg").textContent = lesson[2];
  $("lesson-notation").textContent = track.notation;
  state.activeLessonStep = 0;
  renderLessonSteps(trackId, 0);
  const complete = isLessonComplete(trackId, index);
  $("lesson-complete").textContent = complete ? "Completed ✓" : "Mark complete ✓";
  $("lesson-complete").disabled = complete;
  const puzzleName = puzzles.find((p) => p.id === trackId)?.name || "3×3 Cube";
  $("lesson-practice").textContent = "Open " + puzzleName + " in studio";
}

function openLessonPuzzle() {
  const trackId = state.activeLessonPuzzle || "3x";
  const lesson = lessonsForPuzzle(trackId).lessons[state.activeLesson];
  const puzzle = puzzles.find((candidate) => candidate.id === trackId);
  if (!puzzle || puzzle.status !== "ready") {
    toast("The selected lesson puzzle does not have a ready engine yet.");
    return;
  }
  selectPuzzle(puzzle.id);
  window.scrollTo({ top: $("studio").offsetTop - 12, behavior: "smooth" });
  $("alg-input").value = "";
  const genericSequences = ["—", "/", "UR", "UR3+", "U45", "U45 E30 D90"];
  if (lesson[2] && !genericSequences.includes(lesson[2]) &&
      puzzle.engine !== "clock" && puzzle.engine !== "ghost" && trackId !== "megaminx") {
    $("alg-input").value = lesson[2];
    $("trainer-alg-input").value = lesson[2];
    toast("Lesson sequence loaded. Review its notation, then load it into the step-by-step trainer when ready.");
  } else {
    toast("Puzzle opened. Follow the lesson objective and use its native controls.");
  }
}

function moveLessonStep(delta) {
  const track = lessonsForPuzzle(state.activeLessonPuzzle || "3x");
  const lesson = track.lessons[state.activeLesson];
  if (!lesson) return;
  const next = Math.max(0, Math.min(lesson[5].length - 1, state.activeLessonStep + delta));
  renderLessonSteps(state.activeLessonPuzzle, next);
}

async function openLessonTrainer() {
  const trackId = state.activeLessonPuzzle || "3x";
  const lesson = lessonsForPuzzle(trackId).lessons[state.activeLesson];
  const puzzle = puzzles.find((candidate) => candidate.id === trackId);
  const algorithm = lesson?.[2] || "";
  if (!puzzle || !algorithm || ["—", "(0,0)"].includes(algorithm)) {
    toast("This lesson is about puzzle observation and has no trainer sequence.");
    return;
  }
  if (puzzle.status !== "ready") {
    toast("This puzzle does not have a ready practice engine yet.");
    return;
  }
  if (state.selected !== trackId) selectPuzzle(trackId);
  const revision = state.playerRevision;
  $("trainer-alg-input").value = algorithm;
  $("algorithm-trainer").scrollIntoView({ behavior: "smooth", block: "center" });
  // A renderer instance is created before its first visible frame is verified.
  // Wait for the explicit readiness flag, not merely state.player/state.cubeRenderer.
  let ready = isViewerReady() && Boolean(state.player || state.cubeRenderer);
  for (let frame = 0; !ready && frame < 1500; frame += 1) {
    if (revision !== state.playerRevision || state.selected !== trackId) return;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    ready = isViewerReady() && Boolean(state.player || state.cubeRenderer);
  }
  if (!ready) {
    toast("The puzzle engine did not become ready. Retry after checking the viewer.");
    return;
  }
  await loadAlgorithmTrainer();
}

function completeActiveLesson() {
  const trackId = state.activeLessonPuzzle || "3x";
  const index = state.activeLesson;
  if (isLessonComplete(trackId, index)) return;
  const data = saved();
  const completed = Array.isArray(data.completed) ? data.completed.slice() : [];
  completed.push({ track: trackId, index, date: new Date().toISOString() });
  saveProgress({ completed });
  renderLessons();
  showLesson(index, trackId);
  toast("Lesson progress saved on this device.");
}

function loadViewerModule() {
  if (!viewerModulePromise) {
    viewerModulePromise = withTimeout(() => import(CUBING_CDN + "twisty"), ENGINE_MODULE_TIMEOUT_MS, "cubing.js viewer module").then((module) => {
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
    algModulePromise = withTimeout(() => import(CUBING_CDN + "alg"), ENGINE_MODULE_TIMEOUT_MS, "cubing.js algorithm module").then((module) => {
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
    scrambleModulePromise = withTimeout(() => import(CUBING_CDN + "scramble"), ENGINE_MODULE_TIMEOUT_MS, "cubing.js scramble module").then((module) => {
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
    shapeModEngineModulePromise = withTimeout(() => import("./shape-mod-engine.js"), ENGINE_MODULE_TIMEOUT_MS, "Shape-mod renderer module").then((module) => {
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
    babyFTOEngineModulePromise = withTimeout(() => import("./baby-fto-engine.js"), ENGINE_MODULE_TIMEOUT_MS, "Baby FTO renderer module").then((module) => {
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
    rediEngineModulePromise = withTimeout(() => import("./redi-engine.js"), ENGINE_MODULE_TIMEOUT_MS, "Redi Cube renderer module").then((module) => {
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
    clockEngineModulePromise = withTimeout(() => import("./clock-engine.js"), ENGINE_MODULE_TIMEOUT_MS, "Clock renderer module").then((module) => {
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
    square1EngineModulePromise = withTimeout(() => import("./square1-engine.js"), ENGINE_MODULE_TIMEOUT_MS, "Square-1 renderer module").then((module) => {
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
    ghostCubeEngineModulePromise = withTimeout(() => import("./ghost-cube-engine.js"), ENGINE_MODULE_TIMEOUT_MS, "Ghost Cube renderer module").then((module) => {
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
  const enabled = Boolean(ready && isViewerReady() && hasEngine && puzzle.status === "ready");
  const scrambleSupported = puzzle.category === "cube" ||
    puzzle.engine === "mirror" || puzzle.engine === "cuboid" ||
    puzzle.engine === "ghost" || puzzle.engine === "square1" ||
    puzzle.engine === "clock" || puzzle.engine === "redi" ||
    ["loopover", "tri_quad", "melindas"].includes(puzzle.id) || Boolean(puzzle.event);
  $("scramble-btn").disabled = !enabled || !scrambleSupported;
  $("solve-btn").disabled = !enabled || state.history.length === 0 || state.solutionApplied;
  $("reset-btn").disabled = !enabled;
  $("apply-alg").disabled = !enabled;
  $("alg-input").disabled = !enabled;
  $("copy-scramble").disabled = !enabled || state.history.length === 0;
  $("trainer-load").disabled = !enabled;
  renderAlgorithmTrainer();
}

function showViewerError(puzzle, error, revision) {
  if (revision !== state.playerRevision) return;
  puzzle.loadError = error?.message || "Unknown renderer error";
  try { state.cubeRenderer?.dispose(); } catch { /* Preserve the original renderer error. */ }
  state.player?.remove();
  state.player = null;
  state.cubeRenderer = null;
  $("viewer-host").dataset.rendererReady = "false";
  $("viewer-host").setAttribute("aria-busy", "false");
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
  renderCatalog();
  renderLibrary();
  $("retry-viewer").addEventListener("click", () => {
    puzzle.loadError = null;
    viewerModulePromise = null;
    cubeEngineModulePromise = null;
    renderCatalog();
    renderLibrary();
    selectPuzzle(puzzle.id);
  });
  updatePuzzleControls(false);
}

function loadCubeEngineModule() {
  if (!cubeEngineModulePromise) {
    cubeEngineModulePromise = withTimeout(() => import("./cube-engine.js"), ENGINE_MODULE_TIMEOUT_MS, "NxN/cuboid renderer module").then((module) => {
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

async function waitForThreeRendererFrame(renderer, puzzle, revision, timeoutMs = 6_000) {
  const webglRenderer = renderer?.renderer;
  const canvas = webglRenderer?.domElement;
  if (!webglRenderer || !canvas || typeof webglRenderer.getContext !== "function") {
    throw new Error(puzzle.name + " did not provide a Three.js WebGL renderer.");
  }
  const deadline = performance.now() + timeoutMs;
  let lastCanvasError = null;
  while (performance.now() < deadline) {
    if (revision !== state.playerRevision) return null;
    const context = webglRenderer.getContext();
    if (!context || context.isContextLost()) {
      throw new Error(puzzle.name + " WebGL context is unavailable or was lost.");
    }
    if (canvas.width > 100 && canvas.height > 100 && Number(webglRenderer.info?.render?.calls || 0) > 0) {
      try {
        const pixels = new Uint8Array(canvas.width * canvas.height * 4);
        context.readPixels(0, 0, canvas.width, canvas.height, context.RGBA, context.UNSIGNED_BYTE, pixels);
        let visiblePixels = 0;
        const colourBuckets = new Set();
        for (let offset = 0; offset < pixels.length; offset += 16) {
          const red = pixels[offset], green = pixels[offset + 1], blue = pixels[offset + 2];
          if (Math.max(red, green, blue) > 90) visiblePixels += 1;
          colourBuckets.add(Math.floor(red / 24) + ":" + Math.floor(green / 24) + ":" + Math.floor(blue / 24));
        }
        if (visiblePixels >= 100 && colourBuckets.size >= 5) {
          return {
            kind: "webgl-frame",
            width: canvas.width,
            height: canvas.height,
            renderCalls: webglRenderer.info.render.calls,
            visiblePixels,
            colourBuckets: colourBuckets.size,
          };
        }
        lastCanvasError = new Error("WebGL frame was mostly blank or flat (" + visiblePixels + " visible samples, " + colourBuckets.size + " colour buckets).");
      } catch (error) {
        lastCanvasError = error;
      }
    }
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  throw new Error(puzzle.name + " did not produce a visible WebGL frame within " + timeoutMs + " ms. " +
    (lastCanvasError?.message || "No multi-colour pixel output was detected."));
}

async function inspectTwistyImage(dataUrl) {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight) {
    throw new Error("Renderer screenshot decoded without image dimensions.");
  }
  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = 320;
  sampleCanvas.height = 240;
  const context = sampleCanvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0, sampleCanvas.width, sampleCanvas.height);
  const pixels = context.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height).data;
  let visiblePixels = 0;
  const colourBuckets = new Set();
  // Sample the central part of the frame, away from viewer labels and outer controls.
  for (let y = 36; y < 204; y += 3) {
    for (let x = 48; x < 272; x += 3) {
      const offset = (y * sampleCanvas.width + x) * 4;
      const red = pixels[offset], green = pixels[offset + 1], blue = pixels[offset + 2];
      if (Math.max(red, green, blue) > 65) visiblePixels += 1;
      colourBuckets.add(Math.floor(red / 24) + ":" + Math.floor(green / 24) + ":" + Math.floor(blue / 24));
    }
  }
  return {
    width: image.naturalWidth,
    height: image.naturalHeight,
    visiblePixels,
    colourBuckets: colourBuckets.size,
  };
}

function prepareTwistyPlayerLayout(player) {
  // TwistyPlayer's shadow-root grid does not size itself from the host's
  // external height alone. Give its public content wrapper an explicit size
  // so Twisty3DVantage and its canvases get a real interactive viewport.
  player.style.width = "100%";
  player.style.height = "100%";
  player.style.minHeight = "100%";
  player.style.display = "block";
  player.style.flex = "1 1 auto";
  if (player.contentWrapper?.style) {
    player.contentWrapper.style.width = "100%";
    player.contentWrapper.style.height = "100%";
    player.contentWrapper.style.minWidth = "0";
    player.contentWrapper.style.minHeight = "0";
  }
}

async function waitForTwistyRender(player, revision, timeoutMs = 25_000) {
  if (!player || typeof player.getBoundingClientRect !== "function") {
    throw new TypeError("A cubing.js player element is required for renderer readiness.");
  }
  const deadline = performance.now() + timeoutMs;
  let lastCanvasError = null;
  let lastScreenshotError = null;
  let lastVantageError = null;
  let nextScreenshotAt = 0;
  while (performance.now() < deadline) {
    if (revision !== state.playerRevision || !player.isConnected) return null;
    const rect = player.getBoundingClientRect();
    const hasLayout = rect.width >= 200 && rect.height >= 180;
    let vantageBounds = [];
    let currentVantages = [];
    let currentCanvases = [];
    let hasInteractiveVantage = false;
    if (hasLayout && typeof player.experimentalCurrentVantages === "function") {
      try {
        currentVantages = Array.from(await player.experimentalCurrentVantages());
        vantageBounds = currentVantages.map((vantage) => {
          const vantageRect = vantage.getBoundingClientRect();
          return {
            width: Math.round(vantageRect.width),
            height: Math.round(vantageRect.height),
          };
        });
        hasInteractiveVantage = vantageBounds.some((vantage) =>
          vantage.width >= 200 && vantage.height >= 120
        );
        if (!hasInteractiveVantage) {
          lastVantageError = new Error("3D vantages have no usable viewport: " + JSON.stringify(vantageBounds));
        }
      } catch (error) {
        lastVantageError = error;
      }
    }
    if (hasLayout && hasInteractiveVantage && typeof player.experimentalCurrentCanvases === "function") {
      try {
        currentCanvases = Array.from(await player.experimentalCurrentCanvases());
        const rendered = currentCanvases.find((canvas) => canvas.width > 100 && canvas.height > 100);
        if (rendered) {
          const visual = await inspectTwistyImage(rendered.toDataURL("image/png"));
          if (visual.visiblePixels >= 100 && visual.colourBuckets >= 5) {
            let cameraCoordinates = null;
            try {
              cameraCoordinates = await player.experimentalModel?.twistySceneModel?.orbitCoordinates?.get?.();
            } catch { /* Keep the matching default camera orientation. */ }
            return { kind: "canvas", ...visual, vantages: currentVantages, cameraCoordinates };
          }
          lastCanvasError = new Error("Canvas frame is blank or lacks puzzle colour detail (" +
            visual.visiblePixels + " visible samples, " + visual.colourBuckets + " colour buckets).");
        }
      } catch (error) {
        lastCanvasError = error;
      }
    }
    // Canvas enumeration is experimental and is absent on some valid renderer paths.
    // The documented screenshot API is the fallback that verifies actual rendered pixels.
    if (hasLayout && hasInteractiveVantage && typeof player.experimentalScreenshot === "function" && performance.now() >= nextScreenshotAt) {
      nextScreenshotAt = performance.now() + 500;
      try {
        const screenshot = await player.experimentalScreenshot({ width: 480, height: 320 });
        if (typeof screenshot === "string" && screenshot.startsWith("data:image/") && screenshot.length > 2_000) {
          const visual = await inspectTwistyImage(screenshot);
          if (visual.visiblePixels >= 100 && visual.colourBuckets >= 5) {
            let cameraCoordinates = null;
            try {
              cameraCoordinates = await player.experimentalModel?.twistySceneModel?.orbitCoordinates?.get?.();
            } catch { /* Keep the matching default camera orientation. */ }
            return { kind: "screenshot", screenshotLength: screenshot.length, ...visual, vantages: currentVantages, cameraCoordinates };
          }
          lastScreenshotError = new Error("Screenshot contains no clear puzzle image (" +
            visual.visiblePixels + " visible samples, " + visual.colourBuckets + " colour buckets).");
        }
      } catch (error) {
        lastScreenshotError = error;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const details = [
    "layout=" + Math.round(player.getBoundingClientRect().width) + "×" + Math.round(player.getBoundingClientRect().height),
    lastVantageError ? "3D viewport: " + lastVantageError.message : "3D viewport: unavailable",
    lastCanvasError ? "canvas API: " + lastCanvasError.message : "canvas API: no visible canvas reported",
    lastScreenshotError ? "screenshot API: " + lastScreenshotError.message : "screenshot API: no valid frame returned",
  ].join("; ");
  throw new Error("The " + timeoutMs + " ms renderer readiness check failed. " + details);
}

function loopoverSVGForPlayer(player) {
  const scene = player?.shadow?.querySelector("twisty-2d-scene-wrapper");
  const puzzle = scene?.shadow?.querySelector("twisty-2d-puzzle");
  const svg = puzzle?.contentWrapper?.querySelector("svg.svg-wrapper, .svg-wrapper svg") ||
    puzzle?.contentWrapper?.querySelector("svg");
  return { scene, puzzle, svg };
}

function attachLoopoverSVGControls(player, host, revision) {
  const { svg } = loopoverSVGForPlayer(player);
  if (!svg) throw new Error("Loopover SVG board was not available for tile gestures.");
  let activePointer = null;
  svg.style.touchAction = "none";
  svg.style.cursor = "grab";

  const tileAt = (clientX, clientY) => {
    const matrix = svg.getScreenCTM?.();
    if (!matrix) return null;
    const point = svg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const local = point.matrixTransform(matrix.inverse());
    const column = Math.floor(local.x / 100);
    const row = Math.floor(local.y / 100);
    if (row < 0 || row >= 5 || column < 0 || column >= 5) return null;
    return row * 5 + column;
  };
  host.dataset.loopoverRevisionAtAttach = String(revision);
  host.dataset.loopoverRevisionAtReady = String(state.playerRevision);
  const onPointerDown = (event) => {
    host.dataset.loopoverPointerEventSeen = "true";
    if (revision !== state.playerRevision) host.dataset.loopoverPointerRevisionMismatch = "true";
    if (revision !== state.playerRevision || (event.button !== 0 && event.pointerType === "mouse")) return;
    const tileIndex = tileAt(event.clientX, event.clientY);
    if (tileIndex === null) {
      host.dataset.loopoverPointerOutsideBoard = "true";
      return;
    }
    activePointer = {
      id: event.pointerId,
      tileIndex,
      x: event.clientX,
      y: event.clientY,
    };
    host.dataset.loopoverPointerDown = "true";
    host.dataset.loopoverPointerTile = String(tileIndex);
    try { host.setPointerCapture?.(event.pointerId); } catch { /* The bubbling pointerup remains available. */ }
    svg.style.cursor = "grabbing";
    event.preventDefault();
  };
  const finishPointer = (event, cancelled = false) => {
    if (!activePointer || activePointer.id !== event.pointerId) return;
    const gesture = activePointer;
    activePointer = null;
    try { host.releasePointerCapture?.(event.pointerId); } catch { /* Pointer may already be released. */ }
    svg.style.cursor = "grab";
    host.dataset.loopoverPointerUp = "true";
    if (cancelled || revision !== state.playerRevision) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const distance = horizontal ? Math.abs(dx) : Math.abs(dy);
    if (distance < 18) return;
    const row = Math.floor(gesture.tileIndex / 5);
    const column = gesture.tileIndex % 5;
    const move = horizontal
      ? (row + 1 === 1 ? "U" : String(row + 1) + "U") + (dx > 0 ? "'" : "")
      : (5 - column === 1 ? "R" : String(5 - column) + "R") + (dy > 0 ? "'" : "");
    host.dataset.loopoverLastDragMove = move;
    host.dataset.loopoverDragMoves = String(Number(host.dataset.loopoverDragMoves || 0) + 1);
    applyMove(move);
  };
  const onPointerUp = (event) => finishPointer(event, false);
  const onPointerCancel = (event) => finishPointer(event, true);
  host.addEventListener("pointerdown", onPointerDown, true);
  host.addEventListener("pointerup", onPointerUp, true);
  host.addEventListener("pointercancel", onPointerCancel, true);
  player._cubeverseDisposeLoopover = () => {
    activePointer = null;
    host.removeEventListener("pointerdown", onPointerDown, true);
    host.removeEventListener("pointerup", onPointerUp, true);
    host.removeEventListener("pointercancel", onPointerCancel, true);
  };
  return svg;
}

async function waitForTwisty2DRender(player, revision, timeoutMs = 20_000) {
  const minimumPieces = { loopover: 25, tri_quad: 83, melindas: 64 }[state.selected] || 1;
  let visualizationStrategy = null;
  try {
    visualizationStrategy = await player.experimentalModel?.visualizationStrategy?.get?.();
  } catch (error) {
    visualizationStrategy = "error: " + (error?.message || String(error));
  }
  const deadline = performance.now() + timeoutMs;
  let lastState = null;
  while (performance.now() < deadline) {
    if (revision !== state.playerRevision || !player.isConnected) return null;
    const playerRect = player.getBoundingClientRect();
    const { scene, puzzle, svg } = loopoverSVGForPlayer(player);
    const svgRect = svg?.getBoundingClientRect?.();
    const pieceElements = svg
      ? Array.from(svg.querySelectorAll("[id]")).filter((node) =>
          /-l\d+-o\d+$/.test(node.id)
        )
      : [];
    const renderedPieces = pieceElements.filter((node) =>
      Boolean(node.getAttribute("style")?.includes("url(#grad-"))
    ).length;
    const defs = svg?.querySelectorAll("defs").length || 0;
    lastState = {
      puzzle: state.selected,
      player: { width: Math.round(playerRect.width), height: Math.round(playerRect.height) },
      attributes: {
        puzzle: player.getAttribute("puzzle"),
        visualization: player.getAttribute("visualization"),
      },
      visualizationStrategy,
      shadowChildren: player.shadow ? Array.from(player.shadow.children).map((node) => node.tagName.toLowerCase()) : [],
      shadowMarkup: player.shadow?.innerHTML?.slice(0, 420) || "",
      scene: Boolean(scene),
      puzzleView: Boolean(puzzle),
      svg: svg ? { width: Math.round(svgRect.width), height: Math.round(svgRect.height) } : null,
      pieces: pieceElements.length,
      renderedPieces,
      defs,
    };
    if (playerRect.width >= 200 && playerRect.height >= 180 &&
        svgRect?.width >= 200 && svgRect?.height >= 180 &&
        pieceElements.length >= minimumPieces &&
        renderedPieces >= minimumPieces && defs >= 1) {
      return {
        kind: "svg",
        visiblePixels: pieceElements.length,
        colourBuckets: renderedPieces,
        board: lastState,
      };
    }
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  throw new Error("The " + timeoutMs + " ms " + state.selected + " SVG readiness check failed: " +
    JSON.stringify(lastState));
}

async function waitForTwisty2DViewportLayout(player, revision, timeoutMs = 4_000) {
  const minimumPieces = { loopover: 25, tri_quad: 83, melindas: 64 }[state.selected] || 1;
  const deadline = performance.now() + timeoutMs;
  let lastState = null;
  while (performance.now() < deadline) {
    if (revision !== state.playerRevision || !player.isConnected) return null;
    const playerRect = player.getBoundingClientRect();
    const wrapper = player.contentWrapper;
    const panelHidden = Boolean(wrapper?.classList.contains("controls-none"));
    const { scene, puzzle, svg } = loopoverSVGForPlayer(player);
    const sceneRect = scene?.getBoundingClientRect?.();
    const puzzleRect = puzzle?.getBoundingClientRect?.();
    const svgRect = svg?.getBoundingClientRect?.();
    const fullHeight = playerRect.height >= 180 && sceneRect?.height >= playerRect.height * 0.9 &&
      puzzleRect?.height >= playerRect.height * 0.9 && svgRect?.height >= playerRect.height * 0.85;
    const pieceCount = svg ? Array.from(svg.querySelectorAll("[id]"))
      .filter((node) => /-l\d+-o\d+$/.test(node.id)).length : 0;
    const hasPuzzleSVG = pieceCount >= minimumPieces;
    lastState = {
      puzzle: state.selected,
      panelHidden,
      player: { width: Math.round(playerRect.width), height: Math.round(playerRect.height) },
      scene: sceneRect ? { width: Math.round(sceneRect.width), height: Math.round(sceneRect.height) } : null,
      puzzleView: puzzleRect ? { width: Math.round(puzzleRect.width), height: Math.round(puzzleRect.height) } : null,
      svg: svgRect ? { width: Math.round(svgRect.width), height: Math.round(svgRect.height) } : null,
      pieceCount,
      hasPuzzleSVG,
    };
    if (panelHidden && fullHeight && hasPuzzleSVG) return lastState;
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  throw new Error(state.selected + " SVG did not expand to the full-stage 2D viewport: " + JSON.stringify(lastState));
}

async function waitForTwistyViewportLayout(player, revision, timeoutMs = 4_000) {
  const deadline = performance.now() + timeoutMs;
  let lastState = null;
  while (performance.now() < deadline) {
    if (revision !== state.playerRevision || !player.isConnected) return null;
    const playerRect = player.getBoundingClientRect();
    const wrapper = player.contentWrapper;
    const panelHidden = Boolean(wrapper?.classList.contains("controls-none"));
    let vantages = [];
    let vantageBounds = [];
    let canvasBounds = [];
    try {
      vantages = typeof player.experimentalCurrentVantages === "function"
        ? Array.from(await player.experimentalCurrentVantages())
        : [];
      vantageBounds = vantages.map((vantage) => {
        const rect = vantage.getBoundingClientRect();
        return { width: Math.round(rect.width), height: Math.round(rect.height) };
      });
      const canvases = typeof player.experimentalCurrentCanvases === "function"
        ? await player.experimentalCurrentCanvases()
        : [];
      canvasBounds = Array.from(canvases).map((canvas) => {
        const rect = canvas.getBoundingClientRect();
        return {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          backingWidth: canvas.width,
          backingHeight: canvas.height,
        };
      }).filter((rect) => rect.width > 100 && rect.height > 100);
    } catch {
      // The player may be between visualization teardown and setup.
    }
    const fullViewport = playerRect.width >= 200 && playerRect.height >= 180 &&
      vantageBounds.length === 1 &&
      vantageBounds[0].width >= playerRect.width * 0.9 &&
      vantageBounds[0].height >= playerRect.height * 0.9 &&
      (!canvasBounds.length || (
        canvasBounds.length === 1 &&
        canvasBounds[0].width >= playerRect.width * 0.9 &&
        canvasBounds[0].height >= playerRect.height * 0.9
      ));
    lastState = {
      panelHidden,
      modelControlPanel: await player.experimentalModel.controlPanel.get(),
      player: { width: Math.round(playerRect.width), height: Math.round(playerRect.height) },
      vantageBounds,
      canvasBounds,
    };
    if (panelHidden && fullViewport) return lastState;
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }
  throw new Error("cubing.js control-panel removal did not expand its 3D canvas to the full stage: " +
    JSON.stringify(lastState));
}

async function makePlayer(puzzle, revision) {
  const host = $("viewer-host");
  host.setAttribute("aria-busy", "true");
  host.innerHTML = '<div class="viewer-empty viewer-loading" role="status" aria-live="polite">' +
    '<span class="viewer-spinner" aria-hidden="true"></span><h3>Loading ' +
    puzzle.name + '</h3><p>Preparing the model, controls and first rendered frame…</p>' +
    '<span class="viewer-loading-caption">INITIALISING INTERACTIVE VIEW</span></div>';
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
        onStateChange: (status) => {
          if (revision === state.playerRevision && state.selected === puzzle.id) {
            if (Array.isArray(status?.algorithm)) {
              const tokens = [...status.algorithm];
              if (tokens.join(" ") !== state.history.join(" ")) {
                state.history = tokens;
                state.solutionApplied = false;
                updateHistory();
              }
            }
            renderMovePad(puzzle);
          }
        },
      });
      if (revision !== state.playerRevision) {
        renderer.dispose();
        return;
      }
      host.dataset.rendererReady = "false";
      const renderResult = await waitForTwistyRender(renderer.player, revision);
      if (revision !== state.playerRevision) {
        renderer.dispose();
        return;
      }
      if (!renderResult) throw new Error("Baby FTO renderer was superseded before becoming visible.");
      host.dataset.rendererOutputKind = renderResult.kind;
      host.dataset.rendererVisiblePixels = String(renderResult.visiblePixels);
      host.dataset.rendererColourBuckets = String(renderResult.colourBuckets);
      renderer.player.controlPanel = "none";
      const babyViewport = await waitForTwistyViewportLayout(renderer.player, revision);
      if (revision !== state.playerRevision) {
        renderer.dispose();
        return;
      }
      if (!babyViewport) throw new Error("Baby FTO full-stage viewport was superseded before readiness.");
      host.dataset.rendererViewport = JSON.stringify(babyViewport);
      attachTwistyPlayerMouseOrbit(
        renderer.player,
        host,
        (tokens) => {
          if (revision === state.playerRevision && state.selected === puzzle.id) {
            renderer.setAlgorithm(tokens);
          }
        },
        renderResult,
      );
      host.dataset.viewerControlPanel = "none";
      host.dataset.mouseTurnMode = "cubing.js-press-bridge";
      host.dataset.rendererReady = "true";
      host.setAttribute("aria-busy", "false");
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
        onMove: applyMove,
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
      host.dataset.rendererReady = "false";
      const output = await waitForThreeRendererFrame(renderer, puzzle, revision);
      if (revision !== state.playerRevision) return;
      if (!output) return;
      host.dataset.rendererOutputKind = output.kind;
      host.dataset.rendererReady = "true";
      host.setAttribute("aria-busy", "false");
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
      host.dataset.rendererReady = "false";
      const output = await waitForThreeRendererFrame(renderer, puzzle, revision);
      if (revision !== state.playerRevision) return;
      if (!output) return;
      host.dataset.rendererOutputKind = output.kind;
      host.dataset.rendererReady = "true";
      host.setAttribute("aria-busy", "false");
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
        onMove: applyMove,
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
      host.dataset.rendererReady = "false";
      const output = await waitForThreeRendererFrame(renderer, puzzle, revision);
      if (revision !== state.playerRevision) return;
      if (!output) return;
      host.dataset.rendererOutputKind = output.kind;
      host.dataset.rendererReady = "true";
      host.setAttribute("aria-busy", "false");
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
        onMove: applyMove,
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
      host.dataset.rendererReady = "false";
      const output = await waitForThreeRendererFrame(renderer, puzzle, revision);
      if (revision !== state.playerRevision) return;
      if (!output) return;
      host.dataset.rendererOutputKind = output.kind;
      host.dataset.rendererReady = "true";
      host.setAttribute("aria-busy", "false");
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
      const renderer = new module.ShapeModRenderer(host, puzzle.id, { onMove: applyMove });
      if (revision !== state.playerRevision) {
        renderer.dispose();
        return;
      }
      state.cubeRenderer = renderer;
      state.player = null;
      host.dataset.rendererReady = "false";
      const output = await waitForThreeRendererFrame(renderer, puzzle, revision);
      if (revision !== state.playerRevision) return;
      if (!output) return;
      host.dataset.rendererOutputKind = output.kind;
      host.dataset.rendererReady = "true";
      host.setAttribute("aria-busy", "false");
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
        renderer = new module.CuboidRenderer(host, puzzle.dimensions, { onMove: applyMove });
      } else if (puzzle.engine === "mirror") {
        renderer = new module.CubeRenderer(host, 3, { variant: "mirror", onMove: applyMove });
      } else if (puzzle.engine === "shape-preview") {
        renderer = new module.CubeRenderer(host, 3, { variant: puzzle.id, previewOnly: true, onMove: applyMove });
      } else {
        const size = Number.parseInt(puzzle.id, 10);
        renderer = new module.CubeRenderer(host, size, { onMove: applyMove });
      }
      if (revision !== state.playerRevision) {
        renderer.dispose();
        return;
      }
      state.cubeRenderer = renderer;
      state.player = null;
      host.dataset.rendererReady = "false";
      const output = await waitForThreeRendererFrame(renderer, puzzle, revision);
      if (revision !== state.playerRevision) return;
      if (!output) return;
      host.dataset.rendererOutputKind = output.kind;
      host.dataset.rendererReady = "true";
      host.setAttribute("aria-busy", "false");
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
        ...(puzzle.experimentalPuzzleDescription
          ? { experimentalPuzzleDescription: puzzle.experimentalPuzzleDescription }
          : { puzzle: puzzle.viewer }),
        alg: "",
        visualization: puzzle.visualization || (puzzle.id === "loopover" ? "2D" : "3D"),
        hintFacelets: "none",
        backView: "none",
        background: "none",
        controlPanel: "bottom-row",
        experimentalDragInput: "none",
        experimentalMovePressInput: "none",
        viewerLink: "none",
      });
      prepareTwistyPlayerLayout(player);
      host.replaceChildren(player);
      state.player = player;
      const isTwoDimensional = puzzle.id === "loopover" || puzzle.visualization === "2D";
      const renderResult = isTwoDimensional
        ? await waitForTwisty2DRender(player, revision)
        : await waitForTwistyRender(player, revision);
      if (revision !== state.playerRevision) {
        player.remove();
        return;
      }
      if (!renderResult) return;
      // Initialise the renderer with the default panel, then remove that panel.
      // Some cubing.js builds fail to create the WebGL viewport if "none" is
      // supplied during construction, even though the live setter is supported.
      player.controlPanel = "none";
      const fullViewport = isTwoDimensional
        ? await waitForTwisty2DViewportLayout(player, revision)
        : await waitForTwistyViewportLayout(player, revision);
      if (revision !== state.playerRevision) {
        player.remove();
        return;
      }
      if (!fullViewport) throw new Error("The cubing.js player did not expand to the full-stage viewport.");
      host.dataset.rendererViewport = JSON.stringify(fullViewport);
      if (puzzle.id === "loopover") {
        const loopoverSVG = attachLoopoverSVGControls(player, host, revision);
        host.dataset.loopoverSVGTileCount = String(loopoverSVG.querySelectorAll('use[id^="SQUARES-l"]').length);
      } else if (!isTwoDimensional) {
        attachTwistyPlayerMouseOrbit(player, host, null, renderResult);
      }
      host.dataset.rendererReady = "true";
      host.setAttribute("aria-busy", "false");
      host.dataset.renderer = "cubing.js";
      host.dataset.rendererOutputKind = renderResult.kind;
      host.dataset.rendererVisiblePixels = String(renderResult.visiblePixels);
      host.dataset.rendererColourBuckets = String(renderResult.colourBuckets);
      host.dataset.puzzleId = puzzle.viewer || puzzle.id;
      host.dataset.viewerControlPanel = "none";
      host.dataset.mouseTurnMode = isTwoDimensional ? "cubing.js-2d-controls" : "cubing.js-press-bridge";
      $("engine-tag").textContent = isTwoDimensional ? "● 2D PUZZLE READY" : "● 3D MODEL READY";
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
  if (state.trainer.timeline) clearAlgorithmTrainer();
  state.selected = id;
  puzzle.loadError = null;
  $("trainer-alg-input").value = "";
  if (id !== "3x") state.pendingLessonAlgorithm = null;
  state.playerRevision += 1;
  const revision = state.playerRevision;
  if (state.cubeRenderer) {
    state.cubeRenderer.player?._cubeverseDisposeInteraction?.();
    state.cubeRenderer.dispose();
  }
  if (state.player) {
    state.player._cubeverseDisposeInteraction?.();
    state.player._cubeverseDisposeLoopover?.();
    state.player.remove();
  }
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
  $("viewer-host").dataset.interactionMode = state.interactionMode;
  $("viewer-host").setAttribute("aria-busy", String(puzzle.status === "ready" || puzzle.status === "preview"));
  delete $("viewer-host").dataset.rendererReady;
  delete $("viewer-host").dataset.renderer;
  delete $("viewer-host").dataset.puzzleId;
  delete $("viewer-host").dataset.viewerControlPanel;
  delete $("viewer-host").dataset.mouseTurnMode;
  delete $("viewer-host").dataset.rendererOutputKind;
  renderCatalog();
  renderTimerStats();
  renderLessons();
  updatePuzzleControls(false);
  renderInteractionCoach();

  if (puzzle.status === "ready" || puzzle.status === "preview") {
    makePlayer(puzzle, revision);
  } else {
    $("viewer-host").innerHTML = '<div class="viewer-empty" role="status"><div class="cube-icon">' + puzzle.glyph +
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
    $("move-grid").querySelectorAll("[data-move]").forEach((button) => {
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
    $("move-grid").querySelectorAll("[data-move]").forEach((button) => {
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
    $("move-grid").querySelectorAll("[data-move]").forEach((button) => {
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
    $("move-grid").querySelectorAll("[data-move]").forEach((button) => {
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
    $("move-grid").querySelectorAll("[data-move]").forEach((button) => {
      button.addEventListener("click", () => applyMove(button.dataset.move));
    });
    return;
  }

  if (state.player && puzzle.viewer) {
    if (puzzle.id === "loopover") {
      const rowLayers = ["U", "2U", "3U", "4U", "5U"];
      const columnLayers = ["R", "2R", "3R", "4R", "5R"];
      const renderLayers = (layers) => layers.flatMap((move) => [move, move + "'"])
        .map((move) => '<button class="move-key" data-move="' + move + '">' + move + '</button>').join("");
      $("move-grid").innerHTML =
        '<div class="poly-move-status tag">LOOPOVER · 5×5 CYCLIC ROWS AND COLUMNS' +
        '<small>Shift one complete row or column by one tile. The move wraps at the opposite edge. Local scrambles are practice sequences, not random-state scrambles.</small></div>' +
        '<div class="move-pad-section"><div class="move-pad-section-title">Rows · top to bottom</div>' +
        '<div class="poly-move-buttons">' + renderLayers(rowLayers) + '</div></div>' +
        '<div class="move-pad-section"><div class="move-pad-section-title">Columns · right to left</div>' +
        '<div class="poly-move-buttons">' + renderLayers(columnLayers) + '</div></div>';
      $("move-grid").querySelectorAll("[data-move]").forEach((button) => {
        button.addEventListener("click", () => applyMove(button.dataset.move));
      });
      return;
    }
    if (puzzle.id === "melindas") {
      const renderGroup = (title, moves) =>
        '<div class="move-pad-section"><div class="move-pad-section-title">' + title + '</div>' +
        '<div class="poly-move-buttons">' + moves.map((move) =>
          '<button class="move-key" data-move="' + move + '">' + move + '</button>'
        ).join("") + '</div></div>';
      const outer = ["Rx", "Rx'", "Ry", "Ry'", "Rz", "Rz'", "Lx", "Lx'", "Ly", "Ly'", "Lz", "Lz'"];
      const middle = ["Mx", "Mx'", "My", "My'", "Mz", "Mz'"];
      const gyro = ["Ox", "Ox'", "Oy", "Oy'", "Oz", "Oz'"];
      const long = ["U2", "D2", "F2", "B2"];
      $("move-grid").innerHTML =
        '<div class="poly-move-status tag">MELINDA\'S 2×2×2×2 · FOUR-DIMENSIONAL MOVE SET' +
        '<small>Outer face turns, central axial turns, gyro turns and long 180° cell turns. The 3D model is a projection of the 4D state.</small></div>' +
        renderGroup("Outer 90° face turns", outer) +
        renderGroup("Central axial turns", middle) +
        renderGroup("Gyro turns", gyro) +
        renderGroup("Long 180° cell turns", long);
      $("move-grid").querySelectorAll("[data-move]").forEach((button) => {
        button.addEventListener("click", () => applyMove(button.dataset.move));
      });
      return;
    }
    const moveSets = {
      pyraminx: ["U", "U'", "L", "L'", "R", "R'", "B", "B'", "u", "u'", "l", "l'", "r", "r'", "b", "b'"],
      megaminx: ["R++", "R--", "D++", "D--", "U", "U'"],
      kilominx: ["R++", "R--", "D++", "D--", "U", "U'"],
      gigaminx: ["R++", "R--", "D++", "D--", "U", "U'"],
      skewb: ["R", "R'", "L", "L'", "U", "U'", "B", "B'"],
      fto: ["U", "U'", "D", "D'", "L", "L'", "BR", "BR'", "F", "F'", "B", "B'", "R", "R'", "BL", "BL'"],
      mastertetraminx: ["U", "U'", "L", "L'", "R", "R'", "B", "B'", "u", "u'", "l", "l'", "r", "r'", "b", "b'"],
      tri_quad: ["U", "U'", "R", "R'"],
    };
    const moves = moveSets[puzzle.id];
    if (moves) {
      const note = puzzle.id === "pyraminx"
        ? "Uppercase turns rotate puzzle faces; lowercase turns rotate the four tips."
        : ["megaminx", "kilominx", "gigaminx"].includes(puzzle.id)
          ? "R++ / R-- and D++ / D-- turn pentagonal layers; U / U' adjusts the top."
          : puzzle.id === "fto"
            ? "Eight face axes · clockwise and inverse turns. Drag a face to turn it."
            : puzzle.id === "mastertetraminx"
              ? "Tetrahedral face layers and their inner turns · uppercase and lowercase moves are distinct."
              : puzzle.id === "tri_quad"
                ? "Two linked generators move the corners, edges and centre orbits together."
                : "Four corner-turning axes · clockwise and inverse turns.";
      $("move-grid").innerHTML =
        '<div class="poly-move-status tag">' + puzzle.name.toUpperCase() +
        '<small>' + note + '</small></div>' +
        '<div class="poly-move-buttons">' + moves.map((move) =>
          '<button class="move-key" data-move="' + move + '">' + move + '</button>'
        ).join("") + '</div>';
      $("move-grid").querySelectorAll("[data-move]").forEach((button) => {
        button.addEventListener("click", () => applyMove(button.dataset.move));
      });
    } else {
      $("move-grid").innerHTML =
        '<div class="tag">Use the puzzle viewer drag controls or enter a valid algorithm above.</div>';
    }
    return;
  }
  if (puzzle.status === "preview") {
    $("move-grid").innerHTML = '<div class="tag">3D shape preview only · exact cuts and legal turns are in development.</div>';
    return;
  }

  if (puzzle.category === "cube" || puzzle.engine === "mirror" || puzzle.engine === "shape-mod") {
    const size = puzzle.engine === "mirror" || puzzle.engine === "shape-mod" ? 3 : Number.parseInt(puzzle.id, 10);
    const faces = ["U", "D", "R", "L", "F", "B"];
    const outerMoves = faces.flatMap((face) => [face, face + "'", face + "2"]);
    const variantNote = puzzle.engine === "mirror"
      ? "MIRROR CUBE · Shape and dimensions identify pieces; notation follows a 3×3."
      : puzzle.id === "axis"
        ? "AXIS CUBE · 3×3 layers in a body-diagonal cut frame."
        : puzzle.id === "windmill"
          ? "WINDMILL CUBE · 3×3 turns through a 26.565° tilted grid."
          : puzzle.id === "fisher"
            ? "FISHER CUBE · 3×3 turns through a 45° rotated cut grid."
            : puzzle.category === "cube"
              ? size + "×" + size + "×" + size + " · Outer turns, arbitrary inner slices and wide turns."
              : "3×3 SHAPE MOD · Outer, inner-slice and wide-layer turns.";
    let html = '<div class="cube-move-status tag">' + variantNote +
      '<small>Drag a sticker to turn its layer. Drag empty space or hold Shift while dragging to orbit. Scroll to zoom.</small></div>' +
      '<div class="move-pad-section"><div class="move-pad-section-title">Outer face turns</div>' +
      '<div class="cube-outer-moves">' + outerMoves.map((move) =>
        '<button class="move-key" data-move="' + move + '">' + move + '</button>'
      ).join("") + '</div></div>';
    if (size > 2) {
      const faceOptions = faces.map((face) =>
        '<option value="' + face + '">' + face + '</option>'
      ).join("");
      const layerOptions = Array.from({ length: size - 2 }, (_, index) => index + 2);
      html += '<div class="move-pad-toolbox">' +
        '<div class="move-pad-section-title">Inner slice · one layer only</div>' +
        '<label>Face <select id="inner-face">' + faceOptions + '</select></label>' +
        '<label>Depth <select id="inner-depth">' + layerOptions.map((depth) =>
          '<option value="' + depth + '">' + depth + ' from face</option>'
        ).join("") + '</select></label>' +
        '<div class="move-pad-actions">' +
        '<button class="btn small" data-layer-action="inner" data-turn="cw">Turn</button>' +
        '<button class="btn small" data-layer-action="inner" data-turn="ccw">Inverse</button>' +
        '<button class="btn small" data-layer-action="inner" data-turn="half">180°</button>' +
        '</div>' +
        '<div class="move-pad-section-title">Wide turn · selected layer plus all layers outward</div>' +
        '<label>Face <select id="wide-face">' + faceOptions + '</select></label>' +
        '<label>Width <select id="wide-width">' + layerOptions.map((width) =>
          '<option value="' + width + '">' + width + ' layers</option>'
        ).join("") + '</select></label>' +
        '<div class="move-pad-actions">' +
        '<button class="btn small" data-layer-action="wide" data-turn="cw">Turn</button>' +
        '<button class="btn small" data-layer-action="wide" data-turn="ccw">Inverse</button>' +
        '<button class="btn small" data-layer-action="wide" data-turn="half">180°</button>' +
        '</div></div>';
      if (size % 2 === 1) {
        html += '<div class="move-pad-section"><div class="move-pad-section-title">Central slices</div><div class="cube-outer-moves">' +
          ["M", "M'", "M2", "E", "E'", "E2", "S", "S'", "S2"].map((move) =>
            '<button class="move-key" data-move="' + move + '">' + move + '</button>'
          ).join("") + '</div></div>';
      }
    } else {
      html += '<div class="tag">2×2 has no internal slice layers.</div>';
    }
    $("move-grid").innerHTML = html;
    $("move-grid").querySelectorAll("[data-move]").forEach((button) => {
      button.addEventListener("click", () => applyMove(button.dataset.move));
    });
    $("move-grid").querySelectorAll("[data-layer-action]").forEach((button) => {
      button.addEventListener("click", () => {
        const kind = button.dataset.layerAction;
        const suffix = button.dataset.turn === "ccw" ? "'" : button.dataset.turn === "half" ? "2" : "";
        const face = $(kind === "inner" ? "inner-face" : "wide-face").value;
        const depth = Number($(kind === "inner" ? "inner-depth" : "wide-width").value);
        const token = kind === "inner"
          ? String(depth) + face + suffix
          : String(depth) + face + "w" + suffix;
        applyMove(token);
      });
    });
    return;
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
    $("move-grid").innerHTML = '<div class="cuboid-move-status tag">' + puzzle.name +
      '<small>Only turns that preserve the rectangular cross-section are enabled.</small></div>' +
      '<div class="cube-outer-moves">' + moves.map((move) =>
        '<button class="move-key" data-move="' + move + '">' + move + '</button>'
      ).join("") + '</div>';
  } else {
    $("move-grid").innerHTML = '<div class="tag">Use the puzzle-specific controls or enter a valid algorithm above.</div>';
    return;
  }
  $("move-grid").querySelectorAll("[data-move]").forEach((button) => {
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


function stopAlgorithmTrainerPlayback() {
  if (state.trainer.timer !== null) clearTimeout(state.trainer.timer);
  state.trainer.timer = null;
  state.trainer.playing = false;
}

function describeTrainerMove(move, index, total) {
  if (!move) return "Load an algorithm to begin guided practice.";
  const match = /^(\d+)?([URFDLBMESxyzurfdlb])([wW]?)(2|')?$/.exec(move);
  if (!match) return "Apply " + move + " and inspect how the selected puzzle responds.";
  const depth = match[1] ? match[1] + "-layer " : "";
  const wide = match[3] ? " wide turn" : " turn";
  const direction = match[4] === "2" ? "half-turn" : match[4] === "'" ? "counter-clockwise" : "clockwise";
  const face = match[2].toUpperCase();
  const layer = depth + ("MESxyz".includes(face) ? "middle slice" : face + " face layer");
  return "Step " + index + " of " + total + ": make a " + direction + " " + layer + wide + ". Notice which pieces travel together, then compare the silhouette with the previous step.";
}

function renderAlgorithmTrainer() {
  const view = getAlgorithmTimelineState(state.trainer.timeline);
  const ready = isViewerReady() && Boolean(state.player || state.cubeRenderer) && currentPuzzle().status === "ready";
  $("trainer-position").textContent = view.total ? view.index + " / " + view.total : "0 / 0";
  $("trainer-progress-fill").style.width = view.percentage + "%";
  $("trainer-current").textContent = view.currentMove || "—";
  $("trainer-next-move").textContent = view.nextMove || (view.complete ? "Complete" : "—");
  $("trainer-explanation").textContent = !view.total
    ? "Load a move sequence to explore it one turn at a time."
    : view.complete ? "Algorithm complete. Rewind, replay, or load another sequence."
    : describeTrainerMove(view.nextMove, view.index + 1, view.total);
  $("trainer-seek").max = String(Math.max(1, view.total));
  $("trainer-seek").value = String(view.index);
  $("trainer-seek").disabled = !view.total;
  $("trainer-back").disabled = !ready || !view.total || view.index === 0;
  $("trainer-next").disabled = !ready || !view.total || view.complete;
  $("trainer-play").disabled = !ready || !view.total;
  $("trainer-reset").disabled = !ready || !view.total;
  $("trainer-play").textContent = state.trainer.playing ? "Pause" : view.complete ? "Replay" : "Play";
  $("trainer-repeat").checked = state.trainer.repeat;
  $("trainer-speed").value = String(state.trainer.speedMs);
}

function clearAlgorithmTrainer() {
  stopAlgorithmTrainerPlayback();
  state.trainer.timeline = null;
  renderAlgorithmTrainer();
}

function applyAlgorithmTrainerPosition(index, { pause = true } = {}) {
  if (!state.trainer.timeline || !isViewerReady() || (!state.player && !state.cubeRenderer)) return;
  if (pause) stopAlgorithmTrainerPlayback();
  state.trainer.timeline = seekAlgorithmTimeline(state.trainer.timeline, index);
  const view = getAlgorithmTimelineState(state.trainer.timeline);
  state.history = [...view.prefix];
  state.solutionApplied = false;
  if (state.cubeRenderer) state.cubeRenderer.setAlgorithm(view.prefix);
  else state.player.alg = view.prefix.join(" ");
  updateHistory();
  renderAlgorithmTrainer();
}

function stepAlgorithmTrainer(direction) {
  if (!state.trainer.timeline) return;
  const next = stepAlgorithmTimeline(state.trainer.timeline, direction);
  applyAlgorithmTrainerPosition(next.index);
}

async function loadAlgorithmTrainer() {
  const source = $("trainer-alg-input").value.trim();
  if (!source) return toast("Enter an algorithm before loading the trainer.");
  if (!isViewerReady() || (!state.player && !state.cubeRenderer)) return toast("Wait for the puzzle model to finish loading before starting the trainer.");
  const revision = state.playerRevision;
  try {
    let tokens;
    if (state.cubeRenderer) {
      tokens = state.cubeRenderer.parseAlgorithm(source);
    } else {
      const module = await loadAlgModule();
      if (revision !== state.playerRevision || !state.player) return;
      const parsed = new module.Alg(source);
      const expanded = typeof parsed.expand === "function" ? parsed.expand().toString() : parsed.toString();
      tokens = expanded.trim().split(/\s+/).filter(Boolean);
    }
    if (revision !== state.playerRevision || (!state.player && !state.cubeRenderer)) return;
    state.trainer.timeline = createAlgorithmTimeline(tokens);
    stopAlgorithmTrainerPlayback();
    applyAlgorithmTrainerPosition(0, { pause: false });
    toast("Algorithm loaded. Step through each move or press Play.");
  } catch (error) {
    toast("Could not load this algorithm: " + (error.message || "check the puzzle notation."));
  }
}

function algorithmTrainerTick() {
  state.trainer.timer = null;
  if (!state.trainer.playing || !state.trainer.timeline) return;
  const view = getAlgorithmTimelineState(state.trainer.timeline);
  if (view.complete) {
    if (state.trainer.repeat) {
      applyAlgorithmTrainerPosition(0, { pause: false });
    } else {
      stopAlgorithmTrainerPlayback();
      renderAlgorithmTrainer();
      return;
    }
  } else {
    applyAlgorithmTrainerPosition(view.index + 1, { pause: false });
  }
  if (state.trainer.playing) state.trainer.timer = setTimeout(algorithmTrainerTick, state.trainer.speedMs);
}

function toggleAlgorithmTrainerPlayback() {
  if (!state.trainer.timeline || (!state.player && !state.cubeRenderer)) return;
  if (state.trainer.playing) {
    stopAlgorithmTrainerPlayback();
    renderAlgorithmTrainer();
    return;
  }
  if (getAlgorithmTimelineState(state.trainer.timeline).complete) {
    applyAlgorithmTrainerPosition(0, { pause: false });
  }
  state.trainer.playing = true;
  renderAlgorithmTrainer();
  state.trainer.timer = setTimeout(algorithmTrainerTick, state.trainer.speedMs);
}

function formatAlgorithmBreakdown(analysis) {
  return analysis.breakdown.map((move) => {
    const number = String(move.index).padStart(2, "0");
    return number + "  " + move.token.padEnd(6, " ") + move.layer +
      " · " + move.direction + " · " + move.kind;
  }).join("\n");
}

function updateAnalysisMetrics(prefix, analysis) {
  const values = {
    moves: analysis.moveCount,
    qtm: analysis.qtm,
    layers: analysis.layerTurns,
    rotations: analysis.rotations,
    wide: analysis.wideTurns,
    slices: analysis.sliceTurns,
  };
  for (const [key, value] of Object.entries(values)) {
    const element = document.getElementById("analysis-" + prefix + "-" + key);
    if (element) element.textContent = String(value);
  }
  const frequency = ["R", "U", "F", "L", "D", "B"]
    .map((face) => face + " " + analysis.faceCounts[face])
    .join("  ·  ");
  document.getElementById("analysis-" + prefix + "-frequency").textContent = frequency;
  document.getElementById("analysis-" + prefix + "-breakdown").textContent =
    formatAlgorithmBreakdown(analysis);
}

function renderAlgorithmAnalysis() {
  const firstInput = document.getElementById("analysis-alg-a").value;
  const secondInput = document.getElementById("analysis-alg-b").value;
  const feedback = document.getElementById("analysis-feedback");
  try {
    const comparison = compareAlgorithmAnalyses(firstInput, secondInput);
    updateAnalysisMetrics("a", comparison.first);
    updateAnalysisMetrics("b", comparison.second);
    const delta = comparison.delta;
    const differences = [
      ["Move tokens", delta.moves],
      ["Quarter-turn cost", delta.qtm],
      ["Layer turns", delta.layerTurns],
    ];
    feedback.textContent = differences.map(([label, value]) =>
      label + ": " + (value === 0 ? "equal" : "B " + (value > 0 ? "uses " + value + " more" : "uses " + Math.abs(value) + " fewer"))
    ).join("  ·  ") + ". Counts are syntactic; this comparison does not claim the sequences are equivalent.";
    feedback.classList.remove("error");
    document.getElementById("analysis-results").hidden = false;
  } catch (error) {
    feedback.textContent = error.message || "Could not analyse these algorithms.";
    feedback.classList.add("error");
    document.getElementById("analysis-results").hidden = true;
  }
}

function loadAnalysedAlgorithmInTrainer(which) {
  const source = document.getElementById("analysis-alg-" + which).value.trim();
  if (!source) return;
  document.getElementById("trainer-alg-input").value = source;
  document.getElementById("algorithm-trainer").scrollIntoView({ behavior: "smooth", block: "center" });
  loadAlgorithmTrainer();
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
  renderAlgorithmTrainer();
}

function applyMove(move, options = {}) {
  if (state.trainer.timeline) clearAlgorithmTrainer();
  const puzzle = currentPuzzle();
  if (puzzle.status !== "ready" || !isViewerReady() || (!state.cubeRenderer && !state.player)) return;
  try {
    if (state.cubeRenderer) {
      if (!options.rendererHandled) state.cubeRenderer.applyMove(move);
      if (puzzle.engine === "baby-fto") {
        // BabyFTORenderer publishes its full algorithm synchronously while
        // applyMove runs. Reuse that canonical state instead of appending the
        // same move to history a second time.
        state.history = [...state.cubeRenderer.getStatus().algorithm];
      } else {
        state.history.push(move);
      }
    } else {
      state.player.alg = [...state.history, move].join(" ");
      state.history.push(move);
    }
    state.solutionApplied = false;
    updateHistory();
    if (["ghost", "square1", "clock", "redi", "baby-fto"].includes(puzzle.engine)) renderMovePad(puzzle);
    if (!(puzzle.engine === "clock" && move === "y2")) state.sessionMoves += 1;
    renderProgress();
  } catch (error) {
    toast("Move not supported for this puzzle: " + error.message);
  }
}

async function scramble() {
  if (state.trainer.timeline) clearAlgorithmTrainer();
  const puzzle = currentPuzzle();
  const scrambleSupported = puzzle.category === "cube" ||
    puzzle.engine === "mirror" || puzzle.engine === "cuboid" ||
    puzzle.engine === "ghost" || puzzle.engine === "square1" ||
    puzzle.engine === "clock" || puzzle.engine === "redi" ||
    ["loopover", "tri_quad", "melindas"].includes(puzzle.id) || Boolean(puzzle.event);
  if (!isViewerReady() || (!state.cubeRenderer && !state.player) || puzzle.status !== "ready" || !scrambleSupported) return;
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
      } else if (puzzle.engine === "baby-fto") {
        tokens = state.cubeRenderer.generateScramble(12);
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
          : puzzle.engine === "baby-fto"
            ? "Baby FTO practice scramble generated (local preliminary sequence)."
          : puzzle.event
            ? "Random-state scramble generated."
            : "Local move scramble generated. This is not an official random-state scramble.");
    } else {
      let scrambleText;
      let isLocalPractice = false;
      if (["loopover", "tri_quad", "melindas"].includes(puzzle.id)) {
        const lengths = { loopover: 32, tri_quad: 24, melindas: 28 };
        const tokens = generatePuzzlePracticeScramble(puzzle.id, lengths[puzzle.id]);
        scrambleText = tokens.join(" ");
        state.history = tokens;
        isLocalPractice = true;
      } else {
        const module = await loadScrambleModule();
        if (revision !== state.playerRevision || !state.player) return;
        const algorithm = await module.randomScrambleForEvent(puzzle.event);
        if (revision !== state.playerRevision || !state.player) return;
        scrambleText = algorithm.toString();
        state.history = [scrambleText];
      }
      if (revision !== state.playerRevision || !state.player) return;
      state.solutionApplied = false;
      state.sessionMoves += countMoves(scrambleText);
      setAlgorithm(scrambleText);
      updateHistory();
      renderProgress();
      toast(isLocalPractice
        ? "Local " + puzzle.name + " practice scramble generated. This is a move sequence, not a random-state scramble."
        : "Fresh " + puzzle.name + " random-state scramble ready.");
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
  if (state.trainer.timeline) clearAlgorithmTrainer();
  if (!isViewerReady() || (!state.player && !state.cubeRenderer) || state.history.length === 0 || state.solutionApplied) {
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
  if (state.trainer.timeline) clearAlgorithmTrainer();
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
  if (state.trainer.timeline) clearAlgorithmTrainer();
  if (!state.history.length || (!state.player && !state.cubeRenderer)) return;
  state.history.pop();
  state.solutionApplied = false;
  if (state.cubeRenderer) state.cubeRenderer.setAlgorithm(state.history);
  else setAlgorithm(state.history.join(" "));
  updateHistory();
  if (["ghost", "square1", "clock", "redi", "baby-fto"].includes(currentPuzzle().engine)) renderMovePad(currentPuzzle());
}

async function applyCustom() {
  if (state.trainer.timeline) clearAlgorithmTrainer();
  const text = $("alg-input").value.trim();
  if (!text || !isViewerReady() || (!state.player && !state.cubeRenderer)) return;
  const revision = state.playerRevision;

  if (state.cubeRenderer) {
    try {
      const tokens = state.cubeRenderer.parseAlgorithm(text);
      if (typeof state.cubeRenderer.applyAlgorithm === "function") {
        state.cubeRenderer.applyAlgorithm(tokens);
      } else {
        for (const token of tokens) state.cubeRenderer.applyMove(token);
      }
      state.history = currentPuzzle().engine === "baby-fto"
        ? [...state.cubeRenderer.getStatus().algorithm]
        : [...state.history, ...tokens];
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
  const solves = data.solves.slice();
  const sessions = data.sessions.slice();
  let activeSessionId = data.activeSessionId;
  const active = sessions.find((session) =>
    session.id === activeSessionId && session.status === "active" && session.puzzle === record.puzzle
  );
  const linkedRecord = active ? { ...record, sessionId: active.id } : record;
  solves.push(linkedRecord);

  let completedSessionName = null;
  if (active) {
    const attempts = solves.filter((solve) => solve.sessionId === active.id).length;
    if (attempts >= active.targetSolves) {
      const completedAt = new Date().toISOString();
      const index = sessions.findIndex((session) => session.id === active.id);
      sessions[index] = { ...active, status: "completed", completedAt };
      activeSessionId = null;
      completedSessionName = active.name;
    }
  }
  saveProgress({ solves, sessions, activeSessionId });
  if (completedSessionName) toast('Session "' + completedSessionName + '" reached its solve target.');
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
  if (typing || event.repeat || event.ctrlKey || event.metaKey) return;
  const key = event.key.toUpperCase();
  if (event.altKey && state.cubeRenderer && currentPuzzle().status === "ready" && "URFDLB".includes(key)) {
    const depth = Number($("inner-depth")?.value || 2);
    applyMove(String(depth) + key + (event.shiftKey ? "'" : ""));
    event.preventDefault();
    return;
  }
  if ((state.cubeRenderer || state.player) && currentPuzzle().status === "ready" && "URFDLBMES".includes(key)) {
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

  try {
    const storedSensitivity = localStorage.getItem("cubeverse-camera-sensitivity");
    if (storedSensitivity !== null) {
      state.cameraSensitivity = normalizeCameraSensitivity(storedSensitivity);
    }
  } catch {
    // Defaults to neutral sensitivity when storage is unavailable.
  }
  setCameraSensitivity(state.cameraSensitivity, false);
  renderCatalog();
  renderLibrary();
  renderLessons();
  setInteractionMode(state.interactionMode);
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
  $("interaction-turn").addEventListener("click", () => setInteractionMode("turn"));
  $("interaction-orbit").addEventListener("click", () => setInteractionMode("orbit"));
  $("interaction-coach-turn").addEventListener("click", () => setInteractionMode("turn"));
  $("interaction-coach-orbit").addEventListener("click", () => setInteractionMode("orbit"));
  $("camera-sensitivity").addEventListener("input", (event) => {
    setCameraSensitivity(event.target.value);
  });
  $("scramble-btn").addEventListener("click", scramble);
  $("solve-btn").addEventListener("click", solve);
  $("reset-btn").addEventListener("click", resetCube);
  $("apply-alg").addEventListener("click", applyCustom);
  $("alg-input").addEventListener("keydown", (event) => {
    if (event.key === "Enter") applyCustom();
  });
  $("trainer-load").addEventListener("click", loadAlgorithmTrainer);
  $("trainer-alg-input").addEventListener("keydown", (event) => {
    if (event.key === "Enter") loadAlgorithmTrainer();
  });
  $("trainer-back").addEventListener("click", () => stepAlgorithmTrainer(-1));
  $("trainer-next").addEventListener("click", () => stepAlgorithmTrainer(1));
  $("trainer-play").addEventListener("click", toggleAlgorithmTrainerPlayback);
  $("trainer-reset").addEventListener("click", () => applyAlgorithmTrainerPosition(0));
  $("trainer-seek").addEventListener("input", (event) => applyAlgorithmTrainerPosition(Number(event.target.value)));
  $("trainer-speed").addEventListener("change", (event) => {
    state.trainer.speedMs = Number(event.target.value);
    if (state.trainer.playing) {
      if (state.trainer.timer !== null) clearTimeout(state.trainer.timer);
      state.trainer.timer = setTimeout(algorithmTrainerTick, state.trainer.speedMs);
    }
  });
  $("trainer-repeat").addEventListener("change", (event) => {
    state.trainer.repeat = event.target.checked;
    renderAlgorithmTrainer();
  });
  $("trainer-example").addEventListener("change", (event) => {
    if (event.target.value) $("trainer-alg-input").value = event.target.value;
  });
  $("analysis-compare").addEventListener("click", renderAlgorithmAnalysis);
  $("analysis-alg-a").addEventListener("keydown", (event) => {
    if (event.key === "Enter") renderAlgorithmAnalysis();
  });
  $("analysis-alg-b").addEventListener("keydown", (event) => {
    if (event.key === "Enter") renderAlgorithmAnalysis();
  });
  $("analysis-library").addEventListener("change", (event) => {
    if (event.target.value) {
      $("analysis-alg-a").value = event.target.value;
      renderAlgorithmAnalysis();
    }
  });
  $("analysis-use-a").addEventListener("click", () => loadAnalysedAlgorithmInTrainer("a"));
  $("analysis-use-b").addEventListener("click", () => loadAnalysedAlgorithmInTrainer("b"));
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
  $("trend-range").addEventListener("change", renderProgress);
  $("export-progress").addEventListener("click", exportProgressBackup);
  $("export-solves-csv").addEventListener("click", exportSolveCsv);
  $("import-progress").addEventListener("click", () => $("import-progress-file").click());
  $("import-progress-file").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    await importProgressBackup(file);
    event.target.value = "";
  });
  $("timer-start").addEventListener("click", timerAction);
  $("timer-reset").addEventListener("click", resetTimer);
  $("session-create").addEventListener("click", createSolveSession);
  $("session-name").addEventListener("keydown", (event) => {
    if (event.key === "Enter") createSolveSession();
  });
  $("session-current").addEventListener("click", (event) => {
    if (event.target.closest("#session-pause")) pauseSolveSession();
  });
  $("session-history").addEventListener("click", (event) => {
    const button = event.target.closest("[data-resume-session]");
    if (button) resumeSolveSession(button.dataset.resumeSession);
  });
  $("inspection-toggle").addEventListener("change", () => updateTimerButton());
  $("lesson-practice").addEventListener("click", openLessonPuzzle);
  $("lesson-step-back").addEventListener("click", () => moveLessonStep(-1));
  $("lesson-step-next").addEventListener("click", () => moveLessonStep(1));
  $("lesson-load-trainer").addEventListener("click", openLessonTrainer);
  $("lesson-complete").addEventListener("click", completeActiveLesson);
  $("academy-track").addEventListener("change", (event) => {
    const trackId = event.target.value;
    if (!lessonTracks[trackId]) return;
    state.activeLesson = 0;
    state.activeLessonPuzzle = trackId;
    renderLessons();
    renderProgress();
  });
  $("reset-view").addEventListener("click", () => {
    if (state.cubeRenderer) {
      state.cubeRenderer.resetView();
      toast("View reset.");
    } else if (state.player) {
      state.player._cubeverseStopOrbitInertia?.();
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
  renderAlgorithmAnalysis();
  window.addEventListener("keydown", handleKeyboard);
}

init();
