// Creative pick-block: production handler of pick_block.js against an offline inventory event.
import { test, finish, bp } from "./test_helpers.mjs";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const BP = new URL("../lothlorien_bp/", import.meta.url);
const handlers = [];
class ItemStack { constructor(typeId, amount) { this.typeId = typeId; this.amount = amount; } }
globalThis.__pick = { ItemStack, world: { afterEvents: { playerInventoryItemChange: { subscribe: (fn, options) => handlers.push({ fn, options }) } } } };
const source = readFileSync(new URL("scripts/pick_block.js", BP), "utf8");
await import(`data:text/javascript;base64,${Buffer.from(source.replace(/^import \{([^}]+)\} from "[^"]+";/gm, "const {$1} = globalThis.__pick;")).toString("base64")}`);
delete globalThis.__pick;

const EXPECTED = {
  "tel_lothlorien:western_corn": "tel_lothlorien:western_corn_seeds",
  "tel_lothlorien:elven_rope_hanging": "tel_lothlorien:elven_rope",
  "tel_lothlorien:mallorn_double_slab": "tel_lothlorien:mallorn_slab",
  "tel_lothlorien:mallorn_heartwood_double_slab": "tel_lothlorien:mallorn_heartwood_slab",
};
const NOT_PICKABLE = ["tel_lothlorien:phial_light", "tel_lothlorien:memorial_seed"];
const items = new Set(readdirSync(new URL("items/", BP)).map((f) => bp(`items/${f}`)["minecraft:item"].description.identifier));
const change = (itemStack) => {
  const writes = [], player = { getComponent: () => ({ container: { setItem: (slot, item) => writes.push([slot, item]) } }) };
  handlers[0].fn({ player, slot: 3, itemStack });
  return writes;
};

test("a picked raw block item becomes the item that places the block, in its slot", () => {
  assert.equal(handlers.length, 1);
  assert.deepEqual(handlers[0].options, { ignoreQuantityChange: true });
  for (const [block, item] of Object.entries(EXPECTED)) {
    assert.deepEqual(change(new ItemStack(block, 1)), [[3, new ItemStack(item, 1)]]);
    assert.ok(items.has(item), `${item} exists`);
  }
});

test("every real item and an emptied slot are left alone, also the ones the handler writes", () => {
  assert.deepEqual(change(undefined), []);
  for (const id of [...items, "minecraft:wheat_seeds", "minecraft:oak_slab"]) assert.deepEqual(change(new ItemStack(id, 5)), [], id);
});

test("every block without an item of its own id is covered or cannot be picked", () => {
  const blocks = readdirSync(new URL("blocks/", BP)).map((f) => bp(`blocks/${f}`)["minecraft:block"].description.identifier);
  assert.deepEqual(blocks.filter((id) => !items.has(id)).sort(), [...Object.keys(EXPECTED), ...NOT_PICKABLE].sort());
  assert.equal(bp("blocks/phial_light.json")["minecraft:block"].components["minecraft:selection_box"], false);
});

test("Survival never gives a raw block item: no loot table, recipe, trade or script stack names one", () => {
  const raw = Object.keys(EXPECTED);
  const walk = (dir) => readdirSync(new URL(dir, BP), { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(`${dir}${e.name}/`) : [`${dir}${e.name}`]));
  for (const dir of ["loot_tables/", "recipes/", "trading/", "item_catalog/"].filter((d) => existsSync(new URL(d, BP)))) {
    for (const file of walk(dir)) {
      const text = readFileSync(new URL(file, BP), "utf8");
      for (const id of raw) assert.ok(!text.includes(`"${id}"`), `${file}: ${id}`);
    }
  }
  for (const id of raw) // breaking one gives its table's item, not the default self-drop
    assert.match(bp(`blocks/${id.split(":")[1]}.json`)["minecraft:block"].components["minecraft:loot"], /^loot_tables\/tel\/lothlorien\/blocks\//, id);
  for (const file of walk("scripts/")) {
    const stacks = readFileSync(new URL(file, BP), "utf8").matchAll(/new ItemStack\(([^,)]+)/g);
    for (const [, arg] of stacks) assert.ok(!/HANGING_ID|CROP\b|double/i.test(arg) && !raw.some((id) => arg.includes(`"${id}"`)), `${file}: ${arg}`);
  }
});

finish();
