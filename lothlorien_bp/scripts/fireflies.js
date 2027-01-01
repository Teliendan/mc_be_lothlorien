import { world, system } from "@minecraft/server";
import { FULL, GLASS_BOTTLE, mainhandSlot, swapHeldBottle, newItem } from "./bottles.js";
import { message } from "./messages.js";
import { repeatedUse } from "./use_guard.js";
import { noteDeed } from "./deeds.js";
import { COLLISION_SEARCH } from "./cover_rules.js";
import { FACE_OFFSET } from "./world_util.js";
import { swingArm } from "./swing.js";
import { bottleFirefly, fireflyInBottle, restoreFirefly } from "./firefly_bottle.js";

// Catching a firefly (native swing): the firefly's `minecraft:interact` entry in
// entities/firefly.json (glass bottle, use_item false, no event, swing true) makes the click a native interaction, so the
// engine swings the arm, also in first person. The script owns the outcome in the after event: it removes the firefly and
// hands over a Bottle of fireflies. The deed hook "fireflies" makes the lesson ready.
const FIREFLY = "tel_lothlorien:firefly";
const FIREFLY_BOTTLE = "tel_lothlorien:bottle_of_fireflies";

world.afterEvents.playerInteractWithEntity.subscribe(({ player, target, beforeItemStack }) => {
  try {
    if (target.typeId !== FIREFLY || beforeItemStack?.typeId !== GLASS_BOTTLE) return;
    if (repeatedUse(player, "firefly")) return;
    if (!target.isValid) return; // another player caught it in the same tick
    const { dimension, location } = target;
    const result = bottleFirefly(newItem(FIREFLY_BOTTLE), target);
    // Deliver before removing the animal: a native inventory/drop error must
    // leave it catchable instead of silently deleting a named firefly.
    // A full inventory refuses the catch: the firefly stays, the bottles stay, the player hears
    // vanilla's "bundle is full" sound and reads why.
    const swapped = swapHeldBottle(player, result, GLASS_BOTTLE, true);
    if (swapped === FULL) {
      try { player.playSound("bundle.insert_fail"); } catch { /* optional sound */ }
      try { player.sendMessage(message("firefly.inventory_full")); } catch { /* player left */ }
      return;
    }
    if (!swapped) return;
    target.remove();
    try { noteDeed(player, "fireflies"); } catch { /* optional feedback */ }
    try { dimension.playSound("bottle.dragonbreath", location, { volume: 0.35, pitch: 1.5 }); } catch { /* optional sound */ }
  } catch { /* player/target unloaded or disconnected */ }
});

// Releasing: the item's own "use on block" hook, like the Elven Rope. The engine gives the click to an interactive block first (chest,
// crafting table, door, also of other packs; sneaking skips the block), so a before event that cancels is wrong here.
// The firefly needs a cell without water or collision beside the clicked face: air, a hidden light, plants, a thin carpet.
const THIN = /^minecraft:light_block|carpet$/;
function hasRoom(dimension, at) {
  const cell = dimension.getBlock(at);
  if (!cell || cell.isLiquid || cell.isWaterlogged) return false;
  if (cell.isAir || THIN.test(cell.typeId)) return true;
  const solid = dimension.getBlockBelow({ x: at.x, y: at.y + 1, z: at.z }, COLLISION_SEARCH); // the first block with collision below the cell above
  return !solid || solid.y !== at.y;
}
function release(player, block, blockFace) {
  const offset = FACE_OFFSET[blockFace];
  if (!offset) return;
  const { dimension, location } = block;
  const at = { x: location.x + offset[0], y: location.y + offset[1], z: location.z + offset[2] };
  const held = mainhandSlot(player)?.getItem();
  if (held?.typeId !== FIREFLY_BOTTLE || !hasRoom(dimension, at)) return;
  const firefly = dimension.spawnEntity(FIREFLY, { x: at.x + 0.5, y: at.y + 0.4, z: at.z + 0.5 },
    { spawnEvent: "tel_lothlorien:released" });
  restoreFirefly(firefly, fireflyInBottle(held));
  swapHeldBottle(player, newItem(GLASS_BOTTLE), FIREFLY_BOTTLE);
  swingArm(player); // a custom onUseOn has no native swing
  try { dimension.playSound("bottle.dragonbreath", firefly.location, { volume: 0.35, pitch: 1.3 }); } catch { /* optional sound */ }
}

system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
  itemComponentRegistry.registerCustomComponent("tel_lothlorien:release_firefly", {
    onUseOn({ source, block, blockFace }) {
      if (repeatedUse(source, "firefly")) return;
      try { release(source, block, blockFace); } catch { /* the cell is unloaded or outside the world: the firefly stays in the bottle */ }
    },
  });
});
