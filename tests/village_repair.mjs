import { test, finish } from './test_helpers.mjs';
import assert from "node:assert/strict";
import { PLANKS } from "../tools/village_sim.mjs";
import * as PL from "../lothlorien_bp/scripts/village_planner.js";
import * as RP from "../lothlorien_bp/scripts/village_repair.js";

const LEAF = "tel_lothlorien:mallorn_leaves", AIR = "minecraft:air";
const at = (t, x, y, z) => t.blocks.get(`${x},${y},${z}`)?.name;
const flat = () => 64;
const HROPE = RP.ROPE_ID, WALLS = { north: [0, 1], south: [0, -1], east: [-1, 0], west: [1, 0] };
function ropeWorld(face, { top = -1, ropeBottom = 0, deckY = 16, extra = {}, wallFrom = -20 } = {}) {
  const w = new Map(), [wx, wz] = WALLS[face], [fx, fz] = [-wx, -wz], px = 5, pz = 5;
  const terrain = (x, y, z) => (y > top ? "minecraft:air" : y === top ? "minecraft:grass_block" : "minecraft:dirt");
  const cells = new Map();
  for (let y = wallFrom; y <= deckY + 3; y++) cells.set(`${px + wx},${y},${pz + wz}`, "tel_lothlorien:mallorn_log");
  for (let y = ropeBottom; y <= deckY; y++) cells.set(`${px},${y},${pz}`, HROPE);
  for (const [k, v] of Object.entries(extra)) cells.set(k.replace("X", px).replace("Z", pz), v);
  const at = (x, y, z) => { const v = cells.get(`${x},${y},${z}`); return v !== undefined ? (v === "UNLOADED" ? undefined : v) : terrain(x, y, z); };
  return { at, top: { x: px, y: deckY, z: pz }, face, front: [fx, fz] };
}
const PILLAR_LOG = "tel_lothlorien:mallorn_log";
function pillarWorld({ ground = () => -1, bottom = -12, deck = 16, extra = {} } = {}) { // plus-shaped pillar at 5,5 from `bottom` up to deck - 1; terrain: grass at ground(x, z), dirt below, air above
  const cells = new Map(), cx = 5, cz = 5;
  for (let y = bottom; y < deck; y++) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) cells.set(`${cx + a},${y},${cz + b}`, PILLAR_LOG);
  for (const [k, v] of Object.entries(extra)) cells.set(k, v);
  const at = (x, y, z) => { const v = cells.get(`${x},${y},${z}`); if (v !== undefined) return v === "UNLOADED" ? undefined : v; const g = ground(x, z); return y > g ? "minecraft:air" : y === g ? "minecraft:grass_block" : "minecraft:dirt"; };
  return { at, marker: [cx + 3, deck, cz], pillar: { x: cx, z: cz, y: deck } };
}
const woodNeighbours = (blocks, x, y, z, pillar) => { // wood cells among the 26 neighbours, the pillar plus not counted
  const set = new Set(blocks.map((b) => `${b.x},${b.y},${b.z}`)); let n = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    if ((a || b || c) && set.has(`${x + a},${y + b},${z + c}`) && !(pillar.x === x + a && Math.abs(pillar.z - (z + c)) <= 1) && !(pillar.z === z + c && Math.abs(pillar.x - (x + a)) <= 1)) n++;
  }
  return n;
};
const deck = (w, d, extra = {}) => (x, y, z) => { // a hand-made deck: planks at y 0, air at y 1..3, anything else unloaded
  if (x < 0 || z < 0 || x >= w || z >= d) return undefined;
  if (extra[`${x},${y},${z}`]) return extra[`${x},${y},${z}`];
  return y === 0 ? PLANKS : y >= 1 && y <= 3 ? "minecraft:air" : undefined;
};

test("rope fit: flat ground with the lowest piece in the top block (the old start height) - the piece becomes grass, the rope ends on the grass", () => {
  const w = ropeWorld("north", { top: -1, ropeBottom: -1 }), r = RP.planRopeFit(w.at, w.top);
  assert.equal(r.buried, 1); assert.equal(r.hung, 0);
  assert.deepEqual(r.blocks.map((b) => [b.y, b.id]), [[-1, "minecraft:grass_block"]]);
});

