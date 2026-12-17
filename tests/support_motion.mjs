// Support survival by native neighbour change: the generated policies and block JSON, the production adapter
// (scripts/support_motion.js) in a fake world, the cover surface rule (owner decision) and the rope remainder.
// The shared module's own rules are in support_neighbor.mjs.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as worldUtil from "../lothlorien_bp/scripts/world_util.js";
import * as ropeRules from "../lothlorien_bp/scripts/elven_rope_rules.js";
import { SUPPORT_POLICIES } from "../lothlorien_bp/scripts/support_policies.js";
import { createNeighborSupport } from "../lothlorien_bp/scripts/support_neighbor.js";
import { supportOffset } from "../lothlorien_bp/scripts/antler_rules.js";
import { cornSoilAllowed, CORN_ORIGIN } from "../lothlorien_bp/scripts/crop_rules.js";
import { planRopeFit } from "../lothlorien_bp/scripts/village_repair.js";
import { ropeRests } from "../lothlorien_bp/scripts/village_blocks.js";
import { COLLISION_SEARCH, coverSurface, hasCollisionBelow, vanillaCoverSurface } from "../lothlorien_bp/scripts/cover_rules.js";

const here = (path) => new URL(path, import.meta.url);
const blockJson = (id) => JSON.parse(readFileSync(here(`../lothlorien_bp/blocks/${id.split(":")[1]}.json`)))["minecraft:block"];
const key = (p) => `${p.x},${p.y},${p.z}`;
const tests = [];
const test = (name, run) => tests.push({ name, run });

// ---- the fake world -------------------------------------------------------------------------------------------------
// Passable = no collision. getBlockBelow follows the documented semantics of Dimension.getBlockBelow (2.12.0): the first
// block below the location that is not air, not a liquid (includeLiquidBlocks false) and not passable
// (includePassableBlocks false), within maxDistance.
const PASSABLE = new Set(["addon:vine", "other:flower", "minecraft:short_grass", "tel_lothlorien:mallorn_leaf_carpet"]);
async function build() {
  const cells = new Map(), commands = [], items = [], components = new Map(), jobs = [];
  const stats = { reads: 0, belowCalls: 0, belowOptions: [] };
  const dimension = { id: "overworld", heightRange: { min: -64, max: 320 }, unloaded: new Set(),
    getBlock(p) { stats.reads++; if (dimension.unloaded.has(key(p))) throw new Error("unloaded"); return cells.get(key(p)) ?? air(p); },
    getBlockBelow(location, options = {}) {
      stats.belowCalls++; stats.belowOptions.push(options);
      if (dimension.belowThrows) throw new Error("unloaded");
      const max = options.maxDistance ?? 64;
      for (let d = 1; d <= max; d++) {
        const b = cells.get(key({ x: location.x, y: location.y - d, z: location.z }));
        if (!b || b.isAir || (b.isLiquid && !options.includeLiquidBlocks) || (b.passable && !options.includePassableBlocks)) continue;
        return b;
      }
      return undefined;
    },
    spawnItem(stack) { items.push(stack.amount); },
    runCommand(command) { commands.push(command); const [, x, y, z] = command.split(" "); put({ x: +x, y: +y, z: +z }, "minecraft:air"); } };
  const air = (p) => ({ location: { ...p }, dimension, typeId: "minecraft:air", isAir: true, isLiquid: false,
    permutation: { type: { id: "minecraft:air" }, getState: () => undefined } });
  function put(p, typeId, states = {}) {
    const cell = { location: { ...p }, ...p, dimension, typeId, isAir: typeId === "minecraft:air", isLiquid: typeId === "minecraft:water",
      passable: PASSABLE.has(typeId) || typeId.startsWith("tel_lothlorien:elven_rope"),
      permutation: { type: { id: typeId }, getState: (name) => states[name] },
      setType(id) { put(this.location, id); } };
    cells.set(key(p), cell); return cell;
  }
  const system = { currentTick: 0, runJob: (g) => jobs.push(g), beforeEvents: { startup: { subscribe: (fn) =>
    fn({ blockComponentRegistry: { registerCustomComponent: (id, c) => components.set(id, c) } }) } } };
  const ropeContext = { ...ropeRules, BlockPermutation: {}, EquipmentSlot: {}, GameMode: { Creative: "creative" },
    ItemStack: class { constructor(typeId, amount) { this.typeId = typeId; this.amount = amount; } }, repeatedUse: () => false,
    readBlock: (d, p) => d.getBlock(p), noteDeed() {}, system: { beforeEvents: { startup: { subscribe() {} } }, runJob: system.runJob },
    world: { gameRules: { doTileDrops: true }, afterEvents: { playerBreakBlock: { subscribe() {} }, blockExplode: { subscribe() {} } } } };
  const load = async (file, context) => {
    globalThis.__supportTest = context;
    const source = readFileSync(here(`../lothlorien_bp/scripts/${file}`), "utf8").replace(/^import \{([^}]+)\} from "[^"]+";/gm, "const {$1} = globalThis.__supportTest;");
    try { return await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}#${Math.random()}`); }
    finally { delete globalThis.__supportTest; }
  };
  const rope = await load("elven_rope.js", ropeContext);
  const adapter = await load("support_motion.js", { ...worldUtil, SUPPORT_POLICIES, createNeighborSupport, supportOffset, cornSoilAllowed, CORN_ORIGIN,
    coverSurface, hasCollisionBelow, permFace: rope.permFace, queueRopeRemoval: rope.queueRopeRemoval, ropeRests, system });
  const component = components.get("tel_lothlorien:motion_support");
  const drain = () => { while (jobs.length) { const job = jobs.shift(); while (!job.next().done); } };
  // The engine's event: one change on one side; the live world already shows the new block.
  const permutation = (id) => ({ type: { id }, getState: () => "north" }); // rope pieces here all hang on the north face
  const event = (block, direction, before, after) => ({ block, dimension, getChanges: () => [{ direction,
    previousPermutation: permutation(before), blockPermutation: permutation(after) }] });
  return { cells, commands, items, components, component, stats, dimension, put, drain, event, adapter, rope };
}

