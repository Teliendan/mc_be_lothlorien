// The central tree over water (owner). Bedrock cannot keep a village out of a lake, so the repairs (village_repair.js repairGen) look at the water under the
// rope: a pond of at most POND.area surface cells is filled with ground before the trunk is rooted; anything bigger gets a small harbour once trunk and
// rope stand: a landing at the foot of the rope, a low jetty on one side of it, a Mallorn boat in the corner between them.
// Pure and deterministic. Planted pots, cushions and the boat are no plain blocks: `things`, placed by village_populate.js placeThingsGen.
//
// Harbour coordinates: u = out from the trunk axis on the rope side (the rope hangs at u 3, v 0), v = sideways (the jetty on its negative side, mirrored when the
// shore is in the way), h = height over the water row (h 1 = the deck row). The approved picture's numbers; docs/VILLAGES.md "Harbour".
import { pace, drive } from "./village_geom.js";
import { ROPE_ID, OFFSETS, WET, LAVA, SOFT, isAir, isGround, isLog } from "./village_blocks.js";

// area: the harbour and free water round its boat need about 12 x 12. fill: how deep a pond is filled (the water of a deeper hole stays under the ground).
export const POND = { area: 150, fill: 8 };
const N = "tel_lothlorien:", AIR = "minecraft:air";
const PLANKS = `${N}mallorn_planks`, TRIM = `${N}mallorn_heartwood_planks`, SLAB = `${N}mallorn_slab`, FENCE = `${N}mallorn_fence`, LOG = `${N}mallorn_log`, POST = `${N}mallorn_stripped_log`;
const GOLD = `${N}elven_lantern_heartwood`, SILVER = `${N}elven_lantern`, JAR = `${N}firefly_jar`, BOAT = `${N}mallorn_boat`;
const UP = { "minecraft:block_face": "up" }, LOW = { "minecraft:vertical_half": "bottom" }, NONE = {};
const AROUND = [...OFFSETS, [1, 1], [1, -1], [-1, 1], [-1, -1]];
const isWater = (n) => WET(n) && !LAVA(n), isLeaf = (n) => /leaves/.test(n ?? "");
const open = (n) => isAir(n) || SOFT.test(n ?? "") || isLeaf(n) || n === ROPE_ID; // the harbour may take the cell

// The water under the rope column that has `top` as its upper piece: the height of its surface, or null (ground, or not loaded).
function* waterUnderGen(at, top, due) {
  for (let y = top.y; ; y--) {
    const n = at(top.x, y, top.z);
    if (due()) yield "pond";
    if (isWater(n)) return y;
    if (!open(n)) return null;
  }
}

