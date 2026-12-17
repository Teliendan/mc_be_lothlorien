// Elven village assembly simulator: reads the real .mcstructure pieces, template pools and structure JSON and assembles
// villages with JigsawPlacement semantics (breadth-first, weighted pool order, fallback, first fit), then checks them.
// Verified against a Bedrock 1.26.5x world save (2026-10-07, see references/10-jigsaw-pieces.md): the geometry of
// real placement IS the Java algorithm (adjacent connector cells, box collision, depth rule, fallback = plugs). What
// differs is block-state handling, which the sim now models: vanilla-namespace states `minecraft:block_face`
// (horizontal logs) and `minecraft:connection_*` (fences) rotate with the piece, custom-namespace states
// (`tel_lothlorien:face` on the rope) do NOT. check() also reports (info, not failures) rope/trunk mismatch, leaves that
// will decay (no leaf path <= 10 to wood) and near-miss dead ends (two open decks a few blocks apart).
//   node tools/village_sim.mjs [seeds=20] [firstSeed=1]     (run from mods/lothlorien; PNGs go to temp/village_sim/)
// Also imported by tests/run.mjs.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, realpathSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { encodePng } from "./png.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const bp = join(root, "lothlorien_bp");
import { RAIL, SLAB, ROOTS } from "./village_mallorn.mjs";
import { lightField } from "./village_light.mjs";
import { protectedCells, checkWalk } from "../../../.claude/skills/bedrock-worldgen/scripts/structure_walk.mjs"; // shared walkability checker (cells a piece owns)
import { supportScan, waterScan, isSupportSkipped } from "./village_checks.mjs"; // nothing floats, water stays in its vessel (the generator runs them per piece, the sim on assembled villages)
import { isPlanterPanel,planterWalkName,PANEL_AIR } from "../lothlorien_bp/scripts/planter_panels.js";
import { MARKER_ID, finalBlocks } from "../lothlorien_bp/scripts/village_loop.js";
import { LINKS, isFence, connectionChanges } from "../lothlorien_bp/scripts/rail_mender_rules.js";
import { PLAN, planVillage, discoverSync, boundedReader, chunksIn, inRect } from "../lothlorien_bp/scripts/village_planner.js";
import { POST_ID, PROFESSIONS, HOME_MIN, HEALER2_MIN_TREES, RESERVE_POSTS, assignHomes, groupPosts } from "../lothlorien_bp/scripts/elf_rules.js";
import { SHIELD_ID, clearBand, clearSlices } from "../lothlorien_bp/scripts/village_clear.js"; // the runtime's final shield clear (loop_marker.js clearShield)
import { siteOf, findHome, isFree, planFurnish, hasLayout, frameArea, frameCell } from "../lothlorien_bp/scripts/home_furnish.js"; // the home pavilion and its furnishing (M7 WP4b), the very same pure code as elf_village.js
export const PLANKS = "tel_lothlorien:mallorn_planks", HEART_PLANKS = "tel_lothlorien:mallorn_heartwood_planks", FENCE = RAIL, LANTERN_ID = "tel_lothlorien:elven_lantern";
import { parseMcstructure } from "../../../.claude/skills/bedrock-worldgen/scripts/mcstructure.mjs";
const EMPTY = "minecraft:empty", AIR = "minecraft:air", JIGSAW = "minecraft:jigsaw";

const SIDES = ["north", "east", "south", "west"];
// Vanilla integer orientation states, one clockwise quarter turn (seen from above). Documented (minecraft.wiki block states), NOT yet tested in game
// (2026-10-14); `facing_direction` of the jigsaw is verified. The runtime rotates a placed structure's states the same way.
//   facing_direction  2 north, 3 south, 4 west, 5 east (0 down / 1 up never turn): wall banners, ladders, chests, barrels, end rods, jigsaws
//   weirdo_direction  stairs: 0 east, 1 west, 2 south, 3 north
//   direction         beds, doors, fence gates, repeaters, carved pumpkins: a clockwise cycle 0 -> 1 -> 2 -> 3 -> 0 (bed 0 south, 1 west, 2 north,
//                     3 east; door 0 east, 1 south, 2 west, 3 north); vanilla TRAPDOORS number like stairs (0 east, 1 west, 2 south, 3 north)
const FACING_TURN = { 2: 5, 5: 3, 3: 4, 4: 2 };
const WEIRDO_TURN = { 0: 2, 2: 1, 1: 3, 3: 0 };
const DIRECTION_TURN = { 0: 1, 1: 2, 2: 3, 3: 0 };
// One quarter turn clockwise (seen from above), the way Bedrock rotates states (verified from a world save):
// only vanilla-namespace states move; `tel_lothlorien:*` states stay as written.
export function rotateStates(name, st) {
  if (!st) return st;
  const out = { ...st };
  if (typeof st.facing_direction === "number" && FACING_TURN[st.facing_direction] !== undefined) out.facing_direction = FACING_TURN[st.facing_direction];
  if (name?.startsWith("minecraft:")) {
    if (typeof st.ground_sign_direction === "number") out.ground_sign_direction = (st.ground_sign_direction + 4) % 16; // standing banners / signs: 16 steps round, 4 per quarter turn clockwise
    if (typeof st.weirdo_direction === "number" && st.weirdo_direction in WEIRDO_TURN) out.weirdo_direction = WEIRDO_TURN[st.weirdo_direction];
    if (typeof st.direction === "number" && st.direction in DIRECTION_TURN) out.direction = (/trapdoor$/.test(name) ? WEIRDO_TURN : DIRECTION_TURN)[st.direction];
  }
  if (typeof st["minecraft:facing_direction"] === "string" && SIDES.includes(st["minecraft:facing_direction"])) // custom blocks' trait state
    out["minecraft:facing_direction"] = SIDES[(SIDES.indexOf(st["minecraft:facing_direction"]) + 1) % 4];
  if (typeof st["minecraft:block_face"] === "string" && SIDES.includes(st["minecraft:block_face"]))
    out["minecraft:block_face"] = SIDES[(SIDES.indexOf(st["minecraft:block_face"]) + 1) % 4];
  // trait state of `tel_lothlorien:elven_rope_hanging` (placement_direction); assumed to turn like block_face, test in game
  if (typeof st["minecraft:cardinal_direction"] === "string" && SIDES.includes(st["minecraft:cardinal_direction"]))
    out["minecraft:cardinal_direction"] = SIDES[(SIDES.indexOf(st["minecraft:cardinal_direction"]) + 1) % 4];
  for (let i = 0; i < 4; i++) {
    const from = `minecraft:connection_${SIDES[i]}`, to = `minecraft:connection_${SIDES[(i + 1) % 4]}`;
    if (from in st) out[to] = st[from];
  }
  return out;
}

const rotCache = new WeakMap();
// rotation r (quarter turns clockwise seen from above: (x,z) -> (sz-1-z, x)); returns { size, blocks, jigsaws }
export function rotated(piece, r) {
  let list = rotCache.get(piece);
  if (!list) rotCache.set(piece, (list = []));
  if (list[r]) return list[r];
  let cur;
  if (r === 0) cur = { size: piece.size, blocks: piece.blocks, jigsaws: piece.jigsaws };
  else {
    const prev = rotated(piece, r - 1), [sx, sy, sz] = prev.size;
    const f = (o) => ({ ...o, x: sz - 1 - o.z, z: o.x, ...(o.states ? { states: rotateStates(o.name, o.states) } : {}) });
    cur = { size: [sz, sy, sx], blocks: prev.blocks.map(f), jigsaws: prev.jigsaws.map((j) => ({ ...f(j), dir: j.dir ? [-j.dir[1], j.dir[0]] : null, vec: j.dir ? [-j.dir[1], 0, j.dir[0]] : j.vec })) };
  }
  return (list[r] = cur);
}

export function loadVillageData() {
  const structure = JSON.parse(readFileSync(join(bp, "worldgen/structures/elven_village.json"), "utf8"))["minecraft:jigsaw"];
  if (process.env.VILLAGE_MAX_DEPTH) structure.max_depth = parseInt(process.env.VILLAGE_MAX_DEPTH, 10); // tuning aid only
  const pools = new Map();
  const pdir = join(bp, "worldgen/template_pools");
  for (const f of readdirSync(pdir)) {
    const p = JSON.parse(readFileSync(join(pdir, f), "utf8"))["minecraft:template_pool"];
    pools.set(p.description.identifier, p);
  }
  const pieces = new Map(); // location -> piece
  const getPiece = (loc) => {
    if (!pieces.has(loc)) pieces.set(loc, parseMcstructure(readFileSync(join(bp, "structures", `${loc}.mcstructure`)), loc.split("/").pop()));
    return pieces.get(loc);
  };
  // load every piece the pools reference (throws on a missing pool or file)
  for (const [id, p] of pools) {
    if (!id.startsWith("tel_lothlorien:village/")) continue;
    for (const e of p.elements) getPiece(e.element.location);
    if (p.fallback && p.fallback !== EMPTY && !pools.has(p.fallback)) throw new Error(`pool ${p.fallback} (fallback of ${id}) not found`);
  }
  if (!pools.has(structure.start_pool)) throw new Error(`start pool ${structure.start_pool} not found`);
  return { structure, pools, pieces, getPiece };
}