// ---- generated data ---------------------------------------------------------------------------------------------------
const DIRECTIONS = { floor: ["down"], door: ["down"], ceiling: ["up"], face: ["all"], rope: ["all"] };
test("every policy: popped, one support component, the mount's directions, no random tick, covers' list is the generator's", () => {
  assert.equal(Object.keys(SUPPORT_POLICIES).length, 24);
  for (const [id, policy] of Object.entries(SUPPORT_POLICIES)) {
    const block = blockJson(id), c = block.components;
    assert.equal(c["minecraft:movable"].movement_type, "popped", id);
    assert.ok(c["tel_lothlorien:motion_support"], id);
    assert.equal(c["tel_lothlorien:motion_support_native"], undefined, `${id}: only one support component`);
    assert.deepEqual(c["minecraft:neighbor_change"], { neighbor_directions: DIRECTIONS[policy.mount] }, `${id} (${policy.mount})`);
    if (id.endsWith("_pressure_plate")) assert.deepEqual(c["minecraft:tick"].interval_range, [4, 4], id);
    else assert.equal(c["minecraft:tick"], undefined, `${id}: no support timer`);
    for (const permutation of block.permutations ?? []) {
      const own = permutation.components ?? {};
      if (Object.keys(own).some((k) => k.includes(":") && !k.startsWith("minecraft:") && !k.startsWith("tag:"))) {
        assert.ok(own["tel_lothlorien:motion_support"], `${id}: a permutation with custom components repeats the support component`);
      }
    }
    if (policy.foreign) continue;
    if (policy.allowed) assert.deepEqual(policy.allowed, [...new Set(c["minecraft:placement_filter"].conditions.flatMap((cond) => cond.block_filter))], id);
  }
});
test("covers: face-only native filter, exact script lists, foreign namespaces by collision; nothing else has the flag", () => {
  for (const id of ["tel_lothlorien:mallorn_leaf_carpet", "tel_lothlorien:mallorn_blossom"]) {
    const policy = SUPPORT_POLICIES[id], c = blockJson(id).components;
    assert.deepEqual(c["minecraft:placement_filter"], { conditions: [{ allowed_faces: ["up"] }] }, `${id}: no block_filter`);
    assert.equal(policy.foreign, "collision");
    assert.deepEqual(policy.allowed.filter((a) => !a.startsWith("minecraft:") && !a.startsWith("tel_lothlorien:")), [], "only the two namespaces are named");
    assert.deepEqual(policy.allowed.filter((a) => a.startsWith("tel_lothlorien:")).sort(), ["tel_lothlorien:mallorn_double_slab", "tel_lothlorien:mallorn_heartwood_double_slab",
      "tel_lothlorien:mallorn_heartwood_planks", "tel_lothlorien:mallorn_log", "tel_lothlorien:mallorn_planks", "tel_lothlorien:mallorn_stripped_log",
      "tel_lothlorien:mallorn_stripped_wood", "tel_lothlorien:mallorn_wood"], "own full blocks only");
    assert.equal(new Set(policy.allowed).size, policy.allowed.length);
    assert.ok(!policy.allowed.includes(id), "a cover never rests on a cover");
    assert.deepEqual(policy.allowed.filter((a) => a.startsWith("minecraft:")), [], "the vanilla list is one shared module (cover_rules.js), not repeated per cover");
  }
  assert.deepEqual(Object.entries(SUPPORT_POLICIES).filter(([, p]) => p.foreign).map(([id]) => id).sort(),
    ["tel_lothlorien:mallorn_blossom", "tel_lothlorien:mallorn_leaf_carpet"]);
});
test("world generation keeps its exact native surface list: the cover features' surfaces are inside the script list", () => {
  const surfaces = (file) => JSON.parse(readFileSync(here(`../lothlorien_bp/features/${file}`)))["minecraft:single_block_feature"].may_attach_to.bottom.map((b) => b.name);
  for (const [feature, id] of [["mallorn_leaf_carpet_feature.json", "tel_lothlorien:mallorn_leaf_carpet"], ["mallorn_blossom_feature.json", "tel_lothlorien:mallorn_blossom"]]) {
    const list = surfaces(feature);
    assert.deepEqual(list, ["minecraft:grass_block", "minecraft:dirt", "minecraft:coarse_dirt", "minecraft:podzol", "minecraft:dirt_with_roots",
      "minecraft:moss_block", "minecraft:mud", "minecraft:farmland"], `${feature}: surfaces unchanged`);
    // Farmland: the game refuses leaf litter on it (sweep), the worldgen list is unchanged by owner decision.
    for (const surface of list.filter((s) => s !== "minecraft:farmland")) assert.ok(vanillaCoverSurface(surface, () => ({ getState: () => undefined })), `${surface} also holds in survival`);
    assert.equal(vanillaCoverSurface("minecraft:farmland"), false);
  }
});
test("the collision call: stable getBlockBelow options, no liquids or passable blocks", () => {
  assert.deepEqual(COLLISION_SEARCH, { includePassableBlocks: false, includeLiquidBlocks: false, maxDistance: 2 });
  const d = readFileSync(here("../../../reference/server-2.12.0.d.ts"), "utf8");
  assert.match(d, /getBlockBelow\(location: Vector3, options\?: BlockSearchOptions\): Block \| undefined;/);
  const search = /export interface BlockSearchOptions extends BlockFilter \{[\s\S]*?\n\}/.exec(d)[0];
  for (const option of ["includeLiquidBlocks", "includePassableBlocks", "maxDistance"]) assert.match(search, new RegExp(`${option}\\?:`));
});

