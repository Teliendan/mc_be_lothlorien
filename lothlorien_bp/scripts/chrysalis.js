import { world, system } from "@minecraft/server";
import { BUTTERFLY_ID, GOLDEN_DANDELION, HATCH_EVENT, HATCH_SOUND, PAUSED, STAGE, dandelionUse, growthStep } from "./chrysalis_rules.js";
import { consumeFromSlot, heldSlot } from "./deferred_use.js";
import { repeatedUse } from "./use_guard.js";
import { supportMotion } from "./support_motion.js";

// The chrysalis (docs/parity/BLOCKS_ITEMS.md "Chrysalis"): rules in chrysalis_rules.js.
// Timer: the native `minecraft:tick` lives only in the unpaused permutation, so a paused chrysalis has no timer at all.
// Daylight comes from world time, so it also hatches underground and in the Nether/End by Overworld time ("hatches anywhere").

function particle(dimension, id, at) {
  try { dimension.spawnParticle(id, at); } catch { /* unknown particle: the state change already happened */ }
}
function sound(dimension, id, at, options) {
  try { dimension.playSound(id, at, options); } catch { /* sound is cosmetic */ }
}

system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
  blockComponentRegistry.registerCustomComponent("lothlorien:chrysalis_growth", {
    onTick({ block }) {
      const stage = block.permutation.getState(STAGE);
      if (typeof stage !== "number") return;
      const next = growthStep(stage, world.getTimeOfDay());
      if (next.action === "advance") {
        block.setPermutation(block.permutation.withState(STAGE, next.stage));
      } else if (next.action === "hatch") {
        const at = block.center(), dimension = block.dimension, location = { ...block.location };
        block.setType("minecraft:air");   // free the cell before the butterfly appears in it
        supportMotion.invalidate(dimension, location);
        dimension.spawnEntity(BUTTERFLY_ID, at, { spawnEvent: HATCH_EVENT });
        sound(dimension, HATCH_SOUND.id, at, { volume: HATCH_SOUND.volume, pitch: HATCH_SOUND.pitch });
      }
    },
  });
  // Golden Dandelion as on a baby animal: first use pauses, second makes it grow again from the start.
  blockComponentRegistry.registerCustomComponent("lothlorien:chrysalis", {
    onPlayerInteract({ block, player }) {
      if (!player) return;
      const slot = heldSlot(player, GOLDEN_DANDELION);
      if (!slot) return;
      if (repeatedUse(player, "chrysalis")) return;   // a held button repeats the event
      const p = block.permutation;
      const next = dandelionUse(p.getState(PAUSED) === true, p.getState(STAGE));
      block.setPermutation(p.withState(PAUSED, next.paused).withState(STAGE, next.stage));
      consumeFromSlot(player, slot);
      const at = block.center();
      particle(block.dimension, next.particle, at);
      sound(block.dimension, next.sound, at);
    },
  });
});
