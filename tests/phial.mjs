// Production phial runtime against scheduler/block/entity API mock. Lighting and native collision need the game.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register(new URL("../../../.claude/skills/bedrock-scripting/scripts/mock_loader.mjs", import.meta.url));
const { __mock: mock, world } = await import("@minecraft/server");
const R = await import("../lothlorien_bp/scripts/gift_rules.js");
let run = 0, queries, impulses, components;
const at = (x, y = 71, z = 0) => ({ x, y, z });
const dim = (id = "minecraft:overworld") => mock.dimension(id);
const typeAt = (x, y = 71, id) => dim(id).typeAt(x, y, 0);
// Every cell that currently holds a Phial light, in every dimension: the lights are the only state (no ledger).
const lights = () => [...["minecraft:overworld", "minecraft:nether"]].flatMap(id => [...dim(id).overrides].filter(([, o]) => o.id === R.PHIAL_LIGHT_BLOCK).map(([k]) => `${id}|${k}`));
const ledger = lights;
function player(x = 0, id) {
    const p = mock.addEntity("minecraft:player", at(x, 70), {}, id);
    p.offhand = R.PHIAL_ID; p.health = { currentValue: 20 }; p.gameMode = "Survival";
    p.getGameMode = () => p.gameMode;
    p.components["minecraft:equippable"] = { getEquipment: slot => { assert.equal(slot, "Offhand"); return p.offhand ? { typeId: p.offhand } : undefined; } };
    p.components["minecraft:health"] = p.health;
    mock.players.push(p); return p;
}
function spider(x, type = "minecraft:spider", y = 70, id) {
    const e = mock.addEntity(type, at(x, y), {}, id);
    e.applyKnockback = (force, vertical) => impulses.push({ e, force, vertical });
    return e;
}
function instrument(id) {
    const d = dim(id), get = d.getEntities.bind(d);
    d.getEntities = q => { queries.push(q); return get(q); };
}
// The engine delivers each due named tick to the block's custom component, after the tick's own callbacks.
async function advance(ticks = 1) {
    for (let i = 0; i < ticks; i++) {
        await mock.advance(1);
        for (const { block, name } of mock.dueNamedTicks()) components.get(R.PHIAL_LIGHT_BLOCK).onNamedTick({ block, name, isMine: () => true });
    }
}
async function start() {
    const { startPhial } = await import(`../lothlorien_bp/scripts/phial.js?test=${++run}`);
    mock.fire("startup", { blockComponentRegistry: { registerCustomComponent: (id, c) => components.set(id, c) } }, "sysbefore");
    startPhial(); startPhial(); // lifecycle wiring must be idempotent
}
async function scenario(name, body) {
    mock.reset(); queries = []; impulses = []; components = new Map(); instrument(); instrument("minecraft:nether");
    await body(); assert.deepEqual(mock.errors, []); console.log(`ok   phial: ${name}`);
}
await scenario("offhand creates one light with its tick, movement migrates it, unequip removes it, nothing is persisted", async () => {
    const p = player(); await start(); await advance(1);
    assert.equal(typeAt(0), R.PHIAL_LIGHT_BLOCK); assert.equal(lights().length, 1);
    assert.ok(dim().getBlock(at(0)).hasScheduledNamedTick(R.PHIAL_TICK_NAME), "the light carries its named tick");
    await advance(R.PHIAL_POLL_TICKS * 6);
    assert.equal(typeAt(0), R.PHIAL_LIGHT_BLOCK, "a wanted light renews its tick and stays");
    p.location.x = 3; await advance(R.PHIAL_POLL_TICKS);
    assert.equal(typeAt(0), "minecraft:air"); assert.equal(typeAt(3), R.PHIAL_LIGHT_BLOCK);
    assert.ok(dim().getBlock(at(3)).hasScheduledNamedTick(R.PHIAL_TICK_NAME));
    p.offhand = "minecraft:torch"; await advance(R.PHIAL_POLL_TICKS);
    assert.equal(typeAt(3), "minecraft:air"); assert.deepEqual(lights(), []);
    assert.deepEqual(mock.propWrites, [], "no world property is ever written");
    assert.ok(queries.length > 0 && queries.length % 2 === 0, "two bounded spider queries per equipped pass");
});

