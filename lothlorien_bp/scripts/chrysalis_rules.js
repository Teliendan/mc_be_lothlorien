// Chrysalis rules. Pure (no @minecraft/server import) so tests/chrysalis.mjs can check them offline.
//
// Timing: three advances and then the hatch tick = four intervals of U(3600, 8400) ticks: 14400-33600 ticks (12-28 min),
// mean 24000 ticks = 20 min = one in-game day, standard deviation about 1.6 min. A ready chrysalis at night waits and
// re-checks every 3-7 min, so it hatches within 7 min after sunrise.
export const CHRYSALIS_ID = "lothlorien:chrysalis";
export const BUTTERFLY_ID = "lothlorien:butterfly";
export const HATCH_EVENT = "lothlorien:hatched";
export const GOLDEN_DANDELION = "minecraft:golden_dandelion";

export const STAGE = "lothlorien:stage";
export const PAUSED = "lothlorien:paused";
export const LAST_STAGE = 3;

// Must equal the block's `minecraft:tick` interval_range in the unpaused permutation (tested).
export const STAGE_TICKS = [3600, 8400];

// world.getTimeOfDay() is 0-23999; sunrise at 23000 to sunset at 12000 is 13000 of 24000 ticks.
export const DAY_START = 23000;
export const DAY_END = 12000;
export function isDaylight(timeOfDay) {
  return timeOfDay >= DAY_START || timeOfDay < DAY_END;
}

// Must equal the butterfly's `lothlorien:home_birth` restriction_radius (tested).
export const HOME_RADIUS = 12;

export function growthStep(stage, timeOfDay) {
  if (stage < LAST_STAGE) return { action: "advance", stage: stage + 1 };
  return isDaylight(timeOfDay) ? { action: "hatch" } : { action: "wait" };
}

// Vanilla Golden Dandelion on a baby: the first pauses its growth, the second makes it grow again with its age reset.
export function dandelionUse(paused, stage) {
  return paused
    ? { paused: false, stage: 0, particle: "minecraft:reset_mob_growth", sound: "mob.reset_growth" }
    : { paused: true, stage, particle: "minecraft:pause_mob_growth", sound: "mob.pause_growth" };
}

// A vanilla sound definition: the shell splitting, quieter and higher than the sniffer egg.
export const HATCH_SOUND = { id: "block.sniffer_egg.crack", volume: 0.6, pitch: 1.6 };