// ---- RNG ------------------------------------------------------------------------------------------------
function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffle = (arr, r) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function weightedOrder(elements, r) {
  const left = [...elements], out = [];
  while (left.length) {
    const total = left.reduce((s, e) => s + (e.weight ?? 1), 0);
    let x = r() * total, i = 0;
    for (; i < left.length - 1; i++) { x -= left[i].weight ?? 1; if (x < 0) break; }
    out.push(left.splice(i, 1)[0]);
  }
  return out;
}

// ---- assembly ---------------------------------------------------------------------------------------------
export function simulate(data, seed, { maxPieces = 600 } = {}) {
  const r = rng(seed), { structure, pools, getPiece } = data;
  const mdc = structure.max_distance_from_center;
  const H = typeof mdc === "number" ? mdc : mdc.horizontal;
  const V = typeof mdc === "number" ? mdc : mdc.vertical ?? H;
  const maxDepth = structure.max_depth;
  const make = (piece, rot, o, depth) => {
    const rp = rotated(piece, rot);
    return { piece, name: piece.name, rot, rp, o, depth, max: [o[0] + rp.size[0] - 1, o[1] + rp.size[1] - 1, o[2] + rp.size[2] - 1] };
  };
  const startEl = weightedOrder(pools.get(structure.start_pool).elements, r)[0];
  const sp = getPiece(startEl.element.location), srot = Math.floor(r() * 4), srp = rotated(sp, srot);
  const anchor = srp.jigsaws.find((j) => j.name === structure.start_jigsaw_name);
  if (!anchor) throw new Error("start jigsaw missing");
  const start = make(sp, srot, [-anchor.x, -anchor.y, -anchor.z], 0);
  const placed = [start], queue = [start], connections = [], unfilled = [];
  let capped = false;
  const fits = (b) => {
    if (b.o[0] < -H || b.max[0] > H || b.o[2] < -H || b.max[2] > H || b.o[1] < -V || b.max[1] > V) return false;
    for (const p of placed) {
      if (b.o[0] <= p.max[0] && b.max[0] >= p.o[0] && b.o[1] <= p.max[1] && b.max[1] >= p.o[1] && b.o[2] <= p.max[2] && b.max[2] >= p.o[2]) return false;
    }
    return true;
  };
  while (queue.length) {
    const parent = queue.shift();
    for (const pj of shuffle(parent.rp.jigsaws, r)) {
      if (parent.used?.has(pj) || pj.pool === EMPTY || !pj.vec) continue;
      const pool = pools.get(pj.pool);
      if (!pool) throw new Error(`unknown pool ${pj.pool}`);
      const fb = pool.fallback && pool.fallback !== EMPTY ? pools.get(pool.fallback) : null;
      const cands = [...(parent.depth < maxDepth ? weightedOrder(pool.elements, r) : []), ...(fb ? weightedOrder(fb.elements, r) : [])];
      const pw = [parent.o[0] + pj.x, parent.o[1] + pj.y, parent.o[2] + pj.z];
      const cell = [pw[0] + pj.vec[0], pw[1] + pj.vec[1], pw[2] + pj.vec[2]];
      let done = false;
      for (const el of cands) {
        if (el.element.element_type === "minecraft:empty_pool_element") continue;
        const piece = getPiece(el.element.location);
        for (const rot of shuffle([0, 1, 2, 3], r)) {
          const rp = rotated(piece, rot);
          for (const cj of shuffle(rp.jigsaws.filter((j) => j.name === pj.target && j.vec && j.vec[0] === -pj.vec[0] && j.vec[1] === -pj.vec[1] && j.vec[2] === -pj.vec[2]), r)) {
            const child = make(piece, rot, [cell[0] - cj.x, cell[1] - cj.y, cell[2] - cj.z], parent.depth + 1);
            if (placed.length >= maxPieces) { capped = true; continue; }
            if (!fits(child)) continue;
            child.used = new Set([cj]);
            placed.push(child); queue.push(child);
            connections.push({ parent, child, pj, cj, pw, cw: [child.o[0] + cj.x, child.o[1] + cj.y, child.o[2] + cj.z] });
            done = true; break;
          }
          if (done) break;
        }
        if (done) break;
      }
      if (!done) unfilled.push({ piece: parent.name, at: pw, pool: pj.pool, vertical: pj.vec[1] !== 0 });
    }
  }
  return { seed, placed, connections, unfilled, capped, start };
}

// ---- merged block world -------------------------------------------------------------------------------------
const OFF = 512, S = 1024;
export const wkey = (x, y, z) => ((x + OFF) * S + (y + OFF)) * S + (z + OFF);
export const wdecode = (k) => { const z = (k % S) - OFF, y = (Math.floor(k / S) % S) - OFF, x = Math.floor(k / (S * S)) - OFF; return [x, y, z]; };
export function buildWorld(res, states = null) {
  const w = new Map();
  for (const p of res.placed) {
    const [ox, oy, oz] = p.o;
    for (const b of p.rp.blocks) { w.set(wkey(ox + b.x, oy + b.y, oz + b.z), b.name); states?.set(wkey(ox + b.x, oy + b.y, oz + b.z), b.states); }
    for (const j of p.rp.jigsaws) w.set(wkey(ox + j.x, oy + j.y, oz + j.z), j.final);
  }
  return w;
}

// ---- rendering ---------------------------------------------------------------------------------------------------
function colour(n) {
  if (n === JIGSAW) return [230, 30, 30];
  if (n.endsWith("planks")) return [200, 165, 105];
  if (n.endsWith("fence")) return [110, 70, 35];
  if (n.endsWith("_log") || n.endsWith("_wood")) return [150, 155, 160];
  if (n.endsWith("leaves")) return [215, 170, 40];
  if (n.includes("lantern")) return [255, 245, 80];
  if (n.endsWith("rope")) return [250, 250, 250];
  return [120, 120, 130];
}
const SCALE = 4, BG = [24, 28, 36];
let scaleNow = SCALE;
function image(w, h, pixel, SCALE = scaleNow) {
  const buf = Buffer.alloc(w * SCALE * h * SCALE * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = pixel(x, y) ?? BG;
    for (let dy = 0; dy < SCALE; dy++) for (let dx = 0; dx < SCALE; dx++) {
      const i = ((y * SCALE + dy) * w * SCALE + x * SCALE + dx) * 3;
      buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2];
    }
  }
  return encodePng(w * SCALE, h * SCALE, buf);
}
export const kindOf = (name) => name.startsWith("central") ? "central" : name.startsWith("combo_node_") ? "node" : name.startsWith("combo_tower_") ? "tower"
  : name.startsWith("bridge_") ? "bridgeAlone" : name.startsWith("crown_") ? "crown"
  : name.startsWith("balcony_") ? "balcony" : name === "lookout_01" ? "lookout" : name === "railing_end" ? "plug" : "other";
// a combo piece = bridge + its destination tree; the bridge kind is the name suffix
export const bridgeKindOf = (name) => (name.startsWith("combo_") ? "straight" : null);

// ---- walking: 3D, half-block steps ---------------------------------------------------------------------------------
// Heights in half-blocks. A block in layer y spans [2y, 2y+2]; a bottom slab [2y, 2y+1], a top slab [2y+1, 2y+2]; a rail
// [2y, 2y+3] (1.5 blocks). Walking surfaces are mallorn planks and slabs; a cell is walkable when nothing solid reaches into
// the 2 blocks above the surface; a step is allowed between 4-neighbour cells whose surfaces differ by <= 1 (0.5 block).
const NO_COLLIDE = /light_block|pale_hanging_moss|cave_vines|glow_lichen|wall_banner|standing_banner|spore_blossom|carpet/; // hidden lights and thin / hanging decor do not stop a walker
const extent = (n, st, y) => {
  if (n === undefined || n === AIR || n === JIGSAW || (n && (n.startsWith("tel_lothlorien:elven_rope") || NO_COLLIDE.test(n)))) return null;
  if (n === SLAB) return st?.["minecraft:vertical_half"] === "top" ? [2 * y + 1, 2 * y + 2] : [2 * y, 2 * y + 1];
  if (n === FENCE) return [2 * y, 2 * y + 3];
  return [2 * y, 2 * y + 2];
};
export function walkability(res, world, states) {
  const cells = [], byCol = new Map();
  const get=(x,y,z)=>{const k=wkey(x,y,z);return {name:world.get(k),states:states.get(k)};};
  for (const [k, n] of world) {
    if (n !== PLANKS && n !== SLAB && n !== HEART_PLANKS) continue; // the heartwood ring round a trunk is walking surface too
    const [x, y, z] = wdecode(k);
    if (n === SLAB && states.get(k)?.["minecraft:vertical_half"] === "top") { // a top-slab roof on fence posts (the balcony arbour) is no walking surface
      const fenceUnder = (a, b) => world.get(wkey(a, y - 1, b)) === FENCE, topAt = (a, b) => world.get(wkey(a, y, b)) === SLAB && states.get(wkey(a, y, b))?.["minecraft:vertical_half"] === "top";
      const fenceBeside = (a, b) => world.get(wkey(a, y, b)) === FENCE; // a post top beside the slab (roof between the posts)
      if (fenceUnder(x, z) || ([AIR, "minecraft:pale_hanging_moss"].includes(world.get(wkey(x, y - 1, z)) ?? AIR) || /^minecraft:light_block_\d+$/.test(world.get(wkey(x, y - 1, z)) ?? "") && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => fenceBeside(x + a, z + b) || (topAt(x + a, z + b) && (fenceUnder(x + a, z + b) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([c, d]) => fenceBeside(x + a + c, z + b + d))))))) continue;
    }
    const top = n === PLANKS || n === HEART_PLANKS || states.get(k)?.["minecraft:vertical_half"] === "top";
    const s = top ? 2 * y + 2 : 2 * y + 1;
    let clear = true;
    for (let h = 1; h <= 2 && clear; h++) {
      const q = wkey(x, y + h, z), e = isPlanterPanel(get,x,y+h,z) ? null : extent(world.get(q), states.get(q), y + h);
      if (e && e[0] < s + 4 && e[1] > s) clear = false;
    }
    if (!clear) continue;
    const c = { x, y, z, s };
    cells.push(c);
    const ck = x * S + z;
    if (!byCol.has(ck)) byCol.set(ck, []);
    byCol.get(ck).push(c);
  }
  let start = null;
  for (const j of res.start.rp.jigsaws) if (j.pool !== EMPTY && j.dir) {
    const sx = res.start.o[0] + j.x, sy = res.start.o[1] + j.y, sz = res.start.o[2] + j.z;
    start = (byCol.get(sx * S + sz) ?? []).find((c) => c.y === sy);
    break;
  }
  const seen = new Set();
  if (start) {
    seen.add(start);
    const stack = [start];
    while (stack.length) {
      const c = stack.pop();
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        for (const n of byCol.get((c.x + dx) * S + c.z + dz) ?? []) if (!seen.has(n) && Math.abs(n.s - c.s) <= 1) { seen.add(n); stack.push(n); }
      }
    }
  }
  return { cells, reached: seen.size, start, unreachable: cells.filter((c) => !seen.has(c)) };
}