test("rope fit: nothing to do when the rope stands on the first air cell (the new start height); ground 4 below hangs 4 pieces with the face of the wall", () => {
  const flat = ropeWorld("north", { top: -1, ropeBottom: 0 });
  assert.deepEqual(RP.planRopeFit(flat.at, flat.top).blocks, []);
  const low = ropeWorld("north", { top: -5, ropeBottom: 0 }), r = RP.planRopeFit(low.at, low.top);
  assert.equal(r.hung, 4); assert.deepEqual(r.blocks.map((b) => b.y), [-1, -2, -3, -4]);
  assert.ok(r.blocks.every((b) => b.id === HROPE && b.states["minecraft:cardinal_direction"] === "north"));
});

test("rope fit: ground 3 above (slope) replaces 3 pieces with the blocks in front of them; a short plant under the rope is replaced, water stops it; unloaded errors", () => {
  const hill = ropeWorld("north", { top: 2, ropeBottom: 0 }), r = RP.planRopeFit(hill.at, hill.top);
  assert.equal(r.buried, 3); assert.deepEqual(r.blocks.map((b) => [b.y, b.id]), [[0, "minecraft:dirt"], [1, "minecraft:dirt"], [2, "minecraft:grass_block"]]);
  const grass = ropeWorld("north", { top: -3, ropeBottom: 0, extra: { "X,-1,Z": "minecraft:short_grass" } });
  assert.equal(RP.planRopeFit(grass.at, grass.top).hung, 2, "the grass cell and the air under it, then the ground");
  const wet = ropeWorld("north", { top: -5, ropeBottom: 0, extra: { "X,-1,Z": "minecraft:water" } });
  assert.deepEqual(RP.planRopeFit(wet.at, wet.top).blocks, [], "rope stops above water");
  const gone = ropeWorld("north", { top: -5, ropeBottom: 0, extra: { "X,-1,Z": "UNLOADED" } });
  assert.match(RP.planRopeFit(gone.at, gone.top).error, /unloaded/);
  const noWall = ropeWorld("north", { top: -5, ropeBottom: 0, wallFrom: -1 });
  assert.equal(RP.planRopeFit(noWall.at, noWall.top).hung, 1, "the wall stops ending at -1: hangs only one piece");
});

test("rope fit: our own flower in front of or under the rope is a plant, not the ground", () => {
  const flower = "tel_lothlorien:niphredil";
  const front = ropeWorld("north", { top: 0, ropeBottom: 0, extra: { [`X,1,${5 - 1}`]: flower } }), r = RP.planRopeFit(front.at, front.top);
  assert.deepEqual(r.blocks.map((b) => [b.y, b.id]), [[0, "minecraft:grass_block"]], "only the piece in the ground");
  const under = ropeWorld("north", { top: -3, ropeBottom: 0, extra: { "X,-2,Z": flower } });
  assert.equal(RP.planRopeFit(under.at, under.top).hung, 2, "hangs through the flower down to the ground");
});

test("rope fit: all four rotations derive the face from the wall; repairGen finds the rope in the deck layer and applies it to the overlay", () => {
  for (const face of ["north", "south", "east", "west"]) {
    const w = ropeWorld(face, { top: -4, ropeBottom: 0 }), r = RP.planRopeFit(w.at, w.top);
    assert.equal(r.hung, 3, face); assert.ok(r.blocks.every((b) => b.states["minecraft:cardinal_direction"] === face), `${face}: face from the wall`);
    const reader = PL.boundedReader(w.at, { x0: -30, x1: 30, z0: -30, z1: 30 }), ov = PL.overlay(reader), log = [];
    const reps = PL.drive(RP.repairGen(ov, [[5, 16, 5]], { rect: { x0: -30, x1: 30, z0: -30, z1: 30 }, log }));
    assert.equal(reps.length, 1); assert.equal(reps[0].hung, 3); assert.equal(ov(5, -3, 5), HROPE, "the overlay sees the new piece");
    assert.deepEqual(PL.drive(RP.repairGen(ov, [[5, 16, 5]], { rect: { x0: -30, x1: 30, z0: -30, z1: 30 } })), [], "idempotent: a second run changes nothing");
    assert.equal(PL.drive(RP.repairGen(ov, [[5, 16, 5]], { rect: { x0: -30, x1: 30, z0: -30, z1: 30 }, repairs: false })).length, 0, "repairs: false turns them off");
  }
});