await scenario("shared cells survive a holder leaving, and dimensions, death, departure clean up", async () => {
    const a = player(), b = player(); await start(); await advance(1);
    assert.equal(ledger().length, 1);
    a.offhand = undefined; await advance(R.PHIAL_POLL_TICKS);
    assert.equal(typeAt(0), R.PHIAL_LIGHT_BLOCK);
    b.dimension = dim("minecraft:nether"); await advance(R.PHIAL_POLL_TICKS);
    assert.equal(typeAt(0), "minecraft:air"); assert.equal(typeAt(0, 71, "minecraft:nether"), R.PHIAL_LIGHT_BLOCK);
    b.health.currentValue = 0; await advance(R.PHIAL_POLL_TICKS);
    assert.equal(ledger().length, 0);
    b.health.currentValue = 20; await advance(R.PHIAL_POLL_TICKS);
    mock.players = [a]; await advance(R.PHIAL_POLL_TICKS);
    assert.equal(typeAt(0, 71, "minecraft:nether"), "minecraft:air");
});

await scenario("air-only placement and removal never touch solids, fluids or genuine light blocks", async () => {
    const p = player();
    const foreign = ["minecraft:stone", "minecraft:water", "minecraft:lava", "minecraft:light_block"];
    for (const id of foreign) {
        for (const offset of R.PHIAL_LIGHT_OFFSETS) dim().getBlock(at(offset.x, 70 + offset.y, offset.z)).setType(id);
        if (id === foreign[0]) await start();
        await advance(R.PHIAL_POLL_TICKS);
        for (const offset of R.PHIAL_LIGHT_OFFSETS) assert.equal(dim().typeAt(offset.x, 70 + offset.y, offset.z), id);
        assert.equal(ledger().length, 0);
    }
    for (const offset of R.PHIAL_LIGHT_OFFSETS) dim().getBlock(at(offset.x, 70 + offset.y, offset.z)).setType("minecraft:air");
    await advance(R.PHIAL_POLL_TICKS);
    dim().getBlock(at(0)).setType("minecraft:light_block");
    p.offhand = undefined; await advance(R.PHIAL_POLL_TICKS * 3);
    assert.equal(typeAt(0), "minecraft:light_block"); assert.equal(ledger().length, 0);
});

await scenario("a light left behind (reload, unloaded chunk, crash) goes out by its own tick; a block over it is never touched", async () => {
    // lights persisted with their ticks, as after a save; nobody holds the Phial
    const orphan = dim().getBlock(at(0)); orphan.setType(R.PHIAL_LIGHT_BLOCK); orphan.scheduleNamedTick(R.PHIAL_TICK_NAME, R.PHIAL_TICK_DELAY);
    const replaced = dim().getBlock(at(5)); replaced.setType(R.PHIAL_LIGHT_BLOCK); replaced.scheduleNamedTick(R.PHIAL_TICK_NAME, R.PHIAL_TICK_DELAY);
    dim().getBlock(at(5)).setType("minecraft:stone"); // a player builds over it: the block change wipes the tick
    mock.strictLoading = true; dim().alwaysLoaded.add("0,0");
    await start();
    // the tick may fire before the first pass has looked at anyone: it only renews itself then
    components.get(R.PHIAL_LIGHT_BLOCK).onNamedTick({ block: dim().getBlock(at(0)), name: R.PHIAL_TICK_NAME, isMine: () => true });
    assert.equal(typeAt(0), R.PHIAL_LIGHT_BLOCK, "before the first pass nothing is judged");
    await advance(R.PHIAL_TICK_DELAY + R.PHIAL_POLL_TICKS);
    assert.equal(typeAt(0), "minecraft:air", "the orphan went out"); assert.equal(typeAt(5), "minecraft:stone");
    components.get(R.PHIAL_LIGHT_BLOCK).onNamedTick({ block: dim().getBlock(at(5)), name: R.PHIAL_TICK_NAME, isMine: () => true });
    assert.equal(typeAt(5), "minecraft:stone", "even a stray tick never removes another block");
});