// ---- checks ---------------------------------------------------------------------------------------------------
export function check(data, res) {
  const fail = [], states = new Map(), world = buildWorld(res, states);
  const get = (x, y, z) => world.get(wkey(x, y, z));
  const kinds = { central: 0, node: 0, tower: 0, straight: 0, crown: 0, crownSmall: 0, balcony: 0, lookout: 0, plug: 0, bridgeAlone: 0 };
  for (const p of res.placed) { const k = kindOf(p.name); if (k in kinds) kinds[k]++; if (p.name === "crown_small") kinds.crownSmall++; const bk = bridgeKindOf(p.name); if (bk) kinds[bk]++; }
  kinds.trees = kinds.central + kinds.node + kinds.tower;
  // P6: a bridge only exists inside a combo piece, together with the tree it leads to (trunk column to the bottom of the box + crown jigsaw);
  // balconies and lookouts stand on a log pillar that reaches the bottom of their box (no hanging balcony)
  const hasLogAtBottom = (p) => p.piece.blocks.some((b) => b.y === 0 && /_(log|wood)$/.test(b.name)) || p.piece.jigsaws.some((j) => j.y === 0);
  kinds.bridgesNoDest = res.placed.filter((p) => p.name.startsWith("bridge_") || (p.name.startsWith("combo_") && !(hasLogAtBottom(p) && p.piece.jigsaws.some((j) => j.dirId === 1)))).length;
  kinds.unsupported = res.placed.filter((p) => (p.name.startsWith("balcony_") || p.name === "lookout_01") && !(hasLogAtBottom(p) && p.piece.size[1] >= 38)).length;
  kinds.wardens = res.placed.reduce((n, p) => n + p.piece.entities.filter((e) => e.id === "tel_lothlorien:elven_warden").length, 0); // template entities (placed if Bedrock keeps them)
  const startLoc = data.pools.get(data.structure.start_pool).elements.map((e) => data.getPiece(e.element.location).name);
  if (!startLoc.includes(res.start.name) || res.placed[0] !== res.start) fail.push("start piece missing");
  if (res.capped) fail.push("generation did not terminate (piece cap)");
  const P = res.placed;
  let overlaps = 0;
  for (let i = 0; i < P.length; i++) for (let k = i + 1; k < P.length; k++) {
    const a = P[i], b = P[k];
    if (a.o[0] <= b.max[0] && a.max[0] >= b.o[0] && a.o[1] <= b.max[1] && a.max[1] >= b.o[1] && a.o[2] <= b.max[2] && a.max[2] >= b.o[2]) { overlaps++; fail.push(`boxes overlap: ${a.name} / ${b.name}`); }
  }
  // connections: face to face, deck + rails continue; vertical ones: trunk log through both jigsaws
  const levelsY = new Set();
  const topDeck = (p) => Math.max(...p.rp.jigsaws.filter((j) => j.dir).map((j) => p.o[1] + j.y));
  for (const c of res.connections) {
    const f = c.pj.vec;
    const tag = `${c.parent.name}->${c.child.name} at ${c.pw}`;
    if (c.cw[0] !== c.pw[0] + f[0] || c.cw[1] !== c.pw[1] + f[1] || c.cw[2] !== c.pw[2] + f[2]) fail.push(`${tag}: connectors not adjacent`);
    if (c.cj.vec[0] !== -f[0] || c.cj.vec[1] !== -f[1] || c.cj.vec[2] !== -f[2]) fail.push(`${tag}: connectors not face to face`);
    if (f[1] !== 0) {
      const [x, y, z] = c.pw;
      for (const dy of [-1, 0, 1, 2]) if (!/mallorn_(log|wood)$/.test(get(x, y + dy, z) ?? "")) fail.push(`${tag}: trunk not continuous at ${dy}`);
      if (f[1] > 0 && c.child.o[1] < topDeck(c.parent) + 4) fail.push(`${tag}: crown box reaches into the deck headroom`);
      continue;
    }
    levelsY.add(c.pw[1]);
    const y = c.pw[1], pp = [-f[2], f[0]];
    for (const [cx, cz] of [[c.pw[0], c.pw[2]], [c.cw[0], c.cw[2]]]) {
      for (let off = -2; off <= 2; off++) {
        const x = cx + pp[0] * off, z = cz + pp[1] * off;
        if (get(x, y, z) !== PLANKS) fail.push(`${tag}: no deck at joint offset ${off}`);
        if (Math.abs(off) === 2 && get(x, y + 1, z) !== FENCE) fail.push(`${tag}: no rail at joint offset ${off}`);
      }
    }
    // the rails across a joint must link to each other from both sides (no half rail at a closed connection)
    const sideOf = (v) => (v[2] < 0 ? "north" : v[2] > 0 ? "south" : v[0] < 0 ? "west" : "east");
    for (const off of [-2, 2]) {
      const a = states.get(wkey(c.pw[0] + pp[0] * off, y + 1, c.pw[2] + pp[1] * off)), b = states.get(wkey(c.cw[0] + pp[0] * off, y + 1, c.cw[2] + pp[1] * off));
      if (!a?.[`minecraft:connection_${sideOf(f)}`] || !b?.[`minecraft:connection_${sideOf([-f[0], 0, -f[2]])}`]) fail.push(`${tag}: rail link across the joint missing at offset ${off}`);
    }
  }
  if (kinds.bridgesNoDest) fail.push(`${kinds.bridgesNoDest} bridge(s) without a destination tree`);
  { // a refused crown jigsaw (a neighbour's crown box is in the way) leaves the tree with the leaf cap of its own piece (buildTree): a stub is a refused crown whose trunk top has no cap
    const refused = res.unfilled.filter((u) => u.vertical);
    kinds.capped = refused.length;
    const bare = refused.filter((u) => world.get(wkey(u.at[0] + 1, u.at[1], u.at[2])) !== "tel_lothlorien:mallorn_leaves" && world.get(wkey(u.at[0], u.at[1], u.at[2] + 1)) !== "tel_lothlorien:mallorn_leaves");
    if (bare.length) fail.push(`${bare.length} stub tree(s): a crown jigsaw found no piece and the trunk top has no leaf cap`);
  }
  if (kinds.unsupported) fail.push(`${kinds.unsupported} unsupported balcony / lookout`);
  const walk = walkability(res, world, states);
  // nothing floats (principle 10) and water stays in its vessel, on the assembled village (every piece is checked alone by the generator already)
  {
    const getB = (x, y, z) => { const k = wkey(x, y, z), n = world.get(k); return n === undefined ? undefined : { name: n, states: states.get(k) }; };
    const sup = supportScan((fn) => { for (const [k, n] of world) { if (isSupportSkipped(n)) continue; const [x, y, z] = wdecode(k); fn(x, y, z, { name: n, states: states.get(k) }); } }, getB, { max: 10 });
    if (sup.length) fail.push(`${sup.length}${sup.length >= 10 ? "+" : ""} unsupported block(s), e.g. ${sup.slice(0, 3).map((v) => `${v.name} at ${v.at} (${v.detail})`).join("; ")}`);
    const waters = []; for (const [k, n] of world) if (/water$/.test(n) || states.get(k)?.__water) waters.push(wdecode(k));
    const wat = waterScan(getB, waters);
    if (wat.length) fail.push(`${wat.length} water violation(s), e.g. ${wat.slice(0, 3).map((v) => `${v.at} ${v.detail}`).join("; ")}`);
  }
  // cross-piece overwrite guard (owner 2026-10-08, rails over leaves): a later piece writes over earlier blocks of its box, so no leaf of
  // any piece may sit in a cell another piece owns (rail, tread / deck surface, the two cells above). Boxes never overlap (checked above),
  // so this stays 0 unless pieces start to share cells.
  const owned = new Map();
  for (const p of res.placed) {
    if (p.name.startsWith("crown_")) continue;
    if (!owned.has(p.rp)) {
      const m = new Map(), [sx, sy, sz] = p.rp.size;
      for (const b of p.rp.blocks) m.set(wkey(b.x, b.y, b.z), b);
      for (const j of p.rp.jigsaws) m.set(wkey(j.x, j.y, j.z), { name: JIGSAW, states: { facing_direction: j.dirId } });
      owned.set(p.rp, [...protectedCells((x, y, z) => m.get(wkey(x, y, z)), { x0: 0, x1: sx - 1, y0: 0, y1: sy - 1, z0: 0, z1: sz - 1 })]);
    }
    for (const k of owned.get(p.rp)) {
      const [x, y, z] = k.split(",").map(Number), wk = wkey(p.o[0] + x, p.o[1] + y, p.o[2] + z);
      if (world.get(wk)?.includes("leaves")) { fail.push(`leaf in protected cell ${wk} (${p.name})`); break; }
    }
  }
  if (!walk.start) fail.push("no walkable start cell on the central platform");
  else if (walk.unreachable.length) {
    const u = walk.unreachable[0];
    fail.push(`${walk.unreachable.length} walkable deck cells unreachable (e.g. ${u.x},${u.y},${u.z} s${u.s}); total ${walk.cells.length}`);
  }
  // ---- info (not failures here, but the CLI and tests demand zero): what Bedrock does to block states and leaves ----
  const info = { ropeWrong: 0, ropes: 0, hangingRopes: 0, fenceOneWay: 0, fenceDangling: 0, decay: 0, leaves: 0, nearMiss: nearMisses(res).length };
  const SIDE_VEC = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };
  for (const [k, n] of world) {
    const [x, y, z] = wdecode(k);
    if (n === "tel_lothlorien:elven_rope" || n === "tel_lothlorien:elven_rope_hanging") {
      info.ropes++;
      const hanging = n === "tel_lothlorien:elven_rope_hanging";
      if (hanging) info.hangingRopes++;
      const f = SIDE_VEC[states.get(k)?.[hanging ? "minecraft:cardinal_direction" : "tel_lothlorien:face"]];
      const nb = f && world.get(wkey(x - f[0], y, z - f[1]));
      if (!(nb === "tel_lothlorien:mallorn_log" || nb === "tel_lothlorien:mallorn_wood")) info.ropeWrong++;
    } else if (n === FENCE) {
      for (const [side, v] of Object.entries(SIDE_VEC)) {
        const stored = states.get(k)?.[`minecraft:connection_${side}`];
        const nbFence = world.get(wkey(x + v[0], y, z + v[1])) === FENCE;
        // a one-way link draws half a rail: only at open connector ends that touch a platform (joined connections are checked above);
        // a link to nothing is an open stub end
        const back = states.get(wkey(x + v[0], y, z + v[1]))?.[`minecraft:connection_${{ north: "south", south: "north", west: "east", east: "west" }[side]}`];
        if (nbFence && stored && !back) info.fenceOneWay++;
        if (!nbFence && stored && world.get(wkey(x + v[0], y, z + v[1])) !== "tel_lothlorien:mallorn_stripped_log") info.fenceDangling++; // (a fence links to a full block: a log post in the next rim cell is a valid end)
      }
    }
  }
  // leaf decay (trees.js): a non-persistent leaf breaks unless wood is within 10 steps through leaves
  const persistent = (k) => [true, 1].includes(states.get(k)?.["tel_lothlorien:persistent"]); // placed by the dressing (village_dress.mjs): never decays
  const LEAF = "tel_lothlorien:mallorn_leaves", WOODS = new Set(["log", "wood", "stripped_log", "stripped_wood"].map((n) => `tel_lothlorien:mallorn_${n}`)); // = trees.js WOOD (stripped wood counts)
  const dist = new Map(), queue = [];
  for (const [k, n] of world) if (WOODS.has(n)) { dist.set(k, 0); queue.push(k); }
  for (let qi = 0; qi < queue.length; qi++) {
    const k = queue[qi], d = dist.get(k), [x, y, z] = wdecode(k);
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const q = wkey(x + dx, y + dy, z + dz);
      if (world.get(q) === LEAF && !dist.has(q) && !persistent(q)) { dist.set(q, d + 1); queue.push(q); }
    }
  }
  for (const [k, n] of world) if (n === LEAF && !persistent(k)) { info.leaves++; if (!(dist.get(k) <= 10)) info.decay++; }
  const startY = res.start.o[1] + res.start.rp.jigsaws.find((j) => j.dir).y;
  const levels = levelsY.size ? Math.max(...[...levelsY].map((y) => Math.round((y - startY) / 8))) + 1 : 1;
  const open = res.unfilled.filter((u) => !u.vertical).length;
  return { fail, kinds, levels, open, openVertical: res.unfilled.length - open, overlaps, unreachable: walk.unreachable.length, walkCells: walk.cells.length, reached: walk.reached, world, states, info };
}

