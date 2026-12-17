// Village REPAIRS, run by the loop planner (village_planner.js planGen) on the loaded village, after the links. Pure JS (no Bedrock imports):
// loop_marker.js writes the result in game, tools/village_sim.mjs and tests/run.mjs run the very same functions.
//
// Rope fit (flat world): the central tree hangs `elven_rope_hanging` from tree y 0 to its lower deck. Bedrock's
// `world_surface` start height counts from the TOP SOLID block, so with the old start height the lowest rope piece replaced the top block of the
// ground (a hole in the grass), and on uneven ground the rope is buried or ends in the air: the rope is 3 blocks from the trunk axis where the
// height was sampled. The fit reads the real ground and (a) turns buried rope pieces back into the terrain block in front of them, (b) hangs
// more pieces down to the ground. The face of the rope is derived from the wall it hangs on, never hard-coded (a piece can be rotated).
//
// Root flare: the balcony and lookout pillars are plus-shaped log columns that run down into the terrain. Where a pillar meets the
// REAL ground it gets 2-4 thin roots: from the first cell beside an arm of the pillar, 1-2 cells out, each a single mallorn log lying on the ground
// (block_face sideways), only into air, plants or water (a pillar in a lake is rooted on the bed and bare up to the surface). No wood mass: no root cell has more than 2 wood neighbours (the pillar not counted). The pillars are
// found from the loop markers (a balcony / lookout marker stands 3 / 4 cells from its pillar axis), no layer scan. Not verified in game.
//
// Forest floor (style guide 7.8): after the rope fit and the flares, planForestFloor lays a living floor on the REAL ground round every trunk: leaf litter and
// leaf carpets, ferns, golden ferns, elanor, niphredil, wildflowers, a few firefly bushes and small moss patches. Blobs (a jittered grid, nearest point wins)
// pick a theme each, so the floor reads as patches and drifts, not confetti; flowers lie near the trunk feet, litter and ferns farther out; the central tree
// (the one nearest the rope) gets the widest and densest disc. Pure and deterministic (hash of cell and village seed). Not verified in game.
import { hullOf, growRect, drive, layerCells, pace } from "./village_geom.js";
import { FENCE_IDS, LINKS, POST_IDS } from "./rail_mender_rules.js";
import { SPOT, spotAt } from "./flora_table.js";

export const ROPE_ID = "tel_lothlorien:elven_rope_hanging";
// rootReach / flareScan: the whole overworld height (-64..320), so a village on a hilltop still reaches the foot of the hill (a 48-block reach left a pillar hanging at the far edge of a hilltop village).
export const WORLD_HEIGHT = 384;
export const REPAIR = { maxHang: 24, minAbove: 2, scanChunk: 512, flareScan: WORLD_HEIGHT, flareStep: 1, PILLAR_LEAF_CLEAR: 4, PILLAR_BED_DROP: 6, rootReach: WORLD_HEIGHT, rootScan: 40 };
const LEAF_ID = "tel_lothlorien:mallorn_leaves";
const LOGS = new Set(["tel_lothlorien:mallorn_log", "tel_lothlorien:mallorn_wood"]);
const FACE_OF = { "1,0": "west", "-1,0": "east", "0,1": "north", "0,-1": "south" }; // wall offset from the piece -> rope face (the wall lies opposite)
const OFFSETS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const AIRS = new Set(["minecraft:air", "minecraft:cave_air", "minecraft:void_air"]);
const WET = (n) => n === "minecraft:water" || n === "minecraft:flowing_water" || n === "minecraft:lava" || n === "minecraft:flowing_lava" || /seagrass|kelp|bubble_column/.test(n ?? "");
const SOFT = /short_grass|tall_grass|fern|flower|tulip|poppy|dandelion|daisy|orchid|allium|bluet|cornflower|lily|bush|sapling|snow_layer|leaf_litter|petals|vine|mushroom|dead_bush|sweet_berry|azalea/;
const VILLAGE = /^tel_lothlorien:(mallorn_((heartwood_)?(planks|slab|fence|stairs|trapdoor)|log|wood|stripped_log|stripped_wood|leaves|golden_leaves)|elven_)/;
// What the rope fit writes in place of a buried rope piece; support_motion.js (ropeRemainder) lets the rope above such a cell hang.
export const TERRAIN = /^minecraft:(grass_block|dirt|coarse_dirt|podzol|rooted_dirt|mycelium|stone|sand|red_sand|gravel|moss_block|mud|clay|sandstone|red_sandstone|snow|dirt_path|deepslate|andesite|diorite|granite|terracotta|.*_terracotta)$/;
const isAir = (n) => AIRS.has(n) || /^minecraft:light_block_\d+$/.test(n ?? ""); // a hidden light block (village generator: lights, headroom shield) is air
const isPlant1 = (n) => n === "minecraft:short_grass" || n === "minecraft:fern" || n === "minecraft:tallgrass";

// ground(n): a block the rope may not occupy because it is the terrain (an undefined read is not ground: the caller errors out first)
export const isGround = (n) => n !== undefined && n !== null && !isAir(n) && !WET(n) && !SOFT.test(n) && !/leaves/.test(n) && !VILLAGE.test(n);

// Rope pieces of the layer y (the deck cell row) inside the rect. A generator, so the runtime job can yield: yields every REPAIR.scanChunk reads.
export function* findRopesGen(at, rect, y) {
  const cells = yield* layerCells(at, y, [ROPE_ID], rect);
  return cells.map(([x, z]) => ({ x, y, z }));
}

// The fit of the rope column that has `top` as its upper piece (in the deck layer). -> { blocks: [{ x, y, z, id, states }], buried, hung, face } | { error }
export function planRopeFit(at, top) {
  const wall = OFFSETS.filter(([a, b]) => LOGS.has(at(top.x + a, top.y, top.z + b)) && LOGS.has(at(top.x + a, top.y - 1, top.z + b)));
  const w = wall.find(([a, b]) => isAir(at(top.x - a, top.y, top.z - b))) ?? wall[0];
  if (!w) return { error: "no wall behind the rope" };
  const [wx, wz] = w, face = FACE_OF[`${wx},${wz}`], fx = -wx, fz = -wz; // front = beyond the rope
  let bottom = top.y;
  while (at(top.x, bottom - 1, top.z) === ROPE_ID) bottom--;
  const blocks = [], mark = (y, id, states = {}) => blocks.push({ x: top.x, y, z: top.z, id, states });
  let buried = 0, hung = 0;
  // buried: the piece stands where the terrain is (the cell in front of it is ground)
  while (bottom < top.y - REPAIR.minAbove) {
    const front = at(top.x + fx, bottom, top.z + fz);
    if (front === undefined) return { error: `unloaded cell at ${top.x + fx},${bottom},${top.z + fz}` };
    if (!isGround(front)) break;
    mark(bottom, TERRAIN.test(front) ? front : "minecraft:dirt");
    bottom++; buried++;
  }
  if (!buried) {
    // hanging: more pieces while the cell below is open and the wall carries them
    let y = bottom;
    while (hung < REPAIR.maxHang) {
      const below = at(top.x, y - 1, top.z), wallBelow = at(top.x + wx, y - 1, top.z + wz);
      if (below === undefined || wallBelow === undefined) return { error: `unloaded cell under the rope at ${top.x},${y - 1},${top.z}` };
      if (!(isAir(below) || isPlant1(below)) || isAir(wallBelow) || WET(wallBelow)) break;
      mark(y - 1, ROPE_ID, { "minecraft:cardinal_direction": face });
      y--; hung++;
    }
  }
  return { blocks, buried, hung, face, bottom };
}