// -> null (the rope ends over ground) | { lake: true, water } | { water, area, blocks } = the fill of the whole pond
export const planPond = (at, top) => drive(planPondGen(at, top));
export function* planPondGen(at, top) {
  const due = pace(at), water = yield* waterUnderGen(at, top, due);
  if (water === null) return null;
  const seen = new Set([`${top.x},${top.z}`]), cells = [[top.x, top.z]];
  let area = 1;
  for (let i = 0; i < cells.length; i++) for (const [a, b] of AROUND) {
    const x = cells[i][0] + a, z = cells[i][1] + b, k = `${x},${z}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const n = at(x, water, z);
    if (due()) yield "pond";
    if (n === undefined) return { lake: true, water }; // past the loaded area
    if (!isWater(n) && !isLog(n)) continue; // a root or a trunk in the water is part of the pond, the search goes on behind it
    cells.push([x, z]);
    if (isWater(n) && ++area > POND.area) return { lake: true, water };
  }
  const blocks = [];
  for (const [x, z] of cells) {
    if (SOFT.test(at(x, water + 1, z) ?? "")) blocks.push({ x, y: water + 1, z, id: AIR, states: NONE }); // a lily pad
    for (let y = water; y > water - POND.fill; y--) {
      const n = at(x, y, z);
      if (due()) yield "pond";
      if (isWater(n)) blocks.push({ x, y, z, id: y === water ? "minecraft:grass_block" : "minecraft:dirt", states: NONE });
      else if (!isLog(n)) break;
    }
  }
  return { water, area, blocks };
}

// half the width of the landing per u: [from, to] on both sides of the axis (the trunk stands in the gap at u 2)
const HALF = [[2, 2, 3], [3, 0, 3], [4, 0, 3], [5, 0, 3], [6, 0, 2], [7, 0, 1]];
const LANDING = HALF.flatMap(([u, from, to]) => { const out = []; for (let v = -to; v <= to; v++) if (Math.abs(v) >= from) out.push([u, v]); return out; });
const JETTY = [[6, -3], ...[7, 8, 9, 10, 11, 12, 13].flatMap((u) => [[u, -3], [u, -2]])];
const BERTH = [8, 9, 10, 11, 12, 13, 14].flatMap((u) => [-1, 0, 1].map((v) => [u, v])); // the boat and its way out
const LANDING_PILES = [[2, 3], [2, -3], [5, 3], [5, -3], [7, 1]], JETTY_PILES = [[9, -3], [13, -3], [13, -2]];
const LILIES = [[8, 4], [9, 5], [6, 5], [12, 4], [3, 6], [9, -5], [6, -6]];
const BOAT_AT = { u: 10.7, v: 0.1 };
const HEADROOM = 3, MAX_TAKEN = 12; // landing cells the shore or the roots may take (of 32) before the place is no harbour

// top: the rope's upper piece; water: the surface height. -> { blocks, things: [{ kind: "pot" | "cushion" | "boat", x, y, z, structure | yaw }], jetty } | { skip: reason }
export const planHarbor = (at, top, water) => drive(planHarborGen(at, top, water));
export function* planHarborGen(at, top, water) {
  const due = pace(at), wall = OFFSETS.find(([a, b]) => isLog(at(top.x + a, top.y, top.z + b)) && isLog(at(top.x + a, top.y - 1, top.z + b)));
  if (!wall) return { skip: "no trunk behind the rope" };
  const du = [-wall[0], -wall[1]], axis = [top.x - 3 * du[0], top.z - 3 * du[1]];
  let side = ((top.x * 31 + top.z * 17) & 1) ? 1 : -1; // either side, by position
  const X = (u, v, s = side) => axis[0] + du[0] * u - du[1] * v * s, Z = (u, v, s = side) => axis[1] + du[1] * u + du[0] * v * s;
  const read = (u, h, v, s) => at(X(u, v, s), water + h, Z(u, v, s));
  const clear = function* (u, v, s) { for (let h = 2; h <= 1 + HEADROOM; h++) { if (due()) yield "harbor"; if (!open(read(u, h, v, s))) return false; } return true; };
  // in shallow water the trunk's own roots stand up through the landing: it takes their place (a log that goes on above the headroom is a trunk or a pillar, not a root)
  const free = function* (u, v) {
    const root = !isLog(read(u, 2 + HEADROOM, v));
    for (let h = 1; h <= 1 + HEADROOM; h++) { const n = read(u, h, v); if (due()) yield "harbor"; if (!open(n) && !(root && isLog(n))) return false; }
    return true;
  };

  // the landing: a shore as high as the deck is part of it, roots stand through it; the way from the rope to the edge must be free
  const deck = new Set(), K = (u, v) => `${u},${v * side}`; // keyed without the mirror: the side may still change
  let taken = 0;
  for (const [u, v] of LANDING) {
    const n = read(u, 1, v);
    if (n === undefined) return { skip: "not loaded" };
    if (yield* free(u, v)) { deck.add(K(u, v)); continue; }
    taken++;
    if (Math.abs(v) <= 1 && !(isGround(n) && (yield* clear(u, v)))) return { skip: "the way from the rope is blocked" };
  }
  if (taken > MAX_TAKEN) return { skip: `the shore takes ${taken} cells of the landing` };

  // the jetty and the boat: open water on this side, else on the other one, else the landing alone
  const fits = function* (s) {
    for (const [u, v] of JETTY) if (!isWater(read(u, 0, v, s)) || !open(read(u, 1, v, s)) || !(yield* clear(u, v, s))) return false;
    for (const [u, v] of BERTH) for (const h of [0, 1, 2]) { const n = read(u, h, v, s); if (due()) yield "harbor"; if (h ? !(isAir(n) || SOFT.test(n ?? "")) : !isWater(n)) return false; }
    return true;
  };
  let jetty = yield* fits(side);
  if (!jetty) { side = -side; jetty = yield* fits(side); }

  const blocks = [], things = [], put = (u, h, v, id, states = NONE) => blocks.push({ x: X(u, v), y: water + h, z: Z(u, v), id, states });
  const has = (u, v) => deck.has(K(u, v));
  // piles down to the bed, two blocks in
  const pile = function* (u, v) {
    const x = X(u, v), z = Z(u, v);
    let y = water;
    for (; isWater(at(x, y, z)); y--) { blocks.push({ x, y, z, id: LOG, states: UP }); if (due()) yield "harbor"; }
    if (y < water && isGround(at(x, y, z))) blocks.push({ x, y, z, id: LOG, states: UP });
  };
  for (const [u, v] of LANDING) {
    if (!has(u, v)) continue;
    const rim = OFFSETS.some(([a, b]) => !LANDING.some(([p, q]) => p === u + a && q === v + b) && !(u + a <= 2 && Math.abs(v + b) <= 2));
    put(u, 1, v, rim ? TRIM : PLANKS);
    for (let h = 2; h <= 1 + HEADROOM; h++) { const n = read(u, h, v); if (isLeaf(n) || isLog(n) || SOFT.test(n ?? "")) put(u, h, v, AIR); }
    if (due()) yield "harbor";
  }
  for (const [u, v] of LANDING_PILES) if (has(u, v)) yield* pile(u, v);
  for (const v of [3, -3]) {
    for (const u of [2, 3, 4]) if (has(u, v)) put(u, 2, v, FENCE);
    if (has(5, v)) { put(5, 2, v, FENCE); put(5, 3, v, FENCE); put(5, 4, v, GOLD, UP); }
  }
  if (has(2, -3)) put(2, 3, -3, JAR, UP);
  if (has(2, 2)) put(2, 2, 2, "minecraft:barrel", { facing_direction: 1, open_bit: false });
  if (has(2, -2)) put(2, 2, -2, "minecraft:decorated_pot", { direction: 0 });
  put(5, 4, 0, "minecraft:light_block_13"); // the rope's corner lies in the shade of the trunk, the front edge far from both lamps
  const thing = (kind, u, h, v, rest) => things.push({ kind, x: X(u, v), y: water + h, z: Z(u, v), ...rest });
  if (has(4, -3)) thing("pot", 4, 3, -3, { structure: `${N}furnish/pot_elanor` });
  if (has(3, 3)) thing("pot", 3, 3, 3, { structure: `${N}furnish/pot_niphredil` });
  for (const u of [4, 5]) if (has(u, 2)) thing("cushion", u, 2, 2, { structure: `${N}furnish/cushion_12` });
  if (jetty) {
    for (const [u, v] of JETTY) { put(u, 1, v, SLAB, LOW); for (let h = 2; h <= 1 + HEADROOM; h++) { const n = read(u, h, v); if (isLeaf(n)) put(u, h, v, AIR); } if (due()) yield "harbor"; }
    for (const [u, v] of JETTY_PILES) yield* pile(u, v);
    for (const u of [9, 13]) for (const h of [1, 2]) put(u, h, -3, POST, UP); // mooring posts
    put(9, 3, -3, JAR, UP); put(13, 3, -3, SILVER, UP);
    // the bow (model +x) lies 90 degrees left of the entity's yaw, as a rider looks; yaw 0 = south, 90 = west
    const out = Math.atan2(-du[0], du[1]) * 180 / Math.PI, bx = axis[0] + 0.5 + du[0] * BOAT_AT.u - du[1] * BOAT_AT.v * side, bz = axis[1] + 0.5 + du[1] * BOAT_AT.u + du[0] * BOAT_AT.v * side;
    things.push({ kind: "boat", id: BOAT, x: bx, y: water + 1, z: bz, yaw: ((out + 90 + 180 + 360) % 360) - 180 });
  }
  for (const [u, v] of LILIES) if (isWater(read(u, 0, v)) && isAir(read(u, 1, v))) put(u, 1, v, "minecraft:waterlily");
  return { blocks, things, jetty };
}
