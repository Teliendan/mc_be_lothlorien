// Rail mender: village pieces carry one invisible `tel_lothlorien:rail_mender` entity. When the entity loads (the piece's
// chunk loads next to a player) it waits until the whole box is loaded and repairs known fence connections
// (rail_mender_rules.js) and removes itself, so each piece is mended once. If the box never loads in 30 s the marker stays
// and tries again the next time it loads. At a lookout giant it also ends the rope on the real ground. Known gaps into air/thin decor are cleared too; unloaded targets are preserved.
import { onEntity } from "./entity_events.js";
import { BlockPermutation, BlockVolume, system, world } from "@minecraft/server";
import { FENCE_IDS, MAX_WAIT_TICKS, MENDER_ID, RETRY_TICKS, START_DELAY_TICKS, lookoutRope, scanBox } from "./rail_mender_rules.js";
import { mendFence, cellsAround } from "./rail_connections.js";
import { planRopeFit } from "./village_repair.js";
import { villageDebug } from "./village_debug.js";

const busy = new Set();
const pending = [];
let draining = false;

function boxLoaded(dimension, box) {
  for (let cx = box.from.x >> 4; cx <= box.to.x >> 4; cx++) for (let cz = box.from.z >> 4; cz <= box.to.z >> 4; cz++) {
    if (!dimension.isChunkLoaded({ x: cx * 16, y: box.from.y, z: cz * 16 })) return false;
  }
  return true;
}

// A giant is placed at one height, so on uneven ground its rope ends in a hole or in the air: buried pieces become the ground in
// front of them, missing ones are hung (planRopeFit, as for the village's central tree). One read per rope piece, a few writes.
function fitLookoutRope(dimension, location) {
  const typeAt = (x, y, z) => dimension.getBlock({ x, y, z })?.typeId;
  const rope = lookoutRope(location, typeAt);
  if (!rope) return;
  const fit = planRopeFit(typeAt, rope.top, rope.side);
  for (const b of fit.blocks ?? []) dimension.getBlock(b)?.setPermutation(BlockPermutation.resolve(b.id, b.states));
  if (villageDebug() && (fit.error || fit.blocks.length)) console.warn(`[lothlorien] lookout rope: ${fit.error ?? `${fit.buried} buried, ${fit.hung} hung`}`);
}

function* mend(entity, dimension, box) {
  let fixed = 0;
  fitLookoutRope(dimension, entity.location);
  yield;
  for (const loc of dimension.getBlocks(new BlockVolume(box.from, box.to), { includeTypes: FENCE_IDS }, true).getBlockLocationIterator()) {
    if (mendFence(dimension, loc)) fixed++;
    yield;
  }
  if (entity.isValid && boxLoaded(dimension, box)) entity.remove();
  if (fixed && villageDebug()) console.warn(`[lothlorien] rail mender: ${fixed} fence link(s) repaired`);
}

// One mender job at a time: a village loading dozens of markers cannot demand
// one minimum job iteration per marker in the same engine tick.
function queueMend(entity, dimension, box) {
  pending.push({entity, dimension, box});
  if (draining) return;
  draining = true;
  system.runJob((function* () {
    try {
      while (pending.length) {
        const task = pending.shift();
        try { if (task.entity.isValid && boxLoaded(task.dimension, task.box)) yield* mend(task.entity, task.dimension, task.box); }
        catch (e) { console.warn(`[lothlorien] rail mender: ${e}`); }
        finally { busy.delete(task.entity.id); }
        yield;
      }
    } finally { draining = false; }
  })());
}

function attempt(entity, waited) {
  try {
    if (!entity.isValid) return busy.delete(entity.id);
    const box = scanBox(entity.location);
    const dimension = entity.dimension;
    if (boxLoaded(dimension, box)) {
      queueMend(entity, dimension, box);
    } else if (waited >= MAX_WAIT_TICKS) {
      busy.delete(entity.id);
    } else {
      system.runTimeout(() => attempt(entity, waited + RETRY_TICKS), RETRY_TICKS);
    }
  } catch (e) {
    busy.delete(entity.id);
    console.warn(`[lothlorien] rail mender: ${e}`);
  }
}

function onMarker(entity) {
  if (busy.has(entity.id)) return;
  busy.add(entity.id);
  system.runTimeout(() => attempt(entity, 0), START_DELAY_TICKS);
}

onEntity(MENDER_ID, { load: ({ entity }) => onMarker(entity), spawn: ({ entity }) => onMarker(entity) });

// Repairs remain local after player edits; no per-fence polling. Defer until native
// neighbor updates settle, then restore all known connections around the edited cell.
// One timer per tick, not per event: a piston or explosion edits many cells in one tick. Same 2-tick delay.
// The batch grows with the blast (a TNT cluster breaks thousands of cells), so it is mended by a job: at most
// MEND_CELLS cells per step (<= 5 reads and one write each, so <= 80 reads and 16 writes).
export const MEND_CELLS = 16;
let batch, batchTick;
function* mendBatch(cells) {
  let n = 0;
  for (const { dimension, loc } of cells.values()) {
    try { mendFence(dimension, loc); } catch { /* unloaded */ }
    if (++n % MEND_CELLS === 0) yield;
  }
}
const edited = ({ block, dimension }) => {
  if (batchTick !== system.currentTick) {
    batchTick = system.currentTick;
    const cells = batch = new Map();
    system.runTimeout(() => system.runJob(mendBatch(cells)), 2);
  }
  for (const loc of cellsAround(block.location)) batch.set(`${dimension.id}|${loc.x},${loc.y},${loc.z}`, { dimension, loc });
};
world.afterEvents.playerPlaceBlock.subscribe(edited);
world.afterEvents.playerBreakBlock.subscribe(edited);
world.afterEvents.blockExplode.subscribe(edited);