// ---- the production adapter -------------------------------------------------------------------------------------------
test("the component listens to neighbour changes only: no random tick, no world subscription, no polling", async () => {
  const w = await build();
  assert.equal(typeof w.component.onNeighborChanged, "function"); assert.equal(typeof w.component.onPlace, "function");
  assert.equal(typeof w.component.beforeOnPlayerPlace, "function");
  for (const forbidden of ["onRandomTick", "onTick", "onPlayerBreak", "onBreak"]) assert.equal(w.component[forbidden], undefined, forbidden);
  assert.equal(w.components.get("tel_lothlorien:motion_support_native"), undefined);
  const source = readFileSync(here("../lothlorien_bp/scripts/support_motion.js"), "utf8");
  assert.doesNotMatch(source, /pistonActivate|blockExplode|playerBreakBlock|playerPlaceBlock|runTimeout|runInterval|world\./);
  assert.doesNotMatch(source, /support_motion_service/);
  assert.equal(w.stats.reads, 0, "startup reads nothing");
});
const EVENT_CASES = [
  // [label, block id, states, block position, support position, direction the engine reports]
  ["floor plant", "tel_lothlorien:elanor", {}, { x: 1, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, "Down"],
  ["corn", "tel_lothlorien:western_corn", { "tel_lothlorien:wild": false }, { x: 1, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, "Down"],
  ["pressure plate", "tel_lothlorien:mallorn_pressure_plate", {}, { x: 1, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, "Down"],
  ["door (lower half)", "tel_lothlorien:mallorn_door", { "minecraft:multi_block_part": 0 }, { x: 1, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, "Down"],
  ["ceiling bloom", "tel_lothlorien:nectar_bloom", {}, { x: 1, y: 1, z: 0 }, { x: 1, y: 2, z: 0 }, "Up"],
  ["antler on a wall", "tel_lothlorien:deer_antler", { "minecraft:block_face": "north" }, { x: 1, y: 1, z: 0 }, { x: 1, y: 1, z: 1 }, "South"],
  ["lantern on a ceiling", "tel_lothlorien:elven_lantern", { "minecraft:block_face": "down" }, { x: 1, y: 1, z: 0 }, { x: 1, y: 2, z: 0 }, "Up"],
  ["button", "tel_lothlorien:mallorn_button", { "minecraft:block_face": "east" }, { x: 1, y: 1, z: 0 }, { x: 0, y: 1, z: 0 }, "West"],
];
for (const [label, id, states, at, support, direction] of EVENT_CASES) {
  test(`${label}: support lost drops it once; a piston departure drops it even when stone replaces the stone; a valid change keeps it`, async () => {
    const listed = SUPPORT_POLICIES[id].allowed;
    const soilTypes = id === "tel_lothlorien:western_corn" ? ["minecraft:farmland", "minecraft:farmland"] : listed ? [listed[0], listed[1]] : ["minecraft:stone", "minecraft:cobblestone"];
    // lost support
    let w = await build(); w.put(support, soilTypes[0]); const b = w.put(at, id, states);
    w.put(support, "minecraft:air"); w.component.onNeighborChanged(w.event(b, direction, soilTypes[0], "minecraft:air")); w.drain();
    assert.deepEqual(w.commands, [`setblock ${at.x} ${at.y} ${at.z} air destroy`], `${label}: one drop`);
    // the same event again, after the native pop: nothing more
    w.component.onNeighborChanged(w.event(b, direction, soilTypes[0], "minecraft:air")); w.drain();
    assert.equal(w.commands.length, 1);
    // departure by a piston: the cell is a moving block, then a valid block takes its place
    w = await build(); w.put(support, soilTypes[0]); const c = w.put(at, id, states);
    w.put(support, "minecraft:moving_block"); w.component.onNeighborChanged(w.event(c, direction, soilTypes[0], "minecraft:moving_block"));
    w.put(support, soilTypes[0]); w.drain();
    assert.equal(w.commands.length, 1, `${label}: popped by the piston even though valid support arrived`);
    // a valid block replacing another valid one keeps it
    w = await build(); w.put(support, soilTypes[1]); const d = w.put(at, id, states);
    w.component.onNeighborChanged(w.event(d, direction, soilTypes[0], soilTypes[1])); w.drain();
    assert.deepEqual(w.commands, [], `${label}: kept`);
    // placement on bad support pops at once
    w = await build(); w.put(support, "minecraft:air"); const e = w.put(at, id, states);
    w.component.onPlace({ block: e }); w.drain(); assert.equal(w.commands.length, 1, `${label}: onPlace`);
  });
}
test("a door's upper half ignores the lower half changing; a neighbour change elsewhere costs no read", async () => {
  const w = await build();
  w.put({ x: 1, y: 0, z: 0 }, "minecraft:air"); w.put({ x: 1, y: 1, z: 0 }, "tel_lothlorien:mallorn_door", { "minecraft:multi_block_part": 0 });
  const top = w.put({ x: 1, y: 2, z: 0 }, "tel_lothlorien:mallorn_door", { "minecraft:multi_block_part": 1 });
  w.stats.reads = 0;
  w.component.onNeighborChanged(w.event(top, "Down", "tel_lothlorien:mallorn_door", "minecraft:air")); w.drain();
  assert.deepEqual(w.commands, []); assert.equal(w.stats.reads, 0);
  const antler = w.put({ x: 5, y: 1, z: 5 }, "tel_lothlorien:deer_antler", { "minecraft:block_face": "up" });
  w.component.onNeighborChanged(w.event(antler, "North", "minecraft:stone", "minecraft:air")); w.drain();
  assert.deepEqual(w.commands, []); assert.equal(w.stats.reads, 0, "a side the antler does not hang on");
});
test("an antler is placed only against a solid face, bound to the clicked face", async () => {
  const w = await build(); w.put({ x: 1, y: 0, z: 0 }, "minecraft:stone");
  const placing = (face, permutationToPlace = { type: { id: "tel_lothlorien:deer_antler" }, withState(name, value) { return { ...this, state: { [name]: value } }; } }) =>
    ({ block: w.put({ x: 1, y: 1, z: 0 }, "minecraft:air"), dimension: w.dimension, face, permutationToPlace, cancel: false });
  const up = placing("Up"); w.component.beforeOnPlayerPlace(up); assert.equal(up.cancel, false); assert.deepEqual(up.permutationToPlace.state, { "minecraft:block_face": "up" });
  const side = placing("North"); w.component.beforeOnPlayerPlace(side); assert.equal(side.cancel, true, "air behind a side face");
});

// ---- covers -----------------------------------------------------------------------------------------------------
const COVERS = ["tel_lothlorien:mallorn_leaf_carpet", "tel_lothlorien:mallorn_blossom"];
async function coverWorld(below) {
  const w = await build(); w.put({ x: 1, y: 0, z: 0 }, below); return w;
}
function place(w, cover, at = { x: 1, y: 1, z: 0 }) {
  const event = { block: w.cells.get(key(at)) ?? w.put(at, "minecraft:air"), dimension: w.dimension, face: "Up", permutationToPlace: { type: { id: cover } }, cancel: false };
  w.component.beforeOnPlayerPlace(event); return event;
}
const LISTED = ["minecraft:grass_block", "minecraft:stone", "minecraft:stone_bricks", "minecraft:oak_planks", "minecraft:polished_calcite", "minecraft:brittle_ice",
  "minecraft:sulfur", "minecraft:chiseled_cinnabar", "minecraft:snow", "minecraft:glass", "tel_lothlorien:mallorn_planks", "tel_lothlorien:mallorn_double_slab"];
const REFUSED = ["minecraft:farmland", "minecraft:stonebrick", "minecraft:oak_slab", "minecraft:stone_brick_stairs", "minecraft:oak_fence", "minecraft:cobblestone_wall", "minecraft:snow_layer",
  "minecraft:water", "minecraft:short_grass", "tel_lothlorien:mallorn_slab", "tel_lothlorien:mallorn_stairs", "tel_lothlorien:mallorn_fence", "tel_lothlorien:mallorn_leaves",
  "tel_lothlorien:mallorn_leaf_carpet", "tel_lothlorien:elven_rope", "minecraft:air"];
test("mallorn leaves give the engine no support (stair trick); no trait leaks it; our own mounts do not ask the engine", () => {
  for (const id of ["tel_lothlorien:mallorn_leaves", "tel_lothlorien:mallorn_golden_leaves"]) {
    const b = blockJson(id);
    assert.deepEqual(b.components["minecraft:support"], { shape: "stair" }, id);
    assert.equal(b.description.traits, undefined, `${id}: placement_direction/position traits would leak support`);
    assert.ok(!(b.permutations ?? []).some((p) => p.components?.["minecraft:support"]), `${id}: a permutation override would replace the base`);
  }
  assert.equal(blockJson("tel_lothlorien:star_canopy").components["minecraft:support"], undefined, "star canopy is a full solid block, not foliage");
  // Our mounts hang by their own face policy: the support check reads the block's id / isAir / isLiquid, never the engine's support.
  for (const id of ["tel_lothlorien:elven_lantern", "tel_lothlorien:elven_chandelier", "tel_lothlorien:firefly_jar", "tel_lothlorien:elven_rope_hanging"]) assert.ok(SUPPORT_POLICIES[id], id);
});
test("covers: vanilla state rules from the sweep (top slab, double slab, upside-down stair, closed upside-down trapdoor, farmland)", async () => {
  const at = async (id, states) => { const w = await build(); w.put({ x: 1, y: 0, z: 0 }, id, states); return w; };
  for (const cover of ["tel_lothlorien:mallorn_leaf_carpet", "tel_lothlorien:mallorn_blossom"]) {
    const verdict = async (id, states) => { const w = await at(id, states); const e = { block: w.put({ x: 1, y: 1, z: 0 }, "minecraft:air"), dimension: w.dimension, face: "Up", permutationToPlace: { type: { id: cover } }, cancel: false }; w.component.beforeOnPlayerPlace(e); assert.equal(w.stats.belowCalls, 0, `${id}: no collision search`); return !e.cancel; };
    assert.equal(await verdict("minecraft:oak_slab", { "minecraft:vertical_half": "top", top_slot_bit: true, wood_type: "oak" }), true, "top slab");
    assert.equal(await verdict("minecraft:oak_slab", { "minecraft:vertical_half": "bottom", top_slot_bit: false, wood_type: "oak" }), false, "bottom slab");
    assert.equal(await verdict("minecraft:oak_double_slab", { "minecraft:vertical_half": "bottom", top_slot_bit: false, wood_type: "oak" }), true, "double slab");
    assert.equal(await verdict("minecraft:oak_stairs", { upside_down_bit: true, weirdo_direction: 2, "minecraft:corner": "none" }), true, "upside-down stair, any direction");
    assert.equal(await verdict("minecraft:oak_stairs", { upside_down_bit: false, weirdo_direction: 0, "minecraft:corner": "none" }), false, "normal stair");
    assert.equal(await verdict("minecraft:trapdoor", { direction: 1, open_bit: false, upside_down_bit: true }), true, "oak trapdoor (id minecraft:trapdoor)");
    assert.equal(await verdict("minecraft:acacia_trapdoor", { direction: 3, open_bit: false, upside_down_bit: true }), true, "closed upside-down trapdoor");
    assert.equal(await verdict("minecraft:acacia_trapdoor", { direction: 3, open_bit: true, upside_down_bit: true }), false, "open trapdoor");
    assert.equal(await verdict("minecraft:acacia_trapdoor", { direction: 0, open_bit: false, upside_down_bit: false }), false, "closed bottom trapdoor");
    assert.equal(await verdict("minecraft:farmland", { moisturized_amount: 7 }), false, "farmland");
    assert.equal(await verdict("minecraft:crimson_nylium", {}), true, "nylium");
  }
});
const SOLID_ADDON = ["addon:solid_block", "other:bricks", "third:odd_slab"], PASSABLE_ADDON = ["addon:vine", "other:flower"];
for (const cover of COVERS) {
  test(`${cover}: placement on listed surfaces, refused elsewhere in the own namespaces, no collision call for them`, async () => {
    for (const below of LISTED) { const w = await coverWorld(below); assert.equal(place(w, cover).cancel, false, below); assert.equal(w.stats.belowCalls, 0, `${below}: no search`); }
    for (const below of REFUSED) { const w = await coverWorld(below); assert.equal(place(w, cover).cancel, true, below); assert.equal(w.stats.belowCalls, 0, `${below}: no search`); }
  });
  test(`${cover}: any other add-on's block is allowed with collision, refused when passable, all namespaces alike`, async () => {
    for (const below of SOLID_ADDON) { const w = await coverWorld(below); assert.equal(place(w, cover).cancel, false, below); assert.equal(w.stats.belowCalls, 1); }
    for (const below of PASSABLE_ADDON) { const w = await coverWorld(below); assert.equal(place(w, cover).cancel, true, below); }
    const w = await coverWorld("addon:solid_block");
    assert.deepEqual(w.stats.belowOptions.length, 0); place(w, cover);
    assert.deepEqual(w.stats.belowOptions[0], COLLISION_SEARCH, "the search options are the documented ones");
  });
  test(`${cover}: a block with collision two cells down does not count (the first solid block must be the one directly below)`, async () => {
    const w = await build(); w.put({ x: 1, y: -1, z: 0 }, "addon:solid_block"); w.put({ x: 1, y: 0, z: 0 }, "addon:vine");
    assert.equal(place(w, cover).cancel, true);
    const water = await build(); water.put({ x: 1, y: -1, z: 0 }, "addon:solid_block"); water.put({ x: 1, y: 0, z: 0 }, "minecraft:water");
    assert.equal(place(water, cover).cancel, true, "liquid is skipped by the search, so the cell is not the solid one");
  });
  test(`${cover}: an unloaded chunk or a failing search cancels the placement and never pops a placed cover`, async () => {
    const w = await coverWorld("addon:solid_block"); w.dimension.belowThrows = true;
    assert.equal(place(w, cover).cancel, true);
    const cover1 = w.put({ x: 1, y: 1, z: 0 }, cover);
    w.component.onNeighborChanged(w.event(cover1, "Down", "addon:solid_block", "addon:other_block")); w.drain();
    assert.deepEqual(w.commands, [], "unknown is not removed");
    const gone = await build(); const lone = gone.put({ x: 1, y: 1, z: 0 }, cover); gone.dimension.unloaded.add("1,0,0");
    assert.equal(place(gone, cover, { x: 1, y: 1, z: 0 }).cancel, true);
    gone.component.onNeighborChanged(gone.event(lone, "Down", "minecraft:stone", "minecraft:stone")); gone.drain();
    assert.deepEqual(gone.commands, []);
  });
  test(`${cover}: survival pops it (native loot) when the block below stops qualifying, also when a piston moves it`, async () => {
    const cases = [
      ["minecraft:stone", "minecraft:oak_slab", true], ["minecraft:stone", "minecraft:dirt", false], ["minecraft:stone", "minecraft:air", true],
      ["minecraft:stone", "addon:solid_block", false], ["addon:solid_block", "other:bricks", false], ["addon:solid_block", "addon:vine", true],
      ["addon:solid_block", "minecraft:oak_stairs", true], ["addon:solid_block", "minecraft:stone", false], ["addon:solid_block", "minecraft:water", true],
      ["minecraft:stone", "tel_lothlorien:mallorn_slab", true], ["minecraft:stone", "tel_lothlorien:mallorn_log", false],
    ];
    for (const [before, after, pops] of cases) {
      const w = await coverWorld(after); const c = w.put({ x: 1, y: 1, z: 0 }, cover);
      w.component.onNeighborChanged(w.event(c, "Down", before, after)); w.drain();
      assert.equal(w.commands.length, pops ? 1 : 0, `${before} -> ${after}`);
    }
    const w = await coverWorld("addon:solid_block"); const c = w.put({ x: 1, y: 1, z: 0 }, cover);
    w.put({ x: 1, y: 0, z: 0 }, "minecraft:moving_block"); w.component.onNeighborChanged(w.event(c, "Down", "addon:solid_block", "minecraft:moving_block"));
    w.put({ x: 1, y: 0, z: 0 }, "addon:solid_block"); w.drain();
    assert.equal(w.commands.length, 1, "piston departure pops even though solid support arrived");
    const cover2 = (await coverWorld("minecraft:stone")); const lone = cover2.put({ x: 1, y: 1, z: 0 }, cover);
    cover2.component.onPlace({ block: lone }); cover2.drain(); assert.equal(cover2.commands.length, 0);
    const bad = (await coverWorld("minecraft:oak_slab")); const onBad = bad.put({ x: 1, y: 1, z: 0 }, cover);
    bad.component.onPlace({ block: onBad }); bad.drain(); assert.equal(bad.commands.length, 1, "placed on a refused block by another route (a command, a structure) pops");
  });
}
test("a segment added to an existing cover re-checks the block below", async () => {
  const w = await coverWorld("minecraft:oak_slab"); w.put({ x: 1, y: 1, z: 0 }, "tel_lothlorien:mallorn_leaf_carpet");
  assert.equal(place(w, "tel_lothlorien:mallorn_leaf_carpet").cancel, true);
});

// ---- ropes ----------------------------------------------------------------------------------------------------------
const ROPE = "tel_lothlorien:elven_rope";
async function ropeWorld(pieces = 64) {
  const w = await build(), column = [];
  for (let y = 0; y < pieces; y++) { column.push(w.put({ x: 0, y, z: 0 }, ROPE, { "tel_lothlorien:face": "north" })); w.put({ x: 0, y, z: 1 }, "minecraft:stone"); }
  return Object.assign(w, { column });
}
test("rope: the wall behind every piece leaves (a blast): 64 events, one walk, every piece dropped once", async () => {
  const w = await ropeWorld();
  for (let y = 0; y < 64; y++) w.put({ x: 0, y, z: 1 }, "minecraft:air");
  w.stats.reads = 0;
  for (const piece of w.column) w.component.onNeighborChanged(w.event(piece, "South", "minecraft:stone", "minecraft:air"));
  w.drain();
  assert.equal(w.items.reduce((a, b) => a + b, 0), 64); assert.ok(w.column.every((p) => w.cells.get(key(p.location)).typeId === "minecraft:air"));
  assert.ok(w.stats.reads < 1000, `${w.stats.reads} reads (one walk, not one per piece)`);
});
test("rope: one piece popped natively (its wall pushed): both sides go, once, with the popped piece's own loot left to the engine", async () => {
  const w = await ropeWorld();
  w.put({ x: 0, y: 30, z: 0 }, "minecraft:air"); w.stats.reads = 0; // the engine popped piece 30 and drops it itself
  w.component.onNeighborChanged(w.event(w.column[29], "Up", ROPE, "minecraft:air"));
  w.component.onNeighborChanged(w.event(w.column[31], "Down", ROPE, "minecraft:air"));
  w.drain();
  assert.equal(w.items.reduce((a, b) => a + b, 0), 63); assert.ok([...w.cells.values()].every((c) => !c.typeId.startsWith("tel_lothlorien:elven_rope")));
  // the chain of events the removals cause finds the rope gone and costs little
  for (const piece of w.column) if (piece.location.y !== 30) w.component.onNeighborChanged(w.event(piece, piece.location.y < 30 ? "Up" : "Down", ROPE, "minecraft:air"));
  w.drain(); assert.equal(w.items.reduce((a, b) => a + b, 0), 63, "nothing dropped twice");
  assert.ok(w.stats.reads < 1000, `${w.stats.reads} reads`);
});
test("rope: a piece beside a vanished neighbour of ANOTHER kind (a flower, air that was never rope) does nothing", async () => {
  const w = await ropeWorld(3); w.stats.reads = 0;
  w.component.onNeighborChanged(w.event(w.column[1], "Up", "minecraft:air", "minecraft:stone"));
  w.component.onNeighborChanged(w.event(w.column[1], "Up", "minecraft:stone", "minecraft:air"));
  w.component.onNeighborChanged(w.event(w.column[1], "Up", ROPE, ROPE));
  w.component.onNeighborChanged(w.event(w.column[1], "East", ROPE, "minecraft:air"));
  w.drain(); assert.equal(w.items.length, 0); assert.equal(w.stats.reads, 0);
});
test("rope: an extension piece appearing (air -> rope) does nothing", async () => {
  const w = await ropeWorld(3);
  w.component.onNeighborChanged(w.event(w.column[1], "Up", "minecraft:air", ROPE));
  w.drain(); assert.equal(w.items.length, 0);
});
test("rope: the hanging twin counts as the same rope", async () => {
  const w = await build();
  const states = { "minecraft:cardinal_direction": "north" };
  const pieces = [0, 1, 2].map((y) => w.put({ x: 0, y, z: 0 }, "tel_lothlorien:elven_rope_hanging", states)); for (let y = 0; y < 3; y++) w.put({ x: 0, y, z: 1 }, "minecraft:stone");
  w.put({ x: 0, y: 1, z: 0 }, "minecraft:air");
  w.component.onNeighborChanged(w.event(pieces[2], "Down", "tel_lothlorien:elven_rope_hanging", "minecraft:air"));
  w.component.onNeighborChanged(w.event(pieces[0], "Up", "tel_lothlorien:elven_rope_hanging", "minecraft:air")); w.drain();
  assert.equal(w.items.reduce((a, b) => a + b, 0), 2, "each side of the gap goes once");
});
// A village whose central trunk stands 3 blocks deep in a slope: the planner's rope fit (village_repair.js) turns the buried pieces into terrain, and
// each write is a neighbour change for the piece above (owner in game: the whole rope was gone, 0.9.3 and 0.9.4).
test("rope: the village rope fit turns the buried pieces into ground and the rope above stays, also when the job yields between the writes", async () => {
  const HANGING = "tel_lothlorien:elven_rope_hanging", states = { "minecraft:cardinal_direction": "north" };
  for (const batched of [true, false]) {
    const w = await build(), at = (x, y, z) => w.cells.get(key({ x, y, z }))?.typeId ?? "minecraft:air";
    for (let y = -3; y <= 18; y++) w.put({ x: 0, y, z: 1 }, "tel_lothlorien:mallorn_log"); // the trunk wall
    for (let y = 0; y <= 16; y++) w.put({ x: 0, y, z: 0 }, HANGING, states);
    for (let y = -3; y <= 2; y++) w.put({ x: 0, y, z: -1 }, y === 2 ? "minecraft:grass_block" : "minecraft:dirt"); // the slope in front of the rope
    const fit = planRopeFit(at, { x: 0, y: 16, z: 0 }), events = [];
    assert.equal(fit.buried, 3);
    const deliver = () => { for (const [y, direction, after] of events.splice(0)) { // only a cell that still holds a listening block gets its event
      const block = w.cells.get(key({ x: 0, y, z: 0 }));
      if (block?.typeId === HANGING) w.component.onNeighborChanged(w.event(block, direction, HANGING, after));
    } w.drain(); };
    for (const b of fit.blocks) {
      w.put(b, b.id, b.states); events.push([b.y + 1, "Down", b.id], [b.y - 1, "Up", b.id]);
      if (!batched) deliver();
    }
    deliver();
    assert.deepEqual([0, 1, 2].map((y) => at(0, y, 0)), ["minecraft:dirt", "minecraft:dirt", "minecraft:grass_block"]);
    for (let y = 3; y <= 16; y++) assert.equal(at(0, y, 0), HANGING, `rope piece at ${y} (${batched ? "one tick" : "several ticks"})`);
    assert.equal(w.items.length, 0, "no rope dropped");
  }
});
// The harbour (village_harbor.js) lays its landing over the lowest piece of a rope that hung down to the water (owner in game: the rope was gone).
test("rope: a lowest piece that becomes a landing plank leaves the rope above hanging", async () => {
  for (const after of ["tel_lothlorien:mallorn_planks", "tel_lothlorien:mallorn_heartwood_planks"]) {
    const w = await ropeWorld(4);
    w.put({ x: 0, y: 0, z: 0 }, after);
    w.component.onNeighborChanged(w.event(w.column[1], "Down", ROPE, after)); w.drain();
    assert.equal(w.items.length, 0, after);
  }
});
test("rope: a piece below that becomes a moving block, water or air still takes the rope", async () => {
  for (const after of ["minecraft:moving_block", "minecraft:water", "minecraft:air"]) {
    const w = await ropeWorld(4);
    w.put({ x: 0, y: 0, z: 0 }, after);
    w.component.onNeighborChanged(w.event(w.column[1], "Down", ROPE, after)); w.drain();
    assert.equal(w.items.reduce((a, b) => a + b, 0), 3, after);
  }
});

for (const { name, run } of tests) { await run(); console.log(`PASS ${name}`); }
console.log(`${tests.length} Lothlorien support regressions passed.`);