// ---- root flare -----------------------------------------------------------------------------------------------------------------------
const isLog = (n) => LOGS.has(n), PLANK = /^tel_lothlorien:mallorn_(heartwood_)?planks$/;
const LAVA = (n) => /lava$/.test(n ?? "");
const freeForRoot = (n) => isAir(n) || SOFT.test(n ?? "") || (WET(n) && !LAVA(n));
// The pillar a loop marker belongs to: a plus of mallorn logs (centre + 4 arms, no diagonals: the village trunks are 3x3 or round) just under the deck,
// 3 (balcony), 4 or 5 (lookout, 9 / 11 wide) cells from the marker along an axis. m = [x, y, z] deck cell. -> { x, z, y } (y = the deck cell) or null.
export function findPillar(at, m) {
  const [mx, my, mz] = m, y = my - 1;
  for (const dist of [3, 4, 5]) for (const [dx, dz] of OFFSETS) {
    const x = mx + dx * dist, z = mz + dz * dist;
    if (!isLog(at(x, y, z)) || !OFFSETS.every(([a, b]) => isLog(at(x + a, y, z + b)))) continue;
    if ([[1, 1], [1, -1], [-1, 1], [-1, -1]].some(([a, b]) => isLog(at(x + a, y, z + b)))) continue;
    return { x, z, y: my };
  }
  return null;
}
// The pillars of the logs themselves, whatever the markers say (one lost marker left a pillar with its ivy in the water): a layer scan under the braces of the lowest
// decks (y), where a pillar is a plus without diagonals, followed up to the deck that ends it. skip: "x,z" columns left out. -> [{ x, z, y }], sorted by x, z
const PILLAR_RISE = 40;
export function* findPillarsGen(at, rect, y, skip = new Set()) {
  const out = [], logs = new Set(), cells = yield* layerCells(at, y, [...LOGS], rect), K = (x, z) => `${x},${z}`;
  for (const [x, z] of cells) logs.add(K(x, z));
  yield "pillarScan";
  for (const [x, z] of cells) {
    if (skip.has(K(x, z)) || !OFFSETS.every(([a, b]) => logs.has(K(x + a, z + b))) || [[1, 1], [1, -1], [-1, 1], [-1, -1]].some(([a, b]) => logs.has(K(x + a, z + b)))) continue;
    let top = y;
    while (top < y + PILLAR_RISE && isLog(at(x, top + 1, z))) top++;
    if (PLANK.test(at(x, top + 1, z) ?? "") && OFFSETS.every(([a, b]) => isLog(at(x + a, top, z + b)))) out.push({ x, z, y: top + 1 });
    yield "pillarScan";
  }
  return out;
}
// The first ground cell (isGround) of a column, scanning down from y0 through air, leaves and water: -> { y, water (the highest water cell on the way, or null) }
// | { error } (unloaded) | { none: true } (no ground within reach). The ivy is baked down below the ground: a leaf or twig shut in by ground is ground.
const buried = (at, x, y, z) => { const near = OFFSETS.map(([a, b]) => at(x + a, y, z + b)); return near.some(isGround) && !near.some((n) => isAir(n) || WET(n) || SOFT.test(n ?? "")); };
function* surfaceBelowGen(at, x, z, y0, due) {
  let water = null;
  for (let y = y0; y > y0 - REPAIR.flareScan; y--) {
    const n = at(x, y, z);
    if (due()) yield "flare";
    if (n === undefined) return { error: `unloaded cell at ${x},${y},${z}` };
    if (isGround(n) || ((n === LEAF_ID || isLog(n)) && buried(at, x, y, z))) return { y, water };
    if (water === null && WET(n) && !LAVA(n)) water = y;
  }
  return { none: true };
}
// A tiny deterministic hash for the choice of sides and lengths (the same village always gets the same roots)
const hash = (x, z, i) => { let h = (Math.imul(x, 73856093) ^ Math.imul(z, 19349663) ^ Math.imul(i + 1, 83492791)) >>> 0; h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0; return (h ^ (h >>> 15)) >>> 0; };

// The roots of one pillar, in water on the bed. -> { blocks: [{ x, y, z, id, states }], roots, x, z, ground, water (surface height or null) } | { error } | { skip: reason }
export const planFlare = (at, pillar) => drive(planFlareGen(at, pillar));
export function* planFlareGen(at, pillar) {
  const { x: cx, z: cz, y: deck } = pillar, due = pace(at);
  const sides = [];
  let water = null;
  for (let i = 0; i < 4; i++) {
    const [dx, dz] = OFFSETS[i], sx = cx + dx * 2, sz = cz + dz * 2;
    const g = yield* surfaceBelowGen(at, sx, sz, deck - 2, due);
    if (g.error) return { error: g.error };
    if (g.none) return { skip: "no ground under the pillar within reach" };
    if (g.water !== null) water = Math.max(water ?? g.water, g.water);
    sides.push({ dx, dz, sx, sz, ground: g.y });
  }
  for (const [dx, dz] of OFFSETS) { // ivy beside the pillar can hide the surface: read it outside the ivy too
    const g = yield* surfaceBelowGen(at, cx + dx * 4, cz + dz * 4, deck - 2, due);
    if (typeof g.water === "number") water = Math.max(water ?? g.water, g.water);
  }
  // a side whose ground is far from the others (a pit, a cliff, a carved cell) gets no root; the median ground height is the pillar's
  const sorted = sides.map((q) => q.ground).sort((a, b) => a - b);
  const med = sorted[Math.floor(sorted.length / 2)];
  sides.forEach((q, i) => { if (q && Math.abs(q.ground - med) > 2) sides[i] = null; });
  // the pillar must reach the ground: its centre column is a log from the highest side's surface down to its own ground (a side may lie lower: a bank)
  const ys = sides.filter(Boolean).map((q) => q.ground);
  const gMin = Math.min(...ys), gMax = Math.max(...ys);
  for (let y = gMax + 1; y >= gMin - 1; y--) {
    const n = at(cx, y, cz);
    if (isLog(n)) continue;
    if (isGround(n)) break;
    return { skip: `pillar ends above the ground (no log at ${cx},${y},${cz})`, ground: med, water };
  }
  // 2-4 sides, by hash; roots lie on the ground of their own column (first cell above it), 1 or 2 cells out
  const want = 2 + (hash(cx, cz, 0) % 3), order = [0, 1, 2, 3].sort((a, b) => hash(cx, cz, 1 + a) - hash(cx, cz, 1 + b));
  const blocks = [];
  let roots = 0;
  for (const i of order) {
    if (roots >= want) break;
    const s = sides[i];
    if (!s) continue;
    const y1 = s.ground + 1, c1 = at(s.sx, y1, s.sz);
    if (c1 === undefined) return { error: `unloaded cell at ${s.sx},${y1},${s.sz}` };
    if (isLog(c1)) { roots++; continue; } // already there (a second run)
    if (!freeForRoot(c1)) continue;
    const face = s.dx ? "east" : "south", put = (x, y, z) => blocks.push({ x, y, z, id: "tel_lothlorien:mallorn_log", states: LOG_FACE[face] ??= { "minecraft:block_face": face } });
    put(s.sx, y1, s.sz);
    if (hash(cx, cz, 9 + i) % 2) { // a second cell further out, on the ground of its own column when that is within a step of the first
      const tx = s.sx + s.dx, tz = s.sz + s.dz, g2 = yield* surfaceBelowGen(at, tx, tz, y1 + REPAIR.flareStep + 1, due);
      if (!g2.error && !g2.none && Math.abs(g2.y + 1 - y1) <= REPAIR.flareStep && freeForRoot(at(tx, g2.y + 1, tz))) put(tx, g2.y + 1, tz);
    }
    roots++;
  }
  return { blocks, roots, x: cx, z: cz, ground: med, water };
}