await scenario("another pack's tick or another name is ignored", async () => {
    await start(); await advance(1);
    const light = dim().getBlock(at(7)); light.setType(R.PHIAL_LIGHT_BLOCK);
    const onTick = components.get(R.PHIAL_LIGHT_BLOCK).onNamedTick;
    onTick({ block: light, name: R.PHIAL_TICK_NAME, isMine: () => false });
    onTick({ block: light, name: "other", isMine: () => true });
    assert.equal(typeAt(7), R.PHIAL_LIGHT_BLOCK);
    onTick({ block: light, name: R.PHIAL_TICK_NAME, isMine: () => true });
    assert.equal(typeAt(7), "minecraft:air", "ours, unwanted: removed");
});

await scenario("a light that cannot get its tick is taken back out at once", async () => {
    player();
    const d = dim(), get = d.getBlock.bind(d);
    d.getBlock = location => {
        const b = get(location); if (!b) return b;
        b.scheduleNamedTick = () => { throw new Error("LocationInUnloadedChunkError"); };
        return b;
    };
    await start(); await advance(1);
    assert.equal(typeAt(0), "minecraft:air"); assert.deepEqual(lights(), []);
});

await scenario("a light from the old version (no tick) gets one while wanted", async () => {
    player(); dim().getBlock(at(0)).setType(R.PHIAL_LIGHT_BLOCK);
    await start(); await advance(1);
    assert.ok(dim().getBlock(at(0)).hasScheduledNamedTick(R.PHIAL_TICK_NAME));
    assert.equal(lights().length, 1);
});

await scenario("legacy ownership list: lights get a tick and go out, foreign blocks stay, unloaded entries wait, then the property is gone", async () => {
    const rows = [["minecraft:overworld", 0, 71, 0], ["minecraft:overworld", 32, 71, 0], ["minecraft:overworld", 48, 71, 0], ["minecraft:overworld", 64, 71, 0]];
    world.setDynamicProperty(R.PHIAL_OWNERSHIP_PROPERTY, JSON.stringify(rows)); mock.propWrites.length = 0;
    dim().getBlock(at(0)).setType(R.PHIAL_LIGHT_BLOCK);
    dim().getBlock(at(32)).setType(R.PHIAL_LIGHT_BLOCK);
    dim().getBlock(at(48)).setType("minecraft:stone");
    dim().getBlock(at(64)).setType("minecraft:light_block");
    mock.strictLoading = true; dim().alwaysLoaded.add("0,0");
    await start(); await advance(R.PHIAL_POLL_TICKS);
    assert.equal(typeAt(0), "minecraft:air", "a loaded legacy light goes out");
    assert.equal(typeAt(32), R.PHIAL_LIGHT_BLOCK, "an unloaded one waits");
    assert.equal(JSON.parse(world.getDynamicProperty(R.PHIAL_OWNERSHIP_PROPERTY)).length, 3);
    for (const chunk of [2, 3, 4]) dim().alwaysLoaded.add(`${chunk},0`);
    await advance(R.PHIAL_POLL_TICKS * 2);
    assert.equal(typeAt(32), "minecraft:air"); assert.equal(typeAt(48), "minecraft:stone"); assert.equal(typeAt(64), "minecraft:light_block");
    assert.equal(world.getDynamicProperty(R.PHIAL_OWNERSHIP_PROPERTY), undefined, "the drained list is deleted");
});

