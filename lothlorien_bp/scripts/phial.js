import { world, system } from "@minecraft/server";
import {
    PHIAL_ID, PHIAL_LIGHT_BLOCK, PHIAL_POLL_TICKS, PHIAL_SPIDER_RADIUS,
    PHIAL_SPIDER_FORCE, PHIAL_MAX_SPIDERS, PHIAL_SPIDER_TYPES, PHIAL_LIGHT_OFFSETS,
    PHIAL_TICK_NAME, PHIAL_TICK_DELAY,
} from "./gift_rules.js";

// The light follows a holder as the hidden block `tel_lothlorien:phial_light`. Each light carries a named block tick
// ("phial", persisted with the block, 1.26.70): when it fires, the light stays only while its cell is one a holder wants
// right now, otherwise it removes itself. So nothing is listed in a world property: a light left behind (the holder quit,
// the chunk unloaded, a crash) goes out by itself once its chunk is loaded, a block a player placed over it is never touched
// (a block change wipes its ticks), and walking writes no persistent data. Only exact `phial_light` blocks are ever removed.
const keyOf = ({ d, x, y, z }) => `${d}|${x}|${y}|${z}`;
const cellKey = (block) => `${block.dimension.id}|${block.x}|${block.y}|${block.z}`;
let started = false;
let desired = new Set(); // cells that a holder wants lit, refreshed by every pass
let ready = false;       // set by the first pass after load: before it, no light is judged (nobody has been looked at yet)

// A light has exactly one pending tick: drop what is there, then schedule. A due tick leaves the queue before update() runs
// and reaches onNamedTick after it, so in between arm() sees none and adds one; without the removal both would go on, one more
// each round, until the engine refuses a fifth ("A block cannot have more than four scheduled events", [in game, Content Log]).
function renew(block) {
    block.removeScheduledNamedTicks(PHIAL_TICK_NAME);
    block.scheduleNamedTick(PHIAL_TICK_NAME, PHIAL_TICK_DELAY);
}

// The light's own tick: keep it while a holder wants the cell, else remove it. The block is read live; a light that was
// replaced by another block never gets here (the change wiped its ticks), and the type is checked again anyway.
function onNamedTick(event) {
    if (!event.isMine() || event.name !== PHIAL_TICK_NAME) return;
    const block = event.block;
    if (block.typeId !== PHIAL_LIGHT_BLOCK) return;
    if (!ready || desired.has(cellKey(block))) { renew(block); return; }
    block.setType("minecraft:air");
}
system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
    blockComponentRegistry.registerCustomComponent("tel_lothlorien:phial_light", { onNamedTick });
});

// A light without its tick (the tick was lost) gets one; a failed schedule takes the
// light back out at once, so no light can exist that nothing will ever remove.
function arm(block) {
    try {
        if (!block.hasScheduledNamedTick(PHIAL_TICK_NAME)) renew(block);
        return true;
    } catch {
        block.setType("minecraft:air");
        return false;
    }
}

// A holder keeps the Phial in the offhand, is alive and is not a Spectator (who keeps its items but is not there).
function holdsPhial(player) {
    // The offhand check rules out almost every player, so it goes first.
    return player.getComponent("minecraft:equippable")?.getEquipment("Offhand")?.typeId === PHIAL_ID
        && player.getGameMode() !== "Spectator" && player.getComponent("minecraft:health").currentValue > 0;
}

export function startPhial() {
    if (started) return;
    started = true;
    desired = new Set(); ready = false;
    const blockAt = (loc) => {
        try { return world.getDimension(loc.d).getBlock({ x: loc.x, y: loc.y, z: loc.z }); }
        catch { return undefined; } // Unloaded/out of bounds.
    };
    let spiderTypeCursor = 0;

    function update() {
        const wanted = new Map(), spiders = new Map();
        // Alternate priority per pulse so either native type gets service when crowded.
        const firstType = spiderTypeCursor;
        spiderTypeCursor = (spiderTypeCursor + 1) % PHIAL_SPIDER_TYPES.length;
        for (const player of world.getAllPlayers()) {
            if (!holdsPhial(player)) continue;
            const p = player.location, dimension = player.dimension, d = dimension.id;
            for (const offset of PHIAL_LIGHT_OFFSETS) {
                const loc = { d, x: Math.floor(p.x) + offset.x, y: Math.floor(p.y) + offset.y, z: Math.floor(p.z) + offset.z };
                const block = blockAt(loc);
                if (block && (block.isAir || block.typeId === PHIAL_LIGHT_BLOCK)) { wanted.set(keyOf(loc), { loc, block }); break; }
            }
            let remaining = PHIAL_MAX_SPIDERS;
            for (let i = 0; i < PHIAL_SPIDER_TYPES.length && remaining; i++) {
                const type = PHIAL_SPIDER_TYPES[(firstType + i) % PHIAL_SPIDER_TYPES.length];
                const nearby = dimension.getEntities({ type, location: p, maxDistance: PHIAL_SPIDER_RADIUS, closest: remaining });
                remaining -= nearby.length;
                for (const spider of nearby) {
                    const q = spider.location, dx = q.x - p.x, dz = q.z - p.z;
                    const distance = dx * dx + dz * dz + (q.y - p.y) ** 2;
                    // pushed away from the nearest holder
                    if (distance < (spiders.get(spider.id)?.distance ?? Infinity)) spiders.set(spider.id, { spider, dx, dz, distance });
                }
            }
        }

        // Lights this session lit that no holder wants any more go out now (the light's own tick would take up to
        // PHIAL_TICK_DELAY ticks); anything else left behind goes out by its tick.
        for (const [key, loc] of previous) {
            if (wanted.has(key)) continue;
            const block = blockAt(loc);
            if (block?.typeId === PHIAL_LIGHT_BLOCK) block.setType("minecraft:air");
        }
        previous = new Map();
        desired = new Set(wanted.keys());
        for (const [key, { loc, block }] of wanted) {
            if (block.isAir) block.setType(PHIAL_LIGHT_BLOCK);
            if (arm(block)) previous.set(key, loc);
        }
        ready = true;
        for (const { spider, dx, dz } of spiders.values()) {
            const length = Math.hypot(dx, dz);
            spider.applyKnockback({
                x: length ? dx / length * PHIAL_SPIDER_FORCE : PHIAL_SPIDER_FORCE,
                z: length ? dz / length * PHIAL_SPIDER_FORCE : 0,
            }, 0); // Native collision handles walls; never teleport through terrain.
        }
    }
    let previous = new Map(); // key -> loc: the lights lit by the last pass
    system.run(update);
    system.runInterval(update, PHIAL_POLL_TICKS);
}