// Bare pillar foot ("the leaves shouldn't start at the ground level, like trees, 4 blocks or such"): the ivy is baked into the piece, which does
// not know the real ground, so the leaves of the pillar's own ring (cells within 3 of the pillar axis, i.e. 2 of its outer faces) from ground + 1 to ground +
// REPAIR.PILLAR_LEAF_CLEAR become air. A twig (a log component of the ring with more than one level, no root: roots lie on one level) whose top is within one
// block above the band loses its tuft, so it is removed whole, with the leaves within 2 of it (in the band). A leaf or twig shut in by the uphill side stays: no hole.
// In water (`water` = the surface height) the pillar is bare from the bed to PILLAR_LEAF_CLEAR above the surface; what stood under water becomes water. The bed may
// fall away under the ring: down to PILLAR_BED_DROP below `ground` a leaf that touches water goes too (one buried in the bed stays: no hole).
// -> { blocks, leaves, twigs } | { error }
export const planPillarClear = (at, pillar, ground, water = null) => drive(planPillarClearGen(at, pillar, ground, water));
export function* planPillarClearGen(at, pillar, ground, water = null) {
  const due = pace(at), { x: cx, z: cz } = pillar, top = Math.max(ground, water ?? ground) + REPAIR.PILLAR_LEAF_CLEAR, blocks = [], k = (x, y, z) => `${x},${y},${z}`;
  const cleared = new Set(), air = (x, y, z) => { if (cleared.has(k(x, y, z))) return; cleared.add(k(x, y, z)); blocks.push({ x, y, z, id: water !== null && y <= water ? "minecraft:water" : "minecraft:air", states: {} }); };
  const logs = new Map();
  let leaves = 0, twigs = 0;
  for (let x = cx - 3; x <= cx + 3; x++) for (let z = cz - 3; z <= cz + 3; z++) {
    if ((x === cx && Math.abs(z - cz) <= 1) || (z === cz && Math.abs(x - cx) <= 1)) continue;
    for (let y = ground + 1; y <= top + 2; y++) {
      const n = at(x, y, z);
      if (n === undefined) return { error: `unloaded cell at ${x},${y},${z}` };
      if (n === LEAF_ID) { if (y <= top && !buried(at, x, y, z)) { air(x, y, z); leaves++; } } else if (isLog(n)) logs.set(k(x, y, z), [x, y, z]);
      if (due()) yield "pillarClear";
    }
    if (water !== null) for (let y = ground; y > ground - REPAIR.PILLAR_BED_DROP; y--) if (at(x, y, z) === LEAF_ID && OFFSETS.some(([a, b]) => WET(at(x + a, y, z + b)))) { air(x, y, z); leaves++; }
    if (due()) yield "pillarClear";
  }
  const seen = new Set();
  for (const [key0, start] of logs) {
    if (seen.has(key0)) continue;
    const comp = [], todo = [start];
    seen.add(key0);
    while (todo.length) {
      const [x, y, z] = todo.pop();
      comp.push([x, y, z]);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const q = k(x + a, y + b, z + c);
        if ((a || b || c) && logs.has(q) && !seen.has(q)) { seen.add(q); todo.push(logs.get(q)); }
      }
    }
    const ys = comp.map((c) => c[1]);
    if (Math.max(...ys) > top + 1 || (Math.min(...ys) === Math.max(...ys) && ys[0] <= ground + REPAIR.PILLAR_LEAF_CLEAR + 1)) continue; // a tip above the band keeps its tuft; one level at the ground = a root
    twigs++;
    for (const [x, y, z] of comp) {
      if (due()) yield "pillarClear";
      if (!buried(at, x, y, z)) air(x, y, z);
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (let c = -2; c <= 2; c++) {
        const ly = y + c;
        if (ly < ground + 1 || ly > top + 1 || (a === 0 && b === 0 && c === 0)) continue;
        if (at(x + a, ly, z + b) === LEAF_ID && !cleared.has(k(x + a, ly, z + b)) && !buried(at, x + a, ly, z + b)) { air(x + a, ly, z + b); leaves++; }
      }
    }
  }
  return { blocks, leaves, twigs };
}

// ---- forest floor (style guide 7.8) -------------------------------------------------------------------------------------------------------
// ---- root down ------------------------------------------------------------------------------------------------------------------------
// A village is one rigid build at one height, so on a cliff or over a lake its trees (and balcony / lookout pillars)
// end in the air. planRootDown carries the trunk itself down to the real ground through air, plants, leaves and water and plants it two blocks in.
// Only the trunk: the braces woven under a deck lie in the same layer y0 as the trunk cells the caller finds (1 high), they are sorted out first (a brace log is not carried to the ground).
// Root flare ("put the roots down, not in the original place, it looks like a big blob in the middle of the pillar"): the piece has its
// flare baked in at the nominal ground (mallorn_wood, 4-5 high, its footprint as logs 8 further down, tools/flet_mallorn.mjs roundFoot). Where the real
// ground is FLARE_MIN_DROP or more lower, planFlareDown takes it out and sets the same shape on the ground.
// In water the flare stands on the bed and the trunk above it is bare, whatever the depth (owner: roots start at the ground, never at the surface).
// o.flare === false: the columns only (a balcony pillar, planFlare roots it).
// A column that meets a village block stays as it is; no ground down to the world floor (REPAIR.rootReach) leaves the whole tree as it is.
// cells: [[x, z]] log cells of the layer y0. -> { blocks, columns, drop, wet, flare (blocks it moved down, 0 = not moved), branches (planBareTrunkGen), x, z } | { error } | { skip: reason }
const LOG_FACE = {};
const WOOD_ID = "tel_lothlorien:mallorn_wood", FLARE_MIN_DROP = 2, FLARE_REACH = 9, FLARE_HANG = 4;
const ROOT_FREE = (n) => isAir(n) || WET(n) || SOFT.test(n ?? "") || /leaves/.test(n ?? "");
export const planRootDown = (at, cells, y0, o = {}) => drive(planRootDownGen(at, cells, y0, o));
export function* planRootDownGen(at, cells, y0, o = {}) {
  const due = pace(at); // a deep valley costs more steps, not a longer step
  const trunk = []; // a brace or a branch is one log high, the trunk goes on below
  for (const [x, z] of cells) { if ([0, 1, 2, 3].every((d) => isLog(at(x, y0 - d, z)))) trunk.push([x, z]); if (due()) yield "rootDown"; }
  if (!trunk.length) return { skip: "no trunk under the deck" };
  const cx = trunk.reduce((a, c) => a + c[0], 0) / trunk.length, cz = trunk.reduce((a, c) => a + c[1], 0) / trunk.length;
  // every column: its lowest log, the ground under it, the first water cell on the way
  const cols = [];
  for (const [x, z] of trunk) {
    let y = y0 - 3;
    while (isLog(at(x, y - 1, z))) { y--; if (due()) yield "rootDown"; }
    let g = null, water = null, blocked = false;
    for (let q = y - 1; q >= y - 1 - REPAIR.rootReach; q--) {
      const n = at(x, q, z);
      if (due()) yield "rootDown";
      if (n === undefined) return { error: `unloaded cell at ${x},${q},${z}` };
      if (isGround(n)) { g = q; break; }
      if (!ROOT_FREE(n)) { blocked = true; break; }
      if (water === null && WET(n)) water = q;
    }
    if (blocked) continue;
    if (g === null) return { skip: `no ground within ${REPAIR.rootReach} under ${x},${z}` };
    cols.push({ x, z, low: y, g, water });
  }
  const hang = cols.filter((c) => c.low - 1 > c.g);
  const flare = o.flare === false ? null : yield* planFlareDownGen(at, trunk, cx, cz, y0);
  if (flare?.error) return flare;
  if (!hang.length && !flare) return { blocks: [], columns: 0, drop: 0, wet: false, flare: 0, x: cx, z: cz };
  const blocks = [], put = (x, y, z, face = "up") => blocks.push({ x, y, z, id: "tel_lothlorien:mallorn_log", states: LOG_FACE[face] ??= { "minecraft:block_face": face } }); // one states object per face, shared by all blocks (heap)
  let made = 0;
  for (const c of hang) for (let y = c.low - 1; y >= c.g - 1; y--) { put(c.x, y, c.z); if (++made % 128 === 0) yield "rootDown"; } // a 60-deep valley makes thousands of blocks: a step per 128; two blocks into the ground: planted, no seam (the pillar flare wants its log under the ground)
  const drop = Math.max(0, ...hang.map((c) => c.low - 1 - c.g)), moved = new Map();
  for (const b of flare?.blocks ?? []) { moved.set(`${b.x},${b.y},${b.z}`, b.id); blocks.push(b); if (++made % 128 === 0) yield "rootDown"; }
  let branches = 0;
  if (flare && o.branches !== false) {
    const bare = yield* planBareTrunkGen(at, (x, y, z) => moved.get(`${x},${y},${z}`) ?? at(x, y, z), trunk, cx, cz, y0, flare);
    for (const b of bare.blocks) { blocks.push(b); if (++made % 128 === 0) yield "rootDown"; }
    branches = bare.branches;
  }
  return { blocks, columns: hang.length, drop, wet: typeof flare?.water === "number" || hang.some((c) => c.water !== null), flare: moved.size, branches, x: cx, z: cz };
}