export const layoutHash = (res) => res.placed.map((p) => `${p.name}/${p.rot}/${p.o.join(",")}`).sort().join(";");

// Dead-end decks (a connector left open or closed by a plug) of two different pieces that end within `max` blocks of each
// other without joining: the "bridges that almost meet / lead nowhere" seen in game.
export function nearMisses(res, max = 8) {
  const PLUGS = new Set(["railing_end", "lookout_01", "balcony_braced"]);
  const partner = new Map(), pid = new Map(res.placed.map((p, i) => [p, i]));
  const kj = (p, j) => `${pid.get(p)}:${j.x},${j.y},${j.z}`;
  for (const c of res.connections) { partner.set(kj(c.parent, c.pj), c.child); partner.set(kj(c.child, c.cj), c.parent); }
  const ends = [];
  for (const p of res.placed) {
    if (PLUGS.has(p.name)) continue;
    for (const j of p.rp.jigsaws) {
      if (!j.dir || j.pool === EMPTY) continue;
      const q = partner.get(kj(p, j));
      if (q === undefined || PLUGS.has(q.name)) ends.push({ p, w: [p.o[0] + j.x, p.o[1] + j.y, p.o[2] + j.z] });
    }
  }
  const out = [];
  for (let i = 0; i < ends.length; i++) for (let k = i + 1; k < ends.length; k++) {
    const a = ends[i], b = ends[k], dx = b.w[0] - a.w[0], dz = b.w[2] - a.w[2];
    if (a.p === b.p || a.w[1] !== b.w[1] || Math.max(Math.abs(dx), Math.abs(dz)) > max) continue;
    out.push({ a: a.p.name, b: b.p.name, at: a.w, off: [dx, dz] });
  }
  return out;
}