test("root flare: findPillar finds the plus-shaped pillar 3 or 4 cells from a marker, and not a 3x3 trunk", () => {
  const w = pillarWorld();
  assert.deepEqual(RP.findPillar(w.at, w.marker), w.pillar);
  assert.deepEqual(RP.findPillar(w.at, [5, 16, 9]), w.pillar, "4 cells away (the 9-wide lookout), another axis");
  assert.deepEqual(RP.findPillar(w.at, [5, 16, 10]), w.pillar, "5 cells away (the 11-wide lookout)");
  assert.equal(RP.findPillar(w.at, [5, 16, 13]), null);
  const trunk = pillarWorld({ extra: Object.fromEntries([[6, 6], [4, 4], [6, 4], [4, 6]].map(([x, z]) => [`${x},15,${z}`, PILLAR_LOG])) });
  assert.equal(RP.findPillar(trunk.at, trunk.marker), null, "diagonal logs = a trunk, not a pillar");
});

test("root flare: flat ground gives 2-4 thin roots lying on the ground, sideways logs, no wood mass; a second run adds nothing", () => {
  const w = pillarWorld(), f = RP.planFlare(w.at, w.pillar);
  assert.ok(f.roots >= 2 && f.roots <= 4, `roots ${f.roots}`);
  for (const b of f.blocks) {
    assert.equal(b.id, PILLAR_LOG); assert.match(b.states["minecraft:block_face"], /^(east|south)$/);
    assert.equal(b.y, 0, "first cell above the grass at -1");
    assert.ok(woodNeighbours(f.blocks, b.x, b.y, b.z, w.pillar) <= 2, `wood mass at ${b.x},${b.y},${b.z}`);
    assert.ok(Math.abs(b.x - 5) + Math.abs(b.z - 5) <= 3 && Math.abs(b.x - 5) + Math.abs(b.z - 5) >= 2, "1-2 cells out from the arm");
  }
  const reader = PL.boundedReader(w.at, { x0: -30, x1: 30, z0: -30, z1: 30 }), ov = PL.overlay(reader);
  const first = PL.drive(RP.repairGen(ov, [w.marker], { rect: { x0: -30, x1: 30, z0: -30, z1: 30 } }));
  assert.equal(first.filter((p) => p.kind === "flare").length, 1);
  assert.deepEqual(PL.drive(RP.repairGen(ov, [w.marker], { rect: { x0: -30, x1: 30, z0: -30, z1: 30 } })), [], "idempotent");
  assert.deepEqual(RP.planFlare(w.at, w.pillar).blocks, f.blocks, "deterministic");
});

test("root flare: on a slope every root lies on the ground of its own column; plants and water are replaced, solid cells are not; a far pit gets no root", () => {
  const slope = pillarWorld({ ground: (x) => -1 + Math.floor((x - 5) / 2) }), f = RP.planFlare(slope.at, slope.pillar);
  assert.ok(f.blocks.length >= 2);
  for (const b of f.blocks) assert.equal(b.y, -1 + Math.floor((b.x - 5) / 2) + 1, `root at ${b.x} on the ground of its column`);
  const grass = pillarWorld({ extra: { "7,0,5": "minecraft:short_grass", "3,0,5": "minecraft:stone", "5,0,7": "minecraft:short_grass", "5,0,3": "minecraft:short_grass" } }), g = RP.planFlare(grass.at, grass.pillar);
  assert.ok(!g.blocks.some((b) => b.x === 3 && b.z === 5), "no root into a solid cell");
  const wet = pillarWorld({ extra: { "5,-1,7": "minecraft:water", "5,-1,3": "minecraft:water" } }), w2 = RP.planFlare(wet.at, wet.pillar);
  assert.ok(w2.blocks.filter((b) => b.x === 5 && Math.abs(b.z - 5) === 2).every((b) => b.y === -1), "a root in a puddle lies on its bottom");
  const pit = pillarWorld({ ground: (x) => (x === 7 ? -9 : -1) }), p = RP.planFlare(pit.at, pit.pillar);
  assert.ok(!p.blocks.some((b) => b.x >= 7), "no root into a pit");
});

test("root flare: a pillar that ends above the ground, unloaded cells and missing ground are skipped, not guessed", () => {
  const short = pillarWorld({ bottom: 6 }), s = RP.planFlare(short.at, short.pillar);
  assert.match(s.skip, /ends above the ground/);
  assert.match(RP.planFlare(pillarWorld({ extra: { "7,-1,5": "UNLOADED" } }).at, pillarWorld().pillar).error ?? "", /unloaded/);
  assert.match(RP.planFlare(pillarWorld({ ground: () => -500 }).at, pillarWorld().pillar).skip, /no ground/);
  // the repair pass no longer skips it: root down carries the short pillar to the ground first (owner), then it flares
  const log = [], out = PL.drive(RP.repairGen(PL.overlay(PL.boundedReader(short.at, { x0: -30, x1: 30, z0: -30, z1: 30 })), [short.marker], { rect: { x0: -30, x1: 30, z0: -30, z1: 30 }, log }));
  assert.ok(out.some((p) => p.kind === "rootdown") && out.some((p) => p.kind === "flare") && !log.some((l) => /^flare 5,5: skipped/.test(l)), log.join("|"));
});