// The baked root flare of a trunk, moved down to the real ground. The ground is read in the ring of cells round the flare (under the flare itself stand
// its own logs); its median is the new foot, each flare column ends on the ground of its own ring cell: longer on the low side of a slope, buried on the
// high side, left out where the ground falls away more than FLARE_HANG. -> { blocks, ground, water } | { error } | null (no flare, or the ground is where it stands)
function* planFlareDownGen(at, trunk, cx, cz, y0) {
  const due = pace(at), K = (x, z) => `${x},${z}`, inTrunk = new Set(trunk.map(([x, z]) => K(x, z)));
  const [mx, mz] = [...trunk].sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz))[0];
  let base = y0;
  while (at(mx, base, mz) === LOG_ID) { base--; if (due()) yield "flareDown"; }
  if (at(mx, base, mz) !== WOOD_ID) return null;
  while (at(mx, base - 1, mz) === WOOD_ID) base--;
  // the flare's columns and their heights
  const r = { x0: mx - FLARE_REACH, x1: mx + FLARE_REACH, z0: mz - FLARE_REACH, z1: mz + FLARE_REACH }, foot = [];
  const woods = yield* layerCells(at, base, [WOOD_ID], r); // its own statement: QuickJS cannot compile `for (... of yield* ...)`
  for (const [x, z] of woods) {
    if (inTrunk.has(K(x, z))) continue;
    let h = 1;
    while (h < 8 && at(x, base + h, z) === WOOD_ID) h++;
    foot.push({ x, z, h });
    if (due()) yield "flareDown";
  }
  if (!foot.length) return null;
  // the ring round it: ground and water surface
  const own = new Set([...inTrunk, ...foot.map((c) => K(c.x, c.z))]), ring = new Map();
  for (const c of foot) for (const [a, b] of OFFSETS) { const x = c.x + a, z = c.z + b; if (!own.has(K(x, z))) ring.set(K(x, z), { x, z, g: null, water: null }); }
  for (const c of ring.values()) for (let y = base + 3; y >= base + 3 - REPAIR.rootReach; y--) {
    const n = at(c.x, y, c.z);
    if (due()) yield "flareDown";
    if (n === undefined) return { error: `unloaded cell at ${c.x},${y},${c.z}` };
    if (isGround(n) && !n.startsWith("tel_lothlorien:")) { c.g = y; break; } // (our own plants and the rope are no ground)
    if (c.water === null && WET(n)) c.water = y;
  }
  const read = [...ring.values()].filter((c) => c.g !== null), gs = read.map((c) => c.g).sort((a, b) => a - b);
  if (!gs.length) return null;
  const ground = gs[Math.floor(gs.length / 2)], foot0 = ground + 1;
  if (base - foot0 < FLARE_MIN_DROP) return null;
  const wets = read.filter((c) => c.water !== null).map((c) => c.water), water = wets.length * 2 > read.length ? Math.max(...wets) : null;
  const blocks = [], put = (x, y, z, id) => blocks.push({ x, y, z, id, states: NO_STATES });
  for (const c of foot) {
    if (due()) yield "flareDown";
    const near = read.reduce((m, q) => { const d = Math.abs(q.x - c.x) + Math.abs(q.z - c.z); return !m || d < m.d ? { q, d } : m; }, null).q;
    const g = near.g, top = foot0 + c.h - 1, keep = ground - g > FLARE_HANG || top <= g ? g : top; // keep = the highest cell of this column that stays or becomes wood
    for (let y = base + c.h - 1; y > keep; y--) { // the old flare and its logs above the new one
      if (!isLog(at(c.x, y, c.z))) break;
      put(c.x, y, c.z, near.water !== null && y <= near.water ? "minecraft:water" : "minecraft:air");
    }
    for (let y = keep; y >= g; y--) { // from its top into the ground block; a buried or left-out column only gets bark on the log that stays at the surface
      const n = at(c.x, y, c.z);
      if (n === undefined) return { error: `unloaded cell at ${c.x},${y},${c.z}` };
      if (isLog(n) || (keep > g && (ROOT_FREE(n) || isGround(n)))) put(c.x, y, c.z, WOOD_ID);
    }
  }
  return { blocks, ground, water, base };
}