await scenario("a corrupt legacy list is dropped without removing anything", async () => {
    world.setDynamicProperty(R.PHIAL_OWNERSHIP_PROPERTY, "{not json");
    dim().getBlock(at(0)).setType(R.PHIAL_LIGHT_BLOCK); dim().getBlock(at(0)).scheduleNamedTick(R.PHIAL_TICK_NAME, 50);
    await start(); await advance(R.PHIAL_POLL_TICKS);
    assert.equal(world.getDynamicProperty(R.PHIAL_OWNERSHIP_PROPERTY), undefined);
    assert.equal(typeAt(0), R.PHIAL_LIGHT_BLOCK, "its own tick decides later");
});

await scenario("walking writes nothing persistent and reads a bounded number of blocks per pass", async () => {
    const p = player(); await start(); await advance(1);
    const d = dim(), get = d.getBlock.bind(d); let reads = 0;
    d.getBlock = l => { reads++; return get(l); };
    for (let i = 1; i <= 20; i++) { p.location.x = i; reads = 0; await advance(R.PHIAL_POLL_TICKS); assert.ok(reads <= 8, `${reads} block reads in one pass`); }
    assert.deepEqual(mock.propWrites, []); assert.equal(lights().length, 1);
});

await scenario("spiders and cave spiders repel locally, deduplicate holders and obey query cap", async () => {
    player(); player(1);
    const ordinary = spider(3), cave = spider(-2, "minecraft:cave_spider"), sameCell = spider(0);
    const far = spider(9.01), high = spider(0, "minecraft:spider", 78.01), other = spider(1, "minecraft:spider", 70, "minecraft:nether");
    spider(1, "minecraft:zombie");
    await start(); await advance(1);
    assert.equal(impulses.filter(i => i.e === ordinary).length, 1);
    assert.equal(impulses.find(i => i.e === ordinary).force.x, R.PHIAL_SPIDER_FORCE);
    assert.equal(impulses.find(i => i.e === cave).force.x, -R.PHIAL_SPIDER_FORCE);
    assert.equal(impulses.find(i => i.e === sameCell).force.x, R.PHIAL_SPIDER_FORCE);
    for (const e of [far, high, other]) assert.equal(impulses.filter(i => i.e === e).length, 0);
    assert.ok(impulses.every(i => i.vertical === 0 && Number.isFinite(i.force.x) && Math.abs(Math.hypot(i.force.x, i.force.z) - R.PHIAL_SPIDER_FORCE) < 1e-9));
    assert.ok(queries.every(q => q.maxDistance === R.PHIAL_SPIDER_RADIUS && q.closest <= R.PHIAL_MAX_SPIDERS && R.PHIAL_SPIDER_TYPES.includes(q.type)));
    impulses = [];
    for (let i = 0; i < 100; i++) spider(2 + i / 100);
    await advance(R.PHIAL_POLL_TICKS);
    assert.ok(impulses.length <= 2 * R.PHIAL_MAX_SPIDERS);
});

await scenario("Spectators neither create light nor query spiders; all three active modes retain magic", async () => {
    const p = player(), e = spider(2); p.gameMode = "Spectator";
    await start(); await advance(1);
    assert.equal(typeAt(0), "minecraft:air"); assert.deepEqual(ledger(), []);
    assert.deepEqual(queries, []); assert.deepEqual(impulses, []);
    for (const mode of ["Survival", "Creative", "Adventure"]) {
        p.gameMode = mode; await advance(R.PHIAL_POLL_TICKS);
        assert.equal(typeAt(0), R.PHIAL_LIGHT_BLOCK);
        assert.equal(impulses.at(-1).e, e);
    }
    p.gameMode = "Spectator"; impulses = []; queries = [];
    await advance(R.PHIAL_POLL_TICKS);
    assert.equal(typeAt(0), "minecraft:air"); assert.deepEqual(ledger(), []);
    assert.deepEqual(queries, []); assert.deepEqual(impulses, []);
});