test("pillar foot: no decoration leaves from the ground up to ground + 4 round the pillar; leaves above, buried leaves and foreign blocks stay; a twig whose tip is in the band goes", () => {
  const LEAF = "tel_lothlorien:mallorn_leaves", extra = {};
  for (const y of [-1, 0, 1, 2, 3, 4, 5, 6, 9]) { extra[`7,${y},6`] = LEAF; extra[`3,${y},4`] = LEAF; extra[`5,${y},8`] = LEAF; } // ivy beside the arms (ground block at -1)
  extra["8,2,5"] = "minecraft:stone"; extra["6,2,6"] = "minecraft:oak_leaves"; extra["15,2,5"] = LEAF; // a foreign block, a vanilla leaf, a leaf far outside the ring
  // a low twig: out from the +x arm at y 1, up to y 3, its tuft round it; a high twig: out at y 8, up to 10
  extra["7,1,5"] = PILLAR_LOG; extra["7,2,5"] = PILLAR_LOG; extra["7,3,5"] = PILLAR_LOG; extra["9,3,6"] = LEAF; extra["7,4,4"] = LEAF;
  extra["3,8,5"] = PILLAR_LOG; extra["3,9,5"] = PILLAR_LOG; extra["3,10,5"] = PILLAR_LOG; extra["3,11,5"] = LEAF;
  const w = pillarWorld({ extra }), c = RP.planPillarClear(w.at, w.pillar, -1);
  assert.ok(c.blocks.every((b) => b.id === "minecraft:air"));
  const gone = new Set(c.blocks.map((b) => `${b.x},${b.y},${b.z}`));
  for (const x of [7, 3, 5]) for (const y of [0, 1, 2, 3]) { const z = x === 7 ? 6 : x === 3 ? 4 : 8; assert.ok(gone.has(`${x},${y},${z}`), `leaf ${x},${y},${z} cleared`); }
  for (const k of ["7,-1,6", "7,5,6", "7,6,6", "7,9,6", "3,4,4", "5,4,8", "3,5,4", "5,9,8", "8,2,5", "6,2,6", "15,2,5", "3,8,5", "3,9,5", "3,11,5"]) assert.ok(!gone.has(k), `${k} stays`);
  for (const k of ["7,1,5", "7,2,5", "7,3,5", "9,3,6", "7,4,4"]) assert.ok(gone.has(k), `${k} (low twig and its tuft) removed`);
  assert.equal(c.twigs, 1);
  const ov = PL.overlay(PL.boundedReader(w.at, { x0: -30, x1: 30, z0: -30, z1: 30 })), rect = { x0: -30, x1: 30, z0: -30, z1: 30 };
  const first = PL.drive(RP.repairGen(ov, [w.marker], { rect }));
  assert.equal(first.filter((p) => p.kind === "pillarclear").length, 1);
  assert.equal(first.filter((p) => p.kind === "flare").length, 1, "the roots still come");
  for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) assert.ok(ov(5 + dx, 0, 5 + dz) !== LEAF);
  assert.deepEqual(PL.drive(RP.repairGen(ov, [w.marker], { rect })), [], "idempotent: the roots are not taken for twigs");
  assert.equal(RP.planPillarClear(pillarWorld().at, w.pillar, -1).blocks.length, 0, "a bare pillar: nothing to do");
});

