import { ItemStack, world } from "@minecraft/server";

// WORKAROUND (docs/workarounds.md, "Pick-block swap"): Creative pick-block gives the picked block's own id. These blocks have no item of that id, so the player would get a raw
// block item without a proper icon and name; it becomes the item that places the block, as vanilla wheat gives wheat seeds
// and a double slab its slab. The blocks keep their own ids (released worlds hold them). No loot table, recipe, trade or
// script gives a raw one (tests/pick_block.mjs), so nothing obtained in Survival is ever touched.
// The name popup above the hotbar is shown for the picked block, and a swap afterwards does not refresh it: the blocks' own
// name keys (tile.<id>.name) therefore read the name of the item they become (Mallorn Slab, Western Corn Seeds, Elven Rope).
// Not listed: phial_light cannot be targeted, memorial_seed turns into a log before anybody reaches it (memorial_seed.js).
const PICKED = new Map(Object.entries({
  "tel_lothlorien:western_corn": "tel_lothlorien:western_corn_seeds",
  "tel_lothlorien:elven_rope_hanging": "tel_lothlorien:elven_rope",
  "tel_lothlorien:mallorn_double_slab": "tel_lothlorien:mallorn_slab",
  "tel_lothlorien:mallorn_heartwood_double_slab": "tel_lothlorien:mallorn_heartwood_slab",
}));

// No includeItems filter: the plain event is the form verified in game [in game], and every
// other item costs one lookup.
world.afterEvents.playerInventoryItemChange.subscribe(({ player, slot, itemStack }) => {
  const item = PICKED.get(itemStack?.typeId);
  if (!item) return;
  try { player.getComponent("minecraft:inventory").container.setItem(slot, new ItemStack(item, itemStack.amount)); }
  catch { /* player gone */ }
}, { ignoreQuantityChange: true });