await scenario("a Spectator transition preserves another eligible holder's shared light", async () => {
    const a = player(), b = player(); spider(2);
    await start(); await advance(1);
    a.gameMode = "Spectator"; impulses = [];
    await advance(R.PHIAL_POLL_TICKS);
    assert.equal(typeAt(0), R.PHIAL_LIGHT_BLOCK); assert.equal(ledger().length, 1);
    assert.equal(impulses.length, 1);
    b.gameMode = "Spectator";
    await advance(R.PHIAL_POLL_TICKS);
    assert.equal(typeAt(0), "minecraft:air"); assert.deepEqual(ledger(), []);
});

await scenario("crowded normal and cave spiders alternate priority within the existing per-pulse budget", async () => {
    player();
    for (let i = 0; i < R.PHIAL_MAX_SPIDERS; i++) {
        spider(2 + i / 100); spider(-2 - i / 100, "minecraft:cave_spider");
    }
    await start();
    const firstTypes = [], totals = new Map();
    for (let pass = 0; pass < 4; pass++) {
        impulses = []; queries = [];
        await advance(pass ? R.PHIAL_POLL_TICKS : 1);
        assert.equal(impulses.length, R.PHIAL_MAX_SPIDERS);
        assert.equal(queries.length, 1, "a full first-type result exhausts this holder's budget");
        firstTypes.push(queries[0].type);
        for (const { e } of impulses) totals.set(e.typeId, (totals.get(e.typeId) ?? 0) + 1);
    }
    assert.deepEqual(firstTypes, ["minecraft:spider", "minecraft:cave_spider", "minecraft:spider", "minecraft:cave_spider"]);
    assert.equal(totals.get("minecraft:spider"), 2 * R.PHIAL_MAX_SPIDERS);
    assert.equal(totals.get("minecraft:cave_spider"), 2 * R.PHIAL_MAX_SPIDERS);
});

await scenario("a spider between two holders is pushed away from the nearest one, once", async () => {
    player(); player(4); const e = spider(3); await start(); await advance(1);
    assert.equal(impulses.length, 1); assert.equal(impulses[0].e, e);
    assert.equal(impulses[0].force.x, -R.PHIAL_SPIDER_FORCE, "the holder at x4 is nearer than the one at x0: pushed away from it, toward -x");
});

const block = JSON.parse(readFileSync(new URL("../lothlorien_bp/blocks/phial_light.json", import.meta.url)))["minecraft:block"];
assert.equal(block.components["minecraft:light_emission"], R.PHIAL_LIGHT_LEVEL);
assert.equal(block.components["minecraft:collision_box"], false);
assert.equal(block.components["minecraft:selection_box"], false);
assert.equal(block.components["minecraft:light_dampening"], 0);
assert.equal(block.components["minecraft:flammable"], false);
assert.deepEqual(block.components["minecraft:connection_rule"], { accepts_connections_from: "none" });
assert.deepEqual(block.components["minecraft:chest_obstruction"], { obstruction_rule: "never" });
assert.deepEqual(block.components["minecraft:precipitation_interactions"], { precipitation_behavior: "none" });
assert.deepEqual(block.components["minecraft:redstone_conductivity"], { redstone_conductor: false });
assert.deepEqual(block.components["minecraft:movable"], { movement_type: "popped" });
assert.deepEqual(block.components["lothlorien:phial_light"], {}, "the component that receives the named tick");
assert.equal(block.components["minecraft:tick"], undefined, "no timer: the named tick is the only one");
assert.ok(R.PHIAL_TICK_NAME.length <= 31 && R.PHIAL_TICK_DELAY >= 1, "named tick limits (name <= 31 characters, delay >= 1)");
assert.deepEqual(block.components["minecraft:liquid_detection"].detection_rules, [{ liquid_type: "water", can_contain_liquid: false, on_liquid_touches: "broken" }]);
assert.deepEqual(JSON.parse(readFileSync(new URL("../lothlorien_bp/loot_tables/blocks/phial_light.json", import.meta.url))).pools, []);
console.log("ok   phial: hidden helper has configured light, no collision or drops, and yields to water");