test("pillar in a lake: bare from the bed to 4 above the surface, roots on the bed, no air pocket and no hole in the bed", () => {
  const LEAF = "tel_lothlorien:mallorn_leaves", WATER = "minecraft:water", rect = { x0: -30, x1: 30, z0: -30, z1: 30 };
  const RING = [[2, 0], [1, 1], [0, 2], [-1, 1], [-2, 0], [-1, -1], [0, -2], [1, -1], [3, 0], [0, 3], [-3, 0], [0, -3]];
  for (const [bed, surface] of [[-11, -1], [-30, -1], [-3, -1]]) for (const slope of [0, 1]) { // the pillar ends at -12: root down carries it on where the bed is lower
    const ground = (x) => bed + (slope ? Math.floor((x - 5) / 2) : 0), extra = {};
    for (const [a, b] of RING) for (let y = -14; y <= 12; y++) extra[`${5 + a},${y},${5 + b}`] = LEAF; // ivy all the way, also where the bed buries it
    for (let y = -2; y <= 1; y++) extra[`8,${y},5`] = PILLAR_LOG; // a twig through the surface
    const dry = pillarWorld({ ground, extra }), at = (x, y, z) => { const n = dry.at(x, y, z); return n === "minecraft:air" && y <= surface ? WATER : n; };
    const ov = PL.overlay(PL.boundedReader(at, rect)), log = [], out = PL.drive(RP.repairGen(ov, [dry.marker], { rect, log })), name = `bed ${bed}, slope ${slope}`;
    const flare = out.find((p) => p.kind === "flare");
    assert.ok(flare?.blocks.length >= 2, `${name}: roots; ${log.join("|")}`);
    for (const b of flare.blocks) assert.ok(b.y === ground(b.x) + 1 || (slope && b.y === ground(b.x)), `${name}: root at ${b.x},${b.y},${b.z} on the bed (or flush in it, in place of a leaf)`);
    for (let x = 1; x <= 9; x++) for (let z = 1; z <= 9; z++) {
      for (let y = ground(x) + 1; y <= surface; y++) assert.ok(ov(x, y, z) === WATER || ov(x, y, z) === PILLAR_LOG, `${name}: ${ov(x, y, z)} at ${x},${y},${z}`);
      for (let y = surface + 1; y <= surface + 4; y++) assert.ok(ov(x, y, z) === "minecraft:air" || ov(x, y, z) === PILLAR_LOG, `${name}: ${ov(x, y, z)} at ${x},${y},${z}`);
      for (let y = ground(x) - 4; y < ground(x); y++) assert.notEqual(ov(x, y, z), WATER, `${name}: hole in the bed at ${x},${y},${z}`);
    }
    for (let y = Math.max(-2, ground(8) + 1); y <= 1; y++) assert.notEqual(ov(8, y, 5), PILLAR_LOG, `${name}: the twig is gone`);
    assert.equal(ov(7, surface + 5, 5), LEAF, `${name}: the ivy starts above`);
    if (!slope) assert.deepEqual(PL.drive(RP.repairGen(ov, [dry.marker], { rect })), [], `${name}: idempotent`);
  }
});

test("a pillar whose marker was lost is found by its logs; a landing pier of the planner, a trunk and a column without a deck are not pillars", () => {
  const LEAF = "tel_lothlorien:mallorn_leaves", rect = { x0: -30, x1: 30, z0: -30, z1: 30 }, extra = { "5,16,5": PLANKS, "7,2,5": LEAF };
  const w = pillarWorld({ extra }), elsewhere = [20, 16, 20]; // the only known marker stands on another deck
  const run = (world, o = {}) => PL.drive(RP.repairGen(PL.overlay(PL.boundedReader(world.at, rect)), [elsewhere], { rect, ...o })).filter((p) => p.kind === "flare" || p.kind === "pillarclear").map((p) => p.kind);
  assert.deepEqual(run(w), ["pillarclear", "flare"]);
  assert.deepEqual(run(w, { piers: new Set(["5,5"]) }), []);
  assert.deepEqual(run(pillarWorld({ extra: { "7,2,5": LEAF } })), [], "no deck on it");
  const diag = {}; for (let y = -12; y < 16; y++) for (const [a, b] of [[4, 4], [4, 6], [6, 4], [6, 6]]) diag[`${a},${y},${b}`] = PILLAR_LOG;
  assert.deepEqual(run(pillarWorld({ extra: { ...extra, ...diag } })), [], "a 3x3 trunk");
});

test("pillar foot: unloaded cells error; a pillar without ground is left alone", () => {
  assert.match(RP.planPillarClear(pillarWorld({ extra: { "7,2,5": "UNLOADED" } }).at, { x: 5, z: 5, y: 16 }, -1).error ?? "", /unloaded/);
  const w = pillarWorld({ ground: () => -500, extra: { "7,2,6": "tel_lothlorien:mallorn_leaves" } }), rect = { x0: -30, x1: 30, z0: -30, z1: 30 };
  assert.deepEqual(PL.drive(RP.repairGen(PL.overlay(PL.boundedReader(w.at, rect)), [w.marker], { rect })), []);
});