// Low branches on the bare part of a stretched trunk (variant A: not the ivy of the small supports, the bark stays visible): like the
// piece's own low branches (village_mallorn.mjs bentBranch), short, bent, with a leaf tuft, every 6-8 blocks from the lowest baked branch down, each on
// another side than the one above. Only where more than BARE.min blocks are bare, never lower than BARE.ground above the ground or the water, never on the
// rope side, and only where log, tuft and the BARE.under cells below the tip are free (no hillside, no water, no other build).
// now: the world with the moved flare. -> { blocks, branches }
export const BARE = { min: 8, ground: 6, under: 4, gap: [6, 8] };
function* planBareTrunkGen(at, now, trunk, cx, cz, y0, flare) {
  const due = pace(at), K = (x, z) => `${x},${z}`, inTrunk = new Set(trunk.map(([x, z]) => K(x, z))), out = { blocks: [], branches: 0 };
  let draws = 0;
  const rnd = () => hash(Math.round(cx), Math.round(cz), 200 + draws++) / 4294967296;
  // the middle cell of every side, the rope's side left out
  const sides = OFFSETS.map(([dx, dz]) => {
    const [x, z] = trunk.filter(([a, b]) => !inTrunk.has(K(a + dx, b + dz))).sort((a, b) => (dx ? Math.abs(a[1] - cz) - Math.abs(b[1] - cz) : Math.abs(a[0] - cx) - Math.abs(b[0] - cx)))[0];
    return { dx, dz, x, z, rope: at(x + dx, y0, z + dz) === ROPE_ID };
  });
  const rope = sides.find((q) => q.rope), big = trunk.length > 9;
  const keep = (x, z) => rope && (rope.dx ? Math.abs(z - rope.z) <= 1 && (x - rope.x) * rope.dx > 0 : Math.abs(x - rope.x) <= 1 && (z - rope.z) * rope.dz > 0); // the rope and the way to it
  // the lowest baked branch above the old foot
  let low = flare.base + 5, last = -1;
  for (; low < y0 && last < 0; low++) for (let i = 0; i < 4; i++) { if (isLog(now(sides[i].x + sides[i].dx, low, sides[i].z + sides[i].dz))) last = i; if (due()) yield "bareTrunk"; }
  const floor = Math.max(flare.ground, flare.water ?? -Infinity) + BARE.ground;
  if (low - floor + 2 <= BARE.min) return out;
  const gap = () => BARE.gap[0] + Math.floor(rnd() * (BARE.gap[1] - BARE.gap[0] + 1)), free = (x, y, z) => { const n = now(x, y, z); return isAir(n) || /leaves/.test(n ?? ""); };
  const taken = new Set();
  for (let y = low - gap(); y >= floor; y -= gap()) {
    const first = Math.floor(rnd() * 4), turn = rnd() < 0.5 ? 1 : 3;
    for (let t = 0; t < 4; t++) {
      const i = (first + t * turn) % 4, q = sides[i];
      if (i === last || q.rope) continue;
      const plan = yield* branchGen(q, y, big);
      if (!plan) continue;
      for (const b of plan) { taken.add(`${b.x},${b.y},${b.z}`); out.blocks.push(b); }
      out.branches++; last = i;
      break;
    }
  }
  return out;

  function* branchGen(q, y0b, long) { // one branch from the trunk face, or null where something is in the way
    const len = (long ? 4 : 3) + Math.floor(rnd() * 3), bend = rnd() < 0.6 ? (rnd() < 0.5 ? 1 : -1) : 0, logs = [], leaves = new Map();
    let x = q.x, y = y0b, z = q.z;
    const tuft = (tx, ty, tz, r, h) => { for (let a = -3; a <= 3; a++) for (let b = -2; b <= 2; b++) for (let c = -3; c <= 3; c++) if ((a * a + c * c) / (r * r) + (b * b) / (h * h) <= 1.1 - rnd() * 0.7) leaves.set(`${tx + a},${ty + b},${tz + c}`, [tx + a, ty + b, tz + c]); };
    for (let k = 1; k <= len; k++) {
      const side = bend && k > 1 && k % 2 === 0; // a bent branch steps sideways every other cell: its logs stay face to face
      if (side) { if (q.dx) z += bend; else x += bend; } else { x += q.dx; z += q.dz; }
      logs.push([x, y, z, (side ? !q.dx : q.dx) ? "east" : "south"]);
      if (k > 1 && rnd() < 0.7) leaves.set(`${x},${y + 1},${z}`, [x, y + 1, z]);
      if (k > 1 && k < len && rnd() < 0.4) { y++; logs.push([x, y, z, "up"]); } // up a step, still face to face
      if (due()) yield "bareTrunk";
    }
    tuft(x, y + 1, z, 2.4 + rnd() * 0.6, 1.8);
    yield "bareTrunk";
    for (const [a, b, c] of logs) if (!free(a, b, c) || keep(a, c) || taken.has(`${a},${b},${c}`)) return null;
    for (let d = 1; d <= BARE.under; d++) if (!free(x, y - d, z)) return null;
    for (const [a, b, c] of logs) leaves.delete(`${a},${b},${c}`);
    yield "bareTrunk";
    const plan = logs.map(([a, b, c, face]) => ({ x: a, y: b, z: c, id: LOG_ID, states: LOG_FACE[face] ??= { "minecraft:block_face": face } }));
    for (const [a, b, c] of leaves.values()) {
      if (due()) yield "bareTrunk";
      if (b < y0b - 1 || inTrunk.has(K(a, c)) || keep(a, c) || taken.has(`${a},${b},${c}`) || !isAir(now(a, b, c))) continue;
      plan.push({ x: a, y: b, z: c, id: LEAF_ID, states: NO_STATES });
    }
    return plan;
  }
}
const LOG_ID = "tel_lothlorien:mallorn_log", NO_STATES = {};

// Tunables. rCentral / rTree: disc radius round the trunk axis; pCentral / pTree: density at the trunk edge (falls to pEdge at the disc edge);
// blob: size of a theme patch; clear: Chebyshev radius round the rope foot that stays bare (the landing); maxBlocks: budget per village.
export const FLOOR = { rCentral: 14, rTree: 9, pCentral: 0.62, pTree: 0.5, pEdge: 0.08, blob: 5, clear: 1, minTrunk: 9, maxBlocks: 1500, fireflies: [2, 4], mossCentral: 3, mossTree: [1, 2] };
const FLOOR_GROUND = /^minecraft:(grass_block|dirt|podzol|moss_block|coarse_dirt|rooted_dirt)$/;
// blocks the downward ground scan looks through: air, plants, leaves, anything of the mod (decks, roots, our own plants), hanging bits
const SEE_THROUGH = (n) => isAir(n) || SOFT.test(n) || /leaves|light_block|moss_carpet|hanging_moss|hanging_roots|glow_lichen|cave_vines/.test(n) || n.startsWith("tel_lothlorien:");
const FLOOR_OPEN = new Set(["minecraft:short_grass", "minecraft:tallgrass", "minecraft:fern"]); // the cell above the ground may hold these (replaced)
const DIRS4 = ["north", "east", "south", "west"];
const U = (x, z, k) => hash(x, z, k) / 4294967296;
function vnoise(x, z, scale, k) { // smooth value noise in [0, 1)
  const gx = x / scale, gz = z / scale, x0 = Math.floor(gx), z0 = Math.floor(gz), fx = gx - x0, fz = gz - z0, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = U(x0, z0, k), b = U(x0 + 1, z0, k), c = U(x0, z0 + 1, k), d = U(x0 + 1, z0 + 1, k);
  return (a + (b - a) * sx) * (1 - sz) + (c + (d - c) * sx) * sz;
}

// Trunks of the village trees: connected mallorn log cells of the layer y (just under the lowest deck) with at least FLOOR.minTrunk cells (a balcony pillar
// is a plus of 5). -> [{ x, z, r, size }] (x, z = centre of the cells, r = radius of equal area)
export function* findTrunksGen(at, rect, y) {
  const logs = new Map(), cells = yield* layerCells(at, y, [...LOGS], rect);
  for (const [x, z] of cells) logs.set(`${x},${z}`, [x, z]);
  const seen = new Set(), out = [];
  for (const [k0, s] of logs) {
    if (seen.has(k0)) continue;
    yield "trunks";
    const comp = [], todo = [s];
    seen.add(k0);
    while (todo.length) {
      const [x, z] = todo.pop();
      comp.push([x, z]);
      for (const [a, b] of OFFSETS) { const q = `${x + a},${z + b}`; if (logs.has(q) && !seen.has(q)) { seen.add(q); todo.push(logs.get(q)); } }
    }
    if (comp.length < FLOOR.minTrunk) continue;
    out.push({ x: comp.reduce((a, c) => a + c[0], 0) / comp.length, z: comp.reduce((a, c) => a + c[1], 0) / comp.length, r: Math.sqrt(comp.length / Math.PI), size: comp.length, cells: comp });
  }
  return out.sort((a, b) => a.x - b.x || a.z - b.z);
}

