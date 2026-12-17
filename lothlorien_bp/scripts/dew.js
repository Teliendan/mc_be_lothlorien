import { world, system } from "@minecraft/server";
import { MALLORN_LEAVES } from "./nectar_rules.js";
import { DEW_APPEAR, NEW_DEW_BOTTLE_DAMAGE, addDrop, dewAfterTick, inDewWindow, leavesAbove } from "./dew_rules.js";
import { GLASS_BOTTLE, swapHeldBottle, newItem } from "./bottles.js";
import { noteDeed } from "./deeds.js";
import { captureUse, liveUse, readBlock } from "./deferred_use.js";
import { swingArm } from "./swing.js";

// Morning dew (TECHNICAL_NOTES.md "Nectar, morning dew and Star canopy") on the Mallorn ground covers (leaf litter, blossoms). The bool state `tel_lothlorien:dew` is set
// by random tick in the morning window under Mallorn leaves (appear chance falls, dry chance rises across the window) and
// dried with certainty by the first random tick outside it (leftover dew vanishes during the day; a visible dewy
// patch can always be collected, at any time). A glass bottle on dewy cover
// starts a Dew bottle (durability item, damage = missing drops); each further use adds a drop; at 8 drops it becomes a
// Bottle of morning dew. Rules: dew_rules.js.
const DEW = "tel_lothlorien:dew";
const DEW_BOTTLE = "tel_lothlorien:dew_bottle";
const MORNING_DEW = "tel_lothlorien:morning_dew";

let dayTick, dayTime;
function timeOfDayNow() {
  if (dayTick !== system.currentTick) { dayTick = system.currentTick; dayTime = world.getTimeOfDay(); }
  return dayTime;
}

system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
  blockComponentRegistry.registerCustomComponent("tel_lothlorien:dew_cover", {
    onRandomTick({ block, dimension }) {
      const dewy = block.permutation.getState(DEW) === true;
      const time = timeOfDayNow();
      if (!dewy && !inDewWindow(time)) return;
      const { x, y, z } = block.location;
      const next = dewAfterTick(dewy, time, DEW_APPEAR[block.typeId] ?? 0, Math.random(), () =>
        leavesAbove((dy) => readBlock(dimension, { x, y: y + dy, z })?.typeId, (id) => MALLORN_LEAVES.has(id))
      );
      if (next !== dewy) block.setPermutation(block.permutation.withState(DEW, next));
    },
  });
});

function collect(player, block, slot) {
  const held = slot.getItem();
  let completed = false;
  if (held.typeId === GLASS_BOTTLE) {
    const bottle = newItem(DEW_BOTTLE);
    bottle.getComponent("minecraft:durability").damage = NEW_DEW_BOTTLE_DAMAGE;
    swapHeldBottle(player, bottle);
  } else {
    const durability = held.getComponent("minecraft:durability");
    const result = addDrop(durability.damage);
    if (result.full) {
      slot.setItem(newItem(MORNING_DEW));
      completed = true;
    } else {
      durability.damage = result.damage;
      slot.setItem(held);
    }
  }
  block.setPermutation(block.permutation.withState(DEW, false));
  if (completed) noteDeed(player, "dew"); // the recipes' JSON `unlock` fires on the new bottle by itself
  block.dimension.playSound("bucket.fill_water", block.center(), { pitch: 1.8 });
  const { x, y, z } = block.location;
  block.dimension.spawnParticle("tel_lothlorien:dew_drops", { x: x + 0.5, y: y + 0.1, z: z + 0.5 });
}

world.beforeEvents.playerInteractWithBlock.subscribe((event) => {
  const { block, player, itemStack } = event;
  if (itemStack?.typeId !== GLASS_BOTTLE && itemStack?.typeId !== DEW_BOTTLE) return;
  if (!(block.typeId in DEW_APPEAR) || block.permutation.getState(DEW) !== true) return;
  event.cancel = true;
  if (!event.isFirstEvent) return;
  const use = captureUse(block, itemStack);
  system.run(() => {
    const live = liveUse(use, player);
    if (!live) return;
    collect(player, live.block, live.slot);
    swingArm(player);
  });
});