// root down (owner): a 3x3 trunk from `bottom` up to y 30 as the pieces have it: a brace cross in the top layer (woven
// under the deck), and the baked root flare (mallorn_wood in a 5x5, 4 high, with spurs of 2 at distance 3) on `nominal`, its footprint as logs 8 down;
// terrain: ground(x, z) grass, dirt below; water from the ground up to `water` (if given), air above
const TRUNK3 = [], BARK = "tel_lothlorien:mallorn_wood"; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) TRUNK3.push([a, b]);
const BRACES = [2, 3, 4].flatMap((d) => [[d, 0], [-d, 0], [0, d], [0, -d]]), FOOT = [];
for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const d = Math.max(Math.abs(a), Math.abs(b)); if (d === 2) FOOT.push([a, b, 4]); else if (d === 3 && !(a && b)) FOOT.push([a, b, 2]); }
function trunkWorld({ bottom = 10, nominal = bottom + 10, flare = true, ground = () => 0, water = null, extra = {} } = {}) {
  const cells = new Map();
  for (let y = bottom; y <= 30; y++) for (const [a, b] of TRUNK3) cells.set(`${a},${y},${b}`, flare && y >= nominal && y < nominal + 4 ? BARK : PILLAR_LOG);
  for (const [a, b] of BRACES) cells.set(`${a},30,${b}`, PILLAR_LOG);
  if (flare) for (const [a, b, h] of FOOT) { for (let y = nominal - 8; y < nominal; y++) cells.set(`${a},${y},${b}`, PILLAR_LOG); for (let y = nominal; y < nominal + h; y++) cells.set(`${a},${y},${b}`, BARK); }
  for (const [k, v] of Object.entries(extra)) cells.set(k, v);
  const at = (x, y, z) => {
    if (Math.abs(x) > 40 || Math.abs(z) > 40) return undefined;
    const v = cells.get(`${x},${y},${z}`); if (v !== undefined) return v === "UNLOADED" ? undefined : v;
    const g = ground(x, z);
    return y < g ? "minecraft:dirt" : y === g ? "minecraft:grass_block" : water !== null && y <= water ? "minecraft:water" : "minecraft:air";
  };
  return { at, cells: [...TRUNK3, ...BRACES], nominal }; // the caller finds the braces with the trunk: one connected layer
}
// the world after the plan, and the trunk cells every other wood cell must be face-linked to
const after = (w, r) => { const m = new Map(r.blocks.map((b) => [`${b.x},${b.y},${b.z}`, b.id])); return (x, y, z) => m.get(`${x},${y},${z}`) ?? w.at(x, y, z); };
const isAirCell = (n) => n === "minecraft:air";
const isWoodId = (n) => n === PILLAR_LOG || n === BARK;
const faceLinked = (blocks, base) => { // every new log reaches the trunk through face-adjacent logs
  const all = new Set([...blocks.map((b) => `${b.x},${b.y},${b.z}`), ...base]), seen = new Set(base), todo = [...base];
  while (todo.length) { const [x, y, z] = todo.pop().split(",").map(Number); for (const [a, b, c] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) { const k = `${x+a},${y+b},${z+c}`; if (all.has(k) && !seen.has(k)) { seen.add(k); todo.push(k); } } }
  return blocks.every((b) => seen.has(`${b.x},${b.y},${b.z}`));
};
const trunkBase = (bottom) => { const out = []; for (let y = bottom; y <= 30; y++) for (const [a, b] of TRUNK3) out.push(`${a},${y},${b}`); return out; };
const offTrunk = (f, y) => { const out = []; for (let a = -8; a <= 8; a++) for (let b = -8; b <= 8; b++) if (Math.max(Math.abs(a), Math.abs(b)) > 1 && isWoodId(f(a, y, b))) out.push(`${a},${b}`); return out; };

const BAREBARK = { branches: false }; // the shape of trunk and flare alone

test("root down: a trunk whose flare stands on its nominal ground (or one lower) is left alone", () => {
  for (const g of [19, 18]) { const w = trunkWorld({ bottom: 2, nominal: 20, ground: () => g }); assert.deepEqual(RP.planRootDown(w.at, w.cells, 30, BAREBARK).blocks, [], `ground ${g}`); }
});

test("root down: a trunk over lower ground goes down at its own width; the flare leaves its old place and stands on the ground in the same shape; braces stay braces", () => {
  const w = trunkWorld({ bottom: 10 }), r = RP.planRootDown(w.at, w.cells, 30, BAREBARK), f = after(w, r);
  assert.equal(r.columns, 9, "the trunk only, not the braces or the flare"); assert.equal(r.drop, 9); assert.equal(r.wet, false); assert.ok(r.flare > 0);
  for (const [a, b] of TRUNK3) for (let y = 0; y <= 30; y++) assert.ok(isWoodId(f(a, y, b)), `trunk ${a},${b} at ${y}`);
  for (let y = 5; y <= 29; y++) assert.deepEqual(offTrunk(f, y), [], `nothing but the trunk at ${y}`);
  assert.equal(offTrunk(f, 30).length, BRACES.length);
  for (const [a, b, h] of FOOT) for (let y = 1; y <= 4; y++) assert.equal(f(a, y, b) === BARK, y <= h, `flare ${a},${b} at ${y}`);
  for (const [a, b] of FOOT) assert.equal(f(a, 0, b), BARK, "planted into the ground block");
  assert.ok(!r.blocks.some((q) => /leaves/.test(q.id)), "no leaves");
});