// The forest floor of a village. trunks: [{ x, z, r }] (central: true marks the central tree, else the one nearest a rope foot, else the biggest);
// ropeFoot: [{ x, z }] rope columns (the 3x3 round each stays bare); seed: any integer; o.y0: the cell row the ground scan starts from (just under the deck).
// -> { blocks: [{ x, y, z, id, states }], counts: { id: n }, skipped: n, reads: n }; every block stands on the first free cell above grass / dirt / podzol /
// moss / coarse / rooted dirt (the ground is the first such block under the scan start; water, stone, sand, a vanilla tree or an unloaded cell: no block).
export function* planForestFloorGen(at, rect, trunks, ropeFoot, seed, o = {}) {
  const feet = Array.isArray(ropeFoot) ? ropeFoot : ropeFoot ? [ropeFoot] : [];
  const out = { blocks: [], counts: {}, skipped: 0, reads: 0 };
  if (!trunks.length) return out;
  const nearest = (px, pz, list) => { let best = null; for (const f of list) { const d = Math.hypot(f.x - px, f.z - pz); if (!best || d < best.d) best = { f, d }; } return best; };
  let central = trunks.find((t) => t.central);
  if (!central) {
    const c = feet.length ? trunks.map((t) => ({ t, d: nearest(t.x, t.z, feet).d })).sort((a, b) => a.d - b.d)[0] : null;
    central = c && c.d <= 12 ? c.t : [...trunks].sort((a, b) => b.r - a.r)[0];
  }
  const rOf = (t) => t === central ? FLOOR.rCentral : FLOOR.rTree, pOf = (t) => t === central ? FLOOR.pCentral : FLOOR.pTree, r0Of = (t) => Math.max(1.5, t.r);
  const S = (seed | 0) * 7919;
  // candidate cells: the disc round every trunk; a cell belongs to the trunk it is closest to (in disc fractions)
  // numeric column keys (no template string per cell: the floor visits thousands of cells and QuickJS GC pauses of 20+ ms were seen)
  const ck = (x, z) => (x + 32768) * 65536 + (z + 32768);
  const cells = new Map(), due = pace(at);
  for (const t of trunks) {
    const R = rOf(t), r0 = r0Of(t);
    for (let x = Math.floor(t.x - R); x <= Math.ceil(t.x + R); x++) for (let z = Math.floor(t.z - R); z <= Math.ceil(t.z + R); z++) {
      if (z === Math.floor(t.z - R) && (x - Math.floor(t.x - R)) % 6 === 5) yield "forestFloor"; // every few rows of the disc
      const d = Math.hypot(x - t.x, z - t.z);
      if (d < r0 + 0.5 || d > R || x < rect.x0 || x > rect.x1 || z < rect.z0 || z > rect.z1) continue;
      if (feet.some((f) => Math.abs(f.x - x) <= FLOOR.clear && Math.abs(f.z - z) <= FLOOR.clear)) continue;
      const frac = (d - r0) / (R - r0), k = ck(x, z), cur = cells.get(k);
      if (!cur || frac < cur.t) cells.set(k, { x, z, t: frac, d, trunk: t });
    }
  }
  yield "forestFloor";
  const list = Array.from(Float64Array.from(cells.keys()).sort(), (k) => cells.get(k)); // by column key = x, then z (a native numeric sort)
  // the ground of each column (memoised): { gy, id } | null. A neighbour's ground height is the hint for the next scan.
  const ground = new Map();
  let hint = null;
  const scan = function* (c, y0, stop) {
    for (let y = y0; y > stop; y--) {
      const n = at(c.x, y, c.z);
      out.reads++;
      if (due()) yield "forestFloor"; // a deep valley costs more steps, not a longer step
      if (n === undefined) return null; // unloaded: no block
      if (SEE_THROUGH(n)) continue;
      return FLOOR_GROUND.test(n) ? { gy: y, id: n } : null;
    }
    return null;
  };
  const groundOf = function* (c) {
    const k = ck(c.x, c.z);
    if (ground.has(k)) return ground.get(k);
    const start = hint === null ? undefined : at(c.x, hint + 4, c.z);
    const res = start !== undefined && SEE_THROUGH(start) ? yield* scan(c, hint + 4, hint - REPAIR.flareScan) : yield* scan(c, o.y0, o.y0 - REPAIR.flareScan);
    if (res) hint = res.gy;
    ground.set(k, res);
    return res;
  };
  const free = (c, g) => { const n = at(c.x, g.gy + 1, c.z); return n !== undefined && (isAir(n) || FLOOR_OPEN.has(n)); };
  const put = new Map(); // column key -> { x, y, z, id, states, d }
  const place = (c, g, b) => put.set(ck(c.x, c.z), { x: c.x, y: g.gy + 1, z: c.z, id: b.id, states: b.states, d: c.d });
  const onGrass = (g) => g.id === "minecraft:grass_block";
  const dirOf = (c, k) => DIRS4[Math.floor(U(c.x, c.z, k) * 4)];
  const make = (c, g, kind) => {
    const grow = Math.floor(U(c.x, c.z, S + 7) * 4); // 0-3: valid whether `growth` counts segments from 0 or from 1 (not verified in game)
    switch (kind) {
      case "litter": return { id: "minecraft:leaf_litter", states: { growth: grow, "minecraft:cardinal_direction": dirOf(c, S + 8) } };
      case "wild": return { id: "minecraft:wildflowers", states: { growth: grow, "minecraft:cardinal_direction": dirOf(c, S + 8) } };
      case "carpet": return { id: "tel_lothlorien:mallorn_leaf_carpet", states: { "tel_lothlorien:amount": Math.min(4, 1 + Math.floor(U(c.x, c.z, S + 9) * 3 + (c.t < 0.4 ? 1 : 0))), "tel_lothlorien:on_grass": onGrass(g), "minecraft:cardinal_direction": dirOf(c, S + 8) } };
      case "fern": return { id: "minecraft:fern", states: {} };
      default: return { id: `tel_lothlorien:${kind}`, states: { "tel_lothlorien:on_grass": onGrass(g), [SPOT]: spotAt(c.x, c.z) } };
    }
  };
  // themes: a jittered grid of blobs; the nearest blob point of a cell gives its theme and its fill. Flowers round the trunk feet, litter and ferns outside.
  const B = FLOOR.blob, blobs = new Map();
  const blobOf = (gx, gz) => {
    const k = ck(gx, gz);
    let b = blobs.get(k);
    if (!b) {
      const px = gx * B + U(gx, gz, S + 1) * B, pz = gz * B + U(gx, gz, S + 2) * B, nt = trunks.map((t) => ({ t, d: Math.hypot(t.x - px, t.z - pz) })).sort((p, q) => p.d - q.d)[0];
      const R = rOf(nt.t), r0 = r0Of(nt.t), t = Math.min(1, Math.max(0, (nt.d - r0) / (R - r0)));
      const w = [["flower", t < 0.4 ? 0.1 + 0.85 * (1 - t / 0.4) ** 1.5 : 0], ["litter", 0.7 + 0.8 * t], ["drift", 0.6], ["fern", 0.25 + 1.0 * t], ["bare", 0.45 + 0.5 * t]];
      let u = U(gx, gz, S + 3) * w.reduce((a, q) => a + q[1], 0), theme = "bare";
      for (const q of w) { if (u < q[1]) { theme = q[0]; break; } u -= q[1]; }
      b = { px, pz, theme, fill: 0.45 + 1.1 * U(gx, gz, S + 4) };
      blobs.set(k, b);
    }
    return b;
  };
  const near = { b: null, d: 0 }; // blobAt's result, reused (no object per cell)
  const blobAt = (x, z) => {
    let best = null, bd = 0;
    for (let gx = Math.floor(x / B) - 1; gx <= Math.floor(x / B) + 1; gx++) for (let gz = Math.floor(z / B) - 1; gz <= Math.floor(z / B) + 1; gz++) {
      const b = blobOf(gx, gz), d = (b.px - x) ** 2 + (b.pz - z) ** 2;
      if (!best || d < bd) { best = b; bd = d; }
    }
    near.b = best; near.d = Math.sqrt(bd);
    return near;
  };
  let n = 0;
  for (const c of list) {
    if (++n % 16 === 0) yield "forestFloor";
    const g = yield* groundOf(c);
    if (!g || !free(c, g)) { out.skipped++; continue; }
    const p = FLOOR.pEdge + (pOf(c.trunk) - FLOOR.pEdge) * (1 - c.t) ** 1.7, { b, d: bd } = blobAt(c.x, c.z);
    if (b.theme === "bare") continue;
    // a patch: full in the blob core, thinning to its edge (so the plants lie in drifts); the blob's fill and the distance to the trunk scale it
    const core = Math.max(0, 1 - (bd / (B * 0.85)) ** 2), pc = Math.min(1, p * b.fill * 2.2) * (0.75 + 0.5 * vnoise(c.x, c.z, 3, S + 5));
    if (U(c.x, c.z, S + 5) >= core * pc * 1.4) continue;
    const u = U(c.x, c.z, S + 10);
    let kind;
    // No vanilla leaf litter under the village trees (mallorn carpets only), few flowers, in small clusters near the trunk feet
    if (b.theme === "litter" || b.theme === "drift") kind = u < 0.88 ? "carpet" : "fern";
    else if (b.theme === "fern") kind = u < 0.9 ? "fern" : u < 0.96 ? "golden_fern" : "carpet";
    else kind = u < 0.3 ? "elanor" : u < 0.58 ? "niphredil" : u < 0.8 ? "wild" : u < 0.9 ? "golden_fern" : "carpet";
    place(c, g, make(c, g, kind));
  }
  // fireflies (2-4 per tree) and small moss patches (2-4 cells): explicit, over whatever the blobs chose
  const eligible = function* (x, z) { const c = cells.get(ck(x, z)); if (!c) return null; const g = yield* groundOf(c); return g && free(c, g) ? { c, g } : null; };
  const isBush = (e) => put.get(ck(e.c.x, e.c.z))?.id === "minecraft:firefly_bush";
  const ring = function* (t, R, lo, hi, i, k) { const a = U(i, k, S + 21) * Math.PI * 2, d = t.r + lo + (R - t.r - lo - 1) * (hi * U(i, k, S + 22)); return yield* eligible(Math.round(t.x + Math.cos(a) * d), Math.round(t.z + Math.sin(a) * d)); };
  for (const [ti, t] of trunks.entries()) {
    yield "floorTrunk";
    const R = rOf(t), h = hash(Math.round(t.x), Math.round(t.z), S + 20), want = t === central ? FLOOR.fireflies[1] + 1 : FLOOR.fireflies[0] + (h % (FLOOR.fireflies[1] - FLOOR.fireflies[0] + 1));
    for (let i = 0, got = 0; i < 60 && got < want; i++) {
      const e = yield* ring(t, R, 2.5, 1, ti, i);
      if (!e || isBush(e)) continue;
      place(e.c, e.g, { id: "minecraft:firefly_bush", states: {} }); got++;
    }
    const patches = t === central ? FLOOR.mossCentral : FLOOR.mossTree[0] + (h % (FLOOR.mossTree[1] - FLOOR.mossTree[0] + 1));
    for (let m = 0; m < patches; m++) {
      const size = 2 + Math.floor(U(ti, m, S + 24) * 3);
      let first = null;
      for (let i = 0; i < 30 && !first; i++) { const e = yield* ring(t, R, 3, 1, ti, 100 + m * 31 + i); if (e && !isBush(e)) first = e; }
      if (!first) continue;
      const patch = [first];
      for (let i = 0; i < 14 && patch.length < size; i++) {
        const from = patch[Math.floor(U(ti, m * 17 + i, S + 27) * patch.length)], [dx, dz] = OFFSETS[Math.floor(U(ti, m * 17 + i, S + 28) * 4)], e = yield* eligible(from.c.x + dx, from.c.z + dz);
        if (e && !isBush(e) && !patch.some((q) => q.c === e.c)) patch.push(e);
      }
      for (const e of patch) place(e.c, e.g, { id: "minecraft:moss_carpet", states: {} });
    }
  }
  // budget: the cells nearest a trunk win. The result is ordered by column key (= x, then z); the distance sort is needed only when the budget cuts, and the final order
  // is a native numeric sort of the keys (a comparator sort of 1,500 objects took ~5 ms in QuickJS).
  yield "floorSort";
  let keys = [...put.keys()];
  if (keys.length > FLOOR.maxBlocks) {
    const near = [...put.values()].sort((a, b) => a.d - b.d || a.x - b.x || a.z - b.z).slice(0, FLOOR.maxBlocks);
    keys = near.map((b) => ck(b.x, b.z));
    yield "floorSort";
  }
  const order = Float64Array.from(keys).sort();
  for (let i = 0; i < order.length; i++) {
    const b = put.get(order[i]);
    out.blocks.push({ x: b.x, y: b.y, z: b.z, id: b.id, states: b.states }); out.counts[b.id] = (out.counts[b.id] ?? 0) + 1;
    if (i % 256 === 255) yield "floorSort";
  }
  return out;
}
export const planForestFloor = (at, rect, trunks, ropeFoot, seed, o) => drive(planForestFloorGen(at, rect, trunks, ropeFoot, seed, o));

