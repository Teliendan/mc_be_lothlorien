// flora regression tests; run independently or via tests/run.mjs.
import { test, finish } from './test_helpers.mjs';
import assert from "node:assert/strict";
import { leafUndersideY } from "../lothlorien_bp/scripts/leaf_fall.js";
import { readFileSync } from "node:fs";
import { BONEMEAL_TABLE, SPREAD_TRIES, SPOT, SPOTS, pickWeighted, spotAt } from "../lothlorien_bp/scripts/flora_table.js";
import { potPlantBlock } from "../lothlorien_bp/scripts/home_furnish.js";
import { buildFlowerGarden } from "../tools/flower_garden.mjs";

const LEAF = "lothlorien:mallorn_leaves", AIR = "minecraft:air";
const isLeaf = (id) => id === LEAF;

test("leaf fall: single-layer canopy lets go at the top leaf", () =>
  assert.equal(leafUndersideY(20, (y) => (y >= 20 ? LEAF : AIR), isLeaf), 20));

test("leaf fall: thick canopy walks down to the open underside", () =>
  assert.equal(leafUndersideY(20, (y) => (y >= 17 ? LEAF : AIR), isLeaf), 17));

test("leaf fall: nothing when the column is not open below within reach", () =>
  assert.equal(leafUndersideY(20, () => LEAF, isLeaf), undefined));

test("leaf fall: unreadable block gives up", () =>
  assert.equal(leafUndersideY(20, (y) => (y >= 19 ? LEAF : undefined), isLeaf), undefined));

test("bone meal table: ends of the range and only known ids", () => {
  assert.equal(pickWeighted(BONEMEAL_TABLE, 0), "minecraft:short_grass");
  assert.equal(pickWeighted(BONEMEAL_TABLE, 0.999999), "lothlorien:athelas");
  for (const [id] of BONEMEAL_TABLE) assert.ok(["minecraft:short_grass", "minecraft:fern"].includes(id) || id.startsWith("lothlorien:"));
});

test("bone meal table: no vanilla flowers, athelas is the rarest", () => {
  assert.ok(!BONEMEAL_TABLE.some(([id]) => /dandelion|poppy/.test(id)));
  assert.equal(Math.min(...BONEMEAL_TABLE.map(([, w]) => w)), BONEMEAL_TABLE.find(([id]) => id.endsWith("athelas"))[1]);
});

test("bone meal spread: our plants grow more, Athelas the least", () => {
  for (const id of ["elanor", "niphredil", "golden_fern", "athelas"]) assert.ok(SPREAD_TRIES[`lothlorien:${id}`] > 0, id);
  assert.equal(Math.min(...Object.values(SPREAD_TRIES)), SPREAD_TRIES["lothlorien:athelas"]);
});

const readJson = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
const PLANTS = ["elanor", "niphredil", "athelas", "golden_fern"], ON_GRASS = "lothlorien:on_grass";
const bones = (id) => {
  const geo = readJson(`lothlorien_rp/models/blocks/${id.replace("geometry.lothlorien.", "")}.geo.json`)["minecraft:geometry"][0];
  assert.equal(geo.description.identifier, id);
  return Object.fromEntries(geo.bones.map((b) => [b.name, b]));
};