test("root down: a trunk that still reaches the ground has its flare moved too", () => {
  const w = trunkWorld({ bottom: 2, nominal: 20, ground: () => 8 }), r = RP.planRootDown(w.at, w.cells, 30, BAREBARK), f = after(w, r);
  assert.equal(r.columns, 0); assert.ok(r.flare > 0);
  for (let y = 13; y <= 29; y++) assert.deepEqual(offTrunk(f, y), [], `bare trunk at ${y}`);
  assert.equal(offTrunk(f, 9).length, FOOT.length);
});

test("root down: on a slope every flare column ends on its own ground; past a cliff edge it is left out, never a wall", () => {
  const w = trunkWorld({ bottom: 2, nominal: 20, ground: (x) => 10 + x }), f = after(w, RP.planRootDown(w.at, w.cells, 30, BAREBARK));
  for (const [a, b] of FOOT) { let y = 25; while (!isWoodId(f(a, y, b)) && y > 0) y--; while (isWoodId(f(a, y, b))) y--; assert.ok(y <= 10 + a, `${a},${b}: ends at ${y}, ground ${10 + a}`); }
  const cliff = trunkWorld({ bottom: 2, nominal: 20, ground: (x) => (x >= 3 ? 0 : 10) }), c = after(cliff, RP.planRootDown(cliff.at, cliff.cells, 30, BAREBARK));
  for (let y = 2; y <= 29; y++) assert.ok(!isWoodId(c(3, y, 0)), `no wood over the drop at ${y}`);
  assert.ok(isWoodId(c(-3, 11, 0)));
});

test("root down: in water of any depth the flare stands on the bed, its old place is water or air, and between bed and surface there is only the bare trunk", () => {
  const w = trunkWorld({ bottom: 10, nominal: 20, ground: () => 0, water: 14 }), r = RP.planRootDown(w.at, w.cells, 30, BAREBARK), f = after(w, r);
  assert.equal(r.wet, true); assert.equal(r.drop, 9);
  for (const [a, b] of TRUNK3) for (let y = 0; y <= 9; y++) assert.ok(isWoodId(f(a, y, b)), `trunk column ${a},${b} at ${y}`);
  assert.equal(f(2, 20, 2), "minecraft:air"); assert.equal(f(2, 13, 2), "minecraft:water", "no air pocket where the old flare stood in the water"); assert.equal(f(2, 1, 2), BARK);
  for (const water of [2, 6, 14, 18]) {
    const d = trunkWorld({ bottom: 10, nominal: 20, ground: () => 0, water }), g = after(d, RP.planRootDown(d.at, d.cells, 30));
    assert.equal(offTrunk(g, 1).length, FOOT.length, `water ${water}: the flare on the bed`);
    for (let y = 5; y <= water + 3; y++) assert.deepEqual(offTrunk(g, y), [], `water ${water}: nothing but the trunk at ${y}`);
  }
});

test("root down: too deep is skipped, unloaded is an error, a village block under a column keeps that column", () => {
  assert.ok(RP.planRootDown(trunkWorld({ bottom: 10, ground: () => 7 - RP.REPAIR.rootReach }).at, TRUNK3, 30).skip);
  assert.ok(RP.planRootDown(trunkWorld({ bottom: 10, extra: { "0,5,0": "UNLOADED" } }).at, TRUNK3, 30).error);
  const r = RP.planRootDown(trunkWorld({ bottom: 10, extra: { "1,6,1": PLANKS } }).at, TRUNK3, 30);
  assert.ok(!r.blocks.some((q) => q.x === 1 && q.z === 1 && q.y < 10));
  assert.equal(r.columns, 8);
});