// Jigsaw may leave an exit unfilled when every child box collides, including above a bridge.
// Close only unused flat three-wide mouths: rail shoulders, a walkable deck behind,
// and no onward surface. A rising arch starts with a bottom slab one block above
// this deck cell; falling half-steps use the layer below. Keep both joins open.
export function* closeUnusedExitsGen(at, rect, levels) {
  const out = [], plank = n => /^tel_lothlorien:mallorn_(heartwood_)?planks$/.test(n ?? "");
  const surface = n => plank(n) || /^tel_lothlorien:mallorn_(heartwood_)?(slab|stairs)$/.test(n ?? "");
  const shoulder = n => FENCE_IDS.includes(n) || POST_IDS.includes(n);
  for (const y of new Set(levels)) {
    // A mouth centre has a shoulder two cells to each side along one axis, so only such cells are visited, in the order of a plain x-then-z loop.
    // A cap adds shoulders while the scan runs: note() files the new centres, and those still ahead get their turn just as in a full scan.
    const shoulders = new Set(), centres = new Map(), K = (x, z) => `${x},${z}`;
    const note = (x, z) => {
      shoulders.add(K(x, z));
      for (const [a, b] of [[1, 0], [0, 1]]) for (const s of [-1, 1]) {
        if (!shoulders.has(K(x + 4 * s * a, z + 4 * s * b))) continue;
        const cx = x + 2 * s * a, cz = z + 2 * s * b;
        if (cx < rect.x0 + 2 || cx > rect.x1 - 2 || cz < rect.z0 + 2 || cz > rect.z1 - 2) continue;
        if (!centres.has(cx)) centres.set(cx, new Set());
        centres.get(cx).add(cz);
      }
    };
    const found = yield* layerCells(at, y + 1, [...FENCE_IDS, ...POST_IDS], rect);
    let noted = 0;
    for (const [x, z] of found) { note(x, z); if (++noted % 64 === 0) yield "closeExits"; }
    for (let x = rect.x0 + 2; x <= rect.x1 - 2; x++) {
    yield "closeExits";
    const column = centres.get(x);
    if (!column) continue;
    for (let last = -Infinity;;) {
      let z = Infinity;
      for (const v of column) if (v > last && v < z) z = v;
      if (z === Infinity) break;
      last = z;
      if (!plank(at(x,y,z)) || !isAir(at(x,y+1,z))) continue;
      for (const [dx,dz] of OFFSETS) {
        const px = -dz, pz = dx;
        if (![-2,2].every(s => shoulder(at(x+px*s,y+1,z+pz*s)))) continue;
        if (![-1,0,1].every(s => {
          const a=x+px*s,b=z+pz*s;
          return plank(at(a,y,b)) && isAir(at(a,y+1,b)) && isAir(at(a,y+2,b))
            && plank(at(a-dx,y,b-dz)) && isAir(at(a-dx,y+1,b-dz))
            && at(a+dx,y,b+dz) !== undefined && ![-1,0,1].some(h => surface(at(a+dx,y+h,b+dz)));
        })) continue;
        const rails = [-1,0,1].map(s => ({x:x+px*s,y:y+1,z:z+pz*s}));
        const states = Object.fromEntries(LINKS.map(l => [l.state, l.dx * px + l.dz * pz !== 0]));
        const plan = {kind:"railcap",x,y,z,cells:[],rails,lanterns:[],blocks:rails.map(p => ({...p,id:FENCE_IDS[0],states}))};
        out.push(plan); yield* at.applyGen(plan); for (const p of rails) note(p.x, p.z); break;
      }
    }
    }
  }
  return out;
}