// ---- loop planner (owner 2026-10-09): the same pure functions as scripts/loop_marker.js, run on the simulated village ------------------------
// Cells of the template entities `id` of a placed piece (railing_end, balcony_braced, lookout_01 carry loop markers; tree pieces carry elf posts):
// the entity positions turned with the piece (continuous quarter turns, x' = sz - z, z' = x). -> [{ cell: [x, y, z], kind }] deck cells under the
// entities; kind = the `tel_lothlorien:post_<kind>` group of the definitions list (posts), else undefined
export function entityCells(p, id) {
  return p.piece.entities.filter((q) => q.id === id).map((e) => {
    let [x, y, z] = e.pos, [sx, , sz] = p.piece.size;
    for (let i = 0; i < p.rot; i++) { [x, z] = [sz - z, x]; [sx, sz] = [sz, sx]; }
    const def = (e.defs ?? []).find((d) => d.startsWith("+tel_lothlorien:post_"));
    return { cell: [p.o[0] + Math.floor(x), p.o[1] + Math.floor(y) - 1, p.o[2] + Math.floor(z)], kind: def ? def.slice("+tel_lothlorien:post_".length) : undefined };
  });
}
// deck cells under the loop markers of a placed piece -> [[x, y, z]]
export const markerCells = (p) => entityCells(p, MARKER_ID).map((c) => c.cell);
export const markerCell = (p) => markerCells(p)[0] ?? null;
export function applyPlan(world, states, plan, typeAt = (x, y, z) => world.get(wkey(x, y, z)) ?? AIR) {
  const blocks = finalBlocks(plan);
  const get=(x,y,z)=>{const k=wkey(x,y,z);return {name:world.get(k),states:states.get(k)};};
  for (const [k, b] of blocks) {
    const [bx, by, bz] = k.split(",").map(Number), wk = wkey(bx, by, bz);
    if(b.id===AIR && isPlanterPanel(get,bx,by,bz))continue;
    if (b.id === AIR) world.delete(wk); else world.set(wk, b.id);
    if (b.id === AIR) states.delete(wk); else states.set(wk, b.states ?? {});
  }
  // the runtime's mend pass (loop_marker.js): every written cell and its four neighbours, one rule. A later plan re-mends what it touches, so per-plan equals the runtime's single pass.
  const mend = new Set();
  for (const k of blocks.keys()) { const [x, y, z] = k.split(",").map(Number); mend.add(k); for (const l of LINKS) mend.add(`${x + l.dx},${y},${z + l.dz}`); }
  for (const k of mend) {
    const [x, y, z] = k.split(",").map(Number), wk = wkey(x, y, z);
    if (!isFence(world.get(wk))) continue;
    const st = states.get(wk) ?? {}, on = connectionChanges({ x, y, z }, typeAt, (s) => st[s]);
    if (on.length) states.set(wk, { ...st, ...Object.fromEntries(on) }); // a copy: plans share state objects between cells
  }
  return blocks;
}
// New walkability violations next to a join plus light on its walk cells: { walk: [new violations], light: darkest walk cell level }.
export function joinChecks(world, states, plan, doApply) {
  const xs = [], zs = [], ys = [];
  for (const c of [...plan.cells, ...plan.rails, ...(plan.pier ?? [])]) { xs.push(c.x); zs.push(c.z); ys.push(c.y); }
  const box = { x0: Math.min(...xs) - 3, x1: Math.max(...xs) + 3, z0: Math.min(...zs) - 3, z1: Math.max(...zs) + 3, y0: Math.min(...ys) - 1, y1: Math.max(...ys) + 5 };
  const get = (x, y, z) => { const k = wkey(x, y, z), n = world.get(k); return n === undefined || n === AIR ? undefined : { name: n, states: states.get(k) }; };
  const walkGet=(x,y,z)=>isPlanterPanel(get,x,y,z) ? undefined : get(x,y,z);
  const run = (must) => checkWalk(walkGet, box, { must }).violations;
  const key = (v) => `${v.rule}@${v.at}`;
  const before = new Set(run([]).map(key));
  doApply();
  const must = [plan.A, plan.B].map((c) => ({ x: c.x, y: c.y + 1, z: c.z }));
  // a rail_link / rail_diag between the join's own post and the rail of a NEIGHBOURING structure that merely stands beside it is no break in the join's rail line
  const own = new Set(plan.rails.map((r) => `${r.x},${r.y},${r.z}`));
  const foreign = (v) => {
    if (v.rule !== "rail_link" && v.rule !== "rail_diag") return false;
    const other = (v.detail.match(/(?:\(|towards )(-?\d+),(-?\d+),(-?\d+)/g) ?? []).map((m) => m.replace(/[^\d,-]/g, ""));
    return !(own.has(v.at.join(",")) && other.every((o) => own.has(o)));
  };
  const after = run(must), fresh = after.filter((v) => !before.has(key(v)) && !foreign(v));
  const nameAt = (x, y, z) => { const n = world.get(wkey(x, y, z)); return n === AIR ? undefined : n; };
  const lb = { ...box, x0: box.x0 - 14, x1: box.x1 + 14, z0: box.z0 - 14, z1: box.z1 + 14 };
  const L = lightField(nameAt, lb);
  let worst = 99, at = null;
  for (const c of plan.cells) {
    if (c.kind === "air" || (c.kind === "slab_top")) continue;
    const up1 = world.get(wkey(c.x, c.y + 1, c.z)), up2 = world.get(wkey(c.x, c.y + 2, c.z));
    if ((up1 !== undefined && up1 !== AIR) || (up2 !== undefined && up2 !== AIR)) continue;
    const l = L.get(`${c.x},${c.y + 1},${c.z}`) ?? 0;
    if (l < worst) { worst = l; at = [c.x, c.y + 1, c.z]; }
  }
  return { walk: fresh, light: worst, lightAt: at };
}
// The planner as the game runs it: ONE start marker (opts.start = index into the sorted marker list), chunk-aligned ticking areas grown round by round
// (discoverSync = the runtime's discoverVillage), a block reader that sees only the final area (undefined outside, like unloaded chunks), planVillage
// with the markers it found, every pick applied and checked (walk + light) like the runtime writes it. The sim's chunk grid is shifted by opts.shift
// ([sx, sz], default [0, 0]) so the village does not always start on a chunk edge; opts.maxChunks models a quota (default none).
// -> { markers, found, complete, rounds, sizes, chunks, stable, error, nRaw, loops, byKind, landings, lengths, offsets, picks, log, bad }
// Discovery alone from EVERY marker as the first one (any tree may be the first to load): how many starts find the whole village.
export function discoveryCoverage(res, opts = {}) {
  const all = [...new Map(res.placed.flatMap(markerCells).map((c) => [c.join(","), c])).values()];
  const [sx, sz] = opts.shift ?? [0, 0], maxChunks = opts.maxChunks ?? Infinity, game = ([x, y, z]) => [x + sx, y, z + sz];
  const env = { claim: () => {}, remove: () => {}, create: () => undefined, hasCapacity: (r) => chunksIn(r) <= maxChunks, markersIn: (r) => all.map(game).filter(([x, , z]) => inRect(r, x, z)) };
  const out = { starts: all.length, complete: 0, worst: 0, maxChunks: 0, rounds: 0, errors: 0 };
  for (const a of all) {
    try {
      const f = discoverSync(env, game(a), "cov");
      if (f.known.length === all.length) out.complete++; else out.worst = Math.max(out.worst, all.length - f.known.length);
      out.maxChunks = Math.max(out.maxChunks, ...f.sizes); out.rounds = Math.max(out.rounds, f.rounds);
    } catch { out.errors++; }
  }
  return out;
}
// The game's native filtered layer query, on the simulated world: cells of height y whose block is one of ids. Terrain holds none of the ids the planner asks for.
export function worldLayer(world) {
  let byY = null;
  return function* (y, ids, r) {
    if (!byY) { byY = new Map(); for (const [k, n] of world) { const [x, yy, z] = wdecode(k); if (!byY.has(yy)) byY.set(yy, []); byY.get(yy).push([x, z, n]); } }
    const want = new Set(ids), out = [];
    for (const [x, z, n] of byY.get(y) ?? []) if (want.has(n) && inRect(r, x, z)) out.push([x, z]);
    yield;
    return out.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  };
}
export function planLoops(res, world, states, opts = {}) {
  // Terrain (Bedrock rule, verified in the flat world "ET" 2026-10-10): the structure's start jigsaw is placed `start_height` from the TOP SOLID block, and
  // it sits at world y 0 here (the start piece is placed with its anchor at the origin), so the top block is at ROOTS - 1 (start_height -(ROOTS - 1)): tree y 0 = first air cell.
  // Piece blocks win; structure void keeps the terrain. opts.terrain(x, z) -> top block y overrides it (tests: slopes); opts.water = surface height of a lake over it.
  const topAt = (x, z) => opts.terrain ? opts.terrain(x, z) : ROOTS - 1;
  const rawAt = (x, y, z) => {
    const w = world.get(wkey(x, y, z));
    if (w !== undefined) return w;
    const t = topAt(x, z);
    return y > t ? (opts.water !== undefined && y <= opts.water ? "minecraft:water" : AIR) : y === t ? "minecraft:grass_block" : y >= t - 3 ? "minecraft:dirt" : "minecraft:stone";
  };
  const all = [...new Map(res.placed.flatMap(markerCells).map((c) => [c.join(","), c])).values()].sort((a, b) => a[0] - b[0] || a[2] - b[2]);
  const out = { merges: 0, mergeCells: [], markers: all.length, found: 0, complete: false, rounds: 0, sizes: [], chunks: 0, stable: false, error: null, nRaw: 0, loops: 0, byKind: {}, landings: 0, lengths: [], offsets: [], picks: [], log: [], bad: [] };
  if (!all.length) return out;
  const [sx, sz] = opts.shift ?? [0, 0], maxChunks = opts.maxChunks ?? Infinity;
  const game = ([x, y, z]) => [x + sx, y, z + sz], back = ([x, y, z]) => [x - sx, y, z - sz];
  const env = {
    claim: () => {}, remove: () => {}, create: () => undefined, hasCapacity: (r) => chunksIn(r) <= maxChunks,
    markersIn: (r) => all.map(game).filter(([x, , z]) => inRect(r, x, z)),
  };
  let found;
  try { found = discoverSync(env, game(all[(opts.start ?? 0) % all.length]), "sim"); } catch (e) { out.error = e.message; return out; }
  const known = found.known.map(back), rect = { x0: found.rect.x0 - sx, x1: found.rect.x1 - sx, z0: found.rect.z0 - sz, z1: found.rect.z1 - sz };
  out.rect = rect;
  Object.assign(out, { found: known.length, complete: known.length === all.length, rounds: found.rounds, sizes: found.sizes, chunks: Math.max(...found.sizes), stable: found.stable });
  const walkAt=planterWalkName((x,y,z)=>({name:rawAt(x,y,z),states:states.get(wkey(x,y,z))}));
  const at = boundedReader(walkAt, rect, opts.noLayer ? undefined : worldLayer(world)), r = planVillage(at, known, { budget: opts.budget ?? PLAN.budget, rect: opts.noRect ? undefined : rect, ...(opts.plan ?? {}) });
  out.nRaw = r.nRaw; out.log = r.log;
  out.merges = 0; out.mergeCells = [];
  for (const p of r.merges) { // merges first (the planner scored the links on the merged network), checked like a link
    const doApply = () => applyPlan(world, states, p.plan, rawAt);
    const c = joinChecks(world, states, p.plan, doApply);
    if (c.walk.length || c.light < 8) out.bad.push({ kind: "merge", A: p.plan.A, B: p.plan.B, walk: c.walk.slice(0, 3), light: c.light, lightAt: c.lightAt });
    out.merges++; out.mergeCells.push(p.len);
  }
  for (const p of r.picks) {
    const doApply = () => applyPlan(world, states, p.plan, rawAt);
    if (opts.verify) {
      const c = joinChecks(world, states, p.plan, doApply);
      if (c.walk.length || c.light < 8) out.bad.push({ kind: p.kind, A: p.plan.A, B: p.plan.B, walk: c.walk.slice(0, 3), light: c.light, lightAt: c.lightAt });
    } else doApply();
    out.loops++; out.byKind[p.kind] = (out.byKind[p.kind] ?? 0) + 1;
    if (p.plan.landing) out.landings++;
    out.lengths.push(p.plan.length); out.offsets.push(Math.abs(p.plan.offset)); out.picks.push({ ...p, plan: undefined, planRef: p.plan });
  }
  // repairs (rope fit): written like links
  out.repairs = r.repairs.map((p) => ({ kind: p.kind, x: p.x, y: p.y, z: p.z, area: p.area, jetty: p.jetty, things: p.things, rails: p.kind === "railcap" ? p.rails.length : undefined, buried: p.buried, hung: p.hung, roots: p.roots, leaves: p.leaves, twigs: p.twigs, logs: p.kind === "flare" ? p.blocks.length : undefined, counts: p.counts, trunks: p.trunks }));
  out.flareLog = (r.log ?? []).filter((l) => l.startsWith("flare"));
  for (const p of r.repairs) applyPlan(world, states, p, rawAt);
  out.ropeFeet = ropeFeet(world, states, rawAt, rect);
  out.floor = floorCheck(r.repairs.filter((p) => p.kind === "floor").flatMap((p) => p.blocks), rawAt, out.ropeFeet);
  out.at = rawAt;
  return out;
}

// Forest floor (village_repair.js planForestFloor) after the repairs: every plant must stand on a ground block, on the first free cell above it, never on a rope foot's 3x3.
// -> { n, floating, onRope, byId }
export function floorCheck(blocks, rawAt, feet) {
  const GROUND = /^minecraft:(grass_block|dirt|podzol|moss_block|coarse_dirt|rooted_dirt)$/, out = { n: blocks.length, floating: 0, onRope: 0, byId: {} };
  for (const b of blocks) {
    out.byId[b.id] = (out.byId[b.id] ?? 0) + 1;
    if (!GROUND.test(rawAt(b.x, b.y - 1, b.z) ?? "")) out.floating++;
    if (feet.some((f) => Math.abs(f.x - b.x) <= 1 && Math.abs(f.z - b.z) <= 1)) out.onRope++;
  }
  return out;
}

// After the repairs: for every rope column (a rope piece with no rope above it... the top piece), where does the bottom piece stand? -> [{ x, z, ground: bool }]
// ground = the cell under the bottom piece is solid terrain/log (the rope reaches the ground) and the bottom piece is not inside the terrain (the cell in front is not ground).
export function ropeFeet(world, states, rawAt, rect) {
  const out = [], ROPE = "tel_lothlorien:elven_rope_hanging";
  for (const [k, n] of world) {
    if (n !== ROPE) continue;
    const [x, y, z] = wdecode(k);
    if (world.get(wkey(x, y - 1, z)) === ROPE) continue; // not the bottom piece
    const st = states.get(k) ?? {}, d = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[st["minecraft:cardinal_direction"]] ?? [0, 0];
    const below = rawAt(x, y - 1, z), front = rawAt(x + d[0], y, z + d[1]);
    out.push({ x, y, z, onGround: below !== AIR && !/water|lava/.test(below), buried: !(front === AIR || /leaves|fence|planks/.test(front)) });
  }
  return out;
}

// ---- civilian elves (M1): the very same pure functions as scripts/elf_village.js, run on the finished simulated village --------------------------
// `at` = block reader after the links (planLoops .at), `rect` = the rectangle the planner discovered (posts outside it would never be seen).
// -> { posts, outer, elves, ownTree, onReserve, homeRoom, fail: [string] }
export function populateElves(res, at, rect) {
  const posts = res.placed.flatMap((p) => entityCells(p, POST_ID)).filter((c) => !rect || inRect(rect, c.cell[0], c.cell[2]))
    .map(({ cell: [x, y, z], kind }) => ({ kind: kind ?? "home", x, y: y + 1, z, site: siteOf(at, { x, y: y + 1, z }) }));
  const groups = groupPosts(posts); // like elf_village.js: one group per Loremaster post (the simulated village has one)
  const assigned = groups.flatMap(({ lore, others }) => assignHomes(others, lore ? [lore.x, lore.y, lore.z] : null));
  const profs = [...assigned.map((a) => a.p), ...groups.filter((g) => g.lore).map(() => "loremaster")], fail = [];
  const outerTrees = posts.filter((q) => q.kind === "home").length, healer2 = outerTrees >= HEALER2_MIN_TREES ? 1 : 0;
  for (const p of PROFESSIONS) { const n = profs.filter((q) => q === p).length, want = p === "healer" ? 1 + healer2 : 1; if (n !== want) fail.push(`${p} assigned ${n} times (expected ${want})`); }
  const own = assigned.filter((a) => a.post.kind !== "reserve");
  return { assigned, posts: posts.length, outer: outerTrees, healer2, elves: profs.length, ownTree: own.length, onReserve: assigned.length - own.length,
    homeRoom: own.filter((a) => a.post.site && a.post.site.k >= HOME_MIN).length, reservePosts: posts.filter((q) => q.kind === "reserve").length, fail };
}

// The runtime's home furnishing (elf_village.js furnishHome) on the simulated village: find each assigned home's pavilion, plan the layout like the runtime and write it into
// world / states. Then check it: every written cell lies in the furnishing area (+1, +2), was air, nothing floats (supportScan on the written cells), the walkable cells stay
// as connected as before (`before` = walkability() result from before the furnishing). -> { homes, framed, objects, fail: [string], ks: [k] }
export function furnishVillage(el, world, states, at, res, before) {
  const out = { homes: 0, framed: 0, objects: 0, fail: [], ks: [], by: {} };
  const written = [];
  for (const { post, p } of el.assigned) {
    if (post.kind === "reserve" || !hasLayout(p)) continue;
    const st = out.by[p] ?? (out.by[p] = { homes: 0, framed: 0, blocks: 0, structures: 0, dropped: 0 });
    out.homes++; st.homes++;
    const frame = findHome(at, post);
    if (!frame) continue;
    out.framed++; st.framed++; out.ks.push(frame.k);
    const occupied=new Set(res.placed.flatMap(p=>entityCells(p,"minecraft:cushion")).map(c=>`${c.cell[0]},${c.cell[1]+1},${c.cell[2]}`));
    const plan = planFurnish(p, frame, at, {occupied});
    const area = new Set(frameArea(frame).flatMap(([u, v]) => { const [x, z] = frameCell(frame, u, v); return [1, 2, 3].map((h) => `${x},${frame.y + h},${z}`); }));
    const put = (x, y, z, name, st2) => {
      if (!area.has(`${x},${y},${z}`)) out.fail.push(`furnishing at ${x},${y},${z} is outside the area`);
      if (!isFree(at(x, y, z))) out.fail.push(`furnishing at ${x},${y},${z} would replace ${at(x, y, z)}`);
      world.set(wkey(x, y, z), name); states.set(wkey(x, y, z), st2); written.push([x, y, z]); out.objects++;
    };
    for (const w of plan.writes) put(w.x, w.y, w.z, w.name, w.states);
    for (const b of plan.structures) if (b.kind !== "cushion") put(b.x, b.y, b.z, b.name, b.states); // banners and pots are blocks; a cushion is an actor
    for(const p of plan.panels) {
      const get=(x,y,z)=>{const k=wkey(x,y,z);return {name:world.get(k),states:states.get(k)};};
      if(!isPlanterPanel(get,p.x,p.y,p.z,p)) out.fail.push(`invalid planter skirt at ${p.x},${p.y},${p.z}`);
      if(!PANEL_AIR.has(at(p.x,p.y,p.z))){out.fail.push(`planter skirt replaces ${at(p.x,p.y,p.z)}`);continue;} // like the runtime writer (elf_village.js): only a panel-air cell is written
      world.set(wkey(p.x,p.y,p.z),p.name);states.set(wkey(p.x,p.y,p.z),p.states);written.push([p.x,p.y,p.z]);out.objects++;
    }
    st.blocks += plan.writes.length+plan.panels.length; st.structures += plan.structures.length; st.dropped += plan.skipped.length;
    out.skipped = (out.skipped ?? 0) + plan.skipped.length; // a home may lose an object when the pavilion leaves no room (reported, not a failure)
    if (frame.k >= 5 && plan.writes.length + plan.structures.length < 6) out.fail.push(`${p} home at ${post.x},${post.y},${post.z}: only ${plan.writes.length + plan.structures.length} furnishing items`);
    for (const w of plan.writes) if (/lantern/.test(w.name) && ["north", "south", "east", "west"].some((d) => { const [dx, dz] = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[d]; return /fence$/.test(at(w.x + dx, w.y, w.z + dz) ?? ""); })) out.fail.push(`lantern beside a fence at ${w.x},${w.y},${w.z}`);
  }
  const getB = (x, y, z) => { const k = wkey(x, y, z), n = world.get(k); return n === undefined ? undefined : { name: n, states: states.get(k) }; };
  const sup = supportScan((fn) => { for (const [x, y, z] of written) { const b = getB(x, y, z); if (!isSupportSkipped(b.name)) fn(x, y, z, b); } }, getB, { max: 10 });
  for (const v of sup) out.fail.push(`furnishing floats: ${v.name} at ${v.at} (${v.detail})`);
  const after = walkability(res, world, states);
  if (before && after.unreachable.length > before.unreachable.length) out.fail.push(`furnishing cut off ${after.unreachable.length - before.unreachable.length} walkable deck cell(s)`);
  return out;
}

// The runtime's last build step (loop_marker.js clearShield) on the simulated village, after furnishing: every light_block_0 inside the slices
// (village rect x the marker Y band, one slice per chunk column) becomes air; nothing else changes. `known` = the marker deck cells, `rect` the village area.
// -> { slices, cells: light_block_0 cells cleared, left: light_block_0 cells still in the world (outside the rect or the band), band, changed: ids of cells that were not light_block_0 (must be 0) }
export function clearShieldSim(world, known, rect, range = { min: -64, max: 319 }) {
  const band = clearBand(known, range), out = { slices: 0, cells: 0, left: 0, band, changed: 0 };
  if (!band) return out;
  const slices = clearSlices(rect, band.y0, band.y1), byCol = new Map();
  out.slices = slices.length;
  for (const sl of slices) { const k = `${sl.x0 >> 4},${sl.z0 >> 4}`; (byCol.get(k) ?? byCol.set(k, []).get(k)).push(sl); }
  for (const [k, n] of [...world]) {
    if (n !== SHIELD_ID) continue;
    const [x, y, z] = wdecode(k);
    if (!(byCol.get(`${x >> 4},${z >> 4}`) ?? []).some((sl) => x >= sl.x0 && x <= sl.x1 && z >= sl.z0 && z <= sl.z1 && y >= sl.y0 && y <= sl.y1)) { out.left++; continue; }
    world.set(k, "minecraft:air"); out.cells++;
  }
  return out;
}

// ---- rendering: deck map with height shading, and a side view ------------------------------------------------------------
const DECKISH = (n) => n === PLANKS || n === SLAB || n === FENCE || n === LANTERN_ID;
function shadeTop(world) {
  const top = new Map(); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, ylo = 1e9, yhi = -1e9;
  const rank = (n) => (DECKISH(n) ? 3 : /_log$|_wood$/.test(n) ? 2 : n.endsWith("leaves") ? 1 : 0);
  for (const [k, n] of world) {
    if (n === AIR || n === JIGSAW || rank(n) === 0) continue;
    const [x, y, z] = wdecode(k), c = x * S + z, cur = top.get(c);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    const r = rank(n);
    if (r === 3) { ylo = Math.min(ylo, y); yhi = Math.max(yhi, y); }
    if (!cur || r > cur.r || (r === cur.r && y > cur.y)) top.set(c, { y, n, r });
  }
  return { top, x0, x1, z0, z1, ylo, yhi: Math.max(yhi, ylo + 1) };
}
export function renderTop(world) {
  const { top, x0, x1, z0, z1, ylo, yhi } = shadeTop(world);
  return image(x1 - x0 + 1, z1 - z0 + 1, (px, pz) => {
    const t = top.get((px + x0) * S + (pz + z0)); if (!t) return null;
    if (t.r === 1) return [70, 58, 22];
    if (t.r === 2) return [120, 124, 130];
    const k = 0.35 + 0.65 * Math.max(0, Math.min(1, (t.y - ylo) / (yhi - ylo)));
    const base = t.n === FENCE ? [150, 95, 50] : t.n === LANTERN_ID ? [255, 245, 80] : t.n === SLAB ? [225, 190, 120] : [215, 175, 115];
    return base.map((v) => Math.min(255, Math.round(v * k)));
  });
}
export function renderSide(world, crop = null, scale = SCALE) {
  const front = new Map(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [k, n] of world) {
    if (n === AIR || n === JIGSAW) continue;
    const [x, y, z] = wdecode(k), c = x * S + y, cur = front.get(c);
    if (crop && (x < crop.x0 || x > crop.x1 || z < crop.z0 || z > crop.z1 || y < (crop.y0 ?? -1e9) || y > (crop.y1 ?? 1e9))) continue;
    if (!cur || cur.z < z) front.set(c, { z, n });
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return image(x1 - x0 + 1, y1 - y0 + 1, (px, py) => { const t = front.get((px + x0) * S + (y1 - py)); return t ? colour(t.n) : null; }, scale);
}

// ---- CLI ---------------------------------------------------------------------------------------------------------
export function runSeeds(data, count, first = 1) {
  const rows = [];
  for (let s = first; s < first + count; s++) {
    const res = simulate(data, s), ck = check(data, res);
    rows.push({ seed: s, res, ck, hash: layoutHash(res) });
  }
  return rows;
}
function main() {
  const count = parseInt(process.argv[2] ?? "20", 10), first = parseInt(process.argv[3] ?? "1", 10);
  const data = loadVillageData();
  const outDir = join(root, "..", "..", "temp", "village_sim");
  mkdirSync(outDir, { recursive: true });
  for (const f of readdirSync(outDir)) if (f.endsWith(".png")) unlinkSync(join(outDir, f));
  const rows = runSeeds(data, count, first);
  for (const row of rows) { // P7: the loop closer acts on the finished village (after the checks above), then the deck must still be walkable
    const n = Math.max(1, row.res.placed.flatMap(markerCells).length), shift = [(row.seed * 7) % 16, (row.seed * 11) % 16];
    row.lp = planLoops(row.res, row.ck.world, row.ck.states, { verify: true, start: (row.seed * 13) % n, shift });
    row.cov = discoveryCoverage(row.res, { shift });
    row.lpUnreach = walkability(row.res, row.ck.world, row.ck.states).unreachable.length;
    row.el = populateElves(row.res, row.lp.at, row.lp.rect);
    const walkBefore = walkability(row.res, row.ck.world, row.ck.states);
    row.fu = furnishVillage(row.el, row.ck.world, row.ck.states, row.lp.at, row.res, walkBefore);
    row.el.fail.push(...row.fu.fail);
    row.sc = clearShieldSim(row.ck.world, row.res.placed.flatMap(markerCells), row.lp.rect); // the runtime's final step: the whole shield goes
    if (row.sc.left) row.el.fail.push(`${row.sc.left} light_block_0 cells survive the shield clear (outside the village rect or Y band)`);
  }
  console.log(`max_depth ${data.structure.max_depth}`);
  console.log("seed pieces trees(tow) lvl straight balc look plug open crowns(sm) unreach overl ropeW decay oneWay noDest result");
  let bad = 0;
  const pad = (v, n) => String(v).padStart(n);
  for (const { seed, res, ck } of rows) {
    const ok = ck.fail.length === 0 && ck.info.ropeWrong === 0 && ck.info.decay === 0 && rows.find((r) => r.seed === seed).lpUnreach === 0 && rows.find((r) => r.seed === seed).lp.bad.length === 0 && rows.find((r) => r.seed === seed).el.fail.length === 0 && rows.find((r) => r.seed === seed).lp.ropeFeet.every((f) => f.onGround && !f.buried) && rows.find((r) => r.seed === seed).lp.floor.floating === 0 && rows.find((r) => r.seed === seed).lp.floor.onRope === 0; if (!ok) bad++;
    const k = ck.kinds;
    console.log(`${pad(seed, 4)} ${pad(res.placed.length, 6)} ${pad(`${k.trees}(${k.tower})`, 10)} ${pad(ck.levels, 3)} ${pad(k.straight, 8)} ${pad(k.balcony, 4)} ${pad(k.lookout, 4)} ${pad(k.plug, 4)} ${pad(ck.open, 4)} ${pad(`${k.crown}(${k.crownSmall})`, 10)} ${pad(ck.unreachable, 7)} ${pad(ck.overlaps, 5)} ${pad(ck.info.ropeWrong, 5)} ${pad(ck.info.decay, 5)} ${pad(ck.info.fenceOneWay, 9)} ${pad(ck.kinds.bridgesNoDest, 6)} ${ok ? "ok" : "FAIL"}`);
    for (const f of [...new Set(ck.fail)].slice(0, 6)) console.log(`       ! ${f}`);
    for (const f of rows.find((r) => r.seed === seed).el.fail) console.log(`       ! elves: ${f}`);
  }
  const avg = (f) => (rows.reduce((a, r) => a + f(r), 0) / rows.length).toFixed(1);
  const mm = (f) => `${Math.min(...rows.map(f))}/${avg(f)}/${Math.max(...rows.map(f))}`;
  console.log(`\nseeds ${rows.length}: failures ${bad}, distinct layouts ${new Set(rows.map((r) => r.hash)).size}`);
  console.log(`  pieces ${mm((r) => r.res.placed.length)} | trees ${mm((r) => r.ck.kinds.trees)} | towers avg ${avg((r) => r.ck.kinds.tower)} | levels used ${mm((r) => r.ck.levels)} (villages with 2+ levels: ${rows.filter((r) => r.ck.levels >= 2).length}/${rows.length})`);
  console.log(`  bridges straight ${avg((r) => r.ck.kinds.straight)} | balconies ${avg((r) => r.ck.kinds.balcony)} lookouts ${avg((r) => r.ck.kinds.lookout)} plugs ${avg((r) => r.ck.kinds.plug)} | open connectors ${avg((r) => r.ck.open)} (vertical ${avg((r) => r.ck.openVertical)}) | crowns ${avg((r) => r.ck.kinds.crown)}, small fallback ${avg((r) => r.ck.kinds.crownSmall)} | wardens per village (template entities) ${mm((r) => r.ck.kinds.wardens)}`);
  console.log(`  exits ending in railing ${avg((r) => r.ck.kinds.plug)} / braced balcony ${avg((r) => r.ck.kinds.balcony)} / lookout ${avg((r) => r.ck.kinds.lookout)} per village; bridges without a destination tree ${rows.reduce((a, r) => a + r.ck.kinds.bridgesNoDest, 0)}, unsupported balconies ${rows.reduce((a, r) => a + r.ck.kinds.unsupported, 0)}`);
  const lsum = (f) => rows.reduce((a, r) => a + f(r.lp), 0), kinds = {};
  for (const r of rows) for (const [k, v] of Object.entries(r.lp.byKind)) kinds[k] = (kinds[k] ?? 0) + v;
  const perV = (n) => (n / rows.length).toFixed(2), pct = (a, b) => `${(100 * a / Math.max(1, b)).toFixed(1)}%`;
  console.log(`  loop planner (budget ${PLAN.budget}, one run per village from one start marker): ${avg((r) => r.lp.merges)} merges per village (villages with one ${rows.filter((r) => r.lp.merges).length}/${rows.length}, cap ${PLAN.mergeCap}, not part of the budget), ${avg((r) => r.lp.loops)} links per village, villages with a link ${rows.filter((r) => r.lp.loops).length}/${rows.length} (${pct(rows.filter((r) => r.lp.loops).length, rows.length)}); per village ` +
    `${Object.entries(kinds).map(([k, v]) => `${k} ${perV(v)}`).join(", ")}; landings with pier ${avg((r) => r.lp.landings)}`);
  console.log(`  markers per village ${mm((r) => r.lp.markers)}; start-marker run found all of them in ${rows.filter((r) => r.lp.complete).length}/${rows.length} villages; area rounds ${mm((r) => r.lp.rounds)}, biggest area ${mm((r) => r.lp.chunks)} chunks; errors ${rows.filter((r) => r.lp.error).length}; ` +
    `every marker as the first one: ${rows.reduce((a, r) => a + r.cov.complete, 0)}/${rows.reduce((a, r) => a + r.cov.starts, 0)} starts find the whole village (worst miss ${Math.max(...rows.map((r) => r.cov.worst))} markers), most chunks ${Math.max(...rows.map((r) => r.cov.maxChunks))}, most rounds ${Math.max(...rows.map((r) => r.cov.rounds))}`);
  console.log(`  unreachable walk cells after the links ${rows.reduce((a, r) => a + r.lpUnreach, 0)}; links failing the walk / light checks ${lsum((l) => l.bad.length)}; candidates per village ${avg((r) => r.lp.nRaw)}`);
  const nEl = rows.filter((r) => r.el.elves === PROFESSIONS.length + r.el.healer2).length, hp = (f) => rows.reduce((a, r) => a + f(r.el), 0);
  console.log(`  elves: all five in ${nEl}/${rows.length} villages | own tree 4+ in ${pct(rows.filter((r) => r.el.ownTree >= 4).length, rows.length)} | second healer in ${rows.filter((r) => r.el.healer2).length}/${rows.length} | outer trees ${mm((r) => r.el.outer)} | reserves used mean/max ${(hp((e) => e.onReserve) / rows.length).toFixed(2)}/${Math.max(...rows.map((r) => r.el.onReserve))} | homes with room >= ${HOME_MIN}x${HOME_MIN}: ${pct(hp((e) => e.homeRoom), hp((e) => e.ownTree))}`);
  const fk = {}; for (const r of rows) for (const k of r.fu.ks) fk[k] = (fk[k] ?? 0) + 1;
  const per = {}; for (const r of rows) for (const [p, v] of Object.entries(r.fu.by)) { const t = per[p] ?? (per[p] = { homes: 0, framed: 0, blocks: 0, structures: 0, dropped: 0 }); for (const key of Object.keys(t)) t[key] += v[key]; }
  console.log(`  homes furnished (pavilion k ${JSON.stringify(fk)}), per profession found/homes, blocks + structures per home, groups dropped for lack of room:`);
  for (const [p, t] of Object.entries(per)) console.log(`    ${p.padEnd(12)} ${t.framed}/${t.homes}  ${(t.blocks / Math.max(1, t.framed)).toFixed(1)} + ${(t.structures / Math.max(1, t.framed)).toFixed(1)}  dropped ${t.dropped}`);
  console.log(`  shield clear (final step): slices per village ${mm((r) => r.sc.slices)}, light_block_0 cells cleared per village ${mm((r) => r.sc.cells)}, left over ${rows.reduce((a, r) => a + r.sc.left, 0)}, Y band ${[...new Set(rows.map((r) => `${r.sc.band.y1 - r.sc.band.y0 + 1}`))].join("/")} layers`);
  const feet = rows.flatMap((r) => r.lp.ropeFeet);
  const ropeFits = (r) => r.lp.repairs.filter((p) => p.kind === "rope"), flares = rows.flatMap((r) => r.lp.repairs.filter((p) => p.kind === "flare"));
  const caps=rows.flatMap(r=>r.lp.repairs.filter(p=>p.kind==="railcap"));
  console.log(`  repairs (unused exits): ${caps.length} mouths closed, ${caps.reduce((n,p)=>n+p.rails,0)} missing rails added`);
  console.log(`  repairs (rope fit): ${rows.reduce((a, r) => a + ropeFits(r).length, 0)} ropes fitted (buried ${rows.reduce((a, r) => a + ropeFits(r).reduce((b, p) => b + p.buried, 0), 0)}, hung ${rows.reduce((a, r) => a + ropeFits(r).reduce((b, p) => b + p.hung, 0), 0)} pieces); rope bottoms ${feet.length}, not on the ground ${feet.filter((f) => !f.onGround).length}, buried in terrain ${feet.filter((f) => f.buried).length}`);
  if (process.env.FLARE_LOG) console.log(rows.flatMap((r) => r.lp.flareLog).slice(0, 12).join("\n"));
  console.log(`  repairs (root flares at the pillars): ${flares.length} pillars fitted in ${rows.length} villages (${(flares.length / rows.length).toFixed(2)} per village), roots ${flares.reduce((a, p) => a + p.roots, 0)} (${flares.reduce((a, p) => a + p.logs, 0)} logs), skipped/errors ${rows.reduce((a, r) => a + r.lp.flareLog.length, 0)}`);
  const clears = rows.flatMap((r) => r.lp.repairs.filter((p) => p.kind === "pillarclear"));
  console.log(`  repairs (bare pillar feet): ${clears.length} pillars cleared, leaves ${clears.reduce((a, p) => a + p.leaves, 0)}, twigs ${clears.reduce((a, p) => a + p.twigs, 0)}`);
  const fl = rows.map((r) => r.lp.floor), flSum = (f) => fl.reduce((a, q) => a + f(q), 0), mix = {};
  for (const q of fl) for (const [k, v] of Object.entries(q.byId)) mix[k.replace(/^.*:/, "")] = (mix[k.replace(/^.*:/, "")] ?? 0) + v;
  console.log(`  repairs (forest floor): blocks per village ${mm((r) => r.lp.floor.n)}, floating ${flSum((q) => q.floating)}, on a rope foot's 3x3 ${flSum((q) => q.onRope)}; mix per village ${Object.entries(mix).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / rows.length).toFixed(1)}`).join(", ")}`);
  const sum = (f) => rows.reduce((a, r) => a + f(r.ck.info), 0);
  console.log(`  totals: unreachable walk cells ${rows.reduce((a, r) => a + r.ck.unreachable, 0)}, overlaps ${rows.reduce((a, r) => a + r.ck.overlaps, 0)}, wrong ropes ${sum((i) => i.ropeWrong)}/${sum((i) => i.ropes)}, ` +
    `decaying leaves ${sum((i) => i.decay)}/${sum((i) => i.leaves)}, one-way fence links (open ends only) ${sum((i) => i.fenceOneWay)} (dangling stub ends ${sum((i) => i.fenceDangling)}), near-miss ends ${sum((i) => i.nearMiss)}`);
  rows.slice(0, 6).forEach(({ seed, ck }, i) => {
    writeFileSync(join(outDir, `seed${seed}_top.png`), renderTop(ck.world));
    if (i === 0) writeFileSync(join(outDir, `seed${seed}_side.png`), renderSide(ck.world));
  });
  console.log(`PNGs: ${outDir}`);
  process.exit(bad ? 1 : 0);
}
// realpath: C:\mcmods is a junction, so argv[1] and import.meta.url can name the same file differently
if (process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) main();