test("bare trunk: a stretched trunk gets low branches with leaf tufts on changing sides, clear of the ground and the rope side; a short drop gets none", () => {
  const rope = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`0,${20 + i},-2`, RP.ROPE_ID])); // from the nominal ground up, as in the piece
  let total = 0;
  for (const dx of [0, 7, 13, 21, 34]) { // other positions = other draws
    const base = trunkWorld({ bottom: 2, nominal: 20, ground: () => -4, extra: rope }), at = (x, y, z) => base.at(x - dx, y, z), cells = base.cells.map(([x, z]) => [x + dx, z]);
    const r = RP.planRootDown(at, cells, 30), plain = new Set(RP.planRootDown(at, cells, 30, BAREBARK).blocks.map((b) => `${b.x},${b.y},${b.z}`));
    const extra = r.blocks.slice(plain.size), logs = extra.filter((b) => b.id === PILLAR_LOG), leaves = extra.filter((b) => b.id === LEAF);
    assert.ok(r.branches >= 2 && r.branches <= 4, `${r.branches} branches`); total += r.branches;
    assert.equal(logs.length + leaves.length, extra.length);
    assert.ok(extra.every((b) => b.y >= -4 + RP.BARE.ground - 1), "clear of the ground");
    assert.ok(extra.every((b) => !(Math.abs(b.x - dx) <= 1 && b.z < 0)), "the rope and the way to it stay free");
    assert.ok(faceLinked(logs, trunkBase(2).map((k) => { const [x, y, z] = k.split(",").map(Number); return `${x + dx},${y},${z}`; }).concat(r.blocks.filter((b) => plain.has(`${b.x},${b.y},${b.z}`)).map((b) => `${b.x},${b.y},${b.z}`))), "every log is face-linked to the trunk");
    for (const b of leaves) assert.ok(logs.some((l) => Math.max(Math.abs(l.x - b.x), Math.abs(l.y - b.y), Math.abs(l.z - b.z)) <= 3), "no leaf away from its branch");
    assert.ok(leaves.length >= 12 * r.branches, `${leaves.length} leaves`);
    assert.deepEqual(RP.planRootDown(at, cells, 30), r, "deterministic");
  }
  const near = trunkWorld({ bottom: 2, nominal: 20, ground: () => 16, extra: { "2,25,0": PILLAR_LOG, "3,25,0": PILLAR_LOG } }); // with a baked low branch, as every piece has
  assert.equal(RP.planRootDown(near.at, near.cells, 30).branches, 0);
});

test("bare trunk: no branch, leaf or tip in or just over water, nor into a hillside", () => {
  const w = trunkWorld({ bottom: 2, nominal: 20, ground: () => -4, water: 6 }), r = RP.planRootDown(w.at, w.cells, 30), n = RP.planRootDown(w.at, w.cells, 30, BAREBARK).blocks.length;
  assert.ok(r.branches >= 1); assert.ok(r.blocks.slice(n).every((b) => b.y >= 6 + RP.BARE.ground - 1), "branches stay over the surface");
  for (let water = 0; water <= 28; water++) { // whatever the depth: nothing under water or just over it
    const deep = trunkWorld({ bottom: 2, nominal: 20, ground: () => -4, water }), k = RP.planRootDown(deep.at, deep.cells, 30, BAREBARK).blocks.length;
    assert.ok(RP.planRootDown(deep.at, deep.cells, 30).blocks.slice(k).every((b) => b.y >= water + RP.BARE.ground - 1), `water at ${water}`);
  }
  const hill = trunkWorld({ bottom: 2, nominal: 20, ground: (x) => (x >= 5 ? 14 : 0) }), h = RP.planRootDown(hill.at, hill.cells, 30), m = RP.planRootDown(hill.at, hill.cells, 30, BAREBARK).blocks.length;
  assert.ok(h.blocks.slice(m).every((b) => isAirCell(hill.at(b.x, b.y, b.z)) || isWoodId(hill.at(b.x, b.y, b.z))), "only into air (or where the old flare stood)");
});

test("root down in the repair pass: a balcony pillar over a drop is carried to the ground, then gets its root flare", () => {
  const w = pillarWorld({ ground: () => -30, bottom: -12 }), rect = { x0: -30, x1: 30, z0: -30, z1: 30 };
  const out = PL.drive(RP.repairGen(PL.overlay(PL.boundedReader(w.at, rect)), [w.marker], { rect }));
  const rd = out.find((p) => p.kind === "rootdown");
  assert.ok(rd && rd.columns === 5 && rd.drop === 17, JSON.stringify(rd && { c: rd.columns, d: rd.drop }));
  assert.ok(out.some((p) => p.kind === "flare"), "the pillar then gets its root flare");
  assert.match(RP.describeRepair(rd), /carried 17 down/);
});

finish();