// All repairs of a village (the planner calls this after the links): -> [{ kind: "rope", x, z, buried, hung, cells: [], rails: [], lanterns: [], blocks }]
export function* repairGen(at, markers, o = {}) {
  if (o.repairs === false || !markers.length) return [];
  const rect = o.rect ?? growRect(hullOf(markers), 24), y = Math.min(...markers.map((m) => m[1])), out = [];
  out.push(...yield* closeUnusedExitsGen(at, rect, markers.map(m => m[1])));
  const ropes = yield* findRopesGen(at, rect, y);
  const columns = [], due = pace(at); // the top piece of each column only (no rope above it)
  for (const r of ropes) { if (at(r.x, r.y + 1, r.z) !== ROPE_ID) columns.push(r); if (due()) yield "ropeFit"; }
  const feet = columns.map((r) => ({ x: r.x, z: r.z }));
  // root down first: the rope fit, the flares and the floor then read the ground the trunks stand on
  const trunks = yield* findTrunksGen(at, rect, y - 1); // not `for (... of yield* ...)`: QuickJS cannot compile it (stack underflow)
  for (const t of trunks) {
    yield "rootDown";
    const rd = yield* planRootDownGen(at, t.cells, y - 1);
    if (rd.error || rd.skip) { o.log?.push(`root down ${Math.round(t.x)},${Math.round(t.z)}: ${rd.error ?? `skipped, ${rd.skip}`}`); continue; }
    if (!rd.blocks.length) continue;
    const plan = { kind: "rootdown", x: Math.round(rd.x), z: Math.round(rd.z), columns: rd.columns, drop: rd.drop, wet: rd.wet, flare: rd.flare, branches: rd.branches ?? 0, buried: 0, hung: 0, cells: [], rails: [], lanterns: [], blocks: rd.blocks };
    yield* at.applyGen(plan);
    out.push(plan);
  }
  for (const top of columns) {
    yield "ropeFit";
    const fit = planRopeFit(at, top);
    if (fit.error) { o.log?.push(`rope ${top.x},${top.z}: ${fit.error}`); continue; }
    if (!fit.blocks.length) continue;
    const plan = { kind: "rope", x: top.x, z: top.z, buried: fit.buried, hung: fit.hung, cells: [], rails: [], lanterns: [], blocks: fit.blocks };
    yield* at.applyGen(plan);
    out.push(plan);
  }
  // root flares: every pillar of a balcony / lookout (from the markers, then from the logs), at the real ground
  const seen = new Set(), pillars = [];
  for (const m of markers) { yield "pillar"; pillars.push(findPillar(at, m)); }
  pillars.push(...yield* findPillarsGen(at, rect, y - 4, o.piers));
  for (const pillar of pillars) {
    if (!pillar || seen.has(`${pillar.x},${pillar.z}`)) continue;
    yield "pillar";
    seen.add(`${pillar.x},${pillar.z}`);
    const rd = yield* planRootDownGen(at, [[0, 0], ...OFFSETS].map(([a, b]) => [pillar.x + a, pillar.z + b]), pillar.y - 1, { flare: false }); // planFlare roots it
    if (rd.error || rd.skip) o.log?.push(`root down ${pillar.x},${pillar.z}: ${rd.error ?? `skipped, ${rd.skip}`}`);
    else if (rd.blocks.length) {
      const plan = { kind: "rootdown", x: pillar.x, z: pillar.z, columns: rd.columns, drop: rd.drop, wet: rd.wet, buried: 0, hung: 0, cells: [], rails: [], lanterns: [], blocks: rd.blocks };
      yield* at.applyGen(plan);
      out.push(plan);
    }
    yield "pillar";
    let fl = yield* planFlareGen(at, pillar);
    if (fl.ground !== undefined) { // bare foot first (the leaves would block the roots), then the roots on the cleared ground
      yield "pillar";
      const cl = yield* planPillarClearGen(at, pillar, fl.ground, fl.water);
      if (cl.error) o.log?.push(`pillar clear ${pillar.x},${pillar.z}: ${cl.error}`);
      else if (cl.blocks.length) {
        const cp = { kind: "pillarclear", x: pillar.x, z: pillar.z, leaves: cl.leaves, twigs: cl.twigs, roots: 0, buried: 0, hung: 0, cells: [], rails: [], lanterns: [], blocks: cl.blocks };
        yield* at.applyGen(cp);
        out.push(cp);
        yield "pillar";
        fl = yield* planFlareGen(at, pillar);
      }
    }
    if (fl.error) { o.log?.push(`flare ${pillar.x},${pillar.z}: ${fl.error}`); continue; }
    if (fl.skip) { o.log?.push(`flare ${pillar.x},${pillar.z}: skipped, ${fl.skip}`); continue; }
    if (!fl.blocks.length) continue;
    yield "pillar";
    const plan = { kind: "flare", x: pillar.x, z: pillar.z, roots: fl.roots, buried: 0, hung: 0, cells: [], rails: [], lanterns: [], blocks: fl.blocks };
    yield* at.applyGen(plan);
    out.push(plan);
  }
  // forest floor (7.8): the trunks of the trees (a layer scan just under the lowest deck), the real ground round them; o.floor === false turns it off
  if (o.floor !== false) {
    const trunks = yield* findTrunksGen(at, rect, y - 1);
    if (!trunks.length) o.log?.push("forest floor: no trunk found");
    else {
      const seed = hash(rect.x0 * 31 + rect.x1, rect.z0 * 31 + rect.z1, 77) >>> 4, fl = yield* planForestFloorGen(at, rect, trunks, feet, seed, { y0: y - 2 });
      if (fl.blocks.length) {
        const plan = { kind: "floor", x: Math.round(trunks[0].x), z: Math.round(trunks[0].z), trunks: trunks.length, counts: fl.counts, buried: 0, hung: 0, cells: [], rails: [], lanterns: [], blocks: fl.blocks };
        yield* at.applyGen(plan);
        out.push(plan);
      }
    }
  }
  return out;
}

export const describeRepair = (p) => p.kind === "rootdown" ? `${p.wet ? "trunk in water" : "trunk"} at ${p.x},${p.z}: ${p.columns} columns carried ${p.drop} down to the ground${p.flare ? ", root flare moved to the ground" : ""}${p.branches ? `, ${p.branches} low branches` : ""}` : p.kind === "railcap" ? `unused exit at ${p.x},${p.z}: ${p.nRails ?? p.rails.length} missing rails closed` : p.kind === "floor" ? `forest floor: ${p.nBlocks ?? p.blocks.length} blocks round ${p.trunks} trunks (${Object.entries(p.counts).map(([k, v]) => `${k.replace(/^.*:/, "")} ${v}`).join(", ")})` : p.kind === "pillarclear" ? `pillar at ${p.x},${p.z}: ${p.leaves} leaves, ${p.twigs} twigs cleared at the foot` : p.kind === "flare" ? `pillar at ${p.x},${p.z}: ${p.roots} roots (${p.nBlocks ?? p.blocks.length} logs)` : `rope at ${p.x},${p.z}: -${p.buried} buried, +${p.hung} hung`;