test("off-centre plants: only the plant moves, the grass top stays on its cell, the box follows", () => {
  const centre = bones("geometry.lothlorien.plant_cross_grass"), seen = new Set();
  for (const name of PLANTS) {
    const block = readJson(`lothlorien_bp/blocks/${name}.json`)["minecraft:block"], base = block.components;
    assert.deepEqual(block.description.states[SPOT], [...Array(SPOTS).keys()], "0 (the centre) is the default of old worlds, pots and structures");
    assert.equal(base["minecraft:geometry"], "geometry.lothlorien.plant_cross");
    assert.ok(!("minecraft:random_offset" in base), "would move the grass top off its cell");
    const at = (condition) => block.permutations.filter((p) => p.condition === condition).map((p) => p.components);
    assert.equal(at(`q.block_state('${ON_GRASS}')`)[0]["minecraft:geometry"], "geometry.lothlorien.plant_cross_grass");
    assert.equal(block.permutations.length, 1 + 2 * (SPOTS - 1));
    for (let spot = 1; spot < SPOTS; spot++) {
      const plain = at(`q.block_state('${SPOT}') == ${spot}`), grass = at(`q.block_state('${SPOT}') == ${spot} && q.block_state('${ON_GRASS}')`);
      assert.ok(plain.length === 1 && grass.length === 1, `${name} spot ${spot}`);
      assert.ok(block.permutations.findIndex((p) => p.components === grass[0]) > block.permutations.findIndex((p) => p.components === plain[0]), "the grass twin wins");
      const a = bones(plain[0]["minecraft:geometry"]), b = bones(grass[0]["minecraft:geometry"]);
      assert.deepEqual(Object.keys(a), ["cross"]);
      assert.deepEqual(a.cross, b.cross);
      assert.deepEqual(b.grass_overlay, centre.grass_overlay, "the grass top never moves");
      const [dx, , dz] = b.cross.cubes[0].pivot;
      seen.add(`${dx},${dz}`);
      assert.ok(Math.abs(dx) <= 4 && Math.abs(dz) <= 4 && (dx || dz), "inside vanilla's range");
      b.cross.cubes.forEach((cube, i) => {
        const from = centre.cross.cubes[i];
        assert.deepEqual([cube.size, cube.rotation, cube.uv], [from.size, from.rotation, from.uv]);
        assert.deepEqual(cube.pivot, [dx, 0, dz]);
        assert.deepEqual(cube.origin, [from.origin[0] + dx, 0, from.origin[2] + dz]);
      });
      const { origin, size } = plain[0]["minecraft:selection_box"], box = base["minecraft:selection_box"];
      for (const [axis, d] of [[0, dx], [2, dz]]) {
        assert.equal(origin[axis], Math.max(-8, box.origin[axis] + d));
        assert.equal(origin[axis] + size[axis], Math.min(8, box.origin[axis] + box.size[axis] + d));
      }
      assert.deepEqual([origin[1], size[1]], [box.origin[1], box.size[1]]);
    }
  }
  assert.equal(seen.size, SPOTS - 1, "every spot is another place");
});

test("off-centre plants: worldgen draws every spot equally, one plant per placement, always with the grass top", () => {
  for (const name of PLANTS) {
    const list = readJson(`lothlorien_bp/features/${name}_feature.json`)["minecraft:single_block_feature"].places_block;
    assert.deepEqual(list, [...Array(SPOTS).keys()].map((spot) => ({ block: { name: `lothlorien:${name}`, states: { [ON_GRASS]: true, [SPOT]: spot } }, weight: 1 })));
  }
});

test("off-centre plants: the spot follows the position, evenly and without rows", () => {
  const counts = Array(SPOTS).fill(0);
  let sameX = 0, sameZ = 0;
  for (let x = -50; x < 50; x++) for (let z = -50; z < 50; z++) {
    const s = spotAt(x, z);
    counts[s]++;
    if (s === spotAt(x + 1, z)) sameX++;
    if (s === spotAt(x, z + 1)) sameZ++;
  }
  for (const n of counts) assert.ok(Math.abs(n - 10000 / SPOTS) < 150, `${counts}`);
  for (const n of [sameX, sameZ]) assert.ok(n / 10000 < 0.15, `neighbours alike ${n}`);
  assert.equal(spotAt(-1234567, 29999999), spotAt(-1234567, 29999999));
});

test("off-centre plants: pots and designed beds keep the centred plant", () => {
  for (const name of PLANTS) assert.ok(!(SPOT in potPlantBlock(name).states), name);
  const garden = buildFlowerGarden();
  const ours = garden.flowers.map((p) => garden.blocks.get(p.join(","))).filter((b) => b.name.startsWith("lothlorien:"));
  assert.ok(ours.length > 0 && ours.every((b) => !(SPOT in b.states)));
});

finish();
